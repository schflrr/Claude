"""finish.py SRC i0 i1: upscale Blender frames, add the Short's overlays (pl10 comp), write bout/*.jpg"""
import sys, os, shutil
from PIL import Image
B = os.path.dirname(os.path.abspath(__file__)); PL = os.path.join(B, "../pl-short")
src, i0, i1 = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
os.makedirs(f"{B}/bfr", exist_ok=True); os.makedirs(f"{B}/bout", exist_ok=True)
sys.path.insert(0, PL); os.chdir(PL); import comp
n = 0
for i in range(i0, i1):
    p = f"{B}/{src}/{i:05d}.png"
    if not os.path.exists(p): continue
    f = f"{B}/bfr/{i:05d}.jpg"
    Image.open(p).convert("RGB").resize((1080, 1920), Image.LANCZOS).save(f, quality=95)
    shutil.copy(f"{PL}/work/frames_3d/{i:05d}.jpg.json", f + ".json")
    comp.comp(i, f, f"{B}/bout/{i:05d}.jpg"); n += 1
print("finished", n)
