// Burns Pop-up Theater subtitles onto a film: builds word timings from shots.json + out/vo/<id>.words.json, renders
// record/subs/subs.html frame by frame (transparent PNGs, headless Chromium) and overlays them with ffmpeg.
//   node record/subs/render.mjs <in.mp4> <out.mp4>          SUBS_JOBS=8 (parallel pages), SUBS_FAST=1 (veryfast encode)
import { createRequire } from 'node:module';
import { readFileSync, existsSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { homedir } from 'node:os';

const { chromium } = createRequire(join(homedir(), '.demo-recorder/'))('playwright');
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
const [input, output] = process.argv.slice(2);
const FPS = 30, MAX_WORDS = 6;
const NO_END = new Set('a an the of in on at to for from and or but his her its their my your our what that with by into than as is are was this one two three four five six seven eight nine ten twenty fifty hundred thousand million billion'.split(' '));
const GOOD_START = new Set('and but or that which who what at in on for from to into with not than by when where so because'.split(' '));

// 1) lines: each voice line split into short display lines (at sentence breaks, at most MAX_WORDS words)
const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8')).shots;
const lines = [];
let t = 0, color = 0;
for (const s of shots) {
  const wf = join(root, `out/vo/${s.id}.words.json`);
  if (s.vo && existsSync(wf)) {
    const base = t + (s.voAt ?? 0.1);
    const words = JSON.parse(readFileSync(wf, 'utf8')).words.map((w) => ({ w: w.w, at: base + w.start, end: base + w.end }));
    // one line per sentence when it fits (up to MAX_WORDS); longer sentences break at a comma, else into even parts,
    // so a line never ends with a stray one- or two-word tail ("…a new jacket" / "at the shop.")
    const push = (ws) => ws.length && lines.push({ id: `${s.id}-${lines.length}`, words: ws.map((w, k) => ({ ...w, tilt: (lines.length + k) % 2 ? 4 : -4 })), pos: 'bottom', color: color++ });
    const split = (ws) => {
      if (ws.length <= MAX_WORDS) return [ws];
      const comma = ws.findIndex((w, k) => /,$/.test(w.w) && k >= 2 && ws.length - k - 1 >= 2);
      if (comma >= 0) return [...split(ws.slice(0, comma + 1)), ...split(ws.slice(comma + 1))];
      // best break between phrases: near the middle, never after a function word, ideally before a preposition/conjunction
      const bare = (w) => w.w.toLowerCase().replace(/[^a-z']/g, '');
      let best = 2, bestCost = Infinity;
      for (let k = 2; k <= ws.length - 2; k++) {
        const cost = Math.abs(k - ws.length / 2) + (NO_END.has(bare(ws[k - 1])) ? 4 : 0) - (GOOD_START.has(bare(ws[k])) ? 2 : 0)
          + (k > MAX_WORDS || ws.length - k > MAX_WORDS ? 3 : 0);
        if (cost < bestCost) [best, bestCost] = [k, cost];
      }
      return [...split(ws.slice(0, best)), ...split(ws.slice(best))];
    };
    let sentence = [];
    for (const w of words) {
      sentence.push(w);
      if (/[.!?]$/.test(w.w)) { split(sentence).forEach(push); sentence = []; }
    }
    split(sentence).forEach(push);
  }
  t += s.sec;
}
const total = t;
lines.forEach((l, i) => {
  l.show = l.words[0].at - 0.04;
  const next = lines[i + 1]?.words[0].at ?? Infinity;
  l.hide = Math.min(next - 0.04, l.words.at(-1).end + 0.55);
});
console.log(`${lines.length} subtitle lines over ${total}s`);
if (process.env.SUBS_DUMP) { for (const l of lines) console.log(`  ${l.id.padEnd(9)} ${l.words.map((w) => w.w).join(" ")}`); process.exit(0); }

// 2) frames, in parallel: the film is split into SUBS_JOBS time ranges; each range renders on its own page into a
//    transparent clip (qtrle + alpha), re-using the previous frame while nothing on screen changes
const ffmpeg = join(root, 'node_modules/ffmpeg-static/ffmpeg');
const JOBS = Number(process.env.SUBS_JOBS ?? 8);
const n = Math.round(total * FPS);
const tmp = join(root, 'out/.subs');
mkdirSync(tmp, { recursive: true });
// subtitles always sit at the bottom, so only that band is captured (a quarter of the pixels to draw, encode and overlay);
// any line placed at the top falls back to full frames
const BAND = lines.some((l) => l.pos !== 'bottom') ? { y: 0, h: 1080 } : { y: 1080 - 320, h: 320 };
const browser = await chromium.launch();
let rendered = 0;
const ranges = Array.from({ length: JOBS }, (_, k) => [Math.floor((k * n) / JOBS), Math.floor(((k + 1) * n) / JOBS)]);
await Promise.all(ranges.map(async ([a, b], k) => {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  // Chrome's own screenshot call: transparent background, clipped to the band, encoder tuned for speed
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  const shot = async () => Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true,
    clip: { x: 0, y: BAND.y, width: 1920, height: BAND.h, scale: 1 } })).data, 'base64');
  await page.goto(pathToFileURL(join(here, 'subs.html')).href);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate((d) => window.setData(d), lines);
  const enc = spawn(ffmpeg, ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
    '-c:v', 'qtrle', '-pix_fmt', 'argb', join(tmp, `part${k}.mov`)], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => enc.on('close', (c) => (c ? rej(new Error('ffmpeg ' + c)) : res())));
  let lastSig = null, lastPng = null;
  for (let f = a; f < b; f++) {
    const sig = await page.evaluate((tt) => window.render(tt), f / FPS);
    if (sig !== lastSig) { lastPng = await shot(); lastSig = sig; rendered++; }
    if (!enc.stdin.write(lastPng)) await new Promise((r) => enc.stdin.once('drain', r));
  }
  enc.stdin.end();
  await done;
  await page.close();
  // burn this range into the film here, in parallel with the other workers (the film encode was the slowest single step)
  await new Promise((res, rej) => spawn(ffmpeg, ['-v', 'error', '-y', '-ss', String(a / FPS), '-i', input, '-i', join(tmp, `part${k}.mov`),
    '-filter_complex', `[1:v]format=rgba[s];[0:v][s]overlay=0:${BAND.y}:eof_action=pass,format=yuv420p[v]`, '-map', '[v]', '-an',
    '-frames:v', String(b - a), '-r', String(FPS), '-c:v', 'libx264', '-crf', '18', '-preset', process.env.SUBS_FAST ? 'veryfast' : 'medium',
    join(tmp, `burn${k}.mp4`)], { stdio: 'inherit' }).on('close', (c) => (c ? rej(new Error('ffmpeg ' + c)) : res())));
}));
await browser.close();

// 3) join the burned ranges in order (stream copy, no re-encode) and take the audio straight from the film
writeFileSync(join(tmp, 'burns.txt'), ranges.map((_, k) => `file '${join(tmp, `burn${k}.mp4`)}'`).join('\n'));
await new Promise((res, rej) => spawn(ffmpeg, ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(tmp, 'burns.txt'), '-i', input,
  '-map', '0:v', '-map', '1:a', '-c', 'copy', '-movflags', '+faststart', output], { stdio: 'inherit' }).on('close', (c) => (c ? rej(new Error('ffmpeg ' + c)) : res())));
rmSync(tmp, { recursive: true, force: true });
console.log(`✓ ${output} (${n} frames, ${rendered} rendered, ${JOBS} pages)`);
