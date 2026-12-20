# Lessons

Every mistake made while producing videos with this plugin, written so it never happens twice. Each lesson has a **rule** (what to do) and a **guard** (what enforces it):

- `auto: <check>` — `checks.mjs` catches it on every build.
- `built-in` — a script default makes it impossible.
- `manual` — a person or agent must look; it's on the review checklist.

**Before working on a stage, read its section. When a new defect appears, run the `learn` skill:** fix it, add a lesson here, and add a guard so the next build catches it. Keep wording generic: no project, brand, person or song names.

## S · Story and script

| ID | Symptom | Rule | Guard |
|---|---|---|---|
| S1 | Voice paused mid-line | No colons in voice-over; one sentence per idea | auto: `vo-colon` |
| S2 | Lines rushed, or trimmed to fit | At most ~3.3 words per second of beat; cut words, don't speed up | auto: `vo-rate` |
| S3 | A line ran into the next shot | `vo duration + voAt <= sec` | auto: `vo-fit` |
| S4 | Cuts felt off the beat | Beats are whole seconds (cuts land on the 120 BPM grid) | auto: `beat-whole` |
| S5 | A forbidden or off-brand word slipped in | Keep `banned` (word → replacement) in `shots.json`; never use them in voice, cards or graphics | auto: `banned` |
| S6 | A statistic had no source | Every card with a number has `src`; every source has a link in `sources.md` | auto: `card-source` |
| S7 | A famous statistic turned out untraceable | Use only figures traced to the original page, with date and quote | manual |
| S8 | Comedy read as cheesy | Understatement and reactions; ban cheering, arms in the air, jumping, grinning at the camera; write the bans into `look` | auto: `look-bans` |
| S9 | Decisions surfaced late and forced re-renders | Ask pace, pronunciation, banned words, subtitle style, deliverables up front, in one round | manual |
| S10 | Changing one word made a section sound stitched | Use the product's real verb everywhere from the start | manual |

## K · Cast and keyframes

| ID | Symptom | Rule | Guard |
|---|---|---|---|
| K1 | The cast drifted after a redo | `--redo` redoes keyframes only; sheets redraw only with `--redo-sheets` | built-in |
| K2 | Same person twice / clone friends | Name and describe each person distinctly; "show each person once" | built-in (cast line) |
| K3 | Same place, different time of day between shots | State the time of day in every `frame` for a shared location, and keep it the same | auto: `time-of-day` |
| K4 | Split frames (two panels) or tablet-shaped phones | Make 3 takes and pick; reject split frames | manual |
| K5 | Impossible physics (objects through objects, spinning flyers) | One simple physical action; state constraints ("stays inside", "never flips") | manual |
| K6 | A keyframe link expired a day later | Serve keyframes from the project's server (`/kf/`), never stored gateway links | built-in |
| K7 | A clip was rendered from the wrong take | Every AI shot has a pick in `picks.json` and that keyframe exists | auto: `picks` |

## C · Clips and remote jobs

| ID | Symptom | Rule | Guard |
|---|---|---|---|
| C1 | Long clips failed with HTML 500s | Synchronous gateway calls die at ~4 min; use async + webhook | built-in |
| C2 | Paid jobs never came back | Health-check tunnel and server before submitting | built-in (`runware.mjs`) |
| C3 | Quick tunnel 503/404 | Start quick tunnels with an empty `--config` | built-in (`webhook.sh`) |
| C4 | A tunnel was left running | `./webhook.sh down` when clips are in and before delivery | manual |
| C5 | HD re-render lost the take people liked | Upscale the exact approved take (SeedVR2) instead of re-rendering | manual |
| C6 | Upscaled faces looked waxy, timing shifted | Don't use Real-ESRGAN-style video upscalers; check frame count is unchanged | auto: `clip-frames` |

## A · Voice, music and sound

