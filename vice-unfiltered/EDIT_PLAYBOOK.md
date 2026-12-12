# Edit playbook: the owner's approved direction as defaults

Read this before every edit, thumbnail or image job. It turns the owner's corrections and approvals into first-pass
defaults, so he doesn't have to repeat notes. Priority order: **his current brief → campaign rules (README checklist) →
this playbook → everything else.** When he approves a new version, add the reusable lesson here (newest lessons win).

## How to work
1. Before editing, find the closest approved clip (list below) and the notes that got it approved.
2. Make the first pass with every default below that fits the moment.
3. Before showing anything, review it against the brief and that reference, then ask: **"Based on his previous
   corrections, what would he ask me to fix next?"** Fix it if the direction is clear. Ask one focused question only if
   feedback truly conflicts or a missing reference would change the result.
4. Deliver the finished file first, then a short summary. No breakdown unless asked.

## The library pass (every first pass, no reminder needed)
- Map the clip's beats first: setup, the turn, the payoff, the reaction. Then go through `ASSET_LIBRARY.md` and pick an
  asset for each beat that earns one; look past the usual picks when something else fits the footage better.
- **Prediction proven wrong:** let the prediction play clean, show the payoff, and land the reaction image/sound on the
  exact frame it clicks (skeptical kid, "yeah right", Undertaker bell).
- **Quiet after an embarrassing line:** give the pause room first, then choose between a slow push-in, a violin sting or
  the raw silence, whichever is funniest for that moment.
- **Realising they're cooked:** Undertaker bell on the exact frame of the realisation.
- **Dramatic defeat:** B&W freeze + drooping rose + sad violin, held long enough.
- **Sharp ending:** TV static on the cut.
- Keep dialogue audible over every sound (duck the bed, trim stings that step on words), faces and gameplay readable,
  required campaign overlays visible. Campaign tone limits apply (Marlon, Social Media Justice: no comedy assets).
- If the perfect asset doesn't exist, use the next best one and tell the owner exactly what's missing.

