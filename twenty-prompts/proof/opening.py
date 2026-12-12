"""Twenty Prompts: 30-second opening proof (CPU only).

Renders proof/opening-30s.mp4 (captioned), proof/opening-30s-textless.mp4 and proof/opening-30s.srt
from the reference stills in refs/Frames. Screen replacement, rain, focus pulls, the print insert,
captions and the synthesized shop sound are all generated here.
"""
import os, subprocess, math
import numpy as np, cv2
import warps
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
REF = os.path.join(HERE, "..", "refs", "Frames")
W, H, FPS, DUR = 1920, 1080, 24, 30.0
N = int(DUR * FPS)
FONT = "/usr/share/fonts/truetype/inter/Inter-SemiBold.ttf"
MONO = "/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Medium.ttf"
SERIF_B = "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf"
for p in ("FONT", "MONO", "SERIF_B"):
    if not os.path.exists(globals()[p]):
        found = subprocess.run(["fc-match", "-f", "%{file}", {"FONT": "Inter:semibold", "MONO": "JetBrains Mono:medium", "SERIF_B": "Liberation Serif:bold"}[p]], capture_output=True, text=True).stdout
        globals()[p] = found

CHALK, GRAPH, MAG, AMB = (244, 241, 234), (34, 34, 38), (232, 58, 150), (242, 168, 58)
INK = (44, 40, 36)
SUNBURST = (206, 108, 40)

