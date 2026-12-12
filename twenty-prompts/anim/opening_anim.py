"""Twenty Prompts, animated: the first 30 seconds in the house style. Same beats, captions and sound as the proof.

    python3 opening_anim.py still T     -> out/still_T.jpg
    python3 opening_anim.py render      -> out/opening-anim-30s.mp4 (+ textless)
"""
import os, sys, math, subprocess
import numpy as np, cv2, cairo
from style import *
from cast import *

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, "out"); os.makedirs(OUT, exist_ok=True)
FPS, DUR = 24, 30.0
WAV = os.path.join(HERE, "..", "film", "out", "twenty-prompts.wav")  # first 30 s of the film mix

# ---------------- the link interface (drawn into any rectangle) ----------------
TITLE, Q01, R01, Q02 = "Claude Fable 5.2", "Tomorrow's winning numbers?", "Future results locked.", "How do I make a billion-dollar app?"
def typed(s, t, a, cps): return "" if t < a else s[:int((t - a) * cps) + 1]

def ui(cr, t, wake=1.0):
    """Draws the screen in a 1640x1000 unit box at the current transform."""
    W_, H_ = 1640, 1000
    vgrad(cr, 0, 0, 0, H_, [(0, mix(CREAM, (1, 1, 1), .05), 1), (1, mix(CREAM, (.8, .78, .7), .3), 1)]); cr.rectangle(0, 0, W_, H_); cr.fill()
    cx, cy = W_ / 2, 220
    cr.set_line_width(5); col(cr, SUN)
    spin = .15 * math.sin(t * 1.2)
    for k in range(24):
        a = k * math.pi / 12 + spin; cr.move_to(cx + 14 * math.cos(a), cy + 14 * math.sin(a)); cr.line_to(cx + 62 * math.cos(a), cy + 62 * math.sin(a)); cr.stroke()
    ellipse(cr, cx, cy, 14, 14); fill(cr, SUN)
    if t >= 3.2:
        cr.select_font_face("JetBrains Mono", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD); cr.set_font_size(30); col(cr, SUN)
        cr.move_to(60, 70); cr.show_text("LINK OPEN"); e = cr.text_extents("2026 → 2012"); cr.move_to(W_ - 60 - e.width, 70); cr.show_text("2026 → 2012")
    title = typed(TITLE, t, 4.2, 22)
    if title:
        cr.select_font_face("Inter", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD); cr.set_font_size(78); col(cr, INK)
        e = cr.text_extents(TITLE); cr.move_to(cx - e.width / 2, 400); cr.show_text(title)
    blink = int(t * 2.2) % 2 == 0
    if t >= 28.2: p, rep = typed(Q02, t, 28.45, 15), ""
    else: p, rep = typed(Q01, t, 11.4, 12.5), typed(R01, t, 16.1, 40)
    if t >= 3.2:
        cr.select_font_face("JetBrains Mono", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL); cr.set_font_size(50); col(cr, INK)
        cr.move_to(80, 570); cr.show_text("> " + p)
        if blink or 11.4 <= t < 13.8 or t >= 28.45:
            x = 80 + cr.text_extents("> " + p).x_advance + 6; cr.rectangle(x, 530, 26, 52); cr.fill()
        if rep: col(cr, SUN); cr.move_to(80, 656); cr.show_text(rep)
    shown = 0 if t < 5.4 else min(20, int((t - 5.4) * 20) + 1)
    bw, gap = 52, 14; x0 = cx - (20 * bw + 19 * gap) / 2; y0 = 740
    for i in range(shown):
        x = x0 + i * (bw + gap)
        if i == 19 and t >= 16.0:
            if t < 16.35: rrect(cr, x, y0, bw, 22, 4); fill(cr, MAG)
            else: rrect(cr, x, y0, bw, 22, 4); col(cr, (.8, .76, .68)); cr.set_line_width(2); cr.stroke()
            continue
        pop = 1 + .3 * max(0, 1 - (t - 5.4 - i * .05) * 8) if t < 6.6 else 1
        rrect(cr, x, y0 - 11 * (pop - 1), bw, 22 * pop, 4); fill(cr, AMBER)
    if wake < 1:
        cr.rectangle(0, 0, W_, H_); col(cr, (.05, .05, .07), 1 - wake); cr.fill()

