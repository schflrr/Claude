"""Draws the thought bubbles (../bubbles.py PL list) onto the clean PL film -> ../previews/pl-long-4k.mp4 (audio copied unchanged).
The bubble follows the top of the figure's head (exp2 figTop, smoothed over 0.5 s; held where the figure is briefly hidden)."""
import json, os, sys, subprocess
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); os.chdir(HERE); sys.path.insert(0, os.path.join(HERE, ".."))
import bubbles, subscribe
SRC, OUT, TMP = "../previews/pl-long-4k-clean.mp4", "../previews/pl-long-4k.mp4", "work/bubbles_video.mp4"
W, H, FPS = 3840, 2160, 30
F = {}
for fn in sorted(os.listdir("exp2/frames")):
    for f in json.load(open(f"exp2/frames/{fn}")): F[f["i"]] = f
def heads():
    """frame -> (bubble index, local time, (head top x, y, head radius)) in 4K. Measured from the film's pixels (headtrack.py) where the
    blue figure is found in most frames of the bubble (gaps filled from neighbours); else from the scene's figTop with radius 0.22 of the
    figure's height. Smoothed over 0.5 s."""
    import headtrack
    HP = headtrack.measure(); out = {}
    for k, (a, d, s) in enumerate(bubbles.PL):
        i0, i1 = int(round(a * FPS)), int(round((a + d) * FPS)); idx = list(range(i0, i1 + 1))
        if sum(i in HP for i in idx) >= 0.8 * len(idx):
            pts = [tuple(HP[i]) if i in HP else None for i in idx]
        else:
            pts = []
            for i in idx:
                v = F.get(i, {}).get("figTop", [0, 0, 0]); ft = F.get(i, {}).get("figFoot", [0, 0, 0])
                pts.append((v[0] * 1.5, v[1] * 1.5, 0.22 * max(0.0, ft[1] - v[1]) * 1.5 if ft[2] else 60.0)
                           if v[2] and 0 < v[0] < 2560 and 0 < v[1] < 1440 else None)
        good = [j for j, p in enumerate(pts) if p]
        pts = [pts[j] if pts[j] else pts[min(good, key=lambda g: abs(g - j))] for j in range(len(pts))]
        P = np.array(pts); ker = np.ones(15) / 15
        sm = np.stack([np.convolve(np.pad(P[:, c], 7, mode="edge"), ker, "valid") for c in range(3)], 1)
        for j, i in enumerate(idx): out[i] = (k, (i - i0) / FPS, tuple(sm[j]))
    return out
def plan():
    """frame -> (bubble index, local time, cx, cy, dots) in the 4K film."""
    B = heads(); out = {}
    for k in range(len(bubbles.PL)):
        fr = sorted(i for i in B if B[i][0] == k); a, d, s = bubbles.PL[k]
        for i, (cx, cy, dots) in zip(fr, bubbles.track([B[i][2] for i in fr], s, W, H, 1.0, 300)): out[i] = (k, B[i][1], cx, cy, dots)
    return out
if __name__ == "__main__":
    B = plan(); N = int(float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", SRC])) * FPS + 0.5)
    dec = subprocess.Popen(["ffmpeg", "-v", "error", "-i", SRC, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    enc = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                            "-c:v", "libx264", "-preset", "medium", "-b:v", "5000k", "-maxrate", "7500k", "-bufsize", "10000k", "-pix_fmt", "yuv420p", TMP],
                           stdin=subprocess.PIPE)
    n = 0
    while True:
        buf = dec.stdout.read(W * H * 3)
        if len(buf) < W * H * 3: break
        su = [n / FPS - a0 for a0 in subscribe.WHEN["pl"] if 0 <= n / FPS - a0 <= subscribe.DUR]
        if n in B or su:
            lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            if n in B: k, u, cx, cy, dots = B[n]; a, d, s = bubbles.PL[k]; bubbles.draw(lay, s, u, d, 1.0, cx, cy, dots)
            for u in su: subscribe.draw(lay, u, "pl", subscribe.PX_FILM, W / 2, subscribe.BY_FILM)
            bb = lay.getbbox()
            if bb:
                fr = np.frombuffer(buf, np.uint8).reshape(H, W, 3).copy(); x0, y0, x1, y1 = bb
                L = np.asarray(lay.crop(bb), np.float32); al = L[..., 3:] / 255
                fr[y0:y1, x0:x1] = (fr[y0:y1, x0:x1] * (1 - al) + L[..., :3] * al + 0.5).astype(np.uint8); buf = fr.tobytes()
        enc.stdin.write(buf); n += 1
        if n % 900 == 0: print("frame", n, "of", N, flush=True)
    enc.stdin.close(); enc.wait(); dec.wait()
    # sound: the film's mix with the Like/Subscribe sound under it at each prompt
    dur = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", SRC]))
    sfx = "work/subscribe_sfx.wav"; subscribe.write_wav(sfx, subscribe.track("pl", dur, subscribe.WHEN["pl"]))
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", TMP, "-i", SRC, "-i", sfx, "-filter_complex",
                    f"[2:a]aformat=channel_layouts=stereo,volume={subscribe.SFX_GAIN}dB[s];[1:a][s]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.84:level=false[a]",
                    "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-movflags", "+faststart", OUT], check=True)
    print("BUBBLEFILMDONE", n, flush=True)
