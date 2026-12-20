// Usage: node keyframes.mjs <env-file> [--only s01,s06] [--redo] [--redo-sheets] [--takes 2] [--parallel 8]
// 1) character sheets  -> out/sheets/<name>.png   (skipped if present)
// 2) one keyframe per AI shot, started as soon as its own sheets exist (pipelined; all calls share one --parallel limit)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEnv, geminiImage } from './gateway.mjs';

const dir = new URL('.', import.meta.url).pathname;
const args = process.argv.slice(2);
const envPath = args[0];
if (!envPath) throw new Error('usage: node keyframes.mjs <env-file> [--only ids] [--redo] [--takes n]');
const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
const redo = args.includes('--redo');
const takes = args.includes('--takes') ? Number(args[args.indexOf('--takes') + 1]) : 1;

const creds = loadEnv(envPath);
const spec = JSON.parse(readFileSync(join(dir, 'shots.json'), 'utf8'));
const sheetsDir = join(dir, 'out/sheets');
const framesDir = join(dir, 'out/keyframes');
mkdirSync(sheetsDir, { recursive: true });
mkdirSync(framesDir, { recursive: true });

// The gateway fetches refs by URL. Generated images keep their gateway URL in a `<file>.url` sidecar;
// local brand files need REF_BASE_URL (a short-lived tunnel to this folder's brand/ dir).
const mimeOf = (path) => (path.endsWith('.png') ? 'image/png' : 'image/jpeg');
const asRef = (path) => {
  if (existsSync(`${path}.url`)) return { mimeType: mimeOf(path), url: readFileSync(`${path}.url`, 'utf8').trim() };
  if (!process.env.REF_BASE_URL) throw new Error(`no URL for ${path}: set REF_BASE_URL (tunnel to brand/)`);
  return { mimeType: mimeOf(path), url: `${process.env.REF_BASE_URL}/${path.split('/').pop()}` };
};
const save = (out, { buf, url }) => {
  writeFileSync(out, buf);
  writeFileSync(`${out}.url`, url);
};

async function withRetry(label, fn, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      console.error(`✗ ${label} (try ${i}): ${e.message}`);
      if (i >= tries) throw e;
      await new Promise((r) => setTimeout(r, 3000 * i));
    }
  }
}

// One limiter for every gateway call; sheets and keyframes share it. --parallel N (default 8); lower it on rate limits (429).
const PARALLEL = Number(args.includes('--parallel') ? args[args.indexOf('--parallel') + 1] : 8);
let active = 0;
const waiting = [];
const limit = async (fn) => {
  if (active >= PARALLEL) await new Promise((r) => waiting.push(r));
  active++;
  try { return await fn(); } finally { active--; waiting.shift()?.(); }
};

// 1) character and location sheets, all at once
const castNeeded = new Set(
  [...spec.shots, ...(spec.plates ?? [])].filter((s) => s.kind === 'ai' && (!only || only.includes(s.id))).flatMap((s) => s.cast),
);
const sheet = {};
for (const key of castNeeded) {
  const out = join(sheetsDir, `${key}.png`);
  sheet[key] = existsSync(out) && !args.includes('--redo-sheets') // --redo redoes keyframes only; sheets keep the cast consistent
    ? Promise.resolve()
    : limit(async () => {
        const c = spec.characters[key];
        const refs = c.ref ? [asRef(join(dir, c.ref))] : [];
        const t0 = Date.now();
        const img = await withRetry(`sheet ${key}`, () => geminiImage(creds, { prompt: `${c.sheet}\n\n${spec.look}`, refs, aspectRatio: '16:9' }));
        save(out, img);
        console.log(`✓ sheet ${key} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
      });
}

// 2) keyframes: each one starts as soon as ITS sheets exist, not after every sheet (pipelined, all takes in parallel)
const shots = [...spec.shots, ...(spec.plates ?? [])].filter((s) => s.kind === 'ai' && (!only || only.includes(s.id)));
const jobs = shots.flatMap((s) => Array.from({ length: takes }, (_, i) => ({ shot: s, take: i + 1 })));
const results = await Promise.all(jobs.map(async ({ shot, take }) => {
  const out = join(framesDir, `${shot.id}-t${take}.png`);
  if (existsSync(out) && !redo) return { id: shot.id, take, skipped: true };
  try {
    await Promise.all(shot.cast.map((k) => sheet[k]));
    return await limit(async () => {
      const refs = shot.cast.map((k) => asRef(join(sheetsDir, `${k}.png`)));
      const castLine = shot.cast.length
        ? `Use the attached reference sheets for the exact look of: ${shot.cast.map((k) => spec.characters[k].name ?? k).join(', ')}. Keep faces, hair, wardrobe, props, and each location's architecture, colours, furniture and set dressing identical to the references. Show each person once, not the sheet layout.\n\n`
        : '';
      const prompt = `${castLine}First frame of a film shot. ${shot.frame}\n\n${spec.look}`;
      const t0 = Date.now();
      const img = await withRetry(`${shot.id} t${take}`, () => geminiImage(creds, { prompt, refs }));
      save(out, img);
      console.log(`✓ ${shot.id} t${take} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
      return { id: shot.id, take };
    });
  } catch (e) { return { item: { shot, take }, error: e.message }; }
}));

const failed = results.filter((r) => r?.error);
console.log(`\ndone: ${results.length - failed.length} ok, ${failed.length} failed`);
for (const f of failed) console.log(`  failed: ${f.item.shot.id} t${f.item.take}: ${f.error}`);