# ---------------- set A: the desk, over Maya's shoulder ----------------
CITY = city_bokeh(4, 26, 300, 40, 1500, 520)
RAIN_A = RainField(260, 280, 0, 1520, 600, seed=5); DROPS_A = Drops(70, 280, 0, 1520, 600, seed=6)
BUILD = np.random.default_rng(3).uniform(0, 1, (14, 4))
SCREEN = (330, 230, 640, 390)  # x, y, w, h of the laptop screen in set A

def set_a_bg(cr, t):
    vgrad(cr, 0, 0, 0, 640, [(0, (.05, .07, .12), 1), (1, (.12, .15, .24), 1)]); cr.rectangle(0, 0, W, 700); cr.fill()
    for i, (u, v, w, z) in enumerate(BUILD):  # skyline
        x = 260 + i * 95; h = 180 + 300 * v; col(cr, mix((.08, .1, .16), (.14, .17, .26), z)); cr.rectangle(x, 600 - h, 90, h); cr.fill()
        for wy in range(int(600 - h + 20), 590, 36):
            for wx in range(int(x + 10), int(x + 80), 24):
                if (wx * 7 + wy * 3 + i) % 5 < 2: col(cr, LAMP, .45 + .2 * math.sin(t + wx)); cr.rectangle(wx, wy, 10, 14); cr.fill()
    bokeh(cr, CITY, t)
    tx = lerp(-400, 2300, ramp(t, 0.3, 2.6)) if t < 3 else (lerp(-400, 2300, ((t - 9) / 6.0) % 1.0) if t > 11 else -900)
    taxi(cr, tx, 470, .9)
    RAIN_A.draw(cr, t); DROPS_A.draw(cr, t)
    col(cr, (.04, .04, .05)); cr.rectangle(0, 0, 290, 700); cr.fill(); cr.rectangle(1510, 0, 420, 700); cr.fill()
    cr.rectangle(880, 0, 26, 640); cr.fill(); cr.rectangle(0, 610, W, 40); cr.fill()

