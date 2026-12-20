---
name: cast-and-keyframes
description: Generate consistent character and location sheets and one keyframe still per shot (the first frame each video clip starts from), with takes, a review page and fixes for common AI-image defects. Use when designing a cast, making or redoing keyframes, or when faces, sets or continuity drift between shots.
---

# Cast and keyframes

> Lessons for this stage: section **K** of the plugin's `LESSONS.md`. Read it first; a new defect goes through the **learn** skill.

Script: `node keyframes.mjs <env> [--only ids] [--redo] [--takes n] [--redo-sheets] [--parallel 8]`. Every gateway call shares one limiter; each keyframe starts the moment its own sheets exist, and all takes run at once. On rate limits, lower `--parallel` (Gemini 3 Pro image through the Wix AI Gateway; any image model with reference images works the same way).

## Consistency system

1. **Sheets first.** One sheet per character (front, ¾, side, 3 expressions, plain background) and **one per location** (4 views), plus sheets for recurring extras (each friend described distinctly: hair, glasses, age, clothes).
2. **Every keyframe gets its cast's sheets as references** and this line: "Keep faces, hair, wardrobe, key props, and each location's architecture, colours, furniture and set dressing identical to the references. Show each person once, not the sheet layout."
3. Append the project's `look` to every prompt (camera, light, acting bans).
4. **`--redo` regenerates keyframes only.** Sheets are redrawn only with `--redo-sheets`. Redrawing sheets mid-project silently changes the cast for every later shot.

## Takes and picking

- Ask for `--takes 3` on any shot that matters, and on every redo. Tile the takes side by side and pick; record picks in `picks.json`.
- Reject takes that are **split frames** (two panels), duplicate a character, or show a person twice.
- Build a **review page**: keyframe beside its voice line, in story order, with graphics and screen beats as text cards. People judge story much faster this way.

## Prompt patterns that fixed real defects

| Defect | Fix in the prompt |
|---|---|
| Same person appears twice / friends are clones | Name each person and describe each distinctly; "exactly two friends: …" |
| Wrong time of day vs. the next shot | State it: "same sofa, at night with lamps on and city lights in the window" |
| Two people should pass each other but stand side by side | Freeze the moment: "approaching from opposite sides, about to pass" |
| Objects behave impossibly (passing through each other) | Pick a simpler, physical action: "placing the item into an open paper bag" |
| Flying objects spin or flip | "faces steady, never flip or spin; exactly two objects; empty centre of frame" |
| A phone screen for compositing | "screen faces the camera, flat uniform pure chroma-key green #00FF00, no UI, no glare, all four corners visible, upright, about a third of frame height" |

## Plates for compositing

Over-the-shoulder shots with a green phone screen go in `plates` (not `shots`). Make 2 takes each; pick the ones where the screen is portrait-shaped (not tablet-like), large and unobstructed.

## Links expire

Gateway image links last about a day. Anything that needs a keyframe later (video tasks) should fetch it from your own server through the tunnel (`hookserver.mjs` serves `/kf/<file>`). See animate-clips.
