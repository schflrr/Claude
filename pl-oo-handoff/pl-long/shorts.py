"""Vertical shorts (1080x1920, 9:16) cut from the PL long film at its chapter breaks.
The picture is a 9:16 window of the finished 4K film that follows the figure (exp2 figMid, smoothed); while a 16:9 copy card is up the
window tilts down below the band where it is drawn; the words, the NEXT SHRINK badge, a series header and (on the last part) the end card are drawn again
for the vertical frame, from the same COPY list as the film. Audio is the film's own mix for that stretch, faded and set to -15 LUFS.
Usage: python shorts.py [PART ...]   (default: all)  ->  ../shorts/pl-partN.mp4"""
import json, os, subprocess, sys
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); os.chdir(HERE); sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, ".."))
import comp
SRC = "../previews/pl-long-4k-clean.mp4"   # without the bubbles; they are drawn again for the vertical frame
import bubbles, bubble_film, subscribe
BH = bubble_film.heads(); OUT = "../shorts"; os.makedirs(OUT, exist_ok=True)
FPS, W4, H4, W, H = 30, 3840, 2160, 1080, 1920
BAND = int(0.25 * H4); CH = H4 - BAND; CW = int(round(CH * 9 / 16)) // 2 * 2     # 912 x 1620 window; it stays below BAND while a 16:9 card is up (cards reach 0.24 H)
# parts: (in s, out s, header) at chapter breaks, each a complete beat with its payoff
PARTS = [(0.0, 80.0, "Part 1 · The keys"), (80.0, 150.0, "Part 2 · Coin size"), (150.0, 245.0, "Part 3 · The ant"),
         (245.0, 310.0, "Part 4 · One drop of water"), (310.0, 380.0, "Part 5 · A hair and a flake"),
         (380.0, 470.0, "Part 6 · Smaller than a cell"), (470.0, 550.0, "Part 7 · The key")]
HOOK = "Every 10 seconds, you shrink 8×"
F = {}
for fn in sorted(os.listdir("exp2/frames")):
    for f in json.load(open(f"exp2/frames/{fn}")): F[f["i"]] = f
def card(t):
    """1 while a 16:9 copy card is on screen (with 0.6 s ramps either side), else 0."""
    v = 0.0
    for a, b, _ in comp.COPY:
        u = min((t - (a - 0.7)) / 0.6, ((b + 0.7) - t) / 0.6); v = max(v, min(1.0, max(0.0, u)))
    return v * v * (3 - 2 * v)
ROOM = 640; SIDE = 300; PAD = 520; BADGE = (120, 90, 650, 480)   # the film's badge (4K): x0, y0, x1, y1
def crop(fr, x0, y0):
    """The CW x CH window at (x0, y0) of a 4K frame, scaled to 1080x1920. Where y0 < 0 (only while a thought bubble needs room above a
    head at the top of the film frame) the rows above the frame are a heavily blurred stretch of its top rows."""
    if x0 < BADGE[2] and y0 < BADGE[3]:                                      # the film's own badge would show: paint it out
        fr = fr.copy(); bx0, by0, bx1, by1 = BADGE; sub = fr[0:by1 + 60, 0:bx1 + 60]
        m = np.zeros(sub.shape[:2], np.uint8); m[by0:by1, bx0:bx1] = 255
        small = cv2.inpaint(cv2.resize(sub, None, fx=0.25, fy=0.25), cv2.resize(m, None, fx=0.25, fy=0.25), 5, cv2.INPAINT_TELEA)
        big = cv2.GaussianBlur(cv2.resize(small, (sub.shape[1], sub.shape[0])), (0, 0), 6)
        a = cv2.GaussianBlur(m.astype(np.float32) / 255, (0, 0), 12)[..., None]
        fr[0:by1 + 60, 0:bx1 + 60] = (sub * (1 - a) + big * a).astype(np.uint8)
    if y0 >= 0: return cv2.resize(fr[y0:y0 + CH, x0:x0 + CW], (W, H), interpolation=cv2.INTER_LANCZOS4)
    top = fr[0:CH + y0, x0:x0 + CW]; band = fr[0:120, x0:x0 + CW]
    fill = cv2.GaussianBlur(cv2.resize(band, (CW, -y0 + 160), interpolation=cv2.INTER_LINEAR), (0, 0), 60)[:-y0]
    edge = np.linspace(0, 1, 160)[:, None, None]                              # feather the seam into the frame
    top = top.copy(); seam = cv2.GaussianBlur(band, (0, 0), 60); seam = cv2.resize(seam, (CW, 160))
    top[:160] = (top[:160] * edge + seam * (1 - edge)).astype(np.uint8)
    return cv2.resize(np.vstack([fill, top]), (W, H), interpolation=cv2.INTER_LANCZOS4)
