"""OO long episode compositor (3840x2160, 30 fps).
pass 1  python comp.py sky      : decode each NASA source once, in order; reframe/blend/grade every frame that needs it -> work/sky/NNNNN.jpg
pass 2  python comp.py final    : sky (or drawn receiver / end card) + cockpit + words -> raw frames piped to ffmpeg -> work/video.mp4
stills  python comp.py stills t1 t2 ...  -> work/stills.jpg (quick check; decodes by seeking)"""
import sys, os, math, json, subprocess, collections
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); os.chdir(HERE); sys.path.insert(0, HERE)
from edit import *
W, H = 3840, 2160
SRC = {"P": "src/14576_BH_Plunge_Rectilinear_8192x4096_60.mp4", "F": "src/14576_BH_FlyBy_Rectilinear_8192x4096_60.mp4",
       "PZ": "src/14576_BH_Plunge_Zoom2b_4k60.mp4", "FZ": "src/14576_BH_FlyBy_Zoom2_3840x2160_60.mp4",
       "PI": "src/14576_BH_Plunge_Inset_900x480_60.mp4", "FI": "src/14576_BH_FlyBy_Inset_900x480_60.mp4"}
SIZE = {"P": (8192, 4096), "F": (8192, 4096), "PZ": (3840, 2160), "FZ": (3840, 2160), "PI": (900, 480), "FI": (900, 480)}
SKY = "work/sky"; os.makedirs(SKY, exist_ok=True)
# ---------- reframe: perspective view of NASA's equirectangular all-sky frame (x=0.5 forward, y=0.5 horizon) ----------
def maps(yaw, pitch, roll, vfov, w=W, h=H, ew=8192, eh=4096, lo=4):
    sw, sh = w // lo, h // lo; f = (sh / 2) / math.tan(math.radians(vfov) / 2)
    xs = (np.arange(sw) - sw / 2 + 0.5) / f; ys = (np.arange(sh) - sh / 2 + 0.5) / f
    X, Y = np.meshgrid(xs, -ys); d = np.stack([X, Y, np.ones_like(X)], -1); d /= np.linalg.norm(d, axis=-1, keepdims=True)
    cr, sr = math.cos(math.radians(roll)), math.sin(math.radians(roll)); cp, sp = math.cos(math.radians(pitch)), math.sin(math.radians(pitch))
    cy, sy = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
    Rz = np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]]); Rx = np.array([[1, 0, 0], [0, cp, sp], [0, -sp, cp]]); Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    d = d @ (Ry @ Rx @ Rz).T
    lon = np.arctan2(d[..., 0], d[..., 2]); lat = np.arcsin(np.clip(d[..., 1], -1, 1))
    yc = math.radians(yaw); lon = yc + np.mod(lon - yc + np.pi, 2 * np.pi) - np.pi          # continuous across the seam (remap wraps)
    mx = ((lon / (2 * np.pi) + 0.5) * ew - 0.5).astype(np.float32); my = ((0.5 - lat / np.pi) * eh - 0.5).astype(np.float32)
    return cv2.resize(mx, (w, h), interpolation=cv2.INTER_LINEAR), cv2.resize(my, (w, h), interpolation=cv2.INTER_LINEAR)
def view(eq, v):
    mx, my = maps(*v, ew=eq.shape[1], eh=eq.shape[0])
    return cv2.remap(eq, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_WRAP)
# ---------- series grade: NASA's orange disk -> indigo / lilac / pale ice; the stars stay near-neutral ----------
RAMP = np.array([[0, 0, 0], [22, 18, 58], [74, 58, 150], [150, 132, 214], [206, 214, 240], [246, 250, 255]], np.float32)
STOPS = np.array([0.0, 0.10, 0.28, 0.52, 0.78, 1.0])
LUT = np.stack([np.interp(np.linspace(0, 1, 256), STOPS, RAMP[:, c]) for c in range(3)], -1).astype(np.float32)
def grade(rgb, k=0.85):
    f = rgb.astype(np.float32)
    lum = 0.30 * f[..., 0] + 0.62 * f[..., 1] + 0.08 * f[..., 2]
    mx, mn = f.max(-1), f.min(-1); w = np.clip((mx - mn) / (mx + 1) * 1.6, 0, 1)[..., None] * k
    out = f * (1 - w) + LUT[np.clip(lum, 0, 255).astype(np.uint8)] * w
    out *= np.array([0.96, 0.98, 1.04], np.float32)
    return np.clip(out, 0, 255).astype(np.uint8)
