import sys, os, math, json, collections
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter
sys.path.insert(0, os.path.dirname(__file__))
from reframe import view, grade, W, H
from edit import *
SRC = "src/14576_BH_Plunge_Rectilinear_4096x2048_60.mp4"; OUT = "work/frames"; os.makedirs(OUT, exist_ok=True)
FONT = "/home/user/arzateruben22/claude/films/channels/space/fonts/Lexend-VF.ttf"
def font(sz, wt):
    f = ImageFont.truetype(FONT, sz)
    try: f.set_variation_by_axes([wt])
    except Exception: pass
    return f
F_MAIN, F_CHIP, F_CRED = font(66, 560), font(38, 500), font(28, 400)
ICE = (236, 242, 255)
def alpha_in(t, a, b, r=0.25): return sm(a - 0.001, a + r, t) * (1 - sm(b - r, b + 0.001, t))
def text_layer(t):
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    for a, b, s in COPY:
        al = alpha_in(t, a, b)
        if al <= 0.003: continue
        sh = Image.new("RGBA", (W, H), (0, 0, 0, 0)); sd = ImageDraw.Draw(sh)
        sd.multiline_text((W / 2, 360), s, font=F_MAIN, anchor="mm", align="center", spacing=14, fill=(6, 6, 18, int(210 * al)), stroke_width=10, stroke_fill=(6, 6, 18, int(210 * al)))
        lay.alpha_composite(sh.filter(ImageFilter.GaussianBlur(14)))
        d.multiline_text((W / 2, 360), s, font=F_MAIN, anchor="mm", align="center", spacing=14, fill=ICE + (int(255 * al),))
    for a, b, s in CHIPS:
        al = alpha_in(t, a, b, 0.2)
        if al <= 0.003: continue
        x0, y0 = 72, 170; tw = d.textlength(s, font=F_CHIP)
        d.rounded_rectangle([x0, y0, x0 + tw + 56, y0 + 66], radius=33, fill=(40, 32, 96, int(220 * al)), outline=(150, 132, 214, int(255 * al)), width=2)
        d.text((x0 + 28, y0 + 33), s, font=F_CHIP, anchor="lm", fill=ICE + (int(255 * al),))
    if t >= 38.4:
        al = sm(38.4, 39.0, t)
        d.multiline_text((W / 2, 1060), "Simulation: NASA's Goddard Space Flight Center /\nJ. Schnittman and B. Powell. Colors changed.", font=F_CRED, anchor="mm", align="center", spacing=8, fill=(170, 176, 205, int(230 * al)))
    return lay
# ---------- receiver (distant observer): illustrative ----------
rng = np.random.default_rng(7)
STARS = [(rng.uniform(0, W), rng.uniform(0, H * 0.8), rng.uniform(0.6, 2.4), rng.uniform(0.25, 1.0)) for _ in range(650)]
def receiver_base(bh_thumb):
    S = 2; im = Image.new("RGB", (W * S, H * S)); d = ImageDraw.Draw(im)
    for y in range(0, H * S, 4):
        u = y / (H * S); c = (int(4 + 14 * u), int(4 + 10 * u), int(16 + 34 * u)); d.rectangle([0, y, W * S, y + 4], fill=c)
    for x, y, r, b in STARS:
        c = tuple(int(v * b) for v in (215, 222, 255)); d.ellipse([x * S - r, y * S - r, x * S + r, y * S + r], fill=c)
    # ground + dish silhouette (graphite, a lilac rim from the sky)
    d.polygon([(0, 1560 * S), (W * S, 1500 * S), (W * S, H * S), (0, H * S)], fill=(8, 8, 14))
    cx, cy = 300 * S, 1330 * S
    d.rectangle([cx - 14 * S, cy, cx + 14 * S, 1560 * S], fill=(16, 16, 24))
    d.polygon([(cx - 70 * S, 1560 * S), (cx + 70 * S, 1560 * S), (cx + 20 * S, 1480 * S), (cx - 20 * S, 1480 * S)], fill=(14, 14, 22))
    dish = Image.new("RGBA", (600 * S, 600 * S), (0, 0, 0, 0)); dd = ImageDraw.Draw(dish)
    dd.ellipse([60 * S, 210 * S, 540 * S, 390 * S], fill=(18, 18, 28, 255), outline=(150, 132, 214, 255), width=3 * S)   # the dish face, seen edge-on-ish
    dd.ellipse([110 * S, 236 * S, 490 * S, 364 * S], fill=(24, 24, 36, 255))
    dd.line([(300 * S, 300 * S), (300 * S, 120 * S)], fill=(36, 36, 52, 255), width=5 * S)                              # feed arm
    dd.ellipse([288 * S, 108 * S, 312 * S, 132 * S], fill=(60, 56, 90, 255))
    dish = dish.rotate(32, resample=Image.BICUBIC)
    im.paste(dish, (cx - 300 * S, cy - 360 * S), dish)
    im = im.resize((W, H), Image.LANCZOS)
    if bh_thumb is not None:
        th = Image.fromarray(bh_thumb).resize((150, 150), Image.LANCZOS)
        m = Image.new("L", (150, 150), 0); ImageDraw.Draw(m).ellipse([4, 4, 146, 146], fill=255); m = m.filter(ImageFilter.GaussianBlur(10))
        im.paste(th, (650, 520), m)
    return np.asarray(im).astype(np.float32)
