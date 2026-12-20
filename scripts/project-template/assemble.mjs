// Usage: node assemble.mjs <env-file> [--only ids] [--model fal-ai/wan-25-preview/image-to-video] [--res 480p]
// 1) AI clips from the picked keyframes -> out/clips/<id>.mp4
// 2) voice-over per beat (ElevenLabs on fal) -> out/vo/<id>.mp3
// 3) rough cards for graphics / screen beats, then the cut -> out/cut-480p.mp4
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { cpus } from 'node:os';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEnv } from './gateway.mjs';
import { falRun } from './fal.mjs';

const dir = new URL('.', import.meta.url).pathname;
const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const creds = loadEnv(args[0]);
const only = opt('--only') ? opt('--only').split(',') : null;
const MODEL = opt('--model', 'alibaba/happy-wan/prime/image-to-video');
const RES = opt('--res', '480p');
const TTS = 'fal-ai/elevenlabs/tts/multilingual-v2';
let VOICE = opt('--voice', ''); // default: shots.json "voice": {"name", "speed"}, else ElevenLabs "Liam" at 1.12x
let SPEED = Number(opt('--speed', '0'));
const MUSIC_MODEL = opt('--music-model', 'fal-ai/elevenlabs/music');
const MUSIC_PROMPT_DEFAULT =
  'Upbeat, playful indie-pop instrumental: plucky guitar, hand claps, bright Rhodes, tight drums, around 120 BPM, confident and witty. No vocals. One continuous groove from start to finish: the drums and bass never stop, no breaks, no breakdowns, no pauses, no silent bars. Builds to a lift in the final 20 seconds and ends on a clean button.';
const STYLE =
  'Live-action cinematic film shot on 35mm, natural understated acting, smooth steady camera, faces and clothes stay consistent, no text, no subtitles.';

const spec = JSON.parse(readFileSync(join(dir, 'shots.json'), 'utf8'));
const MUSIC_PROMPT = spec.music?.prompt ?? MUSIC_PROMPT_DEFAULT;
// guards from LESSONS.md, before spending anything: errors stop the build (--force to override)
{
  const pre = spawnSync('node', [join(dir, 'checks.mjs'), 'pre'], { stdio: 'inherit' });
  if (pre.status && !args.includes('--force')) { console.error('\nchecks failed: fix them (see LESSONS.md) or rerun with --force'); process.exit(1); }
}
VOICE ||= spec.voice?.name ?? 'Liam';
SPEED ||= spec.voice?.speed ?? 1.12; // shots.json "music": {"prompt": "..."}
const picks = JSON.parse(readFileSync(join(dir, 'picks.json'), 'utf8'));
const HD = opt('--out', '480') === '1080'; // --out 1080: final cut from out/clips1080
const W = HD ? 1920 : 854, H = HD ? 1080 : 480, FPS = 30;
for (const d of ['clips', 'vo', 'cards', 'segs']) mkdirSync(join(dir, 'out', d), { recursive: true });
const ff = (...a) => execFileSync(join(dir, 'node_modules/ffmpeg-static/ffmpeg'), ['-loglevel', 'error', '-y', ...a], { stdio: 'inherit' });
// async ffmpeg for the parallel segment encodes
const ffA = (...a) => new Promise((res, rej) => execFile(join(dir, 'node_modules/ffmpeg-static/ffmpeg'), ['-loglevel', 'error', '-y', ...a], (e) => (e ? rej(e) : res())));
// each segment is encoded once at delivery quality (in parallel), and the final step only copies the video stream.
// --fast: veryfast preset for quick previews (~2x faster encodes, visually the same; masters keep medium)
const ENC_FINAL = ['-c:v', 'libx264', '-crf', HD ? '18' : '26', '-preset', HD && !args.includes('--fast') ? 'medium' : 'veryfast', '-pix_fmt', 'yuv420p'];
const JOBS = Number(opt('--jobs', String(Math.max(2, Math.floor(cpus().length / 2))))); // parallel ffmpeg encodes
const dur = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());
const download = async (url, out) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`download ${r.status}`);
  writeFileSync(out, Buffer.from(await r.arrayBuffer()));
};
async function pool(items, size, worker) {
  const q = [...items], errs = [];
  await Promise.all(Array.from({ length: size }, async () => {
    while (q.length) {
      const it = q.shift();
      await worker(it).catch((e) => { errs.push(`${it.id}: ${e.message.slice(0, 300)}`); console.error(`✗ ${it.id}: ${e.message.slice(0, 300)}`); });
    }
  }));
  return errs;
}