def window(i0, i1):
    """Window corner per frame (4K): centred on the figure when it is on screen, else the frame centre; smoothed over ~1.2 s,
    no faster than a slow pan; kept below the card band while a card is up."""
    xs, ys = [], []
    for i in range(i0, i1):
        f = F.get(min(i, max(F))); x, y = W4 / 2, H4 * 0.55
        if f and f["figMid"][2] and 0 < f["figMid"][0] < 2560 and 0 < f["figMid"][1] < 1440: x, y = f["figMid"][0] * 1.5, f["figMid"][1] * 1.5
        xs.append(x); ys.append(y)
    k = np.exp(-0.5 * (np.arange(-54, 55) / 18) ** 2); k /= k.sum()
    def smooth(v, lim):
        s = np.convolve(np.pad(np.array(v), 54, mode="edge"), k, "valid")
        for j in range(1, len(s)): s[j] = s[j - 1] + np.clip(s[j] - s[j - 1], -lim, lim)
        return s
    cx = np.clip(smooth(xs, 14), CW / 2, W4 - CW / 2)
    y0 = np.clip(smooth(ys, 10) - CH * 0.48, 0, H4 - CH)
    lo = np.array([BAND * card(i / FPS) for i in range(i0, i1)])
    # while a thought bubble is up, tilt up so the head sits at least ROOM px (4K) below the window top and the bubble fits above it
    need = np.array([max(0.0, ROOM - (BH[i][2][1] - y0[i - i0])) if i in BH else 0.0 for i in range(i0, i1)])
    if need.any():
        need = np.array([need[max(0, j - 20):j + 21].max() for j in range(len(need))])
        need = np.convolve(np.pad(need, 15, mode="edge"), np.ones(31) / 31, "valid")
    y0 = np.maximum(y0 - need, -PAD)   # above the film frame: crop() fills it with a soft blur of the top rows
    # ... and keep the head well inside the window sideways while it is up
    x0 = cx - CW / 2
    side = np.array([(min(0.0, (BH[i][2][0] - x0[i - i0]) - SIDE) + max(0.0, (BH[i][2][0] - x0[i - i0]) - (CW - SIDE))) if i in BH else 0.0
                     for i in range(i0, i1)])
    if side.any():
        side = np.array([max(side[max(0, j - 20):j + 21], key=abs) for j in range(len(side))])
        side = np.convolve(np.pad(side, 15, mode="edge"), np.ones(31) / 31, "valid")
        cx = np.clip(cx + side, CW / 2, W4 - CW / 2)
    # never show the film's own badge ("NEXT SHRINK" / "7 shrinks", top left of the 4K frame, x < 630, y < 400): slide right of it
    yy = np.where(lo > 0, np.maximum(y0, lo), y0); x0 = cx - CW / 2
    dfc = np.where(yy < 480, np.maximum(0.0, 640 - x0), 0.0)
    # ... but never so far that a bubble's head leaves the window (crop() paints out what is left of the badge instead)
    for k, i in enumerate(range(i0, i1)):
        if i in BH: dfc[k] = min(dfc[k], max(0.0, (BH[i][2][0] - x0[k]) - (BH[i][2][2] + 90)))
    if dfc.any():
        dfc = np.array([dfc[max(0, j - 20):j + 21].max() for j in range(len(dfc))])
        dfc = np.convolve(np.pad(dfc, 15, mode="edge"), np.ones(31) / 31, "valid")
        cx = np.clip(cx + dfc, CW / 2, W4 - CW / 2)
    return (cx - CW / 2).round().astype(int), np.where(lo > 0, np.maximum(y0, lo), y0).round().astype(int)
