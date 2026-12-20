---
name: voice-and-music
description: Generate the voice-over, music bed and sound design for a video — natural-sounding TTS lines with correct pronunciation and falling endings, gap-free music locked to the edit's beat, ducking under the voice, a sound logo, a drum roll, a silent intro and final loudness. Use for narration, background music, sound effects or any audio complaint (pauses, stitched lines, music dropping out, music too loud, off-rhythm).
---

# Voice and music

> Lessons for this stage: section **A** of the plugin's `LESSONS.md`. Read it first; a new defect goes through the **learn** skill.

## Voice-over (ElevenLabs multilingual v2 via fal, `fal-ai/elevenlabs/tts/multilingual-v2`)

- Narrator: set in `shots.json` → `voice: {"name", "speed"}` (default ElevenLabs "Liam" at 1.12), stability 0.5, style 0.35. **Same settings for every line**, or the narrator changes between lines.
- **Generate each line with its neighbours as context** (`previous_text`, `next_text`), so the read flows as one take. Without this, an edited line sounds stitched in.
- **Exception: a line that must end as a statement.** Generate it without `next_text`, make 4 takes, and keep the one whose last word falls most in pitch: `node record/ending-takes.mjs <env> <id>` (uses `record/ending-pitch.py`). A rising end (+5 semitones) makes a sentence sound like the start of a list.
- **Pronunciation by respelling**: `"pronounce": {"Acme": "AK-mee"}` in `shots.json`; applied only to the TTS text. Subtitles keep the real spelling.
- **Never trim pauses to make a line fit.** Silence removal sounds spliced. If a line overruns, give the beat another second or cut words. The builder only trims as a last resort, and then gently (pauses over 0.5s down to 0.4s).
- After any VO change, check every line: `duration + voAt <= sec`.

## Music

- `fal-ai/elevenlabs/music`, instrumental. The brief must say **"one continuous groove: the drums and bass never stop, no breaks, no breakdowns, no pauses, no silent bars"**. Generated tracks otherwise compose silent breaks (0.4s, 0.8s, even 3s) that sound like the music pausing.
- **Gap check, automatic:** after each take, run `silencedetect` (−40 dB, 0.15s). Any gap before the end means regenerate (up to 4 tries). Silent intros fail too.
- Ask for 5s longer than the film; the beat lock shortens it slightly.
- **Lock to the edit:** measure tempo and first beat (`record/beats.py`: spectral-flux onsets → autocorrelation → best grid phase), then `atempo=120/bpm` and trim to the first beat. At 120 BPM a beat is 0.5s, so every whole-second cut lands on a beat. Verify by re-measuring the placed music against the cut times; expect a worst case under 0.07s.
- **Ducking under the voice:** `sidechaincompress=threshold=0.025:ratio=6:attack=30:release=450` (6:1 was preferred over 4:1; 8:1 with a fast release pumps). Pad the voice key with `apad`, or the music cuts out when the last line ends.
- Base music volume 0.5. Fade out over the last 2s.
- **Final loudness:** `loudnorm=I=-15:TP=-1.5:LRA=11`, stereo 48 kHz AAC (loudnorm alone outputs mono 96 kHz).

## Sound design (`fal-ai/elevenlabs/sound-effects/v2`)

- **Sound logo:** "two clean bright notes, a quick rising major third on a warm marimba with a soft bell shimmer, very short, no reverb tail", 1.2s. Play it on the signature graphic beat and when the logo lands: add it to those beats' `sfx` in `shots.json`, e.g. `"sfx": [{"file": "sonic-logo.mp3", "at": 1.9, "vol": 0.8, "len": 1.2}]` (files in `sfx/`).
- **Drum roll:** "tight snare drum roll building in tension, game-show suspense, ends abruptly with no cymbal", trimmed (`len`) to stop exactly on the reveal. Mark that beat `"muteMusic": true` so the music drops out under it.
- **Silent intro:** mark leading beats `"silent": true`; the music is delayed by their length (whole seconds keep the beat grid).

## Checks

```bash
ffmpeg -i film.mp4 -af ebur128 -f null -                                  # loudness ≈ −15 LUFS
ffmpeg -i out/music.mp3 -af silencedetect=n=-40dB:d=0.15 -f null -       # no gaps before the end
ffmpeg -i film.mp4 -af "asetnsamples=48000,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level" -f null -   # per-second level, look for dropouts
```

Songs with vocals for a music video come from Suno; see music-video.
