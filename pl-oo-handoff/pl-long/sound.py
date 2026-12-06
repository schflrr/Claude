"""PL long film sound (550 s, no narration): a restrained original score that changes colour per chapter, intimate practical
sounds (keys on tile, clay steps paced from the figure's real motion, fibre brushing, the water's skin, the ant), a low pulse and a
beat of silence at every shrink, soft ticks for the last 3 s of each countdown. Shrink 7 and chapter 8 (433-470 s) are fully silent;
the score comes back softly in the pull-back. Usage: python sound.py EXP OUT.wav"""
import json, os, sys, wave, numpy as np
EXP, OUT = sys.argv[1], sys.argv[2]
SR = 48000; DUR = 550.0; n = int(SR * DUR); t = np.arange(n, dtype=np.float32) / SR; rng = np.random.default_rng(11)
L = np.zeros(n, np.float32); R = np.zeros(n, np.float32)
def env(a, b, ri, ro):
    x = np.clip((t - a) / max(ri, 1e-3), 0, 1) * np.clip((b - t) / max(ro, 1e-3), 0, 1); return x * x * (3 - 2 * x)
def put(at, s, pan=0.0):
    i = int(at * SR); s = s[: max(0, n - i)]; L[i:i + len(s)] += s * (1 - pan); R[i:i + len(s)] += s * (1 + pan)
def smooth_noise(m, k): return np.convolve(rng.standard_normal(m), np.ones(k) / k, "same")
def metal(at, amp, dec=0.25, base=2600):
    m = int(0.8 * SR); tt = np.arange(m) / SR; s = np.zeros(m)
    for k, f in enumerate([1.0, 2.76, 5.40, 8.93]): s += np.sin(2 * np.pi * base * f * (1 + 0.003 * rng.standard_normal()) * tt) * np.exp(-tt / (dec / (1 + k))) / (1 + k)
    s += rng.standard_normal(m) * np.exp(-tt / 0.004) * 0.6; put(at, s * amp, 0.2)
def tap(at, amp, f=180, dec=0.03, pan=0.0):
    m = int(0.2 * SR); tt = np.arange(m) / SR
    s = (np.sin(2 * np.pi * f * tt) + 0.5 * rng.standard_normal(m) * np.exp(-tt / 0.004)) * np.exp(-tt / dec); put(at, s * amp, pan)
def pulse(at):   # the shrink: a low soft pulse with a short falling air tone
    m = int(1.2 * SR); tt = np.arange(m) / SR
    s = np.sin(2 * np.pi * 48 * tt) * np.exp(-tt / 0.35) * 0.9 + np.sin(2 * np.pi * (700 * np.exp(-tt * 6) + 120) * tt) * np.exp(-tt / 0.18) * 0.18
    put(at, s)
def swell(a, b, amp, k=60): s = smooth_noise(n, k) * env(a, b, (b - a) * 0.4, (b - a) * 0.5) * amp; L[:] += s; R[:] += np.roll(s, 200)

SHRINK = [9.65, 89.65, 159.65, 229.65, 299.65, 379.65]           # shrink 7 (434.65) is silent
SILENT = (433.0, 470.0)
RUN_ENDS = SHRINK
# ---- score: one slowly breathing pad per chapter (graphite, low), each a little higher and thinner as the world gets smaller
chapters = [(0, 10, [65.41, 98.0, 130.81, 155.56, 196.0]), (10, 90, [65.41, 98.0, 130.81, 155.56, 196.0, 293.66]),
            (90, 160, [73.42, 110.0, 146.83, 174.61, 220.0]), (160, 230, [61.74, 92.5, 123.47, 146.83, 185.0, 277.18]),
            (230, 300, [82.41, 123.47, 164.81, 196.0, 246.94]), (300, 380, [87.31, 130.81, 174.61, 220.0, 261.63, 349.23]),
            (380, 433, [98.0, 146.83, 196.0, 233.08, 293.66, 392.0]), (470, 550, [65.41, 98.0, 130.81, 164.81, 196.0, 261.63, 329.63])]
MUSIC = os.environ.get("MUSIC")   # a music bed replaces the synth pads (the practical sounds stay)
for k, (a, b, chord) in enumerate([] if MUSIC else chapters):
    i0, i1 = int(max(0, a - 2) * SR), int(min(DUR, b + 2) * SR); tt = t[i0:i1]
    pad = sum(np.sin(2 * np.pi * f * tt + 0.6 * np.sin(2 * np.pi * 0.05 * (j + 1) * tt + k)) * (0.5 if f < 110 else 0.2 / (1 + 0.15 * j)) for j, f in enumerate(chord))
    lv = (0.22 if k < 7 else 0.28) * env(a, b, 1.8 if k else 0.8, 1.8)[i0:i1]
    L[i0:i1] += pad * lv; R[i0:i1] += np.roll(pad, 300) * lv
# the pull-back's single high voice as the floor appears, and the end-card tail
hi = (0 if MUSIC else 1) * (np.sin(2 * np.pi * 523.25 * t) + 0.4 * np.sin(2 * np.pi * 659.25 * t)) * 0.06 * env(505, 548, 6, 4); L += hi; R += hi
# a beat of silence after every pulse: duck the bed, then the pulse sits alone
duck = np.ones(n, np.float32)
for s in SHRINK: duck *= 1 - 0.9 * env(s - 0.15, s + 1.1, 0.12, 0.6)
L *= duck; R *= duck
for s in SHRINK:
    pulse(s)
    for k in (3, 2, 1): tap(s - k, 0.08, 1800, 0.006)
