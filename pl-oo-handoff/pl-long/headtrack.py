"""Measures the figure's head in the clean PL film from its pixels (the figure is saturated cobalt blue): for each bubble frame, the blue blob
nearest the scene's figTop, its top row, and the head's centre and radius (the widest part above the neck). Cached in work/bubble_heads.json."""
import json, os, subprocess, sys
import numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, ".."))
import bubbles
SRC = os.path.join(HERE, "../previews/pl-long-4k-clean.mp4"); CACHE = os.path.join(HERE, "work/bubble_heads.json")
FPS, S = 30, 4                       # analyse at 960x540 (4K / 4)
def blue(fr):
    f = fr.astype(np.int16); r, g, b = f[..., 0], f[..., 1], f[..., 2]
    m = ((b - r > 45) & (b - g > 25) & (b > 70)).astype(np.uint8)
    return cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
def head(fr, hint):
    """(top x, top y, radius) in 4K pixels, or None. hint = scene figTop in 4K."""
    m = blue(fr); n, lab, st, cen = cv2.connectedComponentsWithStats(m, 8)
    best = None
    for k in range(1, n):
        x, y, w, h, a = st[k]
        if a < 25: continue
        hx, hy = hint[0] / S, hint[1] / S
        d = max(0, x - hx, hx - (x + w)) + max(0, y - hy, hy - (y + h)) - a * 1e-4   # distance from the hint to the blob's box; bigger wins ties
        if best is None or d < best[0]: best = (d, k)
    if best is None or best[0] > 60: return None
    k = best[1]; x, y, w, h, a = st[k]; blob = lab[y:y + h, x:x + w] == k
    widths = blob.sum(1); top = int(np.argmax(widths > 0))
    # the head: from the top down to the narrowest row (neck) after the first widest row, searching at most 0.6 of the blob height
    lim = top + max(3, int(0.6 * h)); wmax = 0; neck = None
    for yy in range(top, min(lim, h)):
        wmax = max(wmax, widths[yy])
        if wmax >= 4 and widths[yy] < 0.75 * wmax: neck = yy; break
    if neck is None: neck = min(lim, h) - 1
    rows = blob[top:neck + 1]; ys, xs = np.nonzero(rows)
    if len(xs) == 0: return None
    cx = x + xs.mean(); r = max(widths[top:neck + 1].max() / 2, (neck - top) / 2)
    return (float(cx * S), float((y + top) * S), float(r * S))
def measure():
    if os.path.exists(CACHE):
        c = json.load(open(CACHE))
        if c.get("key") == repr(bubbles.PL): return {int(k): v for k, v in c["heads"].items()}
    import json as _j
    F = {}
    for fn in sorted(os.listdir(os.path.join(HERE, "exp2/frames"))):
        for f in _j.load(open(os.path.join(HERE, "exp2/frames", fn))): F[f["i"]] = f
    out = {}
    for a, d, s in bubbles.PL:
        i0, i1 = int(round(a * FPS)), int(round((a + d) * FPS)); n = i1 - i0 + 1
        raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{i0 / FPS:.3f}", "-i", SRC, "-frames:v", str(n), "-vf", "scale=960:540",
                              "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True).stdout
        fr = np.frombuffer(raw, np.uint8).reshape(-1, 540, 960, 3)
        for j in range(min(n, len(fr))):
            ft = F.get(i0 + j, {}).get("figTop", [1280, 720, 0]); h = head(fr[j], (ft[0] * 1.5, ft[1] * 1.5))
            if h: out[i0 + j] = h
    json.dump({"key": repr(bubbles.PL), "heads": out}, open(CACHE, "w"))
    return out
if __name__ == "__main__":
    H = measure()
    for a, d, s in bubbles.PL:
        fr = [H.get(i) for i in range(int(round(a * FPS)), int(round((a + d) * FPS)) + 1)]
        ok = [f for f in fr if f]
        print(f"{a:6.1f} found {len(ok)}/{len(fr)}", [round(v) for v in ok[len(ok) // 2]] if ok else None, s.splitlines()[0])
