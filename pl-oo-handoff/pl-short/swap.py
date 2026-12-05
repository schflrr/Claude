"""Swap the two ChatGPT plates into the PL frames: the water bead (30.6-33.6 s) and the fibre ridge (35.0-37.0 s)."""
import json, shutil
from PIL import Image
W, H, FPS = 1080, 1920, 30
def sm(a, b, x): u = min(1, max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u)
def plate(path, z, fx, fy, ax=0.5, ay=0.5):
    im = Image.open(path).convert("RGB"); s = H / im.height * z; cw, ch = W / s, H / s
    x0 = min(max(0, fx - cw * ax), im.width - cw); y0 = min(max(0, fy - ch * ay), im.height - ch)
    return im.crop((round(x0), round(y0), round(x0 + cw), round(y0 + ch))).resize((W, H), Image.LANCZOS)
def write(i, img, src_i):
    img.save(f"work/frames/{i:05d}.jpg", quality=94)
    info = json.load(open(f"work/frames_3d/{src_i:05d}.jpg.json")); info.pop("figMid", None); info.pop("micro", None)
    json.dump(info, open(f"work/frames/{i:05d}.jpg.json", "w"))
for i in range(round(30.6 * FPS), round(33.6 * FPS)):           # the bead: track sideways, closing in until its curve fills the frame
    t = i / FPS; u = sm(30.6, 33.6, t)
    write(i, plate("gpt/drop.png", 1.0 + 0.22 * u, 380 + 200 * u, 700, 0.5, 0.5), i)
for i in range(round(35.0 * FPS), round(37.0 * FPS)):           # the ridge: a slow push toward the figure at its foot
    t = i / FPS; u = sm(35.0, 36.6, t)
    write(i, plate("gpt/fibre.png", 1.0 + 0.10 * u, 560 + 120 * u, 820, 0.5, 0.5), i)
# hard cut from the plate into the 3D pull back (a dissolve doubled the figure)
print("ok")
