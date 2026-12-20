// Usage: node review.mjs  -> out/review.html (keyframes inlined as small JPEGs, story order, VO beside each frame)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = new URL('.', import.meta.url).pathname;
const spec = JSON.parse(readFileSync(join(dir, 'shots.json'), 'utf8'));
const notes = existsSync(join(dir, 'review-notes.json')) ? JSON.parse(readFileSync(join(dir, 'review-notes.json'), 'utf8')) : [];
const thumbs = join(dir, 'out/review');
mkdirSync(thumbs, { recursive: true });

const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const img = (png, w = 1280) => {
  if (!existsSync(png)) return '';
  const jpg = join(thumbs, png.split('/').slice(-2).join('-').replace('.png', '.jpg'));
  if (!existsSync(jpg)) execFileSync('sips', ['-Z', String(w), '-s', 'format', 'jpeg', '-s', 'formatOptions', '72', png, '--out', jpg], { stdio: 'ignore' });
  return `data:image/jpeg;base64,${readFileSync(jpg).toString('base64')}`;
};

const total = spec.shots.reduce((t, s) => t + s.sec, 0);
let clock = 0;
const tc = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

const sheets = Object.entries(spec.characters)
  .map(([k, c]) => {
    const src = img(join(dir, `out/sheets/${k}.png`), 900);
    return src ? `<figure class="sheet"><img src="${src}" alt="${esc(c.name)} reference sheet"><figcaption>${esc(c.name)}</figcaption></figure>` : '';
  })
  .join('');

let lastAct = '';
const beats = spec.shots
  .map((s) => {
    const start = clock;
    clock += s.sec;
    const act = s.act !== lastAct ? `<h2 class="act">${esc(s.act)}</h2>` : '';
    lastAct = s.act;
    const takes = [1, 2, 3]
      .map((t) => img(join(dir, `out/keyframes/${s.id}-t${t}.png`)))
      .filter(Boolean)
      .map((src, i) => `<figure class="take"><img src="${src}" alt="${esc(s.id)} take ${i + 1}"><figcaption>Take ${i + 1}</figcaption></figure>`)
      .join('');
    const visual =
      s.kind === 'ai'
        ? `<div class="takes">${takes || '<div class="card missing">Keyframe not generated</div>'}</div>`
        : `<div class="card ${s.kind}"><span class="kind">${s.kind === 'screen' ? 'Real screen recording' : 'Motion graphics'}</span><p>${esc(s.frame)}</p></div>`;
    return `${act}<article class="beat" id="${esc(s.id)}">
      <div class="meta"><b>${esc(s.id)}</b><span>${tc(start)}–${tc(clock)}</span><span>${s.sec}s</span></div>
      ${visual}
      <div class="words">
        <p class="vo">${s.vo ? `“${esc(s.vo)}”` : '<span class="silent">No voice-over</span>'}</p>
        ${s.overlay ? `<p class="overlay">On screen: ${esc(s.overlay)}</p>` : ''}
        ${s.motion ? `<p class="motion">Motion: ${esc(s.motion)}</p>` : ''}
      </div>
    </article>`;
  })
  .join('');

const notesHtml = notes.length
  ? `<section class="notes"><h2>Before you review</h2><ul>${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></section>`
  : '';

const html = `<title>${spec.title ?? 'Keyframes'}: keyframes</title>
<meta name="claude:search" content="A storyboard review page for a short film: each keyframe still sits next to its voice-over line, in story order, with motion-graphics and screen-recording beats shown as text cards. Looks like a dark film lightbox or contact sheet with coral and mint accents.">
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600&family=Inter:wght@400;500&display=swap" rel="stylesheet">
<style>
/* VOICE work: a director's review of stills
   IDEA a film lightbox: frames laid out on a dark table, the line under each
   PICTURE the keyframes themselves, large, two takes side by side
   COLOUR near-black table #121316, paper #eceae6, coral #F0506E for VO, mint #22C08A for takes
   TYPE Space Grotesk + Inter
   LAYOUT laptop: frames left 2/3, words right 1/3; phone: frames then words */
:root{color-scheme:dark;--bg:#121316;--panel:#1b1d21;--ink:#eceae6;--dim:#9a9a9f;--coral:#F0506E;--mint:#22C08A;--line:#2a2c31}
*{box-sizing:border-box;min-width:0}
body{background:var(--bg);color:var(--ink);font:16px/1.55 Inter,system-ui,sans-serif;overflow-x:clip;margin:0}
.wrap{max-width:1400px;margin:0 auto;padding-block:clamp(24px,4vw,56px);padding-left:max(5vw,16px,env(safe-area-inset-left,0px));padding-right:max(5vw,16px,env(safe-area-inset-right,0px))}
h1{font:600 clamp(32px,5vw,48px)/1.05 'Space Grotesk',sans-serif;letter-spacing:-.02em;margin:0 0 8px}
.lede{color:var(--dim);margin:0 0 28px;max-width:70ch}
.notes{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:16px 20px;margin-bottom:28px}
.notes h2{font:600 18px 'Space Grotesk',sans-serif;margin:0 0 8px;color:var(--coral)}
.notes ul{margin:0;padding-left:20px}
.notes li{margin:4px 0}
.sheets{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:12px;margin-bottom:40px}
.sheet{margin:0}
.sheet img,.take img{display:block;width:100%;border-radius:6px;background:#000}
figcaption{color:var(--dim);font-size:13px;margin-top:4px}
.act{font:600 22px 'Space Grotesk',sans-serif;letter-spacing:-.01em;margin:48px 0 12px;padding-top:16px;border-top:1px solid var(--line)}
.beat{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:8px 24px;padding:16px 0;border-bottom:1px solid var(--line)}
.meta{grid-column:1/-1;display:flex;gap:14px;color:var(--dim);font-size:14px}
.meta b{color:var(--mint);font-family:'Space Grotesk',sans-serif}
.takes{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:10px}
.take{margin:0}
.card{background:var(--panel);border:1px dashed var(--line);border-radius:8px;padding:18px 20px;min-height:140px}
.card .kind{display:block;font:600 15px 'Space Grotesk',sans-serif;color:var(--mint);margin-bottom:6px}
.card.screen .kind{color:var(--coral)}
.card p{margin:0;color:var(--ink)}
.missing{color:var(--dim)}
.vo{font-size:clamp(17px,1.8vw,20px);line-height:1.4;color:var(--ink);margin:0 0 10px;border-left:3px solid var(--coral);padding-left:12px}
.silent{color:var(--dim);font-style:italic;font-size:15px}
.overlay{margin:0 0 6px;color:var(--mint);font-weight:500}
.motion{margin:0;color:var(--dim);font-size:14px}
@media(max-width:760px){.beat{grid-template-columns:minmax(0,1fr)}}
</style>
<div class="wrap">
  <h1>${spec.title ?? 'Keyframes'}</h1>
  <p class="lede">${spec.shots.length} beats, ${tc(total)} total. First frame of every AI shot beside its voice-over line, in story order. Graphics and screen-recording beats are text cards. Pick a take per shot, or say what to change.</p>
  ${notesHtml}
  <h2 class="act" style="border:0;margin-top:0">Cast and sets</h2>
  <div class="sheets">${sheets}</div>
  ${beats}
</div>`;

writeFileSync(join(dir, 'out/review.html'), html);
console.log(`out/review.html ${(Buffer.byteLength(html) / 1e6).toFixed(1)} MB, ${tc(total)}`);