def load(name):
    return cv2.cvtColor(cv2.imread(os.path.join(REF, name)), cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0

F01, F01A, F02 = load("01_the_impossible_login.jpg"), load("01a_catch_the_receipt.jpg"), load("02_the_billion_dollar_idea.jpg")
F01_4K = cv2.resize(F01, (W * 2, H * 2), interpolation=cv2.INTER_LANCZOS4)
QUAD = np.float32([(200, 232), (951, 233), (988, 684), (222, 725)])  # laptop screen in frame 01
SW, SH = 1640, 1000  # screen texture

def ease(x): x = min(max(x, 0.0), 1.0); return x * x * (3 - 2 * x)
def ramp(t, a, b): return ease((t - a) / (b - a))

# ---------- screen shading map (keeps the photographed falloff and glare) ----------
def shade_map(scale):
    q = QUAD * scale
    src = (F01 * 255).astype(np.uint8); hole = np.zeros(src.shape[:2], np.uint8)
    cv2.circle(hole, (600, 463), 40, 255, -1); cv2.circle(hole, (632, 604), 16, 255, -1)  # remove the photographed logo and cursor
    src = cv2.inpaint(src, hole, 9, cv2.INPAINT_TELEA).astype(np.float32) / 255
    img = cv2.resize(src, (W * 2, H * 2), interpolation=cv2.INTER_CUBIC) if scale == 2 else src
    lum = img.mean(axis=2)
    m = np.zeros(lum.shape, np.uint8); cv2.fillConvexPoly(m, q.astype(np.int32), 1)
    k = int(60 * scale) | 1
    num = cv2.GaussianBlur(lum * m, (k, k), 0); den = cv2.GaussianBlur(m.astype(np.float32), (k, k), 0) + 1e-4
    sh = num / den / 0.80
    mask = cv2.GaussianBlur(m.astype(np.float32), (int(3 * scale) | 1, int(3 * scale) | 1), 0)
    return np.clip(sh, 0.6, 1.25)[..., None], mask[..., None]
SHADE = {1: shade_map(1), 2: shade_map(2)}

# ---------- the link interface ----------
F_TITLE = ImageFont.truetype(FONT, 78); F_SUB = ImageFont.truetype(FONT, 44)
F_HEAD = ImageFont.truetype(MONO, 30); F_PROMPT = ImageFont.truetype(MONO, 50); F_REPLY = ImageFont.truetype(MONO, 50)
TITLE, SUB = "Claude Fable 5.2", "From 2026."
Q01, R01, Q02 = "Tomorrow's winning numbers?", "Future results locked.", "How do I make a billion-dollar app?"

def typed(s, t, a, cps):
    if t < a: return ""
    return s[:int((t - a) * cps) + 1]

def ui(t):
    im = Image.new("RGB", (SW, SH), (236, 230, 214)); d = ImageDraw.Draw(im)
    cx, cy = SW // 2, 220
    for k in range(24):  # sunburst, as in the reference
        a = k * math.pi / 12; r0, r1 = 14, 62
        d.line([(cx + r0 * math.cos(a), cy + r0 * math.sin(a)), (cx + r1 * math.cos(a), cy + r1 * math.sin(a))], fill=SUNBURST, width=5)
    d.ellipse([cx - 14, cy - 14, cx + 14, cy + 14], fill=SUNBURST)
    if t >= 3.2:
        d.text((60, 40), "LINK OPEN", font=F_HEAD, fill=SUNBURST)
        d.text((SW - 60, 40), "2026 → 2012", font=F_HEAD, fill=SUNBURST, anchor="ra")
    title = typed(TITLE, t, 4.2, 22)
    if title: d.text((cx, 340), title, font=F_TITLE, fill=INK, anchor="mt")
    # prompt line
    blink = (int(t * 2.2) % 2 == 0)
    if t >= 28.2: p, rep = typed(Q02, t, 28.45, 15), ""
    else:
        p = typed(Q01, t, 11.4, 12.5)
        rep = typed(R01, t, 16.1, 40)
    if t >= 3.2:
        y = 520
        d.text((80, y), "> " + p, font=F_PROMPT, fill=INK)
        if blink or (11.4 <= t < 13.8) or t >= 28.45:
            x = 80 + d.textlength("> " + p, font=F_PROMPT) + 6
            d.rectangle([x, y + 6, x + 26, y + 58], fill=INK)
        if rep: d.text((80, y + 86), rep, font=F_REPLY, fill=SUNBURST)
    # twenty amber bars
    shown = 0 if t < 5.4 else min(20, int((t - 5.4) / 1.0 * 20) + 1)
    bw, gap = 52, 14; x0 = cx - (20 * bw + 19 * gap) // 2; y0 = 720
    for i in range(20):
        x = x0 + i * (bw + gap)
        if i >= shown: continue
        if i == 19 and t >= 16.0:
            if t < 16.35: d.rectangle([x, y0, x + bw, y0 + 22], fill=MAG)
            else: d.rectangle([x, y0, x + bw, y0 + 22], outline=(214, 200, 176), width=2)
            continue
        d.rectangle([x, y0, x + bw, y0 + 22], fill=AMB)
    return np.asarray(im, np.float32) / 255.0

def put_screen(base, t, scale):
    """Warp the interface onto the laptop screen of frame 01 at 1x or 2x resolution."""
    q = QUAD * scale; h, w = base.shape[:2]
    tex = ui(t)
    wake = 0.30 + 0.70 * ramp(t, 0.15, 0.45)
    M = cv2.getPerspectiveTransform(np.float32([(0, 0), (SW, 0), (SW, SH), (0, SH)]), q)
    scr = cv2.warpPerspective(tex, M, (w, h), flags=cv2.INTER_AREA if scale == 1 else cv2.INTER_LINEAR)
    sh, m = SHADE[scale]
    scr = scr * sh * wake
    # faint lamp reflection on the glass
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32) / scale
    refl = np.clip(1 - np.abs((xx - 0.55 * yy) - 260) / 160, 0, 1)[..., None] * 0.05
    scr = scr + refl * np.array([1.0, 0.85, 0.6], np.float32)
    return base * (1 - m) + scr * m

# ---------- rain on glass ----------
rng = np.random.default_rng(7)
class Rain:
    def __init__(self, region, n=380, seed=1):
        self.r = np.random.default_rng(seed); x0, y0, x1, y1 = region; self.reg = region
        self.x = self.r.uniform(x0, x1, n); self.y = self.r.uniform(y0, y1, n)
        self.v = self.r.uniform(260, 900, n); self.l = self.r.uniform(8, 34, n); self.a = self.r.uniform(0.15, 0.55, n)
    def layer(self, t, shape):
        h, w = shape; lay = np.zeros((h, w), np.float32); x0, y0, x1, y1 = self.reg
        y = y0 + (self.y - y0 + self.v * t) % (y1 - y0)
        for xi, yi, li, ai in zip(self.x, y, self.l, self.a):
            cv2.line(lay, (int(xi), int(yi)), (int(xi + li * 0.06), int(yi + li)), float(ai), 1, cv2.LINE_AA)
        return cv2.GaussianBlur(lay, (3, 3), 0)