| ID | Symptom | Rule | Guard |
|---|---|---|---|
| A1 | Brand mispronounced | Respell in `pronounce`; applied to TTS only | built-in |
| A2 | A line rose at the end, as if a list followed | Regenerate it without `next_text`; keep the take whose ending falls | manual (`ending-takes.mjs`) |
| A3 | An edited line sounded stitched in | Generate every line with neighbouring lines as context; same voice settings for all | built-in |
| A4 | Music paused mid-film | Music brief says "one continuous groove, no breaks"; regenerate takes with gaps | auto: `music-gaps`, `music-brief` |
| A5 | Cuts drifted against the music | Lock music to 120 BPM and start it on a beat | built-in |
| A6 | Music covered the voice, or pumped | 6:1 sidechain, slow release; pad the key | built-in |
| A7 | Music stopped before the end | Pad the sidechain key (`apad`) | auto: `durations` |
| A8 | Audio too quiet or too loud | Final loudness −15 LUFS ±2 | auto: `loudness` |
| A9 | Music muted where it shouldn't be | Only beats marked `muteMusic` go silent | auto: `dropouts` |

## G · Screens and graphics

| ID | Symptom | Rule | Guard |
|---|---|---|---|
| G1 | AI-made UI looked fake | Real recordings of the real app only | manual |
| G2 | Recordings broke after a UI update | Re-runnable specs, ARIA locators, regex for changing labels | manual |
| G3 | Red dev-error badge in a recording | Swap mock text after hydration; hide the dev badge | built-in (helpers) |
| G4 | Phone screen shook | Per-frame perspective crop at 4K, locked frame rate — never `zoompan` | built-in (`compose.mjs`) |
| G5 | Graphics stuttered | Render graphics on the virtual clock, never real-time capture in parallel | built-in (`graphics.mjs`) |
| G6 | A highlight ring landed on the wrong element | Measure layout after entrance animations finish | manual |
| G7 | A card covered a face | Cards top-right or top-left per shot; check every card across its whole shot | manual (contact sheet) |
| G8 | A text pill repeated the voice | Don't put voice-over words in a pill | auto: `pill-echo` |
| G9 | A count-up showed the wrong number in another renderer | Frame-seeking renderers only seek CSS/Web Animations; drive numbers from `document.getAnimations()` time or use `graphics.mjs` (virtual clock) | built-in (`graphics.mjs`) |

## E · Edit

| ID | Symptom | Rule | Guard |
|---|---|---|---|
| E1 | Voice drifted ahead of the picture | Every segment is exactly `sec × 30` frames | built-in + auto: `segment-frames` |
| E2 | Picture and sound lengths differed | Video and audio both equal the script total | auto: `durations` |
| E3 | Someone reviewed an outdated file | Close stale player windows before opening a rebuild | manual |
| E4 | An interrupted command overwrote the approved film | New looks and mixes go to copies; check timestamps after any interruption | manual |
| E5 | A placeholder card shipped | No beat without its clip, recording or graphic in a final build | auto: `placeholders` |
| E6 | A "faster" hardware encoder made builds slower and softer | Measure before switching encoders; on multi-core Apple Silicon keep libx264 (`--fast` = `veryfast` for reviews) | built-in (`assemble.mjs`) |

## T · Subtitles

| ID | Symptom | Rule | Guard |
|---|---|---|---|
| T1 | A name was misspelled in subtitles | Display the script's words; timings only from recognition | built-in (`align-words.py`) |
| T2 | A line left a one- or two-word tail | Sentence-first, phrase-aware line breaks | built-in + auto: `subs-tails` |
| T3 | Subtitles moved around the frame | Always bottom centre; move cards instead | built-in |

## D · Delivery

| ID | Symptom | Rule | Guard |
|---|---|---|---|
| D1 | A QR code might not scan | Decode at 1320, 600, 300 and 180 px before shipping | built-in (`qr/verify.mjs`) |
| D2 | YouTube ignored the chapters | First chapter at 0:00, every chapter ≥ 10 s; recompute after any intro change | manual |
| D3 | "Black and white" was read as a solid silhouette | B/W logo keeps detail: map colours to black or white, flip details that vanish | manual |
| D4 | Project names leaked into a shared plugin | Lessons and examples stay generic; scan before every push | manual (`learn` skill) |