// 1) clips
// Full-length clips from runware.mjs (webhook) win; --skip-clips makes no fal calls at all.
const clipOf = (id) => [...(HD ? [`out/clips1080/${id}.mp4`] : []), `out/clips5/${id}.mp4`, `out/clips/${id}.mp4`].map((p) => join(dir, p)).find(existsSync);
const ai = args.includes('--skip-clips') ? [] : spec.shots.filter((s) => s.kind === 'ai' && !clipOf(s.id) && (!only || only.includes(s.id)));
const clipsTask = pool(ai, 8, async (s) => {
  const out = join(dir, `out/clips/${s.id}.mp4`);
  if (existsSync(out)) return;
  const url = readFileSync(join(dir, `out/keyframes/${s.id}-t${picks[s.id] ?? 1}.png.url`), 'utf8').trim();
  const t0 = Date.now();
  // HappyWan takes start_image_url; the gateway's synchronous call resets past ~4 min, so HappyWan Prime clips stay at 3s.
  const hw = MODEL.includes('happy-wan');
  const input = hw
    ? { prompt: `${s.motion} ${STYLE}`, start_image_url: url, resolution: RES, duration: 3 }
    : { prompt: `${s.motion} ${STYLE}`, image_url: url, resolution: RES, duration: s.sec > 5 ? '10' : '5' };
  const body = await falRun(creds, MODEL, input);
  await download(body.url, out);
  console.log(`✓ clip ${s.id} (${((Date.now() - t0) / 1000).toFixed(0)}s, $${body.cost.toFixed(2)})`);
});

// 2) voice-over
const voiced = spec.shots.filter((s) => s.vo && (!only || only.includes(s.id)));
const voTask = pool(voiced, 8, async (s) => {
  const out = join(dir, `out/vo/${s.id}.mp3`);
  if (existsSync(out)) return;
  // the neighbouring lines go in as context, so each line's intonation continues the read instead of starting cold
  const say = (t) => Object.entries(spec.pronounce ?? {}).reduce((acc, [w, r]) => acc.replaceAll(w, r), t); // shots.json "pronounce": {"Name": "respelling"}
  const i = spec.shots.indexOf(s);
  const prev = spec.shots.slice(0, i).reverse().find((x) => x.vo)?.vo;
  const next = spec.shots.slice(i + 1).find((x) => x.vo)?.vo;
  const body = await falRun(creds, TTS, { text: say(s.vo), voice: VOICE, stability: 0.5, similarity_boost: 0.75, style: 0.35, speed: SPEED,
    ...(prev && { previous_text: say(prev) }), ...(next && { next_text: say(next) }) });
  await download(body.url, out);
  if (dur(out) > s.sec - 0.1) {
    // still overruns its beat: trim only the long pauses, and leave 0.4s so it doesn't sound spliced
    const tight = out.replace(/\.mp3$/, '.tight.mp3');
    ff('-i', out, '-af', 'silenceremove=stop_periods=-1:stop_duration=0.5:stop_threshold=-45dB:stop_silence=0.4', tight);
    renameSync(tight, out);
  }
  console.log(`✓ vo ${s.id} ${dur(out).toFixed(1)}s / ${s.sec}s`);
});

