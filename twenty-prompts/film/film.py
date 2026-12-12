"""Twenty Prompts: the full eight-minute cut (CPU build from the reference stills).

0:00-0:30 reuses the textless opening proof (proof/opening-30s-textless.mp4). Everything after is
built here: shots and cuts from the 40 frames, handheld drift, rain, light changes, the bus wipe,
the spinner, the prompt counter, captions, date labels and the synthesized shop sound and beat.

    python3 film.py render  [workers]   -> film/out/  (master 4K captioned, textless 1080p, SRT, WAV)
    python3 film.py still T             -> film/out/still_T.jpg
"""
import os, sys, math, subprocess, wave
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
REF = os.path.join(ROOT, "refs", "Frames")
OUT = os.path.join(HERE, "out")
OPEN = os.path.join(ROOT, "proof", "opening-30s-textless.mp4")
OPEN_WAV = os.path.join(ROOT, "proof", "opening-30s.wav")
W, H, FPS, DUR = 1920, 1080, 24, 480.0
N = int(DUR * FPS)

def fc(q): return subprocess.run(["fc-match", "-f", "%{file}", q], capture_output=True, text=True).stdout
FONT, FONT_M, MONO = fc("Inter:semibold"), fc("Inter:medium"), fc("JetBrains Mono:medium")
CHALK, GRAPH, MAG, AMB = (244, 241, 234), (34, 34, 38), (232, 58, 150), (242, 168, 58)

def ease(x): x = min(max(x, 0.0), 1.0); return x * x * (3 - 2 * x)
def ramp(t, a, b): return ease((t - a) / (b - a))

