// Lays each phone recording (out/phone/<rec>.mp4) onto the green phone screen of an over-the-shoulder plate
// (out/keyframes/<plate>.png), with a slow push-in toward the phone → out/screens/<beat>.mp4 at 1280x720.
// Beats list their pieces in shots.json: "ots": [{ "plate": "ots_hero_home-t1", "rec": "scr01a" }, ...] (beat time split evenly).
//   node record/compose.mjs [beat ...]
import { readFileSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { execFile, execFileSync } from 'node:child_process';
import { cpus } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ffmpeg = join(root, 'node_modules/ffmpeg-static/ffmpeg');
const ff = (...a) => execFileSync(ffmpeg, ['-v', 'error', '-y', ...a], { maxBuffer: 128 << 20 });
// Built at 4K and scaled down to 1080p: zoompan moves in whole source pixels, so at 4K each step is under half an
// output pixel and the push-in no longer shakes. Push-in 1.25x → 2.1x, eased in and out (smoothstep).
const W = 3840, H = 2160, OW = 1920, OH = 1080, FPS = 30, Z0 = 1.25, Z1 = 2.1;
const args = process.argv.slice(2);
const JOBS = Number(args.includes('--jobs') ? args[args.indexOf('--jobs') + 1] : Math.max(2, Math.floor(cpus().length / 3))); // 4K composites are heavy
const only = args.filter((a, i) => a !== '--jobs' && args[i - 1] !== '--jobs');
const ffA = (...a) => new Promise((res, rej) => execFile(ffmpeg, ['-v', 'error', '-y', ...a], (e) => (e ? rej(e) : res())));
const beats = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8')).shots.filter((s) => s.ots && (!only.length || only.includes(s.id)));
const dur = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());

// Corners of the chroma-green screen: extreme points of the green pixels (y grows downward).
function screenCorners(plate) {
  const px = ff('-i', plate, '-vf', `scale=${W}:${H}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-');
  let tl = [0, 0, Infinity], tr = [0, 0, -Infinity], bl = [0, 0, Infinity], br = [0, 0, -Infinity], n = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3, r = px[i], g = px[i + 1], b = px[i + 2];
    if (!(g > 150 && r < 110 && b < 110 && g - Math.max(r, b) > 80)) continue;
    n++;
    if (x + y < tl[2]) tl = [x, y, x + y];
    if (x + y > br[2]) br = [x, y, x + y];
    if (x - y > tr[2]) tr = [x, y, x - y];
    if (x - y < bl[2]) bl = [x, y, x - y];
  }
  if (n < 500) throw new Error(`no green screen found in ${plate}`);
  return { tl, tr, bl, br, cx: (tl[0] + br[0]) / 2, cy: (tl[1] + br[1]) / 2 };
}

const tmp = join(root, 'out/screens/.ots');
mkdirSync(tmp, { recursive: true });
// every piece of every beat renders in parallel (--jobs), then each beat's pieces are joined in order
const pieces = beats.flatMap((beat) => beat.ots.map((o, i) => ({ beat, i, ...o })));
const queue = [...pieces];
await Promise.all(Array.from({ length: Math.min(JOBS, queue.length) }, async () => {
  for (let job; (job = queue.shift()); ) {
    const { beat, i, plate, rec } = job;
    const piece = beat.sec / beat.ots.length;
    {
    const platePath = join(root, 'out/keyframes', plate + '.png');
    const recPath = join(root, 'out/phone', rec + '.mp4');
    const c = screenCorners(platePath);
    const k = piece / dur(recPath);
    const N = Math.round(piece * FPS);
    // push-in as a per-frame perspective crop: sub-pixel positions, so no whole-pixel snapping (zoompan's judder)
    const Z = `(${Z0}+${(Z1 - Z0).toFixed(3)}*(3*pow(min(in/${N}\,1)\,2)-2*pow(min(in/${N}\,1)\,3)))`;
    const CW = `(W/${Z})`, CH = `(H/${Z})`;
    const X0 = `max(0\,min(W-${CW}\,${c.cx}-${CW}/2))`, Y0 = `max(0\,min(H-${CH}\,${c.cy}-${CH}/2))`;
    const out = join(tmp, `${beat.id}-${i}.mp4`);
    await ffA('-framerate', String(FPS), '-loop', '1', '-i', platePath, '-i', recPath, '-filter_complex', [ // plate at 30fps like the recording, or frames duplicate unevenly and the push-in judders
      `[1:v]setpts=${k.toFixed(4)}*PTS,fps=${FPS},scale=${W}:${H}:flags=lanczos,perspective=${c.tl[0]}:${c.tl[1]}:${c.tr[0]}:${c.tr[1]}:${c.bl[0]}:${c.bl[1]}:${c.br[0]}:${c.br[1]}:sense=destination[scr]`,
      `[0:v]fps=${FPS},scale=${W}:${H}:flags=lanczos,format=rgba,chromakey=0x00ff00:0.28:0.06,despill=type=green[fg]`,
      `[scr][fg]overlay=0:0:shortest=1,fps=${FPS},format=yuv420p,perspective=x0='${X0}':y0='${Y0}':x1='${X0}+${CW}':y1='${Y0}':x2='${X0}':y2='${Y0}+${CH}':x3='${X0}+${CW}':y3='${Y0}+${CH}':interpolation=cubic:eval=frame,scale=${OW}:${OH}:flags=lanczos[v]`,
    ].join(';'), '-map', '[v]', '-t', piece.toFixed(3), '-r', String(FPS), '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', out);
    }
  }
}));
for (const beat of beats) {
  const parts = beat.ots.map((_, i) => join(tmp, `${beat.id}-${i}.mp4`));
  const list = join(tmp, beat.id + '.txt');
  writeFileSync(list, parts.map((p) => `file '${p}'`).join('\n'));
  ff('-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', join(root, 'out/screens', beat.id + '.mp4'));
  console.log(`✓ ${beat.id} ← ${beat.ots.map((o) => `${o.rec} on ${o.plate}`).join(' + ')}`);
}
rmSync(tmp, { recursive: true, force: true });
