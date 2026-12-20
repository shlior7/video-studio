---
name: story-and-script
description: Write the story, beats and voice-over for a video and turn them into shots.json (the shot list every other step reads). Covers structure, pacing, VO writing that reads well as speech, banned words, sourced statistics, investor/audience audits and comedy that isn't cheesy. Use when planning or rewriting a film, ad, explainer or the scenes of a music video.
---

# Story and script

> Lessons for this stage: section **S** of the plugin's `LESSONS.md`. Read it first; a new defect goes through the **learn** skill.

`shots.json` is the single source of truth: each beat has `id`, `kind` (`ai` | `screen` | `graphics`), `sec`, `vo`, plus `frame`/`motion` for AI shots. See `shots.example.json` in the project template for every field.

## Structure that worked

1. **Problem, with proof** (2–4 beats): a stat card on each.
2. **The idea in one line**, then a graphic of the mechanism.
3. **Show it happening** to named, fictional characters (two people, two places is enough).
4. **The payoff**, played for a reaction, not stated.
5. **What each side gets** (both audiences, one beat).
6. **Proof it's real:** product screens.
7. **Why now, and the business**, in a graphic.
8. **End card:** logo, tagline, and an ask. A playful closing question works here (a live poll, a self-aware wink).

Offer 2–3 story options with a recommendation before writing the full script. Then audit it as the toughest viewer (e.g. an investor: "where's the selling point for the paying side?") and apply the fixes.

## Voice-over rules (each one fixed a real defect)

- **At most ~3 words per second** of beat. Check in code: `words / sec <= 3.3`. If it fails, cut words; don't speed up the voice or trim pauses.
- **No colons and no list-like endings.** "One link: try it now" makes the voice pause mid-line. A sentence that names one example ("…not through rising costs.") will be read rising, as if more items follow, unless generated as a final sentence (see voice-and-music).
- **Every line ends like a statement**, short and punchy.
- **Use the product's real words.** If the product's verb is "join", every card and line says "join"; changing one word later means regenerating that whole section of voice.
- **Say the brand the way it's pronounced.** Put the respelling in `pronounce`; the TTS step applies it.

## Content rules

- Keep a **banned-words table** in the project (e.g. a regulated word → its approved alternative, a supplier's name → a generic term). Grep `shots.json` and every graphic for them before each build.
- **Every number gets a source**: a small grey "Source: …" on screen, and a link in `sources.md`. Research with a subagent that reads the actual pages and returns the figure, date, URL and a quote. Reject numbers with no traceable origin, even famous ones.
- **Fictional people and places only.** No real people, team or league logos, or real faces from data feeds.
- **Comedy = understatement + reaction.** A small smug smile, a friend frozen mid-popcorn, another fainting theatrically. Ban cheering, arms in the air, jumping and grinning at the camera. Write those bans into `look`.
- **Continuity:** the same location keeps the same time of day; a night match stays night.

## Timing

- Beats are whole seconds, so cuts land on the music's beat grid at 120 BPM (see edit-and-assemble).
- Give each line ~0.3s of air: `vo seconds + 0.1 <= sec`.
- A line can start later inside its shot with `voAt` (e.g. land the punchline on the action, 1.6s in).
- Silent beats (a logo intro) get `"silent": true`, and the music starts after them.

## Output

`shots.json`, plus a short options or audit page if asked. Print the timeline (`start id vo`) so the person can review the script at a glance before any image is made.