def grade_inset(rgb):   # NASA's path diagrams: white lines -> pale ice, the red disk line -> lilac, frame lines dimmed
    f = rgb.astype(np.float32); red = np.clip((f[..., 0] - f[..., 1]) / 160, 0, 1)[..., None]
    out = f * (1 - red) * np.array([0.90, 0.94, 1.0]) + red * np.array([150, 132, 214]) * (f[..., :1] / 255)
    return np.clip(out, 0, 255).astype(np.uint8)
# ---------- pass 1: sky ----------
def sky_jobs():
    J = collections.defaultdict(list)
    for i in range(N):
        s = sky(i / FPS)
        if s is None or os.path.exists(f"{SKY}/{i:05d}.jpg"): continue
        if s[0] == "INS": J["PI"].append((i, s[1] * 60, None)); J["FI"].append((i, s[1] * 60, None)); continue
        J[s[0]].append((i, s[1] * 60, s[2:] if len(s) > 2 else None))
    return J
def disk_ellipse(raw):
    """fit the outer edge of NASA's orange disk in a reframed (ungraded) view -> cv2 ellipse or None"""
    f = raw.astype(np.int16); m = ((f[..., 0] > 120) & (f[..., 0] - f[..., 2] > 70)).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((25, 25), np.uint8))
    cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    if not cs: return None
    c = max(cs, key=cv2.contourArea)
    return cv2.fitEllipse(c) if len(c) >= 5 and cv2.contourArea(c) > 2000 else None
