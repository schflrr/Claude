"""Characters for Twenty Prompts (animated). Maya: curls, gold hoops, red watch, mustard cardigan.
Mom: turquoise uniform with cream piping. Every part has pose parameters so faces and hands act."""
import math
import numpy as np
from style import *

CURLS = np.random.default_rng(12).uniform(0, 1, (60, 3))

def curls(cr, cx, cy, rx, ry, t, n=40, seed=0, top_only=False, c=HAIR, bounce=1.0):
    r = np.random.default_rng(seed); pts = r.uniform(0, 1, (n, 3))
    for i, (u, v, w) in enumerate(pts):
        a = (u * 1.25 - .125) * math.pi if top_only else u * 2 * math.pi
        if top_only: a = math.pi + a
        rr = .78 + .25 * v
        x = cx + rx * rr * math.cos(a) + 3 * bounce * math.sin(t * 2.2 + i)
        y = cy + ry * rr * math.sin(a) + 2.5 * bounce * math.cos(t * 1.9 + i * .7)
        rad = (16 + 18 * w) * rx / 120
        col(cr, c); cr.arc(x, y, rad, 0, 2 * math.pi); cr.fill()
        col(cr, HAIR_HI, .6); cr.set_line_width(2.2 * rx / 120); cr.arc(x - rad * .1, y - rad * .1, rad * .6, math.pi * 1.1, math.pi * 1.7); cr.stroke()

def hoop(cr, x, y, r, t, ph=0.0, lw=4.0):
    sw = .18 * math.sin(t * 2.6 + ph)
    cr.save(); cr.translate(x, y); cr.rotate(sw)
    col(cr, GOLD); cr.set_line_width(lw); cr.arc(0, r, r, 0, 2 * math.pi); cr.stroke()
    col(cr, (1, .95, .7), .8); cr.set_line_width(lw * .4); cr.arc(0, r, r, math.pi * 1.1, math.pi * 1.4); cr.stroke()
    cr.restore()

def hand(cr, x, y, s, ang, curl=0.0, skin=SKIN, watch=True, fingers=4):
    """A stylised hand: palm and fingers. ang: direction fingers point. curl 0 open .. 1 closed."""
    cr.save(); cr.translate(x, y); cr.rotate(ang); cr.scale(s, s)
    if watch:
        rrect(cr, -78, -26, 30, 52, 8); fill(cr, RED); ellipse(cr, -63, 0, 13, 13); fill(cr, (.15, .12, .12)); ellipse(cr, -63, 0, 9, 9); fill(cr, (.85, .8, .7))
        col(cr, INK); cr.set_line_width(1.6); cr.move_to(-63, 0); cr.line_to(-63 + 6 * math.cos(1), -6 * math.sin(1)); cr.stroke()
    rrect(cr, -50, -24, 30, 48, 14); fill(cr, skin)  # wrist
    ellipse(cr, -5, 0, 34, 28); fill(cr, skin)  # palm
    for i in range(fingers):
        oy = -18 + i * 12
        L = 40 - abs(i - 1.3) * 5
        k = curl
        p0 = (22, oy); p1 = (22 + L * .55, oy + k * 10); p2 = (22 + L * .55 + L * .45 * math.cos(k * 2.2), oy + k * 10 + L * .45 * math.sin(k * 2.2))
        limb(cr, [p0, p1, p2], 12, skin)
        col(cr, (.75, .55, .45), .9); ellipse(cr, p2[0], p2[1], 4, 3.5); cr.fill()
    # thumb
    tk = curl
    t0 = (0, -24); t1 = (18, -40 + tk * 14); t2 = (34 + 6 * tk, -44 + tk * 26)
    limb(cr, [t0, t1, t2], 14, skin)
    col(cr, SKIN_SH, .45); ellipse(cr, -8, 8, 22, 12); cr.fill()
    cr.restore()