def set_a_fg(cr, t, mode):
    # desk
    vgrad(cr, 0, 640, 0, H, [(0, WOOD2, 1), (1, WOOD, 1)]); poly(cr, [(0, 650), (W, 650), (W, H), (0, H)]); cr.fill()
    glow(cr, 520, 720, 700, LAMP, .38)
    for k in range(9): col(cr, (0, 0, 0), .08); cr.set_line_width(3); cr.move_to(0, 690 + k * 45); cr.curve_to(600, 680 + k * 47, 1200, 700 + k * 44, W, 690 + k * 46); cr.stroke()
    # lamp
    col(cr, METAL2); cr.set_line_width(16); cr.move_to(60, 660); cr.line_to(120, 380); cr.line_to(250, 120); cr.stroke()
    cr.move_to(150, 40); cr.curve_to(320, 10, 420, 120, 400, 180); cr.line_to(140, 170); cr.close_path(); fill(cr, (.32, .28, .22))
    glow(cr, 270, 190, 260, LAMP, .55); ellipse(cr, 270, 176, 120, 16); fill(cr, (1, .92, .7))
    # pen cup and roll
    rrect(cr, 20, 560, 120, 170, 14); fill(cr, (.2, .19, .17))
    for k, c in enumerate([RED, INK, (.2, .3, .7), INK, RED]):
        col(cr, c); cr.set_line_width(9); cr.move_to(40 + k * 18, 565); cr.line_to(30 + k * 22, 470 + 8 * k); cr.stroke()
    ellipse(cr, 80, 950, 95, 95); fill(cr, (.92, .9, .86)); ellipse(cr, 80, 950, 30, 30); fill(cr, (.55, .48, .4))
    # laptop
    x, y, w, h = SCREEN
    rrect(cr, x - 26, y - 26, w + 52, h + 52, 18); fill(cr, (.58, .58, .6))
    col(cr, (.3, .3, .32)); ellipse(cr, x + w / 2, y - 13, 7, 7); cr.fill()
    poly(cr, [(x - 40, y + h + 26), (x + w + 40, y + h + 26), (x + w + 120, y + h + 210), (x - 120, y + h + 210)]); fill(cr, (.66, .66, .68))
    for r in range(4):
        for k in range(14):
            kx = x - 40 + r * 18 + k * (w + 40 - r * 10) / 14 + 18; ky = y + h + 50 + r * 34
            rrect(cr, kx, ky, (w + 20) / 15, 26, 4); fill(cr, (.18, .18, .2))
    press = 1.0 if (0.05 < t < 0.2) else 0.0
    if press: rrect(cr, x + w * .55, y + h + 84 + 3, 44, 26, 4); fill(cr, (.32, .32, .36))
    rrect(cr, x + w / 2 - 110, y + h + 150, 220, 50, 8); fill(cr, (.56, .56, .58))
    # the screen itself
    cr.save(); cr.translate(x, y); cr.scale(w / 1640, h / 1000); ui(cr, t, .3 + .7 * ramp(t, .15, .45)); cr.restore()
    glow(cr, x + w / 2, y + h / 2, 520, CREAM, .12 * ramp(t, .15, .45))
    # mug
    rrect(cr, 360, 870, 150, 170, 18); fill(cr, RED); col(cr, RED_SH); cr.set_line_width(22); cr.arc(520, 950, 40, -1.4, 1.4); cr.stroke()
    ellipse(cr, 435, 872, 75, 14); fill(cr, (.3, .06, .05))
    # thermal printer with receipt
    px, py = 1080, 520
    rrect(cr, px, py, 260, 190, 34); fill(cr, (.12, .12, .13)); rrect(cr, px + 20, py - 18, 220, 60, 26); fill(cr, (.16, .16, .17))
    col(cr, (1, 1, 1), .15); cr.set_line_width(4); cr.move_to(px + 40, py - 8); cr.line_to(px + 200, py - 8); cr.stroke()
    feed = 120 + 140 * ramp(t, .18, .55) + 160 * ramp(t, 7.0, 7.5) + 30 * ramp(t, 16.08, 16.33)
    jump = 14 * math.exp(-((t - .3) / .08) ** 2)
    rx0 = px + 70; L = feed
    cr.move_to(rx0, py + 10 - jump)
    cr.curve_to(rx0 + 10, py + 10 + L * .5, rx0 + 90 + 20 * math.sin(t * 2), py + L * .7, rx0 + 30, py + 10 + L)
    cr.line_to(rx0 + 150, py + 10 + L); cr.curve_to(rx0 + 210 + 20 * math.sin(t * 2), py + L * .7, rx0 + 130, py + 10 + L * .5, rx0 + 120, py + 10 - jump); cr.close_path(); fill(cr, CREAM)
    col(cr, AMBER); cr.set_dash([10, 12]); cr.set_line_width(4)
    cr.move_to(rx0 + 8, py + 20 - jump); cr.curve_to(rx0 + 18, py + 20 + L * .5, rx0 + 96 + 20 * math.sin(t * 2), py + L * .7, rx0 + 38, py + L); cr.stroke(); cr.set_dash([])
    # Maya over the shoulder
    grin = ramp(t, 13.9, 14.5) * (1 - ramp(t, 16.0, 16.6)) if t < 20 else ramp(t, 28.3, 28.8)
    nod = .5 * math.sin(t * 9) if 11.4 < t < 13.7 or t > 28.45 else 0
    maya_back(cr, 1660, 330, 1.15, t, dict(cheek=grin, nod=nod))
    # her hand: holding the receipt (0-3) or typing (11-16, 28-30)
    if mode == "type":
        k = int(t * 12.5) % 4; hy = 760 - (10 if k % 2 else 0)
        limb(cr, [(1700, 1080), (1300, 900), (990 + 20 * (k - 1.5), hy + 40)], 90, MUSTARD)
        hand(cr, 960 + 20 * (k - 1.5), hy + 30, 1.5, math.pi * 1.08, .5)
    else:
        limb(cr, [(1750, 1080), (1420, 960), (1240, 820)], 90, MUSTARD)
        hand(cr, 1200, 800, 1.5, math.pi * 1.12 + .05 * math.sin(t * 1.3), .55)

