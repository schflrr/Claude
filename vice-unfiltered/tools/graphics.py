#!/usr/bin/env python3
"""In-video graphic elements from the owner's typography & symbol pack (2026-12-03): hand-drawn ring, curved
arrow, starburst (optionally with text), and punctuation bursts (!!! ?? ?!). Transparent PNGs for sticker events.
Use sparingly, only to point at the thing a line is about (never on a face, never as decoration).

python3 -I tools/graphics.py ring   out.png [--color y|r] [--size 360]
python3 -I tools/graphics.py arrow  out.png [--color y|r] [--size 300] [--flip]
python3 -I tools/graphics.py burst  out.png [--color y|w] [--size 360] [--text "NO WAY!"]
python3 -I tools/graphics.py marks  out.png --text "?!" [--color w|y|r] [--size 160]
"""
import math, os, random, sys
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import subtitle

C = subtitle.COLORS


def ring(sz, col):
    S = 3; im = Image.new("RGBA", (sz * S, sz * S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    random.seed(7); cx = cy = sz * S / 2; r = sz * S * 0.40; pts = []
    for i in range(0, 400):  # slightly more than one turn, wobbling radius = hand-drawn look
        a = i / 360 * 2 * math.pi - 0.3; rr = r * (1 + 0.035 * math.sin(a * 3) + 0.02 * (i / 400))
        pts.append((cx + rr * math.cos(a), cy + rr * 0.86 * math.sin(a)))
    w = int(sz * S * 0.055)
    for rad, fill in ((w / 2 + 4 * S, (0, 0, 0, 255)), (w / 2, C[col] + (255,))):  # stamp a round brush = smooth stroke
        for x, y in pts: d.ellipse((x - rad, y - rad, x + rad, y + rad), fill=fill)
    return im.resize((sz, sz), Image.LANCZOS)


def arrow(sz, col, flip=False):
    S = 3; W, H = sz * S, int(sz * S * 0.7); im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    pts = [(W * 0.08 + t * W * 0.62, H * 0.85 - math.sin(t * math.pi * 0.6) * H * 0.55) for t in [i / 40 for i in range(41)]]
    tip = (W * 0.93, H * 0.30); ang = math.atan2(tip[1] - pts[-1][1], tip[0] - pts[-1][0]); hl = W * 0.24
    head = [tip, (tip[0] - hl * math.cos(ang - 0.55), tip[1] - hl * math.sin(ang - 0.55)),
            (tip[0] - hl * math.cos(ang + 0.55), tip[1] - hl * math.sin(ang + 0.55))]
    w = int(W * 0.075); o = 7 * S
    d.line(pts + [((pts[-1][0] + tip[0]) / 2, (pts[-1][1] + tip[1]) / 2)], fill=(0, 0, 0, 255), width=w + 2 * o, joint="curve")
    d.polygon(head, fill=(0, 0, 0, 255)); d.line(head + [head[0]], fill=(0, 0, 0, 255), width=2 * o)
    d.line(pts, fill=C[col] + (255,), width=w, joint="curve"); d.polygon(head, fill=C[col] + (255,))
    im = im.resize((sz, int(sz * 0.7)), Image.LANCZOS)
    return im.transpose(Image.FLIP_LEFT_RIGHT) if flip else im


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


if __name__ == "__main__":
    a = sys.argv[1:]; kind, out = a[0], a[1]
    opt = lambda k, d: a[a.index(k) + 1] if k in a else d
    col = opt("--color", "y"); sz = int(opt("--size", {"ring": 360, "arrow": 300, "burst": 360, "marks": 160}[kind]))
    if kind == "ring": im = ring(sz, col)
    elif kind == "arrow": im = arrow(sz, col, "--flip" in a)
    elif kind == "burst": im = burst(sz, col, opt("--text", None))
    else:
        subtitle.render("{%s:%s}" % (col, opt("--text", "?!")), out, size=sz); im = None
    if im: im.save(out)
    print(out)