def maya_front(cr, cx, cy, s, t, P):
    """Medium front view, head centre (cx, cy). P: blink smile open brow tilt look lh rh (hand targets) type."""
    blink, smile, opn, brow = P.get("blink", 0), P.get("smile", 0), P.get("open", 0), P.get("brow", 0)
    tilt, look = P.get("tilt", 0), P.get("look", 0)
    cr.save(); cr.translate(cx, cy); cr.scale(s, s)
    # body
    sh_y = 210; breath = 3 * math.sin(t * 1.6)
    poly(cr, [(-60, 120), (60, 120), (70, 200), (-70, 200)]); fill(cr, SKIN_SH)  # neck
    cr.move_to(-230, 560); cr.curve_to(-240, 330, -210, 205 + breath, -90, 185 + breath); cr.line_to(90, 185 + breath)
    cr.curve_to(210, 205 + breath, 240, 330, 230, 560); cr.close_path(); fill(cr, MUSTARD)
    poly(cr, [(-70, 190 + breath), (70, 190 + breath), (30, 420), (-30, 420)]); fill(cr, TEE)
    col(cr, MUSTARD_SH); cr.set_line_width(5)
    for k in range(-200, 220, 36):  # cable-knit ribs
        cr.move_to(k, 260 + abs(k) * .2); cr.line_to(k * 1.05, 560); cr.stroke()
    cr.restore()
    # arms to hands (absolute coords)
    for side, key in ((-1, "lh"), (1, "rh")):
        if key not in P: continue
        hx, hy = P[key]; sx, sy = cx + side * 190 * s, cy + 250 * s
        ex, ey = two_bone(sx, sy, hx, hy, 230 * s, 220 * s, bend=1 if side < 0 else -1)
        limb(cr, [(sx, sy), (ex, ey), (hx, hy)], 78 * s, MUSTARD)
        limb(cr, [(sx, sy), (ex, ey)], 30 * s, MUSTARD_SH) if False else None
        ang = math.atan2(hy - ey, hx - ex)
        hand(cr, hx + 30 * s * math.cos(ang), hy + 30 * s * math.sin(ang), 1.5 * s, ang, P.get(key + "_curl", .35), watch=(side < 0))
    cr.save(); cr.translate(cx, cy); cr.rotate(tilt); cr.scale(s, s)
    # hair behind
    curls(cr, 0, -20, 175, 175, t, 46, seed=3)
    col(cr, HAIR); ellipse(cr, 0, -10, 150, 160); cr.fill()
    # head
    col(cr, SKIN); ellipse(cr, 0, 10, 112, 138); cr.fill()
    col(cr, SKIN_SH, .5); ellipse(cr, 0, 128, 80, 18); cr.fill()
    for side in (-1, 1):  # ears
        col(cr, SKIN); ellipse(cr, side * 110, 20, 18, 30); cr.fill()
    # eyes
    for side in (-1, 1):
        ex = side * 44; ey = 0
        ry = 15 * (1 - blink) + .8
        col(cr, (.97, .95, .92)); ellipse(cr, ex, ey, 22, ry); cr.fill()
        if blink < .8:
            cr.save(); ellipse(cr, ex, ey, 22, ry); cr.clip()
            col(cr, (.22, .13, .08)); ellipse(cr, ex + look * 8, ey + 1, 11, 11); cr.fill()
            col(cr, INK); ellipse(cr, ex + look * 8, ey + 1, 5.5, 5.5); cr.fill()
            col(cr, (1, 1, 1)); ellipse(cr, ex + look * 8 + 4, ey - 4, 3, 3); cr.fill()
            cr.restore()
        col(cr, INK); cr.set_line_width(3.5); cr.move_to(ex - 23, ey - ry * .4); cr.curve_to(ex - 10, ey - ry - 4, ex + 10, ey - ry - 4, ex + 23, ey - ry * .4); cr.stroke()
        # brows
        by = -36 - 10 * brow; inner = side * 18; outer = side * 62
        cr.set_line_width(9); col(cr, HAIR)
        cr.move_to(inner, by + (6 if brow < 0 else 0) * -1 + (-6 * min(brow, 0))); cr.curve_to(side * 34, by - 8, side * 50, by - 8, outer, by + 4); cr.stroke()
    # nose
    col(cr, SKIN_SH); cr.set_line_width(4); cr.move_to(-4, 18); cr.curve_to(-10, 50, -6, 58, 6, 58); cr.stroke()
    # mouth: smile -1..1, open 0..1
    my = 88; w = 42 + 14 * max(smile, 0); c = 26 * smile
    if opn > .05:
        cr.move_to(-w, my); cr.curve_to(-w * .5, my + c + 26 * opn, w * .5, my + c + 26 * opn, w, my)
        cr.curve_to(w * .5, my + c * .3 + 4, -w * .5, my + c * .3 + 4, -w, my); cr.close_path(); fill(cr, (.32, .08, .08))
        cr.save(); cr.move_to(-w, my); cr.curve_to(-w * .5, my + c + 26 * opn, w * .5, my + c + 26 * opn, w, my); cr.curve_to(w * .5, my + c * .3 + 4, -w * .5, my + c * .3 + 4, -w, my); cr.clip()
        rrect(cr, -w, my - 2, 2 * w, 12 + 8 * opn, 4); fill(cr, (.97, .96, .93)); cr.restore()
    else:
        col(cr, (.45, .16, .14)); cr.set_line_width(6); cr.move_to(-w, my - c * .3); cr.curve_to(-w * .4, my + c, w * .4, my + c, w, my - c * .3); cr.stroke()
    if smile > .3:
        col(cr, (.75, .35, .3), .25 * smile); ellipse(cr, -70, 55, 22, 14); cr.fill(); ellipse(cr, 70, 55, 22, 14); cr.fill()
    # front curls + bun
    curls(cr, 0, -92, 120, 70, t, 26, seed=5, top_only=True)
    curls(cr, 0, -175, 60, 40, t, 14, seed=8)
    for side in (-1, 1):
        for k in range(3):
            col(cr, HAIR); cr.set_line_width(9); x0 = side * (100 + 8 * k); y0 = -40 + 30 * k
            cr.move_to(x0, y0); cr.curve_to(x0 + side * 20, y0 + 30, x0 - side * 10, y0 + 50, x0 + side * 12 + 4 * math.sin(t * 2 + k), y0 + 80); cr.stroke()
        hoop(cr, side * 112, 48, 18, t, side)
    cr.restore()

