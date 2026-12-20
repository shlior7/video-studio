# video-studio

A Claude Code plugin for making AI-produced videos end to end: pitch films and ads, product demos, explainers, and music videos with word-timed lyric subtitles. It's distilled from real productions (a 2-minute pitch film and a 3–4 minute animated music video) and encodes the decisions that took many rounds of adjustment there, so the next video gets them right the first time.

## Install

```bash
claude plugin marketplace add shlior7/video-studio
claude plugin install video-studio@video-studio-local
```

From a local clone instead: `claude plugin marketplace add <path-to-clone>`.

Then ask for a video. The `video-studio` skill picks the route; `music-video` handles songs.

## A mistake never happens twice

- **`LESSONS.md`**: every mistake made so far, by stage, each with its rule and its guard.
- **`scripts/project-template/checks.mjs`**: the guards that a machine can run (voice rate and fit, colons, banned words, stat sources, time-of-day continuity, picks, music gaps, frame-dropping upscales, exact segment frames, durations, placeholders, loudness, dropouts, subtitle tails). `assemble.mjs` runs them before and after every build, and errors stop the build.
- **The `learn` skill**: any new defect is fixed, recorded as a generic lesson, given the strongest guard possible (impossible by default > caught automatically > on the checklist), proven against the bad case, and pushed to this repo.

## Skills

| Skill | Stage |
|---|---|
| `video-studio` | Start here: pick the workflow, one round of questions, project setup, review gates, cost |
| `story-and-script` | Story structure, voice-over rules, banned words, sourced stats, `shots.json` |
| `cast-and-keyframes` | Character and location sheets, keyframes with takes, continuity fixes, green-screen plates |
| `animate-clips` | Image-to-video, async webhooks through a tunnel, redoing a shot, upscaling exact takes |
| `voice-and-music` | Context-aware TTS, pronunciation, falling endings, gap-free beat-locked music, ducking, sound logo |
| `screens-and-graphics` | Real UI recordings, shake-free phone compositing, HTML motion graphics, stat cards |
| `edit-and-assemble` | Frame-exact assembly at 480p/1080p, rhythm, measurements, versioning |
| `subtitles` | Word timings (speech or song), script alignment, phrase-aware lines, Pop-up Theater renderer |
| `music-video` | Song or prompt → timing → storyboard per lyric → cast → clips → beat-snapped edit → subtitles |
| `deliver` | Masters, intro clip, verified QR with logo, YouTube copy and chapters, creative-direction doc |
| `learn` | Fix a defect, record the lesson, add a guard, publish: so it never happens twice |

`scripts/project-template/` is a working project: copy it, run `npm i`, write `shots.json`.

---

## Lessons from production

### Tools that did the work

