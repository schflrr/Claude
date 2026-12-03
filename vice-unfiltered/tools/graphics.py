#!/usr/bin/env python3
"""In-video graphic elements from the owner's typography & symbol pack (2026-12-03): hand-drawn ring, curved
arrow, starburst (optionally with text), and punctuation bursts (!!! ?? ?!). Transparent PNGs for sticker events.
Use sparingly, only to point at the thing a line is about (never on a face, never as decoration).

python3 -I tools/graphics.py pack   out.png --name arrow_yellow [--size 260]   (cut from the pack: arrow_red,
    arrow_yellow, arrow_pink, arrow_yellow_straight, ring_red, ring_yellow, burst_white, burst_yellow, marks_excl,
    marks_q, marks_qexcl, lines_yellow; preferred)
python3 -I tools/graphics.py ring   out.png [--color y|r] [--size 360]
python3 -I tools/graphics.py arrow  out.png [--color y|r] [--size 300] [--flip]
python3 -I tools/graphics.py burst  out.png [--color y|w] [--size 360] [--text "NO WAY!"]
python3 -I tools/graphics.py marks  out.png --text "?!" [--color w|y|r] [--size 160]
python3 -I tools/graphics.py lines  out.png [--color y] [--size 200]
"""
import math, os, random, sys
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import subtitle

C = subtitle.COLORS


def _outline(im, px, color):
    """Add an outer stroke of px around the alpha shape (sticker edge)."""
    a = im.getchannel("A").point(lambda v: 255 if v > 200 else 0).filter(ImageFilter.MaxFilter(px * 2 + 1))
    base = Image.new("RGBA", im.size, color + (0,)); base.putalpha(a); base.alpha_composite(im); return base