## The full watch before delivery
Review the whole clip in order at normal pacing: the transcript of the final audio (setup line heard? payoff line heard
over the SFX?), a dense frame strip (4 fps) around every beat (setup readable, payoff visible, reaction on the right
frame, nothing covering faces/action/overlays), and loudness around each beat (no sting louder than the line it follows).
Move, shorten, lower or remove anything that steps on a beat, then re-check. (This is the closest equivalent to
watching, since I can't play video in real time.)

Studio download copy (owner, 2026-12-10: "full and HD quality"): **always make it with
`python3 -I tools/upload_copy.py <master> <out>`**, saved as `<name>_V<n>_upload.mp4`. For the Railway studio (primary)
it fills up to 60 MB at up to 20 Mbps, so short clips come out near master quality; Railway downloads use the
browser's own downloader, so the old 16 MiB save-prompt limit no longer applies there. Only for the Claude artifact
studio pass `--max-mb 14.6 --cap-kbps 16000` (its save prompt failed over 16 MiB on Arthur 01, 2026-12-04). Cards made
before 2026-12-10 carry the older ~14.6 MB copies. The full-quality master stays in the deliverables folder.
Split layouts upscale the facecam/gameplay with lanczos plus a light unsharp when enlarged 1.5x or more
(`render_clip.py`). A small stream facecam (e.g. Lacy's 540x300) stays soft regardless; prefer the sharpest source
(Twitch VOD or the streamer's own 1080p upload over a re-upload) and a tighter, smaller facecam band when it's very low-res.
SFX laid over a meme hold or freeze should land about level with the voice (-14 LUFS); at -6 gain they came out ~5 dB too quiet.

## Picture quality: no soft clips (owner, 2026-12-10)
Softness comes from the source, the crop and the camera, never from the upload copy (those already run 4-10 Mbps).
Filters can't add detail the stream never had: denoise + CAS/unsharp tested on Lacy 11 gave only marginally crisper
edges, and re-encoding an upload copy adds blocking. So prevent it before the edit:
- **Before editing:** run `python3 -I tools/render_clip.py <job.json> --check`. It reports every box's enlargement
  and flags a source under 1080p, a low-bitrate source (a re-encoded clip or re-upload) or any box enlarged 1.5x or
  more. A QUALITY WARNING means: fix the source first, or tell the owner the clip will be soft before he picks it.
- **Sources:** the streamer's own 1080p VOD (Twitch VOD at Source quality, or their own 1080p YouTube upload), never a
  Twitch clip, re-upload or screen recording when the VOD exists. Steve 09/12/13 (606-404 px Twitch clips) and the
  720p Emiru downloads are the cautionary examples.
- **Moments:** when two moments are equally good, take the one with the bigger or closer camera, steady and well lit.
  A tiny stream facecam (Lacy 540x300, Arthur 390x410) is enlarged 2-2.8x in the split layout and stays soft whatever
  the source; prefer IRL/full-camera stretches for those streamers, or say up front the face will be soft.
- **Motion and low light:** fast movement and dark rooms look soft in any stream. Check the 1:1 crops at the payoff.
- **QC:** look at `QC_DETAIL.jpg` (face/top and middle at 1:1 pixels), not only the shrunk `QC_FRAMES.jpg`. If the face
  or the key text doesn't read sharp at 1:1, say so in the card's notes instead of calling it HD.

## Corrections he has given more than once (now defaults)
- **Let the payoff land.** Hold the reaction/meme long enough. Crying Jordan was extended to ~4.3 s so the sad violin
  plays out (Sack Count V6); the Dexter sting was told to "play out a little more" (Gator V6). Default: a payoff sound plays
  to its natural end, and its picture holds until then.
- **End on a button.** He added TV static after the closing meme on Gator V6, Aura and Sack Count V12. Default for
  meme endings on no-campaign and comedy clips: meme still → static (0.4 s).
  **Static is a judgment call, not automatic** (owner, 2026-12-05: he cut it from Lacy 03, then said "put the static
  where you feel it best fits… use ur best judgment"). Use it when the ending wants a hard, jokey cut-off (roasts,
  "Really?", chaos). Leave it off when the ending rests on a held beat, i.e. a freeze plus sting that already lands the joke
  (Dexter, sad violin), or on sincere and wholesome moments.
- **Sync cutaways to what's on screen, not just the audio.** Peter Griffin landed while the counter still read 4 → moved
  to after the on-screen number, then to count 8 and shortened to 1.0 s. Default: insert a cutaway right after the visual
  cue appears, about 1 s long, and pick the bigger beat (later count) over the first one.
- **Subtitles stay out of the way.** Never over the face, the action, game/stream text, the caption box or platform
  controls (right-side buttons, bottom caption area). Gator subs moved up under the caption box; Aura subs at y≈0.80.
  `render_clip.py` refuses overlaps with the caption box; also check burned-in text by eye.
- **No partial labels.** Ben 01 cut "EVERY DEATH = DAB" to "ATH = DAB" and the facecam in half → re-cropped. Default: a
  stream label or inset is either fully in frame or fully out. Never include chat (slurs, usernames).
- **The caption box never covers a meme face.** Hide the overlay (`"to"`) when a meme insert starts (Gator V5/V6).
- **Stickers and overlays never sit on a face.** The freeze rose defaults to centre; set `rose_y` (about 0.87 in the blurred band) so it frames the reaction instead of covering it (Steve 04 V7).
- **Deal-with-it glasses fit the eyes.** Measure the eye positions on the exact `freeze_src` frame (not a nearby one), use `fit` about 1.35 so the lenses cover the eyes, and let the tilt follow the head (Emiru 01 V7).
- **Sounds never sit on a key line.** An ambush sting goes on the panic just before the line, so the line itself stays clear (Emiru 01 V7).
- **Zooms land on the face.** Punch-ins centre on the streamer's face or the key object (zoom bug fixed 2026-12-02).
- **Swears:** cut around them where possible. Game subtitles with swears get trimmed or blurred (Foltyn 08 starts
  0.1 s later). Slurs are never audible, whatever the creator says; quack versions exist (`really-quack`,
  `really-clean`, `really-n-quack` for no-campaign only; `surprise-mother-quack` for campaigns).
  Swears that can't be cut out get the `bleep` job event (`{"type": "bleep", "from": .., "to": ..}`): the original is
  hard-muted for exactly that word and the quack plays on top (Steve 05 Pays Him).
- **Only caption what's clearly said.** When speech is slurred and the ASR models disagree (Stable Ronaldo 03 ABCs), subtitle only the clear parts and make no claim on screen or in titles that depends on the unclear part; let the moment speak (approved 2026-12-06).
- **ASR hears "chat" as "Jack" (owner, 2026-12-07, Steve 09 shipped with "Clip it, Jack!").** Streamers talk to
  their chat constantly: "clip it, chat", "chat, look", "you run with the chat". Any name the ASR puts in a line
  addressed to the audience (Jack, Chad, Chet, Jett) is almost always "chat". Listen to it, and don't caption a name
  unless that person is actually there or named on screen.
- **Never fake a before/after.** A glow-up clip needs the finished look on camera; if the footage stops mid-cut, make the
  moments that are really there and ask the owner for the later timestamp (Steve haircut stream, 2026-12-03).

## Approved moves (use when a similar moment comes up)
**Voice effects are part of every first pass (owner, 2026-12-05).** Look at each clip for one line that suits the deep voice (deadpan, anticlimax, "I'm cooked", a big claim) or the high-pitched voice (panic, excitement, a scream, a brag) and use it when it fits. Usually 1, at most 2 per clip. They don't count towards the 3-SFX limit but must not land on the same beat as a sound effect. The words stay exactly as said: an effect changes pitch and speed only, never what someone said. Don't use one on a sponsor's line or to mock a creator. **Owner, 2026-12-12: make sure high-pitched and deep voices (and pitched SFX) go in wherever they fit;** don't skip them just because a clip is mostly talk. Look for a line that literally matches the effect (Arthur 04: slow deep voice on "And I can slow it down") or a playful line in a story (Lacy 16: high voice on "Saying like troll messages"). Keep the hook fast: avoid slowing the first seconds. Leave one out only with a concrete reason written in the edit notes (Lacy 12: the one fitting line sits on the banner's pop-in, where the banner sting plays).

| Move | When it fits | First approved on |
|---|---|---|
| Slow deep voice 0.625× (not 0.5×), pitch down | Deadpan/anticlimax line ("It was very clean", "I can't tell the difference") | Steve Aura, Ben 01/03, Gator |
| Rising-pitch count (+1 tone per number, octave at the top, snap back for the punchline) | Streamer counts something up | Steve Sack Count |
| High-pitched voice: `tools/slow_voice.py <in> <out> <a> <b> --tempo 1.0 --pitch 1.5` (pitch only, same speed) | An over-excited, panicked or squeaky line; a scream; a smug brag; a hype "LET'S GO" | (standing rule, 2026-12-05) |
| Pitched SFX: a library sound pitched up (squeaky) or down (heavy) with rubberband | A tiny or silly moment (squeak), or a slow-motion fail (deep) | (standing rule, 2026-12-05) |
| Sad ending: dark grey freeze + oh-no-no-no laugh, fade to black | A real L at the end | Foltyn Robbery / First Drive |
| Deal-with-it glasses + B&W freeze (+ Rizz) | A smug "I did it" right before it goes wrong | Emiru 01 |
| Unimpressed / skeptical kid + "Really?" (+ static) | Someone says something ridiculous or contradictory; use `really-clean` when the clip already has a quack bleep | Gator, Aura, Emiru 04, Stable Ronaldo 03 |
| Skeptical kid held ~1.7 s in silence (no sound) | Deadpan ending where the stare is the joke | Emiru 04 V6 |
| "Bruh" stare held ~1.2 s in silence → static | Someone explains a decision that makes no sense ("because he was letting me leave") | Steve 10 |
| Undertaker bell + punch-in on the face | The exact moment a confident line backfires in-game ("we're going positive from here" → turnover) | Steve 09 |
| Peter Griffin dunk + CapCut explosion (1 s) | A big score/hype beat mid-clip | Steve Sack Count |
| Crying Jordan (team-jersey version when it's a team's L) + sad violin, held | Someone else's L (never the creator's) | Steve Sack Count |
| COOKED dog | "We're cooked" / failed attempt | Foltyn 08, Steve 04 |
| Surprise MF (clean `surprise-mother-quack` on campaigns) | Ambush, jump scare, twist; first frame of the surprise | (library, 2026-12-02) |
| Friday "daaamn", WWE shocked fan, club kid, woodchuck, Dafoe (muted) | Hype or shock reactions; rotate, don't repeat in a batch | various |
| Original music bed (`assets/USER_ADDED/music/`) at low level | Silent stretches that carry the visual (attempts, cards) | Steve 04, compilation |

Limits: about 3 SFX per clip, varied across a batch. No emoji sticker pops.

**End banner on every clip (owner, 2026-12-08, Pill style approved).** Every clip ends with a white "Follow for more <streamer>" pill (`tools/follow_banner.py`, style `pill`), top third (y 0.2), popping in after the last subtitle line ends. Never at the start: the first seconds are the hook. One text at a time still holds, so no subtitle may be on screen while it shows:
- Clip ends on TV static: cut at the static's first frame and use `--mode static --ext 1.5` (the static is stretched to 1.5 s and its hiss drops under the banner).
- A clean tail of 1.5 s or more after the last line: `--mode none` from the line's end.
- A shorter clean tail: `--mode clone --ext 1.5` (holds the last frame).
- The last line runs to the final frame: add the static ending (`--mode static`).
- **Sound: the banner sting on every banner (owner, 2026-12-12).** A swoosh as the pill pops in, then a mouse click (the follow button being pressed) and a glass ding. `follow_banner.py` adds it by default (`--sting 1|2|3`; rotate the variant across a batch so posts don't sound identical); for a finished clip use `tools/banner_sting.py <in> <out> --at <banner start> --variant N` (picture copied, audio re-encoded once). It is part of the banner, so it doesn't count towards the 3-SFX limit, but no voice effect may share its beat. If speech runs on under the banner, move the click and ding into a pause with `--hit <s after banner start>` (Lacy 12: after "And I prepared"; Steve 14: after "Wait, what did he do?"). Sounds: `assets/USER_ADDED/sfx/banner_sting/` (CC0). This replaces the old soft pop.
- Campaign clips: only if that campaign's guide allows a call to action. ArthurTV 04 was left without it.
- Use the streamer's usual short name (Steve, Lacy, StableRonaldo). Find the last line's end from the frames, not only the job (render_clip holds the last line to the end).

## Captions, text and framing (phone first)
- Hook caption box: white rounded TikTok box, black Montserrat, true and named (creator first). Over 20 s → first 5 s only.
- **Facecam streams = split layout (2026-12-03, after the Emiru reach review):** face full-width on top (`face_h` 800),
  gameplay below with chat/sub goals/quest UI cropped out. Never the letterboxed 16:9 with a tiny cam. Hook box sits on
  the seam (`y` 0.42) so it never covers the face. A logo inside the cam (chair, can, merch) gets `"blur": [x,y,w,h]`
  in the layout rather than a crop that loses the head when they lean in.
- **Reach rules for every first pass:** under 30 s, open on the face and the line that sets the stakes (no dark
  walk-up), title/hook says the concrete surprising thing a stranger gets without knowing the game (a number, a
  spider, "died and became THIS"); never "the monster"/"a statue" with no stakes. Two clips must not share footage.
- **YouTube caption credit line (owner, 2026-12-03):** every YouTube description ends with a blank line and
  `Streamer: <channel name> @handle` (or `Streamers: A @a · B @b`, POV streamer first; no brackets, so YouTube's mention chip sits cleanly) for each streamer who appears.
  Handles must be verified from the channel itself and saved on the streamer record (studio `streamers/<id>.handles`);
  never guess one. Verified: extra emily `@extraemily`, Emiru `@emiru`, ArthurTV Plays `@ArthurTVPlays` (TikTok tag `@arthurtvlive`); Foltyn uses `@FoltynFamily` (campaign brief).
- **Suggested Shorts hashtags (owner, 2026-12-03):** every YouTube card carries 5-6 hashtags picked for that clip
  (`exports.youtube.hashtags`), shown in their own box and appended to the copied caption. Order matters because YouTube
  shows the first 3 above the title: streamer tag first (POV streamer), then any campaign-required tags
  (Emiru: `#fortnitecreative #uefn`), then one or two tags for the moment (game, topic, animal, team), `#shorts` last.
  Tag only people and things actually in the clip, nothing off-topic for reach, and never more than 15 hashtags.
- **TikTok hashtags (owner, 2026-12-10):** every TikTok card's hashtags (`exports.tiktok.hashtags`, which the
  studio appends to the copied caption) always include the streamer's tag (POV streamer first), `#fyp` and `#viral`,
  plus any campaign-required tags. Applied to every card in the studio on 2026-12-10.
- **Clickbait titles (owner, 2026-12-05):** every YouTube title and TikTok caption opens with a curiosity gap built
  from what actually happens: setup… then the twist ("A Monster Truck Ran Over Arthur's Girl in GTA 6… Big Mistake"),
  a concrete number ("28 MILLION a Second"), or a real quote as the payoff. Name the streamer (no he/she guesses),
  add "GTA 6" or the game where it fits for search, keep it under about 75 characters, and the thumbnail prompt
  headline matches the title's hook. Never claim something the clip doesn't show (no invented timings, no edit effects
  presented as real, nothing negative about the creator or sponsor). Keep the previous title as the backup option.
- **Emoji in titles and hook boxes (owner, 2026-12-03):** one emoji at most, picked for that moment (👀 sneaking, 🗿 statue,
  🕷️ spider, 😳 a shocking number). **About 1 in 8 posts has no emoji at all** (title and both captions; owner, 2026-12-05), spread across creators, at least one per creator batch of 8. 😭 is not the default: at most one clip per creator batch may use
  it, and never two emoji stacked.
- **No double quacks (owner, 2026-12-03):** at most one quack per clip. Any other swear is cut out when the cut is
  clean (a breath either side, no jump in meaning), otherwise hard-muted under a short sound that fits that beat (e.g. a
  0.3 s ka-ching from `Money_SoundFX.mp3` on a money line), trimmed so it never covers the next word. Slurs stay muted always.
- **One text at a time, never repeated (owner, 2026-12-03):** no subtitle or caption while the hook box is up, anywhere on
  screen. The hook covers the opening line on its own, then it goes and the subtitles start; a subtitle that would say
  what the hook already says is dropped. `render_clip.py` refuses a job that breaks this.
- **Subtitles (default style from 2026-12-03, owner's A–Z sheet):** built **letter by letter from the sheet itself**
  (owner's call: closer than any font). `tools/cut_letters.py` cut A–Z out of
  `assets/fonts/letters/REFERENCE_caption_font_AZ.webp` with the red glow removed; `tools/subtitle.py` spaces them
  optically, centres and balances the lines. Digits, punctuation and symbols are cut from the owner's symbol pack
  (`tools/cut_symbols.py`, outline and 3D drop rebuilt to match the letters); only `:` falls back to Barlow Black Italic. White by default; highlight only
  the one or two words that carry the line: **yellow** = key word/claim, **red** = danger/fail/shock, **green** =
  money/numbers/win (tinted letters keep the black outline, plus a soft glow in their own colour).
  Spread subtitle highlight colours across the whole pack too (**blue** `{b:}`, **orange** `{o:}`, **purple**
  `{p:}`, **pink** `{k:}` as well as yellow/red/green) rather than defaulting to yellow; Lacy 06 Summon V3 is the reference.
  Job event: `{"type": "subtitle", "text": "IT SAYS I'M {r:SPOTTED}!", "from": .., "to": .., "y": 0.78}` (size = cap
  height, default 72 px; max width 900). Replaces the old white-box subtitles. The hook caption box is unchanged.
  Placement rules above still apply.
- **Symbol pack (owner's typography & symbol pack, 2026-12-03), in-video text only:** all symbols and punctuation come
  from the same font. Extra colours for the odd moment: `{b:}` blue, `{p:}` purple, `{k:}` pink, `{o:}` orange.
  `tools/graphics.py pack --name <element>` uses the elements cut from the pack (preferred; see ASSET_LIBRARY); the older drawn versions remain: hand-drawn ring, curved arrow (red/yellow), starburst (white or yellow,
  optional text like "NO WAY!"), "!!!", "??", "?!" marks with a white sticker edge, and yellow shout lines. Use one only to point at what the line is about (the
  spider, the counter, the number), about 1 s, never on a face, at most one or two per clip.
- **This typography is for subtitles and in-video captions only. Thumbnails do not copy it:** each thumbnail keeps its
  own style's typography (Comic Chaos, Dark Mystery, Reaction Split) and rotates across a batch.
- Subtitles: key lines only, verified by two transcription models; skip any line they disagree on.
- **Re-checking subtitles on a finished file (full QC, 2026-12-12):** run the models on the source audio, not the final
  mix, wherever an SFX or voice effect sits on the words. Arthur 04's FAHHH made all three models hear "That *was*
  literally it" on the export, but on the clean source all three agree with the subtitle's "That is". A word the models
  still miss on clean audio is a real flag: show it to the owner with the timestamp to listen to (CaseOh 03: "It is over",
  "my job is gone").
- `tools/slow_voice.py` uses two-pass loudnorm and copies the AAC audio in its final mux step (single-pass loudnorm put
  CaseOh 04 V3 at +3.0 dBTP from a transient in the first 15 ms of a quiet opening).
- Check every first pass at phone size: no duplicate text (our subtitle + the stream's own text), no awkward crops, audio
  hits on the right frame, the last frame is the intended one (exact base end, no flash).

## Thumbnails
- Styles by name: **Reaction Split** (a big reaction is the hook), **Comic Chaos** (chaotic fail/panic), **Dark Mystery**
  (discovery/reveal). Pick by what makes this moment clickable, rotate across a batch, label each prompt with its style.
- Face, headline and key action inside the centre 3:4 (TikTok grid). Headline readable at phone size, spelled exactly.
- Truth check: the arrow/object must be the thing the headline is about (the Crocodon cover pointed at a scorpion).
- **Headline colours (owner, 2026-12-07): yellow is one option, not the default.** Every ChatGPT prompt had line 2
  in yellow; going to zero yellow is wrong too. Treat yellow as one colour in the rotation with red, bright green,
  hot pink, cyan blue, orange and purple, picked by what fits the moment. In a creator batch, mix them: roughly one
  yellow per 3–4 thumbnails, and no colour on more than two in a row. Check the batch's prompts side by side before
  sending. Yellow arrows and circles are fine.
- Reach campaigns (no-AI rule): offer a real-frame cover as the safe option alongside any ChatGPT prompt.

## Targeted image edits
Change only what was asked. Preserve likeness, expression, pose, lighting, background and framing. Match new elements
to the original fabric folds, perspective and shadows (Seahawks #12 jersey on Crying Jordan is the reference). If a
convincing edit needs an image model, give him a ChatGPT edit prompt plus the exact source image instead of a sticker-
like composite.

## Approved references (closest match first)
- Comedy gaming (Fortnite/GTA): Emiru 01 Monster Chase V4, Foltyn 07 Gator V6, Foltyn 08 Reload V2.
- Reaction/sports: Steveeeyyy 03 Sack Count V12, Steveeeyyy 02 Aura V11.
- Sponsor (Puffco): Ben 01 First Dab V5, Ben 03 How Many Deaths V6.
- Sad ending: Foltyn 01 Robbery V11, Foltyn 02 First Drive V9.

## Download commands for the owner (owner, 2026-12-05)
- The owner downloads on Windows PowerShell, in their clipping folder. Every set of download commands starts with the `cd` into that folder and **always ends with `explorer .`** in its own code block, so the folder opens and the files are easy to drag into chat.
- YouTube needs `--cookies-from-browser firefox` (the bot check); Twitch doesn't. Audio for scouting: `-x --audio-format mp3 --audio-quality 32K`. HD sections: `-f "bv*[height<=1080]+ba/b" --merge-output-format mp4 --download-sections "*h:mm:ss-h:mm:ss"`.
