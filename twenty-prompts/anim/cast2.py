"""More cast: a general front-view person (Mom, friends, courier, crowds) built like Maya, with looks."""
import math
import numpy as np
from style import *
from cast import curls, hoop, hand

MOM = dict(skin=(0.58, 0.38, 0.26), skin_sh=(0.46, 0.29, 0.19), hair=(0.14, 0.11, 0.10), style="bun", top=TURQ, top_sh=(0.14, 0.50, 0.53),
           piping=CREAM, apron=True, earrings=False, grey=True)
COURIER = dict(skin=(0.45, 0.30, 0.20), skin_sh=(0.35, 0.22, 0.14), hair=(0.12, 0.10, 0.09), style="beanie", top=(0.17, 0.20, 0.26), top_sh=(0.11, 0.13, 0.17),
               beard=True, satchel=True)

FRIEND_LOOKS = [
    dict(skin=(0.36, 0.22, 0.15), skin_sh=(0.27, 0.16, 0.10), hair=(0.08, 0.06, 0.05), style="short", top=(0.75, 0.13, 0.14), top_sh=(0.55, 0.08, 0.09), stripes=True),
    dict(skin=(0.30, 0.19, 0.13), skin_sh=(0.22, 0.13, 0.09), hair=(0.08, 0.06, 0.05), style="braids", top=(0.94, 0.75, 0.20), top_sh=(0.75, 0.57, 0.12), headwrap=(0.85, 0.55, 0.15)),
    dict(skin=(0.40, 0.25, 0.16), skin_sh=(0.30, 0.18, 0.11), hair=(0.08, 0.06, 0.05), style="short", top=(0.20, 0.35, 0.60), top_sh=(0.14, 0.25, 0.45)),
    dict(skin=(0.86, 0.68, 0.55), skin_sh=(0.72, 0.54, 0.42), hair=(0.12, 0.09, 0.08), style="bob", top=(0.88, 0.30, 0.55), top_sh=(0.68, 0.20, 0.42)),
    dict(skin=(0.80, 0.62, 0.48), skin_sh=(0.66, 0.49, 0.37), hair=(0.10, 0.08, 0.07), style="short", top=(0.55, 0.55, 0.58), top_sh=(0.40, 0.40, 0.43)),
    dict(skin=(0.62, 0.43, 0.30), skin_sh=(0.50, 0.33, 0.22), hair=(0.30, 0.18, 0.10), style="curly", top=(0.30, 0.55, 0.35), top_sh=(0.20, 0.40, 0.25)),
    dict(skin=(0.93, 0.80, 0.70), skin_sh=(0.80, 0.66, 0.56), hair=(0.55, 0.38, 0.20), style="bob", top=(0.25, 0.25, 0.30), top_sh=(0.17, 0.17, 0.20)),
    dict(skin=(0.50, 0.33, 0.22), skin_sh=(0.40, 0.25, 0.16), hair=(0.10, 0.08, 0.07), style="beanie", top=(0.60, 0.35, 0.20), top_sh=(0.45, 0.25, 0.13)),
]