def ring(sz, col):
    """Brush-painted ring: thickness swells and thins like one paint stroke, thin dark edge, slight overlap."""
    S = 3; im = Image.new("RGBA", (sz * S, sz * S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    cx = cy = sz * S / 2; r = sz * S * 0.38; N = 720; w0 = sz * S * 0.075; pts = []
    for i in range(N):
        t = i / N; a = t * 2.15 * math.pi - 2.2
        rr = r * (1 + 0.04 * math.sin(a * 2.0) - 0.03 * t)
        w = w0 * (0.35 + 0.65 * math.sin(math.pi * min(1, t * 1.15)) ** 0.6)
        pts.append((cx + rr * math.cos(a), cy + rr * 0.88 * math.sin(a), w))
    for grow, fill in ((3 * S, (25, 0, 0, 255) if col == "r" else (40, 30, 0, 255)), (0, C[col] + (255,))):
        for x, y, w in pts: d.ellipse((x - w / 2 - grow, y - w / 2 - grow, x + w / 2 + grow, y + w / 2 + grow), fill=fill)
    return im.resize((sz, sz), Image.LANCZOS)


def arrow(sz, col, flip=False):
    """Chunky curved arrow: tapered body that thickens toward a big head, black outline + white sticker edge."""
    S = 3; W, H = sz * S, int(sz * S * 0.75); im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    path = [(W * 0.06 + t * W * 0.60, H * 0.88 - math.sin(t * math.pi * 0.62) * H * 0.55) for t in [i / 60 for i in range(61)]]
    left, right = [], []
    for i, (x, y) in enumerate(path):
        x2, y2 = path[min(i + 1, len(path) - 1)]; x1, y1 = path[max(i - 1, 0)]
        ang = math.atan2(y2 - y1, x2 - x1); w = W * (0.035 + 0.055 * i / (len(path) - 1))
        left.append((x + w * math.sin(ang), y - w * math.cos(ang))); right.append((x - w * math.sin(ang), y + w * math.cos(ang)))
    ex, ey = path[-1]; ang = math.atan2(ey - path[-4][1], ex - path[-4][0]); hl, hw = W * 0.28, W * 0.19
    tip = (ex + hl * math.cos(ang), ey + hl * math.sin(ang))
    head = [tip, (ex + hw * math.sin(ang), ey - hw * math.cos(ang)), (ex - hw * math.sin(ang), ey + hw * math.cos(ang))]
    body = left + right[::-1]
    d.polygon(body, fill=C[col] + (255,)); d.polygon(head, fill=C[col] + (255,))
    im = _outline(_outline(im, 5 * S, (0, 0, 0)), 3 * S, (255, 255, 255))
    im = im.resize((sz, int(sz * 0.75)), Image.LANCZOS)
    return im.transpose(Image.FLIP_LEFT_RIGHT) if flip else im


def marks(text, col, sz, out):
    """!!! / ?? / ?! sticker marks: our subtitle lettering + a white outer edge like the pack."""
    subtitle.render("{%s:%s}" % (col, text), out, size=sz)
    im = Image.open(out).convert("RGBA")
    return _outline(im, max(3, sz // 22), (255, 255, 255)) if col != "w" else im


def lines(sz, col):
    """Three emphasis strokes (shout lines) radiating from a corner."""
    S = 3; im = Image.new("RGBA", (sz * S, sz * S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for a in (-75, -45, -15):
        r0, r1 = sz * S * 0.18, sz * S * (0.80 if a == -45 else 0.66); t = math.radians(a); w = sz * S * 0.06
        p0 = (sz * S * 0.12 + r0 * math.cos(t), sz * S * 0.88 + r0 * math.sin(t)); p1 = (sz * S * 0.12 + r1 * math.cos(t), sz * S * 0.88 + r1 * math.sin(t))
        n = (math.sin(t), -math.cos(t))
        d.polygon([(p0[0] + n[0] * w * 0.3, p0[1] + n[1] * w * 0.3), (p1[0] + n[0] * w, p1[1] + n[1] * w),
                   (p1[0] - n[0] * w, p1[1] - n[1] * w), (p0[0] - n[0] * w * 0.3, p0[1] - n[1] * w * 0.3)], fill=C[col] + (255,))
    im = _outline(im, 4 * S, (0, 0, 0))
    return im.resize((sz, sz), Image.LANCZOS)


def burst(sz, col, text=None):
    S = 3; im = Image.new("RGBA", (sz * S, sz * S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    random.seed(3); cx = cy = sz * S / 2; n = 14; pts = []
    for i in range(n * 2):
        a = i / (n * 2) * 2 * math.pi; r = sz * S * (0.47 if i % 2 == 0 else 0.30) * random.uniform(0.9, 1.05)
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    edge = (255, 46, 46) if col == "w" else (0, 0, 0)
    d.polygon(pts, fill=C[col] + (255,)); d.line(pts + [pts[0]], fill=edge + (255,), width=9 * S, joint="curve")
    im = im.resize((sz, sz), Image.LANCZOS)
    if text:
        tmp = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".burst_text.png")
        subtitle.render(text, tmp, size=int(sz * 0.16), width=int(sz * 0.62))
        t = Image.open(tmp); os.remove(tmp)
        im.alpha_composite(t, ((sz - t.width) // 2, (sz - t.height) // 2))
    return im


PACK = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets/fonts/graphics")


def pack(name, sz):
    """Element cut from the owner's symbol pack (preferred over the drawn versions above)."""
    im = Image.open(os.path.join(PACK, name + ".png")).convert("RGBA"); k = sz / max(im.size)
    return im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)


if __name__ == "__main__":
    a = sys.argv[1:]; kind, out = a[0], a[1]
    opt = lambda k, d: a[a.index(k) + 1] if k in a else d
    col = opt("--color", "y"); sz = int(opt("--size", {"pack": 260, "ring": 360, "arrow": 300, "burst": 360, "marks": 160, "lines": 200}[kind]))
    if kind == "pack": im = pack(opt("--name", "arrow_yellow"), sz)
    elif kind == "ring": im = ring(sz, col)
    elif kind == "arrow": im = arrow(sz, col, "--flip" in a)
    elif kind == "burst": im = burst(sz, col, opt("--text", None))
    elif kind == "lines": im = lines(sz, col)
    else: im = marks(opt("--text", "?!"), col, sz, out)
    im.save(out)
    print(out)
