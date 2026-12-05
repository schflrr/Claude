"""PL long film finish (16:9): NEXT SHRINK badge, on-screen copy, coin bracket, blood-cell inset, 'You' marker,
route line, end card. Usage: python comp.py SRC_DIR OUT_DIR [step]   (SRC_DIR holds NNNNN.jpg + NNNNN.jpg.json)"""
import json, math, os, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter

FONT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../fonts/Figtree-VF.ttf")
CHALK, GRAPHITE, MAGENTA = (244, 242, 236), (120, 124, 132), (214, 91, 234)
_fonts = {}
def font(px, wt=650):
    k = (px, wt)
    if k not in _fonts:
        f = ImageFont.truetype(FONT, px)
        try: f.set_variation_by_axes([wt])
        except Exception: pass
        _fonts[k] = f
    return _fonts[k]

# exact on-screen copy, (in, out, text) in seconds; one thought per card, at most two lines
COPY = [
    # cold open: the owner's voice-over; these captions are the exact spoken words (see SCRIPT.md, "Voice-over")
    (0.7, 2.2, "You dropped your keys."),
    (2.3, 4.0, "No problem. Just pick them up."),
    (4.4, 8.8, "Except… every 10 seconds,\nyou shrink."),
    (10.6, 13.0, "Eight times shorter. Every time."),
    (13.3, 16.8, "Your keys are right there.\nCan you still get to them?"),
    (20, 26, "The countdown stops\nwhile we look around."),
    (31, 36, "The floor is a long way down."),
    (62, 67, "Climbing down takes\nyour whole body."),
    (93, 99, "Now you're as tall as\na coin is wide."),
    (108, 113, "The shoe is as big as a house."),
    (125, 130, "A crumb is a boulder."),
    (164, 169, "The crumb is a mountain now."),
    (185, 191, "This ant is about as long\nas you are tall."),
    (223, 227, "You fall… and you're fine."),
    (233, 239, "Small things are light,\nso falls hurt less."),
    (248, 253, "One drop blocks your path."),
    (263, 268, "The water's skin bends\nunder your hand."),
    (272, 277, "That's surface tension."),
    (284, 289, "Now the water sticks to you, too."),
    (314, 319, "One hair is like a fallen tree."),
    (336, 341, "A flake of skin drifts down."),
    (356, 360, "It makes a ramp."),
    (383, 388, "Smooth tile looks like hills."),
    (398, 404, "One blood cell is wider\nthan you are tall."),
    (413, 419, "This germ is about\nhalf as tall as you."),
    (439, 446, "Now you're about as tall as\none wave of light."),
    (500, 507, "You made it to the key."),
    (518, 525, "You just can't pick it up."),
    (528, 536, "Your whole trip across the floor:\nshorter than a grown-up's hand."),
]
END_CARD = ("Real: the sizes of the coin, ant, drop, hair, cells, germs and light.",
            "Pretend: the shrinking, the countdown, the figure and the soft blur at the end.")

def fade(t, a, b, d=0.35):
    return max(0.0, min(1.0, (t - a) / d, (b - t) / d))