| Need | Tool |
|---|---|
| Stills (sheets, keyframes, plates) | Gemini 3 Pro image via the Wix AI Gateway, with reference sheets |
| Motion | HappyWan Prime (Runware async + webhook; fal sync for ≤3s), Wan 2.5 for probes |
| Upscaling an exact take | SeedVR2 on fal (best); Topaz (soft); Real-ESRGAN-style (waxy, drops frames) |
| Voice | ElevenLabs multilingual v2 via fal, "Liam" at 1.12×, with neighbouring lines as context |
| Music and sound | ElevenLabs Music and Sound Effects via fal |
| Word timings | ElevenLabs speech-to-text via fal, aligned to the script |
| Screens | Playwright via the demo-recorder plugin; real app, seeded demo state |
| Graphics, cards, subtitles | HTML + headless Chromium → video or transparent PNGs |
| Edit | ffmpeg (ffmpeg-static, because Homebrew's build lacked `drawtext`); Python + numpy for analysis |
| Webhooks for remote models | a local Node server behind a cloudflared quick tunnel |

### Mistakes and how they were solved

| Symptom | Cause | Fix (now built in) |
|---|---|---|
| Gateway rejected images, saved files were 91 bytes | Media goes as URLs both ways, not bytes | Pass reference URLs; download returned URLs |
| 5s clips failed with HTML 500s | Synchronous gateway calls reset at ~4 min | Async jobs with a webhook through a tunnel |
| Paid jobs never came back | The tunnel or webhook server had died; polling is forbidden | Health-check tunnel and server before each batch; serve keyframes from your own server |
| Quick tunnel returned 503/404 | A named-tunnel config in `~/.cloudflared` | Start quick tunnels with an empty `--config` |
| Keyframes failed a day later | Gateway image links expire after ~24h | Serve keyframes from the webhook server at `/kf/` |
| Clones, duplicate people, day/night jumps, side-by-side instead of passing, objects passing through each other, flying objects flipping | Under-specified prompts | Name and describe each person; state time of day; freeze the moment; choose physical actions; state constraints |
| Cast drifted after a redo | `--redo` redrew the character sheets | Sheets redraw only with `--redo-sheets` |
| Cheesy celebrations | Default AI acting | Tone rules in the look: understatement and reactions; ban cheering and jumping |
| Voice paused mid-line | A colon in the line | No colons; one sentence |
| A line sounded like it was going to list more | Rising final pitch | Regenerate as a final sentence and keep the take whose ending falls most |
| A changed word sounded stitched in | Line generated alone, then its pauses trimmed | Generate with neighbouring lines as context; never trim pauses, lengthen the beat instead |
| Brand name mispronounced | TTS guess | Respelling map (e.g. "Acme" → "AK-mee") applied only to TTS |
| Music "paused weirdly" | The generated track had silent breaks | Prompt for one continuous groove; detect gaps and regenerate automatically |
| Timing felt off | Music at 117.8 BPM against whole-second cuts | Measure the beat, stretch to 120 BPM, start on a beat: cuts land within 0.06s |
| Music pumped or covered the voice | Ducking too hard, or too soft | 6:1 sidechain with a slow release; pad the voice key |
| Music stopped 0.9s early | The sidechain ended with the last voice line | `apad` on the key |
| Voice drifted 0.5s ahead of the picture | Overlays dropped one frame per segment | Pad every segment to an exact frame count |
| Phone screen shook | `zoompan` snaps to whole pixels, and a 25fps plate fought a 30fps recording | Per-frame perspective crop at 4K, locked frame rate, eased push-in |
| Phone UI unreadable | Built at 720p, then zoomed (upscaled) | Build at 4K, crop down |
| HD re-render lost a funny take | A re-render is a new performance | Upscale the exact 480p take (SeedVR2) |
| Upscale looked waxy, timing shifted | Real-ESRGAN-style upscaler, which also dropped frames | SeedVR2 |
| Screens broke after a UI update | Selectors and flows changed | Re-runnable specs plus a cached latest worktree; ARIA locators; regex for changing labels |
| Red "Issues" badge in recordings | Mock-name swap before hydration | Swap after load; hide the dev badge |
| Demo labels and real faces on screen | Product and data-feed defaults | Hide labels (never reword); strip feed images |
| Cards covered faces | Fixed positions | Top-right by default, top-left per shot, narrow cards; check the whole shot |
| Subtitles split "…a new jacket / at the shop." | Fixed word-count splitting | Sentence-first, phrase-aware breaks |
| The person reviewed an old file | Player kept the old copy open | Close stale player windows before opening rebuilds |
| An interrupted command overwrote the main film | `cp` ran before the stop | Check timestamps; rebuild the main from inputs; save new renders as copies |

### Speed: measured on the 2-minute film

| Step | Before | After | How |
|---|---|---|---|
| 1080p assembly (with checks) | 67s | **40s**, **21s** with `--fast` | One ffmpeg pass per segment at final quality, in parallel; the final step copies the video; beat analysis and music checks cached; post-checks in parallel |
| 480p assembly | 19.7s | **8.4s** | Same |
| 9 motion graphics | 63s | **17s** | Virtual-clock rendering on 4 pages (also smoother: no dropped frames) |
| Subtitles | 77s | **30s** | 8 time ranges on parallel pages; only the subtitle band is captured (fast CDP screenshots); each range burns its own part of the film, joined by stream copy |
| Phone composites | 35s | 30s | Pieces in parallel (4K is CPU-bound) |
| Keyframes | sheets, then 4 at a time | pipelined, 8 at a time | Each keyframe starts when its own sheets exist |
| Clip submission | one by one | all at once | Runware renders in parallel; health check before paying; `--wait` to chain |
| Voice + music | music after voice | together | All remote audio starts with the clips |

Tried and rejected (Apple M4 Pro, 14 cores):

| Idea | Result |
|---|---|
| Hardware H.264/HEVC encoding (VideoToolbox) | **Slower and worse**: 15s at SSIM 0.990 vs libx264 `veryfast` 8s at 0.995 on a full 2-minute re-encode. Multi-core x264 wins; keep it |
| HyperFrames for motion graphics | 13s for one 5s graphic (ours: 17s for nine), and JS-timer animations (count-ups) render wrong. Good for GSAP-authored scenes, not ours |
| Rust instead of Node | No real gain: the time is in ffmpeg, Chromium and remote models, not in the scripts |

Parallel real-time capture drops frames (g06 lost 20% of its distinct frames). That's why graphics moved to a virtual clock, and why UI recordings stay sequential.

### What made it slow, and what the plugin does instead

- **Decisions surfaced late:** pace, pronunciation, banned words, subtitle style, the card position. → One question round up front (`video-studio`, `music-video`).
- **Defaults that needed tuning:** voice settings, ducking, music brief, subtitle size and breaks, push-in, card style. → Those are now the defaults.
- **Fragile remote jobs.** → A health-checked webhook path, a self-served keyframe host, and a fal fallback.
- **Eyeballing.** → Measurements for duration, overruns, beat offsets, shake, loudness and gaps after every build.
- **Waiting on one job at a time.** → Everything independent runs concurrently (see `video-studio` § Speed).

## Music videos

The `music-video` skill makes the whole song-to-video pipeline routine:

1. Song timing first: Suno alignment, beat analysis, then a timing fix from Demucs + Whisper.
2. One scene per lyric line, with cuts snapped to the beat nearest each line.
3. Sheets from photos, then keyframes, then 720p drafts on a review page.
4. Finals: native 1080p for key scenes, or upscale the approved drafts.
5. A one-script edit with structural transitions and title cards.
6. Pop-up Theater subtitles.
7. Patching a single scene by re-encoding only its range.

## License

MIT: see [LICENSE](LICENSE).
