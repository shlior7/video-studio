---
name: video-studio
description: Start here for any AI-made video — a pitch film or ad, a product demo, an explainer, or a music video from a song or a prompt. Picks the workflow, sets up the project from the template, and runs the review gates (keyframes → 480p draft → 1080p final) so the person approves cheap stages before the costly ones. Use when someone asks to make, produce, cut or redo a video, film, ad, trailer, demo video or music video.
---

# Video studio

You produce a finished video with AI stills, AI motion, real screen recordings, generated voice and music, and ffmpeg. Each stage has its own skill; this one decides the route and keeps the gates.

## 1. Pick the workflow

| They want | Route (skills in order) |
|---|---|
| Pitch film, ad, brand story | story-and-script → cast-and-keyframes → animate-clips → voice-and-music → screens-and-graphics (if there's a product) → edit-and-assemble → subtitles → deliver |
| Music video from a song, or from a prompt | **music-video** (it runs the others in the right order, with the song as the clock) |
| Product demo / walkthrough | screens-and-graphics (desktop, captioned) → voice-and-music (optional) → deliver |
| Explainer / data story | story-and-script → screens-and-graphics (motion graphics) → voice-and-music → edit-and-assemble → subtitles |

## 2. Ask these up front (one round, then go)

Every question below cost a full re-render when it was answered late:

1. **Length and pace.** Target seconds; "fast" means ≤3 words/second of voice and 2–4s shots.
2. **Audience and the one thing they must remember.** Write it as the tagline now.
3. **Words that are banned** (legal, brand, competitors, provider names) and words to use instead.
4. **Pronunciation** of the brand and any names. Put respellings in `shots.json` → `pronounce`.
5. **Tone in one line**, plus one thing that's off-limits (e.g. "dry and funny, never cheesy, no cheering").
6. **Real data?** If yes, every number needs a source on screen and a link in the description.
7. **Product screens?** Real recordings only. Phone-in-hand for story, desktop for clarity.
8. **Subtitles?** Style and position (default: Pop-up Theater, bottom centre).
9. **Deliverables:** 16:9 1080p, plus intro clip, QR, YouTube copy, social cuts?

## 3. Set up the project

```bash
cp -R "${CLAUDE_PLUGIN_ROOT}/scripts/project-template" ~/Movies/<project> && cd ~/Movies/<project> && npm i
cp shots.example.json shots.json   # then write the real shot list (story-and-script)
```

- Keep the project **outside any git repo**. Media is large, and credentials must never be committed.
- Generation credentials come from an env file passed as the first argument to each script. Never copy keys into the project or into chat.
- Work in `out/`; keep old versions in `out/old/` instead of deleting.

## 4. Lessons and checks (every project)

- Read the relevant section of the plugin's `LESSONS.md` before each stage; every past mistake is there with its rule.
- `node checks.mjs pre` after writing or changing `shots.json`; `assemble.mjs` also runs it before every build (errors stop the build) and runs `checks.mjs post` on every cut.
- Any new defect, from the person or a measurement, goes through the **learn** skill: fix it, add the lesson, add a guard, publish. A mistake must not happen twice.

## 5. The gates (never skip)

| Gate | What the person sees | Cost if wrong later |
|---|---|---|
| **Story + script** | Shot list with voice-over per beat, timings summing to the target | everything |
| **Keyframes** | One still per shot beside its line, in story order (a review page) | clips |
| **480p draft** | Full cut with real voice, music, cards and placeholder graphics | 1080p clips (~$0.85–1.15 each) |
| **1080p final** | Only after the draft is approved; upscale exact takes they liked instead of re-rolling | — |

**Any change the person hasn't seen yet** (a mix, a look, a layout) is rendered as a **separate copy** to compare. Never overwrite the version they're reviewing.

## 6. Speed: run everything that doesn't depend on something else at the same time

Wall-clock time is mostly waiting on remote models. The rule: **never wait on one job when another can start.**

```text
script ─► sheets ─┬─► keyframes (each starts when ITS sheets exist) ─► clips (all submitted at once, async)
                  │                                                     │
                  └─ while those run: voice lines + music + sound fx ───┤  (all remote, all at once)
                     screen recordings + graphics + cards (local) ──────┤
                                                                        ▼
                                                     segments encoded in parallel ─► copy-mux ─► subtitles (parallel pages)
```

| Step | Built-in concurrency | Flag | Measured on a 2-minute film |
|---|---|---|---|
| Sheets + keyframes | One shared limiter; each keyframe starts as soon as its own sheets exist | `keyframes.mjs --parallel 8` | was sheets-then-4-at-a-time |
| Clips | All submitted at once; health check first; `--wait` blocks until all arrive | `runware.mjs --parallel 16 --wait 20` | 16 clips arrived within one model run |
| Voice, music, clips (fal) | Start together; the edit waits only for what it needs | — | music no longer waits for voice |
| Segment encodes | Parallel across cores, final quality once; the last step copies video | `assemble.mjs --jobs N [--fast]` | 1080p 67s → **40s** (**21s** `--fast`); 480p 19.7s → **8.4s** |
| Phone composites | All pieces in parallel | `compose.mjs --jobs N` | 35s → 30s |
| Motion graphics | Virtual clock, frame-exact, several pages at once | `GRAPHICS_JOBS=4` | 63s → **17s**, and smoother (no dropped frames) |
| Subtitles | Band-only capture on parallel pages; each range burns its own slice | `SUBS_JOBS=8` | 77s → **30s** |

- **Run long remote batches in the background** (shell background or `--wait` in a background command) and keep working on local steps: screens, graphics, cards, the review page.
- **Batch redo requests.** If the person flags three shots, regenerate all three keyframes and clips in one run, not three.
- **Use subagents for independent research** (sources for stats, lyrics translation), in parallel with production.
- **Rate limits:** on HTTP 429 or gateway errors, halve the parallel setting and retry only the failures.
- Not faster here: hardware encoding (VideoToolbox) and HyperFrames — see the README's "Tried and rejected".
- Real-time capture must never run under load: render graphics on the virtual clock (done for you), and keep UI recordings sequential.

## 7. After every build, verify (don't trust a green exit)

- `ffprobe` video and audio durations both equal the script total.
- No voice line runs past its beat (`edit-and-assemble` has the check).
- A contact sheet of one frame per beat: no face covered, no day/night jump, no stray text.
- Loudness about −15 LUFS. No silence where music should be.

## 8. Cost and time (December 2026 prices)

| Item | Approx. |
|---|---|
| Keyframe (Gemini image) | cents each |
| 480p clip, 3s (HappyWan Prime via Runware or fal) | $0.10–0.34 |
| 1080p clip, 3–4s (Runware) | $0.85–1.15 |
| AI upscale of a 3s clip (SeedVR2) | $0.15 |
| TTS line | ~$0.01 |
| Music track | ~$0.10 |
| Full 2-minute film | ≈ $20–25 incl. retries |

Tell the person the cost before any batch over ~$5.