def run_sky():
    J = sky_jobs(); ins = {}
    ell = {}
    for src, jobs in J.items():
        need = collections.defaultdict(list)
        for i, fi, v in jobs:
            k = int(math.floor(fi)); need[k].append((i, fi - k, v))
        if not need: continue
        w, h = SIZE[src]; first, last = min(need), max(need) + 1
        cmd = ["ffmpeg", "-v", "error", "-threads", "4", "-i", SRC[src], "-vf", f"select=gte(n\\,{first})", "-vsync", "0", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
        p = subprocess.Popen(cmd, stdout=subprocess.PIPE, bufsize=w * h * 3)
        prev, idx, done = None, first, 0
        while idx <= last:
            buf = p.stdout.read(w * h * 3)
            if len(buf) < w * h * 3: break
            cur = np.frombuffer(buf, np.uint8).reshape(h, w, 3)
            for i, fr, v in need.get(idx - 1, []):            # frame k = idx-1 is prev, k+1 = cur
                a = prev; b = cur
                def get(e): return view(e, v) if v is not None else e
                if src in ("PI", "FI"):
                    img = (get(a).astype(np.float32) * (1 - fr) + get(b).astype(np.float32) * fr).astype(np.uint8); ins.setdefault(i, {})[src] = img
                    if len(ins[i]) == 2: save_ins(i, ins.pop(i))
                    continue
                va = get(a); img = va if fr < 0.02 else (va.astype(np.float32) * (1 - fr) + get(b).astype(np.float32) * fr).astype(np.uint8)
                if shot(i / FPS)[0] == "C2": ell[i] = disk_ellipse(img)
                cv2.imwrite(f"{SKY}/{i:05d}.jpg", cv2.cvtColor(grade(img), cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 93]); done += 1
            prev = cur; idx += 1
        p.kill(); print(src, "frames", done, flush=True)
    if ell:
        old = json.load(open("work/ellipse.json")) if os.path.exists("work/ellipse.json") else {}
        old.update({str(i): e for i, e in ell.items()}); json.dump(old, open("work/ellipse.json", "w"))
def save_ins(i, d):
    can = np.zeros((H, W, 3), np.uint8)
    for src, x0 in (("FI", 120), ("PI", 1980)):
        im = cv2.resize(grade_inset(d[src]), (1740, 928), interpolation=cv2.INTER_CUBIC); can[560:560 + 928, x0:x0 + 1740] = im
    cv2.imwrite(f"{SKY}/{i:05d}.jpg", cv2.cvtColor(can, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 93])
# ---------- words ----------
FONT = os.path.join(HERE, "../fonts/Lexend-VF.ttf")
def font(sz, wt):
    f = ImageFont.truetype(FONT, sz)
    try: f.set_variation_by_axes([wt])
    except Exception: pass
    return f
F_MAIN, F_CHIP, F_CRED, F_LAB, F_CLK, F_END = font(118, 560), font(62, 500), font(46, 400), font(72, 560), font(150, 500), font(170, 600)
ICE = (236, 242, 255); LILAC = (150, 132, 214); TEAL = (70, 224, 208)
def alpha_in(t, a, b, r=0.3): return sm(a - 0.001, a + r, t) * (1 - sm(b - r, b + 0.001, t))
def shadowed(lay, xy, s, fnt, al, anchor="mm", fill=ICE):
    sh = Image.new("RGBA", lay.size, (0, 0, 0, 0)); sd = ImageDraw.Draw(sh)
    sd.multiline_text(xy, s, font=fnt, anchor=anchor, align="center", spacing=22, fill=(6, 6, 18, int(200 * al)), stroke_width=16, stroke_fill=(6, 6, 18, int(200 * al)))
    lay.alpha_composite(sh.filter(ImageFilter.GaussianBlur(22)))
    ImageDraw.Draw(lay).multiline_text(xy, s, font=fnt, anchor=anchor, align="center", spacing=22, fill=fill + (int(255 * al),))
def text_layer(t):
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(lay); any_ = False
    for a, b, s in COPY:
        al = alpha_in(t, a, b)
        if al > 0.003: shadowed(lay, (W / 2, 1830 if "\n" not in s else 1770), s, F_MAIN, al); any_ = True
    for a, b, s in CHIPS:
        al = alpha_in(t, a, b, 0.25)
        if al <= 0.003: continue
        x0, y0 = 140, 130; tw = d.textlength(s, font=F_CHIP)
        d.rounded_rectangle([x0, y0, x0 + tw + 100, y0 + 112], radius=56, fill=(40, 32, 96, int(215 * al)), outline=LILAC + (int(255 * al),), width=4)
        d.text((x0 + 50, y0 + 56), s, font=F_CHIP, anchor="lm", fill=ICE + (int(255 * al),)); any_ = True
    for a, b, s, fx in LABELS:
        al = alpha_in(t, a, b, 0.4)
        if al > 0.003: shadowed(lay, (W * fx, 470), s, F_LAB, al); any_ = True
    if CREDIT[0] <= t < CREDIT[1] + 0.5:
        al = sm(CREDIT[0], CREDIT[0] + 0.6, t) * (1 - sm(CREDIT[1] - 0.4, CREDIT[1], t))
        d.text((W / 2, 2085), "Simulation: NASA's Goddard Space Flight Center / J. Schnittman and B. Powell. Colors changed.", font=F_CRED, anchor="mm", fill=(178, 184, 212, int(230 * al))); any_ = True
    return lay if any_ else None
# ---------- drawn layers ----------
def scale_layer(t, i):
    """C2: Earth's path around the Sun traced over the disk's outer edge (same size: NASA gives the disk's outer radius ~ Earth-Sun distance)"""
    E = json.load(open("work/ellipse.json")) if os.path.exists("work/ellipse.json") else {}
    e = E.get(str(i)); al = sm(51.5, 53.5, t) * (1 - sm(76.0, 78.5, t))
    if not e or al <= 0: return None
    (cx, cy), (aw, ah), ang = e; lay = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    a, b = aw / 2 * 1.02, ah / 2 * 1.02; th = math.radians(ang)
    pts = [(cx + a * math.cos(q) * math.cos(th) - b * math.sin(q) * math.sin(th), cy + a * math.cos(q) * math.sin(th) + b * math.sin(q) * math.cos(th)) for q in np.linspace(0, 2 * math.pi, 400)]
    for k in range(0, 400, 8): d.line(pts[k:k + 5], fill=ICE + (int(235 * al),), width=7)
    q = (t - 52) * 0.5; ex = cx + a * math.cos(q) * math.cos(th) - b * math.sin(q) * math.sin(th); ey = cy + a * math.cos(q) * math.sin(th) + b * math.sin(q) * math.cos(th)
    d.ellipse([ex - 22, ey - 22, ex + 22, ey + 22], fill=(110, 170, 255, int(255 * al)), outline=ICE + (int(255 * al),), width=5)
    lab = sm(55.0, 56.5, t) * al
    if lab > 0: shadowed(lay, (ex + 70, ey - 70), "Earth", F_LAB, lab, anchor="lm")
    return lay
CLK_L, CLK_C = 22911.72, 25060.99            # NASA flyby clock track, end of the movie: local (ship) and coordinate (far-away) time
def hms(s): s = int(s); return f"{s // 3600}:{s // 60 % 60:02d}:{s % 60:02d}"
def clock_layer(t):
    al = sm(268.5, 269.5, t) * (1 - sm(289.0, 290.0, t))
    if al <= 0: return None
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(lay); u = sm(269.0, 271.8, t)
    for x0, lab, val, col in ((520, "Ship 1's clock", CLK_L * u, TEAL), (2080, "Far-away clock", CLK_C * u, ICE)):
        d.rounded_rectangle([x0, 640, x0 + 1240, 1120], radius=60, fill=(14, 12, 40, int(225 * al)), outline=LILAC + (int(255 * al),), width=5)
        d.text((x0 + 620, 740), lab, font=F_CHIP, anchor="mm", fill=(190, 196, 225, int(255 * al)))
        d.text((x0 + 620, 950), hms(val), font=F_CLK, anchor="mm", fill=col + (int(255 * al),))
    dl = sm(272.0, 273.0, t) * al
    if dl > 0: shadowed(lay, (W / 2, 1260), "36 minutes apart", F_LAB, dl, fill=TEAL)
    return lay
rng = np.random.default_rng(7)
STARS = [(rng.uniform(0, W), rng.uniform(0, H * 0.78), rng.uniform(1.0, 3.6), rng.uniform(0.25, 1.0)) for _ in range(1400)]
SHIP = (2460.0, 640.0)
_base = None
def receiver_base():
    global _base
    if _base is not None: return _base
    im = Image.new("RGB", (W, H)); d = ImageDraw.Draw(im)
    for y in range(0, H, 4):
        u = y / H; d.rectangle([0, y, W, y + 4], fill=(int(4 + 14 * u), int(4 + 10 * u), int(16 + 34 * u)))
    for x, y, r, b in STARS: d.ellipse([x - r, y - r, x + r, y + r], fill=tuple(int(v * b) for v in (215, 222, 255)))
    hill = [(0, 1780)] + [(x, 1700 + 60 * math.sin(x / 520) + 35 * math.sin(x / 190 + 1)) for x in range(0, W + 1, 40)] + [(W, H), (0, H)]
    d.polygon(hill, fill=(8, 8, 14))
    cx, cy = 900, 1420
    d.rectangle([cx - 26, cy, cx + 26, 1760], fill=(16, 16, 24))
    d.polygon([(cx - 140, 1770), (cx + 140, 1770), (cx + 40, 1650), (cx - 40, 1650)], fill=(14, 14, 22))
    S = 2; dish = Image.new("RGBA", (1100 * S, 1100 * S), (0, 0, 0, 0)); dd = ImageDraw.Draw(dish)
    dd.ellipse([110 * S, 385 * S, 990 * S, 715 * S], fill=(18, 18, 28, 255), outline=LILAC + (255,), width=6 * S)
    dd.ellipse([200 * S, 433 * S, 900 * S, 667 * S], fill=(24, 24, 36, 255))
    dd.line([(550 * S, 550 * S), (550 * S, 220 * S)], fill=(36, 36, 52, 255), width=10 * S); dd.ellipse([528 * S, 198 * S, 572 * S, 242 * S], fill=(60, 56, 90, 255))
    dish = dish.resize((1100, 1100), Image.LANCZOS).rotate(-28, resample=Image.BICUBIC); im.paste(dish, (cx - 550, cy - 660), dish)
    _base = np.asarray(im).astype(np.float32); return _base
def receiver(t):
    f = receiver_base().copy(); x0, y0 = int(SHIP[0]) - 420, int(SHIP[1]) - 420
    yy, xx = np.mgrid[y0:y0 + 840, x0:x0 + 840]; r2 = (xx - SHIP[0]) ** 2 + (yy - SHIP[1]) ** 2; rr = np.sqrt(r2)
    lvl = 1.0
    for p, a in PULSES:
        if t >= p: lvl = a
    lvl *= 1 - 0.7 * sm(414.0, 420.0, t)
    add = (np.exp(-r2 / (2 * 7.0 ** 2)) * 255 * lvl + np.exp(-r2 / (2 * 30.0 ** 2)) * 90 * lvl)[..., None] * np.array([0.92, 0.95, 1.0])
    for p, a in PULSES:
        age = t - p
        if 0 <= age < 1.6: add += (np.exp(-((rr - (40 + age * 240)) / 9.0) ** 2) * a * (1 - age / 1.6) * 160)[..., None] * np.array([0.70, 0.62, 1.0])
    f[y0:y0 + 840, x0:x0 + 840] += add
    return np.clip(f, 0, 255).astype(np.uint8)
# ---------- illustration plates (ChatGPT stills chosen by the owner; prepared by art.py): slow camera + twinkling stars ----------
_plates = {}
def plate(name):
    if name not in _plates:
        im = cv2.cvtColor(cv2.imread(f"art/{name}.png"), cv2.COLOR_BGR2RGB).astype(np.float32); z = np.load(f"art/{name}_stars.npz")
        r = np.random.default_rng(len(name)); n = int(z["n"])
        _plates[name] = (im, z["lab"], r.uniform(0.12, 0.5, n), r.uniform(0, 1, n), r.uniform(0.15, 0.45, n))
    return _plates[name]
def twinkle(name, t):
    im, lab, fq, ph, amp = plate(name); fac = 1 + amp * np.sin(2 * np.pi * (fq * t + ph)); fac[0] = 1.0
    return im * fac[lab][..., None]
def camera(im, z, dx=0.0, dy=0.0, rot=0.0):
    M = cv2.getRotationMatrix2D((W / 2, H / 2), rot, z); M[0, 2] += dx; M[1, 2] += dy
    return cv2.warpAffine(im, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
F_ILL = font(40, 400)
def label(img, text="Illustration", al=1.0):
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0)); ImageDraw.Draw(lay).text((W - 70, H - 60), text, font=F_ILL, anchor="rs", fill=(190, 196, 225, int(170 * al)))
    img.alpha_composite(lay)
