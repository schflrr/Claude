"""Read NASA's clock tracks (SVS 14576 Times videos): local (camera) time and coordinate (far-away) time, every 0.5 s of clip.
Usage: python clocks.py plunge|flyby  -> work/clock_<name>.json  [[clip_t, local_s, coord_s or None, blueshift], ...]"""
import sys, subprocess, json, re, cv2, numpy as np
name = sys.argv[1]
src = {"plunge": "src/14576_BH_Plunge_Times_900x480_60.mp4", "flyby": "src/14576_BH_FlyBy_Timess_900x480_60.mp4"}[name]
cap = cv2.VideoCapture(src); n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)); out = []
def secs(s):
    s = s.replace("O", "0")
    m = re.match(r"(\d+):(\d+):(\d+(?:\.\d+)?)", s)
    return None if not m or s.startswith("99:99") else int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3])
for i in range(0, n, 60):
    cap.set(cv2.CAP_PROP_POS_FRAMES, i); ok, fr = cap.read()
    if not ok: break
    g = cv2.cvtColor(fr, cv2.COLOR_BGR2GRAY); g = cv2.resize(255 - g, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    cv2.imwrite("work/times/t.png", g)
    txt = subprocess.run(["tesseract", "work/times/t.png", "-", "--psm", "6"], capture_output=True, text=True).stdout
    txt = txt.replace(" ", "")
    lt = re.search(r"l[o0]cal.*?:([\dO]{2}:[\dO]{2}:[\dO.]+)", txt); ct = re.search(r"c[o0]{1,2}rd.*?:([\dO]{2}:[\dO]{2}:[\dO.]+)", txt); bs = re.search(r"blueshift:([\d.]+)", txt)
    out.append([i / 60, secs(lt[1]) if lt else None, secs(ct[1]) if ct else None, float(bs[1]) if bs else None])
json.dump(out, open(f"work/clock_{name}.json", "w"))
print(name, len(out), out[:3], out[-3:])
