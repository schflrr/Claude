"""Like + Subscribe prompt for the PL and OO films and Shorts, in each series' own look, with its own sounds (synthesized here, no samples).
Two pill buttons pop up; a finger tap (white dot + ripple) taps Like (the thumb fills with a small burst), then Subscribe (it turns to
"Subscribed" with a check, the bell rings); then they go. Lasts DUR seconds.
draw(lay, u, style, px, cx, by)   one frame on an RGBA PIL layer: u = seconds since it started, px = scale (1.0 = 3840x2160 frame),
                                  (cx, by) = centre x and bottom y of the buttons.
sfx(style, sr)                    the prompt's sound (mono float32, starts at u = 0).
WHEN                              where it goes in each film (film seconds); the Shorts pick their own slot (see slot())."""
import math, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__))
FONT = os.path.join(HERE, "fonts/Lexend-VF.ttf")
DUR = 4.6
T_IN, T_LIKE, T_SUB, T_OUT = 0.0, 1.25, 2.35, 4.15
STYLE = {
    # pill fill, outline, text, accent (Like fill / Subscribe fill), "subscribed" fill
    # flip: after the tap the button turns to "Subscribed" with a check (PL); OO keeps saying "Subscribe" (the tap only glows and rings the bell)
    "pl": dict(fill=(24, 25, 29, 235), line=(244, 242, 236, 70), text=(244, 242, 236), acc=(214, 91, 234), done=(52, 54, 60, 240), flip=True),
    "oo": dict(fill=(40, 32, 96, 215), line=(150, 132, 214, 255), text=(236, 242, 255), acc=(150, 132, 214), done=(28, 24, 64, 225), flip=False),
}
WHEN = {"pl": [38.0, 488.6], "oo": [102.0, 414.5]}
PX_FILM = 1.6; BY_FILM = 2050        # films: scale and bottom of the buttons (3840x2160)

_f = {}
def font(sz, wt=650):
    k = (int(sz), wt)
    if k not in _f:
        f = ImageFont.truetype(FONT, int(sz))
        try: f.set_variation_by_axes([wt])
        except Exception: pass
        _f[k] = f
    return _f[k]
def sm(a, b, x):
    x = min(1.0, max(0.0, (x - a) / (b - a))); return x * x * (3 - 2 * x)
def back(x):
    x = min(1.0, max(0.0, x)); c = 1.70158; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2

def thumb(d, x, y, s, col, filled):
    """Thumbs-up icon in a box of size s at (x, y) (top left)."""
    w = max(2, int(s * 0.09))
    cuff = [x + s * 0.06, y + s * 0.44, x + s * 0.28, y + s * 0.94]
    body = [(x + s * 0.34, y + s * 0.46), (x + s * 0.52, y + s * 0.06), (x + s * 0.62, y + s * 0.06), (x + s * 0.66, y + s * 0.16),
            (x + s * 0.60, y + s * 0.38), (x + s * 0.90, y + s * 0.38), (x + s * 0.96, y + s * 0.48), (x + s * 0.86, y + s * 0.90),
            (x + s * 0.78, y + s * 0.94), (x + s * 0.34, y + s * 0.94)]
    if filled:
        d.rounded_rectangle(cuff, radius=s * 0.05, fill=col); d.polygon(body, fill=col)
    else:
        d.rounded_rectangle(cuff, radius=s * 0.05, outline=col, width=w); d.line(body + [body[0]], fill=col, width=w, joint="curve")