SHIP2, FEED = (3150.0, 1480.0), (1148.0, 732.0)      # the ship's light (open sky, lower right) and the dish's receiver (its feed)
def blob(f, c, sig, amp, col):
    x0, y0 = int(c[0] - 5 * sig), int(c[1] - 5 * sig); yy, xx = np.mgrid[y0:y0 + int(10 * sig), x0:x0 + int(10 * sig)]
    f[y0:y0 + yy.shape[0], x0:x0 + yy.shape[1]] += (np.exp(-((xx - c[0]) ** 2 + (yy - c[1]) ** 2) / (2 * sig * sig)) * amp)[..., None] * np.array(col)
def dish(t):   # 6:30-7:05: the receiver far away; the ship's light fades a step with each ping; the dish glows as each one arrives
    a, b = 390.0, 425.0; u = sm(a, b, t); f = twinkle("dish", t) * 0.9
    lvl = 1.0
    for p, am in PULSES:
        if t >= p: lvl = am
    lvl *= 1 - 0.7 * sm(414.0, 420.0, t)
    blob(f, SHIP2, 9.0, 300 * lvl, (0.92, 0.95, 1.0)); blob(f, SHIP2, 34.0, 150 * lvl, (0.80, 0.74, 1.0)); blob(f, SHIP2, 110.0, 40 * lvl, (0.62, 0.55, 1.0))
    for p, am in PULSES:
        age = t - p
        if 0 <= age < 1.4: g = am * math.exp(-age / 0.35) * min(1, age / 0.05); blob(f, FEED, 22.0, 230 * g, (0.75, 0.68, 1.0)); blob(f, FEED, 90.0, 70 * g, (0.62, 0.55, 1.0))
    return np.clip(camera(f, lerp(1.04, 1.11, u), lerp(60, -60, u), lerp(-20, 25, u), lerp(0, 0.35, u)), 0, 255).astype(np.uint8)