# ---------------- shots: (start, frame file stem, focal x, focal y, flags) ----------------
SHOTS = [
    (30.0, "02_the_billion_dollar_idea", .55, .34, ""),
    (34.0, "02a_the_night_shift", .74, .52, "rain"),
    (47.0, "03_the_paper_prototype", .45, .68, ""),
    (56.0, "03a_sketch_to_screen", .62, .42, "mirror"),
    (66.0, "03b_wrong_way_up", .52, .38, ""),
    (74.0, "04_the_first_invitation", .62, .45, ""),
    (96.0, "05_the_first_pair", .45, .52, ""),
    (108.0, "05a_one_screen", .50, .55, ""),
    (120.0, "06_the_glass_wall", .62, .45, ""),
    (133.0, "06a_a_stranger_looks_in", .36, .40, "bus"),
    (146.0, "07_the_sealed_envelope", .42, .52, ""),
    (156.0, "07a_who_gets_to_see_it", .68, .45, ""),
    (165.0, "08_a_stadium_comes_alive", .42, .48, ""),
    (176.0, "08a_track_level", .80, .50, ""),
    (187.0, "09_the_cheering_crowd", .50, .40, ""),
    (201.0, "09a_halfway_there", .56, .52, "spinner"),
    (214.0, "10_a_picture_from_mars", .55, .55, "illus"),
    (227.0, "10a_listening_to_mars", .62, .32, ""),
    (240.0, "11_the_thumbnail_trick", .58, .45, ""),
    (255.0, "11a_the_cheer_arrives", .62, .50, ""),
    (265.0, "12_launch_morning", .80, .30, ""),
    (275.0, "12a_moms_old_phone", .45, .58, ""),
    (283.0, "13_the_workbench_test", .45, .42, ""),
    (308.0, "14_a_dance_finds_a_crowd", .50, .45, "rain"),
    (318.0, "14a_new_york_answers", .52, .40, ""),
    (327.0, "14b_the_first_dollar", .60, .55, ""),
    (333.0, "15_the_empty_booth", .36, .55, "flicker"),
    (349.0, "15a_before_the_blackout", .42, .50, "rain,blackout"),
    (360.0, "16_the_dark_city", .50, .50, "rain"),
    (380.0, "17_one_prompt_left", .62, .48, "dark"),
    (398.0, "17a_one_request_left", .36, .35, "dark"),
    (404.0, "17b_a_knock_at_the_glass", .74, .35, "dark"),
    (413.0, "18_a_picture_leaves_the_screen", .42, .60, ""),
    (425.0, "18a_the_fastest_route", .58, .50, ""),
    (435.0, "19_three_blocks", .50, .45, ""),
    (444.0, "19a_a_coffee_ring", .55, .45, ""),
    (454.0, "19b_she_got_it", .50, .48, ""),
    (459.0, "20_the_missing_sound", .50, .42, ""),
    (478.2, None, 0, 0, "black"),
]
_img = {}
def still(stem):
    if stem not in _img:
        _img[stem] = cv2.cvtColor(cv2.imread(os.path.join(REF, stem + ".jpg")), cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
    return _img[stem]

def shot_at(t):
    for i in range(len(SHOTS) - 1, -1, -1):
        if t >= SHOTS[i][0]:
            end = SHOTS[i + 1][0] if i + 1 < len(SHOTS) else DUR
            return i, SHOTS[i], end
    return None

def camera(t, a, b, fx, fy, idx):
    """Coverage inside one beat: a wide, then a closer angle, then (long beats) a second wide. Slow drift and handheld."""
    d = b - a; u = (t - a)
    if d >= 16: cuts = [(0, .42, 1.0), (.42, .76, 1.55), (.76, 1.0, 1.16)]
    elif d >= 8: cuts = [(0, .55, 1.0), (.55, 1.0, 1.5)]
    else: cuts = [(0, 1.0, 1.0)]
    for k, (c0, c1, z) in enumerate(cuts):
        if u < c1 * d or k == len(cuts) - 1: break
    s0, s1 = a + c0 * d, a + c1 * d; v = (t - s0) / max(s1 - s0, 1e-3)
    sign = 1 if (idx + k) % 2 == 0 else -1
    zz = z * (1.0 + 0.025 * v)
    cx = W / 2 + (fx * W - W / 2) * (0 if z == 1.0 else 1) + sign * 14 * (v - .5)
    cy = H / 2 + (fy * H - H / 2) * (0 if z == 1.0 else 1) + 4 * (v - .5)
    j = 1.1
    cx += j * (math.sin(t * 1.7 + idx) * .6 + math.sin(t * 3.1 + 2 * idx) * .4)
    cy += j * (math.sin(t * 1.3 + 3 * idx) * .6 + math.sin(t * 2.7 + idx) * .4)
    hw, hh = W / 2 / zz, H / 2 / zz
    cx = min(max(cx, hw), W - hw); cy = min(max(cy, hh), H - hh)
    return np.float32([[zz, 0, W / 2 - zz * cx], [0, zz, H / 2 - zz * cy]])

# ---------------- effects ----------------
class Rain:
    def __init__(self, n=520, seed=1):
        r = np.random.default_rng(seed)
        self.x = r.uniform(0, W, n); self.y = r.uniform(0, H, n); self.v = r.uniform(500, 1300, n); self.l = r.uniform(14, 46, n); self.a = r.uniform(.08, .32, n)
    def layer(self, t):
        lay = np.zeros((H, W), np.float32); y = (self.y + self.v * t) % H
        for xi, yi, li, ai in zip(self.x, y, self.l, self.a):
            cv2.line(lay, (int(xi), int(yi)), (int(xi + li * .12), int(yi + li)), float(ai), 1, cv2.LINE_AA)
        return cv2.GaussianBlur(lay, (3, 3), 0)
RAIN = Rain()

def spinner(img, t):
    """09a: freeze only the transfer. A wait icon spins on the phone."""
    cx, cy, r = int(.556 * W), int(.60 * H), 26
    out = img.copy(); lay = np.zeros((H, W), np.float32)
    for k in range(12):
        a = t * 2 * math.pi * 0.9 + k * math.pi / 6
        al = (k + 1) / 12
        p0 = (int(cx + .45 * r * math.cos(a)), int(cy + .45 * r * math.sin(a))); p1 = (int(cx + r * math.cos(a)), int(cy + r * math.sin(a)))
        cv2.line(lay, p0, p1, al, 4, cv2.LINE_AA)
    lay = lay[..., None]
    return out * (1 - .85 * lay) + .85 * lay * np.array([.95, .95, .95], np.float32)

def bus_wipe(img, t, t0=138.0, dur=1.1):
    if not (t0 <= t < t0 + dur): return img
    u = (t - t0) / dur; x0 = -1.2 * W + u * 2.6 * W
    xx = np.arange(W, dtype=np.float32)
    band = np.clip(1 - np.abs(xx - x0 - .6 * W) / (.62 * W), 0, 1) ** .6
    band = band[None, :, None]
    dark = cv2.blur(img, (151, 9)) * np.array([.25, .26, .3], np.float32)
    return img * (1 - band) + dark * band

def practicals_off(img, k):
    """Take away the practical lights: pull down highlights first, then everything."""
    lum = img.mean(axis=2, keepdims=True)
    hi = np.clip((lum - .45) / .35, 0, 1)
    return img * (1 - k * (.75 * hi + .35))

# ---------------- counter, prompts, captions ----------------
# (prompt shown from, chirp at, prompt text, reply, reply until, remaining after)
Q = [
    (30.0, 32.6, "How do I make a billion-dollar app?", "Who would use it tonight?", 35.4, 18),
    (47.6, 50.6, "Can you turn this sketch into an app?", "Put both pictures edge to edge.", 53.6, 17),
    (66.4, 69.6, "Why do the cups miss?", "The preview is mirrored.", 72.4, 16),
    (90.0, 93.0, "Can you join both pictures?", "Hold the phones together.", 95.8, 15),
    (121.0, 124.0, "Who can see Mom’s picture?", "Right now? Anyone who looks.", 127.0, 14),
    (139.4, 142.2, "What should we keep private?", "Everything. Drop the public wall.", 145.5, 13),
    (146.4, 149.6, "Can only the invited person open it?", "Yes. Lock it to one person.", 152.6, 12),
    (166.4, 170.0, "Can two crowds cheer together?", "Pair each party with a friend.", 173.4, 11),
    (188.0, 191.6, "What if everyone hits send together?", "Test it. Send a hundred at once.", 195.0, 10),
    (241.0, 244.0, "What could we send first?", "A tiny preview. Then the full photo.", 248.0, 9),
    (267.6, 271.4, "Should we build for the newest phone?", "Build for Mom’s phone.", 274.6, 8),
    (284.0, 287.6, "Help me test the oldest screen here.", "Simplify. Send the cup first.", 291.0, 7),
    (309.0, 312.6, "Can friends finish each other’s dance?", "Two photos. One pose.", 316.0, 6),
    (327.2, 329.4, "What could we sell?", "A real print. One dollar.", 331.2, 5),
    (372.6, 375.8, "Why won’t my photo send?", "Your network is down.", 379.6, 4),
    (381.0, 384.0, "Can I use your connection?", "Only you can talk to me.", 388.0, 3),
    (389.0, 392.0, "Will she get it later?", "Saved here. Not delivered.", 395.4, 2),
    (398.2, 400.4, "What can I still use?", "The battery printer.", 403.4, 1),
    (409.0, 412.2, "One rider. How do we all get replies?", "A card with a tear-off reply.", 415.2, 0),
]
CAPS = [  # (start, end, [(text, colour)])
    (36.0, 39.6, [("Your contacts are empty.", CHALK)]),
    (39.6, 42.6, [("Except ", CHALK), ("Mom.", MAG)]),
    (42.6, 46.6, [("Your shifts barely overlap.", CHALK)]),
    (56.2, 59.8, [("First test.", CHALK)]),
    (60.4, 65.6, [("Spot the mistake?", CHALK)]),
    (72.6, 74.6, [("Fixed. One invitation.", CHALK)]),
    (75.6, 80.0, [("Mom answers first.", CHALK)]),
    (98.0, 101.6, [("Two halves. One toast.", CHALK)]),
    (109.0, 112.4, [("Other Half.", AMB)]),
    (112.6, 116.2, [("Someone in line wants a turn.", CHALK)]),
    (116.4, 119.8, [("15", MAG), (" left.", CHALK)]),
    (128.0, 132.6, [("Imagine every photo in the window.", CHALK)]),
    (134.0, 137.8, [("Strangers looking in.", CHALK)]),
    (157.0, 160.8, [("Invited: sees the picture.", CHALK)]),
    (161.0, 164.8, [("Stranger: sees ", CHALK), ("nothing.", MAG)]),
    (196.0, 200.6, [("The queue ", CHALK), ("jams.", MAG)]),
    (202.0, 206.4, [("Halfway there.", CHALK)]),
    (207.0, 213.8, [("10", MAG), (" left.", CHALK)]),
    (215.0, 219.0, [("Meanwhile, Mars.", CHALK)]),
    (219.4, 225.4, [("A picture just made it here from Mars.", CHALK)]),
    (228.0, 233.0, [("A tiny one first. The big one later.", CHALK)]),
    (233.6, 239.8, [("Why is yours still ", CHALK), ("stuck?", MAG)]),
    (249.0, 254.4, [("Small travels fast.", CHALK)]),
    (256.0, 260.2, [("The cheer arrives.", CHALK)]),
    (260.6, 264.8, [("Then it sharpens.", CHALK)]),
    (276.0, 282.8, [("Her screen is still waiting.", CHALK)]),
    (292.0, 299.8, [("One phone stays dark.", CHALK)]),
    (300.4, 307.8, [("On Mom’s phone, the yellow cup appears.", CHALK)]),
    (319.0, 325.8, [("New York lands it. Badly.", CHALK)]),
    (331.2, 332.9, [("You made your first dollar.", CHALK)]),
    (334.0, 338.2, [("Mom’s usual seat is empty.", CHALK)]),
    (338.6, 342.2, [("The yellow mug arrives.", CHALK)]),
    (342.6, 348.6, [("5", MAG), (" left.", CHALK)]),
    (367.0, 372.2, [("Mom is three blocks away.", CHALK)]),
    (405.0, 408.8, [("The rider. The neighbors.", CHALK)]),
    (415.6, 419.6, [("The photo leaves the screen.", CHALK)]),
    (420.0, 424.8, [("Tear-off half. Sealed envelope.", CHALK)]),
    (436.0, 443.8, [("Three blocks. Delivered by hand.", CHALK)]),
    (445.0, 453.8, [("Mom answers with a coffee ring.", CHALK)]),
    (455.0, 458.8, [("She got it.", CHALK)]),
    (460.0, 465.6, [("Gangnam Style just reached a billion views.", CHALK)]),
    (472.4, 478.0, [("What would you spend your ", CHALK), ("last question", MAG), (" on?", CHALK)]),
]
for a, b, p, r, rend, n in Q:
    CAPS.append((a + .2, b, [("“" + p + "”", CHALK)]))
    CAPS.append((b + .2, rend, [(r, AMB)]))
CAPS.sort()
# the opening's own captions (re-drawn here so the master and SRT carry them)
OPEN_CAPS = [
    (0.3, 2.8, [("It’s 2012.", CHALK)]), (5.3, 7.0, [("From 2026.", CHALK)]), (7.4, 10.8, [("You get 20 questions.", CHALK)]),
    (11.8, 15.8, [("“Tomorrow’s winning numbers?”", CHALK)]), (16.2, 17.6, [("Future results ", CHALK), ("locked.", MAG)]),
    (17.6, 19.0, [("19", MAG), (" left.", CHALK)]), (19.6, 23.8, [("April 9, 2012", CHALK)]),
    (24.0, 25.5, [("Facebook’s deal for Instagram", CHALK)]), (25.5, 27.0, [("About $1 billion.", CHALK)]),
    (27.0, 29.6, [("Could you build the next one?", CHALK)]),
]
ALL_CAPS = OPEN_CAPS + CAPS
LABELS = [  # top-left date and context labels
    (0.2, 3.0, "A what-if story."),
    (120.4, 126.0, "June 2012 · LinkedIn reports stolen passwords"),
    (165.4, 171.0, "London 2012 · The Games stream across borders"),
    (214.4, 226.6, "Illustration · Curiosity rover, August 2012"),
    (265.4, 271.0, "September 12, 2012 · iPhone 5 announced"),
    (360.4, 366.6, "October 29, 2012 · Sandy reaches New York"),
    (459.4, 465.0, "December 21, 2012"),
]

F_CAP = ImageFont.truetype(FONT, 56); F_LAB = ImageFont.truetype(FONT_M, 34); F_HUD = ImageFont.truetype(MONO, 28)
F_CARD = ImageFont.truetype(FONT, 46); F_CRED = ImageFont.truetype(FONT_M, 40)

def _text_layer(draws):
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0)); sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d, sd = ImageDraw.Draw(lay), ImageDraw.Draw(sh)
    for (x, y, s, font, col, al) in draws:
        sd.text((x + 2, y + 3), s, font=font, fill=GRAPH + (int(255 * al),), stroke_width=6, stroke_fill=GRAPH + (int(255 * al),))
        d.text((x, y), s, font=font, fill=col + (int(255 * al),))
    sh = sh.filter(ImageFilter.GaussianBlur(9)); a = np.asarray(sh).astype(np.int32); a[..., 3] = np.minimum(a[..., 3] * 2, 235)
    out = Image.alpha_composite(Image.fromarray(a.astype(np.uint8)), lay)
    return out

