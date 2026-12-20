---
name: learn
description: Turn any defect into a permanent fix so it never happens twice — fix it in the current video, record a generic lesson in the plugin's LESSONS.md, add an automatic guard (a check in checks.mjs or a safer script default), update the stage skill, and publish the plugin. Use whenever the person points out a problem in a video ("this looks wrong", "the voice is off", "that covers her face"), a check or measurement finds one, or a script fails in a new way. Also use before starting a stage, to read that stage's lessons.
---

# Learn: a mistake never happens twice

The plugin carries its own memory: `LESSONS.md` (every past mistake, with its rule and guard) and `scripts/project-template/checks.mjs` (the guards that can run automatically). `assemble.mjs` runs `checks.mjs pre` before every build and `checks.mjs post` after it, and stops the build on errors.

## Before each stage

Read that stage's section of `LESSONS.md` (S story, K keyframes, C clips, A audio, G screens/graphics, E edit, T subtitles, D delivery) and apply the rules from the start. Run `node checks.mjs pre` after writing or changing `shots.json`.

## When a defect appears (from the person, a check, or a measurement)

1. **Fix it in the current video first.** Render fixes the person hasn't seen as a separate copy.
2. **Find the root cause, not the symptom.** Ask: why did the pipeline allow this? A missing rule, a bad default, a missing check, or a question not asked up front?
3. **Check `LESSONS.md` for an existing lesson.**
   - If it exists and **still happened, its guard failed.** Make the guard stronger (manual → auto, warning → error, or a safer default) and note why.
   - If it doesn't exist, add a row to the right section with the next free ID: symptom, rule, guard.
4. **Add the strongest guard possible**, in this order of preference:
   1. **Make it impossible** with a script default (`built-in`): e.g. the segment encoder always pads to an exact frame count.
   2. **Catch it automatically** (`auto: <check>`): add a check to `checks.mjs` with the lesson ID in its message. Errors for things that ship broken, warnings for judgement calls.
   3. **Put it on the checklist** (`manual`) only when a machine can't see it (faces covered, acting tone). Then say exactly what to look at.
5. **Prove the guard works:** recreate the bad case (an old file, a temporary edit of `shots.json`) and confirm the check flags it, then that it passes once fixed. Watch for false positives on the current project.
6. **Update the stage skill's rule** in one line, if the lesson changes how that stage is done.
7. **Keep it generic** before saving: no project, brand, product, person or song names in `LESSONS.md`, skills, checks or examples. Project-specific facts (brand words, cast, banned terms) go in that project's `shots.json` (`banned`, `pronounce`) or its own notes, never in the plugin.
8. **Publish:** in the plugin repo, scan for project names, then commit ("Learn: <lesson ID> <short rule>") and push. Tell the person which lesson and guard were added.

## Project-level memory

- `shots.json` → `banned` (`{"word": "replacement"}`), checked in voice, cards, params and graphics by `checks.mjs`.
- `shots.json` → `pronounce`, `voice`, `music`, `look` (including the acting bans the S8 check looks for).
- The project's `CREATIVE-DIRECTION.md` (from the deliver skill) holds brand decisions for the next video.

## What "never twice" means here

| Defect came back because… | Fix |
|---|---|
| The rule lived only in a chat | It's a lesson row now, read before the stage |
| The rule existed but nobody looked | Its guard became automatic and runs on every build |
| The check only warned | It's an error when the defect ships broken |
| The default was unsafe | The script default changed, so the defect is now impossible |
