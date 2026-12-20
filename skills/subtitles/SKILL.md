---
name: subtitles
description: Add word-timed animated subtitles to a video — word timings from speech or a song, alignment to the script's exact spelling, phrase-aware line breaks, and a "Pop-up Theater" renderer (each word springs in as it's spoken, one colour per line) burned in with ffmpeg. Use for captions, subtitles, lyric subtitles or karaoke-style text on any video or music video.
---

# Subtitles

> Lessons for this stage: section **T** of the plugin's `LESSONS.md`. Read it first; a new defect goes through the **learn** skill.

## 1. Word timings

- **Narration:** speech-to-text with word timestamps (`fal-ai/elevenlabs/speech-to-text`) on each voice line: `node record/words.mjs <env>` → `out/vo/<id>.words.json`. Lines are served to the model through the tunnel (`/vo/`).
- **Songs:** separate the vocals first (Demucs `htdemucs`, two stems), then run Whisper with word timestamps on the vocal stem. Use a language-specific Whisper where it exists (e.g. ivrit.ai `whisper-large-v3-turbo-ct2` for Hebrew). Suno's own lyric alignment is a good first pass but can miss repeated or unlisted lines.
- **Always display the script's words, with the audio's timings.** Recognition misspells names and hears TTS respellings as written; `align-words.py` maps respellings back using `pronounce` from `shots.json`. `record/align-words.py` aligns script and heard words (difflib on normalised tokens), spans hyphenated words, and splits merged ones. For songs, map sung spellings (stretched syllables, phonetic spellings) to the proper written lyric the same way.

## 2. Lines

Rules (`record/subs/render.mjs`, each fixed a real complaint):

- One line per sentence when it fits (≤ 6–7 words).
- Longer sentences break at a comma; otherwise at the best phrase boundary near the middle:
  - **never after** a, the, in, his, what, a number word…
  - **preferably before** at, on, in, what, into, and…
- Never leave a one- or two-word tail ("…a new jacket" / "at the shop.").
- A line shows from its first word until the next line starts, or 0.55s after its last word.
- Print all lines without rendering: `SUBS_DUMP=1 node record/subs/render.mjs x y`. Read the list before burning.

## 3. Look: "Pop-up Theater"

- Each word springs in when spoken: scale 0.35 → 1 with overshoot (easeOutBack), a small rise and tilt, over 0.32s; the line fades out at the end.
- One colour per line, cycling light tints that read on any footage (white, mint, coral), bold display font, dark outline (`-webkit-text-stroke` with `paint-order: stroke fill`) and a soft shadow.
- **Position: bottom centre, always.** Move cards away from the subtitles rather than the reverse.
- Size: 54px on 1080p for a film (66px felt too big). A music video can go bigger.
- Right-to-left languages: render words right to left and use a font with full coverage (e.g. Secular One for Hebrew).

## 4. Render

`node record/subs/render.mjs <in.mp4> <out.mp4>`

- Headless Chromium renders `subs.html` at each frame time and returns a signature of what's visible. A frame is screenshotted only when something changed (about half the frames for a 2-minute film), as a transparent PNG.
- The film is split into `SUBS_JOBS` time ranges (default 8), each rendered on its own page into a transparent clip (qtrle with alpha). Only the subtitle band is captured (bottom 320 px, or the full frame if any line isn't at the bottom), with CDP's fast screenshot mode. Each range then burns its clip into its own slice of the film; the slices are joined by stream copy, with the audio copied from the film. A 2-minute 1080p film renders in about 30s (77s on one page). `SUBS_FAST=1` uses `veryfast` for previews.
- Always write a new file (`…-subtitled.mp4`); keep the clean version.