def region_mask(shape, rects_in, rects_out, feather=31):
    m = np.zeros(shape, np.float32)
    for x0, y0, x1, y1 in rects_in: m[y0:y1, x0:x1] = 1
    for x0, y0, x1, y1 in rects_out: m[y0:y1, x0:x1] = 0
    return cv2.GaussianBlur(m, (feather, feather), 0)

RAIN01 = Rain((380, 0, 1420, 340), 420, 3); M01 = region_mask((H, W), [(390, 0, 1420, 330)], [(150, 170, 1040, 760), (1380, 0, 1920, 1080)])
RAIN01A = Rain((1360, 0, 1760, 470), 160, 4); M01A = region_mask((H, W), [(1370, 0, 1740, 460)], [], 41)
RAIN02 = Rain((210, 0, 780, 640), 300, 5); M02 = region_mask((H, W), [(215, 0, 770, 630)], [(60, 90, 300, 360), (230, 380, 520, 840)])

def add_rain(img, rain, mask, t, gain=0.55):
    lay = rain.layer(t, img.shape[:2]) * mask
    return np.clip(img + lay[..., None] * gain * np.array([0.85, 0.9, 1.0], np.float32), 0, 1)

def shake(img, t, amp=1.3, seed=0.0):
    dx = amp * (math.sin(t * 1.7 + seed) * 0.6 + math.sin(t * 3.1 + 2 * seed) * 0.4)
    dy = amp * (math.sin(t * 1.3 + 3 * seed) * 0.6 + math.sin(t * 2.7 + seed) * 0.4)
    s = 1.012
    M = np.float32([[s, 0, dx - (s - 1) * W / 2], [0, s, dy - (s - 1) * H / 2]])
    return cv2.warpAffine(img, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)

# ---------- shots ----------
TAXI = np.zeros((H, W), np.float32); cv2.ellipse(TAXI, (1190, 205), (190, 95), 0, 0, 360, 1, -1); TAXI = cv2.GaussianBlur(TAXI, (101, 101), 0)
WINDOW_SOFT = region_mask((H, W), [(380, 0, 1420, 340)], [(150, 170, 1040, 760)], 61)

def view4k(img4k, z, cx, cy):
    cw, ch = W * 2 / z, H * 2 / z
    x0 = min(max(cx - cw / 2, 0), W * 2 - cw); y0 = min(max(cy - ch / 2, 0), H * 2 - ch)
    M = np.float32([[W / cw, 0, -x0 * W / cw], [0, H / ch, -y0 * H / ch]])
    return cv2.warpAffine(img4k, M, (W, H), flags=cv2.INTER_AREA if z < 1.6 else cv2.INTER_LINEAR)

SCR_C4 = QUAD.mean(axis=0) * 2

def shot01(t):
    """00:00-03:00 wide on the laptop with the taxi rack; 03-07 and 16-19 push into the screen; 11-16 and 28.2-30 over the shoulder."""
    if t < 3.0 or (11.0 <= t < 16.0) or t >= 28.2:
        fw = warps.f01(t); w1 = warps.warp(F01, fw)
        base = add_rain(w1, RAIN01, M01, t)
        if t < 3.0:  # snap focus to the taxi, then back to the screen
            w = ramp(t, 0.45, 0.70) * (1 - ramp(t, 1.35, 1.65))
            if w > 0:
                bl = cv2.GaussianBlur(base, (0, 0), 7)
                k = (w * (1 - TAXI))[..., None]; base = base * (1 - k) + bl * k
            back = ramp(t, 1.5, 1.9) * 0.6
            if back > 0:
                bl = cv2.GaussianBlur(base, (0, 0), 3.5); k = (back * WINDOW_SOFT)[..., None]; base = base * (1 - k) + bl * k
        else:
            bl = cv2.GaussianBlur(base, (0, 0), 3.5); k = (0.6 * WINDOW_SOFT)[..., None]; base = base * (1 - k) + bl * k
        big = warps.warp4k(F01_4K, fw) + cv2.resize(base - w1, (W * 2, H * 2), interpolation=cv2.INTER_LINEAR)  # keep 4K detail, add only the changes
        big = put_screen(big, t, 2)
        if t < 3.0: return view4k(big, 1.0, W, H)
        return view4k(big, 1.28, 1500, 1010)  # over-the-shoulder framing
    # inside the screen
    u = ramp(t, 3.0, 4.15) if t < 7.0 else 1.0
    z = 1.0 + 1.05 * u
    cx = W + (SCR_C4[0] - W) * u; cy = H + (SCR_C4[1] - H) * u
    big = put_screen(F01_4K, t, 2)
    out = view4k(big, z, cx, cy)
    return out

