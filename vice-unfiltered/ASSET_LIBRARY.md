# Asset library: what we have and the moment each one is for

Every first pass checks this list. Pick an asset for a specific beat in the footage, never as decoration; rotate so a
batch doesn't repeat itself. Paths are relative to `assets/`. Campaign column: ✅ fine, ⚠️ only clean version / careful,
❌ never. "Reach" = Emiru, Nogla, Marlon, TJR, Social Media Justice. Marlon and Social Media Justice are documentary
tone: no comedy SFX or meme inserts at all.

## End banner
| Asset | Length | The moment it's for | Campaigns |
|---|---|---|---|
| `tools/follow_banner.py` style `pill` ("Follow for more <streamer>", white pill, pink dot) | 1.5–1.9 s | The end of every clip, after the last subtitle line (see EDIT_PLAYBOOK, End banner). Soft 880 Hz pop only when the clip has room under the 3-SFX limit. | ⚠️ only where the campaign guide allows a call to action |

## Sound effects
| Asset | Length | The moment it's for | Campaigns |
|---|---|---|---|
| `CORE_2026-11-22/SFX/MP3/Undertaker_Bell.mp3` | 4.2 s | The exact frame someone realises they're done/cooked, or a death lands ("Emily, you died?") | ✅ (not Puffco hits) |
| `…/Sad_Violin_Meme.mp3` | 4.6 s | A defeat or L, let it play out; pairs with B&W freeze + rose, or Crying Jordan | ✅ (never mocking the creator/sponsor) |
| `…/FAHHHHHHHHHHHHHH.mp3` | 2.0 s | A sudden fail/shock beat (grey pause on a stunning line) | ✅ (removed from Ben 03; don't overuse) |
| `…/Shocked_Sound.mp3` | 1.5 s | "Wait, what?!" reveal; spotted/caught | ✅ |
| `…/CapCut_Explosion_Sound.mp3` | 3.2 s | Hard cut to a meme image on a hype beat (Peter Griffin dunk), big hit | ✅ |
| `…/Dexter_Meme.mp3` | 10.7 s | Something mysterious/suspicious is discovered; let it run under the build-up | ✅ |
| `…/Money_SoundFX.mp3` | 3.1 s | Money/number reveal ("28 million a second") | ✅ |
| `…/Rizz_Sound_Effect.mp3` | 1.9 s | Smug/cool moment, deal-with-it glasses | ✅ |
| `…/Romance_Meme.mp3` | 5.9 s | Wholesome/affectionate beat ("best brother ever") | ✅ |
| `…/A_Few_Moments_Later.mp3` | 2.0 s | Time skip. The matching title-card image never arrived (see Missing). | ✅ |
| `…/Gay_Meme.mp3` | 5.5 s | Not used: easy to read as mocking; avoid | ❌ |
| `…/mac-quack.mp3` | 1.2 s | Bleep for a swear; quack punchline | ✅ |
| `USER_ADDED/sfx/oh-no-no-no-laugh.mp3` | 10.9 s | An L about to happen or its payoff; sad grey freeze ending | ✅ |
| `USER_ADDED/sfx/no-i-cant-laugh-yet.mp3` | 5.5 s (speech from 1.9 s) | Light Yagami (*Death Note*), "No, I can't laugh yet, I've got to hold it in": a plan secretly working, or a smirk held back right before someone else's fail. A setup sound, so it ends just before the payoff lands. | ✅ |
| `USER_ADDED/sfx/really-clean.mp3` | 0.5 s | "Really?" after something ridiculous | ✅ |
| `USER_ADDED/sfx/really-quack.mp3` | 1.5 s | "Really?" + quack | ✅ |
| `USER_ADDED/sfx/really-n-quack.mp3` | 1.2 s | "Really, n—QUACK" | ⚠️ no-campaign only |
| `USER_ADDED/sfx/banner_sting/` (whoosh-fast-medium, swish-medium, zip-in-medium, click-mouse-medium, click-mouse-firm, foley-glass-touch, tone-ding-high; FLAC) | 0.1–0.8 s each | **Follow-banner sting only** (owner, 2026-12-12): swoosh on the banner's pop-in, then mouse click and glass ding. Use through `tools/banner_sting.py` / `follow_banner.py --sting N`, not as loose SFX. SFX Kit by Wyzowl (via npm `@fastmotion/sfx` 0.6.0), CC0 1.0: free for commercial use, no credit; licence text in the folder. | ✅ all campaigns |
| `USER_ADDED/sfx/surprise-mother-quack.mp3` | 1.6 s | Ambush, jump scare, twist: first frame of the surprise | ✅ clean |
| `USER_ADDED/sfx/surprise-mf.mp3` | 1.6 s | Same, uncensored | ⚠️ no-campaign only |

## Music
| `USER_ADDED/music/vu_upbeat_bed_{5,8,12}s.wav` | Original beat (no copyright). Low under silent stretches that carry the picture, title cards, attempts. `tools/make_beat.py` makes any length. | ✅ |
|---|---|---|

## Video cutaways (insert_video, own audio unless muted)
| Asset | Length | The moment it's for |
|---|---|---|
| `USER_ADDED/video/clean/spongebob-fish-laugh-the-end.mp4` | 2.4 s | SpongeBob fish laughing + "The End": closing laugh at a fail or someone's L, instead of the sad violin; then static |
| `USER_ADDED/video/clean/friday-daaammnnn.mp4` | 2.4 s | "Daaamn" at a huge number/flex or a brutal moment |
| `…/wwe-shocked-fan.mp4` | 3.0 s | Crowd-level shock after a wild play or line |
| `…/club-kid-dance_HD.mp4` | 1.8 s | Celebration, hype, "we did it" |
| `USER_ADDED/video/clean/club-kid-dance_HD_vubeat.mp4` | 1.8 s | Club kid dancing to our own Vice Unfiltered beat (no copyright music): celebration/hype when the original audio would clash or risk a claim |
| `…/screaming-woodchuck.mp4` | 2.4 s | Panic/scream moment, jump scare reaction |
| `…/here-we-go-again.mp4` | 2.8 s | Same mistake again; the cycle repeats. Audio says "ah sh*t", so mute it on campaigns. |
| `…/dafoe-looking-up_MUTED.mp4` | 2.0 s | Awe, a "we made it" or a dramatic realisation (muted, first 1–2 s) |

## Reaction images (insert_image, 0.7–1.5 s; long holds only for payoffs)
| Asset | The moment it's for |
|---|---|
| `USER_ADDED/memes/crying-jordan.png` / `crying-jordan-seahawks.png` | Someone else's L (rival team, the game); team jersey version when it's a team. Hold with the violin. |
| `USER_ADDED/memes/cooked-dog.png` | "We're cooked", a failed attempt, out of ammo |
| `USER_ADDED/memes/peter-griffin-basketball.png` | Hype/score beat, 1 s with the explosion |
| `USER_ADDED/memes/unimpressed-kid.jpg` | Deadpan "sure…" after an obvious or silly line (low-res; full-screen cutaway only) |
| `USER_ADDED/memes/skeptical-kid.jpg` | A boast or claim that's about to be proven wrong, or a contradiction |
| `USER_ADDED/memes/a-few-moments-later.jpg` | Time-card cutaway, ~1.2 s, paired with `A_Few_Moments_Later.mp3` (quiet file: gain it up). Only on a real time jump in the footage, never to bridge moments from different streams. 641x360, so it plays as a full-width card over its own red blur. |
| `USER_ADDED/memes/arthur-fist.jpg` | Held-in frustration: the streamer clearly annoyed but keeping it together (a troll, a loss, a bad call). About 1 s, no shout or slam SFX needed. Only when the footage shows real irritation, never to paint a creator as angry at a sponsor or a viewer. 2000x1706, sharp. |
| `USER_ADDED/memes/let-him-cook.jpg` | "hollup… Let him cook" (Woody and Sora): someone mid-boast or starting a bold claim; cut in on the pause right after the claim, ~0.8 s, before they finish it. Silent hold (no SFX needed). Text is burned in, so no subtitle over it. 320x180, so full-screen cutaway only. First used: Steve 05 V9, after "I'm just a multi-millionaire". |
| `USER_ADDED/memes/menace-grin.png` | Menace / evil / devious grin (fist to chin, glasses, chain): the streamer is plotting, trolling, being petty on purpose, or just pulled something sneaky and is proud of it. Cut in on the beat right after the scheme lands, ~0.8–1 s. Silent hold or a low sneaky sting, not on the same beat as a voice effect. Never aimed at a sponsor or used to make a creator look actually malicious. Owner's upload 2026-12-07; corner watermark removed, upscaled 200→800 px, so full-screen cutaway only. |
| `USER_ADDED/memes/suspicious-side-eye.jpg` | Suspicious side-eye (man in a Lakers jersey holding a cup, slow sideways stare): someone says something sus, an obvious lie or a too-convenient excuse, or a weird comment that makes the room go quiet. Cut in right after the line, ~0.8–1 s, silent hold. Different from the skeptical kid ("that claim won't hold up") and the menace grin ("I'm plotting"): this one is "what did you just say?". Never aimed at a sponsor, and never on a sensitive topic. Owner's upload 2026-12-07; 404x471, so it's a full-screen cutaway over a blur fill. |
| `CORE_2026-11-22/IMAGES/Reaction_Inserts/bruh.jpg` | "Bruh" stare after an embarrassing line; pairs with "Really?" |
| `…/Reaction_Inserts/bro.jpg` | Facepalm: an obvious mistake |
| `…/Reaction_Inserts/drooping_crimson_rose_sticker.png` | The rose on a B&W freeze for a dramatic defeat (with the violin) |
| `…/Reaction_Inserts/wilted_rose_reaction_sticker.png` | Rose card captioned "this sht ain't tuff gng"; no-campaign only |
| `CORE_2026-11-22/MEME_GIFS/speed-scared(1).gif` | Scared/shook reaction (IShowSpeed covering mouth): jump scares |
| `…/MEME_GIFS/ishowspeed-ishowspeed-meme.gif` | "*watches*": someone silently watching a disaster unfold |
| `…/MEME_GIFS/ishowspeed-ishowspeed-yeah-right(1).gif` | "Yeah right" (5.3 s animated): a claim nobody believes |
| `…/MEME_GIFS/sigma-skibidi(2).gif` | Smug turtle stare: a confident smirk moment |
| `stickers/deal_with_it_glasses.png` | Smug "I did it" freeze (deal_with_it event) |

## Thumbnail emoji (thumbnails only: never as pop-ups or stickers in videos)
| Asset | The moment it's for |
|---|---|
| `USER_ADDED/emoji/emoji_loudly-crying-hand-over-mouth.png` | 😭 with a hand over the mouth: laughing until crying, or someone who can't keep a straight face (trying and failing to hold in a laugh, "I can't" after something too funny). Not for real sadness or a loss (use the plain 😭 or Crying Jordan for an L). Studio library id `emoji-loudly-crying-hand-over-mouth`. Owner's upload 2026-12-11; 975x975 transparent PNG, so it stays sharp at thumbnail size. Third-party artwork, source unknown: rights unverified, so keep it off campaigns that ban third-party graphics or emoji, and don't use it when a creator or sponsor is the butt of the joke. |

## Fonts
- `fonts/letters/A.png … Z.png` + `sym_<code>.png`: the owner's A–Z sheet and symbol pack cut glyph by glyph (glow
  removed; digits and symbols get the letters' outline and drop). Default subtitles.
  Rebuild with `tools/cut_letters.py` from `fonts/letters/REFERENCE_caption_font_AZ.webp`.
- `fonts/barlow-latin-900-italic.woff` (Barlow Black Italic, SIL OFL): fallback for digits and punctuation in subtitles
  (closest real font to the owner's A–Z sheet). Montserrat Black Italic is kept but retired for subtitles.

## In-video graphics (cut from the owner's symbol pack: `assets/fonts/graphics/`, `tools/graphics.py pack --name …`)
`arrow_red`, `arrow_yellow` (curved), `arrow_pink`, `arrow_yellow_straight`, `ring_red`, `ring_yellow`, `burst_white`,
`burst_yellow`, `marks_excl` (!!!), `marks_q` (??), `marks_qexcl` (?!), `lines_yellow`. Rebuild with `tools/cut_symbols.py`.
First used: yellow arrow on Steve's hairline (Steve 06 V6). The table below says which moment each kind fits.

### Moments
| Element | The moment it's for |
|---|---|
| `ring` red/yellow | Circle the thing the line is about (the spider, a number, a counter) |
| `arrow` red/yellow (`--flip`) | Point at an object or a small detail people would miss |
| `burst` white/yellow (`--text`) | A short shout line ("NO WAY!", "INSANE!") on a hype beat |
| `marks` !!! / ?? / ?! | Confusion or shock beat, next to (never on) the face |
| `lines` yellow | Shout lines beside a yell or a sudden realisation |

## Voice effects (post-process)
- Slow deep voice: `tools/slow_voice.py` at 0.625× (owner-approved pace). Deadpan or anticlimax lines.
- Rising-pitch count: rubberband pitch per counted number, snapping back for the punchline.
- Chipmunk/high pitch on a single over-excited line is the same tool (pitch only, tempo unchanged).

## Retired or unusable
- `MEME_GIFS/bro-is-finished-cooked(1).gif` is a fully black file (broken); use `cooked-dog.png` instead.
- `Reaction_Inserts/original_apple_rose_transparent.png` and `OIP.webp` (old rose) are retired; use the drooping crimson rose.
- `Reaction_Inserts/image(20261121-210133).png` (media-player screenshot) is retired.
- Brand logos (Expedia, GTA VI, KreekCraft overlay) only where a campaign explicitly allows them; Reach campaigns ban all logos.

## Missing (ask the owner if a clip needs them)
- Common stings we don't have: vine boom, record scratch, drumroll, "emotional damage". The owner can send any myinstants link.
