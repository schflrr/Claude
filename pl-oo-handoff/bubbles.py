"""Thought bubbles (💭) for the PL and OO films and their Shorts: a white cloud with three trailing dots that pops up next to the
figure's head in a quiet moment (no caption on screen) and says something random.
track(heads, text, W, H, px, top) plans one bubble over its frames (heads = top of the figure's head per frame, in that frame's pixels;
px = scale, 1.0 = sized for a 3840x2160 frame); draw(lay, text, u, dur, px, cx, cy, dots) draws one frame of it on an RGBA PIL layer."""
import os, math
from PIL import Image, ImageDraw, ImageFilter, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__))
FONT = os.path.join(HERE, "fonts/Lexend-VF.ttf")
INK = (24, 25, 29); PAPER = (250, 249, 245)

# PL: (start s, length s, line). Every one sits in a gap between captions, with the figure on screen the whole time.
PL = [
    (53.6, 3.6, "I should've just\nbought a lanyard"),
    (67.8, 4.0, "my therapist is NOT\ngonna believe this"),
    (75.0, 4.2, "if I don't make it,\ndelete my search history"),
    (100.9, 4.0, "a coin is now\nmy whole net worth"),
    (115.7, 4.2, "this shoe smells\nlike 2019"),
    (139.0, 4.0, "5 second rule\nabout to go crazy"),
    (145.0, 4.0, "I could live off\nthis crumb till 2031"),
    (174.0, 4.2, "not climbing that,\nI have a sprained ego"),
    (196.0, 4.2, "why is he staring…\nare we dating now"),
    (208.5, 4.0, "don't tell my mom\nI'm friends with an ant"),
    (239.8, 3.8, "I'm fine.\nmy dignity is not"),
    (253.8, 4.0, "who left water\non the floor bro"),
    (289.8, 4.2, "this drop has\nmore rizz than me"),
    (295.6, 4.0, "I did not sign up\nfor a splash pad"),
    (301.2, 4.0, "new fear unlocked"),
    (322.0, 4.2, "whose hair is this.\nI live alone."),
    (344.0, 4.0, "dandruff avalanche,\nwe're so back"),
    (365.7, 3.8, "gonna be late to work\nby like 6 years"),
    (390.0, 4.0, "these cells are giving\nmain character"),
    (405.9, 4.0, "never washed my hands.\nthis is karma"),
    (427.5, 4.2, "if I sneeze rn I become\na weather event"),
    (452.0, 4.2, "I can hear colors now"),
    (464.5, 4.2, "Siri, how tall am I"),
    (481.8, 4.4, "mom come pick me up\nI'm scared"),
    (509.0, 4.6, "walked all this way\nfor a key I can't lift.\nsounds like my 20s"),
]
# OO: (start, length, line, head x, head y in the 3840x2160 frame); the pilot is only on screen in shots A, G1, G3 and I1
OO = [   # head: [(t, x, y), ...] the top of the pilot's helmet, linear in between; for I1 (the pilot's own view) the dots rise from the bottom edge
    (7.6, 4.2, "did I leave\nthe stove on", [(7.6, 1440, 1270)]),
    (299.0, 4.6, "my car insurance does\nNOT cover this", [(299.0, 1890, 1175), (300.0, 1884, 1180), (304.0, 1856, 1210)]),
    (340.6, 4.4, "if this is a simulation\nI want a refund", [(340.6, 1534, 1320), (345.0, 1530, 1335)]),
    (354.0, 4.6, "tell my mom\nI was cool", [(354.0, 1520, 1405), (358.6, 1520, 1415)]),
]
HELMET = 200.0   # the pilot's helmet radius in the 4K frame
def head_at(pts, t):
    """(top x, top y, radius) of the pilot's helmet at time t."""
    if t <= pts[0][0]: return pts[0][1:] + (HELMET,)
    for (t0, x0, y0), (t1, x1, y1) in zip(pts, pts[1:]):
        if t <= t1: u = (t - t0) / (t1 - t0); return (x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, HELMET)
    return pts[-1][1:] + (HELMET,)

_f = {}
def font(sz):
    sz = int(round(sz))
    if sz not in _f:
        f = ImageFont.truetype(FONT, sz)
        try: f.set_variation_by_axes([600])
        except Exception: pass
        _f[sz] = f
    return _f[sz]
def back(x):   # ease-out with a small overshoot
    x = min(1.0, max(0.0, x)); c = 1.70158
    return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2
