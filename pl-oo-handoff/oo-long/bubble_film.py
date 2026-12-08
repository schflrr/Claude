"""Draws the thought bubbles (../bubbles.py OO list) onto the OO film (music version) -> same name; the clean one is kept as *-clean.mp4."""
import os, sys, subprocess
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); os.chdir(HERE); sys.path.insert(0, os.path.join(HERE, ".."))
import bubbles, subscribe
SRC, OUT, TMP = "../previews/oo-black-hole-long-4k-music-clean.mp4", "../previews/oo-black-hole-long-4k-music.mp4", "work/bubbles_video.mp4"
W, H, FPS = 3840, 2160, 30
if __name__ == "__main__":
    B = {}
    for k, (a, d, s, pts) in enumerate(bubbles.OO):
        fr = list(range(int(round(a * FPS)), int(round((a + d) * FPS)) + 1))
        for i, (cx, cy, dots) in zip(fr, bubbles.track([bubbles.head_at(pts, i / FPS) for i in fr], s, W, H, 1.0, 300)): B[i] = (k, i / FPS - a, cx, cy, dots)
    dec = subprocess.Popen(["ffmpeg", "-v", "error", "-i", SRC, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    enc = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                            "-c:v", "libx264", "-preset", "medium", "-b:v", "5000k", "-maxrate", "7500k", "-bufsize", "10000k", "-pix_fmt", "yuv420p", TMP],
                           stdin=subprocess.PIPE)
    n = 0
    while True:
        buf = dec.stdout.read(W * H * 3)
        if len(buf) < W * H * 3: break
        su = [n / FPS - a0 for a0 in subscribe.WHEN["oo"] if 0 <= n / FPS - a0 <= subscribe.DUR]
        if n in B or su:
            lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            if n in B: k, u, cx, cy, dots = B[n]; a, d, s, _ = bubbles.OO[k]; bubbles.draw(lay, s, u, d, 1.0, cx, cy, dots)
            for u in su: subscribe.draw(lay, u, "oo", subscribe.PX_FILM, W / 2, subscribe.BY_FILM)
            bb = lay.getbbox()
            if bb:
                fr = np.frombuffer(buf, np.uint8).reshape(H, W, 3).copy(); x0, y0, x1, y1 = bb
                L = np.asarray(lay.crop(bb), np.float32); al = L[..., 3:] / 255
                fr[y0:y1, x0:x1] = (fr[y0:y1, x0:x1] * (1 - al) + L[..., :3] * al + 0.5).astype(np.uint8); buf = fr.tobytes()
        enc.stdin.write(buf); n += 1
        if n % 900 == 0: print("frame", n, flush=True)
    enc.stdin.close(); enc.wait(); dec.wait()
    # sound: the film's mix with the Like/Subscribe sound under it at each prompt
    dur = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", SRC]))
    sfx = "work/subscribe_sfx.wav"; subscribe.write_wav(sfx, subscribe.track("oo", dur, subscribe.WHEN["oo"]))
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", TMP, "-i", SRC, "-i", sfx, "-filter_complex",
                    f"[2:a]aformat=channel_layouts=stereo,volume={subscribe.SFX_GAIN}dB[s];[1:a][s]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.84:level=false[a]",
                    "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-movflags", "+faststart", OUT], check=True)
    print("BUBBLEFILMDONE", n, flush=True)