GAL = (40.0, 47.0)
def galaxy(t):  # 0:40-0:47: "Like the one in the middle of our galaxy"
    u = sm(GAL[0], GAL[1], t); f = twinkle("galaxy", t) * 0.92
    return np.clip(camera(f, lerp(1.0, 1.08, u), 0, 0, lerp(0, 1.2, u)), 0, 255).astype(np.uint8)
def end_card(t):
    u = sm(480.0, 485.0, t); f = twinkle("nebula", t) * (0.55 * sm(480.0, 480.6, t))
    im = Image.fromarray(np.clip(camera(f, lerp(1.0, 1.035, u), 0, 0, lerp(0, -0.4, u)), 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im); al = sm(480.2, 481.2, t)
    d.text((W / 2, H / 2 - 40), "One More Orbit", font=F_END, anchor="mm", fill=tuple(int(c * al) for c in ICE))
    d.text((W / 2, H / 2 + 130), "Simulation: NASA's Goddard Space Flight Center / J. Schnittman and B. Powell", font=F_CRED, anchor="mm", fill=tuple(int(c * al) for c in (150, 156, 190)))
    d.text((W / 2, H / 2 + 200), "Illustrations: AI-generated images", font=F_CRED, anchor="mm", fill=tuple(int(c * al) for c in (150, 156, 190)))
    return np.asarray(im)
ART = [(int(GAL[0] * FPS), int(GAL[1] * FPS)), (int(390 * FPS), int(425 * FPS)), (int(480 * FPS), N)]   # frames these change
# ---------- pass 2: frames ----------
def frame(i):
    t = i / FPS; k = shot(t)[0]
    if k == "END": base = end_card(t)
    elif k == "H": base = dish(t)
    else:
        p = f"{SKY}/{i:05d}.jpg"; base = cv2.cvtColor(cv2.imread(p), cv2.COLOR_BGR2RGB) if os.path.exists(p) else np.zeros((H, W, 3), np.uint8)
        if GAL[0] - 0.5 <= t < GAL[1] + 0.5:   # dissolve in and out of the galaxy over half a second
            x = sm(GAL[0] - 0.5, GAL[0], t) * (1 - sm(GAL[1], GAL[1] + 0.5, t)); base = (base * (1 - x) + galaxy(min(max(t, GAL[0]), GAL[1])) * x).astype(np.uint8)
    img = Image.fromarray(base).convert("RGBA")
    if k == "H" or GAL[0] <= t < GAL[1]: label(img)
    cp = f"work/cockpit/{i:05d}.png"
    if os.path.exists(cp) and cockpit(t): img.alpha_composite(Image.open(cp).convert("RGBA").resize((W, H), Image.BICUBIC))
    for L in (scale_layer(t, i) if k == "C2" else None, clock_layer(t) if k == "F4" else None, text_layer(t)):
        if L is not None: img.alpha_composite(L)
    return np.asarray(img.convert("RGB"))
def run_final(out="work/video.mp4", i0=0, i1=N):
    p = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                          "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p", out], stdin=subprocess.PIPE)
    for i in range(i0, i1):
        p.stdin.write(frame(i).tobytes())
        if i % 300 == 0: print("frame", i, flush=True)
    p.stdin.close(); p.wait(); print("video done", out)
