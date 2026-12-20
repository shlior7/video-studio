---
name: screens-and-graphics
description: Put a real product and designed graphics into a video — re-runnable screen recordings of a web app (desktop demos and phone clips), compositing a phone recording onto an AI over-the-shoulder shot without shake, HTML motion graphics recorded to video, and stat cards / pills. Use for product demos, app walkthroughs, UI in a film, motion graphics, title or end cards, and on-screen statistics.
---

# Screens and graphics

> Lessons for this stage: section **G** of the plugin's `LESSONS.md`. Read it first; a new defect goes through the **learn** skill.

## Screen recordings: real UI only

- **Never generate app UI with AI.** Record the actual app with Playwright, via the **demo-recorder** plugin (manifests or specs, captions optional, `--project`). Keep the specs in the video project (`record/*.spec.ts`) with a `record.sh` that re-records everything with one command whenever the app changes.
- **Record the latest UI:** use a cached worktree of `origin/master`, optionally merging open UI pull requests locally (never pushed): `UI_PRS="<pr numbers>" record/record.sh`. Use `-X theirs` for trivial conflicts, and re-run the package install after merging.
- **Make it deterministic:**
  - Seed the app's demo state in `localStorage` (rename demo users to the film's characters).
  - Mock or augment API routes with `page.route`: inject a story market, strip feed images that show real people or logos.
  - Pre-scroll to the action before starting the clip.
- **Clean the frame for film use:**
  - Hide demo labels ("Simulated…") and rows you can't show, by hiding them, never rewording.
  - Hide the Next.js dev badge (`nextjs-portal{display:none}`).
  - Swap mock names **after hydration** (on `load` + 600ms). Swapping earlier causes hydration warnings and a red "Issues" badge.
- **Two kinds of screen shot:**
  - **Story:** a phone in a hand, over the shoulder. Record at 430×932.
  - **Clarity:** a desktop walkthrough at 1440×900 with short captions. This is the platform demo.
- Pick locators from the ARIA tree (`demo-recorder probe`), not CSS chains. Button labels change with state ("Add store points" becomes "Send 1,200 points to …"); match with a regex.
- Check each take's contact sheet: no login wall, no error badge, the outcome visible at the end.

## Phone-in-hand compositing (`record/compose.mjs`)

1. Plate: an AI over-the-shoulder still with a chroma-green screen (see cast-and-keyframes).
2. Find the screen's corners as the extreme points of the green pixels.
3. Warp the recording onto them with `perspective=…:sense=destination`.
4. Key the plate's green out (`chromakey` + `despill`) and lay the plate over the warped screen.
5. **Push-in without shake:**
   - Build at **4K**.
   - Lock the plate to the recording's frame rate (`-framerate 30 -loop 1`); a 25fps default plate duplicates frames unevenly.
   - Move the crop with a **per-frame perspective transform** (`perspective … eval=frame`, cubic), not `zoompan`, which snaps to whole pixels and judders.
   - Ease in and out (smoothstep) from 1.25× to 2.1×, then scale to 1080p. Measured background jitter went from 0.64px to 0.09px per frame.
6. Speed the recording to fit the beat; keep raw phone recordings ~3–5s long so the speed-up stays mild.
7. All pieces of all beats render in parallel (`compose.mjs --jobs N`, default a third of the cores, since 4K is heavy).

UI recordings stay **sequential**: they're real-time captures, and parallel load makes them stutter. Run them while remote clips render, not alongside each other.

## Motion graphics (HTML → video, `record/graphics.mjs`)

- One HTML file per graphic beat at 1920×1080, sharing `base.css` (brand colours, fonts, `rise`/`pop`/`fade` keyframes). Animations wait for `body.go`.
- **Rendered frame by frame on a virtual clock, not recorded in real time.** Playwright's clock drives timers, rAF and `performance.now` (count-ups), and every CSS animation is set to the frame's time. Frames are exact, so `GRAPHICS_JOBS=4` pages render in parallel with no dropped frames (63s → 17s for 9 graphics, and smoother). Real-time capture under load drops ~20% of frames: never record graphics in real time in parallel.
- Count-up numbers and late layout (e.g. a highlight ring) run in `window.onGo`. Measure positions **after** entrance animations end, or the ring lands on the wrong row.
- Every animated element needs its animation rule; elements with class `a` start invisible.
- Check the last frame of each graphic: text off the edge, labels hidden under shapes, missing elements.
- Signature beats that work: a logo or token spinning in, a needle wavering under a drum roll then snapping, bars growing with numbers counting up (`g06.html`, driven by `params`), a loop drawing its arrows.

## Stat cards and pills (`record/overlays.mjs` + `card.html`)

- White card, coloured accent bar, big number in coral, short label, small grey "Source: …".
- Position: **top-right** by default; `"corner": "tl"` when top-right covers a face. Check every card against its whole shot, since the camera moves.
- Narrow cards (max 700px). Split long stats into big number + label so the card clears faces.
- Don't add a text pill that repeats what the voice says.