# ---- practical sounds
metal(0.55, 0.9, 0.35); metal(0.71, 0.45, 0.25, 2900)                      # keys hit the tile, bounce
sl = smooth_noise(n, 8) * env(0.73, 1.5, 0.05, 0.3) * 0.12; L += sl; R += sl   # and skid
# steps, paced from the figure's motion in the export (size-dependent: big and woody early, tiny and dry later)
F = {}
for b in range(110):
    for f in json.load(open(f"{EXP}/frames/B{b:03d}.json")): F[f["i"]] = f
pos = np.array([F[i]["figPos"] for i in range(16500)]); sc = np.array([F[i]["figScale"] * 1.75 for i in range(16500)])
spd = np.r_[0, np.linalg.norm(np.diff(pos, axis=0), axis=1) * 30] / np.maximum(sc, 1e-12)   # body heights per second
shots = np.array([F[i]["shot"] for i in range(16500)])
# footsteps land where the feet land: the walk phase from the scene (a foot strikes at each pi/2 + k*pi), only while the figure is on screen
def on_screen(f):
    m = f.get("figMid"); return bool(f.get("figVis", True) and m and m[2] and -50 < m[0] < f["W"] + 50 and -50 < m[1] < 1490)
def step_sound(ti, size, pan):
    lvl = float(np.clip(0.10 + 0.05 * np.log10(size / 1e-6), 0.03, 0.32)); f0 = float(np.clip(160 * (1.2 / size) ** 0.12, 160, 2600))
    tap(ti, lvl, f0, 0.03 if size > 0.1 else 0.012, pan)
nsteps = 0
for i in range(1, 16500):
    a, b = F[i - 1].get("ph"), F[i].get("ph"); ti = i / 30
    if not (a and b) or b["amp"] < 0.08 or SILENT[0] <= ti < SILENT[1] or not on_screen(F[i]): continue
    ka, kb = np.floor((a["ph"] - np.pi / 2) / np.pi), np.floor((b["ph"] - np.pi / 2) / np.pi)
    if kb > ka:   # the strike falls between the two frames: place it at the exact crossing
        u = ((kb * np.pi + np.pi / 2) - a["ph"]) / max(b["ph"] - a["ph"], 1e-9); step_sound((i - 1 + u) / 30, sc[i], 0.15 * (-1) ** int(kb)); nsteps += 1
# events from the scene: landings, the slip, each tug on the water, the hand coming free
for i in range(16500):
    for e in F[i].get("ev") or []:
        ti, size = i / 30, sc[i]
        if e == "land": m = int(0.5 * SR); tt = np.arange(m) / SR; put(ti, smooth_noise(m, 20) * np.exp(-tt / 0.08) * 0.18); tap(ti, 0.22, float(np.clip(300 * (1.2 / size) ** 0.1, 200, 1400)), 0.02)
        elif e == "slip": m = int(0.35 * SR); tt = np.arange(m) / SR; put(ti, smooth_noise(m, 6) * np.exp(-tt / 0.1) * 0.12, 0.2)
        elif e == "tug": m = int(0.7 * SR); tt = np.arange(m) / SR; put(ti, np.sin(2 * np.pi * (240 + 90 * tt) * tt) * np.sin(np.pi * tt / 0.7) * 0.10)
        elif e == "free": m = int(0.6 * SR); tt = np.arange(m) / SR; put(ti, np.sin(2 * np.pi * (520 + 120 * np.exp(-tt * 8)) * tt) * np.exp(-tt / 0.15) * 0.18)
# the ant's feet: a dry tick per tripod step while it walks on screen (its leg phase follows the distance it walks)
aph = 0.0
for i in range(16500):
    f = F[i]; sp = f.get("antSpd") or 0; a = f.get("ant")
    if not a: aph = 0.0; continue
    old = aph; aph += sp / 30 / 0.00012
    if np.floor(aph / np.pi) > np.floor(old / np.pi) and a[2] and 0 < a[0] < f["W"] and 0 < a[1] < 1440: tap(i / 30, 0.03, 3200, 0.004, 0.35)
# chapter textures
swell(52, 80, 0.10, 40)            # cloth and wood on the climb down
swell(120, 150, 0.05, 80)          # crumb grit underfoot
for a, b in [(245, 263), (263, 309.5)]:   # the water: a low glassy hum, a stretched skin under the hand
    hum = (np.sin(2 * np.pi * 220 * t) + np.sin(2 * np.pi * 221.3 * t)) * 0.035 * env(a, b, 2, 1); L += hum; R += np.roll(hum, 120)
for at, f in [(263.6, 380), (280.8, 300)]:   # press, stick (the hand coming free is a scene event)
    m = int(0.6 * SR); tt = np.arange(m) / SR; put(at, np.sin(2 * np.pi * (f + 120 * np.exp(-tt * 8)) * tt) * np.exp(-tt / 0.15) * 0.18)
swell(330, 352, 0.06, 120)         # the flake drifting down: air
swell(380, 425, 0.03, 200)         # cell chapter: near-still
# end card: let the score tail out
st = np.stack([L, R], -1)
if not MUSIC: st[int(SILENT[0] * SR):int(SILENT[1] * SR)] = 0   # fully silent chapter (with music, the track's own hush carries it)
st /= np.abs(st).max() / 0.8
if MUSIC:   # the bed goes under the finished effects, dipping with them at each shrink
    import subprocess
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", MUSIC, "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"], capture_output=True).stdout
    mu = np.frombuffer(raw, np.float32).reshape(-1, 2)[:n]; m = len(mu); g = float(os.environ.get("MUSIC_GAIN", "0.35"))
    st[:m] += mu * (g * duck[:m] * env(0, DUR, 0.05, 6)[:m])[:, None]
    st /= max(1.0, np.abs(st).max() / 0.95)
with wave.open(OUT, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((st * 32767).astype(np.int16).tobytes())
print("ok", OUT, "steps", nsteps)