const total = spec.shots.reduce((a, s) => a + s.sec, 0);
// music bed: one instrumental track for the whole cut (made once, kept in out/music.mp3)
const music = join(dir, 'out/music.mp3');
const musicTask = (async () => {
if (!existsSync(music) && !args.includes('--no-music')) {
  // generated music sometimes has silent breaks; keep regenerating until a take has none before its last 2 seconds
  const gaps = (f) => [...spawnSync(join(dir, 'node_modules/ffmpeg-static/ffmpeg'), ['-hide_banner', '-nostats', '-i', f, '-af', 'silencedetect=n=-40dB:d=0.15', '-f', 'null', '-'], { encoding: 'utf8' }).stderr.matchAll(/silence_start: ([\d.]+)/g)]
    .map((m) => Number(m[1])).filter((t) => t < total);
  for (let attempt = 1; attempt <= 4 && !existsSync(music); attempt++) {
    try {
      const body = await falRun(creds, MUSIC_MODEL, { prompt: MUSIC_PROMPT, music_length_ms: (total + 5) * 1000, force_instrumental: true });
      const take = music.replace(/\.mp3$/, `.take${attempt}.mp3`);
      await download(body.url, take);
      const g = gaps(take);
      if (g.length) { console.log(`  music take ${attempt}: silent gaps at ${g.map((t) => t.toFixed(1)).join(', ')}s, regenerating`); continue; }
      renameSync(take, music);
      console.log(`✓ music ${dur(music).toFixed(0)}s (take ${attempt}, no gaps)`);
    } catch (e) { console.error(`✗ music: ${e.message.slice(0, 300)}`); }
  }
}
})(); // runs alongside the clips and voice, not after them

const clipErrs = await clipsTask; // segments need the clips; voice and music keep going in the background

