"""PL long film finish for one range of frames: upscale the Cycles frames (2560x1440) to 3840x2160, then draw the
overlays with ../comp.py. Frames from 540 s on are the end card, drawn over the last rendered frame.
Usage: python finish.py EXP PNG_DIR OUT_DIR I0 I1"""
import json, os, sys, tempfile
from PIL import Image, ImageFilter
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")); import comp
EXP, SRC, OUT, I0, I1 = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5])
W4, H4, LAST = 3840, 2160, 16199; os.makedirs(OUT, exist_ok=True)
M = json.load(open(f"{EXP}/manifest.json")); BL, k = M["block"], 3840 / M["W"]
F = {}
for b in range(I0 // BL, (I1 - 1) // BL + 1):
    for f in json.load(open(f"{EXP}/frames/B{b:03d}.json")): F[f["i"]] = f
tmp = tempfile.mkdtemp()
for i in range(I0, I1):
    dst = f"{OUT}/{i:05d}.jpg"
    if os.path.exists(dst): continue
    src = f"{SRC}/{min(i, LAST):05d}.png"
    if not os.path.exists(src): print("missing", src, flush=True); continue
    f = F[i]; info = {kk: f[kk] for kk in ("t", "cd", "shot")}
    for kk in ("figTop", "figMid", "figFoot", "coinL", "coinR", "key", "chairFoot"): info[kk] = [f[kk][0] * k, f[kk][1] * k, f[kk][2]]
    im = Image.open(src).convert("RGB").resize((W4, H4), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=2, percent=35, threshold=0))
    p = f"{tmp}/{i:05d}.png"; im.save(p, compress_level=1); json.dump(info, open(p + ".json", "w"))
    comp.comp(p, dst); os.remove(p); os.remove(p + ".json")
print("finished", I0, I1, flush=True)
