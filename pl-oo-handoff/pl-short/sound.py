"""PL preview sound: practical sounds (keys on tile, clay steps, rung contact), a soft shrink 'fwip', story-clock ticks, a restrained score."""
import numpy as np, wave
SR = 48000; DUR = 42.0; n = int(SR * DUR); t = np.arange(n) / SR; rng = np.random.default_rng(5)
def env(a, b, ri, ro):
    x = np.clip((t - a) / max(ri, 1e-3), 0, 1) * np.clip((b - t) / max(ro, 1e-3), 0, 1); return x * x * (3 - 2 * x)
L = np.zeros(n); R = np.zeros(n)
def put(at, s, pan=0.0):
    i = int(at * SR); s = s[: max(0, n - i)]; L[i:i + len(s)] += s * (1 - pan); R[i:i + len(s)] += s * (1 + pan)
def metal(at, amp, dec=0.25, base=2600):  # inharmonic key ring
    m = int(0.8 * SR); tt = np.arange(m) / SR; s = np.zeros(m)
    for k, f in enumerate([1.0, 2.76, 5.40, 8.93]): s += np.sin(2 * np.pi * base * f * (1 + 0.003 * rng.standard_normal()) * tt) * np.exp(-tt / (dec / (1 + k))) / (1 + k)
    s += rng.standard_normal(m) * np.exp(-tt / 0.004) * 0.6; put(at, s * amp, 0.2)
def tap(at, amp, f=180, dec=0.03, pan=0.0):  # soft clay step / contact
    m = int(0.2 * SR); tt = np.arange(m) / SR
    s = (np.sin(2 * np.pi * f * tt) + 0.5 * rng.standard_normal(m) * np.exp(-tt / 0.004)) * np.exp(-tt / dec); put(at, s * amp, pan)
def fwip(at):  # shrink: a quick falling air tone
    m = int(0.45 * SR); tt = np.arange(m) / SR; f = 900 * np.exp(-tt * 5) + 140
    ph = 2 * np.pi * np.cumsum(f) / SR; s = np.sin(ph) * np.sin(np.pi * np.minimum(1, tt / 0.45)) * 0.35
    nz = rng.standard_normal(m); nz = np.convolve(nz, np.ones(30) / 30, "same") * np.exp(-tt / 0.15) * 0.25; put(at, s + nz)
# score: a restrained graphite pad, low under each beat, thinning to near silence before the reveal, opening at the pull back
chord = [65.41, 98.0, 130.81, 155.56, 196.0, 293.66]
pad = sum(np.sin(2 * np.pi * f * t + 0.6 * np.sin(2 * np.pi * 0.07 * (k + 1) * t)) * (0.5 if f < 110 else 0.2) for k, f in enumerate(chord))
lvl = 0.30 * env(0, 42, 1.5, 0.6) * (1 - 0.7 * env(33.8, 37.0, 0.3, 0.2)) + 0.35 * env(37.0, 42.0, 1.2, 0.8)
L += pad * lvl; R += np.roll(pad, 300) * lvl
hi = np.sin(2 * np.pi * 523.25 * t) * 0.08 * env(37.4, 42.0, 1.5, 0.8); L += hi; R += hi
# keys: drop at 0.55, land ~0.88, bounce ~1.03, slide to 1.73
metal(0.05, 0.06, 0.15)
metal(0.60, 0.9, 0.35); metal(0.75, 0.45, 0.25, 2900)
slide = np.convolve(rng.standard_normal(n), np.ones(8) / 8, "same") * env(0.77, 1.45, 0.05, 0.3) * 0.12; L += slide; R += slide
for ts in [6.0, 14.6, 21.4, 28.2, 34.6]: fwip(ts)
# story-clock ticks: the last three seconds before each shrink, very soft
for ts in [6.0, 14.6, 21.4, 28.2, 34.6]:
    for k in (3, 2, 1):
        if ts - k > 0.2: tap(ts - k, 0.10, 1800, 0.006)
# C1: a cloth shift as the figure leans to look down; C2: rung contact and the second foot
cl = np.convolve(rng.standard_normal(n), np.ones(60) / 60, "same") * env(7.4, 8.4, 0.3, 0.5) * 0.25; L += cl; R += cl
tap(11.8, 0.55, 140, 0.05); tap(12.3, 0.4, 150, 0.04); tap(12.7, 0.15, 300, 0.02); tap(13.05, 0.15, 300, 0.02)
# steps: tile clicks for the coin-sized figure, softer fibre steps after
for k in range(int((20.4 - 16.3) * 4)): tap(16.3 + k / 4.0 + 0.06, 0.22, 900, 0.012, 0.1 * (-1) ** k)
for k in range(int((27.4 - 25.6) * 4)): tap(25.6 + k / 4.0 + 0.06, 0.12, 1400, 0.008)
for k in range(int((30.6 - 28.6) * 4.4)): tap(28.6 + k / 4.4 + 0.06, 0.06, 2200, 0.005)
# the drop: a low glassy hum as the camera finds it
L += np.sin(2 * np.pi * 220 * t) * 0.06 * env(30.6, 33.6, 1.0, 0.2); R += np.sin(2 * np.pi * 221.5 * t) * 0.06 * env(30.6, 33.6, 1.0, 0.2)
for c in (3.6, 6.6, 10.2, 13.6, 20.4, 27.4, 33.6):
    m = int(0.3 * SR); tt = np.arange(m) / SR; put(c, np.convolve(rng.standard_normal(m), np.ones(40) / 40, "same") * np.exp(-tt / 0.08) * 0.15)
st = np.stack([L, R], -1); st /= np.abs(st).max() / 0.8
with wave.open("work/sound.wav", "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((st * 32767).astype(np.int16).tobytes())
print("ok")
