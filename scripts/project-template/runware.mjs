// Usage: HOOK_URL=https://<tunnel>/hook node runware.mjs <env-file> [--only s16,b04] [--res 854x480] [--model alibaba:happywan@prime] [--parallel 16] [--wait 20]
// Submits image-to-video tasks to Runware through the gateway with async delivery and a webhook;
// hookserver.mjs receives the results and saves out/clips5/<id>.mp4.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEnv, call } from './gateway.mjs';

const dir = new URL('.', import.meta.url).pathname;
const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const creds = loadEnv(args[0]);
const only = opt('--only') ? opt('--only').split(',') : null;
const MODEL = opt('--model', 'alibaba:happywan@prime');
const [width, height] = opt('--res', '854x480').split('x').map(Number);
const HD = height >= 1080; // full-quality clips go to out/clips1080
const hook = process.env.HOOK_URL;
if (!hook) throw new Error('set HOOK_URL');
const STYLE =
  'Live-action cinematic film shot on 35mm, natural understated acting, smooth steady camera, faces and clothes stay consistent, no text, no subtitles.';

const spec = JSON.parse(readFileSync(join(dir, 'shots.json'), 'utf8'));
const picks = JSON.parse(readFileSync(join(dir, 'picks.json'), 'utf8'));
const tasksFile = join(dir, 'out/runware-tasks.json');
const tasks = existsSync(tasksFile) ? JSON.parse(readFileSync(tasksFile, 'utf8')) : {};

const todo = spec.shots.filter((x) => x.kind === 'ai' && (!only || only.includes(x.id)))
  .filter((s) => !existsSync(join(dir, HD ? `out/clips1080/${s.id}.mp4` : `out/clips5/${s.id}.mp4`)));
const base = hook.replace(/\/hook$/, '');
const kfOf = (s) => `${s.id}-t${picks[s.id] ?? 1}.png`;

// health check before paying: a dead tunnel or server means paid results that never arrive (and can't be polled)
if (todo.length) {
  const probe = await fetch(`${base}/kf/${kfOf(todo[0])}`, { signal: AbortSignal.timeout(20000) }).catch((e) => ({ ok: false, status: e.message }));
  if (!probe.ok) throw new Error(`tunnel/hookserver not reachable (${probe.status}): start hookserver.mjs and a fresh cloudflared tunnel, then retry`);
}

// submit every clip at once: Runware renders them in parallel; only submission was ever sequential
const PARALLEL = Number(opt('--parallel', '16'));
const queue = [...todo];
await Promise.all(Array.from({ length: Math.min(PARALLEL, queue.length) }, async () => {
  for (let s; (s = queue.shift()); ) {
    const img = `${base}/kf/${kfOf(s)}`; // served by hookserver (gateway links expire after about a day)
    const out = await call(creds, 'generateContentByPromptObject', {
      prompt: { runwareGatewayPayload: { modelId: MODEL, runwareRequestPayload: {
        taskType: 'videoInference', model: MODEL, deliveryMethod: 'async', webhookURL: hook,
        outputType: 'URL', outputFormat: 'MP4', includeCost: true,
        positivePrompt: `${s.motion} ${STYLE}`, duration: Math.max(3, Math.ceil(s.sec)), width, height,
        frameImages: [{ inputImage: img, frame: 'first' }],
      } } },
    }).catch((e) => ({ error: e.message.slice(0, 500) }));
    const uuid = out?.response?.runwareGatewayResponse?.body?.data?.[0]?.taskUUID;
    if (!uuid) { console.log(`✗ ${s.id}: ${out.error ?? JSON.stringify(out).slice(0, 400)}`); continue; }
    tasks[uuid] = HD ? `1080/${s.id}` : s.id;
    writeFileSync(tasksFile, JSON.stringify(tasks, null, 2));
    console.log(`→ ${s.id} ${Math.max(3, Math.ceil(s.sec))}s task ${uuid}`);
  }
}));

// --wait [minutes]: block until every submitted clip has arrived, so the next step can chain right after
if (args.includes('--wait') && todo.length) {
  const mins = Number(args[args.indexOf('--wait') + 1]) || 20;
  const path = (s) => join(dir, HD ? `out/clips1080/${s.id}.mp4` : `out/clips5/${s.id}.mp4`);
  const end = Date.now() + mins * 60000;
  let left = todo;
  while ((left = left.filter((s) => !existsSync(path(s)))).length && Date.now() < end) {
    process.stdout.write(`\r  waiting for ${left.length}/${todo.length} clips: ${left.map((s) => s.id).join(' ')}   `);
    await new Promise((r) => setTimeout(r, 10000));
  }
  console.log(left.length ? `\n✗ still missing after ${mins} min: ${left.map((s) => s.id).join(' ')} (check the tunnel; rerun with --only, or render them via fal)` : `\n✓ all ${todo.length} clips arrived`);
}