def wrap(text, fnt, maxw, d):
    out = []
    for para in text.replace("\n", " ").split("  "):
        line = ""
        for w in para.split(" "):
            t = (line + " " + w).strip()
            if d.textlength(t, font=fnt) <= maxw or not line: line = t
            else: out.append(line); line = w
        out.append(line)
    return "\n".join(out)
_lay = {}
def words(t, i, header, last):
    """The vertical overlay for time t (cached by what is on screen)."""
    f = F.get(min(i, max(F)), {}); cd = f.get("cd", {"state": "pause", "n": 10, "frac": 1})
    act = [(a, b, s, comp.fade(t, a, b)) for a, b, s in comp.COPY if comp.fade(t, a, b) > 0]
    key = (header, round(t * 30) if cd["state"] == "run" else cd["state"], tuple((s, round(al, 2)) for a, b, s, al in act))
    if key in _lay: return _lay[key]
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    # series header (top), part name under it
    comp.halo_text(lay, (W // 2, 92), HOOK, comp.font(46, 750), comp.CHALK, 1.0)
    comp.halo_text(lay, (W // 2, 160), header, comp.font(34, 600), comp.MAGENTA, 1.0)
    # badge, top left under the header (drawn at the film's proportions for a 1215-px-high frame)
    bl = Image.new("RGBA", (W, H), (0, 0, 0, 0)); comp.badge(ImageDraw.Draw(bl), bl, cd, t, W, 1400); lay.alpha_composite(bl, (-60, 110))
    for a, b, s, al in act:
        comp.halo_text(lay, (W // 2, 440), wrap(s, comp.font(66, 700), W - 140, d), comp.font(66, 700), comp.CHALK, al)
    if len(_lay) > 400: _lay.clear()
    _lay[key] = lay; return lay
def end_card(t):
    a = min(1.0, (t - 540) / 0.6); lay = Image.new("RGBA", (W, H), (18, 19, 22, int(255 * a))); d = ImageDraw.Draw(lay)
    y = 700
    for s in comp.END_CARD:
        txt = wrap(s, comp.font(52, 600), W - 160, d); comp.halo_text(lay, (W // 2, y), txt, comp.font(52, 600), comp.CHALK, a); y += 90 * (txt.count("\n") + 1) + 70
    comp.halo_text(lay, (W // 2, y + 80), wrap("Possibility Lab · sources in the description", comp.font(38, 500), W - 160, d), comp.font(38, 500), comp.GRAPHITE, a)
    return lay
def bubble_plan(i0, wx, wy):
    """frame -> (text, local time, length, cx, cy, dots) for the film's thought bubbles inside this part, in vertical-frame pixels."""
    out = {}; sc = W / CW; n = len(wx)
    for k, (a, d, s) in enumerate(bubbles.PL):
        fr = [i for i in sorted(BH) if BH[i][0] == k and i0 <= i < i0 + n]
        if not fr: continue
        hs = [((BH[i][2][0] - wx[i - i0]) * sc, (BH[i][2][1] - wy[i - i0]) * sc, BH[i][2][2] * sc) for i in fr]
        for i, (cx, cy, dots) in zip(fr, bubbles.track_below_header(hs, s, W, H, 0.78)): out[i] = (s, BH[i][1], d, cx, cy, dots)
    return out
def sub_start(n):
    """Film time the Like/Subscribe prompt starts in part n (clear of the thought bubbles and the end card)."""
    a, b, _ = PARTS[n - 1]
    return subscribe.slot(a, b, [(x, x + d) for x, d, s in bubbles.PL] + [(540.0, 560.0)])
def bubble(img, i, P):
    if i in P: s, u, d, cx, cy, dots = P[i]; bubbles.draw(img, s, u, d, 0.78, cx, cy, dots)
def make(n):
    a, b, header = PARTS[n - 1]; i0, i1 = int(round(a * FPS)), int(round(b * FPS)); N = i1 - i0; last = n == len(PARTS)
    out = f"{OUT}/pl-part{n}.mp4"; tmpv = f"{OUT}/.pl-part{n}.video.mp4"
    src = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", f"{a:.3f}", "-i", SRC, "-frames:v", str(N),
                            "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    enc = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                            "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", tmpv], stdin=subprocess.PIPE)
    wx, wy = window(i0, i1); sz = W4 * H4 * 3; P = bubble_plan(i0, wx, wy); st = sub_start(n)
    for k in range(N):
        buf = src.stdout.read(sz)
        if len(buf) < sz: raise SystemExit(f"short read at {k}")
        i = i0 + k; t = i / FPS
        fr = np.frombuffer(buf, np.uint8).reshape(H4, W4, 3)
        im = crop(fr, wx[k], wy[k])
        img = Image.fromarray(im).convert("RGBA")
        img.alpha_composite(end_card(t) if t >= 540 else words(t, i, header, last))
        bubble(img, i, P)
        if st is not None: subscribe.draw(img, t - st, "pl", subscribe.PX_SHORT, subscribe.CX_SHORT, subscribe.BY_SHORT)
        if k < 6: img = Image.blend(Image.new("RGBA", (W, H), (0, 0, 0, 255)), img, (k + 1) / 7)   # tiny fade from black
        enc.stdin.write(img.convert("RGB").tobytes())
    enc.stdin.close(); enc.wait(); src.wait()
    d = N / FPS
    sfx = f"{OUT}/.pl-part{n}.sfx.wav"; subscribe.write_wav(sfx, subscribe.track("pl", d, [st - a] if st is not None else []))
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", tmpv, "-ss", f"{a:.3f}", "-t", f"{d:.3f}", "-i", SRC, "-i", sfx, "-map", "0:v", "-map", "[a]", "-c:v", "copy",
                    "-filter_complex", f"[2:a]aformat=channel_layouts=stereo,volume={subscribe.SFX_GAIN}dB[s];[1:a][s]amix=inputs=2:normalize=0:duration=first,"
                    f"afade=t=in:d=0.25,afade=t=out:st={d - 0.6:.3f}:d=0.6,loudnorm=I=-15:TP=-2:LRA=11,aresample=48000,alimiter=limit=0.75:level=false[a]",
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
def still(t, n):
    """Preview one vertical frame at film time t (for checking framing and words)."""
    a, b, header = PARTS[n - 1]; i = int(round(t * FPS))
    fr = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.3f}", "-i", SRC, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True).stdout
    fr = np.frombuffer(fr, np.uint8).reshape(H4, W4, 3); i0 = int(a * FPS); wx, wy = window(i0, int(b * FPS)); x0, y0 = wx[i - i0], wy[i - i0]; P = bubble_plan(i0, wx, wy)
    img = Image.fromarray(crop(fr, x0, y0)).convert("RGBA")
    img.alpha_composite(end_card(t) if t >= 540 else words(t, i, header, n == len(PARTS))); bubble(img, i, P)
    st = sub_start(n)
    if st is not None: subscribe.draw(img, t - st, "pl", subscribe.PX_SHORT, subscribe.CX_SHORT, subscribe.BY_SHORT)
    return img.convert("RGB")
if __name__ == "__main__" and sys.argv[1:2] == ["still"]:
    os.makedirs(f"{OUT}/stills", exist_ok=True)
    for tt in sys.argv[2:]:
        t = float(tt); n = next(k + 1 for k, p in enumerate(PARTS) if p[0] <= t < p[1]); still(t, n).save(f"{OUT}/stills/pl_{t:.1f}.jpg", quality=88)
    sys.exit(0)
if __name__ == "__main__":
    for n in (map(int, sys.argv[1:]) if len(sys.argv) > 1 else range(1, len(PARTS) + 1)): make(n)