def overlay(t, captions=True):
    """Everything that is text or interface: captions, labels, the prompt counter and the saved-here card."""
    draws = []; extra = []
    if captions:
        for a, b, segs in ALL_CAPS:
            if a <= t < b:
                al = min(1.0, (t - a) / .18, (b - t) / .18)
                tw = sum(F_CAP.getlength(s) for s, _ in segs); x = (W - tw) / 2
                for s, c in segs: draws.append((x, 918, s, F_CAP, c, al)); x += F_CAP.getlength(s)
                break
        for a, b, s in LABELS:
            if a <= t < b: draws.append((64, 52, s, F_LAB, CHALK, min(1.0, (t - a) / .3, (b - t) / .3)))
    hud = hud_state(t)
    img = _text_layer(draws) if draws else None
    if hud or (392.4 <= t < 397.8) or t >= 478.2:
        base = img if img is not None else Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(base)
        if hud:
            al, n, flash = hud
            x0, y0, bw, gap = W - 64 - 20 * 22 + 6, 62, 16, 6
            for i in range(20):
                x = x0 + i * 22
                if i < n: d.rectangle([x, y0, x + bw, y0 + 10], fill=AMB + (int(255 * al),))
                elif i == n and flash: d.rectangle([x, y0, x + bw, y0 + 10], fill=MAG + (int(255 * al),))
                else: d.rectangle([x, y0, x + bw, y0 + 10], outline=(200, 190, 170, int(120 * al)), width=1)
            if captions: d.text((W - 64, 84), "%d left" % n, font=F_HUD, fill=AMB + (int(255 * al),), anchor="ra")
        if 392.4 <= t < 397.8 and captions:  # Q18: saved here, not delivered
            al = min(1.0, (t - 392.4) / .3, (397.8 - t) / .3); cx, cy = W // 2, 300
            d.rounded_rectangle([cx - 300, cy - 90, cx + 300, cy + 90], 26, fill=(28, 28, 32, int(215 * al)), outline=AMB + (int(180 * al),), width=2)
            d.text((cx - 250, cy - 60), "Saved here  ✓", font=F_CARD, fill=AMB + (int(255 * al),))
            d.text((cx - 250, cy + 8), "Delivered", font=F_CARD, fill=(150, 146, 140, int(255 * al)))
            d.line([(cx + 20, cy + 40), (cx + 240, cy + 40)], fill=(150, 146, 140, int(200 * al)), width=3)
        if t >= 478.2:
            al = min(1.0, (t - 478.2) / .35)
            for k, s in enumerate(["A what-if story.", "Maya, Other Half and every reply from Claude are fiction."]):
                d.text((W // 2, 500 + k * 64), s, font=F_CRED, fill=CHALK + (int(255 * al),), anchor="mm")
        img = base
    if img is None: return None
    a = np.asarray(img, np.float32) / 255.0
    return a[..., :3], a[..., 3:]

def hud_state(t):
    """The prompt counter appears a beat before each chirp, spends one bar, then fades."""
    for a, b, p, r, rend, n in Q:
        hold = 3.6 if n == 1 else 2.8
        if b - 1.4 <= t < b + hold:
            al = min(1.0, (t - (b - 1.4)) / .3, (b + hold - t) / .4)
            flash = b <= t < b + .35
            return al, (n if t >= b else n + 1), flash
    return None

# ---------------- picture ----------------
YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)
VIG = (1 - .22 * (((XX - W / 2) / (W / 2)) ** 2 + ((YY - H / 2) / (H / 2)) ** 2))[..., None].astype(np.float32)
_open = None; _open_i = 0
def opening_frame(i):
    global _open, _open_i
    if _open is None: _open = cv2.VideoCapture(OPEN); _open_i = 0
    if _open_i != i: _open.set(cv2.CAP_PROP_POS_FRAMES, i); _open_i = i
    ok, fr = _open.read(); _open_i += 1
    return cv2.cvtColor(fr, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0

def picture(i, rng):
    t = i / FPS
    if t < 30.0: return opening_frame(i)  # already graded, grained and vignetted
    idx, (a, stem, fx, fy, flags), b = shot_at(t)
    if stem is None: return np.zeros((H, W, 3), np.float32)
    src = still(stem)
    if "spinner" in flags: src = spinner(src, t)
    if "mirror" in flags:  # 03a first test: each half of the preview is mirrored, so the cups turn away
        if "03a_mirror" not in _img:
            m = src.copy()
            for y in range(324, 594):
                sx = int(round(1206 + (y - 320) * 25 / 280))  # the slanted seam
                m[y, 1111:sx - 2] = src[y, 1111:sx - 2][::-1]; m[y, sx + 4:1318] = src[y, sx + 4:1318][::-1]
            _img["03a_mirror"] = m
        src = _img["03a_mirror"]
    img = cv2.warpAffine(src, camera(t, a, b, fx, fy, idx), (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    if "rain" in flags: img = np.clip(img + RAIN.layer(t)[..., None] * .5 * np.array([.85, .9, 1.0], np.float32), 0, 1)
    if "bus" in flags: img = bus_wipe(img, t)
    if "flicker" in flags and t >= 345.5:
        f = [1, .55, 1, 1, .4, .9, 1, .35][int((t - 345.5) * 9) % 8]; img = img * (1 - (1 - f) * .5 * ramp(t, 345.5, 346))
    if "blackout" in flags: img = practicals_off(img, ramp(t, 351.5, 359.5) * .92)
    if "dark" in flags: img = img * .96
    if idx == 0 and t < 30.4: pass
    # end on black after the question: fade the final shot
    if 477.4 <= t < 478.2: img = img * (1 - ramp(t, 477.4, 478.2))
    img = img * VIG + rng.normal(0, .012, (H, W, 1)).astype(np.float32)
    return np.clip(img, 0, 1)

def frame(i, rng, captions=True):
    img = picture(i, rng)
    ov = overlay(i / FPS, captions)
    if ov is not None: rgb, al = ov; img = img * (1 - al) + rgb * al
    return img

# ---------------- sound ----------------
SR = 48000
def onepole(x, c):
    m = len(x); nf = 1 << (m + 4096).bit_length(); w = np.exp(-2j * np.pi * np.fft.rfftfreq(nf))
    return np.fft.irfft(np.fft.rfft(x, nf) * (c / (1 - (1 - c) * w)), nf)[:m]

def tame(y, crest_db=10.0):
    """Look-ahead peak control on the mix so clicks and taps sit at most crest_db above the programme level."""
    y = np.stack([onepole(y[:, c], .75) for c in range(2)], 1)  # gentle top-end roll-off (~15 kHz)
    rms = np.sqrt(np.mean(y ** 2)); thr = rms * 10 ** (crest_db / 20)
    pk = np.abs(y).max(1).astype(np.float32)
    k = int(.004 * SR) | 1
    env = cv2.dilate(pk.reshape(1, -1), np.ones((1, k), np.uint8)).ravel()
    g = np.minimum(1.0, thr / np.maximum(env, 1e-9)).astype(np.float32)
    g = cv2.erode(g.reshape(1, -1), np.ones((1, k), np.uint8)).ravel()
    g = cv2.blur(g.reshape(1, -1), (k, 1)).ravel()
    return y * g[:, None]

def sound(path):
    n = int(SR * DUR); L = np.zeros(n); R = np.zeros(n); r = np.random.default_rng(21); tt = np.arange(n) / SR
    def add(sig, at, pan=0.0, g=1.0):
        i = int(at * SR); j = min(n, i + len(sig))
        if j <= i: return
        s = sig[:j - i] * g; L[i:j] += s * math.sqrt((1 - pan) / 2); R[i:j] += s * math.sqrt((1 + pan) / 2)
    def env(d, atk, dec):
        m = int(d * SR); e = np.ones(m); a = max(1, int(atk * SR)); e[:a] = np.linspace(0, 1, a); return e * np.exp(-np.arange(m) / (dec * SR))
    noise = lambda d: r.standard_normal(int(d * SR))
    def click(f=3200, d=.012, g=1.0):
        m = int(d * SR); k = np.arange(m); return onepole(r.standard_normal(m) * np.exp(-k / (.0025 * SR)), .5) * g + .3 * np.sin(2 * np.pi * f * k / SR) * np.exp(-k / (.003 * SR))
    def chirp():
        m = int(.11 * SR); k = np.arange(m) / SR
        x = .5 * np.sign(np.sin(2 * np.pi * 2350 * k)) * (k < .05) + .5 * np.sign(np.sin(2 * np.pi * 1760 * k)) * (k >= .055)
        return onepole(x, .45) * env(.11, .002, .2)
    def thermal(d):
        m = int(d * SR); k = np.arange(m); x = np.sign(np.sin(2 * np.pi * 380 * k / SR)) * .25 + r.standard_normal(m) * .25
        return onepole(x * (np.sin(2 * np.pi * 26 * k / SR) > -.3), .35) * env(d, .004, d * .9)
    def swish(d, c0, c1):
        x = noise(d); m = len(x); u = np.linspace(0, 1, m); return (onepole(x, c0) * (1 - u) + onepole(x, c1) * u) * np.sin(np.pi * np.arange(m) / m) ** 2
    def blip(f, d=.09, g=.4):
        k = np.arange(int(d * SR)) / SR; return g * np.sin(2 * np.pi * f * k) * env(d, .003, d / 3)
    def thump(g=1.0):
        k = np.arange(int(.25 * SR)) / SR
        return g * (np.sin(2 * np.pi * (55 + 90 * np.exp(-k * 30)) * k) * np.exp(-k * 14) + .2 * onepole(r.standard_normal(len(k)), .2) * np.exp(-k * 40))
    def rasp(g=1.0): return g * onepole(noise(.16), .6) * env(.16, .002, .05)
    def shutter(g=1.0): return g * (onepole(noise(.03), .9) - onepole(noise(.03), .3)) * env(.03, .001, .008)
    def crowd(d, g=1.0):  # roar / cheer: band noise with swells
        x = onepole(noise(d), .25) - onepole(noise(d), .03); m = len(x); k = np.arange(m) / SR
        sw = .6 + .4 * np.sin(2 * np.pi * k / 2.3) ** 2; return g * x * sw * np.minimum(1, k / .8) * np.minimum(1, (d - k) / 1.2)
    def clink():  # the one ceramic clink
        k = np.arange(int(2.2 * SR)) / SR
        modes = [(2630, 1.0, 1.6), (4180, .6, 1.2), (6120, .35, .8), (7950, .2, .6), (1710, .3, 1.0)]
        x = sum(a * np.sin(2 * np.pi * f * k + r.uniform(0, 6)) * np.exp(-k * (2.2 / dcy)) for f, a, dcy in modes)
        return .55 * x * np.minimum(1, k / .0008)
    # ambience by stretch: (start, end, rain, room, street)
    bed_rain = onepole(noise(DUR), .1)[:n] * .07 + onepole(noise(DUR), .04)[:n] * .09
    hum = .012 * np.sin(2 * np.pi * 60 * tt)
    amb = np.ones(n)
    for a, b, g in [(165, 187, .3), (214, 240, .12), (265, 275, .5), (308, 318, .6), (425, 459, .35), (459, 480, .25)]:
        amb[int(a * SR):int(b * SR)] = g
    storm = np.ones(n); storm[int(349 * SR):int(413 * SR)] = 2.0
    shape = onepole(amb * storm, .0004)
    humg = np.ones(n); humg[int(359.5 * SR):] = 0.0; humg = onepole(humg, .0003)  # power fails
    L += bed_rain * shape + hum * humg; R += np.roll(bed_rain, 1201) * shape + hum * humg
    # Mars: low wind
    add(onepole(noise(25), .01) * .5 * np.sin(np.pi * np.arange(int(25 * SR)) / (25 * SR)), 214, 0, 1)
    # crowds
    add(crowd(12, .55), 164.0, .2)  # crowd arrives before the stadium picture
    add(crowd(10, .45), 177.0, -.2)
    add(crowd(4, .9), 187.2, 0.1); add(crowd(10, .35), 191, 0)
    add(crowd(3.5, .8), 256.2, 0.0)  # the cheer arrives
    add(crowd(9, .4), 265.2, .3)  # launch line
    # typing for each prompt, chirp, printer stub (no stub after the blackout)
    for a, b, p, rr, rend, nn in Q:
        k0 = a + .1; step = min(.075, (b - .5 - k0) / max(len(p), 1))
        for c in range(len(p)): add(click(3000 + 400 * r.random(), .012, 1.0), k0 + c * step + r.uniform(-.01, .01), -.1, .55)
        add(chirp(), b, .1, 1.0)
        if b < 359: add(thermal(.25), b + .08, .2, .35)
    # beat-specific sound
    add(click(1800, .03, 1.6), 96.6, 0, .9)  # plastic tap: phones meet (not the ceramic clink)
    add(swish(1.1, .02, .12), 138.0, 0, 1.2)  # the bus
    add(swish(1.2, .01, .05), 359.2, 0, .8)  # power dies
    for k in (404.5, 404.85): add(click(900, .05, 2.4), k, .4, 1)  # two taps on the glass
    add(thermal(2.2) * .8, 413.6, .2, 1)  # photo printer rollers
    for k in np.arange(425.3, 434.8, .09): add(click(5200, .006, .5), k, .3, .35)  # freewheel
    add(swish(2.4, .05, .2) * .3, 445.2, -.1, 1)  # pencil around the handle
    add(clink(), 470.0, 0, 1.0)
    # the shop beat: lid kick, receipt snare, shutter hats. Enters with Part 1, drops out in the blackout.
    beat = 60 / 100; t = 30.0; k = 0
    while t < 359.0:
        g = .5
        if 214 <= t < 240: g = .18  # Mars: almost nothing
        if 255 <= t < 265: g = .62
        if 308 <= t < 327: g = .7  # the dance
        if 349 <= t: g = .5 * (1 - (t - 349) / 10)
        if k % 4 == 0: add(thump(1.0), t, 0, g)
        if k % 4 == 2: add(rasp(.8), t, .1, g)
        if k % 8 == 7 and 120 <= t: add(thump(.6), t + beat / 2, 0, g * .7)
        add(shutter(.6), t + beat / 2, .3, g); add(shutter(.4), t, -.3, g * .6)
        if 120 <= t < 349:  # bass pulse from Part 2
            kk = np.arange(int(beat * .9 * SR)) / SR; f = [55, 55, 65.4, 49][(k // 4) % 4]
            add(.25 * np.sin(2 * np.pi * f * kk) * np.exp(-kk * 4), t, 0, g)
        k += 1; t += beat
    # silence for the last two seconds after the clink, under the question
    y = np.stack([L, R], 1)
    # opening: its own mix for 0-30 s, matched in level, crossfaded into the film bed
    with wave.open(OPEN_WAV) as w: o = np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, 2) / 32767.0
    m = min(len(o), int(30.5 * SR)); ref = np.sqrt(np.mean(y[int(31 * SR):int(35 * SR)] ** 2)) + 1e-9; og = ref / (np.sqrt(np.mean(o[int(25 * SR):int(29 * SR)] ** 2)) + 1e-9)
    fade = np.clip((np.arange(m) / SR - 29.6) / .8, 0, 1)[:, None]
    y[:m] = y[:m] * fade + o[:m] * og * (1 - fade)
    y = tame(y)
    y /= np.abs(y).max() / .5
    with wave.open(path, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y * 32767).astype(np.int16).tobytes())

def srt(path):
    def ts(x): ms = int(round(x * 1000)); return "%02d:%02d:%02d,%03d" % (ms // 3600000, ms // 60000 % 60, ms // 1000 % 60, ms % 1000)
    with open(path, "w") as f:
        for i, (a, b, segs) in enumerate(sorted(ALL_CAPS), 1): f.write("%d\n%s --> %s\n%s\n\n" % (i, ts(a), ts(b), "".join(s for s, _ in segs)))

# ---------------- render ----------------
def render_chunk(k, i0, i1):
    enc = lambda p: subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "%dx%d" % (W, H), "-r", str(FPS), "-i", "-",
                                      "-c:v", "libx264", "-preset", "veryfast", "-crf", "15", "-pix_fmt", "yuv420p", p], stdin=subprocess.PIPE)
    pc, pt = enc(os.path.join(OUT, ".cap%d.mp4" % k)), enc(os.path.join(OUT, ".clean%d.mp4" % k))
    rng = np.random.default_rng(100 + k)
    for i in range(i0, i1):
        img = picture(i, rng)
        pt.stdin.write((img * 255).astype(np.uint8).tobytes())
        ov = overlay(i / FPS, True)
        if ov is not None: rgb, al = ov; img = img * (1 - al) + rgb * al
        pc.stdin.write((img * 255).astype(np.uint8).tobytes())
        if (i - i0) % 240 == 0: print("chunk", k, "frame", i, flush=True)
    for p in (pc, pt): p.stdin.close(); p.wait()

def main():
    os.makedirs(OUT, exist_ok=True)
    if sys.argv[1] == "still":
        t = float(sys.argv[2]); img = frame(int(t * FPS), np.random.default_rng(0))
        cv2.imwrite(os.path.join(OUT, "still_%06.2f.jpg" % t), cv2.cvtColor((img * 255).astype(np.uint8), cv2.COLOR_RGB2BGR)); return
    if sys.argv[1] == "chunk":
        render_chunk(int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])); return
    workers = int(sys.argv[2]) if len(sys.argv) > 2 else 4
    wav = os.path.join(OUT, "twenty-prompts.wav")
    edges = [0] + [int(720 + (N - 720) * j / (workers - 1)) for j in range(workers)] if workers > 1 else [0, N]
    edges = sorted(set(edges)); edges[-1] = N
    if sys.argv[1] == "render":
        sound(wav); srt(os.path.join(OUT, "twenty-prompts.srt"))
        procs = [subprocess.Popen([sys.executable, __file__, "chunk", str(k), str(a), str(b)]) for k, (a, b) in enumerate(zip(edges[:-1], edges[1:]))]
        for p in procs: p.wait()
    for kind in ("cap", "clean"):
        with open(os.path.join(OUT, ".%s.txt" % kind), "w") as f:
            for k in range(len(edges) - 1): f.write("file '.%s%d.mp4'\n" % (kind, k))
    af = "volume=-1.2dB"  # the mix is already peak-controlled in tame(); a static gain keeps AAC overs away
    jobs = [
        ["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", os.path.join(OUT, ".cap.txt"), "-i", wav, "-map", "0:v", "-map", "1:a",
         "-vf", "scale=3840:2160:flags=lanczos", "-c:v", "libx264", "-preset", "medium", "-b:v", "5600k", "-maxrate", "8M", "-bufsize", "12M", "-pix_fmt", "yuv420p",
         "-af", af, "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-shortest", "-movflags", "+faststart", os.path.join(OUT, "twenty-prompts-4k.mp4")],
        ["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", os.path.join(OUT, ".clean.txt"), "-i", wav, "-map", "0:v", "-map", "1:a",
         "-c:v", "libx264", "-preset", "medium", "-b:v", "6M", "-pix_fmt", "yuv420p",
         "-af", af, "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-shortest", "-movflags", "+faststart", os.path.join(OUT, "twenty-prompts-textless-1080p.mp4")],
    ]
    ps = [subprocess.Popen(j) for j in jobs]
    for p in ps: p.wait()
    print("done")

if __name__ == "__main__":
    main()
