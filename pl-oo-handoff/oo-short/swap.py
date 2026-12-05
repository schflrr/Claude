"""Swap the two ChatGPT plates into the finished OO frames: the radio close-up (shot I) and the distant receiver (shots F and J)."""
import numpy as np, sys
from PIL import Image, ImageFilter, ImageDraw
sys.argv = [sys.argv[0]]
import comp
from comp import text_layer, W, H, PULSES, SHIP
FPS = 30
def sm(a, b, x): u = min(1, max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u)
def cover(path, cx_keep):
    im = Image.open(path).convert("RGB"); s = H / im.height; im = im.resize((round(im.width * s), H), Image.LANCZOS)
    x0 = int(min(max(0, cx_keep * s - W / 2), im.width - W)); return im, s, x0
# ---- receiver plate
dish, ds, dx0 = cover("gpt/dish.png", 540 / 1.25)
dish = dish.crop((dx0, 0, dx0 + W, H))
th = Image.open("work/frames/00200.jpg")   # a graded approach frame for the black-hole thumb
# use the same thumb the old receiver used: take it from the existing J frame region
old = Image.open("work/frames/01200.jpg"); thumb = old.crop((650, 520, 800, 670))
base = dish.copy(); m = Image.new("L", (150, 150), 0); ImageDraw.Draw(m).ellipse([4, 4, 146, 146], fill=255); m = m.filter(ImageFilter.GaussianBlur(10))
base.paste(thumb, (650, 520), m); BASE = np.asarray(base).astype(np.float32)
def receiver(t):
    f = BASE.copy(); yy, xx = np.mgrid[0:H, 0:W]
    if t < 37.62:
        lvl = 1.0
        for p, a in PULSES:
            if t >= p: lvl = a
        lvl *= 1 - 0.5 * sm(24.6, 25.8, t); r2 = (xx - SHIP[0]) ** 2 + (yy - SHIP[1]) ** 2
        f += (np.exp(-r2 / (2 * 4.0 ** 2)) * 255 * lvl + np.exp(-r2 / (2 * 16.0 ** 2)) * 90 * lvl)[..., None] * np.array([0.92, 0.95, 1.0])
        for p, a in PULSES:
            age = t - p
            if 0 <= age < 1.3:
                rr = np.sqrt(r2); ring = np.exp(-((rr - (20 + age * 260)) / 5.0) ** 2) * a * (1 - age / 1.3) * 160
                f += ring[..., None] * np.array([0.70, 0.62, 1.0])
    return Image.fromarray(np.clip(f, 0, 255).astype(np.uint8))
# ---- radio plate: slow push toward the button; the indicator light blinks on each key press
rad = Image.open("gpt/radio.png").convert("RGB"); RW, RH = rad.size
a = np.asarray(rad).astype(int); sub = a[500:760, 860:1024]; score = sub[..., 1] + sub[..., 2] - sub[..., 0]
LED = (952, 625); BTN = (640, 870)
PRESS = [34.55, 35.45, 36.35]
def radio(t):
    u = sm(34.05, 37.62, t); z = 1.0 + 0.07 * u
    s = H / RH * z; fx, fy = BTN
    cw, ch = W / s, H / s; x0 = min(max(0, fx - cw * 0.42), RW - cw); y0 = min(max(0, fy - ch * 0.5), RH - ch)
    im = rad.crop((round(x0), round(y0), round(x0 + cw), round(y0 + ch))).resize((W, H), Image.LANCZOS)
    on = max([1 - abs(t - p - 0.12) / 0.14 for p in PRESS if abs(t - p - 0.12) < 0.14] + [0])
    if on > 0:
        lx, ly = (LED[0] - x0) * s, (LED[1] - y0) * s
        g = Image.new("RGB", (W, H), (0, 0, 0)); d = ImageDraw.Draw(g)
        for r, c in [(40, (20, 90, 80)), (16, (90, 230, 210)), (8, (200, 255, 245))]: d.ellipse((lx - r, ly - r, lx + r, ly + r), fill=c)
        g = g.filter(ImageFilter.GaussianBlur(6)); im = Image.fromarray(np.clip(np.asarray(im).astype(int) + (np.asarray(g) * on).astype(int), 0, 255).astype(np.uint8))
    return im
if __name__ == "__main__":
    print("LED", LED)
    ranges = [(round(20.60 * FPS), round(25.85 * FPS), receiver), (round(34.05 * FPS), round(37.62 * FPS), radio), (round(37.62 * FPS), 1260, receiver)]
    only = [float(x) for x in __import__("os").environ.get("STILLS", "").split()] 
    for i0, i1, fn in ranges:
        for i in range(i0, i1):
            t = i / FPS
            if only and not any(abs(t - o) < 0.5 / FPS for o in only): continue
            img = fn(t).convert("RGBA"); img.alpha_composite(text_layer(t)); img.convert("RGB").save(f"work/frames2/{i:05d}.jpg", quality=94)
    print("ok")
