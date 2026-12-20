// Re-reads one voice line until it ends like a statement: N takes, keeps the one whose last word falls most in pitch.
//   node record/ending-takes.mjs <env> <shot id> [takes=4]
import { loadEnv } from '../gateway.mjs';
import { falRun } from '../fal.mjs';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [env, id, n = '4'] = process.argv.slice(2);
const creds = loadEnv(env);
const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8')).shots;
const i = shots.findIndex((s) => s.id === id);
const spec = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));
const say = (t) => Object.entries(spec.pronounce ?? {}).reduce((acc, [w, r]) => acc.replaceAll(w, r), t);
const prev = shots.slice(0, i).reverse().find((x) => x.vo)?.vo;
const takes = await Promise.all(Array.from({ length: Number(n) }, async (_, k) => {
  // no next_text: the line is read as a finished sentence, not as a lead-in to the next one
  const r = await falRun(creds, 'fal-ai/elevenlabs/tts/multilingual-v2', { text: say(shots[i].vo), voice: spec.voice?.name ?? 'Liam', stability: 0.5, similarity_boost: 0.75, style: 0.35, speed: spec.voice?.speed ?? 1.12, ...(prev && { previous_text: say(prev) }) });
  const f = join(root, `out/vo/.${id}-take${k + 1}.mp3`);
  writeFileSync(f, Buffer.from(await (await fetch(r.url)).arrayBuffer()));
  const slope = Number(spawnSync('python3', ['-I', join(root, 'record/ending-pitch.py'), join(root, 'node_modules/ffmpeg-static/ffmpeg'), f], { encoding: 'utf8' }).stdout);
  return { f, slope };
}));
takes.sort((a, b) => a.slope - b.slope);
for (const t of takes) console.log(`  ${t.f.split('/').pop()}: ending pitch change ${t.slope.toFixed(1)} semitones`);
copyFileSync(takes[0].f, join(root, `out/vo/${id}.mp3`));
console.log(`✓ ${id}: kept the take that falls most (${takes[0].slope.toFixed(1)} semitones)`);
