"""Thought bubbles (💭) for the PL and OO films and their Shorts: a white cloud with three trailing dots that pops up next to the
figure's head in a quiet moment (no caption on screen) and says something random.
draw(lay, head, text, u, dur, px)  draws one bubble on an RGBA PIL layer: head = (x, y) of the top of the figure's head in that layer,
u = seconds since the bubble started, dur = its length, px = scale (1.0 = sized for a 3840x2160 frame)."""
import os, math
from PIL import Image, ImageDraw, ImageFilter, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__))
FONT = os.path.join(HERE, "fonts/Lexend-VF.ttf")
INK = (24, 25, 29); PAPER = (250, 249, 245)

# PL: (start s, length s, line). Every one sits in a gap between captions, with the figure on screen the whole time.
PL = [
    (26.6, 3.6, "I should've just\nbought a lanyard"),
    (55.0, 4.0, "my therapist is NOT\ngonna believe this"),
    (75.0, 4.2, "if I don't make it,\ndelete my search history"),
    (101.0, 4.0, "a coin is now\nmy whole net worth"),
    (116.5, 4.2, "this shoe smells\nlike 2019"),
    (139.0, 4.0, "5 second rule\nabout to go crazy"),
    (147.5, 4.0, "I could live off\nthis crumb till 2031"),
    (174.0, 4.2, "not climbing that,\nI have a sprained ego"),
    (196.0, 4.2, "why is he staring…\nare we dating now"),
    (208.5, 4.0, "don't tell my mom\nI'm friends with an ant"),
    (228.2, 3.8, "I'm fine.\nmy dignity is not"),
    (240.5, 4.0, "who greased\nthe floor bro"),
    (255.0, 4.2, "this drop has\nmore rizz than me"),
    (278.5, 4.0, "I did not sign up\nfor a splash pad"),
    (295.0, 4.0, "new fear unlocked"),
    (322.0, 4.2, "whose hair is this.\nI live alone."),
    (344.0, 4.0, "dandruff avalanche,\nwe're so back"),
    (366.0, 4.2, "gonna be late to work\nby like 6 years"),
    (390.0, 4.0, "these cells are giving\nmain character"),
    (406.0, 4.0, "never washed my hands.\nthis is karma"),
    (427.5, 4.2, "if I sneeze rn I become\na weather event"),
    (452.0, 4.2, "I can hear colors now"),
    (466.0, 4.2, "Siri, how tall am I"),
    (482.0, 4.4, "mom come pick me up\nI'm scared"),
    (509.0, 4.6, "walked all this way\nfor a key I can't lift.\nsounds like my 20s"),
]
# OO: (start, length, line, head x, head y in the 3840x2160 frame); the pilot is only on screen in shots A, G1, G3 and I1
OO = [   # head: [(t, x, y), ...] the top of the pilot's helmet, linear in between; for I1 (the pilot's own view) the dots rise from the bottom edge
    (7.6, 4.2, "did I leave\nthe stove on", [(7.6, 1440, 1270)]),
    (299.0, 4.6, "my car insurance does\nNOT cover this", [(299.0, 1890, 1175), (300.0, 1884, 1180), (304.0, 1856, 1210)]),
    (340.6, 4.4, "if this is a simulation\nI want a refund", [(340.6, 1534, 1320), (345.0, 1530, 1335)]),
    (354.0, 4.6, "tell my mom\nI was cool", [(354.0, 1520, 1405), (358.6, 1520, 1415)]),
    (433.4, 3.4, "read receipts: off", [(433.4, 1000, 2140)]),
]
def head_at(pts, t):
    if t <= pts[0][0]: return pts[0][1:]
    for (t0, x0, y0), (t1, x1, y1) in zip(pts, pts[1:]):
        if t <= t1: u = (t - t0) / (t1 - t0); return (x0 + (x1 - x0) * u, y0 + (y1 - y0) * u)
    return pts[-1][1:]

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
def draw(lay, head, text, u, dur, px=1.0, top=0.0, side=None):
    """Bubble for local time u (s) of a bubble lasting dur s, next to head=(x, y). It goes up and to the right of the head, or to the left
    near the right edge; it stays inside the layer and below y=top (to keep clear of a badge or header)."""
    if u < 0 or u > dur: return
    W, H = lay.size; img, m, bw, bh = cloud(text, px)
    out = min(1.0, (dur - u) / 0.28); al = out * out
    sx = side if side else (1 if head[0] + 120 * px + bw < W - 30 * px else -1)
    # three dots, popping one after the other, then the cloud
    for j, (dd, r) in enumerate(((70, 13), (130, 21), (205, 30))):
        k = back((u - 0.05 * j) / 0.16)
        dot(lay, (head[0] + sx * dd * 0.55 * px, head[1] - dd * px), r * px * k, al)
    k = back((u - 0.16) / 0.26)
    if k <= 0.02: return
    cx = head[0] + sx * (190 * px + bw * 0.42); cy = head[1] - 230 * px - bh / 2
    cx = min(max(cx, bw / 2 + 30 * px), W - bw / 2 - 30 * px); cy = min(max(cy, top + bh / 2 + 20 * px), H - bh / 2 - 20 * px)
    im = img
    if abs(k - 1) > 0.01:
        im = img.resize((max(1, int(img.width * k)), max(1, int(img.height * k))), Image.BILINEAR)
    if al < 1:
        a = im.getchannel("A").point(lambda v: int(v * al)); im = im.copy(); im.putalpha(a)
    lay.alpha_composite(im, (int(cx - im.width / 2), int(cy - im.height / 2)))