def bell(d, x, y, s, col, ang=0.0):
    """Bell icon in a box of size s, swung by ang radians about its top."""
    ox, oy = x + s * 0.5, y + s * 0.08
    def r(px, py):
        dx, dy = px - ox, py - oy; c, si = math.cos(ang), math.sin(ang); return (ox + dx * c - dy * si, oy + dx * si + dy * c)
    pts = [(x + s * 0.5, y + s * 0.10), (x + s * 0.70, y + s * 0.22), (x + s * 0.76, y + s * 0.58), (x + s * 0.90, y + s * 0.76),
           (x + s * 0.10, y + s * 0.76), (x + s * 0.24, y + s * 0.58), (x + s * 0.30, y + s * 0.22)]
    d.polygon([r(*p) for p in pts], fill=col)
    cx, cy = r(x + s * 0.5, y + s * 0.86); rr = s * 0.09; d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=col)
def check(d, x, y, s, col):
    d.line([(x, y + s * 0.5), (x + s * 0.38, y + s * 0.86), (x + s, y + s * 0.1)], fill=col, width=max(2, int(s * 0.16)), joint="curve")

def draw(lay, u, style, px, cx, by):
    if u < 0 or u > DUR: return
    st = STYLE[style]; H = 150 * px; f = font(68 * px, 650); g = Image.new("RGBA", lay.size, (0, 0, 0, 0)); d = ImageDraw.Draw(g)
    # sizes
    lw = 110 * px + d.textlength("Like", font=f) + 70 * px
    sub_t = "Subscribed" if (u >= T_SUB and st["flip"]) else "Subscribe"
    sw = 110 * px + d.textlength("Subscribed" if st["flip"] else "Subscribe", font=f) + 70 * px + (70 * px if st["flip"] else 0)   # room for the check
    gap = 34 * px; tw = lw + gap + sw; x0 = cx - tw / 2; y0 = by - H
    # appear / leave: pop up from below with a little overshoot; out: sink and fade
    k_in = back((u - T_IN) / 0.38); a_in = sm(T_IN, T_IN + 0.2, u)
    a_out = 1 - sm(T_OUT, DUR, u); dy = (1 - k_in) * 120 * px + sm(T_OUT, DUR, u) * 60 * px
    al = a_in * a_out
    if al <= 0.01: return
    def press(t): return 1 - 0.08 * math.exp(-((u - t) / 0.07) ** 2) if u > t - 0.25 else 1.0
    # Like
    liked = u >= T_LIKE; kp = press(T_LIKE)
    box = [x0, y0 + dy, x0 + lw, y0 + H + dy]; ccx, ccy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    box = [ccx + (box[0] - ccx) * kp, ccy + (box[1] - ccy) * kp, ccx + (box[2] - ccx) * kp, ccy + (box[3] - ccy) * kp]
    d.rounded_rectangle(box, radius=H / 2 * kp, fill=st["fill"], outline=st["line"], width=max(2, int(4 * px)))
    s = 76 * px * kp; ix = box[0] + 42 * px; iy = ccy - s / 2 - 4 * px
    thumb(d, ix, iy, s, st["acc"] if liked else st["text"], liked)
    d.text((ix + s + 26 * px, ccy), "Like", font=f, anchor="lm", fill=st["text"])
    # burst of little lines around the thumb right after the tap
    bu = (u - T_LIKE) / 0.45
    if 0 < bu < 1:
        for j in range(8):
            a = j * math.pi / 4 + 0.3; r0 = s * (0.55 + 0.6 * bu); r1 = r0 + s * 0.28 * (1 - bu)
            ox, oy = ix + s / 2, iy + s / 2
            d.line([(ox + r0 * math.cos(a), oy + r0 * math.sin(a)), (ox + r1 * math.cos(a), oy + r1 * math.sin(a))], fill=st["acc"], width=max(2, int(7 * px)))
    # Subscribe
    rang = u >= T_SUB; done = rang and st["flip"]; kp = press(T_SUB)
    box = [x0 + lw + gap, y0 + dy, x0 + tw, y0 + H + dy]; ccx, ccy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    box = [ccx + (box[0] - ccx) * kp, ccy + (box[1] - ccy) * kp, ccx + (box[2] - ccx) * kp, ccy + (box[3] - ccy) * kp]
    d.rounded_rectangle(box, radius=H / 2 * kp, fill=st["done"] if done else st["acc"] + (255,), outline=st["line"], width=max(2, int(4 * px)))
    s = 70 * px * kp; ix = box[0] + 44 * px; iy = ccy - s / 2
    if rang and not st["flip"]:                                        # OO: a soft glow pulses out from the button on the tap
        gu = (u - T_SUB) / 0.7
        if gu < 1:
            gr = 18 * px * (1 + 2.5 * gu)
            d.rounded_rectangle([box[0] - gr, box[1] - gr, box[2] + gr, box[3] + gr], radius=H / 2 + gr, outline=st["acc"] + (int(170 * (1 - gu)),), width=max(2, int(6 * px)))
    ring = math.sin((u - T_SUB) * 26) * 0.45 * math.exp(-(u - T_SUB) * 3.2) if rang else 0.0
    bell(d, ix, iy, s, st["text"], ring)
    tx = ix + s + 24 * px
    d.text((tx, ccy), sub_t, font=f, anchor="lm", fill=st["text"])
    if done:
        cs = 40 * px * min(1.0, (u - T_SUB) / 0.18); cxk = tx + d.textlength(sub_t, font=f) + 22 * px
        if cs > 2: check(d, cxk, ccy - cs / 2, cs, st["acc"])
    # the finger: a soft white dot that glides to each button and taps (ripple)
    def fpos(t):
        lx, ly = x0 + 62 * px + 38 * px, y0 + H * 0.5 + dy
        sx, sy = x0 + lw + gap + 62 * px + 35 * px, y0 + H * 0.5 + dy
        start = (x0 + tw + 140 * px, y0 + H * 1.6 + dy)
        if t < T_LIKE: k = sm(0.45, T_LIKE, t); return start[0] + (lx - start[0]) * k, start[1] + (ly - start[1]) * k
        if t < T_SUB: k = sm(T_LIKE + 0.3, T_SUB, t); return lx + (sx - lx) * k, ly + (sy - ly) * k
        k = sm(T_SUB + 0.12, T_SUB + 0.5, t); return sx + 140 * px * k, sy + 190 * px * k
    fa = sm(0.4, 0.6, u) * (1 - sm(T_SUB + 0.15, T_SUB + 0.45, u))
    if fa > 0.02:
        fx, fy = fpos(u); rr = 26 * px
        for t0 in (T_LIKE, T_SUB):
            ru = (u - t0) / 0.5
            if 0 < ru < 1:
                R = rr * (1 + 2.2 * ru); d.ellipse([fx - R, fy - R, fx + R, fy + R], outline=(255, 255, 255, int(200 * (1 - ru) * fa)), width=max(2, int(5 * px)))
        rp = rr * (0.8 if any(abs(u - t0) < 0.08 for t0 in (T_LIKE, T_SUB)) else 1.0)
        d.ellipse([fx - rp, fy - rp, fx + rp, fy + rp], fill=(255, 255, 255, int(150 * fa)), outline=(255, 255, 255, int(230 * fa)), width=max(2, int(3 * px)))
    # soft shadow under the whole thing, then fade
    sh = g.getchannel("A").filter(ImageFilter.GaussianBlur(16 * px)).point(lambda v: int(v * 0.5))
    out = Image.new("RGBA", lay.size, (0, 0, 0, 0)); out.paste((0, 0, 0, 255), (int(4 * px), int(12 * px)), sh); out.alpha_composite(g)
    if al < 1: out.putalpha(out.getchannel("A").point(lambda v: int(v * al)))
    lay.alpha_composite(out)

