# Handoff: Possibility Lab + One More Orbit (5 Dec 2026)

Read this first in a new session, then `MASTER-BRIEF.md` (the standing brief for both channels).

## Who and what
- Two YouTube channels, made by Claude as coordinator/producer for the owner:
  - **One More Orbit (OO):** space. Main repo `arzateruben22/claude`, branch `space-s2`.
  - **Possibility Lab (PL):** "What if...". Same repo, worktree branch `whatif-s2`.
- This folder lives in `schflrr/Claude` on branch `claude/new-session-ana9p2`. It's a self-contained snapshot of the current work, because the cloud machine's scratchpad doesn't survive a new session.
- **Times:** always give times to the owner in Pacific time.

## Standing rules (owner's)
- Nothing posts without the owner; publishing is manual. Deploys to Prism need the owner's explicit OK in chat.
- **Confirm with the owner before purchasing anything** (GPU rental, Higgsfield credits, any paid service).
- Never ask for passwords, codes or API keys in chat (use the secure credential form). Treat the owner's email as private. Use they/them for the owner.
- Never force-push. No PRs unless asked. No model names in commits or code. Kill processes by PID only. Commits need the owner's OK.
- Don't touch `main` (Los Gueros) or the Lumevina scheduled task.
- Claims stay OPEN until a person opens the source. Never invent sources. Never clone or synthesize Evelyn's voice.
- QA before any push: -14 to -19 LUFS, true peak <= -1.4 dB, no freeze or flashing, captions = speech.
- ChatGPT images (PL): no hard limit per video; use them where they help (owner, 5 Dec 2026). The look still comes from the 3D scenes. Magenta hand-drawn arrows and circles are fine where they help.
- Long films are always 4K (3840×2160), under 380 MB.
- Keep chat replies short.
- Prism requests (dashboard, thumbnails, uploads): this session can't reach Prism. Save any files to the repo, then reply straight away with a paste-ready message for the owner's original Claude account (raw GitHub links, which episode, "show me before deploying"). Don't attempt or explain.

## Where things stand
### The two Shorts (the mandate was "one Short per channel, then stop to assess")
Both are delivered and QA'd; see `previews/`.
- `pl-shrinking-preview.mp4`: "What If You Got Smaller Every 10 Seconds?" (42 s).
  - Latest fixes: the chair climb is a support hold onto the front rail, with no clipping. The fibre-plate cut is a hard cut.
  - Notes are in `pl-shrinking-preview-NOTES.md`.
- `oo-black-hole-preview.mp4`: the black-hole Short (42 s, NASA SVS 14576 footage plus a 3D cockpit).
  - Latest fix: the gloves now grip the yoke horns. The yoke moved 8 cm closer to the pilot.
  - Notes are in `oo-black-hole-preview-NOTES.md`.
- `CHATGPT-SHOT-PROMPTS.md` and `chatgpt-refs/`: the 2-images-per-Short prompts. The plates the owner made are in `pl-short/gpt/` and `oo-short/gpt/`.

### New look: Blender Cycles (the owner approved it: "much better, that's what I was aiming for")
The PL Short is being re-rendered shot by shot in Blender, replacing the three.js look.

| Shot | Frames (30 fps) | Status |
|---|---|---|
| A cold open | 0–108 | done: `previews/pl-blender-cold-open.mp4` |
| B wide | 108–198 | 77 of 90 frames rendered (raw frames not in git; re-render) |
| C1 | 198–306 | to do |
| C2 chair climb | 306–408 | to do |
| D coin beat | 408–612 | done: `previews/pl-blender-coin-beat.mp4` |
| E | 612–822 | to do |
| F rug/drop (plate at 918–1008) | 822–1008 | to do |
| G micro + pull back (plate at 1050–1110) | 1008–1260 | to do |

- **Speed:** CPU-only cloud machines take about 60–100 s per frame at the chosen settings (0.75 resolution, 48 samples, upscaled to 1080×1920). That's roughly 20 hours for the remaining ~810 frames.
- **Restarts:** the cloud container restarts often, and is reclaimed about 10 minutes after no background task is alive. Keep a background watcher running.
- **GPU option:** the owner chose to rent a GPU (RunPod, one RTX 4090, est. $2–5, cap $10) but said **confirm with them before any purchase**.
  - A RunPod key is saved as a network secret for `rest.runpod.io`. That host returned `502 upstream request failed` through the egress proxy on every request.
  - The owner declined saving it for `api.runpod.io`. Nothing has been bought or started.