_cloud = {}
def cloud(text, px):
    """The bubble picture (RGBA, with its soft shadow) and the size of the cloud body; cached."""
    k = (text, round(px, 3))
    if k in _cloud: return _cloud[k]
    f = font(86 * px); d0 = ImageDraw.Draw(Image.new("L", (8, 8)))
    l, t, r, b = d0.multiline_textbbox((0, 0), text, font=f, spacing=int(16 * px), align="center")
    tw, th = r - l, b - t; pw, ph = 70 * px, 52 * px
    bw, bh = int(tw + 2 * pw), int(th + 2 * ph); m = int(70 * px)
    W, H = bw + 2 * m, bh + 2 * m
    mask = Image.new("L", (W, H), 0); d = ImageDraw.Draw(mask)
    d.rounded_rectangle((m, m, m + bw, m + bh), radius=int(min(bh, bw) * 0.45), fill=255)
    # scalloped edge: circles along the border make it a cloud
    rr = 40 * px
    n = max(3, int(bw / (rr * 1.5)))
    for j in range(n + 1):
        x = m + bh * 0.3 + (bw - bh * 0.6) * j / n
        for y in (m + 6 * px, m + bh - 6 * px):
            r2 = rr * (1.0 + 0.18 * math.sin(j * 2.3 + y))
            d.ellipse((x - r2, y - r2, x + r2, y + r2), fill=255)
    for y in (m + bh * 0.35, m + bh * 0.65):
        for x in (m + 8 * px, m + bw - 8 * px):
            d.ellipse((x - rr, y - rr, x + rr, y + rr), fill=255)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sh = mask.filter(ImageFilter.GaussianBlur(14 * px)).point(lambda v: int(v * 0.45))
    img.paste((0, 0, 0, 255), (int(4 * px), int(10 * px)), sh)
    img.paste(PAPER + (255,), (0, 0), mask)
    ImageDraw.Draw(img).multiline_text((m + bw / 2 - (l + r) / 2 + l, m + bh / 2 - (t + b) / 2 + t), text, font=f, fill=INK,
                                       spacing=int(16 * px), align="center", anchor=None)
    _cloud[k] = (img, m, bw, bh); return _cloud[k]