def maya_back(cr, cx, cy, s, t, P):
    """Over-the-shoulder: back/side of head at (cx, cy) facing left into frame. P: cheek (grin 0..1), nod."""
    nod = P.get("nod", 0.0); cheek = P.get("cheek", 0.0)
    cr.save(); cr.translate(cx, cy + 6 * nod); cr.scale(s, s)
    breath = 4 * math.sin(t * 1.5)
    cr.move_to(-120, 300 + breath); cr.curve_to(-40, 200 + breath, 260, 190 + breath, 420, 330); cr.line_to(420, 700); cr.line_to(-160, 700); cr.close_path(); fill(cr, MUSTARD)
    col(cr, MUSTARD_SH); cr.set_line_width(6)
    for k in range(-100, 420, 40): cr.move_to(k, 280 + (k - 150) ** 2 / 900); cr.line_to(k + 20, 700); cr.stroke()
    col(cr, SKIN_SH); poly(cr, [(-10, 120), (90, 110), (110, 230), (0, 240)]); cr.fill()
    # cheek and jaw sliver (left edge of face), rises with a grin
    col(cr, SKIN); cr.move_to(-62, -30); cr.curve_to(-88 - 10 * cheek, 20 - 14 * cheek, -80, 110, -30, 150); cr.line_to(40, 120); cr.line_to(30, -40); cr.close_path(); cr.fill()
    col(cr, (.75, .35, .3), .25 * cheek); ellipse(cr, -66, 40 - 10 * cheek, 16, 12); cr.fill()
    col(cr, HAIR); ellipse(cr, 80, -20, 150, 160); cr.fill()
    curls(cr, 80, -20, 150, 160, t, 50, seed=9)
    col(cr, HAIR); ellipse(cr, 50, -150, 70, 50); cr.fill()
    curls(cr, 50, -150, 70, 50, t, 16, seed=10)
    col(cr, SKIN); ellipse(cr, 8, 40, 24, 38); cr.fill()  # ear
    col(cr, SKIN_SH); cr.set_line_width(4); cr.arc(8, 40, 13, -1.2, 1.4); cr.stroke()
    hoop(cr, 6, 76, 24, t, .4, 5)
    for k in range(4):
        col(cr, HAIR); cr.set_line_width(10); x0 = -40 + 30 * k; y0 = 70 + 10 * k
        cr.move_to(x0, y0); cr.curve_to(x0 - 20, y0 + 40, x0 + 15, y0 + 70, x0 - 6 + 5 * math.sin(t * 2 + k), y0 + 110); cr.stroke()
    cr.restore()
