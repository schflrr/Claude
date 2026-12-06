"""Final OO encode with the illustrations: the comp.py final parts, with the frames `comp.py art` re-rendered (work/art/NNNNN.jpg)
swapped in, then the finishing chain (slow push-in on the still path diagrams in E; the thin-ring shimmer at 7:35-7:42
smoothed frame-exactly here) and the owner's score mixed to -16 LUFS.
Usage: python encode_art.py [SOUND.wav] [OUT.mp4]"""
import os, sys, subprocess, numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); os.chdir(HERE)
W, H, N = 3840, 2160, 14550
SOUND = sys.argv[1] if len(sys.argv) > 1 else "work/sound_music.wav"
OUT = sys.argv[2] if len(sys.argv) > 2 else "../previews/oo-black-hole-long-4k-music.mp4"
Z = "0.025*between(t,170,200)*(t-170)/30"
vf = f"scale=w='trunc(3840*(1+{Z})/2)*2':h='trunc(2160*(1+{Z})/2)*2':eval=frame:flags=bicubic,crop=3840:2160,setsar=1,format=yuv420p"
SM = (int(455 * 30), int(462 * 30))   # thin-ring shimmer: each frame becomes (prev + 2*this + next) / 4, here rather than in ffmpeg (tmix shifts timing)
src = subprocess.Popen(["ffmpeg", "-v", "error", "-f", "concat", "-safe", "0", "-i", "work/parts.txt", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
enc = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", "30", "-i", "-", "-i", SOUND,
                        "-filter_complex", f"[0:v]{vf}[v]", "-map", "[v]", "-map", "1:a", "-c:v", "libx264", "-preset", "medium", "-b:v", "5000k",
                        "-maxrate", "7500k", "-bufsize", "10000k", "-r", "30",
                        "-af", "loudnorm=I=-16:TP=-2.5:LRA=11,aresample=48000,alimiter=limit=0.7:attack=1:release=50:level=false",
                        "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-shortest", "-movflags", "+faststart", OUT], stdin=subprocess.PIPE)
sz = W * H * 3; swapped = 0
def get(i):
    buf = src.stdout.read(sz)
    if len(buf) < sz: raise SystemExit(f"short input at {i}")
    p = f"work/art/{i:05d}.jpg"
    if os.path.exists(p): global swapped; swapped += 1; return cv2.cvtColor(cv2.imread(p), cv2.COLOR_BGR2RGB)
    return np.frombuffer(buf, np.uint8).reshape(H, W, 3)
prev, cur = None, get(0)
for i in range(N):
    nxt = get(i + 1) if i + 1 < N else None
    out = cur
    if SM[0] <= i < SM[1] - 1 and prev is not None and nxt is not None:
        out = ((prev.astype(np.uint16) + 2 * cur.astype(np.uint16) + nxt.astype(np.uint16) + 2) // 4).astype(np.uint8)
    enc.stdin.write(out.tobytes()); prev, cur = cur, nxt
    if i % 1500 == 0: print("frame", i, flush=True)
enc.stdin.close(); enc.wait(); src.wait(); print("swapped", swapped, "ENCDONE", OUT)
