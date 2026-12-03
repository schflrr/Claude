#!/usr/bin/env python3
"""Cut numbers, punctuation/symbols and graphics out of the owner's "Complete Typography & Symbol Pack"
(assets/fonts/letters/REFERENCE_symbol_pack.png). Glyph bodies are taken from the pack; the black outline and the
3D drop are rebuilt to match the A-Z letters exactly (outline 6 px, drop 8 px right / 11 px down at cap 171),
because in the pack the outline and the dark panel are the same black. Adds them to letters/metrics.json.
Graphics (arrows, circles, bursts, !!!, ??, ?!, shout lines) go to assets/fonts/graphics/ with a rebuilt outline."""
import json, os
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
L = os.path.join(ROOT, "assets/fonts/letters"); G = os.path.join(ROOT, "assets/fonts/graphics")
os.makedirs(G, exist_ok=True)
src = np.asarray(Image.open(os.path.join(L, "REFERENCE_symbol_pack.png")).convert("RGB")).astype(float)
m = json.load(open(os.path.join(L, "metrics.json"))); CAP = m["_cap"]
R_OUT, EXT = 6, (8, 11)


def groups(mask, gap):
    lab, n = ndimage.label(mask)
    boxes = sorted([s for s in ndimage.find_objects(lab) if s is not None and (s[0].stop - s[0].start) * (s[1].stop - s[1].start) > 12],
                   key=lambda s: s[1].start)
    out = []
    for s in boxes:
        if out and s[1].start <= out[-1][3] + gap:
            g = out[-1]; out[-1] = [min(g[0], s[0].start), max(g[1], s[0].stop), min(g[2], s[1].start), max(g[3], s[1].stop)]
        else:
            out.append([s[0].start, s[0].stop, s[1].start, s[1].stop])
    return out


def glyph(region, box, k, base_y):
    x0, y0 = region[0], region[1]
    t, b, l, r = box
    pad = 4
    crop = src[y0 + t - pad:y0 + b + pad, x0 + l - pad:x0 + r + pad]
    lum = crop.mean(axis=2); sat = crop.max(axis=2) - crop.min(axis=2)
    soft = np.clip((lum - 90) / 120, 0, 1) * (sat < 60)
    im = Image.fromarray((soft * 255).astype(np.uint8))
    W, H = round(im.width * k), round(im.height * k)
    body = im.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(k * 0.35))
    body = body.point(lambda v: int(np.clip((v - 100) * 255 / 60, 0, 255)))  # re-crisp the upscaled edges
    P = R_OUT + max(EXT) + 2
    canvas = Image.new("L", (W + 2 * P, H + 2 * P), 0); canvas.paste(body, (P, P))
    edge = canvas.point(lambda v: 255 if v > 127 else 0).filter(ImageFilter.MaxFilter(2 * R_OUT + 1))
    sil = Image.new("L", canvas.size, 0); n = max(EXT)
    for i in range(n + 1):
        sil.paste(255, (round(EXT[0] * i / n), round(EXT[1] * i / n)), edge)
    sil = sil.filter(ImageFilter.GaussianBlur(0.6))
    rgba = Image.merge("RGBA", (canvas, canvas, canvas, Image.fromarray(np.maximum(np.asarray(sil), np.asarray(canvas)))))
    bb = rgba.getbbox(); rgba = rgba.crop(bb)
    base = (P + (base_y - (t - pad)) * k) - bb[1]
    bx = np.where(np.asarray(canvas.crop(bb)) > 127)[1]
    return rgba, base, int(bx.min()), int(bx.max() + 1)


def cut_row(region, chars, scale_ref, ref_h_frac, base_from, gap=3):
    x0, y0, x1, y1 = region
    sub = src[y0:y1, x0:x1]; lum = sub.mean(axis=2); sat = sub.max(axis=2) - sub.min(axis=2)
    gs = groups((lum > 150) & (sat < 60), gap)
    if len(gs) != len(chars):
        raise SystemExit(f"{region}: found {len(gs)} glyphs, expected {len(chars)} ({chars})")
    byc = dict(zip(chars, gs))
    h = byc[scale_ref][1] - byc[scale_ref][0]; k = CAP * ref_h_frac / h
    base_y = byc[base_from][1]
    for ch, box in zip(chars, gs):
        im, base, bx0, bx1 = glyph(region, box, k, base_y)
        fn = f"sym_{ord(ch)}.png"; im.save(os.path.join(L, fn))
        m[ch] = {"file": fn, "w": im.width, "h": im.height, "base": round(base), "cap": CAP, "body_x0": bx0, "body_x1": bx1}
    return k


k = cut_row((40, 495, 745, 615), "0123456789", "1", 1.0, "1")
cut_row((780, 497, 1510, 562), "!?.,'\"::-_()[]{}/\\", "!", 1.0, "!", gap=2)
cut_row((780, 562, 1510, 616), "@#$%^&*+=<>~", "#", 0.95, "#", gap=2)
# the pack shows two semicolons; keep the second as ';' and rebuild ':' is not possible -> drop the first
m[";"] = m.pop(":"); os.replace(os.path.join(L, m[";"]["file"]), os.path.join(L, f"sym_{ord(';')}.png")); m[";"]["file"] = f"sym_{ord(';')}.png"
m["’"] = m["'"]
json.dump(m, open(os.path.join(L, "metrics.json"), "w"), indent=1)

# graphics row: fixed column boxes (the four arrows overlap horizontally), biggest shape(s) in each box
y0, y1 = 893, 1000
cols = [(28, 142), (142, 262), (262, 383), (383, 500), (516, 635), (647, 759), (773, 901), (909, 1031),
        (1050, 1156), (1175, 1280), (1297, 1387), (1395, 1506)]
names = ["arrow_red", "arrow_yellow", "arrow_pink", "arrow_yellow_straight", "ring_red", "ring_yellow",
         "burst_white", "burst_yellow", "marks_excl", "marks_q", "marks_qexcl", "lines_yellow"]
for nm, (a0, a1) in zip(names, cols):
    top = 884 if a0 > 510 else y0
    crop = src[top:y1, a0:a1]; mask = crop.max(axis=2) > 115
    lab, n = ndimage.label(ndimage.binary_closing(mask, iterations=2))
    sizes = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1))
    keep = np.isin(lab, [i + 1 for i, v in enumerate(sizes) if v >= 0.15 * sizes.max()])
    keep = ndimage.binary_dilation(keep, iterations=3)
    a = np.clip((crop.max(axis=2) - 70) / 60, 0, 1) * keep
    if not nm.startswith("ring"):  # the pack's black outline sits inside the white sticker edge: keep it opaque
        a = np.maximum(a, ndimage.binary_fill_holes(a > 0.5) * 1.0)
    rgb = Image.fromarray(crop.astype(np.uint8)); al = Image.fromarray((a * 255).astype(np.uint8))
    im = Image.merge("RGBA", (*rgb.split(), al)); K = 2.2
    pad = 10; big = Image.new("RGBA", (im.width + 2 * pad, im.height + 2 * pad), (0, 0, 0, 0)); big.paste(im, (pad, pad))
    im = big.resize((round(big.width * K), round(big.height * K)), Image.LANCZOS)
    solid = im.getchannel("A").point(lambda v: 255 if v > 140 else 0)
    edge = solid.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(0.8))
    out = Image.merge("RGBA", (*[Image.new("L", im.size, 8)] * 3, edge)); out.alpha_composite(im)
    out.crop(out.getbbox()).save(os.path.join(G, nm + ".png"))
print("digits scale", round(k, 2), "glyphs now", len([c for c in m if not c.startswith("_")]))
