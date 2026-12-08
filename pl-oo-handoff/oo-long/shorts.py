"""Vertical shorts (1080x1920, 9:16) cut from the OO long episode at its shot breaks.
Re-composed from the film's own layers (graded NASA sky frames, cockpit renders, illustration plates) without the 16:9 words:
- most shots: a full-height 9:16 window (1215x2160 of the 4K frame), centred, or following the black hole where it drifts (F3);
- wide shots (Earth's-path diagram C2, the far-away receiver H): the whole width that matters, fitted over a blurred fill of itself;
- the two NASA path insets (E) stacked top and bottom; the two clocks (F4) stacked.
Words (from edit.py's COPY/CHIPS/LABELS), the series header, the credit and the end card are drawn again for the vertical frame.
Audio is the film's own mix (music version) for that stretch, faded and set to -15 LUFS.
Usage: python shorts.py [PART ...]  ->  ../shorts/oo-partN.mp4 ;  python shorts.py still t ...  ->  ../shorts/stills/oo_T.jpg"""
import os, sys, subprocess, math
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); os.chdir(HERE); sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, ".."))
import comp, bubbles, subscribe
from comp import W, H, FPS, sm, lerp, shot, COPY, CHIPS, LABELS, CREDIT, ICE, LILAC, TEAL, CLK_L, CLK_C, hms, GAL
AUD = "../previews/oo-black-hole-long-4k-music-clean.mp4"; OUT = "../shorts"; os.makedirs(OUT, exist_ok=True)
VW, VH = 1080, 1920
WW = int(round(H * 9 / 16)) // 2 * 2          # 1215 -> 1214: full-height 9:16 window
PARTS = [(0.0, 80.0, "Part 1 · As heavy as 4.3 million Suns"), (80.0, 170.0, "Part 2 · Light that goes all the way around"),
         (170.0, 290.0, "Part 3 · The ship that got away"), (290.0, 390.0, "Part 4 · No wall at the edge"),
         (390.0, 485.0, "Part 5 · When was it too late?")]
HOOK = "Can you still turn back?"
CAP_Y = 1400                                   # captions: above the app's own buttons and description
CX = {"A": 0.42 * W}                           # per-shot window centre where the subject is off-centre (A: the pilot)
FIT = {"C2": (1920, 2600), "H": (2150, 2700)}  # shots shown fitted: (centre x, width) in 4K
f_hook, f_part, f_cap, f_chip, f_lab, f_cred, f_clk, f_clab = (comp.font(52, 600), comp.font(36, 500), comp.font(80, 560), comp.font(40, 500),
                                                                  comp.font(56, 560), comp.font(30, 400), comp.font(118, 500), comp.font(42, 500))

def base4k(i):
    """The film's picture at frame i without its words (4K RGB uint8)."""
    t = i / FPS; k = shot(t)[0]
    if k == "H": return comp.dish(t)
    def sky(j):
        p = f"{comp.SKY}/{j:05d}.jpg"
        return cv2.cvtColor(cv2.imread(p), cv2.COLOR_BGR2RGB) if os.path.exists(p) else np.zeros((H, W, 3), np.uint8)
    if 455.0 <= t < 462.0:                    # the film's thin-ring shimmer smoothing (1-2-1 over three frames)
        b = (sky(i - 1).astype(np.float32) + 2 * sky(i) + sky(i + 1)) / 4; base = b.astype(np.uint8)
    else: base = sky(i)
    if GAL[0] - 0.5 <= t < GAL[1] + 0.5:
        x = sm(GAL[0] - 0.5, GAL[0], t) * (1 - sm(GAL[1], GAL[1] + 0.5, t))
        base = (base * (1 - x) + comp.galaxy(min(max(t, GAL[0]), GAL[1])) * x).astype(np.uint8)
    if k == "C2":
        L = comp.scale_layer(t, i)
        if L is not None:
            im = Image.fromarray(base).convert("RGBA"); im.alpha_composite(L); base = np.asarray(im.convert("RGB"))
    return base

