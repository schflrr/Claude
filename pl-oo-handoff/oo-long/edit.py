"""OO long episode timeline (16:9, 30 fps): shots, NASA source + sim time + perspective view per frame, cockpit poses, copy.
sky(t) -> (src, sim_seconds, yaw, pitch, roll, vfov) for 'P'/'F' (8K all-sky plunge/flyby), or (src, sim) for 'PZ'/'FZ' (NASA 4K
zooms) and 'PI'/'FI' (NASA path insets); None for drawn shots (receiver, end card)."""
import math, json
FPS = 30; DUR = 480.0; END = 5.0; N = int((DUR + END) * FPS)
CROSS_SIM = 42.55                     # NASA: the plunge camera crosses the event horizon 42 s into the movie (clock track turns at 42.55)
def sm(a, b, x):
    x = min(1.0, max(0.0, (x - a) / (b - a))); return x * x * (3 - 2 * x)
def lerp(a, b, u): return a + (b - a) * u
SHOTS = [("A", 0.0, 14.0), ("B", 14.0, 22.0), ("C1", 22.0, 50.0), ("C2", 50.0, 80.0), ("D1", 80.0, 108.0), ("D2", 108.0, 140.0),
         ("D3", 140.0, 170.0), ("E", 170.0, 200.0), ("F1", 200.0, 222.0), ("F2", 222.0, 248.0), ("F3", 248.0, 268.0), ("F4", 268.0, 290.0),
         ("G1", 290.0, 306.0), ("G2", 306.0, 330.0), ("G3", 330.0, 360.0), ("G4", 360.0, 390.0), ("H", 390.0, 425.0), ("I1", 425.0, 437.0),
         ("I2", 437.0, 462.0), ("J", 462.0, 480.0), ("END", 480.0, 485.0)]
COPY = [(1.5, 6.5, "Can you still turn back?"), (15.0, 19.5, "Earlier"),
        (23.5, 29.0, "This is a black hole."), (31.0, 37.5, "It's as heavy as\n4.3 million Suns."), (40.0, 47.0, "Like the one in the\nmiddle of our galaxy."),
        (52.0, 60.0, "Its glowing disk is as wide as\nEarth's path around the Sun."), (64.0, 71.5, "The disk is hot gas,\nswirling around."),
        (82.0, 88.5, "It bends starlight."), (94.0, 101.0, "Hot gas looks like a loop."),
        (111.0, 119.0, "This thin ring is light that\nwent all the way around."), (124.0, 131.0, "Some light goes around\nmore than once."), (133.5, 138.5, "It's called the photon ring."),
        (145.0, 151.5, "Each ring is thinner\nthan the last."),
        (171.0, 177.0, "Two ships. Same start."), (182.0, 187.5, "One swings past."), (189.0, 195.0, "One falls in."),
        (202.0, 208.0, "Ship 1 swings close."), (225.0, 232.0, "It's going more than\nhalf as fast as light."), (237.0, 244.0, "The sky makes\nmirror copies."),
        (251.0, 256.5, "It gets away."), (272.0, 279.0, "Its clock is\n36 minutes behind."), (281.0, 288.0, "Time ran slower\nnear the black hole."),
        (292.0, 298.0, "Ship 2 doesn't turn."), (309.0, 316.0, "Light ahead\ngets brighter."),
        (333.0, 340.0, "There's no wall ahead."), (346.5, 353.0, "You cross the edge."),
        (362.0, 369.0, "Scientists call it\nthe event horizon."), (373.0, 380.0, "Once you cross it,\nthere's no way back."),
        (393.0, 400.0, "The ship's light\nslowly fades."), (405.0, 412.0, "They never see it cross."),
        (427.0, 433.0, "You send a message."), (439.0, 445.0, "Even light can't get out."), (447.0, 452.0, "Light still comes in."),
        (454.0, 461.0, "12.8 seconds later,\nthe ship is pulled apart."),
        (463.0, 468.5, "When was it too late?"), (470.0, 477.5, "At the edge.\nAnd you never felt it.")]
CHIPS = [(390.2, 424.8, "Far away"), (222.5, 247.5, "60% of light speed"), (171.0, 199.5, "Paths from NASA's simulation")]
LABELS = [(178.0, 199.5, "Ship 1", 0.25), (178.0, 199.5, "Ship 2", 0.75)]   # under the two insets in E
CREDIT = (470.0, 480.0)
PULSES = [(394.5, 1.0), (397.5, 0.62), (401.5, 0.36), (407.0, 0.17), (414.0, 0.07)]   # arrivals: fainter and further apart (illustration)
import numpy as _np
def PIT(sim):   # the plunge's light climbs toward the top of NASA's frame after ~38 s: tilt up with it (measured from the all-sky frames)
    return float(_np.interp(sim, [30, 36, 38, 40, 42, 44, 46, 48, 50, 52, 54, 56, 58.6], [-8, -6, 0, 14, 30, 45, 52, 58, 64, 70, 76, 80, 84]))
def shot(t):
    for k, a, b in SHOTS:
        if a <= t < b: return k, a, b
    return SHOTS[-1]