SHIP = (725.0, 548.0)
PULSES = [(20.95, 1.0), (21.85, 0.62), (23.0, 0.36), (24.6, 0.17)]   # arrivals: fainter and further apart
def receiver(t, base):
    f = base.copy(); yy, xx = np.mgrid[0:H, 0:W]
    if t < 37.62:
        lvl = 1.0
        for p, a in PULSES:
            if t >= p: lvl = a
        lvl = lvl * (1 - 0.5 * sm(24.6, 25.8, t))
        r2 = (xx - SHIP[0]) ** 2 + (yy - SHIP[1]) ** 2
        f += (np.exp(-r2 / (2 * 4.0 ** 2)) * 255 * lvl + np.exp(-r2 / (2 * 16.0 ** 2)) * 90 * lvl)[..., None] * np.array([0.92, 0.95, 1.0])
        for p, a in PULSES:
            age = t - p
            if 0 <= age < 1.3:
                rad = 20 + age * 260; rr = np.sqrt(r2)
                ring = np.exp(-((rr - rad) / 5.0) ** 2) * a * (1 - age / 1.3) * 160
                f += ring[..., None] * np.array([0.70, 0.62, 1.0])
    return np.clip(f, 0, 255).astype(np.uint8)
# ---------- main ----------
def main():
    need = collections.defaultdict(list); rec = []
    for i in range(N):
        t = i / FPS; s = sky(t)
        if s is None: rec.append(i)
        else: need[int(round(s[0] * 60))].append((i, s))
    cap = cv2.VideoCapture(SRC); idx = 0; thumb = None; done = 0
    last = max(need)
    while idx <= last:
        ok, fr = cap.read()
        if not ok: break
        if idx == 180:
            eq = cv2.cvtColor(fr, cv2.COLOR_BGR2RGB); thumb = grade(view(eq, 0, -12, 0, 22, 300, 300))
        if idx in need:
            eq = cv2.cvtColor(fr, cv2.COLOR_BGR2RGB)
            for i, (sim, yaw, pitch, roll, vfov) in need[idx]:
                t = i / FPS
                img = Image.fromarray(grade(view(eq, yaw, pitch, roll, vfov))).convert("RGBA")
                cp = f"work/cockpit/{i:05d}.png"
                if os.path.exists(cp): img.alpha_composite(Image.open(cp).convert("RGBA"))
                img.alpha_composite(text_layer(t)); img.convert("RGB").save(f"{OUT}/{i:05d}.jpg", quality=94); done += 1
        idx += 1
    base = receiver_base(thumb)
    for i in rec:
        t = i / FPS; img = Image.fromarray(receiver(t, base)).convert("RGBA"); img.alpha_composite(text_layer(t))
        img.convert("RGB").save(f"{OUT}/{i:05d}.jpg", quality=94)
    print("frames", done + len(rec), "of", N)
if __name__ == "__main__":
    if len(sys.argv) > 1:      # stills: comp.py t1 t2 ...
        cap = cv2.VideoCapture(SRC); tiles = []
        for tt in map(float, sys.argv[1:]):
            s = sky(tt); i = int(round(tt * FPS))
            if s is None:
                cap.set(cv2.CAP_PROP_POS_FRAMES, 180); ok, fr = cap.read(); th = grade(view(cv2.cvtColor(fr, cv2.COLOR_BGR2RGB), 0, -12, 0, 22, 300, 300)); img = Image.fromarray(receiver(tt, receiver_base(th))).convert("RGBA")
            else:
                cap.set(cv2.CAP_PROP_POS_FRAMES, int(round(s[0] * 60))); ok, fr = cap.read()
                img = Image.fromarray(grade(view(cv2.cvtColor(fr, cv2.COLOR_BGR2RGB), *s[1:]))).convert("RGBA")
                cp = f"work/cockpit/{i:05d}.png"
                if os.path.exists(cp): img.alpha_composite(Image.open(cp).convert("RGBA"))
            img.alpha_composite(text_layer(tt)); tiles.append(img.convert("RGB").resize((360, 640)))
        c = Image.new("RGB", (360 * len(tiles), 640)); [c.paste(im, (k * 360, 0)) for k, im in enumerate(tiles)]; c.save("work/stills.jpg")
    else: main()