// 3) segments: every beat exactly its length, encoded in parallel (--jobs), concatenated in order
const font = '/System/Library/Fonts/Supplemental/Arial.ttf';
const wrap = (t, n) => t.split(' ').reduce((ls, w) => ((ls.at(-1) + ' ' + w).trim().length > n ? ls.push(w) : (ls[ls.length - 1] = (ls.at(-1) + ' ' + w).trim()), ls), ['']).join('\n');
const tf = (name, text) => { const p = join(dir, `out/cards/${name}.txt`); writeFileSync(p, text); return p; };
const segOf = (s) => join(dir, `out/segs/${s.id}.mp4`);
const segErrs = await pool(spec.shots, JOBS, async (s) => {
  // one ffmpeg pass per segment: base picture → card overlay → exact frame count, encoded once at delivery quality
  const seg = segOf(s);
  const N = Math.round(s.sec * FPS);
  const [ovMain, ovSrc] = (s.overlay ?? '').split('\n');
  const caption = (s.overlay ? `drawtext=fontfile=${font}:expansion=none:textfile=${tf(s.id + '-ov', ovMain)}:fontcolor=white:fontsize=30:x=(w-tw)/2:y=h*0.76:box=1:boxcolor=black@0.45:boxborderw=12,` : '') +
    (ovSrc ? `drawtext=fontfile=${font}:expansion=none:textfile=${tf(s.id + '-src', 'Source: ' + ovSrc)}:fontcolor=white@0.75:fontsize=15:x=(w-tw)/2:y=h*0.76+50,` : '');
  const inputs = [];
  const add = (...a) => { const i = inputs.filter((x) => x === '-i').length; inputs.push(...a); return i; };
  const graph = [];
  if (s.kind === 'ai') {
    const clip = clipOf(s.id);
    if (!clip) throw new Error('no clip');
    const k = Math.max(1, s.sec / dur(clip)); // slow down a short clip, never freeze
    const i = add('-i', clip);
    graph.push(`[${i}:v]setpts=${k.toFixed(3)}*PTS,scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},fps=${FPS},${caption}format=yuv420p[b]`);
  } else if (existsSync(join(dir, `out/screens/${s.id}.mp4`))) {
    // screen recording or motion graphic, fit to the beat, centred on the app's light grey
    const rec = join(dir, `out/screens/${s.id}.mp4`);
    const k = s.sec / dur(rec);
    const r = add('-i', rec), bg = add('-f', 'lavfi', '-i', `color=c=0xeef0f4:s=${W}x${H}:d=${s.sec + 1}:r=${FPS}`);
    graph.push(`[${r}:v]setpts=${k.toFixed(3)}*PTS,scale=${W}:${H}:force_original_aspect_ratio=decrease[r]`,
      `[${bg}:v][r]overlay=(W-w)/2:(H-h)/2:shortest=1,fps=${FPS},${caption}format=yuv420p[b]`);
  } else {
    const label = s.kind === 'screen' ? 'SCREEN RECORDING' : 'MOTION GRAPHICS';
    const color = s.kind === 'screen' ? '0x2b2f3a' : '0x14213d';
    const i = add('-f', 'lavfi', '-i', `color=c=${color}:s=${W}x${H}:d=${s.sec}:r=${FPS}`);
    graph.push(`[${i}:v]drawtext=fontfile=${font}:text='${label}':fontcolor=0x22C08A:fontsize=22:x=48:y=48,drawtext=fontfile=${font}:expansion=none:textfile=${tf(s.id, wrap(s.frame, 58))}:fontcolor=white:fontsize=22:line_spacing=8:x=48:y=100,${caption}format=yuv420p[b]`);
  }
  let last = '[b]';
  // designed card from record/overlays.mjs: fades and slides up 0.3s in, fades out 0.3s before the cut
  const card = join(dir, `out/overlays/${s.id}.png`);
  if (s.card && existsSync(card)) {
    const c = add('-loop', '1', '-t', String(s.sec), '-i', card);
    const end = (s.sec - 0.3).toFixed(2);
    graph.push(`[${c}:v]scale=${W}:${H},format=rgba,fade=in:st=0.3:d=0.35:alpha=1,fade=out:st=${end}:d=0.3:alpha=1[c]`,
      `[b][c]overlay=0:'${Math.round(H * 0.03)}*max(0,1-(t-0.3)/0.35)':shortest=1,format=yuv420p[bc]`);
    last = '[bc]';
  }
  // exact length: overlays and loops can drop the last frame, which would let the voice drift ahead of the picture
  graph.push(`${last}tpad=stop_mode=clone:stop_duration=1[v]`);
  await ffA(...inputs, '-filter_complex', graph.join(';'), '-map', '[v]', '-an', '-frames:v', String(N), '-r', String(FPS), ...ENC_FINAL, seg);
});
const segs = spec.shots.map(segOf).filter((f, i) => !segErrs.some((e) => e.startsWith(spec.shots[i].id + ':')) && existsSync(f));
const list = join(dir, 'out/segs/list.txt');
writeFileSync(list, segs.map((f) => `file '${f}'`).join('\n'));
ff('-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', join(dir, 'out/video-only.mp4'));

const voErrs = await voTask;
await musicTask;