def halo_text(layer, xy, text, f, fill, alpha, anchor="ma", spacing=None):
    if alpha <= 0: return
    W, H = layer.size
    sh = Image.new("L", layer.size, 0); ImageDraw.Draw(sh).multiline_text(xy, text, font=f, fill=int(170 * alpha), anchor=anchor, align="center", spacing=spacing or f.size // 4)
    sh = sh.filter(ImageFilter.GaussianBlur(f.size / 6))
    layer.paste((0, 0, 0, 255), (0, 0), sh)
    ImageDraw.Draw(layer).multiline_text(xy, text, font=f, fill=fill + (int(255 * alpha),), anchor=anchor, align="center", spacing=spacing or f.size // 4)

def badge(d, lay, cd, t, W, H):
    u = H / 720; cx, cy, r = int(92 * u), int(112 * u), int(40 * u)
    if cd["state"] == "done":
        halo_text(lay, (cx - r, cy - int(10 * u)), "7 shrinks", font(int(30 * u), 700), CHALK, 1.0, anchor="lm"); return
    run = cd["state"] == "run"; col = CHALK if run else GRAPHITE
    halo_text(lay, (cx, cy - r - int(26 * u)), "NEXT SHRINK", font(int(15 * u), 700), col, 1.0)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=GRAPHITE + (160,), width=max(2, int(4 * u)))
    if run:
        d.arc([cx - r, cy - r, cx + r, cy + r], -90, -90 + 360 * cd["frac"], fill=CHALK + (255,), width=max(2, int(5 * u)))
        halo_text(lay, (cx, cy), str(cd["n"]), font(int(38 * u), 700), CHALK, 1.0, anchor="mm")
    else:
        bw, bh = int(7 * u), int(24 * u)
        for dx in (-int(8 * u), int(8 * u)): d.rectangle([cx + dx - bw // 2, cy - bh // 2, cx + dx + bw // 2, cy + bh // 2], fill=GRAPHITE + (230,))

def comp(src, dst):
    info = json.load(open(src + ".json")); t = info["t"]
    im = Image.open(src).convert("RGBA"); W, H = im.size; u = H / 720
    lay = Image.new("RGBA", im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    if t >= 540:   # end card
        a = min(1.0, (t - 540) / 0.6); bg = Image.new("RGBA", im.size, (18, 19, 22, int(255 * a))); im = Image.alpha_composite(im, bg)
        halo_text(lay, (W // 2, int(H * 0.40)), END_CARD[0], font(int(28 * u), 600), CHALK, a)
        halo_text(lay, (W // 2, int(H * 0.50)), END_CARD[1], font(int(28 * u), 600), CHALK, a)
        halo_text(lay, (W // 2, int(H * 0.66)), "Possibility Lab · sources in the description", font(int(20 * u), 500), GRAPHITE, a)
        return Image.alpha_composite(im, lay).convert("RGB").save(dst, quality=92)
    badge(d, lay, info["cd"], t, W, H)
    for a, b, text in COPY:
        al = fade(t, a, b)
        if al > 0: halo_text(lay, (W // 2, int(H * 0.11)), text, font(int(40 * u), 650), CHALK, al)
    # coin bracket: the figure's height against the coin's width (shot 9, while the number is read)
    al = fade(t, 96.5, 104.5)
    if al > 0:
        (lx, ly, _), (rx, ry, _) = info["coinL"], info["coinR"]; yb = max(ly, ry) + 18 * u; c = MAGENTA + (int(255 * al),)
        d.line([lx, yb, rx, yb], fill=c, width=int(3 * u)); d.line([lx, yb - 8 * u, lx, yb + 8 * u], fill=c, width=int(3 * u)); d.line([rx, yb - 8 * u, rx, yb + 8 * u], fill=c, width=int(3 * u))
        (fx, ft, _), (_, fb, _) = info["figTop"], info["figFoot"]; xb = fx + (fb - ft) * 0.36
        d.line([xb, ft, xb, fb], fill=c, width=int(3 * u)); d.line([xb - 8 * u, ft, xb + 8 * u, ft], fill=c, width=int(3 * u)); d.line([xb - 8 * u, fb, xb + 8 * u, fb], fill=c, width=int(3 * u))
    # blood-cell inset (shot 27): a red blood cell (about 7.5 um) beside the figure's outline (4.6 um), same scale
    al = fade(t, 396.5, 409.5)
    if al > 0:
        x0, y0, hh = int(W * 0.66), int(H * 0.30), int(H * 0.36); c = CHALK + (int(255 * al),)
        d.rounded_rectangle([x0 - 30 * u, y0 - 30 * u, x0 + hh * 1.9, y0 + hh + 50 * u], radius=int(14 * u), fill=(18, 19, 22, int(170 * al)))
        dia = hh * 7.5 / 4.6 * 0.6; fh = hh * 0.6; base = y0 + hh
        d.ellipse([x0, base - dia, x0 + dia, base], outline=c, width=int(3 * u)); d.ellipse([x0 + dia * 0.3, base - dia * 0.7, x0 + dia * 0.7, base - dia * 0.3], outline=c, width=int(2 * u))
        fx = x0 + dia + 40 * u; d.ellipse([fx, base - fh, fx + fh * 0.32, base - fh * 0.68], outline=c, width=int(3 * u)); d.rounded_rectangle([fx - fh * 0.02, base - fh * 0.68, fx + fh * 0.34, base], radius=int(10 * u), outline=c, width=int(3 * u))
        halo_text(lay, (x0 + dia / 2, base + 12 * u), "blood cell", font(int(20 * u), 600), CHALK, al)
        halo_text(lay, (fx + fh * 0.16, base + 12 * u), "you", font(int(20 * u), 600), CHALK, al)
    # 'You' marker through the pull-back
    al = fade(t, 472, 532, 1.0)
    if al > 0 and info["figMid"][2]:
        x, y, _ = info["figMid"]
        if 0 < x < W and 0 < y < H:
            c = MAGENTA + (int(255 * al),); rr = 14 * u; d.ellipse([x - rr, y - rr, x + rr, y + rr], outline=c, width=int(3 * u))
            d.line([x + rr * 0.7, y - rr * 0.7, x + 44 * u, y - 44 * u], fill=c, width=int(3 * u)); halo_text(lay, (x + 50 * u, y - 50 * u), "You", font(int(26 * u), 700), MAGENTA, al, anchor="ld")
    # the route across the floor (shot 33)
    al = fade(t, 526, 539.5, 1.0)
    if al > 0:
        (ax, ay, a1), (bx, by, b1) = info["chairFoot"], info["key"]
        if a1 and b1:
            n = 40
            for i in range(0, n, 2):
                p0 = (ax + (bx - ax) * i / n, ay + (by - ay) * i / n); p1 = (ax + (bx - ax) * (i + 1) / n, ay + (by - ay) * (i + 1) / n)
                d.line([p0, p1], fill=CHALK + (int(255 * al),), width=int(4 * u))
    Image.alpha_composite(im, lay).convert("RGB").save(dst, quality=92)

if __name__ == "__main__":
    src, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True)
    fs = sorted(f for f in os.listdir(src) if f.endswith(".jpg"))
    for f in fs:
        o = os.path.join(out, f)
        if not os.path.exists(o): comp(os.path.join(src, f), o)
    print("comp", len(fs))