def set_a(t, zoom=0.0, mode="hold", focus=None):
    bg = Canvas(); set_a_bg(bg.cr, t); fg = Canvas()
    x, y, w, h = SCREEN
    for c in (bg, fg):
        if zoom > 0:  # push into the screen: map the screen rect to the frame
            s = lerp(1.0, min(W / (w + 90), H / (h + 90)), zoom); cx = lerp(W / 2, x + w / 2, zoom); cy = lerp(H / 2, y + h / 2, zoom)
            c.cr.translate(W / 2, H / 2); c.cr.scale(s, s); c.cr.translate(-cx, -cy)
    if zoom > 0: bg = Canvas(); bg.cr.translate(W / 2, H / 2); s = lerp(1.0, min(W / (w + 90), H / (h + 90)), zoom); bg.cr.scale(s, s); bg.cr.translate(-lerp(W / 2, x + w / 2, zoom), -lerp(H / 2, y + h / 2, zoom)); set_a_bg(bg.cr, t)
    set_a_fg(fg.cr, t, mode)
    b, f = bg.array(), fg.array()
    fb, ff = (focus if focus else (2.5, 0.0))
    img = np.zeros((H, W, 3), np.float32); img = over(img, blur_layer(b, fb)); img = over(img, blur_layer(f, ff))
    return img

