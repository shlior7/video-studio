// Renders each motion graphic (record/graphics/<id>.html) to out/screens/<id>.mp4 at 1920x1080, exactly its beat length.
// Frame by frame on a virtual clock, not a real-time recording: Playwright's clock drives timers and count-ups, and every
// CSS animation is set to the frame's time. Frames are exact, so several graphics render in parallel without dropped frames.
//   node record/graphics.mjs [g01 g02 ...]          GRAPHICS_JOBS=4 (parallel pages)
// A beat's "params" in shots.json go to its page as query parameters (e.g. live numbers on an end card).
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { homedir } from 'node:os';

const { chromium } = createRequire(join(homedir(), '.demo-recorder/'))('playwright');
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const ffmpeg = join(root, 'node_modules/ffmpeg-static/ffmpeg');
const FPS = 30;
const beats = Object.fromEntries(JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8')).shots.map((s) => [s.id, s]));
const only = process.argv.slice(2);
const ids = readdirSync(join(here, 'graphics')).filter((f) => f.endsWith('.html')).map((f) => f.slice(0, -5)).filter((id) => !only.length || only.includes(id));
const out = join(root, 'out/screens');
mkdirSync(out, { recursive: true });

async function render(browser, id) {
  const sec = beats[id]?.sec;
  if (!sec) return console.error(`skip ${id}: not in shots.json`);
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.clock.install({ time: 0 }); // virtual time for setTimeout / rAF / performance.now (count-ups, late layout)
  const url = pathToFileURL(join(here, 'graphics', id + '.html'));
  url.search = new URLSearchParams(beats[id].params ?? {}).toString();
  await page.goto(url.href);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => { document.body.classList.add('go'); window.onGo?.(); });
  const enc = spawn(ffmpeg, ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-crf', '18', '-preset', 'fast', '-pix_fmt', 'yuv420p', join(out, id + '.mp4')], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => enc.on('close', (c) => (c ? rej(new Error('ffmpeg ' + c)) : res())));
  const n = Math.round(sec * FPS);
  for (let f = 0; f < n; f++) {
    const ms = (f * 1000) / FPS;
    if (f) await page.clock.runFor(1000 / FPS);
    // every CSS animation (including ones created by onGo or later timers) to exactly this frame's time
    await page.evaluate((t) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t - (a.startTimeOffset ?? 0); }), ms);
    const jpg = await page.screenshot({ type: 'jpeg', quality: 95 });
    if (!enc.stdin.write(jpg)) await new Promise((r) => enc.stdin.once('drain', r));
  }
  enc.stdin.end();
  await done;
  await page.close();
  console.log(`✓ ${id} → out/screens/${id}.mp4 (${sec}s, ${n} frames)`);
}

const browser = await chromium.launch();
const JOBS = Number(process.env.GRAPHICS_JOBS ?? 4);
const queue = [...ids];
await Promise.all(Array.from({ length: Math.min(JOBS, queue.length) }, async () => {
  for (let id; (id = queue.shift()); ) await render(browser, id);
}));
await browser.close();
