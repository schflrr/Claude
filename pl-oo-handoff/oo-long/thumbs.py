"""One More Orbit black-hole episode thumbnails, in the series style (big white title over a dark scene, our pilot in silhouette):
our cockpit render (work/cockpit, frame 300) in front of the owner's black-hole illustration (art/thumb_bh.png).
Writes ../oo-thumbnails/too-late-9x16.jpg (941x1672, like the others) and too-late-16x9.jpg (1920x1080). Usage: python thumbs.py [TITLE]"""
import os, sys, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance
HERE = os.path.dirname(os.path.abspath(__file__)); os.chdir(HERE)
TITLE = sys.argv[1] if len(sys.argv) > 1 else "TOO LATE?"
def font(sz):
    f = ImageFont.truetype("../fonts/Figtree-VF.ttf", sz); f.set_variation_by_axes([900]); return f
def scene(W, H, ck_scale, ck_x, ck_y, bh_scale, bh_y):
    bh = Image.open("art/thumb_bh.png").convert("RGB"); bw = int(W * bh_scale); bh = bh.resize((bw, int(bw * 9 / 16)), Image.LANCZOS)
    bg = Image.new("RGB", (W, H), (3, 3, 10)); bg.paste(bh, ((W - bw) // 2, int(H * bh_y - bh.size[1] / 2)))
    ck = Image.open("work/cockpit/00300.png").convert("RGBA"); cw = int(W * ck_scale); ck = ck.resize((cw, int(cw * 9 / 16)), Image.LANCZOS)
    ck = ImageEnhance.Brightness(ck).enhance(0.55)                                    # the cabin reads as a silhouette against the light
    bg = bg.convert("RGBA"); bg.alpha_composite(ck, (int(W / 2 - cw * ck_x), int(H - ck.size[1] * ck_y))); return bg
def title(img, text, y, size, squeeze=0.86):
    W, H = img.size; f = font(size); l, t, r, b = f.getbbox(text); tw, th = r - l, b - t
    lay = Image.new("RGBA", (tw + 40, th + 40), (0, 0, 0, 0)); ImageDraw.Draw(lay).text((20 - l, 20 - t), text, font=f, fill=(255, 255, 255, 255))
    lay = lay.resize((int(lay.size[0] * squeeze), lay.size[1]), Image.LANCZOS)   # condensed, like the series titles
    while lay.size[0] > W * 0.9: lay = lay.resize((int(lay.size[0] * 0.95), int(lay.size[1] * 0.95)), Image.LANCZOS)
    sh = Image.new("RGBA", lay.size, (0, 0, 0, 0)); sh.putalpha(lay.getchannel("A").filter(ImageFilter.GaussianBlur(14)).point(lambda v: v * 0.8))
    x = (W - lay.size[0]) // 2; img.alpha_composite(sh, (x, int(y) + 6)); img.alpha_composite(lay, (x, int(y)))
os.makedirs("../oo-thumbnails", exist_ok=True); slug = TITLE.lower().replace("?", "").replace(" ", "-")
v = scene(941, 1672, ck_scale=3.3, ck_x=0.46, ck_y=1.0, bh_scale=2.6, bh_y=0.40); title(v, TITLE, 110, 230)
v.convert("RGB").save(f"../oo-thumbnails/{slug}-9x16.jpg", quality=92)
h = scene(1920, 1080, ck_scale=1.12, ck_x=0.5, ck_y=0.96, bh_scale=0.95, bh_y=0.40); title(h, TITLE, 40, 210)
h.convert("RGB").save(f"../oo-thumbnails/{slug}-16x9.jpg", quality=92); print("ok", slug)
