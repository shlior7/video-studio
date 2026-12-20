---
name: deliver
description: Package a finished video for release — final masters and copies, a short logo intro clip, a scannable QR code with a logo in the centre (colour or black-and-white), YouTube title, description with valid chapters and source links, AI disclosure, and a creative-direction document for future work. Use when exporting, publishing or sharing a video, making a QR for it, or writing its YouTube copy.
---

# Deliver

> Lessons for this stage: section **D** of the plugin's `LESSONS.md`. Read it first; a new defect goes through the **learn** skill.

## Files

- First, `./webhook.sh down` in the project folder (a no-op if it is already stopped), so no tunnel outlives the video.
- **Masters:** 1080p H.264 (CRF 18, faststart), stereo 48 kHz AAC. Clean and subtitled versions, with and without an intro, if those were made.
- **Intro clip on its own:** the silent logo beat as an mp4 with a **silent audio track** (`anullsrc`), so editors treat it as a normal clip.
- Open files for the person with `open <file>`, closing stale player windows first. In remote sessions, share the file instead (e.g. `coderplex-ctl share`).

## QR code with a logo (`qr/make-qr.mjs` → `qr/compose-qr.py` → `qr/verify.mjs`)

1. `node qr/make-qr.mjs "<url>"`: error correction **H** (30%), which writes the module matrix.
2. Logo:
   - **Black and white** means the full logo's detail with no colour, not a solid silhouette. Map each pixel to the nearest logo colour, then to black or white:
     - outlines, dark fills and dark-green ticks → black
     - light fills → white
   - Flip any detail that would vanish (e.g. a white detail sitting on an area that becomes white) to black.
   - Clean specks with a median filter.
   - A solid silhouette is a separate option (flood-fill the exterior, fill the rest black).
3. `python3 qr/compose-qr.py`: clears a centre square of an odd number of modules, about 26% of the width (≈7% of the area), clear of the finder and alignment patterns, and places the logo at 86% of it. Writes PNG (1640px) and SVG.
4. `node qr/verify.mjs`: **decode at 1320, 600, 300 and 180px**. Ship only if all four return the exact URL.
5. Keep the old QR when the link changes (`…-<oldid>.png`).

## YouTube copy

- **Title:** brand + tagline, under 60 characters.
- **Description:**
  - the pitch in 2–3 short paragraphs, in the brand's allowed words
  - chapters
  - sources **with links**
  - a disclosure line: "Product screens are from a working demo; the data shown is simulated. People and places are fictional. Made with AI-generated video, voice and music."
  - context (event or campaign) and 3–4 hashtags
- **Chapters:** the first at 0:00, each at least **10 seconds** long or YouTube ignores them all. An intro shifts every timestamp; recompute from `shots.json`.
- Remind the person to tick "Altered or synthetic content" in YouTube Studio.

## Creative direction document

For brands that will get more creative, write `CREATIVE-DIRECTION.md` from the project's decisions:

- what it is, the name and pronunciation, the tagline
- story beats and audiences
- must and never words
- tone, colour, type and logo usage
- the film look and cast, how to show the product
- sound, on-screen text rules
- assets made so far, and ideas for next pieces

This is what makes the next video fast.
