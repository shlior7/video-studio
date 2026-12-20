// Guards for every lesson in LESSONS.md that a machine can check. Each finding names its lesson ID.
//   node checks.mjs pre               script, assets and settings, before a build (assemble.mjs runs it first)
//   node checks.mjs post <video.mp4>  the finished cut (assemble.mjs runs it last)
// Exit code 1 on any error; warnings don't fail. Add a check here whenever the learn skill adds an "auto" lesson.
import { readFileSync, existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync, spawn } from 'node:child_process';
import { join } from 'node:path';

const dir = new URL('.', import.meta.url).pathname;
const [mode = 'pre', video] = process.argv.slice(2);
const spec = JSON.parse(readFileSync(join(dir, 'shots.json'), 'utf8'));
const shots = spec.shots;
const total = shots.reduce((a, s) => a + s.sec, 0);
const ffmpeg = join(dir, 'node_modules/ffmpeg-static/ffmpeg');
const probe = (f, entries, stream = '') => execFileSync('ffprobe', ['-v', 'error', ...(stream ? ['-select_streams', stream] : []), '-show_entries', entries, '-of', 'csv=p=0', f]).toString().trim();
const dur = (f) => Number(probe(f, 'format=duration'));
// async variant so independent measurements run at the same time
const run = (cmd, args, env) => new Promise((res) => { const p = spawn(cmd, args, { env: env ?? process.env }); let out = '', er = ''; p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (er += d)); p.on('close', () => res({ out, er })); });
const ffErrA = async (args) => (await run(ffmpeg, ['-hide_banner', '-nostats', ...args, '-f', 'null', '-'])).er;
const ffErr = (args) => spawnSync(ffmpeg, ['-hide_banner', '-nostats', ...args, '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
const words = (t) => (t ?? '').split(/\s+/).filter(Boolean);
const norm = (t) => (t ?? '').toLowerCase().replace(/[^a-z0-9\s']/g, ' ').replace(/\s+/g, ' ').trim();

const found = [];
const err = (id, check, msg) => found.push({ level: 'error', id, check, msg });
const warn = (id, check, msg) => found.push({ level: 'warn', id, check, msg });

if (mode === 'pre') {
  const starts = {};
  let t = 0;
  for (const s of shots) { starts[s.id] = t; t += s.sec; }

  for (const s of shots) {
    if (s.vo?.includes(':')) err('S1', 'vo-colon', `${s.id}: colon in "${s.vo}" (the voice pauses there)`);
    const rate = words(s.vo).length / s.sec;
    if (s.vo && rate > 3.3) err('S2', 'vo-rate', `${s.id}: ${rate.toFixed(1)} words/s (max 3.3): cut words or lengthen the beat`);
    if (!Number.isInteger(s.sec)) warn('S4', 'beat-whole', `${s.id}: ${s.sec}s is not a whole number of seconds (cuts leave the beat grid)`);
    const vo = join(dir, `out/vo/${s.id}.mp3`);
    if (s.vo && existsSync(vo)) {
      const end = dur(vo) + (s.voAt ?? 0.1);
      if (end > s.sec) err('S3', 'vo-fit', `${s.id}: voice ends at ${end.toFixed(2)}s, beat is ${s.sec}s: lengthen the beat or shorten the line (never trim pauses)`);
    }
    if (s.card && !s.card.pill && s.card.big && !s.card.src) err('S6', 'card-source', `${s.id}: stat card "${s.card.big}" has no src`);
    if (s.card?.pill && s.vo) {
      const p = norm(s.card.pill).split(' '), v = new Set(norm(s.vo).split(' '));
      if (p.filter((w) => v.has(w)).length / p.length >= 0.6) warn('G8', 'pill-echo', `${s.id}: pill "${s.card.pill}" repeats the voice-over`);
    }
  }

  // banned words, in everything a viewer sees or hears
  const banned = Object.entries(spec.banned ?? {});
  if (banned.length) {
    const graphicsText = Object.fromEntries((existsSync(join(dir, 'record/graphics')) ? readdirSync(join(dir, 'record/graphics')) : [])
      .filter((f) => f.endsWith('.html')).map((f) => [f, readFileSync(join(dir, 'record/graphics', f), 'utf8').replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>|<[^>]+>/g, ' ')]));
    const visible = [
      ...shots.flatMap((s) => [[`${s.id} vo`, s.vo], [`${s.id} card`, s.card && Object.values(s.card).join(' ')], [`${s.id} params`, s.params && Object.values(s.params).join(' ')]]),
      ...Object.entries(graphicsText),
    ];
    for (const [word, instead] of banned) {
      const re = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      for (const [where, text] of visible) if (text && re.test(text)) err('S5', 'banned', `${where}: "${word}" is banned, use "${instead}"`);
    }
  }

  if (spec.look && !/no (stock-photo )?cheering|no arms in the air|no jumping/i.test(spec.look)) warn('S8', 'look-bans', 'look has no acting bans (e.g. "no cheering, no arms in the air, no jumping")');
  if (spec.music?.prompt && !/no breaks|continuous/i.test(spec.music.prompt)) warn('A4', 'music-brief', 'music prompt should demand "one continuous groove, no breaks"');

  // the same location keeps the same time of day
  const TOD = { night: 'night', evening: 'evening', dusk: 'evening', sunset: 'evening', 'golden hour': 'evening', morning: 'morning', dawn: 'morning', day: 'day', daytime: 'day', afternoon: 'day', noon: 'day' };
  const bySet = {};
  for (const s of shots.filter((x) => x.kind === 'ai')) for (const k of (s.cast ?? []).filter((c) => /^set_/.test(c))) {
    const hit = Object.keys(TOD).find((w) => new RegExp(`\\b${w}\\b`, 'i').test(s.frame ?? ''));
    (bySet[k] ??= []).push({ id: s.id, tod: hit ? TOD[hit] : null, act: s.act });
  }
  for (const [set, list] of Object.entries(bySet)) {
    if (list.length < 2) continue;
    for (const x of list.filter((l) => !l.tod)) warn('K3', 'time-of-day', `${x.id}: uses ${set} but its frame doesn't state the time of day`);
    const byAct = {};
    for (const x of list.filter((l) => l.tod)) (byAct[x.act ?? ''] ??= new Set()).add(x.tod);
    for (const [act, tods] of Object.entries(byAct)) if (tods.size > 1) warn('K3', 'time-of-day', `${set}${act ? ` in "${act}"` : ''}: mixed times of day (${[...tods].join(', ')})`);
  }

  // picks and keyframes
  const picks = existsSync(join(dir, 'picks.json')) ? JSON.parse(readFileSync(join(dir, 'picks.json'), 'utf8')) : {};
  for (const s of shots.filter((x) => x.kind === 'ai')) {
    const kf = join(dir, `out/keyframes/${s.id}-t${picks[s.id] ?? 1}.png`);
    if (existsSync(join(dir, 'out/keyframes')) && !existsSync(kf)) warn('K7', 'picks', `${s.id}: picked keyframe ${s.id}-t${picks[s.id] ?? 1}.png is missing`);
  }

  // music track gaps
  const music = join(dir, 'out/music.mp3');
  const stamp = join(dir, 'out/.music-checked');
  const mtime = existsSync(music) ? String(statSync(music).mtimeMs) : '';
  if (existsSync(music) && !(existsSync(stamp) && readFileSync(stamp, 'utf8') === mtime)) {
    const gaps = [...ffErr(['-i', music, '-af', 'silencedetect=n=-40dB:d=0.15']).matchAll(/silence_start: ([\d.]+)/g)].map((m) => Number(m[1])).filter((x) => x < total);
    if (gaps.length) err('A4', 'music-gaps', `out/music.mp3 has silent gaps at ${gaps.map((g) => g.toFixed(1)).join(', ')}s: delete it to regenerate`);
    else writeFileSync(stamp, mtime); // clean: don't measure this file again
  }

  // an HD clip with fewer frames than its draft suggests a frame-dropping upscaler
  for (const s of shots.filter((x) => x.kind === 'ai')) {
    const a = join(dir, `out/clips5/${s.id}.mp4`), b = join(dir, `out/clips1080/${s.id}.mp4`);
    if (existsSync(a) && existsSync(b)) {
      const fa = Number(probe(a, 'stream=nb_frames', 'v')), fb = Number(probe(b, 'stream=nb_frames', 'v'));
      // an upscale keeps every frame; a frame-dropping upscaler loses a few percent. A bigger gap is a re-render at a new length.
      if (fa && fb && fb < fa - 2 && (fa - fb) / fa < 0.15) warn('C6', 'clip-frames', `${s.id}: 1080p clip has ${fb} frames vs ${fa} in the draft (upscaler dropping frames?)`);
    }
  }
}

if (mode === 'post') {
  if (!video || !existsSync(video)) { console.error('usage: node checks.mjs post <video.mp4>'); process.exit(2); }
  const [v, a] = ['v', 'a'].map((st) => Number(probe(video, 'stream=duration', st) || 0));
  if (Math.abs(v - total) > 0.05 || Math.abs(a - total) > 0.05) err('E2', 'durations', `video ${v.toFixed(2)}s / audio ${a.toFixed(2)}s, script ${total}s`);

  for (const s of shots) {
    const seg = join(dir, `out/segs/${s.id}.mp4`);
    if (existsSync(seg)) {
      const n = Number(probe(seg, 'stream=nb_frames', 'v'));
      if (n && n !== Math.round(s.sec * 30)) err('E1', 'segment-frames', `${s.id}: segment has ${n} frames, needs ${Math.round(s.sec * 30)}`);
    }
    const hasMedia = s.kind === 'ai'
      ? ['clips1080', 'clips5', 'clips'].some((d) => existsSync(join(dir, `out/${d}/${s.id}.mp4`)))
      : existsSync(join(dir, `out/screens/${s.id}.mp4`));
    if (!hasMedia) err('E5', 'placeholders', `${s.id}: no ${s.kind === 'ai' ? 'clip' : 'recording/graphic'}; the cut shows a placeholder`);
  }

  const subsScript = join(dir, 'record/subs/render.mjs');
  const [ebur, levels, subsDump] = await Promise.all([
    ffErrA(['-i', video, '-af', 'ebur128']),
    ffErrA(['-i', video, '-af', 'asetnsamples=48000,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level']),
    existsSync(subsScript) && existsSync(join(dir, 'out/vo')) ? run('node', [subsScript, 'x', 'y'], { ...process.env, SUBS_DUMP: '1' }).then((r) => r.out) : Promise.resolve(''),
  ]);
  const lufs = Number(ebur.match(/I:\s+(-?[\d.]+) LUFS/g)?.pop()?.match(/-?[\d.]+/)?.[0]);
  if (Number.isFinite(lufs) && Math.abs(lufs + 15) > 2) warn('A8', 'loudness', `integrated loudness ${lufs} LUFS (target −15 ±2)`);

  // dropouts: a second of near-silence outside silent / muteMusic beats
  const quiet = [];
  let t = 0;
  for (const s of shots) { if (s.silent || s.muteMusic) quiet.push([t, t + s.sec]); t += s.sec; }
  const rms = [...levels.matchAll(/RMS_level=(-?[\d.inf]+)/g)].map((m) => Number(m[1]));
  rms.forEach((db, sec) => {
    if (sec >= total - 2) return; // the fade-out
    if (!(db < -45)) return;
    if (quiet.some(([x, y]) => sec >= x - 0.5 && sec < y)) return;
    warn('A9', 'dropouts', `audio drops to ${Number.isFinite(db) ? db.toFixed(0) : '-inf'} dB at ${sec}s`);
  });

  // subtitle lines with a stray one- or two-word tail
  {
    const dump = subsDump;
    const lines = dump.split('\n').map((l) => l.trim().match(/^(\S+)-\d+\s+(.*)$/)).filter(Boolean);
    lines.forEach(([, id, text], i) => {
      const prev = lines[i - 1];
      if (words(text).length <= 2 && prev && prev[1] === id && !/[.!?]$/.test(prev[2])) warn('T2', 'subs-tails', `${id}: "${prev[2]} / ${text}" leaves a short tail`);
    });
  }
}

const errors = found.filter((f) => f.level === 'error');
for (const f of found) console.log(`${f.level === 'error' ? '✗' : '!'} [${f.id} ${f.check}] ${f.msg}`);
console.log(found.length ? `\n${errors.length} error(s), ${found.length - errors.length} warning(s): see LESSONS.md for each ID` : `✓ checks ${mode}: clean`);
process.exit(errors.length ? 1 : 0);