# ---------------- set B: the receipt falls, the hand catches ----------------
BOK_B = city_bokeh(8, 30, 700, 0, 1920, 600)
def set_b(t):
    c = Canvas(); cr = c.cr; u = t - 7.0
    vgrad(cr, 0, 0, 0, 700, [(0, (.05, .08, .14), 1), (1, (.1, .13, .2), 1)]); cr.rectangle(0, 0, W, H); cr.fill()
    bokeh(cr, BOK_B, t)
    c2 = Canvas(); RainField(200, 700, 0, 1920, 640, seed=9).draw(c2.cr, t)
    # counter (low angle)
    vgrad(cr, 0, 560, 0, H, [(0, (.2, .14, .1), 1), (1, (.08, .06, .05), 1)]); cr.rectangle(0, 560, W, H); cr.fill()
    for k in range(40):
        gx = (k * 173) % W; col(cr, LAMP, .18 + .1 * math.sin(t * 2 + k)); ellipse(cr, gx, 640 + (k * 37) % 400, 6 + k % 5, 2); cr.fill()
    glow(cr, 300, 120, 520, LAMP, .45)
    # big printer at left
    rrect(cr, 150, 80, 620, 460, 70); fill(cr, (.11, .11, .12)); rrect(cr, 200, 40, 520, 140, 60); fill(cr, (.15, .15, .16))
    col(cr, (1, .85, .6), .25); cr.set_line_width(6); cr.move_to(240, 70); cr.line_to(660, 70); cr.stroke()
    # the falling ribbon: anchored at the slot, the free end swings down toward the counter and the hand
    caught = ramp(t, 9.62, 9.85)
    sway = (1 - .8 * caught) * math.sin(u * 3.2)
    endx = lerp(880, 1080, ramp(t, 7.2, 9.6)) + 40 * sway; endy = lerp(620, 960, ramp(t, 7.0, 9.4))
    pts = [(470, 150), (900 + 60 * sway, 160), (1080 + 40 * math.sin(u * 2.4), 560), (endx, endy)]
    wdt = 150
    cr.move_to(*pts[0]); cr.curve_to(*pts[1], *pts[2], *pts[3]); cr.line_to(endx + wdt, endy + 20)
    cr.curve_to(pts[2][0] + wdt, pts[2][1], pts[1][0] + wdt * .3, pts[1][1] + wdt, 470 + wdt * .2, 150 + wdt); cr.close_path(); fill(cr, CREAM)
    col(cr, AMBER); cr.set_dash([14, 16]); cr.set_line_width(5)
    cr.move_to(pts[0][0] + 10, pts[0][1] + 12); cr.curve_to(pts[1][0] + 10, pts[1][1] + 12, pts[2][0] + 12, pts[2][1], endx + 12, endy - 4); cr.stroke(); cr.set_dash([])
    col(cr, SUN); cr.set_line_width(4)
    sx, sy = endx + 70, endy - 60
    for k in range(12): a = k * math.pi / 6; cr.move_to(sx + 6 * math.cos(a), sy + 6 * math.sin(a)); cr.line_to(sx + 22 * math.cos(a), sy + 22 * math.sin(a)); cr.stroke()
    # the hand comes in from the right and closes on the loose end
    reach = ramp(t, 7.0, 8.2) * .25 + ramp(t, 8.5, 9.65) * .75
    hx = lerp(2100, endx + wdt + 120, reach); hy = lerp(980, endy + 10, reach) - 20 * ramp(t, 9.8, 10.4)
    limb(cr, [(2300, 820), (hx + 260, hy - 60)], 150, MUSTARD)
    hand(cr, hx, hy, 3.4, math.pi + .08, .15 + .75 * caught)
    img = np.zeros((H, W, 3), np.float32); img = over(img, c.array()); img = over(img, blur_layer(c2.array(), 1.5))
    return img

