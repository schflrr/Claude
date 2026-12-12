# Twenty Prompts: director's plan and 30-second proof

## Directorial choice

Shoot it like a locked-off documentary that happens to have one impossible object. The camera stays still and patient, as if a 2012 crew were stuck in the copy shop all night. All the "magic" is a cream screen, an amber sunburst and a little row of bars that run out.

Every turn is told through a physical thing a seven-year-old can track:
- a receipt
- a bar disappearing
- a print sliding off the copier
- a cup on each side of a seam

Captions are short, second person and chalk white. Magenta marks the thing you just lost. Amber always means the link.

The sound is the shop: rain on the glass, the thermal printer, key clicks. The copier lid, the receipt rasp and the shutter slowly become the beat, so that when the power dies in Part 4, taking the beat away is the loudest moment in the film.

## What this session can render

| Tool | Here? | Used for |
|---|---|---|
| ffmpeg, OpenCV, PIL, numpy (4 CPU cores, no GPU) | Yes | Screen replacement, rain, focus pulls, the print insert, captions, synthesized sound, grade, encode |
| Image-to-video model (moving hands and faces) | No | Needed for the catch, the grin, Mom's toast and every human performance |
| GPU (Blender, local video models) | No: RunPod is connected but costs money | Rigged 3D or local image-to-video |
| Live-action shoot | No | The real version of the $1M plan |

**Rule kept:** nothing has been bought or spent. Paid tools need your OK first.

## The 30-second proof (rendered, playable)

`proof/opening-30s.mp4` (captioned) and `proof/opening-30s-textless.mp4`, both 1920×1080 at 24 fps, plus the caption file `proof/opening-30s.srt`. The source stills are 1920×1080, so the proof stays at 1080p rather than upscaling to 4K.

| Time | Picture (as rendered) | Sound | Caption |
|---|---|---|---|
| 0:00–0:03 | Frame 01. A key click; the screen wakes from dim; the focus snaps out to the taxi through the rain on the glass, then back to the screen. | Key, thermal printer burst, taxi swish, rain | "It's 2012." |
| 0:03–0:07 | A push into the laptop screen. The cursor wakes, "Claude Fable 5.2" types on, then twenty amber bars stack up. | Cursor blip, letter ticks, a rising tick for each bar | "From 2026." |
| 0:07–0:11 | Frame 01a. The receipt curls toward her hand; rain moves behind; slight handheld drift. | Printer feed, paper flutter, the catch | "You get 20 questions." |
| 0:11–0:16 | Over the shoulder (frame 01). "Tomorrow's winning numbers?" types onto the real screen, then Enter. | Typing, Enter | "Tomorrow's winning numbers?" |
| 0:16–0:19 | Back inside the screen. One hard chirp; the last bar flashes magenta and leaves an empty slot; "Future results locked." | Chirp, printer stub | "Future results locked." / "19 left." |
| 0:19–0:21 | Frame 02. Rain on the window, the fluorescent tube flickers. | Copier motor starts | "April 9, 2012" |
| 0:21–0:28 | A black-and-white print slides onto the counter beside the laptop and settles. Its number rolls from $1,000 to $1,000,000 to $1,000,000,000. | Page swish, a rasp and tick on each roll. The shop beat (lid kick, receipt snare, shutter hi-hat) fades in. | "Facebook's deal for Instagram" / "About $1 billion." / "Could you build the next one?" |
| 0:28–0:30 | Over the shoulder: Q02 "How do I make a billion-dollar app?" starts typing with 19 bars left. | Typing over the beat | |

### What the proof does not do yet (honest gaps)

- **Hands and faces don't move.** The catch at 0:07, the grin at 0:11 and the grin dropping at 0:19 can't be played from a still on CPU. They need an image-to-video take for each of frames 01a, 02 and a new over-the-shoulder grin shot.
- **Key and receipt:** the key going down and the receipt "jumping" are sound and screen only, not visible motion.
- **The print** doesn't come out of the copier in frame 02. It slides into a soft-focus close-up built from frame 02's desk.
- **Caption choice:** the model name sits on the screen instead of being repeated as a caption, so it isn't on screen twice. "From 2026." is the caption.
- **Next to Q02:** the brief's "her grin" and "she sets it beside her laptop" need performance takes.

## Full production: what each part needs

| Part | Can be done here (CPU) | Needs a paid or outside tool |
|---|---|---|
| All screens, counter, receipts, prints, envelopes, captions, Mars-wheel match cut, dates | Yes | |
| Rain, light flicker, blackout light-kill (15a → 16), focus pulls, grade, grain | Yes | |
| Shop beat, room tone, printer, freewheel, the one ceramic clink, stereo mix, loudness QC | Yes (synthesized; a real recorded clink would be better) | |
| Four 9:16 episodes at 1080×1920, SRT captions, textless master | Yes | |
| Every human action: the catch, grins, Mom's toast, the phone turn, the crowd cheers, the dance, the courier ride, the mug lift, the final toast | | An image-to-video model, one or more takes per frame (about 40 shots, several takes each) |
| A true 4K master | | Higher-resolution stills or upscaled image-to-video output |

**My recommendation:** approve one paid test only. Run the three performance shots in this proof (01a catch, the grin, 02 grin drop) through an image-to-video tool, and I'll cut them into this same 30 seconds so you can judge the real look before anything bigger. Tell me which tool or credits you want to use. I won't buy anything without your OK.

## Fact status

Facts on screen in the proof: "April 9, 2012" and "Facebook's deal for Instagram, about $1 billion". They match what I know, but per house rules every claim stays **OPEN** until a person opens the source links in the brief. The Fable 5.2 announcement date in the brief is also OPEN: I can't verify it from here.
