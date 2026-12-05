"""Original score + practical sounds for the black-hole preview (all synthesized here)."""
import numpy as np, wave
SR = 48000; DUR = 42.0; n = int(SR * DUR); t = np.arange(n) / SR
rng = np.random.default_rng(3)
def env(a, b, r_in, r_out):
    x = np.clip((t - a) / max(r_in, 1e-3), 0, 1) * np.clip((b - t) / max(r_out, 1e-3), 0, 1); return x * x * (3 - 2 * x)
def lp(x, k):           # one-pole low-pass
    y = np.empty_like(x); a = 0.0
    c = np.exp(-2 * np.pi * k / SR)
    for i in range(0, len(x), 4800):
        seg = x[i:i + 4800]; out = np.empty_like(seg)
        for j, v in enumerate(seg): a = (1 - c) * v + c * a; out[j] = a
        y[i:i + 4800] = out
    return y
L = np.zeros(n); R = np.zeros(n)
# score: a slow indigo pad (D minor add9 voicing), exterior shots carry it; it thins before the crossing and stops on it
chord = [73.42, 110.0, 146.83, 174.61, 220.0, 329.63]
pad = sum(np.sin(2 * np.pi * f * t + 0.7 * np.sin(2 * np.pi * 0.09 * (k + 1) * t)) * (0.5 if f < 120 else 0.22) for k, f in enumerate(chord))
pad += 0.12 * np.sin(2 * np.pi * 440.0 * t) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.05 * t))
lvl = 0.55 * env(0.0, 42.0, 1.2, 0.1)
lvl *= 1 - 0.55 * env(0.0, 4.35, 0.01, 0.3)                       # cockpit open: score low, room sounds lead
lvl *= 1 - 0.85 * env(20.6, 25.85, 0.3, 0.3)                     # receiver: nearly silent but for the pulses
lvl *= 1 - 0.5 * env(25.85, 30.5, 0.3, 0.01)
lvl *= 1 - env(31.6, 34.05, 1.0, 0.01)                           # quietest at the crossing (32.7 s)
lvl *= 1 - 0.75 * env(34.05, 42.0, 0.01, 0.01)                   # after: only a thin tone remains
lvl += 0.10 * env(37.62, 42.0, 1.5, 1.2)
sub = 0.25 * np.sin(2 * np.pi * 36.7 * t) * env(6.5, 20.6, 2.0, 1.0)  # scale: a low swell under "4.3 million Suns"
L += pad * lvl + sub; R += np.roll(pad, 240) * lvl + sub
# cabin room tone (inside the ship only)
noise = rng.standard_normal(n)
room = lp(noise, 300) * 0.18 * (env(0, 4.35, 0.05, 0.05) + env(25.85, 37.62, 0.05, 0.05)) * (1 - 0.8 * env(31.8, 34.05, 0.8, 0.01))
L += room; R += room
def click(at, amp=0.6, f=2400, dec=0.008, pan=0.2):
    i = int(at * SR); m = int(0.06 * SR); tt = np.arange(m) / SR
    s = (np.sin(2 * np.pi * f * tt) * 0.6 + rng.standard_normal(m) * 0.5) * np.exp(-tt / dec) * amp
    L[i:i + m] += s * (1 - pan); R[i:i + m] += s * (1 + pan)
# the yoke: a detent click as it starts to turn, a servo whir while the ship answers, a second detent at the end
click(0.78, 0.7, 1800, 0.01, 0.3); click(2.0, 0.5, 2100, 0.008, 0.3)
whir = np.sin(2 * np.pi * (180 + 90 * env(0.8, 2.6, 0.6, 0.6)) * t) * 0.06 * env(0.85, 2.7, 0.2, 0.4)
L += whir * 0.8; R += whir * 1.2
# rewind: a reversed swell under "Earlier"
sw = lp(noise, 1500) * env(4.35, 6.0, 1.2, 0.15) * 0.5
L += sw; R += sw
# distant receiver: soft pings as each signal arrives, fainter and further apart (the receiver's own speaker)
for p, a in [(20.95, 1.0), (21.85, 0.62), (23.0, 0.36), (24.6, 0.17)]:
    i = int(p * SR); m = int(0.5 * SR); tt = np.arange(m) / SR
    s = np.sin(2 * np.pi * 880 * tt) * np.exp(-tt / 0.12) * 0.35 * a
    L[i:i + m] += s; R[i:i + m] += s
# the message: radio key clicks and a short carrier tone, inside the cockpit
for p in (34.55, 35.45, 36.35):
    click(p - 0.05, 0.5, 3000, 0.006, -0.3)
    i = int(p * SR); m = int(0.22 * SR); tt = np.arange(m) / SR
    s = np.sin(2 * np.pi * 1200 * tt) * 0.12 * np.minimum(1, tt / 0.01) * np.exp(-np.maximum(0, tt - 0.15) / 0.02)
    L[i:i + m] += s * 1.2; R[i:i + m] += s * 0.8
# cuts: a soft air move on each hard cut into a new view (not on the crossing: that shot runs through)
for c in (4.35, 6.5, 11.7, 16.0, 20.6, 25.85, 34.05, 37.62):
    i = int(c * SR); m = int(0.35 * SR); tt = np.arange(m) / SR
    s = lp(rng.standard_normal(m), 900) * np.exp(-tt / 0.09) * 0.12
    L[i:i + m] += s; R[i:i + m] += s
st = np.stack([L, R], -1); st /= max(1e-6, np.abs(st).max()) / 0.8
with wave.open("work/sound.wav", "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((st * 32767).astype(np.int16).tobytes())
print("ok")
