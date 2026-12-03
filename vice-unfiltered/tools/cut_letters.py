#!/usr/bin/env python3
"""Cut every letter out of the owner's A-Z caption sheet (assets/fonts/letters/REFERENCE_caption_font_AZ.webp)
into transparent PNGs, with the sheet's red outer glow removed (owner: white letters, thick black outline, no glow).
Writes assets/fonts/letters/<A..Z>.png and metrics.json (baseline offsets). Run once; subtitle.py uses the result."""
import json, os
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIR = os.path.join(ROOT, "assets/fonts/letters")
ROWS = ["ABCDEFGHI", "JKLMNOPQR", "STUVWXYZ"]

im = np.asarray(Image.open(os.path.join(DIR, "REFERENCE_caption_font_AZ.webp")).convert("RGB")).astype(int)
R, G, B = im[..., 0], im[..., 1], im[..., 2]
white = (R > 150) & (G > 150) & (B > 150) & (np.abs(R - B) < 50)
red = (R > 35) & (R > 2.2 * np.maximum(G, B) + 18)
# white letter bodies: big white components below the title area
lab, n = ndimage.label(white)
objs = ndimage.find_objects(lab)
bodies = [(i + 1, s) for i, s in enumerate(objs) if s[0].start > 300 and (lab[s] == i + 1).sum() > 1500]
# group into the 3 rows by vertical centre, then left-to-right
bodies.sort(key=lambda b: (b[1][0].start + b[1][0].stop) / 2)
rows, cur = [], [bodies[0]]
for b in bodies[1:]:
    if abs((b[1][0].start + b[1][0].stop) / 2 - (cur[-1][1][0].start + cur[-1][1][0].stop) / 2) < 80: cur.append(b)
    else: rows.append(cur); cur = [b]
rows.append(cur)
assert [len(r) for r in rows] == [9, 9, 8], [len(r) for r in rows]
metrics = {}
nonred = ~red
allb = np.isin(lab, [b[0] for b in bodies])
_, (iy, ix) = ndimage.distance_transform_edt(~allb, return_indices=True)
owner = np.where(allb, lab, lab[iy, ix])  # each pixel belongs to its nearest letter body (no neighbour slivers)
for row, letters in zip(rows, ROWS):
    row.sort(key=lambda b: b[1][1].start)
    base = int(np.median([b[1][0].stop for b in row]))
    cap = int(np.median([b[1][0].stop - b[1][0].start for b in row]))
    for (idx, s), ch in zip(row, letters):
        body = lab == idx
        near = ndimage.binary_dilation(body, iterations=30)
        comp, _ = ndimage.label(nonred & near)
        keep = np.isin(comp, np.unique(comp[body])) & (owner == idx)
        kl, _ = ndimage.label(keep); keep = np.isin(kl, np.unique(kl[body]))
        keep = ndimage.binary_fill_holes(keep) if ch not in "ABDOPQR" else keep  # counters stay see-through
        ys, xs = np.where(keep); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        lum = (0.3 * R + 0.59 * G + 0.11 * B)[y0:y1, x0:x1].clip(0, 255).astype(np.uint8)
        a = Image.fromarray((keep[y0:y1, x0:x1] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))
        L = Image.fromarray(lum)
        out = Image.merge("RGBA", (L, L, L, a))
        out.save(os.path.join(DIR, f"{ch}.png"))
        wb = np.where(body[y0:y1, x0:x1]); 
        metrics[ch] = {"w": int(x1 - x0), "h": int(y1 - y0), "base": int(base - y0), "cap": cap,
                       "body_x0": int(wb[1].min()), "body_x1": int(wb[1].max() + 1), "sx0": int(x0), "sx1": int(x1)}
gaps = []
for letters in ROWS:
    gaps += [metrics[b]["sx0"] - metrics[a]["sx1"] for a, b in zip(letters, letters[1:])]
metrics["_gap"] = int(np.median(gaps)); metrics["_cap"] = cap
json.dump(metrics, open(os.path.join(DIR, "metrics.json"), "w"), indent=1)
print("cut", len(metrics), "letters; cap height", cap)