def face(cr, look, P, t):
    blink, smile, opn, brow, look_x = P.get("blink", 0), P.get("smile", 0), P.get("open", 0), P.get("brow", 0), P.get("look", 0)
    for side in (-1, 1):
        ex = side * 44; ry = 15 * (1 - blink) + .8
        col(cr, (.97, .95, .92)); ellipse(cr, ex, 0, 22, ry); cr.fill()
        if blink < .8:
            cr.save(); ellipse(cr, ex, 0, 22, ry); cr.clip(); col(cr, (.22, .13, .08)); ellipse(cr, ex + look_x * 8, 1, 11, 11); cr.fill()
            col(cr, INK); ellipse(cr, ex + look_x * 8, 1, 5.5, 5.5); cr.fill(); col(cr, (1, 1, 1)); ellipse(cr, ex + look_x * 8 + 4, -4, 3, 3); cr.fill(); cr.restore()
        if smile > .6 and opn > .4:  # laughing: happy closed eyes
            col(cr, look["skin"]); ellipse(cr, ex, 2, 24, ry + 2); cr.fill()
            col(cr, INK); cr.set_line_width(5); cr.move_to(ex - 18, 4); cr.curve_to(ex - 8, -10, ex + 8, -10, ex + 18, 4); cr.stroke()
        else:
            col(cr, INK); cr.set_line_width(3.5); cr.move_to(ex - 23, -ry * .4); cr.curve_to(ex - 10, -ry - 4, ex + 10, -ry - 4, ex + 23, -ry * .4); cr.stroke()
        by = -36 - 10 * brow; col(cr, look["hair"] if look.get("style") != "beanie" else (.1, .08, .07)); cr.set_line_width(9)
        cr.move_to(side * 18, by + 6 * max(-brow, 0)); cr.curve_to(side * 34, by - 8, side * 50, by - 8, side * 62, by + 4); cr.stroke()
    col(cr, look["skin_sh"]); cr.set_line_width(4); cr.move_to(-4, 18); cr.curve_to(-10, 50, -6, 58, 6, 58); cr.stroke()
    my = 88; w = 42 + 14 * max(smile, 0); c = 26 * smile
    if opn > .05:
        path = lambda: (cr.move_to(-w, my), cr.curve_to(-w * .5, my + c + 30 * opn, w * .5, my + c + 30 * opn, w, my), cr.curve_to(w * .5, my + c * .3 + 4, -w * .5, my + c * .3 + 4, -w, my), cr.close_path())
        path(); fill(cr, (.32, .08, .08)); cr.save(); path(); cr.clip(); rrect(cr, -w, my - 2, 2 * w, 12 + 8 * opn, 4); fill(cr, (.97, .96, .93)); cr.restore()
    else:
        col(cr, (.42, .16, .14)); cr.set_line_width(6); cr.move_to(-w, my - c * .3); cr.curve_to(-w * .4, my + c, w * .4, my + c, w, my - c * .3); cr.stroke()
    if smile > .3: col(cr, (.8, .35, .3), .22 * smile); ellipse(cr, -70, 55, 22, 14); cr.fill(); ellipse(cr, 70, 55, 22, 14); cr.fill()
    if look.get("beard"):
        col(cr, look["hair"], .85); cr.move_to(-95, 40); cr.curve_to(-90, 150, 90, 150, 95, 40); cr.curve_to(60, 120, -60, 120, -95, 40); cr.fill()

def hair_back(cr, look, t, seed):
    st = look.get("style"); hc = look["hair"]
    if st in ("curly",): curls(cr, 0, -20, 165, 165, t, 40, seed=seed, c=hc); col(cr, hc); ellipse(cr, 0, -10, 145, 150); cr.fill()
    elif st == "bun": col(cr, hc); ellipse(cr, 0, -20, 130, 140); cr.fill()
    elif st == "braids":
        col(cr, hc); ellipse(cr, 0, -20, 130, 140); cr.fill()
        for k in range(-4, 5): cr.set_line_width(14); cr.move_to(k * 26, 40); cr.line_to(k * 30, 230 + 10 * math.sin(t * 2 + k)); cr.stroke()
    elif st == "bob": col(cr, hc); rrect(cr, -135, -150, 270, 280, 120); cr.fill()
    elif st in ("short", "beanie"): col(cr, hc); ellipse(cr, 0, -30, 120, 130); cr.fill()

def hair_front(cr, look, t, seed):
    st = look.get("style"); hc = look["hair"]
    if st == "curly": curls(cr, 0, -92, 120, 70, t, 24, seed=seed + 1, top_only=True, c=hc)
    elif st == "bun":
        col(cr, hc); cr.move_to(-118, -10); cr.curve_to(-120, -150, 120, -150, 118, -10); cr.curve_to(60, -95, -60, -95, -118, -10); cr.fill()
        ellipse(cr, 0, -150, 62, 50); cr.fill()
        if look.get("grey"): col(cr, (.75, .73, .70)); cr.set_line_width(10); cr.move_to(-40, -110); cr.curve_to(-70, -80, -100, -50, -112, -10); cr.stroke()
    elif st == "braids":
        col(cr, hc); cr.move_to(-118, -10); cr.curve_to(-120, -150, 120, -150, 118, -10); cr.curve_to(60, -100, -60, -100, -118, -10); cr.fill()
        if look.get("headwrap"): col(cr, look["headwrap"]); cr.move_to(-125, -60); cr.curve_to(-120, -200, 120, -200, 125, -60); cr.curve_to(60, -110, -60, -110, -125, -60); cr.fill()
    elif st == "bob": col(cr, hc); cr.move_to(-120, 60); cr.curve_to(-140, -170, 140, -170, 120, 60); cr.curve_to(90, -60, -40, -100, -120, 60); cr.fill()
    elif st == "short": col(cr, hc); cr.move_to(-112, -20); cr.curve_to(-115, -160, 115, -160, 112, -20); cr.curve_to(60, -110, -60, -110, -112, -20); cr.fill()
    elif st == "beanie": col(cr, look.get("beanie_c", (.75, .2, .15))); cr.move_to(-120, -30); cr.curve_to(-125, -190, 125, -190, 120, -30); cr.close_path(); cr.fill(); rrect(cr, -128, -60, 256, 40, 16); fill(cr, (.6, .15, .1))

