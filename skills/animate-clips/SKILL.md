---
name: animate-clips
description: Turn keyframes into video clips (image-to-video) at draft and final quality, run long jobs asynchronously with webhooks through a tunnel, re-render a single shot, and upscale an exact take to HD. Use when generating, redoing or upscaling AI video clips, or when generation jobs time out or never return.
---

# Animate clips

> Lessons for this stage: section **C** of the plugin's `LESSONS.md`. Read it first; a new defect goes through the **learn** skill.

## Models that worked (December 2026)

| Use | Model | Notes |
|---|---|---|
| Drafts and finals | HappyWan Prime (Runware `alibaba:happywan@prime`, fal `alibaba/happy-wan/prime/image-to-video`) | 480p ~$0.21–0.34 per 3s; 1080p ~$0.85–1.15. fal needs `start_image_url` |
| Quick 480p probe | Wan 2.5 (`fal-ai/wan-25-preview/image-to-video`) | $0.25 / 5s |
| Upscale an exact take | **SeedVR2** (`fal-ai/seedvr/upscale/video`, `upscale_factor` 2.25) | Best detail; keeps every frame. $0.15 |
| Upscale (fallback) | Topaz (`fal-ai/topaz/upscale/video`) | Clean but softer |
| Avoid for faces | Real-ESRGAN-style `fal-ai/video-upscaler` | Waxy faces, and it **drops frames**, which shifts timing |
| Music-video style | Seedance 2.5 / 2.0, ByteDance upscaler | Good for stylised animated music videos (see music-video) |

## Running jobs

- **Synchronous calls through a gateway time out around 4–4.5 minutes**, so only ~3s HappyWan clips survive them. Use async delivery with a **webhook**:
  1. `./webhook.sh up [port]` starts `hookserver.mjs` (receives results, saves clips to `out/clips5/` for 480p and `out/clips1080/` for 1080p, serves keyframes at `/kf/`, 480p clips at `/clip/` and voice at `/vo/`) plus a cloudflared quick tunnel, and prints the tunnel URL. It reuses a running pair and replaces a half-dead one, so never start `hookserver.mjs` or `cloudflared` by hand: hand-started copies outlive the session and leave a public URL open. Give each project its own port if two run at once.
  2. `HOOK_URL=<tunnel>/hook node runware.mjs <env> [--only s16] [--res 1920x1080] [--wait 20]`. It **health-checks the tunnel first** (refuses to submit if a keyframe isn't reachable), **submits every clip at once** (`--parallel 16`; Runware renders them in parallel), and with `--wait` blocks until all arrive so the edit can chain right after.
- **Quick tunnels die** (overnight, or when the machine sleeps) and the server may stop. Before each batch: `./webhook.sh status` and `curl <tunnel>/kf/<a keyframe>.png` → 200; if either is down, `./webhook.sh up` again (new URL). A job whose webhook can't be delivered is paid for and lost; polling may be forbidden (403).
- Local DNS lags for new tunnels: test with `dig @1.1.1.1` plus `curl --resolve`, or just retry after a minute.
- If a webhook never arrives, **don't resubmit blindly**: check the tunnel and server first. As a fallback, run the same shot through fal synchronously (works for ≤3s clips).
- Serve keyframes from your own server (`/kf/`) instead of gateway links, which expire after a day.
- **Stop the webhook when the clips are in:** `./webhook.sh down` once every submitted job has arrived (or been given up on), and before handing back a cut. Start it again for the next batch.

## Prompts

- The motion prompt describes **one physical action and the camera**, plus the constraints: "the object stays inside the bag", "trails exist only where the object has flown", "camera holds still".
- Append a style line: "Live-action cinematic film shot on 35mm, natural understated acting, smooth steady camera, faces and clothes stay consistent, no text, no subtitles."
- Duration = `max(3, ceil(sec))`. The edit slows a short clip slightly; it never freezes a frame.

## Redoing one shot

1. Move the old clip to `out/old/` (scripts skip shots whose clip already exists).
2. Rewrite `frame` and `motion`, then `keyframes.mjs --only <id> --redo --takes 3`, then pick.
3. Render, check a strip of frames (`fps=2,tile=6x1`, plus a crop of hands/faces at fps=3), and rebuild.

## Draft → final

- Approve the **480p** cut first, then render all clips at 1920×1080 in one batch.
- **If they liked a specific 480p take, upscale that exact clip (SeedVR2) instead of re-rendering.** A re-render is a new performance, and "funnier in 480p" is a real loss.