def sky(t):
    k, a, b = shot(t); u = (t - a) / (b - a)
    if k == "A":                                     # cockpit: the pilot pulls hard; the ship banks, the plunge keeps coming
        turn = sm(2.0, 5.0, t)
        return "P", 31.0 + (t - a) * 0.3, -26 * turn * (1 - 0.35 * sm(8, 13, t)), -8, 10 * sm(2.0, 4.5, t) * (1 - 0.5 * sm(8, 13, t)), 70
    if k == "B":                                     # the same approach, run backwards, settling far away and early
        r = sm(0.0, 0.8, u)
        return "P", lerp(35.2, 1.5, r), lerp(-17, 0, sm(0, 0.5, u)), lerp(-8, -14, r), lerp(5, 0, sm(0, 0.4, u)), lerp(70, 40, r)
    if k == "C1": return "P", 1.5 + (t - a) * 0.2, 0, -14, 0, lerp(40, 30, sm(0, 1, u))                 # push in: discover the size
    if k == "C2": return "F", 8.0 + (t - a) * 0.06, 0, -18, 0, lerp(34, 30, sm(0, 1, u))               # near-still: the scale diagram rides on it
    if k == "D1": return "F", 18.0 + (t - a) * 0.22, 0, lerp(-14, -6, u), 0, lerp(100, 92, sm(0, 1, u))
    if k == "D2": return "PZ", 0.5 + (t - a) * 0.5
    if k == "D3": return "FZ", 0.5 + (t - a) * 0.5
    if k == "E": return "INS", 0.5 + (t - a) * 1.85                                                   # both NASA path insets, side by side
    if k == "F1": return "F", 22.0 + (t - a) * 0.3, 0, 4, 0, 80
    if k == "F2": return "F", 28.6 + (t - a) * 0.3, lerp(0, 70, sm(0, 1, u)), lerp(4, 0, u), 0, 80     # closest pass: look sideways
    if k == "F3": return "F", 50.0 + (t - a) * 0.6, lerp(150, 180, sm(0, 1, u)), 0, 0, 80             # looking back as it leaves
    if k == "F4": return "F", 62.0 + (t - a) * 0.18, 180, 0, 0, lerp(80, 70, sm(0, 1, u))
    if k == "G1": return "P", 16.0 + (t - a) * 0.36, 0, -8, 0, 70                                     # through the window
    if k == "G2": return "P", 21.8 + (t - a) * 0.4, 0, lerp(-8, -14, u), 0, lerp(72, 84, sm(0, 1, u))
    if k == "G3": sim = 36.0 + (t - a) * (1 / 3); return "P", sim, 0, PIT(sim) - 6, 0, 70                                  # one shot across the crossing (at 349.65)
    if k == "G4": sim = 46.0 + (t - a) * 0.2; return "P", sim, 0, PIT(sim) - 8, 0, lerp(80, 90, sm(0, 1, u))
    if k == "I1": sim = 48.0 + (t - a) * 0.16; return "P", sim, 0, PIT(sim) - 6, 0, 70
    if k == "I2": sim = 50.0 + (t - a) * 0.34; return "P", sim, 0, PIT(sim) - 10, 0, lerp(90, 100, sm(0, 1, u))              # the sky shrinks forward
    if k == "J": return "P", 2.0 + (t - a) * 0.12, 0, -14, 0, lerp(30, 48, sm(0, 1, u))                 # pull back: scale
    return None
def cockpit(t):
    k, a, b = shot(t)
    if k == "A":
        return {"cam": {"pos": [0.40, 1.70, 1.25], "look": [0.04, 1.22, -1.75], "fov": 50},
                "stickRoll": -30 * sm(1.6, 3.4, t) * (1 - 0.4 * sm(8.0, 12.5, t)), "headYaw": -26 * sm(0.8, 2.2, t) * (1 - 0.5 * sm(8.5, 13, t)), "headPitch": 3}
    if k == "G1":
        return {"cam": {"pos": [lerp(0.0, 0.05, sm(a, b, t)), 1.62, lerp(1.45, 1.30, sm(a, b, t))], "look": [0.0, 1.25, -1.75], "fov": 48},
                "stickRoll": 0, "headYaw": 0, "headPitch": 3}
    if k == "G3":
        return {"cam": {"pos": [lerp(0.30, 0.22, sm(a, b, t)), 1.70, lerp(1.30, 1.00, sm(a, b, t))], "look": [0.04, 1.25, -1.75], "fov": 50},
                "stickRoll": 0, "headYaw": -6 * sm(a + 2, a + 5, t) * (1 - sm(b - 8, b - 3, t)), "headPitch": 4}
    if k == "I1":
        blink = 0.0
        for p in (427.6, 429.4, 431.2):
            blink = max(blink, math.exp(-((t - p) / 0.14) ** 2))
        return {"cam": {"pos": [0.62, 1.32, 0.35], "look": [0.42, 0.62, -1.3], "fov": 52},
                "stickRoll": 0, "headYaw": 12 * sm(425.2, 426.2, t), "headPitch": 14 * sm(425.2, 426.2, t), "radio": 0.15 + 0.85 * blink, "panel": 0.5}
    return None
if __name__ == "__main__":
    with open("work/cockpit_frames.jsonl", "w") as f:
        for i in range(N):
            c = cockpit(i / FPS)
            if c: c["i"] = i; f.write(json.dumps(c) + "\n")
    cross = [round(i / FPS, 2) for i in range(N) if shot(i / FPS)[0] == "G3" and sky(i / FPS)[1] >= CROSS_SIM][:1]
    print("cockpit frames", sum(1 for i in range(N) if cockpit(i / FPS)), "cross at", cross)
