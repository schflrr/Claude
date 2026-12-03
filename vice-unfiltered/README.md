# Vice Unfiltered Studio

One folder per stage. Each job moves left to right, and nothing upstream is ever overwritten.

```
sources/ ──► work/ ──► exports/ + thumbnails/ ──► deliverables/
   ▲            ▲
assets/      tools/
```

| Folder | What lives there | Rule |
|---|---|---|
| `assets/CORE_2026-11-22/` | The CORE pack exactly as uploaded: SFX, brand, inserts, roses, style refs, covers, GIFs | Read-only, never edited |
| `assets/EXAMPLE_FINAL_EDITS/` | Past edits, kept as pacing references | Read-only |
| `assets/fonts/` | Anton, Bebas Neue, Oswald (SIL OFL, licenses alongside) | Your brand fonts take priority if supplied |
| `assets/ASSET_INVENTORY.csv` | Every asset: hash, duration, size, fps, audio, alpha, manifest match | Regenerated on every upload |
| `sources/<Streamer>/` | Raw stream footage, one folder per creator | Never deleted |
| `work/<Streamer>_<NN>_<Moment>/` | EDL, segments, frame checks, QC output for one clip | Scratch; safe to rebuild |
| `exports/` | `<Streamer>_<NN>_<Moment>_V<n>.mp4` | New version = new file; approved versions are never overwritten |
| `thumbnails/` | `<Streamer>_<NN>_<Moment>_THUMBNAIL_V<n>.png` + `.jpg` | Same versioning |
| `deliverables/<batch>/` | The finished package: MP4, thumbnail, `EDIT_NOTES.txt`, caption, titles, ZIP | Only QC-passed files |
| `tools/` | `intake.py`, `render_clip.py`, `thumbnail.py`, `qc.py`, `inventory.py` | Run with `python3 -I` from `vice-unfiltered/` |
| `studio/` | The control room page source | Published as a private claude.ai page |
| `BATCH_TRACKER.csv` | One row per clip (spec §8 columns) | Updated at every version |

## Job flow

1. **Upload**: attach source MP4s (plus any new assets) in the chat.
2. **Intake**: each file goes into its own folder under `sources/` or `assets/`, then `tools/inventory.py` refreshes the inventory and checks hashes.
3. **Review**: contact sheets, audio levels and a transcript draft go in `work/…`, and the strongest true moment is picked.
4. **EDL**: `work/…/EDL.csv` maps source time to output time for every cut, insert, freeze and SFX hit.
5. **Render**: FFmpeg segments are concatenated, and the export goes to `exports/`.
6. **QC**: `tools/qc.py` runs, plus a visual check of every insert, transition, freeze and the final frame.
7. **Thumbnail**: real frame cutouts plus a programmatic type layer, saved to `thumbnails/`.
8. **Deliver**: the package goes to `deliverables/<batch>/` (MP4, thumbnail or prompt + refs, source URL + timestamps, titles, captions, viral score, compliance checklist, recommended platform), a tracker row is added, and the files are sent in the chat.

## Owner decisions (newest first)