- **Faster CPU option:** offered as about 2× faster at about 90/100 quality on phones. The owner hasn't chosen it.
- **OO cockpit in Blender:** queued after PL. Not started.
- **OO long-film 4K re-encode:** still to do. Source: `one-more-orbit-film-1080p.mp4` (it was in the old scratchpad `shorts-oo/`, so rebuild or re-fetch it).
  - Encode: `scale=3840:2160:flags=lanczos,unsharp=5:5:0.35`, `-b:v 5000k -maxrate 7500k -bufsize 10000k`, AAC 160k, `+faststart`.
  - Then send it, and push it to Prism as `compilations/sunsets/sunsets-16x9.mp4` (the owner OK'd pushing finished items) and update qa.json.
- **Higgsfield (AI video, has an MCP):** the owner asked about it. The recommendation was to use it like the ChatGPT plates (1–3 hero shots per video, for example the water drop), not for scale-critical shots. Nothing is set up; it needs the owner's install and a price OK first.

## Blender pipeline (`blender/`)
1. **Export** from three.js: `blender/page/export2.mjs <outdir> 0 42`. Run it with node and Playwright; it serves `page/` plus `vendor/`.
   - It writes `exp2/`: every mesh in local space, per-frame world matrices and visibility, camera, maps, and `figMid` per frame.
   - `page/scene.js` is the PL scene with `window.__S` exposed and a `__NORENDER` flag that skips drawing.
   - Maps with flipY=false were already flipped in `exp2/maps`.
2. **Render:** `SPP=48 RES=0.75 python build2.py exp2 <outdir> <i0> <i1> [frames...]`. Use a Python venv with `pip install bpy==5.3.0`. It:
   - builds at 10× scale with a y-up to z-up root;
   - uses a Principled BSDF from the three.js materials, plus clay subsurface and noise, a satin copper coin, rug bands by world depth, and one-sided walls with transparent backs;
   - lights with a sun (3.5°) plus a window area light plus a gradient world, AgX Medium High Contrast;
   - autofocuses with DOF (figure chest, or a centre raycast);
   - keys motion blur and skips the ChatGPT plate frames.

   `build.py` is the earlier single-shot version, used for the coin beat with the `exp/` export (not kept; use `exp2`).
3. **Overlays:** `python finish.py <srcdir> i0 i1` upscales to 1080×1920 and runs `pl-short/comp.py` (copy, story clock, coin bracket and so on), using `pl-short/work/frames_3d/*.json`. Output goes to `bout/`.
4. **Encode a shot:** `shot.sh i0 i1 name` writes the Blender clip and a side-by-side, with the Short's audio.
5. **Queue and restart:** `queue.sh` renders all shots in order. `start.sh` relaunches after a container restart and removes truncated PNGs.
6. **Full Short assembly (not yet written):**
   - Take frames from `bout/` where they exist.
   - Plate frames come from `pl-short/swap.py` plus `comp.py`.
   - Encode with `sound.wav`, using loudnorm `I=-16:TP=-1.6`.
   - QA the LUFS, peak and flashing.

**Path fixes:** the scripts point at the old machine. Fonts and three.js are bundled here in `fonts/` and `vendor/`.
- Update `/home/user/arzateruben22/...` font and vendor paths, or clone `arzateruben22/claude`.
- Update the scratchpad paths in `shot.sh` and `render.mjs`.
- `oo-short/` needs NASA SVS 14576's `14576_BH_Plunge_Rectilinear_4096x2048_60.mp4` in `src/` (from svs.gsfc.nasa.gov).

## Next steps (owner decides order)
1. Ask the owner: GPU (with a price confirmation), faster CPU setting, or current quality. Then finish the PL Blender Short and send it shot by shot.
2. OO cockpit shots in Blender.
3. The OO 4K film, Prism push and qa.json.
4. Then stop for assessment. No batch production.
