"""Black-hole preview edit: one timeline for cockpit, sky, receiver and text. Times in seconds at 30 fps."""
import math, json
FPS = 30; DUR = 42.0; N = int(DUR * FPS)
def sm(a, b, x):
    x = min(1.0, max(0.0, (x - a) / (b - a))); return x * x * (3 - 2 * x)
def lerp(a, b, u): return a + (b - a) * u
SHOTS = [("A", 0.0, 4.35), ("B", 4.35, 6.50), ("C", 6.50, 11.70), ("D", 11.70, 16.00), ("E", 16.00, 20.60),
         ("F", 20.60, 25.85), ("G", 25.85, 34.05), ("I", 34.05, 37.62), ("J", 37.62, 42.0)]
COPY = [(0.25, 4.15, "Can you still turn back?"), (4.55, 6.40, "Earlier"), (6.75, 11.55, "As heavy as\n4.3 million Suns."),
        (11.95, 15.85, "It bends starlight."), (16.25, 20.45, "Hot gas looks like a loop."), (20.85, 25.70, "The ship's light\nslowly fades."),
        (26.10, 30.35, "There's no wall ahead."), (30.70, 33.95, "You cross the edge."), (34.30, 37.50, "You send a message."),
        (37.90, 41.80, "Even light can't get out.")]
CHIPS = [(20.70, 25.80, "Far away"), (37.70, 41.95, "Far away")]
CROSS_SIM = 42.55
def shot(t):
    for k, a, b in SHOTS:
        if a <= t < b: return k, a, b
    return SHOTS[-1]
def sky(t):
    """sim time (s, NASA 60 fps clip) and portrait view (yaw, pitch, roll, vfov) for edit time t; None = no sky."""
    k, a, b = shot(t); u = (t - a) / (b - a)
    if k == "A":
        turn = sm(0.9, 2.6, t)                       # the ship answers the yoke with a little lag
        return 32.8 + (t - a) * 0.5, -32 * turn, 6, 14 * sm(0.9, 2.2, t) * (1 - 0.4 * sm(2.6, 4.3, t)), 84
    if k == "B":                                     # the same approach, run backwards, settling wide and early
        r = sm(0.0, 0.62, u)
        return lerp(35.0, 3.0, r), lerp(-32, 0, sm(0.0, 0.5, u)), lerp(6, -12, r), lerp(8.4, 0, r), lerp(84, 58, r)
    if k == "C": return 3.0 + (t - a) * 0.6, 0, -12, 0, lerp(58, 44, sm(0, 1, u))       # push in: discover the size
    if k == "D": return 6.2 + (t - a) * 1.0, 0, -12, 0, lerp(44, 100, sm(0, 1, u))   # pull back as the sky bends
    if k == "E": return 28.4 + (t - a) * 0.55, 0, lerp(26, 30, sm(0, 1, u)), 0, 100
    if k == "G":                                     # continuous from A's sky (35.0), forward again, across the horizon
        s0 = 35.0; ta = 30.5
        if t < ta: return s0 + (t - a) * (5.2 / (ta - a)), lerp(-14, 0, sm(a, a + 2.5, t)), 6, 0, 84
        return 40.2 + (t - ta) * (3.8 / (b - ta)), 0, lerp(6, 10, sm(ta, b, t)), 0, 84
    if k == "I": return 44.0 + (t - a) * 0.9, 0, 12, 0, 84
    return None
def cockpit(t):
    k, a, b = shot(t)
    if k == "A":
        return {"cam": {"pos": [0.36, 1.72, 1.25], "look": [0.08, 1.15, -1.75], "fov": 56},
                "stickRoll": -28 * sm(0.75, 2.0, t) * (1 - 0.35 * sm(2.8, 4.2, t)), "headYaw": -30 * sm(0.3, 1.5, t) * (1 - 0.3 * sm(3.0, 4.3, t)), "headPitch": 3}
    if k == "G":
        return {"cam": {"pos": [lerp(0.36, 0.30, sm(a, b, t)), 1.72, lerp(1.25, 1.05, sm(a, b, t))], "look": [0.08, 1.15, -1.75], "fov": 56},
                "stickRoll": -10 * (1 - sm(a, a + 2.0, t)), "headYaw": -8 * (1 - sm(a, a + 1.8, t)), "headPitch": 4}
    if k == "I":
        blink = 0.0
        for p in (34.55, 35.45, 36.35):
            blink = max(blink, math.exp(-((t - p) / 0.12) ** 2))
        return {"cam": {"pos": [0.62, 1.32, 0.35], "look": [0.42, 0.62, -1.3], "fov": 52},
                "stickRoll": 0, "headYaw": 12 * sm(34.2, 35.0, t), "headPitch": 14 * sm(34.2, 35.0, t), "radio": 0.15 + 0.85 * blink, "panel": 0.5}
    return None
if __name__ == "__main__":
    with open("cockpit_frames.jsonl", "w") as f:
        for i in range(N):
            c = cockpit(i / FPS)
            if c: c["i"] = i; f.write(json.dumps(c) + "\n")
    print("cross at edit t =", [round(i / FPS, 2) for i in range(N) if shot(i / FPS)[0] == "G" and sky(i / FPS)[0] >= CROSS_SIM][:1])