def sfx(style, sr=48000):
    """The prompt's sound: a soft pop as it appears, a pluck on the Like tap, a rising two-note chime on Subscribe.
    PL: bright and bouncy. OO: lower, glassier, with a tail (simple feedback delay), and quieter."""
    n = int(DUR * sr); y = np.zeros(n, np.float32); t = np.arange(n) / sr
    def at(t0, sig):
        i = int(t0 * sr); m = min(len(sig), n - i); y[i:i + m] += sig[:m]
    def tone(f, d, decay, harm=((1, 1.0),), att=0.004):
        tt = np.arange(int(d * sr)) / sr; env = np.minimum(1, tt / att) * np.exp(-tt / decay)
        return (sum(a * np.sin(2 * np.pi * f * h * tt) for h, a in harm) * env).astype(np.float32)
    if style == "pl":
        tt = np.arange(int(0.09 * sr)) / sr; f = 280 + 520 * (tt / 0.09)                        # pop: quick upward blip
        at(T_IN + 0.05, (np.sin(2 * np.pi * np.cumsum(f) / sr) * np.exp(-tt / 0.03) * 0.5).astype(np.float32))
        at(T_LIKE, tone(988, 0.35, 0.07, ((1, 1.0), (2, 0.35), (3, 0.12))) * 0.55)               # pluck (B5)
        at(T_LIKE, (np.random.default_rng(1).standard_normal(int(0.006 * sr)) * 0.12).astype(np.float32))   # tap click
        at(T_SUB, tone(1319, 0.6, 0.16, ((1, 1.0), (2, 0.2))) * 0.42)                            # E6
        at(T_SUB + 0.11, tone(1976, 0.9, 0.24, ((1, 1.0), (2, 0.15))) * 0.38)                    # B6
    else:
        tt = np.arange(int(0.16 * sr)) / sr; f = 180 + 260 * (tt / 0.16)
        at(T_IN + 0.05, (np.sin(2 * np.pi * np.cumsum(f) / sr) * np.minimum(1, tt / 0.01) * np.exp(-tt / 0.06) * 0.35).astype(np.float32))
        at(T_LIKE, tone(659, 0.8, 0.18, ((1, 1.0), (2.76, 0.18), (5.4, 0.06)), 0.006) * 0.4)    # glassy (E5)
        at(T_SUB, tone(988, 1.2, 0.35, ((1, 1.0), (2.76, 0.15)), 0.008) * 0.32)                   # B5
        at(T_SUB + 0.16, tone(1319, 1.6, 0.45, ((1, 1.0), (2.76, 0.12)), 0.008) * 0.3)            # E6
        d = int(0.19 * sr); z = y.copy()
        for i in range(d, n): z[i] += 0.38 * z[i - d]                                              # soft echo tail
        y = z
    y *= 10 ** (-9 / 20) / max(1e-6, np.abs(y).max())                                              # peak -9 dBFS before mixing
    return y