# ---------------- set C: Maya front-on, the grin drops ----------------
RAIN_C = RainField(160, 60, 40, 600, 620, seed=11)
def set_c(t):
    c = Canvas(); cr = c.cr
    vgrad(cr, 0, 0, 0, H, [(0, (.22, .25, .26), 1), (1, (.14, .15, .16), 1)]); cr.rectangle(0, 0, W, H); cr.fill()
    # window with rain and brick
    cr.rectangle(60, 40, 560, 600); fill(cr, (.08, .1, .16))
    for r in range(0, 600, 40):
        for k in range(0, 560, 80): col(cr, (.35, .17, .13), .6); cr.rectangle(60 + k + (40 if (r // 40) % 2 else 0), 40 + r, 74, 34); cr.fill()
    col(cr, LAMP, .7); cr.rectangle(220, 160, 50, 70); cr.fill(); cr.rectangle(420, 300, 50, 70); cr.fill()
    taxi(cr, lerp(-200, 900, ((t - 19) / 3.0) % 1.0), 560, .6)
    RAIN_C.draw(cr, t)
    col(cr, (.05, .05, .06)); cr.set_line_width(22); cr.rectangle(60, 40, 560, 600); cr.stroke(); cr.move_to(340, 40); cr.line_to(340, 640); cr.stroke()
    # copier behind
    rrect(cr, 700, 300, 420, 520, 16); fill(cr, COPIER); rrect(cr, 700, 250, 420, 80, 14); fill(cr, COPIER_SH)
    rrect(cr, 1000, 350, 90, 50, 6); fill(cr, (.2, .3, .3)); col(cr, (.3, 1, .6), .8 if int(t * 3) % 2 else .3); ellipse(cr, 1020, 375, 6, 6); cr.fill()
    for k in range(3): rrect(cr, 730, 460 + k * 110, 360, 90, 8); fill(cr, COPIER_SH)
    out = ramp(t, 20.3, 21.0)  # a print slides out of the copier
    rrect(cr, 760, 380 - 80 * out, 300, 20 + 160 * out, 4); fill(cr, (.96, .96, .94)) if out > 0 else None
    # shelves, paper, cutter
    for k in range(3): rrect(cr, 1500, 200 + k * 180, 400, 16, 4); fill(cr, (.3, .26, .2)); rrect(cr, 1530, 120 + k * 180, 300, 80, 4); fill(cr, (.85, .82, .74))
    col(cr, (.95, .9, .8), .6); cr.rectangle(1300, 0, 520, 24); cr.fill(); glow(cr, 1560, 30, 300, (.9, .95, 1), .25)
    # lamp
    glow(cr, 230, 420, 380, LAMP, .5)
    # Maya
    grin = 1 - ramp(t, 19.5, 20.3)
    blink = 1.0 if 20.9 < t < 21.05 else 0.0
    k = int(t * 12.5) % 2
    maya_front(cr, 1180, 400, 1.0, t, dict(smile=lerp(-.45, .95, grin), open=.6 * grin, brow=lerp(-.7, .6, grin), blink=blink, look=lerp(-.6, -.2, grin),
                                          lh=(820, 900 - 10 * k), rh=(1020, 920 - 10 * (1 - k)), lh_curl=.4, rh_curl=.4))
    # desk in front, laptop (side), mug
    vgrad(cr, 0, 860, 0, H, [(0, WOOD2, 1), (1, WOOD, 1)]); cr.rectangle(0, 860, W, 220); cr.fill()
    poly(cr, [(330, 520), (380, 500), (520, 870), (470, 880)]); fill(cr, (.68, .68, .7))
    poly(cr, [(470, 880), (900, 860), (920, 890), (480, 905)]); fill(cr, (.6, .6, .62))
    glow(cr, 560, 640, 260, CREAM, .25)
    rrect(cr, 1330, 760, 140, 160, 16); fill(cr, RED); col(cr, RED_SH); cr.set_line_width(20); cr.arc(1480, 835, 36, -1.4, 1.4); cr.stroke()
    ellipse(cr, 120, 950, 110, 70); fill(cr, (.9, .88, .84)); ellipse(cr, 120, 950, 34, 22); fill(cr, (.55, .48, .4))
    return c.array()[0]

# ---------------- set D: the print beside the laptop ----------------
def set_d(t):
    c = Canvas(); cr = c.cr
    vgrad(cr, 0, 0, W, H, [(0, WOOD2, 1), (1, WOOD, 1)]); cr.rectangle(0, 0, W, H); cr.fill()
    for k in range(14): col(cr, (0, 0, 0), .07); cr.set_line_width(4); cr.move_to(0, k * 85); cr.curve_to(700, k * 85 + 30, 1300, k * 85 - 20, W, k * 85 + 10); cr.stroke()
    glow(cr, 300, 150, 1100, LAMP, .35)
    rrect(cr, -200, 620, 760, 520, 30); fill(cr, (.62, .62, .64))  # laptop corner
    for r in range(5):
        for k in range(8): rrect(cr, -150 + k * 82 + r * 6, 680 + r * 70, 66, 52, 6); fill(cr, (.18, .18, .2))
    rrect(cr, 1500, 760, 200, 220, 20); fill(cr, RED); ellipse(cr, 1600, 762, 100, 18); fill(cr, (.3, .06, .05))
    # the print slides in (carried by a hand) and settles
    u = ramp(t, 21.0, 21.9)
    cr.save(); cr.translate(lerp(1900, 1050, u), lerp(-500, 470, u)); cr.rotate(lerp(.5, -.06, u))
    col(cr, (0, 0, 0), .35); rrect(cr, -470 + 18, -330 + 24, 940, 660, 6); cr.fill()
    rrect(cr, -470, -330, 940, 660, 6); fill(cr, (.95, .94, .9))
    cr.select_font_face("JetBrains Mono", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL); cr.set_font_size(30); col(cr, INK); cr.move_to(-410, -260); cr.show_text("APRIL 9, 2012")
    cr.set_line_width(3); cr.move_to(-410, -235); cr.line_to(410, -235); cr.stroke()
    cr.select_font_face("Liberation Serif", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD); cr.set_font_size(76); cr.move_to(-410, -150); cr.show_text("Facebook buys Instagram")
    steps = [(0.0, "$1,000"), (24.9, "$1,000,000"), (25.6, "$1,000,000,000")]
    cur = [s for a, s in steps if t >= a][-1]; prev, v = None, 1.0
    for (a, s), (a0, s0) in zip(steps[1:], steps[:-1]):
        if a <= t < a + .35: prev, v = s0, ease((t - a) / .35)
    cr.save(); cr.rectangle(-420, -120, 860, 150); cr.clip(); cr.set_font_size(110)
    if prev: cr.move_to(-410, -10 - 140 * v); cr.show_text(prev); cr.move_to(-410, -10 + 140 * (1 - v)); cr.show_text(cur)
    else: cr.move_to(-410, -10); cr.show_text(cur)
    cr.restore()
    for i in range(7): rrect(cr, -410, 60 + i * 34, 820 - (i * 53) % 220, 14, 3); fill(cr, (.6, .6, .58))
    cr.restore()
    if u < 1:  # the hand that places it
        hx, hy = lerp(2000, 1500, u), lerp(-300, 760, u)
        limb(cr, [(2200, -200), (hx + 160, hy - 120)], 120, MUSTARD); hand(cr, hx, hy, 2.4, math.pi * .85, .6)
    elif t < 22.6:
        k = ramp(t, 21.9, 22.6); hx, hy = lerp(1500, 2300, k), lerp(760, 200, k)
        limb(cr, [(2300, -200), (hx + 160, hy - 120)], 120, MUSTARD); hand(cr, hx, hy, 2.4, math.pi * .85, .2)
    return c.array()[0]

# ---------------- edit ----------------
def picture(t):
    if t < 3.0:
        w = ramp(t, .45, .7) * (1 - ramp(t, 1.35, 1.65))
        return set_a(t, focus=(lerp(2.5, 0.0, w), lerp(0.0, 6.0, w)))
    if t < 7.0: return set_a(t, zoom=ramp(t, 3.0, 4.15))
    if t < 11.0: return set_b(t)
    if t < 16.0: return set_a(t, zoom=.32, mode="type")
    if t < 19.0: return set_a(t, zoom=1.0, mode="type")
    if t < 21.0: return set_c(t)
    if t < 28.2: return set_d(t)
    return set_a(t, zoom=.32, mode="type")

CAPS = [
    (0.3, 2.8, [("It’s 2012.", CREAM)]), (5.3, 7.0, [("From 2026.", CREAM)]), (7.4, 10.8, [("You get 20 questions.", CREAM)]),
    (11.8, 15.8, [("“Tomorrow’s winning numbers?”", CREAM)]), (16.2, 17.6, [("Future results ", CREAM), ("locked.", MAG)]),
    (17.6, 19.0, [("19", MAG), (" left.", CREAM)]), (19.6, 23.8, [("April 9, 2012", CREAM)]),
    (24.0, 25.5, [("Facebook’s deal for Instagram", CREAM)]), (25.5, 27.0, [("About $1 billion.", CREAM)]),
    (27.0, 29.6, [("Could you build the next one?", CREAM)]),
]
LABELS = [(0.2, 3.0, "A what-if story.")]

def captions(t):
    c = Canvas(); cr = c.cr; sh = Canvas(); sc = sh.cr; any_ = False
    for a, b, segs in CAPS:
        if a <= t < b:
            al = min(1.0, (t - a) / .18, (b - t) / .18); any_ = True
            for cc in (cr, sc): cc.select_font_face("Inter", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD); cc.set_font_size(56)
            tw = sum(cr.text_extents(s).x_advance for s, _ in segs); x = (W - tw) / 2
            for s, colr in segs:
                sc.move_to(x + 2, 966); sc.text_path(s); col(sc, (.13, .13, .15), al); sc.set_line_width(12); sc.stroke_preserve(); sc.fill()
                cr.move_to(x, 963); col(cr, colr, al); cr.show_text(s); x += cr.text_extents(s).x_advance
    for a, b, s in LABELS:
        if a <= t < b:
            al = min(1.0, (t - a) / .3, (b - t) / .3); any_ = True
            for cc in (cr, sc): cc.select_font_face("Inter", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL); cc.set_font_size(34)
            sc.move_to(66, 92); sc.text_path(s); col(sc, (.13, .13, .15), al); sc.set_line_width(10); sc.stroke_preserve(); sc.fill()
            cr.move_to(64, 89); col(cr, CREAM, al); cr.show_text(s)
    if not any_: return None
    s_rgb, s_a = blur_layer(sh.array(), 6); s_a = np.minimum(s_a * 1.6, .9); s_rgb = s_rgb / np.maximum(blur_layer(sh.array(), 6)[1], 1e-4) * s_a
    return (s_rgb, s_a), c.array()

def frame(i, rng, with_caps=True):
    t = i / FPS
    img = grain_and_vignette(picture(t), rng)
    if not with_caps: return img
    cl = captions(t)
    if cl: img = over(img, cl[0]); img = over(img, cl[1])
    return np.clip(img, 0, 1)

def main():
    if sys.argv[1] == "still":
        for a in sys.argv[2:]:
            t = float(a); img = frame(int(round(t * FPS)), np.random.default_rng(0))
            cv2.imwrite(os.path.join(OUT, "still_%05.2f.jpg" % t), cv2.cvtColor((img * 255).astype(np.uint8), cv2.COLOR_RGB2BGR))
        return
    if sys.argv[1] == "chunk":
        k, i0, i1 = map(int, sys.argv[2:5]); rng = np.random.default_rng(k)
        enc = lambda p: subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "%dx%d" % (W, H), "-r", str(FPS), "-i", "-",
                                          "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p", p], stdin=subprocess.PIPE)
        pc, pt = enc(os.path.join(OUT, ".oa_cap%d.mp4" % k)), enc(os.path.join(OUT, ".oa_clean%d.mp4" % k))
        for i in range(i0, i1):
            t = i / FPS; img = grain_and_vignette(picture(t), rng)
            pt.stdin.write((img * 255).astype(np.uint8).tobytes())
            cl = captions(t)
            if cl: img = np.clip(over(over(img, cl[0]), cl[1]), 0, 1)
            pc.stdin.write((img * 255).astype(np.uint8).tobytes())
        for p in (pc, pt): p.stdin.close(); p.wait()
        return
    n = int(DUR * FPS); k = 4; edges = [int(n * j / k) for j in range(k + 1)]
    ps = [subprocess.Popen([sys.executable, __file__, "chunk", str(j), str(edges[j]), str(edges[j + 1])]) for j in range(k)]
    for p in ps: p.wait()
    for kind, name in (("cap", "opening-anim-30s.mp4"), ("clean", "opening-anim-30s-textless.mp4")):
        lst = os.path.join(OUT, ".oa_%s.txt" % kind)
        with open(lst, "w") as f:
            for j in range(k): f.write("file '.oa_%s%d.mp4'\n" % (kind, j))
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", lst, "-i", WAV, "-map", "0:v", "-map", "1:a",
                        "-c:v", "libx264", "-preset", "slow", "-b:v", "10M", "-pix_fmt", "yuv420p", "-af", "volume=-1.2dB", "-c:a", "aac", "-b:a", "256k", "-shortest",
                        "-movflags", "+faststart", os.path.join(OUT, name)], check=True)
        for j in range(k): os.remove(os.path.join(OUT, ".oa_%s%d.mp4" % (kind, j)))
    print("done")

if __name__ == "__main__":
    main()
