---
name: music-video
description: Make a full music video with word-timed lyric subtitles from a song (a Suno track, or an audio file) or from just a prompt (lyrics and song generated first). Song timing drives everything — storyboard per lyric line, characters from photos, keyframes, clips sized to their slots, beat-snapped cuts, transitions, titles, subtitles and an HD master. Use when someone asks for a music video, lyric video, song video or a video for a birthday, birth or wedding song.
---

# Music video

> Lessons: every section of the plugin's `LESSONS.md` applies (K, C, A, E and T most). Read them first; a new defect goes through the **learn** skill.

The song is the clock. Get its timing first, decide everything visible up front (style, cast, subtitle look, titles) in **one** round with the person, and the rest runs without rework.

## 0. One round of decisions (ask all at once)

1. **Song:** an existing track (a Suno link or ID, or an audio file), or a prompt to write one (theme, names, language, mood, length)?
2. **Visual style** in one line (e.g. "3D animated fairytale musical", "live-action 35mm indie") and the aspect ratio.
3. **Cast:** who appears, plus a reference photo for each real person. Is a likeness wanted, or a stylised character?
4. **Subtitles:** language and script direction, style (default Pop-up Theater), size, position.
5. **Titles:** a title card at the start, and section titles? Font and colour.
6. **Ending:** how it closes (e.g. a pull-back into a storybook).
7. **Budget and quality:** 720p drafts plus upscale (cheap), or native 1080p for key scenes.

## 1. Song

- **From a prompt:** write lyrics (with phonetic hints for names in non-English languages), then generate in Suno with a style prompt. Iterate with in-place edits on the chosen version; don't regenerate the whole song for one line.
- **Timing pack** (Suno MCP `https://api.suno.com/mcp`):
  - `library-search` finds the track.
  - `audio-retrieve` gets the lyrics.
  - `audio-lyrics-alignment` gets word timings.
  - `audio-analysis` gets beats, sections and key.
  - Without Suno, use `librosa` beat tracking plus Whisper.
- **Fix the timing before storyboarding:** split off the vocals (Demucs), run Whisper on them, and align to the clean lyric sheet (subtitles skill). This catches lines the audio sings but the lyric sheet misses, and repeated choruses.
- Map sung spellings to the proper written lyric for display.

## 2. Storyboard (`storyboard.json`, the `shots.json` of a music video)

- **One scene per lyric line or musical phrase.** Each scene has the lyric (original and translation), action, camera, transition, a keyframe prompt and a motion prompt.
- **Slot = the time from this line's cut to the next.** A cut lands on the beat nearest to 0.1s before the line starts.
- **Transitions by structure:** dissolves at section changes, a white flash into each chorus, continuous motion where scenes link (last frame of one → first frame of the next).

## 3. Characters and keyframes (cast-and-keyframes, with these specifics)

- Sheets from photos with an image model that takes reference images (Seedream 5.0 Pro edit: up to 10 references, 2560×1440). Group sheets for crowds of friends; edit a sheet in targeted steps ("change only friend #4's face") instead of regenerating it.
- A cartoon-style reference keeps a stylised look from drifting photoreal.
- Anchor the style on every keyframe, e.g. "Still frame from a high-end 3D animated fairytale musical feature film, cinematic 16:9, warm magical lighting, rich saturated colours, characters must match the attached character model sheets exactly, no text, no letters, no watermark."
- Check for continuity errors the story implies (a character's look matching where the story is in time, no stray extras in an empty-room shot).

## 4. Clips (animate-clips, with these specifics)

- Drafts: Seedance 2.5 image-to-video at 720p. Duration = the slot rounded up (4–10s). The keyframe is the first frame; use an end frame for linked shots.
- Finals: either native 1080p for key scenes (Seedance 2.0; it may refuse likeness-heavy images, so keep those on 2.5) or the approved 720p drafts AI-upscaled (ByteDance video upscaler: 720p → 4K, scaled down to 1080p). Upscaling approved drafts is cheaper and keeps the takes people liked.
- Every motion prompt ends with the style line (e.g. "3D animated fairytale musical film style, smooth expressive character animation, consistent character faces, cinematic").
- Review drafts on a page beside their lyric before paying for finals.

## Speed for music videos

- Start the timing pack, the lyric translation and the character sheets **at the same time**; the storyboard needs only the timings.
- Render keyframes for all scenes at once (each starts when its sheets exist), then **submit all clips at once** with `--wait`.
- While clips render, prepare the title cards and run a subtitle dry-run (`SUBS_DUMP=1`), so the edit and subtitles run the moment the clips land.
- Redo flagged scenes in one batch.

## 5. Edit (one script, no hand edits)

- Conform each clip to its slot: slow it slightly if short, trim it if long, never freeze.
- Cuts snap to beats; apply the transitions from the storyboard; add title cards.
- The output is exactly as long as the song; the song is the only audio, untouched.
- **Patching later:** to replace one scene, re-encode only its time range and stream-copy the rest and the audio. That's fast and lossless elsewhere.

## 6. Subtitles

Pop-up Theater (subtitles skill), driven by the corrected word timings: each word springs in as it's sung, one colour per line, in the right script direction. Render to a separate subtitled master.

## 7. Deliver

Clean and subtitled masters, each at full quality and a small sharing size; a short intro or title clip; a QR code and description if it's going online (deliver skill). Keep a folder with the song files, storyboard, sheets, keyframes, clips, edit list and code, so any scene can be redone later.

## Typical cost

About $130 for a 3–4 minute animated video with ~35 scenes (mostly 720p drafts, plus ~8 native 1080p scenes); local steps cost nothing. Upscaling every draft instead of native 1080p cuts that by about a third.