// audio: each line starts at its beat + voAt (default 0.1s); music ducks under the voice and is muted on beats marked "muteMusic"
let t = 0;
const mutes = [];
const ins = [], filt = [], starts = {};
for (const s of spec.shots) {
  starts[s.id] = t;
  if (s.muteMusic) mutes.push([t, t + s.sec]);
  const vo = join(dir, `out/vo/${s.id}.mp3`);
  if (s.vo && existsSync(vo)) {
    ins.push('-i', vo);
    filt.push(`[${ins.length / 2}:a]adelay=${Math.round((t + (s.voAt ?? 0.1)) * 1000)}:all=1[a${ins.length / 2}]`);
  }
  t += s.sec;
}
// sound effects per beat, from shots.json: "sfx": [{ "file": "sonic-logo.mp3", "at": 1.9, "vol": 0.8, "len": 1.2 }]
// files live in sfx/ (e.g. a sound logo on the reveal and the end card, a drum roll under a beat marked "muteMusic")
for (const s of spec.shots) for (const fx of s.sfx ?? []) {
  const file = join(dir, 'sfx', fx.file);
  if (!existsSync(file)) { console.error(`✗ sfx ${fx.file} missing for ${s.id}`); continue; }
  const len = fx.len ?? 5;
  ins.push('-i', file);
  filt.push(`[${ins.length / 2}:a]atrim=0:${len},afade=t=out:st=${Math.max(0, len - 0.08)}:d=0.08,volume=${fx.vol ?? 0.8},adelay=${Math.round((starts[s.id] + (fx.at ?? 0)) * 1000)}:all=1[a${ins.length / 2}]`);
}
const n = ins.length / 2;
const voMix = `${filt.join(';')};${Array.from({ length: n }, (_, i) => `[a${i + 1}]`).join('')}amix=inputs=${n}:normalize=0,asplit=2[vo][key0];[key0]apad[key]`;
const withMusic = existsSync(music) && !args.includes('--no-music');
const mIdx = n + 1;
// lock the music to the edit: stretch it to exactly 120 BPM (a beat every 0.5s) and start it on a beat, so whole-second cuts land on beats
let grid = '';
if (withMusic) {
  // beat analysis is cached until the music file changes
  const cache = join(dir, 'out/music.beats.json');
  const mtime = statSync(music).mtimeMs;
  let b = existsSync(cache) ? JSON.parse(readFileSync(cache, 'utf8')) : null;
  if (b?.mtime !== mtime) {
    b = { ...JSON.parse(spawnSync('python3', ['-I', join(dir, 'record/beats.py'), join(dir, 'node_modules/ffmpeg-static/ffmpeg'), music], { encoding: 'utf8' }).stdout), mtime };
    writeFileSync(cache, JSON.stringify(b));
  }
  const r = 120 / b.bpm;
  grid = `atempo=${r.toFixed(5)},atrim=start=${(b.phase / r).toFixed(4)},asetpts=PTS-STARTPTS,`;
  console.log(`  music ${b.bpm} BPM -> 120, first beat at ${b.phase}s`);
}
// how hard the music ducks under the voice: --duck 6 = deeper (threshold 0.025, 6:1); default 4:1 at 0.03
const DUCK = opt('--duck', '6') === '4' ? [0.03, 4] : [0.025, 6]; // 6:1 chosen 2026-12-16; --duck 4 for the lighter mix
// silent intro: music starts after the leading beats marked "silent" (a whole number of seconds, so cuts stay on the beat)
let lead = 0;
for (const s of spec.shots) { if (!s.silent) break; lead += s.sec; }
const musicMix = withMusic
  ? `;[${mIdx}:a]${grid}${lead ? `adelay=${lead * 1000}:all=1,` : ''}volume=0.5${mutes.map(([a, b]) => `,volume=enable='between(t,${a},${b})':volume=0`).join('')},afade=t=out:st=${t - 2}:d=2[m];[m][key]sidechaincompress=threshold=${DUCK[0]}:ratio=${DUCK[1]}:attack=30:release=450[md];[vo][md]amix=inputs=2:normalize=0,loudnorm=I=-15:TP=-1.5:LRA=11[mix]`
  : '';
ff('-i', join(dir, 'out/video-only.mp4'), ...ins, ...(withMusic ? ['-i', music] : []), '-filter_complex', voMix + musicMix,
  '-map', '0:v', '-map', withMusic ? '[mix]' : '[vo]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-ac', '2', '-t', String(t), join(dir, HD ? 'out/cut-1080p.mp4' : 'out/cut-480p.mp4'));
console.log(`\nout/cut-480p.mp4 ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
// guards on the finished cut (durations, segments, placeholders, loudness, dropouts, subtitle tails)
spawnSync('node', [join(dir, 'checks.mjs'), 'post', join(dir, HD ? 'out/cut-1080p.mp4' : 'out/cut-480p.mp4')], { stdio: 'inherit' });
for (const e of [...clipErrs, ...voErrs]) console.log('  failed', e);
