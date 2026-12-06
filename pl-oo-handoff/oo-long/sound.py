"""OO long episode sound (485 s, no narration; all synthesized here unless MUSIC=path gives a score bed):
a slow indigo pad that changes colour per chapter, cabin room tone inside the ship, yoke detents and servo, radio key clicks,
the receiver's pings, soft air on hard cuts. The crossing (349.67 s) is the quietest moment. Usage: python sound.py OUT.wav"""
import os, sys, wave, subprocess, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from edit import SHOTS, PULSES, shot, cockpit
OUT = sys.argv[1]; SR = 48000; DUR = 485.0; n = int(SR * DUR); t = np.arange(n, dtype=np.float32) / SR
rng = np.random.default_rng(3); L = np.zeros(n, np.float32); R = np.zeros(n, np.float32)
def env(a, b, ri, ro):
    x = np.clip((t - a) / max(ri, 1e-3), 0, 1) * np.clip((b - t) / max(ro, 1e-3), 0, 1); return x * x * (3 - 2 * x)
def lp(x, k): return np.convolve(x, np.ones(k, np.float32) / k, "same")
def put(at, s, pan=0.0):
    i = int(at * SR); s = s[: max(0, n - i)]; L[i:i + len(s)] += s * (1 - pan); R[i:i + len(s)] += s * (1 + pan)
CROSS = 349.67
MUSIC = os.environ.get("MUSIC")
# ---- score: one breathing pad per chapter (D minor colours, lifting for the flyby, darkest for the plunge)
CH = [(0, 22, [73.42, 110.0, 146.83, 174.61, 220.0]), (22, 80, [73.42, 110.0, 146.83, 174.61, 220.0, 329.63]),
      (80, 170, [65.41, 98.0, 130.81, 155.56, 196.0, 293.66]), (170, 200, [73.42, 110.0, 146.83, 220.0]),
      (200, 290, [82.41, 123.47, 164.81, 196.0, 246.94, 329.63]), (290, 390, [61.74, 92.5, 123.47, 146.83, 185.0]),
      (390, 425, [73.42, 110.0, 220.0]), (425, 462, [55.0, 82.41, 110.0, 130.81]), (462, 485, [73.42, 110.0, 146.83, 174.61, 220.0, 293.66])]
if not MUSIC:
    for k, (a, b, chord) in enumerate(CH):
        i0, i1 = int(max(0, a - 2) * SR), int(min(DUR, b + 2) * SR); tt = t[i0:i1]
        pad = sum(np.sin(2 * np.pi * f * tt + 0.7 * np.sin(2 * np.pi * 0.07 * (j + 1) * tt + k)) * (0.5 if f < 120 else 0.22 / (1 + 0.1 * j)) for j, f in enumerate(chord))
        lv = 0.24 * env(a, b, 2.0 if k else 1.0, 2.0)[i0:i1]
        L[i0:i1] += pad * lv; R[i0:i1] += np.roll(pad, 260) * lv
lvl = np.ones(n, np.float32)
lvl *= 1 - 0.55 * env(0, 14, 0.01, 0.5)                          # cold open: room sounds lead
lvl *= 1 - 0.85 * env(390, 425, 0.4, 0.4)                        # far away: nearly silent but for the pings
lvl *= 1 - env(CROSS - 4.0, CROSS + 2.5, 2.5, 3.0)                # quietest at the crossing
lvl *= 1 - 0.6 * env(437, 462, 1.0, 1.0)                          # inside: a thin tone remains
L *= lvl; R *= lvl
sub = 0.22 * np.sin(2 * np.pi * 36.7 * t) * env(30, 48, 2.0, 2.0); L += sub; R += sub    # scale: a low swell under "4.3 million Suns"
# ---- cabin room tone, only while we're inside the ship
inside = np.array([1.0 if cockpit(x / 30) else 0.0 for x in range(int(DUR * 30))], np.float32)
inside = np.convolve(inside, np.ones(6) / 6, "same"); inside = np.repeat(inside, SR // 30)[:n]
room = lp(rng.standard_normal(n).astype(np.float32), 160) * 2.2 * inside * (1 - 0.85 * env(CROSS - 3, CROSS + 2, 2.0, 2.5)); L += room; R += room
def click(at, amp=0.6, f=2400, dec=0.008, pan=0.2):
    m = int(0.06 * SR); tt = np.arange(m) / SR; put(at, (np.sin(2 * np.pi * f * tt) * 0.6 + rng.standard_normal(m) * 0.5) * np.exp(-tt / dec) * amp, pan)
# the yoke in the cold open: a detent as it starts to turn, the servo while the ship answers, a detent at full turn
click(1.62, 0.7, 1800, 0.01, 0.3); click(3.35, 0.5, 2100, 0.008, 0.3)
whir = np.sin(2 * np.pi * (180 + 90 * env(1.6, 5.0, 1.2, 1.0)) * t) * 0.06 * env(1.65, 5.2, 0.3, 0.6); L += whir * 0.8; R += whir * 1.2
click(8.1, 0.35, 1900, 0.008, 0.3)                                 # easing back off
# rewind: a reversed swell under "Earlier"
sw = lp(rng.standard_normal(n).astype(np.float32), 30) * env(14.0, 17.5, 3.0, 0.2) * 1.4; L += sw; R += sw
# the receiver's pings: fainter and further apart
for p, a in PULSES:
    m = int(0.6 * SR); tt = np.arange(m) / SR; put(p, np.sin(2 * np.pi * 880 * tt) * np.exp(-tt / 0.14) * 0.35 * a)
# the message: key clicks and a short carrier tone in the cockpit
for p in (427.6, 429.4, 431.2):
    click(p - 0.05, 0.5, 3000, 0.006, -0.3)
    m = int(0.24 * SR); tt = np.arange(m) / SR; put(p, np.sin(2 * np.pi * 1200 * tt) * 0.12 * np.minimum(1, tt / 0.01) * np.exp(-np.maximum(0, tt - 0.16) / 0.02), -0.2)
# the clocks counting up together (F4), then stopping on their numbers
for k in range(28):
    click(269.0 + k * 0.1, 0.12 * (1 - k / 40), 4200, 0.003, -0.4); click(269.05 + k * 0.1, 0.12 * (1 - k / 40), 3900, 0.003, 0.4)
# soft air on hard cuts (not across the crossing: G3 runs through)
for k, a, b in SHOTS[1:]:
    m = int(0.4 * SR); tt = np.arange(m) / SR; put(a, lp(rng.standard_normal(m).astype(np.float32), 40) * np.exp(-tt / 0.1) * 0.5)
st = np.stack([L, R], -1); st /= np.abs(st).max() / 0.8
if MUSIC:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", MUSIC, "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"], capture_output=True).stdout
    mu = np.frombuffer(raw, np.float32).reshape(-1, 2)[:n]; m = len(mu)
    st[:m] += mu * (float(os.environ.get("MUSIC_GAIN", "0.35")) * lvl[:m] * env(0, DUR, 0.05, 4)[:m])[:, None]; st /= max(1.0, np.abs(st).max() / 0.95)
with wave.open(OUT, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(st, -1, 1) * 32767).astype(np.int16).tobytes())
print("ok", OUT)