def track(style, length, starts, sr=48000):
    """A mono track of `length` s with the prompt's sound at each start (s)."""
    out = np.zeros(int(length * sr) + sr, np.float32); s = sfx(style, sr)
    for a in starts:
        i = int(round(a * sr))
        if 0 <= i < len(out): m = min(len(s), len(out) - i); out[i:i + m] += s[:m]
    return out[:int(length * sr)]
def write_wav(path, y, sr=48000):
    import wave
    with wave.open(path, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((np.clip(y, -1, 1) * 32767).astype("<i2").tobytes())
def slot(a, b, busy, margin=0.6):
    """Start time for the prompt in a Short running a..b (film seconds): as late as possible but finished 2.5 s before the end and not
    before 40% of the way in, clear of every (start, end) in busy (by margin)."""
    lo, hi = a + 0.4 * (b - a), b - DUR - 2.5
    t = hi
    while t >= lo:
        if all(t + DUR + margin <= s or t >= e + margin for s, e in busy): return round(t, 2)
        t -= 0.1
    return None
SFX_GAIN = -1.0   # dB applied to the prompt's sound when it is mixed under the film's mix
PX_SHORT, CX_SHORT, BY_SHORT = 0.74, 460, 1500   # Shorts: left of the app's button column, above its title/description area