def shot01a(t):
    img = add_rain(warps.warp(F01A, warps.f01a(t, F01A)), RAIN01A, M01A, t, 0.4)
    img = img * (1 + 0.025 * math.sin(t * 9.0) * math.sin(t * 2.3))
    return shake(img, t, 1.2, 0.7)

LP02 = os.path.join(HERE, "lp", "02-grin-drop.mp4")  # LivePortrait take: Maya's grin drops (frame 02)
_lp = None
def lp02(t):
    global _lp
    if _lp is None:
        cap = cv2.VideoCapture(LP02); _lp = []
        while True:
            ok, fr = cap.read()
            if not ok: break
            _lp.append(cv2.resize(fr, (W, H), interpolation=cv2.INTER_AREA) if fr.shape[:2] != (H, W) else fr)
    k = min(len(_lp) - 1, 26 + int((t - 19.0) * (len(_lp) - 27) / 2.0))
    return cv2.cvtColor(_lp[k], cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0

def shot02(t):
    if os.path.exists(LP02): img = add_rain(warps.warp(lp02(t), warps.f02(t, blink=False)), RAIN02, M02, t)
    else: img = add_rain(warps.warp(F02, warps.f02(t)), RAIN02, M02, t)
    fl = 1 + (0.035 if (int(t * 24) % 37 in (0, 1)) else 0)  # fluorescent tube
    img = img.copy(); img[:120, 1300:] *= fl
    return shake(img, t, 1.0, 1.9)

# print insert: desk from frame 02, page in perspective
DESK = cv2.GaussianBlur(cv2.resize(F02[560:1080, 300:1224], (W, H), interpolation=cv2.INTER_CUBIC), (0, 0), 6) * 0.82
F_DATE = ImageFont.truetype(MONO, 46); F_HL = ImageFont.truetype(SERIF_B, 118); F_NUM = ImageFont.truetype(SERIF_B, 150)
PW, PH = 1400, 1000
def page(t):
    im = Image.new("RGB", (PW, PH), (238, 236, 230)); d = ImageDraw.Draw(im)
    d.text((80, 70), "APRIL 9, 2012", font=F_DATE, fill=(40, 40, 40))
    d.line([(80, 140), (PW - 80, 140)], fill=(60, 60, 60), width=4)
    d.text((80, 175), "Facebook buys Instagram", font=F_HL, fill=(18, 18, 18))
    # rolling zeros: $1 -> $1,000 -> $1,000,000 -> $1,000,000,000
    steps = [(0.0, "$1,000"), (24.9, "$1,000,000"), (25.6, "$1,000,000,000")]
    cur = [s for a, s in steps if t >= a][-1]; prev = None; u = 1.0
    for (a, s), (a0, s0) in zip(steps[1:], steps[:-1]):
        if a <= t < a + 0.35: prev, u = s0, ease((t - a) / 0.35)
    lay = Image.new("L", (PW, 230), 0); ld = ImageDraw.Draw(lay)
    if prev:
        ld.text((80, 40 - 200 * u), prev, font=F_NUM, fill=255)
        ld.text((80, 40 + 200 * (1 - u)), cur, font=F_NUM, fill=255)
    else: ld.text((80, 40), cur, font=F_NUM, fill=255)
    im.paste((16, 16, 16), (0, 330), lay)
    for i in range(7):  # body copy as grey bars (unreadable, period print texture)
        y = 610 + i * 50; d.rectangle([80, y, PW - 80 - (i * 37) % 260, y + 18], fill=(150, 150, 146))
    arr = np.asarray(im, np.float32) / 255.0
    arr = arr * (0.96 + 0.04 * rng.random((PH, PW, 1), np.float32))  # toner / paper grain
    return arr

PAGE_REST = np.float32([(560, 150), (1500, 205), (1430, 900), (430, 820)])
def shot_print(t):
    img = DESK.copy()
    u = ramp(t, 21.0, 21.9)  # page slides in from the copier side and settles
    off = np.float32([(1 - u) * 900, -(1 - u) * 520])
    q = PAGE_REST + off
    pg = page(t)
    M = cv2.getPerspectiveTransform(np.float32([(0, 0), (PW, 0), (PW, PH), (0, PH)]), q)
    w = cv2.warpPerspective(pg, M, (W, H), flags=cv2.INTER_LINEAR)
    m = cv2.warpPerspective(np.ones((PH, PW), np.float32), M, (W, H), flags=cv2.INTER_LINEAR)
    sh = cv2.GaussianBlur(cv2.warpAffine(m, np.float32([[1, 0, 18], [0, 1, 26]]), (W, H)), (0, 0), 22) * 0.55
    img = img * (1 - sh[..., None])
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    light = (0.70 + 0.42 * np.clip(1 - np.hypot(xx - 300, yy - 120) / 1900, 0, 1))[..., None] * np.array([1.0, 0.90, 0.74], np.float32)
    w = w * light
    img = img * (1 - m[..., None]) + w * m[..., None]
    return shake(img, t, 0.8, 2.6)

def frame(t):
    if t < 7.0: return shot01(t)
    if t < 11.0: return shot01a(t)
    if t < 19.0: return shot01(t)
    if t < 21.0: return shot02(t)
    if t < 28.2: return shot_print(t)
    return shot01(t)

# ---------- captions ----------
CAPS = [
    (0.3, 2.8, [("It’s 2012.", CHALK)]),
    (5.3, 7.0, [("From 2026.", CHALK)]),
    (7.4, 10.8, [("You get 20 questions.", CHALK)]),
    (11.8, 15.8, [("“Tomorrow’s winning numbers?”", CHALK)]),
    (16.2, 17.6, [("Future results ", CHALK), ("locked.", MAG)]),
    (17.6, 19.0, [("19", MAG), (" left.", CHALK)]),
    (19.6, 23.8, [("April 9, 2012", CHALK)]),
    (24.0, 25.5, [("Facebook’s deal for Instagram", CHALK)]),
    (25.5, 27.0, [("About $1 billion.", CHALK)]),
    (27.0, 29.6, [("Could you build the next one?", CHALK)]),
]
F_CAP = ImageFont.truetype(FONT, 56)
def caption_layer(t):
    for a, b, segs in CAPS:
        if a <= t < b:
            al = min(1.0, (t - a) / 0.18, (b - t) / 0.18)
            lay = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
            tw = sum(d.textlength(s, font=F_CAP) for s, _ in segs); x = (W - tw) / 2; y = 918
            sh = Image.new("RGBA", (W, H), (0, 0, 0, 0)); sd = ImageDraw.Draw(sh); xs = x
            for s, c in segs: sd.text((xs + 2, y + 3), s, font=F_CAP, fill=GRAPH + (255,), stroke_width=6, stroke_fill=GRAPH + (255,)); xs += d.textlength(s, font=F_CAP)
            sh = sh.filter(ImageFilter.GaussianBlur(9)); sh = Image.fromarray(np.minimum(np.asarray(sh).astype(np.int32) * np.array([1, 1, 1, 2]), 235).astype(np.uint8))
            for s, c in segs: d.text((x, y), s, font=F_CAP, fill=c + (255,)); x += d.textlength(s, font=F_CAP)
            out = Image.alpha_composite(sh, lay); a_ = np.asarray(out, np.float32) / 255.0
            return a_[..., :3], a_[..., 3:] * al
    return None

def srt(path):
    def ts(x): ms = int(round(x * 1000)); return "%02d:%02d:%02d,%03d" % (ms // 3600000, ms // 60000 % 60, ms // 1000 % 60, ms % 1000)
    with open(path, "w") as f:
        for i, (a, b, segs) in enumerate(CAPS, 1): f.write("%d\n%s --> %s\n%s\n\n" % (i, ts(a), ts(b), "".join(s for s, _ in segs)))

# ---------- sound ----------
SR = 48000
def sound(path):
    n = int(SR * DUR); L = np.zeros(n); R = np.zeros(n); r = np.random.default_rng(11)
    tt = np.arange(n) / SR
    def add(sig, at, pan=0.0, g=1.0):
        i = int(at * SR); j = min(n, i + len(sig)); s = sig[:j - i] * g
        L[i:j] += s * math.sqrt((1 - pan) / 2); R[i:j] += s * math.sqrt((1 + pan) / 2)
    def onepole(x, c):
        m = len(x); nf = 1 << (m + 4096).bit_length()  # one-pole lowpass via FFT
        w = np.exp(-2j * np.pi * np.fft.rfftfreq(nf))
        return np.fft.irfft(np.fft.rfft(x, nf) * (c / (1 - (1 - c) * w)), nf)[:m]
    def env(len_s, atk, dec):
        m = int(len_s * SR); e = np.ones(m); a = max(1, int(atk * SR)); e[:a] = np.linspace(0, 1, a)
        e *= np.exp(-np.arange(m) / (dec * SR)); return e
    noise = lambda s: r.standard_normal(int(s * SR))
    # rain bed and room tone (indoor shots duller), whole proof
    rain = onepole(noise(DUR), 0.12)[:n]; rain2 = onepole(noise(DUR), 0.05)[:n]
    drops = np.zeros(n); idx = r.integers(0, n - 2000, 900)
    for i in idx: drops[i:i + 300] += r.uniform(0.2, 1) * np.exp(-np.arange(300) / 40) * r.standard_normal(300)
    bed = 0.08 * rain + 0.10 * rain2 + 0.05 * drops + 0.012 * np.sin(2 * np.pi * 60 * tt)
    inside = np.ones(n)  # screen shots: rain recedes
    for a, b in [(3.6, 7.0), (16.0, 19.0)]: inside[int(a * SR):int(b * SR)] = 0.45
    inside = onepole(inside, 0.0005)
    L += bed * inside; R += np.roll(bed, 997) * inside
    def click(f=3200, d=0.012, g=1.0):
        m = int(d * SR); x = r.standard_normal(m) * np.exp(-np.arange(m) / (0.0025 * SR)); return onepole(x, 0.5) * g + 0.3 * np.sin(2 * np.pi * f * np.arange(m) / SR) * np.exp(-np.arange(m) / (0.003 * SR))
    def thermal(d):  # thermal printer feed: stepped buzz
        m = int(d * SR); x = np.sign(np.sin(2 * np.pi * 380 * np.arange(m) / SR)) * 0.25 + r.standard_normal(m) * 0.25
        e = (np.sin(2 * np.pi * 26 * np.arange(m) / SR) > -0.3).astype(float); return onepole(x * e, 0.35) * env(d, 0.004, d * 0.9)
    def chirp():
        m = int(0.11 * SR); k = np.arange(m) / SR
        x = 0.5 * np.sign(np.sin(2 * np.pi * 2350 * k)) * (k < 0.05) + 0.5 * np.sign(np.sin(2 * np.pi * 1760 * k)) * (k >= 0.055)
        return onepole(x, 0.45) * env(0.11, 0.002, 0.2)
    def swish(d, c0, c1):
        x = noise(d); m = len(x); u = np.linspace(0, 1, m)
        out = (onepole(x, c0) * (1 - u) + onepole(x, c1) * u) * np.sin(np.pi * np.arange(m) / m) ** 2
        return out
    def blip(f, d=0.09, g=0.4):
        k = np.arange(int(d * SR)) / SR; return g * np.sin(2 * np.pi * f * k) * env(d, 0.003, d / 3)
    def thump(g=1.0):  # copier lid kick
        k = np.arange(int(0.25 * SR)) / SR; return g * (np.sin(2 * np.pi * (55 + 90 * np.exp(-k * 30)) * k) * np.exp(-k * 14) + 0.2 * onepole(r.standard_normal(len(k)), 0.2) * np.exp(-k * 40))
    def rasp(g=1.0):  # receipt snare
        return g * onepole(noise(0.16), 0.6) * env(0.16, 0.002, 0.05)
    def shutter(g=1.0):  # hat
        return g * (onepole(noise(0.03), 0.9) - onepole(noise(0.03), 0.3)) * env(0.03, 0.001, 0.008)
    add(click(g=1.6), 0.12, -0.1, 0.9)  # key down
    add(thermal(0.32), 0.18, 0.35, 0.55)  # receipt jumps
    add(swish(1.3, 0.02, 0.10), 0.45, 0.5, 0.9)  # taxi through the rain
    add(blip(660, 0.6, 0.08) * np.linspace(1, 0, int(0.6 * SR)), 0.2, 0, 1)  # screen wakes
    add(blip(990, 0.08, 0.25), 3.2, 0, 1)  # cursor wakes
    for i in range(len(TITLE)): add(click(4200, 0.008, 0.6), 4.2 + i / 22, 0, 0.5)
    for i in range(20): add(blip(520 + i * 22, 0.05, 0.18), 5.4 + i * 0.05, -0.2 + i * 0.02, 1)
    add(thermal(0.5), 7.05, 0.2, 0.5)  # paper curls out
    add(swish(0.9, 0.08, 0.3) * 0.5, 8.6, 0.3, 1)  # flutter
    add(click(1800, 0.03, 1.4), 9.75, 0.4, 0.9)  # the catch
    for i in range(len(Q01)): add(click(3000 + 400 * r.random(), 0.012, 1.2), 11.4 + i / 12.5 + r.uniform(-0.015, 0.015), -0.1, 0.8)
    add(click(2200, 0.02, 2.0), 14.2, -0.1, 1)  # enter
    add(chirp(), 16.0, 0.1, 1.1)  # one hard chirp
    add(thermal(0.25), 16.08, 0.2, 0.4)
    add(swish(1.8, 0.01, 0.03) * 0.8, 19.1, 0.4, 1)  # copier motor
    add(swish(0.9, 0.05, 0.25), 21.0, 0.5, 0.7)  # page slides out
    for a in (24.9, 25.6): add(rasp(0.5), a, 0.0, 1); add(blip(1320, 0.1, 0.25), a + 0.05, 0, 1)
    # the shop beat: lid kick, receipt snare, shutter hat, entering softly after the page lands
    bpm = 100; beat = 60 / bpm; t0 = 21.9
    k = 0; t = t0
    while t < DUR - 0.2:
        g = min(1, (t - t0) / 3) * 0.55
        if k % 4 == 0: add(thump(1.0), t, 0, g)
        if k % 4 == 2: add(rasp(0.8), t, 0.1, g)
        add(shutter(0.6), t + beat / 2, 0.3, g); add(shutter(0.4), t, -0.3, g * 0.6)
        k += 1; t += beat
    for i in range(22): add(click(3000 + 400 * r.random(), 0.012, 1.2), 28.45 + i / 15, -0.1, 0.8)
    y = np.stack([L, R], 1); y /= np.abs(y).max() / 0.5
    import wave
    with wave.open(path, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y * 32767).astype(np.int16).tobytes())

# ---------- render ----------
def main():
    out = HERE; wav = os.path.join(out, "opening-30s.wav"); sound(wav); srt(os.path.join(out, "opening-30s.srt"))
    enc = lambda p: subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "%dx%d" % (W, H), "-r", str(FPS), "-i", "-",
                                      "-c:v", "libx264", "-preset", "slow", "-b:v", "9M", "-maxrate", "12M", "-bufsize", "18M", "-pix_fmt", "yuv420p", "-r", str(FPS), p], stdin=subprocess.PIPE)
    cap_p, clean_p = os.path.join(out, ".cap.mp4"), os.path.join(out, ".clean.mp4")
    pc, pt = enc(cap_p), enc(clean_p)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    vig = (1 - 0.22 * (((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2))[..., None].astype(np.float32)
    gr = np.random.default_rng(5)
    for i in range(N):
        t = i / FPS
        img = np.clip(frame(t), 0, 1) * vig
        img = img + gr.normal(0, 0.012, (H, W, 1)).astype(np.float32)
        img = np.clip(img, 0, 1)
        pt.stdin.write((img * 255).astype(np.uint8).tobytes())
        c = caption_layer(t)
        if c is not None: rgb, a = c; img = img * (1 - a) + rgb * a
        pc.stdin.write((img * 255).astype(np.uint8).tobytes())
        if i % 48 == 0: print("frame", i, flush=True)
    for p in (pc, pt): p.stdin.close(); p.wait()
    af = "loudnorm=I=-15:TP=-3:LRA=11,aresample=192000,alimiter=limit=0.70:level=false,aresample=48000"
    for src, dst in ((cap_p, "opening-30s.mp4"), (clean_p, "opening-30s-textless.mp4")):
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", src, "-i", wav, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-af", af, "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-shortest", os.path.join(out, dst)], check=True)
        os.remove(src)
    print("done")

if __name__ == "__main__":
    main()
