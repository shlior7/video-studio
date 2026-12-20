---
name: edit-and-assemble
description: Build the cut from shots.json — clips, screens, graphics, cards, voice, music and sound effects — at 480p for review or 1080p for final, frame-accurate and on the beat, then verify it with measurements instead of eyeballing. Use when assembling or rebuilding a video, fixing sync drift, timing, rhythm, shaky or soft shots, or comparing versions.
---

# Edit and assemble

> Lessons for this stage: section **E** of the plugin's `LESSONS.md`. Read it first; a new defect goes through the **learn** skill.

Script: `node assemble.mjs <env> --skip-clips [--out 1080] [--duck 4|6] [--no-music] [--jobs N] [--fast]` → `out/cut-480p.mp4` or `out/cut-1080p.mp4`. Copy the approved cut to a stable name (e.g. `out/<project>-1080p.mp4`) and keep the previous one in `out/old/`.

## Speed (built in)

- Clips (fal), voice lines and the music track **start together**; the edit waits only for what each step needs.
- **Segments encode in parallel** (`--jobs`, default half the cores), **one ffmpeg pass each** (base, card overlay and frame padding in one filter graph) straight at delivery quality, so the final step **copies the video stream** and only adds audio. No full-film re-encode.
- `--fast` uses x264 `veryfast` instead of `medium` (same CRF; SSIM 0.99 vs the slow build, files a bit bigger). Use it for review builds; drop it for the master.
- Beat analysis is cached in `out/music.beats.json` and the music-gap check in `out/.music-checked` (both keyed by the music file's mtime); post-checks run concurrently.
- Measured on a 2-minute film, checks included: 1080p **67s → 40s, 21s with `--fast`**; 480p **19.7s → 8.4s**.
- Don't switch to the hardware encoder (VideoToolbox) for speed: on Apple Silicon it was slower than multi-core libx264 and lower quality (LESSONS E6).

## What it does, and why each part exists

- **One segment per beat, exactly `sec × 30` frames.** Overlays and looped stills drop the last frame; 14 dropped frames made the voice drift 0.47s ahead by the end. Every segment is padded (`tpad=stop_mode=clone`) and cut with `-frames:v`.
- AI clips: a short clip is **slowed slightly to fit, never frozen**; a long clip is trimmed.
- Screens and graphics: fitted inside the frame on the light background colour.
- Cards slide up and fade in at 0.3s and fade out 0.3s before the cut.
- Voice: each line at `beat start + voAt` (default 0.1s).
- Music, beat lock, ducking, sound effects and loudness are described in voice-and-music.
- `--out 1080` reads `out/clips1080/` and falls back to 480p clips.

## Rhythm

- Whole-second beats plus music locked to 120 BPM put every cut on a beat. Re-measure after changing the music: `python3 record/beats.py <ffmpeg> <music> <cut times…>` and check the offsets.
- A line can land later inside its shot (`voAt`) when the joke needs the action first.

## Verify every build

```bash
ffprobe -v error -show_entries stream=codec_type,duration -of csv=p=0 out/cut-1080p.mp4   # both equal the script total
```

- **Overruns:** for each line, `vo duration + voAt <= sec`.
- **Contact sheet:** one frame per beat at 60% in (`tile=6x5`). Look for covered faces, day/night jumps, a placeholder left in.
- **Phone shots:** shake metric by phase correlation on a background patch (target < 0.1px frame-to-frame acceleration at 960px width).
- **Audio:** loudness, dropouts, and that the music doesn't stop early.
- To find where a line is said in an old cut, cross-correlate the voice file with the cut's audio.
- Close stale player windows before opening a rebuilt file (`osascript -e 'tell application "QuickTime Player" to close every document saving no'`). People often review an outdated copy.

## Versions

- A change the person hasn't seen gets its own file (`…-quieter-music.mp4`, `…-intro.mp4`). Make it the default only after they choose.
- If a command that writes the main file is interrupted, check timestamps: it may already have overwritten the main version. Restore it from the inputs (the build is deterministic) and save the new render as the copy.
