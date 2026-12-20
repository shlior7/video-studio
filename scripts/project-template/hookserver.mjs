// Usage: node hookserver.mjs [port]   (behind a cloudflared quick tunnel)
// GET  /<file>  -> serves brand/<file> (reference images for the gateway)
// POST /hook    -> Runware webhook: saves the JSON, downloads the video to out/clips5/<shot>.mp4
//                  using out/runware-tasks.json (taskUUID -> shot id) written by runware.mjs
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const dir = new URL('.', import.meta.url).pathname;
const port = Number(process.argv[2] ?? 8765);
const hooks = join(dir, 'out/webhooks');
const clips = join(dir, 'out/clips5');
mkdirSync(hooks, { recursive: true });
mkdirSync(clips, { recursive: true });
const tasks = () => (existsSync(join(dir, 'out/runware-tasks.json')) ? JSON.parse(readFileSync(join(dir, 'out/runware-tasks.json'), 'utf8')) : {});

async function handle(body) {
  const items = Array.isArray(body?.data) ? body.data : [body];
  for (const it of items) {
    const uuid = String(it?.taskUUID ?? '').replace(/[^a-f0-9-]/gi, '');
    if (!uuid) continue;
    writeFileSync(join(hooks, `${uuid}.json`), JSON.stringify(body, null, 2));
    const shot = tasks()[uuid];
    const url = it.videoURL ?? it.outputURL;
    if (!shot || !url) { console.log(`hook ${uuid.slice(0, 8)} shot=${shot} status=${it.status ?? '?'} ${JSON.stringify(body?.errors ?? '').slice(0, 200)}`); continue; }
    const r = await fetch(url);
    const [sub, id] = shot.startsWith('1080/') ? ['out/clips1080', shot.slice(5)] : ['out/clips5', shot];
    mkdirSync(join(dir, sub), { recursive: true });
    writeFileSync(join(dir, sub, `${id}.mp4`), Buffer.from(await r.arrayBuffer()));
    console.log(`✓ ${shot} <- ${uuid.slice(0, 8)} cost=${it.cost ?? '?'}`);
  }
}

createServer((req, res) => {
  if (req.method === 'POST' && req.url.startsWith('/hook')) {
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 5e6) req.destroy(); });
    req.on('end', () => {
      res.end('ok');
      let body;
      try { body = JSON.parse(raw); } catch { return console.log('hook: bad json'); }
      handle(body).catch((e) => console.log('hook error', e.message));
    });
    return;
  }
  const path = decodeURIComponent(req.url.split('?')[0]);
  // /kf/<shot>-tN.png serves a keyframe, so video tasks never depend on expiring gateway links
  const f = path.startsWith('/kf/') ? join(dir, 'out/keyframes', basename(path))
    : path.startsWith('/clip/') ? join(dir, 'out/clips5', basename(path)) // 480p clips, for the upscaler
    : path.startsWith('/vo/') ? join(dir, 'out/vo', basename(path)) // voice lines, for word timing
    : join(dir, 'brand', basename(path));
  if (req.method === 'GET' && existsSync(f) && statSync(f).isFile()) {
    res.setHeader('Content-Type', f.endsWith('.png') ? 'image/png' : f.endsWith('.mp4') ? 'video/mp4' : f.endsWith('.mp3') ? 'audio/mpeg' : 'image/jpeg');
    return res.end(readFileSync(f));
  }
  res.statusCode = 404;
  res.end();
}).listen(port, '127.0.0.1', () => console.log(`hookserver on ${port}`));
