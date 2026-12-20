// Word timings for every voice line (speech-to-text with word timestamps) → out/vo/<id>.words.json, for the subtitles.
//   node record/words.mjs <env> [ids...]
import { loadEnv, call } from '../gateway.mjs';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [env, ...only] = process.argv.slice(2);
const creds = loadEnv(env);
const base = readFileSync(join(root, 'out/tunnel.url'), 'utf8').trim();
const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8')).shots.filter((s) => s.vo && (!only.length || only.includes(s.id)));
await Promise.all(shots.map(async (s) => {
  const out = join(root, `out/vo/${s.id}.words.json`);
  if (existsSync(out) && !only.length) return;
  try {
    const reply = await call(creds, 'generateContentByPromptObject', { prompt: { falGatewayPayload: { modelId: 'fal-ai/elevenlabs/speech-to-text',
      falRequestPayload: { audio_url: `${base}/vo/${s.id}.mp3`, language_code: 'eng', diarize: false, tag_audio_events: false } } } }, { timeoutMs: 300000 });
    const found = find(reply, (o) => Array.isArray(o.words));
    if (!found) throw new Error('no words in reply: ' + JSON.stringify(reply).slice(0, 400));
    const words = found.words.filter((w) => w.type === 'word' || !w.type).map((w) => ({ w: w.text, start: w.start, end: w.end }));
    // the script's own words (exact spelling) with the audio's timings; flag a line whose word count doesn't match
    const script = s.vo.split(/\s+/);
    const timed = script.length === words.length ? script.map((w, k) => ({ ...words[k], w })) : words;
    if (script.length !== words.length) console.log(`  ! ${s.id}: ${words.length} heard vs ${script.length} written, check by hand`);
    writeFileSync(out, JSON.stringify({ text: s.vo, words: timed }, null, 1));
    console.log(`✓ ${s.id}: ${words.length} words`);
  } catch (e) { console.log(`✗ ${s.id}: ${e.message.slice(0, 200)}`); }
}));

function find(o, pred) {
  if (o && typeof o === 'object') {
    if (pred(o)) return o;
    for (const v of Object.values(o)) { const r = find(v, pred); if (r) return r; }
  }
  if (typeof o === 'string' && o.trim().startsWith('{')) { try { return find(JSON.parse(o), pred); } catch {} }
}