**2026-12-03**
- **New default subtitle style** (owner's A–Z typography reference): Barlow Black Italic caps (re-matched to the A–Z sheet the same day), white, black outline + 3D drop, no glow on white, keyword highlights in yellow/red/green, centred. `tools/subtitle.py` and the `subtitle` job event; details in EDIT_PLAYBOOK.md. Re-done the same day as letters cut from the owner's sheet (`tools/cut_letters.py`; the sheet and letters live in `assets/fonts/letters/`, gitignored like all assets). The digit/punctuation fallback font lives in `assets/fonts/`; to restore it run `npm pack @fontsource/barlow@5.1.0` and copy `files/barlow-latin-900-italic.woff`.
- **BenDaDonnn removed from the studio** (channel, 3 clips, upload records). Backup in `studio/db_export_removed/`; his footage and exports stay on disk. Existing clips are kept as they are (no re-edits of the library).

**2026-12-02: Voice and sound moves added**
- **Rising-pitch count (owner idea):** when a streamer counts something up (sacks, kills, wins, deaths), raise the voice one whole tone per count (rubberband pitch, tempo unchanged), up to an octave on the last number, then snap back to normal for the punchline. Same words, pitch only. First used on Steveeeyyy 03 Sack Count V2.
- **Surprise MF** (`assets/USER_ADDED/sfx/surprise-mf.mp3`, Sgt. Doakes, *Dexter*): hit it on the first frame of an ambush, jump scare, sneak attack, monster reveal or plot twist, then cut away or punch in; never over dialogue, at most once per clip. It contains the F-word, so the uncensored file is only for no-campaign clips where swearing is fine (Steveeeyyy). For campaign clips use the clean `surprise-mother-quack.mp3` ("Surprise, mother—" + quack on the swear). Not for Marlon or Social Media Justice (tone).

**2026-12-02: Zoom fix.** `render_clip.py` zooms used to anchor to the top-left corner whatever `center` said (ffmpeg crop reads the pre-zoom size). Fixed: the offset now uses the zoom expression, so `center` works. Clips rendered before this date have top-left-anchored zooms.

**2026-12-02: New-streamer workflow (owner's ChatGPT master prompt, merged)**
The full prompt is saved locally as `NEW_STREAMER_PROMPT.md` (not in git). It adds steps and deliverables; it does **not** replace any earlier decision below. Where the two disagree, the earlier owner decision wins.
- **Before any edit for a new streamer:** read the live campaign brief, confirm it is still taking clips (and on which platforms), and check the remaining budget. Never invent a requirement, rate or timestamp. If the brief, footage or a reference file is missing or restricted, flag it before production.
- **Footage:** only authorized sources named in the brief (official VODs/videos posted after the campaign went live). Record the exact source URL and start/end timestamps for every clip.
- **Moment scan:** list candidate moments with exact timestamps and a **viral score from 1 to 100**, ranked; edit the strongest first. Same scan method as Ben/Foltyn (transcript + loudness + frames), with frames checked before claiming what happens.
- **Length:** aim for 20–45 s unless the brief says otherwise. A naturally short moment (e.g. Foltyn 07 Gator, 12 s) stays short rather than padded.
- **Hook in the first 1–2 s;** cut dead air; strategic zooms on real face reactions.
- **Subtitles:** the prompt's "animated subtitles" means our approved style here: key lines only, white rounded box, no outlines, no pop animation, never touching other on-screen text (decisions of 2026-11-27 and 2026-11-23 stand).
- **Emoji:** only inside the caption box text. Still no emoji sticker pops in the video (2026-11-23 stands).
- **Slurs:** cut or quack-censored, never kept, even if the creator allows it. `really-clean.mp3` ("Really?" alone, quack removed) is available for the bruh/kid beat.
- **SFX:** at most about 3 per clip, varied across clips; nothing repetitive.
- **Thumbnails:** the same three styles, rotated (Reaction Split, Comic Chaos, Dark Mystery), centre-3:4 safe zone. If a brief bans AI-generated content, check whether that covers thumbnails; if it does, build the thumbnail from real frames with `tools/thumbnail.py` instead of an image-model prompt.
- **Per-clip deliverables (added to the posting pack and the studio card's notes):** final MP4, thumbnail (or prompt + reference frames), source URL + timestamps, 3+ titles, per-platform captions with the required tags/hashtags/disclosure, viral score, a campaign compliance checklist, and the recommended platform (e.g. TikTok only while a campaign has YouTube paused).
- **QC adds:** spelling, required overlays/tags, safe zones and campaign eligibility, on top of `tools/qc.py` and the frame-by-frame check.
- **Never post or submit anything.** The owner posts and submits (within 30 minutes of posting, to the right campaign).

**2026-12-01**
- **Steveeeyyy 02 Aura V11:** quack removed from the "Really?" beat at the owner's request (clean `really-clean.mp3`), unimpressed kid in place of bruh.jpg, full slow-voice line kept. The uncensored slur version was declined.

**2026-11-27**
- **Thumbnail prompts rotate the three styles** (Reaction Split = big reaction, Comic Chaos = chaotic/funny fail, Dark Mystery = discovery). Label each ChatGPT prompt with its style and don't repeat one style across a whole batch.
- **Slow deep voice (approved signature move):** on a fitting real line (a dramatic, deadpan or anticlimax line), slow picture and voice to 0.625x with the pitch dropped (ffmpeg `rubberband=tempo=0.625:pitch=0.62`, `setpts=1.6*PTS`; owner prefers this pace over 0.5x). Use it in future edits where it fits; never to change what was said. Existing library clips stay as they are unless there's a clear opportunity.
- **Bruh beat:** bruh.jpg + `really-quack.mp3` ("Really?" with the slur cut out and quacked) + TV static is approved for no-campaign clips. Never the uncensored slur sound.
- **Subtitles never touch other on-screen text** (the caption box, burned-in captions, game UI). `render_clip.py` now refuses a job whose timed subtitle overlaps the caption-box overlay while both are on screen.
- **TikTok thumbnails, zoom out:** TikTok's profile grid crops the 9:16 cover to roughly the middle 3:4. Keep the headline, the face and the key action inside that centre area, with room to spare top and bottom. Every thumbnail prompt says so.
- **Key-moment subtitles:** going forward, subtitle only the key lines (the hook, the punchline, a quotable line), never the whole clip. Words must be verified against the audio. Style: the approved white rounded box (black Montserrat SemiBold) in the lower third over the gameplay. No outlined text.
- **Caption box timing:** on clips longer than 20 s, show the narrator caption box for the first 5 s only (job `overlay` with `"to": 5.0`). Shorter clips keep it the whole way.
- **Vary the assets:** rotate through the newer sounds and meme clips (oh-no laugh, club-kid dance, Friday "daaamn", WWE shocked fan, screaming woodchuck, Here we go again, Dafoe looking up) instead of the same explosion/shocked hits every clip. Video memes go in with `insert_video` (own audio unless `"audio": false`).
- **Game subtitles:** check every clip's burned-in game subtitles for swearing (OCR pass) and blur the subtitle strip at those moments.
- **Thumbnails:** the owner makes them with an image model from prompts + real reference frames; supply prompts and frames per clip.
- **Sad ending (signature move, from the Brendan Ruh reference):** on a real L, hard-cut to a ~7.5 s grey freeze (`freeze` with `"grade": "dark"`, `"fade_out"`, `"sfx_fade"`; vignette kept on the face) with `oh-no-no-no-laugh.mp3`, fading to black.
- **Caption style approved:** TikTok-style narrator caption, white rounded box, black Montserrat SemiBold, Noto emoji, for the whole clip (`tools/caption_box.py` → job `overlay`). Deadpan and true, ending in 💀💔 on sad endings.
- **Thumbnails: three new styles from the owner's references** — Comic Chaos (`comic`), Dark Mystery (`mystery`), Reaction Split (`split`). Tabloid Strip and Hype Reaction are retired (kept). Rotate the three per clip and pick the one that fits the moment.

**2026-11-26**
- **Foltyn and BenDaDonnn added (GTA 6 x Foltyn; BenDaDonnn x Puffco GTA 6), rules unconfirmed.**
- **Roster cut to two streamers: Steveeeyyy and IShowSpeed.** Dom, KreekCraft, Dylan Page and SypherPK are dropped. Their studio records are moved to `studio/db_export_removed/` (restorable); their assets (KreekCraft overlay, Dom example edits, GTA VI logo) stay in `assets/` untouched. This overrides the master prompt's Dom/KreekCraft/Steveeeyyy rotation.

**2026-11-23**
- **No emoji sticker pops in videos.** The Noto stickers stay in Assets for other uses, but none go into edits unless asked.
- **No burned-in subtitles in the outlined Oswald style.** Edits go without subtitles until the owner picks a caption style. A short hook title in the top band is fine.
- **Signature gag added:** at a big reveal, freeze on the streamer's face, pixel "deal with it" sunglasses drop from the top onto the eyes, the frame goes black-and-white, then a hard cut to a meme picture (e.g. Peter Griffin) with CapCut_Explosion_Sound on its first frame.
- **Rose freeze** uses `drooping_crimson_rose_sticker.png`. The original Apple rose is retired.
- **Steveeeyyy explosion insert:** the media-player screenshot is dropped. It's now `bro.jpg` with the explosion, then static.
- **Thumbnails:** Tabloid Strip and Hype Reaction are in use; Poster and Color Block are retired.
- **Assets tab:** trimmed to Thumbnail styles, Sound effects, Meme GIFs, Reaction inserts, Emoji stickers, Brand, Example edits, Fonts and Not uploaded yet.

## Thumbnail styles

`tools/thumbnail.py <job.json>` builds a 1080×1920 PNG + JPG from real clip frames, with type set in code. It never generates faces or lettering. Samples are in `thumbnails/TEMPLATE_SAMPLES/` and in the studio under Assets → Thumbnail styles.

| Style | Template | Status | Look |
|---|---|---|---|
| Comic Chaos | `comic` | **In use** | Comic-print real frame, pink starburst, stacked yellow/white/red italic headline, yellow GTA 6 tag, outlined cut-out |
| Dark Mystery | `mystery` | **In use** | Dark graded full-bleed frame, white+red headline with brush underline, red GTA 6 tag, yellow ring + arrow |
| Reaction Split | `split` | **In use** | Vivid full-bleed gameplay, big glowing cut-out bottom-left, white+red headline across the bottom, GTA 6 on a red brush |
| Tabloid Strip | `tabloid` | Retired 2026-11-27 (kept) | Full-bleed portrait, black torn headline slab (Anton), two-panel strip |
| Hype Reaction | `hype` | Retired 2026-11-27 (kept; folded into Reaction Split) | The owner's three references: real streamer cut-out with white rim and glow, Montserrat Black Italic headline with a neon key word, brush underline, emoji, bursts, speed lines, optional arrow, inset and logo |
| Comic Pop Poster | `poster` | Retired (kept) | |
| Color Block Cover | `blocks` | Retired (kept) | |

**Rotation.** Alternate the two styles in use and flip each streamer every batch:

- Batch 01: Steveeeyyy Hype, IShowSpeed Tabloid
- Batch 02: Steveeeyyy Tabloid, IShowSpeed Hype

A third style gets added when the owner has one. Record the style in the tracker's `thumb_style` column.

**Hype job extras:**

- `emoji`: one character, rendered with Noto Color Emoji.
- `fill`: green / yellow / pink / white.
- `underline`, `glow`, `burst`: hex colours.
- `arrow`: `{"from":[x,y],"to":[x,y]}` in canvas fractions.
- `second`: an inset reaction box.
- `logo`: a logo file the owner supplies. Never recreated. Use it only on confirmed GTA VI clips.

**One-time setup for cut-outs** (fresh session):

```bash
pip install onnxruntime scipy
```

```bash
mkdir -p assets/models && curl -L -o assets/models/birefnet_lite.onnx https://huggingface.co/onnx-community/BiRefNet_lite-ONNX/resolve/main/onnx/model.onnx
```

Also get the person-only model, which excludes chairs (used automatically when present; MIT, ~970 MB):

```bash
curl -L -o assets/models/birefnet_portrait.onnx https://huggingface.co/onnx-community/BiRefNet-portrait-ONNX/resolve/main/onnx/model.onnx
```

About 16 s per cut-out on CPU. Edges are choked 1 px and colour-decontaminated, so no background tint stays in the fringe. No white outline by default (owner's call). `rim` sets one in px if ever wanted.

**Hand cleanup** when a sliver of chair survives: `"erase": [{"box":[x,y,w,h], "dark_below":75, "keep_ellipse":[cx,cy,rx,ry]}]` in portrait-crop pixels. This removes only near-black pixels in the box and protects the ellipse (e.g. a headphone cup).

**GTA VI logo:** `assets/BRAND_USER/gta6_logo.png`, supplied by the owner. Set `"logo": "assets/BRAND_USER/gta6_logo.png"` only for confirmed GTA VI clips.

## Titles and captions (ChatGPT)

`tools/titles.py <job.json>` sends ONLY facts verified from the footage to ChatGPT (OpenAI API, model picked automatically). It asks for 5 emoji-heavy, clickbait-but-true titles, a favourite, and YouTube, TikTok and Instagram captions. It then checks emoji counts, length, unverified quotes, an unconfirmed game name, the streamer name, and campaign CTA/hashtags/disclosure copied verbatim. A person still checks every option against the clip before delivery.

The API key comes from the environment's network secret for `api.openai.com`. No key is stored in files.

## Posting schedule

The studio's Upload Desk schedules every approved clip in Pacific time (`settings/schedule` in the studio database; editable under More → Accounts).

| Account | Slots (PT) |
|---|---|
| TikTok | 6/day: 07:30, 10:00, 12:30, 15:00, 17:30, 20:00 |
| YouTube Shorts | 6/day: each TikTok slot + 15 min |
| Instagram Reels | 3/day: 11:00, 16:00, 19:30 |

- Each approved clip takes the next free slot per account, in approval order.
- A slot missed by more than 45 min rolls to the next free one.
- Instagram clips that can't get a slot within a day go to an optional backlog.
- Pressing **Uploaded** records the slot it filled (`slot_at` on the publication).

## Campaign checklist (check before every edit)

The studio's Campaign rules page is the source of truth. Re-check the live brief each batch. Highlights that change the edit or the thumbnail:

**Steveeeyyy**
- No paid campaign confirmed. Verify identity, footage rights and reposting terms before posting as a paid clip.

**IShowSpeed × Expedia ($8,000)**
- Footage only from the Nov 6 stream, 2:46:29 to the end.
- Must say "Expedia", and Expedia is a major focus.
- Name the destination accurately.
- `#IShowSpeed`.
- Only the Expedia logo allowed (thumbnail `"brand": false`, `"logo"` = an Expedia file). Files are in `assets/BRAND_USER/expedia/`: `*_white-text.png` on dark backgrounds (Hype), `*_dark-text.png` on light ones (Tabloid).
- TikTok, Reels and Shorts only.
- Streamer/travel-niche account only.

**GTA 6 x Foltyn (Content Rewards)** (Clipper Guide from owner, 2026-11-26)
- Source: only NEW GTA 6 videos on youtube.com/@FoltynGaming3/videos. No GTA 5.
- First caption line tags Foltyn: TikTok @klfoltyn, Instagram @realfoltyn, YouTube @FoltynFamily.
- No external logos of any kind (thumbnail `"brand": false`, no `logo`). No negativity toward Foltyn.
- Minimum 0.75% engagement for approval; don't post to low-engagement accounts. No story shares or collab posts.
- No repeats, stolen clips or stolen/reworded captions: a reused clip needs a new edit and a unique caption.
- All campaigns (their rules): no low-quality or rushed posts; check provided cut-downs for cursing and logos.
- Pay unconfirmed (snapshots): about $1.50 per 1K views, TikTok and YouTube, $5,000 budget.

**BenDaDonnn x Puffco GTA 6 (Content Rewards)** (brief from owner, 2026-11-26)
- Only Ben's Puffco GTA stream, posted after the campaign went live. Puffco (device, jar or shoutout) must appear somewhere in the clip.
- Qualifies: genuine positive hits and in-session reactions, big clouds, jar reactions (smelling the hash), high first reacts to GTA, hyped moments (Ben or chat), Hash Butler tips/lore/banter, positive Puffco shoutouts, GTA x Puffco crossover.
- Doesn't qualify: complaints, bad hits or device frustration, anything negative about Puffco or the sponsorship, highly offensive content, gambling (slots, blackjack), botting.
- Pay unconfirmed (snapshots): $1 per 1K views, $2 min / $400 max per clip, $10,000 budget. Hashtags, CTA and disclosure wording still needed.

**Emiru x ExtraEmily (Reach, via Content Rewards)** (read from reachclipping.com/Emiru and the Content Rewards page, 2026-12-02)
- Status: live, launched 2026-12-02, $0 of $7,500 spent. $2 per 1K views on TikTok, Instagram, YouTube and X; $20 min / $500 max per video; payout starts at 10,000 views (MVR) and approval.
- Footage: only the Nov 29 streams. Emiru VOD 2944650569, 5:34:02 to 7:39:02. ExtraEmily VOD 2944718982, 4:11:11 to 6:18:36 (the page's link starts at 4:12:09). Nothing outside those windows.
- Emiru or ExtraEmily must be the main focus. Caption or on-screen text must name at least one of them.
- Required hashtags: `#fortnitecreative #uefn`.
- No logos of any kind. No AI-generated videos (Reach: "one strike", AI content bans you from every Reach campaign). Use real-frame thumbnails for this campaign, not image-model covers, unless the owner decides otherwise.
- No negativity toward Emiru, ExtraEmily or any associated brand/platform/organisation; no hate farming or false narratives.
- No botting, reposts or collab posts. English captions and text only. Audience at least 50% USA/CA/AU/UK/NZ. Account niche must be related (streamer clips is fine).
- Submit within 30 minutes of posting, in Content Rewards (Whop account verified via Connected Accounts).

**Nogla Fortnite Creative (Reach, via Content Rewards)** (read from reachclipping.com/Nogla and the Content Rewards page, 2026-12-02)
- Status: live (launched 2026-11-26), $0 of $5,000 spent. $2 per 1K on TikTok, Instagram, YouTube and X; $20 min / $500 max; 10,000-view MVR.
- Footage only: Nogla VOD 2928889524 (0:00 to 2:42:14), PastaroniRavioli VOD 2928896805 (14:58 to 2:25:44), Emerome VOD 2932512087 (15:19 to 2:19:09), MooMooClover VOD 2932480450 (50:50 to 2:54:03). The Nov 11/14 and Nov 11/18 streams.
- The clip must show Nogla + PastaroniRavioli, or Emerome + MooMooClover, playing together as the main focus.
- Caption or overlay names at least one of the four. Hashtags `#fortnitecreative #uefn`. Gaming account. Same English/50% audience, no-logo, no-AI, no-negativity, no-hate-farm and 30-minute submit rules as Emiru.

**Marlon, YouTube Shorts only (Reach, Content Rewards campaign 7f641c5d)** (unlocked rules page reachclipping.com/Marlon with the listing's access code, 2026-12-02)
- Status: live (launched 2026-12-02), $0 of $2,500 spent. $2 per 1K, YouTube Shorts only, $20 min / $300 max, 10,000-view MVR. Not the old $5,000 campaign 6a478a78 (spent, paused; the rules page's Join button still points there) and not the $1,700 one.
- Footage only from the approved Botswana trip: the YouTube vlog, two Instagram cutdowns and a six-frame Instagram Story (Drive folder 11C6zF0VE3otqH4F9Pc3o-ZINSYmk6RDk; info doc 1byUe_IuIjGYAAikJTaxNmXm6Ou9CPqi5b6yAyLTqq58). The Content Rewards page also has 1 hidden creator requirement and 3 files, visible only after joining.
- Marlon is the main focus, and every clip ties back to natural diamonds (Botswana's education, infrastructure, communities). Caption or overlay names Marlon. Every caption has `#Marlon`, 4 to 6 hashtags total: at least one campaign hashtag (#RealDiamonds #DiamondStory #DiamondOrigin #JewelleryTok #NaturalDiamonds #HeritageAndPride #FromTheEarth #TravelDiary #BeautifulThingsFromAfrica #LoveFromAfrica #DiamondCommunity #Botswana) and at least one discovery hashtag.
- Never mention or compare lab-grown diamonds (clip, caption, overlay, hashtags, comment replies). No sensational hooks, misleading clickbait or edits that change meaning; preserve context; show local people and mining with dignity. No voiceover/overlay that drifts off the message. Funny moments only if respectful and on-message, so meme inserts are kept to a minimum or left out.
- From the info doc: never use 0:47 to 0:53; blur or crop licence plates at 3:13, 3:58, 10:21, 10:24, 20:30, 28:23; avoid logos at 2:24, 14:42, 29:02, 36:20; avoid uncleared music at 13:55, 18:30; avoid 0:26 (war), 9:46 (zebra meat), 21:23, 29:39 (alcohol); 12:10 and 19:09 need review. Priority moments: 1:30, 3:18, 17:30, 39:20, 42:51.
- No logos, no AI-generated video, no repetitive or non-matching thumbnails.

**TJR $100,000 Clipping (Reach, Content Rewards a2730f07)** (read from reachclipping.com/TJR and the Content Rewards page, 2026-12-02)
- Status: live (launched 2026-12-02), $0 of $100,000 spent. $0.65 per 1K on TikTok, Instagram and YouTube; $3.25 min / $500 max; 5,000-view MVR. 4 reference files are visible only after joining.
- Any video, stream or clip featuring TJR (YouTube @TJRTrades and @TRichesTrades, kick.com/tjr, Instagram @tjr, TikTok @tylerjrichez). TJR must appear.
- Hashtag `#TJR`. Related-niche account (a gaming account posting trading clips risks rejection). No negativity, no logos, no repetitive or non-matching thumbnails, no hate farming, 30-minute submit.
- Owner direction: trading psychology, discipline, emotional trading, mistakes, lifestyle; black/white/gold with a little green; fewer comedy SFX. Never invent profits, promise returns or misstate performance.

**Social Media Justice (Reach, Content Rewards cc01471a)** (read from reachclipping.com/SocialMediaJustice, its example-footage doc and the Content Rewards page, 2026-12-02)
- Status: live (launched about 3 weeks ago), $4,753 of $20,833 spent ($16,080 left), 38 clippers. $3 per 1K on TikTok, Instagram and YouTube; $15 min / $300 max; 5,000-view MVR. 3 reference files and 1 content rule are visible only after joining.
- Source: AJ's Social Media Justice podcast (YouTube 6uSskUaDL90; also Drive file 1tTq5MTsNm76ek5ftbi9QbNZkCd30NMcZ), or any footage that clearly shows social media addiction's impact on young people. The page also suggests movie/TV/cartoon scenes and other YouTube videos, but those are third-party copyrighted: use AJ's podcast unless the owner supplies footage he has rights to.
- **The account bio must carry socialmediajusticereview.com.** (TikTok only allows a bio link on business accounts or 1,000+ followers.)
- Hashtag `#SocialMediaJustice`. Must convey the campaign message; suitable for a young audience. No shaming or mocking people who struggle with addiction; no self-harm; no hate farming, rage bait or drama framing. No logos. No duplicate URL submissions. English, 50% USA/CA/AU/UK/NZ audience. Any account niche is allowed.
- Owner direction: documentary style, subtle sound design (no comedy SFX), accurate subtitles, no exaggerated science, no out-of-context lines. We have no licensed B-roll library; B-roll only from the podcast itself or footage the owner licenses.

**All campaigns**
- English text only.
- No AI-generated footage, voices or reactions.
- No collab posts, reposts or botting.
- Captions and thumbnails must be true to the clip.

## The studio (control room)

Private page: https://claude.ai/artifact/5AXMPAZV6DZKhX873KXRni (rebuilt 2026-11-26; the original ScqKbuLk3EXQ4kEHvEhFBS is not shared with this account) (source: `studio/vice-studio.html`). It follows the Prism Studio layout with Vice Unfiltered's own look:

- **Home:** a poster per streamer.
- **Streamer room:** a strip of the other streamers, the header, the batch bar, *Ready to post* (one card per account) and *In the edit*.
- **Upload Desk** and **Review** (approve the clip or request changes).
- **More:** Library, Campaign rules, Accounts.

All records live in the page's database, never in the page source:

| Collection | Doc id | Fields |
|---|---|---|
| `streamers` | slug | name, platform_note, accent, accent_ink, order, archived, campaign {name, cta, hashtags, overlay, audio, disclosure, notes, verified_at} |
| `accounts` | youtube / tiktok / instagram | handle (null until you give it), active (false = switched off everywhere) |
| `batches` | batch01… | label, created_at, streamers[], active |
| `clips` | `<slug>-<NN>-<moment>-v<n>` | streamer, clip_no, moment, version, batch, status (editing, qc, ready_for_review, revision, approved, archived), runtime_s, video_url, thumb_url, title, titles[], exports {youtube/tiktok/instagram: {title, caption, hashtags, disclosure}}, edit_notes, qc, review_note, created_at |
| `publications` | `<clipId>__<platform>` | written only by the page's buttons: status (ready / uploaded / submitted), uploaded_at, submitted_at |

**Delivering a clip into the studio:** once the clip passes QC, upload the MP4 and thumbnail to the studio's asset store (Artifact publish with `url`, `asset: true`, `file_paths`; 20 MiB cap per file). Then write the `clips` doc with the returned URLs and status `ready_for_review`. The clip shows up under Review. When it is approved, its cards appear in the streamer's room and on the Upload Desk. A *Request changes* note lands in `review_note`, which is read back for the next version.

## Git

Only this README, `CLAUDE.md`, `.gitignore` and `tools/` are tracked. The host repo `arzateruben22/Claude` is **public**, so media, brand files, meme audio, the master prompt, `ASSET_NOTES.md` and `BATCH_TRACKER.csv` stay out of it until a private repo exists.