def with_cockpit(crop, i, x0, x1):
    t = i / FPS; cp = f"work/cockpit/{i:05d}.png"
    if not (os.path.exists(cp) and comp.cockpit(t)): return crop
    c = cv2.imread(cp, cv2.IMREAD_UNCHANGED)
    if c.shape[1] != W: c = cv2.resize(c, (W, H), interpolation=cv2.INTER_CUBIC)
    c = c[:, x0:x1]; a = c[..., 3:4].astype(np.float32) / 255
    return (crop * (1 - a) + cv2.cvtColor(c[..., :3], cv2.COLOR_BGR2RGB) * a).astype(np.uint8)

_track = {}
def track_x(i0, i1):
    """Window centre per frame: the frame centre, except in F3 where the black hole drifts right: follow the bright disk there."""
    if (i0, i1) in _track: return _track[(i0, i1)]
    xs, f3 = [], []
    for i in range(i0, i1):
        t = i / FPS; k = shot(t)[0]; x = CX.get(k, W / 2)
        if k == "F3":
            g = cv2.imread(f"{comp.SKY}/{i:05d}.jpg", cv2.IMREAD_REDUCED_GRAYSCALE_8); x = W / 2
            if g is not None:
                m = np.clip(g.astype(np.float32) - 60, 0, None); m[:, : g.shape[1] // 3] *= 0.3     # left third: the Milky Way, not the disk
                if m.sum() > 1: x = float((m.sum(0) * np.arange(g.shape[1])).sum() / m.sum()) * 8
            f3.append(len(xs))
        xs.append(x)
    s = np.array(xs, float)
    if f3:                                    # smooth and speed-limit the follow inside F3 only (never pan across a cut)
        a, b = f3[0], f3[-1] + 1; k = np.exp(-0.5 * (np.arange(-45, 46) / 15) ** 2); k /= k.sum()
        v = np.convolve(np.pad(s[a:b], 45, mode="edge"), k, "valid")
        for j in range(1, len(v)): v[j] = v[j - 1] + np.clip(v[j] - v[j - 1], -12, 12)
        s[a:b] = v
    s = np.clip(s, WW / 2, W - WW / 2)
    _track[(i0, i1)] = np.clip(s, WW / 2, W - WW / 2); return _track[(i0, i1)]

def picture(i, cx):
    t = i / FPS; k = shot(t)[0]
    if k == "END":
        u = sm(480.0, 485.0, t); f = comp.twinkle("nebula", t) * (0.55 * sm(480.0, 480.6, t))
        im = np.clip(comp.camera(f, lerp(1.0, 1.035, u), 0, 0, lerp(0, -0.4, u)), 0, 255).astype(np.uint8)
        return cv2.resize(im[:, (W - WW) // 2:(W + WW) // 2], (VW, VH), interpolation=cv2.INTER_AREA)
    b = base4k(i)
    if k == "E":                          # two insets: left half on top, right half below
        out = np.zeros((VH, VW, 3), np.uint8)
        for n, (x0, y) in enumerate(((0, 300), (W // 2, 850))):
            c = cv2.resize(b[455:1619, x0:x0 + W // 2], (864, 524), interpolation=cv2.INTER_AREA); out[y:y + 524, 108:972] = c
        return out
    if k in FIT:
        fx, fw = FIT[k]; x0 = int(fx - fw / 2); x1 = x0 + fw
        crop = with_cockpit(b[:, x0:x1], i, x0, x1); h = int(round(H * VW / fw)) // 2 * 2
        band = cv2.resize(crop, (VW, h), interpolation=cv2.INTER_AREA)
        bg = cv2.resize(b[:, (W - WW) // 2:(W + WW) // 2], (VW // 8, VH // 8), interpolation=cv2.INTER_AREA)
        bg = cv2.resize(cv2.GaussianBlur(bg, (0, 0), 6), (VW, VH), interpolation=cv2.INTER_LINEAR).astype(np.float32) * 0.45
        y0 = (VH - h) // 2 - 60; ramp = np.ones((h, 1, 1), np.float32); e = 70
        ramp[:e, 0, 0] = np.linspace(0, 1, e); ramp[-e:, 0, 0] = np.linspace(1, 0, e)
        bg[y0:y0 + h] = bg[y0:y0 + h] * (1 - ramp) + band * ramp
        return bg.astype(np.uint8)
    x0 = int(round(cx - WW / 2)); x1 = x0 + WW
    return cv2.resize(with_cockpit(b[:, x0:x1], i, x0, x1), (VW, VH), interpolation=cv2.INTER_AREA)

def wrap(text, fnt, maxw, d):
    """Keep the film's own line break when both lines fit; else break into the most even lines that fit."""
    lines = text.split("\n")
    if all(d.textlength(l, font=fnt) <= maxw for l in lines): return text
    ws = text.replace("\n", " ").split(" ")
    if d.textlength(" ".join(ws), font=fnt) <= maxw: return " ".join(ws)
    for n in (2, 3, 4):
        best = None
        def rec(k, start, acc):
            nonlocal best
            if k == 1:
                acc = acc + [" ".join(ws[start:])]; m = max(d.textlength(l, font=fnt) for l in acc)
                if m <= maxw and (best is None or m < best[0]): best = (m, acc)
                return
            for j in range(start + 1, len(ws) - k + 2): rec(k - 1, j, acc + [" ".join(ws[start:j])])
        rec(n, 0, [])
        if best: return "\n".join(best[1])
    return text
def shadowed(lay, xy, s, fnt, al, fill=ICE, anchor="mm"):
    sh = Image.new("RGBA", lay.size, (0, 0, 0, 0)); sd = ImageDraw.Draw(sh)
    sd.multiline_text(xy, s, font=fnt, anchor=anchor, align="center", spacing=16, fill=(6, 6, 18, int(200 * al)), stroke_width=9, stroke_fill=(6, 6, 18, int(200 * al)))
    lay.alpha_composite(sh.filter(ImageFilter.GaussianBlur(12)))
    ImageDraw.Draw(lay).multiline_text(xy, s, font=fnt, anchor=anchor, align="center", spacing=16, fill=fill + (int(255 * al),))

_lay = {}
def words(t, header):
    k = shot(t)[0]; act = []
    for a, b, s in COPY:
        al = comp.alpha_in(t, a, b)
        if al > 0.003: act.append(("c", s, round(al, 2)))
    for a, b, s in CHIPS:
        al = comp.alpha_in(t, a, b, 0.25)
        if al > 0.003: act.append(("p", s, round(al, 2)))
    for a, b, s, fx in LABELS:
        al = comp.alpha_in(t, a, b, 0.4)
        if al > 0.003: act.append(("l", s, round(al, 2), fx))
    cr = sm(CREDIT[0], CREDIT[0] + 0.6, t) * (1 - sm(CREDIT[1] - 0.4, CREDIT[1], t)) if CREDIT[0] <= t < CREDIT[1] + 0.5 else 0
    ill = 1.0 if (k == "H" or GAL[0] <= t < GAL[1]) else 0.0
    clk = sm(268.5, 269.5, t) * (1 - sm(289.0, 290.0, t)) if k == "F4" else 0
    key = (header, tuple(act), round(cr, 2), ill, round(clk, 2), round(t * 30) if 269.0 <= t < 273.0 and clk else 0, k == "END")
    if key in _lay: return _lay[key]
    lay = Image.new("RGBA", (VW, VH), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    if k == "END":
        al = sm(480.2, 481.2, t)
        d.text((VW / 2, 820), "One More Orbit", font=comp.font(110, 600), anchor="mm", fill=tuple(int(c * al) for c in ICE))
        for n, s in enumerate(["Simulation: NASA's Goddard Space Flight Center / J. Schnittman and B. Powell", "Illustrations: AI-generated images"]):
            d.multiline_text((VW / 2, 960 + n * 130), wrap(s, f_cred, VW - 200, d), font=f_cred, anchor="ma", align="center", spacing=10, fill=tuple(int(c * al) for c in (150, 156, 190)))
        _lay[key] = lay; return lay
    shadowed(lay, (VW / 2, 100), HOOK, f_hook, 1.0)
    shadowed(lay, (VW / 2, 165), header, f_part, 1.0, fill=LILAC)
    for e in act:
        if e[0] == "c": shadowed(lay, (VW / 2, 1470 if k == "E" else CAP_Y), wrap(e[1], f_cap, VW - 140, d), f_cap, e[2])
        elif e[0] == "p":
            al = e[2]; tw = d.textlength(e[1], font=f_chip); x0 = (VW - tw - 70) / 2; y0 = 222
            d.rounded_rectangle([x0, y0, x0 + tw + 70, y0 + 72], radius=36, fill=(40, 32, 96, int(215 * al)), outline=LILAC + (int(255 * al),), width=3)
            d.text((VW / 2, y0 + 36), e[1], font=f_chip, anchor="mm", fill=ICE + (int(255 * al),))
        elif e[0] == "l": shadowed(lay, (VW / 2, 345 if e[3] < 0.5 else 895), e[1], f_lab, e[2])
    if clk > 0:
        u = sm(269.0, 271.8, t)
        for n, (lab, val, col) in enumerate((("Ship 1's clock", CLK_L * u, TEAL), ("Far-away clock", CLK_C * u, ICE))):
            y0 = 420 + n * 330
            d.rounded_rectangle([150, y0, 930, y0 + 290], radius=40, fill=(14, 12, 40, int(225 * clk)), outline=LILAC + (int(255 * clk),), width=4)
            d.text((VW / 2, y0 + 70), lab, font=f_clab, anchor="mm", fill=(190, 196, 225, int(255 * clk)))
            d.text((VW / 2, y0 + 185), hms(val), font=f_clk, anchor="mm", fill=col + (int(255 * clk),))
        dl = sm(272.0, 273.0, t) * clk
        if dl > 0: shadowed(lay, (VW / 2, 1140), "36 minutes apart", f_lab, dl, fill=TEAL)
    if cr > 0:
        s = "Simulation: NASA's Goddard Space Flight Center / J. Schnittman and B. Powell. Colors changed."
        d.multiline_text((VW / 2, 1560), wrap(s, f_cred, VW - 160, d), font=f_cred, anchor="ma", align="center", spacing=8, fill=(178, 184, 212, int(230 * cr)))
    if ill: d.text((VW - 40, 1520), "Illustration", font=f_cred, anchor="rs", fill=(190, 196, 225, 170))
    if len(_lay) > 300: _lay.clear()
    _lay[key] = lay; return lay

def bubble_plan(i0, cxs):
    """frame -> (text, local time, length, cx, cy, dots) for the film's thought bubbles inside this part (window centres cxs from frame i0)."""
    out = {}; sc = VW / WW; n = len(cxs)
    for a, d, s, pts in bubbles.OO:
        fr = [i for i in range(int(round(a * FPS)), int(round((a + d) * FPS)) + 1) if i0 <= i < i0 + n]
        if not fr: continue
        hs = []
        for i in fr:
            hx, hy, hr = bubbles.head_at(pts, i / FPS); hs.append(((hx - int(round(cxs[i - i0] - WW / 2))) * sc, hy * sc, hr * sc))
        for i, (cx, cy, dots) in zip(fr, bubbles.track_below_header(hs, s, VW, VH, 0.78)): out[i] = (s, i / FPS - a, d, cx, cy, dots)
    return out
def sub_start(n):
    """Film time the Like/Subscribe prompt starts in part n: clear of captions (same part of the frame), bubbles, the clocks, credit and end."""
    a, b, _ = PARTS[n - 1]
    busy = [(x, y) for x, y, s in COPY] + [(x, x + d) for x, d, s, p in bubbles.OO] + [(268.0, 290.0), (CREDIT[0], 490.0)]
    return subscribe.slot(a, b, busy)
def render(i, header, cx, P={}, st=None):
    img = Image.fromarray(picture(i, cx)).convert("RGBA"); img.alpha_composite(words(i / FPS, header))
    if i in P: s, u, d, bx, by, dots = P[i]; bubbles.draw(img, s, u, d, 0.78, bx, by, dots)
    if st is not None: subscribe.draw(img, i / FPS - st, "oo", subscribe.PX_SHORT, subscribe.CX_SHORT, subscribe.BY_SHORT)
    return img.convert("RGB")

def make(n):
    a, b, header = PARTS[n - 1]; i0, i1 = int(round(a * FPS)), int(round(b * FPS)); N = i1 - i0
    out = f"{OUT}/oo-part{n}.mp4"; tmpv = f"{OUT}/.oo-part{n}.video.mp4"; cx = track_x(i0, i1); P = bubble_plan(i0, cx); st = sub_start(n)
    enc = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{VW}x{VH}", "-r", str(FPS), "-i", "-",
                            "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", tmpv], stdin=subprocess.PIPE)
    for k in range(N):
        img = render(i0 + k, header, cx[k], P, st)
        if k < 6: img = Image.blend(Image.new("RGB", (VW, VH)), img, (k + 1) / 7)
        enc.stdin.write(img.tobytes())
        if k % 600 == 0: print(f"part {n} frame {k}/{N}", flush=True)
    enc.stdin.close(); enc.wait(); d = N / FPS
    sfx = f"{OUT}/.oo-part{n}.sfx.wav"; subscribe.write_wav(sfx, subscribe.track("oo", d, [st - a] if st is not None else []))
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", tmpv, "-ss", f"{a:.3f}", "-t", f"{d:.3f}", "-i", AUD, "-i", sfx, "-map", "0:v", "-map", "[a]", "-c:v", "copy",
                    "-filter_complex", f"[2:a]aformat=channel_layouts=stereo,volume={subscribe.SFX_GAIN}dB[s];[1:a][s]amix=inputs=2:normalize=0:duration=first,"
                    f"afade=t=in:d=0.25,afade=t=out:st={d - 0.8:.3f}:d=0.8,loudnorm=I=-15:TP=-2:LRA=11,aresample=48000,alimiter=limit=0.75:level=false[a]",
                    "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-shortest", "-movflags", "+faststart", out], check=True)
    os.remove(tmpv); os.remove(sfx); li = level(out); print("made", out, f"{d:.1f}s", f"{li:.1f} LUFS", flush=True)

def level(out):
    """Measure integrated loudness; if it is off -15 by more than 0.7 LU (single-pass loudnorm can overshoot on quiet end cards), apply a fixed gain."""
    import re
    r = subprocess.run(["ffmpeg", "-nostats", "-i", out, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
    li = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", r)[-1])
    if abs(li + 15) <= 0.7: return li
    tmp = out + ".lvl.mp4"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", out, "-map", "0", "-c:v", "copy", "-af", f"volume={-15 - li:.2f}dB", "-c:a", "aac", "-b:a", "160k",
                    "-ar", "48000", "-movflags", "+faststart", tmp], check=True)
    os.replace(tmp, out); return -15.0
if __name__ == "__main__" and sys.argv[1:2] == ["still"]:
    os.makedirs(f"{OUT}/stills", exist_ok=True)
    for tt in sys.argv[2:]:
        t = float(tt); n = next(k + 1 for k, p in enumerate(PARTS) if p[0] <= t < p[1]); a, b, header = PARTS[n - 1]
        i0 = int(round(a * FPS)); i = int(round(t * FPS)); cx = track_x(i0, int(round(b * FPS)))
        render(i, header, cx[i - i0], bubble_plan(i0, cx), sub_start(n)).save(f"{OUT}/stills/oo_{t:.1f}.jpg", quality=88)
    sys.exit(0)
if __name__ == "__main__":
    for n in (map(int, sys.argv[1:]) if len(sys.argv) > 1 else range(1, len(PARTS) + 1)): make(n)