def person(cr, cx, cy, s, t, look, P, seed=1):
    """Front-view person, head centre (cx, cy). P: face params + lh/rh hand targets (absolute) + arms_up (0..1) + jump (px)."""
    jy = P.get("jump", 0.0); cy = cy - jy
    up = P.get("arms_up", 0.0)
    cr.save(); cr.translate(cx, cy); cr.scale(s, s)
    breath = 3 * math.sin(t * 1.6 + seed)
    col(cr, look["skin_sh"]); poly(cr, [(-55, 120), (55, 120), (65, 200), (-65, 200)]); cr.fill()
    cr.move_to(-225, 560); cr.curve_to(-235, 330, -205, 205 + breath, -88, 185 + breath); cr.line_to(88, 185 + breath)
    cr.curve_to(205, 205 + breath, 235, 330, 225, 560); cr.close_path(); fill(cr, look["top"])
    if look.get("stripes"):
        col(cr, (1, 1, 1)); cr.set_line_width(10)
        for k in (-1, 1): cr.move_to(k * 150, 230); cr.line_to(k * 200, 560); cr.stroke(); cr.move_to(k * 168, 230); cr.line_to(k * 218, 560); cr.stroke()
    if look.get("piping"):
        col(cr, look["piping"]); cr.set_line_width(9); cr.move_to(-88, 188 + breath); cr.line_to(0, 300); cr.line_to(88, 188 + breath); cr.stroke()
        cr.move_to(-120, 330); cr.line_to(120, 330); cr.stroke()
    if look.get("apron"): rrect(cr, -130, 340, 260, 240, 20); fill(cr, (.96, .95, .92))
    if look.get("satchel"):
        col(cr, (.45, .30, .18)); cr.set_line_width(26); cr.move_to(-150, 190); cr.line_to(170, 520); cr.stroke()
    cr.restore()
    for side, key in ((-1, "lh"), (1, "rh")):
        if key in P: hx, hy = P[key]
        elif up > 0: hx, hy = cx + side * lerp(260, 250, up) * s, cy + lerp(560, -120, up) * s
        else: continue
        sx, sy = cx + side * 185 * s, cy + 250 * s
        ex, ey = two_bone(sx, sy, hx, hy, 230 * s, 220 * s, bend=1 if side < 0 else -1)
        limb(cr, [(sx, sy), (ex, ey), (hx, hy)], 74 * s, look["top"])
        ang = math.atan2(hy - ey, hx - ex)
        hand(cr, hx + 26 * s * math.cos(ang), hy + 26 * s * math.sin(ang), 1.45 * s, ang, P.get(key + "_curl", .35), skin=look["skin"], watch=look.get("watch", False) and side < 0)
    cr.save(); cr.translate(cx, cy); cr.rotate(P.get("tilt", 0)); cr.scale(s, s)
    hair_back(cr, look, t, seed)
    col(cr, look["skin"]); ellipse(cr, 0, 10, 112, 138); cr.fill()
    for side in (-1, 1): col(cr, look["skin"]); ellipse(cr, side * 110, 20, 18, 30); cr.fill()
    face(cr, look, P, t)
    hair_front(cr, look, t, seed)
    if look.get("earrings", False):
        for side in (-1, 1): hoop(cr, side * 112, 48, 16, t, side)
    cr.restore()

def crowd(cr, t, rows, seed=3, cheer=None, s0=.42):
    """Rows of people: rows = list of (y, count, scale). cheer(t, i) -> (arms_up, open, jump)."""
    r = np.random.default_rng(seed); i = 0
    for (y, n, s) in rows:
        xs = np.linspace(-80, W + 80, n) + r.uniform(-40, 40, n)
        for x in xs:
            look = FRIEND_LOOKS[r.integers(0, len(FRIEND_LOOKS))]
            up, op, jp = cheer(t, i) if cheer else (0, 0, 0)
            person(cr, x, y, s, t, look, dict(arms_up=up, open=op, smile=.5 + .5 * op, jump=jp, blink=1.0 if (t * 3 + i) % 7 < .1 else 0), seed=i)
            i += 1