def dot(lay, c, r, al):
    if r <= 0.5 or al <= 0: return
    s = int(r * 2 + 30); im = Image.new("RGBA", (s, s), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.ellipse((s / 2 - r + 3, s / 2 - r + 6, s / 2 + r + 3, s / 2 + r + 6), fill=(0, 0, 0, int(90 * al)))
    im = im.filter(ImageFilter.GaussianBlur(4))
    ImageDraw.Draw(im).ellipse((s / 2 - r, s / 2 - r, s / 2 + r, s / 2 + r), fill=PAPER + (int(255 * al),))
    lay.alpha_composite(im, (int(c[0] - s / 2), int(c[1] - s / 2)))
def natural_side(W, head, bw, px):
    return 1 if head[0] + head[2] + 120 * px + bw < W - 30 * px else -1
GAP = 200   # clear space (px at 4K scale) between the head and the cloud, where the dots go
def cloud_at(W, H, head, bw, bh, px, top, sx):
    """Cloud centre: up and to the sx side of the head (head = top x, top y, radius); inside the frame, below y=top, and at least GAP
    clear of the whole head."""
    hx, hy, r = head; gap = GAP * px
    lo_x, hi_x = bw / 2 + 30 * px, W - bw / 2 - 30 * px
    cx = min(max(hx + sx * (r * 0.5 + 150 * px + bw * 0.42), lo_x), hi_x)
    cy = min(max(hy - 230 * px - bh / 2, top + bh / 2 + 20 * px), H - bh / 2 - 20 * px)
    gv = hy - (cy + bh / 2)                                            # clear space above the head
    if gv < gap:                                                       # pushed down by the top edge: make it up sideways
        need = bw / 2 + r + gap - max(0.0, gv) * 0.6
        if abs(cx - hx) < need:
            for sgn in (sx, -sx):
                nx = hx + sgn * need
                if lo_x <= nx <= hi_x: return nx, cy
            cy = min(hy + 2 * r + gap + bh / 2, H - bh / 2 - 20 * px)    # no room either side: below the head
    return cx, cy
def dots_to(head, cx, cy, bw, bh, px):
    """Three dots in a straight line from the edge of the head (a circle under the head top) to the edge of the cloud."""
    hx, hy, r = head; ox, oy = hx, hy + r                              # head centre
    ix, iy = bw / 2 - bh * 0.22, bh / 2 - bh * 0.22
    ex, ey = min(max(ox, cx - ix), cx + ix), min(max(oy, cy - iy), cy + iy)
    dx, dy = ex - ox, ey - oy; L = math.hypot(dx, dy)
    if L < 1: return []
    ux, uy = dx / L, dy / L
    t0 = r + 14 * px                                                   # leave the head's edge
    t_edge = min((bw / 2 - abs(ex - cx)) / abs(ux) if abs(ux) > 1e-6 else 1e9, (bh / 2 - abs(ey - cy)) / abs(uy) if abs(uy) > 1e-6 else 1e9)
    t1 = L - max(0.0, t_edge - 8 * px)                                 # reach the cloud's edge
    free = t1 - t0
    if free < 60 * px: return []
    return [(ox + ux * (t0 + f * free), oy + uy * (t0 + f * free), min(rr * px, free * 0.16)) for f, rr in ((0.14, 12), (0.46, 19), (0.80, 27))]
def track(heads, text, W, H, px=1.0, top=0.0):
    """Per-frame (cx, cy, dots) for one bubble, heads = head (x, y) per frame. The side is chosen once for the whole bubble and the
    cloud's path is smoothed, so it never jumps; the dots are then laid from each frame's head to the (smoothed) cloud."""
    img, m, bw, bh = cloud(text, px)
    sides = [natural_side(W, h, bw, px) for h in heads]; sx = 1 if sides.count(1) >= sides.count(-1) else -1
    C = [cloud_at(W, H, h, bw, bh, px, top, sx) for h in heads]
    n = len(C); hr = 150 * px
    def smooth(v, sig=6.0):
        o = []
        for j in range(n):
            ws = [(math.exp(-0.5 * ((k - j) / sig) ** 2), v[k]) for k in range(max(0, j - 18), min(n, j + 19))]
            o.append(sum(w * x for w, x in ws) / sum(w for w, _ in ws))
        return o
    X, Y = smooth([c[0] for c in C]), smooth([c[1] for c in C])
    # smoothing lags a fast-moving head: where the cloud would then cover it, slide the cloud sideways (away from the head) just enough,
    # with that shift itself eased in and out so nothing jumps
    for _ in range(3):
        need = []
        for j in range(n):
            hx, hy, r = heads[j]; g = hr + r
            if Y[j] + bh / 2 > hy - hr and Y[j] - bh / 2 < hy + 2 * r + hr and abs(X[j] - hx) < bw / 2 + g:
                sgn = 1 if X[j] >= hx else -1; need.append(sgn * (bw / 2 + g + 20 * px - abs(X[j] - hx)))
            else: need.append(0.0)
        if not any(need): break
        env = []
        for j in range(n):
            w = need[max(0, j - 12):j + 13]; env.append(max(w, key=abs))
        env = smooth(env, 4.0)
        X = [min(max(x + e * 1.15, bw / 2 + 30 * px), W - bw / 2 - 30 * px) for x, e in zip(X, env)]
    return [(X[j], Y[j], dots_to(heads[j], X[j], Y[j], bw, bh, px)) for j in range(n)]
def draw(lay, text, u, dur, px, cx, cy, dots):
    """One frame of a bubble (local time u of dur): the dots pop one after the other, then the cloud; all fade out at the end."""
    if u < 0 or u > dur: return
    img, m, bw, bh = cloud(text, px)
    out = min(1.0, (dur - u) / 0.28); al = out * out
    for j, (x, y, r) in enumerate(dots):
        dot(lay, (x, y), r * back((u - 0.05 * j) / 0.16), al)
    k = back((u - 0.16) / 0.26)
    if k <= 0.02: return
    im = img
    if abs(k - 1) > 0.01:
        im = img.resize((max(1, int(img.width * k)), max(1, int(img.height * k))), Image.BILINEAR)
    if al < 1:
        a = im.getchannel("A").point(lambda v: int(v * al)); im = im.copy(); im.putalpha(a)
    lay.alpha_composite(im, (int(cx - im.width / 2), int(cy - im.height / 2)))
def track_below_header(heads, text, W, H, px):
    """For the Shorts: keep the bubble below the series header (y 215) if it fits there with its dots; only where the head is too high
    for that (no room for the dots) let it go over the header."""
    def fine(t): return all(len(d) == 3 for _, _, d in t) and all(cy < h[1] for (_, cy, _), h in zip(t, heads))
    t = track(heads, text, W, H, px, 215)
    if fine(t): return t
    t2 = track(heads, text, W, H, px, 24)
    return t2 if fine(t2) else t