if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "sky": run_sky()
    elif cmd == "final": run_final(*(sys.argv[2:3] or ["work/video.mp4"]), *map(int, sys.argv[3:5]))
    elif cmd == "art":   # render only the frames the illustrations change -> work/art/NNNNN.jpg (optionally just frames i0:i1)
        os.makedirs("work/art", exist_ok=True); i0, i1 = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (0, N)
        GA = (int((GAL[0] - 0.5) * FPS), int((GAL[1] + 0.5) * FPS))
        for a, b in [GA] + ART[1:]:
            for i in range(max(a, i0), min(b, i1)):
                cv2.imwrite(f"work/art/{i:05d}.jpg", cv2.cvtColor(frame(i), cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 95])
        print("art done", i0, i1)
    elif cmd == "stills":
        tiles = []
        for tt in map(float, sys.argv[2:]):
            i = int(round(tt * FPS)); s = sky(tt)
            if s and s[0] != "INS" and not os.path.exists(f"{SKY}/{i:05d}.jpg"):
                cap = cv2.VideoCapture(SRC[s[0]]); cap.set(cv2.CAP_PROP_POS_FRAMES, int(s[1] * 60)); ok, fr = cap.read(); fr = cv2.cvtColor(fr, cv2.COLOR_BGR2RGB)
                img = view(fr, s[2:]) if len(s) > 2 else fr
                if shot(tt)[0] == "C2":
                    E = json.load(open("work/ellipse.json")) if os.path.exists("work/ellipse.json") else {}; E[str(i)] = disk_ellipse(img); json.dump(E, open("work/ellipse.json", "w"))
                cv2.imwrite(f"{SKY}/{i:05d}.jpg", cv2.cvtColor(grade(img), cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 93])
            tiles.append(Image.fromarray(frame(i)).resize((960, 540)))
        c = Image.new("RGB", (960 * 3, 540 * ((len(tiles) + 2) // 3)))
        for k, im in enumerate(tiles): c.paste(im, ((k % 3) * 960, (k // 3) * 540))
        c.save("work/stills.jpg", quality=88); print("stills", len(tiles))
