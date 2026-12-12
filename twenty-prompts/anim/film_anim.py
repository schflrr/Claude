"""Twenty Prompts, animated: the full eight-minute film in the house style.

Timeline, captions, prompt counter, labels and sound come from film/film.py (same beats as the brief).
0:00-0:30 is opening_anim.py. Every scene after is drawn and animated here.

    python3 film_anim.py still T [T ...]
    python3 film_anim.py render [workers]
"""
import os, sys, math, subprocess
import numpy as np, cv2, cairo
from style import *
from cast import maya_front, maya_back, hand, hoop, curls
from cast2 import person, crowd, MOM, COURIER, FRIEND_LOOKS
import opening_anim as OA
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "film"))
import film as TL  # timeline: overlay(), Q, sound

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, "out"); os.makedirs(OUT, exist_ok=True)
FPS, DUR = 24, 480.0
MAYA = dict(skin=SKIN, skin_sh=SKIN_SH, hair=HAIR, style="curly", top=MUSTARD, top_sh=MUSTARD_SH, earrings=True, watch=True)

def font(cr, size, bold=True, mono=False):
    cr.select_font_face("JetBrains Mono" if mono else "Inter", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD if bold else cairo.FONT_WEIGHT_NORMAL); cr.set_font_size(size)

def text(cr, x, y, s, size, c, bold=True, mono=False, center=False, a=1.0):
    font(cr, size, bold, mono); e = cr.text_extents(s); cr.move_to(x - (e.x_advance / 2 if center else 0), y); col(cr, c, a); cr.show_text(s)

# ---------------- props ----------------
def phone(cr, x, y, s, screen, rot=0.0, lit=1.0):
    """A plain 2012-style phone (no branding). screen(cr) draws into a 300x450 box."""
    cr.save(); cr.translate(x, y); cr.rotate(rot); cr.scale(s, s)
    col(cr, (0, 0, 0), .35); rrect(cr, -170 + 14, -290 + 18, 340, 580, 46); cr.fill()
    rrect(cr, -170, -290, 340, 580, 46); fill(cr, (.09, .09, .1)); rrect(cr, -166, -286, 332, 572, 43); col(cr, (.5, .5, .52)); cr.set_line_width(3); cr.stroke()
    rrect(cr, -40, -262, 80, 10, 5); fill(cr, (.25, .25, .27)); ellipse(cr, 0, 255, 22, 22); col(cr, (.3, .3, .32)); cr.set_line_width(3); cr.stroke()
    cr.save(); cr.rectangle(-150, -225, 300, 450); cr.clip(); cr.translate(-150, -225)
    if lit > 0: screen(cr)
    if lit < 1: cr.rectangle(0, 0, 300, 450); col(cr, (.02, .02, .03), 1 - lit); cr.fill()
    vgrad(cr, 0, 0, 300, 450, [(0, (1, 1, 1), .10), (.5, (1, 1, 1), 0), (1, (1, 1, 1), .04)]); cr.rectangle(0, 0, 300, 450); cr.fill()
    cr.restore(); cr.restore()

def mini(cr, w, h, who, t, mug=True, bg=None):
    """A little photo: Maya with the red mug or Mom with the yellow mug, drawn at any size."""
    cr.save(); cr.rectangle(0, 0, w, h); cr.clip()
    vgrad(cr, 0, 0, 0, h, [(0, bg or ((.30, .25, .2) if who == "maya" else (.85, .8, .7)), 1), (1, (.15, .12, .1) if who == "maya" else (.6, .5, .4), 1)]); cr.rectangle(0, 0, w, h); cr.fill()
    s = h / 900
    look = MAYA if who == "maya" else MOM
    hx = w * .5; hy = h * .38
    mx = hx + (-170 if who == "maya" else 170) * s
    person(cr, hx, hy, s, t, look, dict(smile=.8, open=.25), seed=4 if who == "maya" else 7)
    if mug:
        c = RED if who == "maya" else YELLOW; cs = RED_SH if who == "maya" else (.8, .6, .1)
        rrect(cr, mx - 70 * s, hy + 220 * s, 140 * s, 160 * s, 18 * s); fill(cr, c)
        col(cr, cs); cr.set_line_width(20 * s); side = -1 if who == "maya" else 1
        cr.arc(mx + side * 75 * s, hy + 300 * s, 36 * s, (math.pi * .6 if side < 0 else -1.4), (math.pi * 1.4 if side < 0 else 1.4)); cr.stroke()
        ellipse(cr, mx, hy + 222 * s, 70 * s, 14 * s); fill(cr, (.25, .12, .06))
        for k in range(3):
            col(cr, (1, 1, 1), .25); cr.set_line_width(6 * s); x0 = mx - 30 * s + k * 30 * s
            cr.move_to(x0, hy + 200 * s); cr.curve_to(x0 - 20 * s, hy + 150 * s, x0 + 20 * s, hy + 120 * s, x0 + 5 * s * math.sin(t * 2 + k), hy + 70 * s); cr.stroke()
    cr.restore()

def pair_screen(t, left="maya", right="mom", flipped=False):
    def scr(cr):
        cr.save(); cr.rectangle(0, 0, 150, 450); cr.clip()
        if flipped: cr.translate(150, 0); cr.scale(-1, 1)
        mini(cr, 150, 450, left, t); cr.restore()
        cr.save(); cr.translate(150, 0); cr.rectangle(0, 0, 150, 450); cr.clip()
        if flipped: cr.translate(150, 0); cr.scale(-1, 1)
        mini(cr, 150, 450, right, t); cr.restore()
        col(cr, (1, 1, 1), .8); cr.set_line_width(2); cr.move_to(150, 0); cr.line_to(150, 450); cr.stroke()
    return scr

def spinner(cr, x, y, r, t, c=(1, 1, 1)):
    cr.set_line_width(r * .22)
    for k in range(12):
        a = t * 2 * math.pi * .9 + k * math.pi / 6; col(cr, c, (k + 1) / 12)
        cr.move_to(x + .45 * r * math.cos(a), y + .45 * r * math.sin(a)); cr.line_to(x + r * math.cos(a), y + r * math.sin(a)); cr.stroke()

def mug(cr, x, y, s, c, side=1, steam=True, t=0.0):
    rrect(cr, x - 70 * s, y - 80 * s, 140 * s, 160 * s, 18 * s); fill(cr, c)
    col(cr, mix(c, (0, 0, 0), .25)); cr.set_line_width(20 * s); cr.arc(x + side * 75 * s, y, 36 * s, (-1.4 if side > 0 else math.pi * .6), (1.4 if side > 0 else math.pi * 1.4)); cr.stroke()
    ellipse(cr, x, y - 78 * s, 70 * s, 14 * s); fill(cr, (.25, .12, .06))
    if steam:
        for k in range(3):
            col(cr, (1, 1, 1), .22); cr.set_line_width(7 * s); x0 = x - 30 * s + k * 30 * s
            cr.move_to(x0, y - 95 * s); cr.curve_to(x0 - 20 * s, y - 150 * s, x0 + 20 * s, y - 180 * s, x0 + 8 * s * math.sin(t * 2 + k), y - 240 * s); cr.stroke()

def desk_top(cr, t, lamp=True):
    vgrad(cr, 0, 0, W, H, [(0, WOOD2, 1), (1, WOOD, 1)]); cr.rectangle(0, 0, W, H); cr.fill()
    for k in range(14): col(cr, (0, 0, 0), .07); cr.set_line_width(4); cr.move_to(0, k * 85); cr.curve_to(700, k * 85 + 30, 1300, k * 85 - 20, W, k * 85 + 10); cr.stroke()
    if lamp: glow(cr, 300, 150, 1100, LAMP, .35)

def night_window(cr, x, y, w, h, t, rain, seed=1, taxi_at=None):
    cr.save(); cr.rectangle(x, y, w, h); cr.clip()
    vgrad(cr, 0, y, 0, y + h, [(0, (.05, .07, .12), 1), (1, (.12, .15, .24), 1)]); cr.rectangle(x, y, w, h); cr.fill()
    r = np.random.default_rng(seed)
    for i in range(int(w / 90) + 1):
        bh = r.uniform(.3, .8) * h; bx = x + i * 90; col(cr, (.09, .11, .17)); cr.rectangle(bx, y + h - bh, 84, bh); cr.fill()
        for wy in range(int(y + h - bh + 16), int(y + h - 10), 34):
            for wx in range(int(bx + 8), int(bx + 76), 22):
                if (wx * 7 + wy * 3 + i) % 5 < 2: col(cr, LAMP, .5); cr.rectangle(wx, wy, 9, 13); cr.fill()
    if taxi_at is not None: taxi(cr, taxi_at, y + h - 40, .6)
    rain.draw(cr, t)
    cr.restore()

# ---------------- shop front (Maya at her desk, facing us) ----------------
RAIN_SHOP = RainField(160, 60, 40, 600, 620, seed=11)
def shop_front(t, P, dark=0.0, glow_phone=False, copier_out=0.0, hold_phone=None, card=False):
    c = Canvas(); cr = c.cr
    vgrad(cr, 0, 0, 0, H, [(0, (.22, .25, .26), 1), (1, (.14, .15, .16), 1)]); cr.rectangle(0, 0, W, H); cr.fill()
    cr.rectangle(60, 40, 560, 600); fill(cr, (.08, .1, .16))
    for rr in range(0, 600, 40):
        for k in range(0, 560, 80): col(cr, (.35, .17, .13), .6); cr.rectangle(60 + k + (40 if (rr // 40) % 2 else 0), 40 + rr, 74, 34); cr.fill()
    if dark < .5: col(cr, LAMP, .7); cr.rectangle(220, 160, 50, 70); cr.fill(); cr.rectangle(420, 300, 50, 70); cr.fill()
    taxi(cr, lerp(-200, 900, ((t - 19) / 3.0) % 1.0), 560, .6, lights=True) if dark < .5 else None
    RAIN_SHOP.draw(cr, t)
    col(cr, (.05, .05, .06)); cr.set_line_width(22); cr.rectangle(60, 40, 560, 600); cr.stroke(); cr.move_to(340, 40); cr.line_to(340, 640); cr.stroke()
    rrect(cr, 700, 300, 420, 520, 16); fill(cr, COPIER); rrect(cr, 700, 250, 420, 80, 14); fill(cr, COPIER_SH)
    rrect(cr, 1000, 350, 90, 50, 6); fill(cr, (.2, .3, .3))
    if dark < .5: col(cr, (.3, 1, .6), .8 if int(t * 3) % 2 else .3); ellipse(cr, 1020, 375, 6, 6); cr.fill()
    for k in range(3): rrect(cr, 730, 460 + k * 110, 360, 90, 8); fill(cr, COPIER_SH)
    if copier_out > 0: rrect(cr, 760, 380 - 80 * copier_out, 300, 20 + 160 * copier_out, 4); fill(cr, (.96, .96, .94))
    for k in range(3): rrect(cr, 1500, 200 + k * 180, 400, 16, 4); fill(cr, (.3, .26, .2)); rrect(cr, 1530, 120 + k * 180, 300, 80, 4); fill(cr, (.85, .82, .74))
    if dark < .5: col(cr, (.95, .9, .8), .6); cr.rectangle(1300, 0, 520, 24); cr.fill(); glow(cr, 1560, 30, 300, (.9, .95, 1), .25); glow(cr, 230, 420, 380, LAMP, .5)
    Pm = dict(P)
    if hold_phone is not None:
        Pm.update(lh=(1080, 820), rh=(1290, 820), lh_curl=.7, rh_curl=.7)
    maya_front(cr, 1180, 400, 1.0, t, Pm)
    if hold_phone is not None:
        phone(cr, 1185, 760, .45, hold_phone[0], rot=hold_phone[1], lit=hold_phone[2] if len(hold_phone) > 2 else 1)
    if card:
        cr.save(); cr.translate(1185, 790); cr.rotate(-.05); rrect(cr, -170, -110, 340, 220, 8); fill(cr, (.96, .94, .88))
        col(cr, (.55, .35, .2), .8); cr.set_line_width(7); cr.arc(0, 0, 55, 0, 2 * math.pi); cr.stroke(); cr.set_line_width(5); cr.arc(68, 0, 22, -1.4, 1.4); cr.stroke(); cr.restore()
    vgrad(cr, 0, 860, 0, H, [(0, WOOD2, 1), (1, WOOD, 1)]); cr.rectangle(0, 860, W, 220); cr.fill()
    poly(cr, [(330, 520), (380, 500), (520, 870), (470, 880)]); fill(cr, (.68, .68, .7)); poly(cr, [(470, 880), (900, 860), (920, 890), (480, 905)]); fill(cr, (.6, .6, .62))
    glow(cr, 560, 640, 260, CREAM if dark < .5 else AMBER, .25)
    mug(cr, 1400, 840, 1.0, RED, 1, steam=dark < .5, t=t)
    img = c.array()[0]
    if dark > 0:
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        lightmap = np.clip(1 - np.hypot(xx - 1185, yy - 640) / 700, 0, 1) ** 1.5 if glow_phone else np.zeros((H, W), np.float32)
        tint = np.array([.55, .7, 1.0], np.float32)
        img = img * (1 - dark) + dark * (img * .16 * tint + img * lightmap[..., None] * .9 * np.array([.8, .9, 1.0], np.float32))
    return img

# ---------------- exteriors ----------------
RAIN_ST = RainField(500, 0, 0, W, H, seed=21, speed=(900, 1700))
def street_night(t, lights=1.0, courier=0.0, taxi_x=None, wind=0.0, morning=0.0, shop_text=True):
    c = Canvas(); cr = c.cr
    sky0 = mix((.04, .06, .11), (.62, .70, .80), morning); sky1 = mix((.12, .14, .22), (.95, .85, .70), morning)
    vgrad(cr, 0, 0, 0, 640, [(0, sky0, 1), (1, sky1, 1)]); cr.rectangle(0, 0, W, H); cr.fill()
    r = np.random.default_rng(31)
    for i in range(12):  # buildings
        bx = i * 170 - 40; bh = r.uniform(380, 640); bc = mix((.10, .10, .14), (.45, .33, .28), morning)
        col(cr, mix(bc, (.2, .1, .08), .3 * (i % 2))); cr.rectangle(bx, 640 - bh, 168, bh); cr.fill()
        for wy in range(int(640 - bh + 30), 600, 60):
            for wx in range(int(bx + 20), int(bx + 150), 40):
                on = ((wx * 13 + wy * 7 + i) % 7 < 3) and lights > ((wx * 31 + wy) % 97) / 97
                if on and morning < .5: col(cr, LAMP, .8); cr.rectangle(wx, wy, 20, 30); cr.fill()
                else: col(cr, (.05, .05, .08) if morning < .5 else (.6, .65, .72), .9); cr.rectangle(wx, wy, 20, 30); cr.fill()
        col(cr, (.05, .05, .06), .6); cr.set_line_width(4)
        if i % 3 == 1:
            for k in range(4): cr.rectangle(bx + 30, 640 - bh + 80 + k * 110, 100, 60); cr.stroke()
    # the copy shop front, glowing
    sx, sy = 1000, 360
    rrect(cr, sx, sy, 640, 300, 6); fill(cr, mix((.08, .08, .1), (.35, .3, .28), morning))
    if lights > .1:
        vgrad(cr, 0, sy + 40, 0, sy + 280, [(0, (1, .85, .55), .9 * lights), (1, (.9, .65, .35), .9 * lights)]); cr.rectangle(sx + 30, sy + 40, 580, 240); cr.fill()
        glow(cr, sx + 320, sy + 300, 600, LAMP, .35 * lights)
        cr.save(); cr.rectangle(sx + 30, sy + 40, 580, 240); cr.clip(); person(cr, sx + 430, sy + 170, .28, t, MAYA, dict(look=-.4), seed=2); cr.restore()
    col(cr, (.12, .2, .24)); poly(cr, [(sx - 20, sy - 10), (sx + 660, sy - 10), (sx + 700, sy + 40), (sx - 60, sy + 40)]); cr.fill()
    # street
    vgrad(cr, 0, 660, 0, H, [(0, mix((.07, .08, .1), (.4, .38, .36), morning), 1), (1, mix((.03, .03, .04), (.25, .23, .22), morning), 1)]); cr.rectangle(0, 660, W, H); cr.fill()
    for k in range(30):  # reflections
        rx = (k * 211) % W; col(cr, LAMP if k % 3 else (1, .3, .2), .25 * lights * (1 - morning)); cr.rectangle(rx, 700 + (k * 53) % 300, 10 + k % 9, 60 + (k * 7) % 80); cr.fill()
    col(cr, (.6, .6, .55), .5); cr.set_line_width(6); cr.set_dash([60, 50])
    cr.move_to(0, 860); cr.line_to(W, 860); cr.stroke(); cr.set_dash([])
    # streetlamps
    for lx in (300, 1800):
        col(cr, (.1, .1, .12)); cr.set_line_width(14); cr.move_to(lx, 700); cr.line_to(lx, 260); cr.stroke(); rrect(cr, lx - 40, 240, 80, 30, 10); cr.fill()
        if lights > .2 and morning < .5: glow(cr, lx, 280, 260, LAMP, .5 * lights)
    # courier with bike at the shop
    if courier > 0:
        bx = sx - 120
        for wx in (bx - 70, bx + 90): col(cr, (.08, .08, .09)); cr.set_line_width(10); cr.arc(wx, 640, 62, 0, 2 * math.pi); cr.stroke()
        col(cr, (.75, .15, .12)); cr.set_line_width(12); poly(cr, [(bx - 70, 640), (bx, 560), (bx + 90, 640), (bx + 20, 640)]); cr.stroke()
        person(cr, bx + 30 + 40 * (1 - courier), 420, .32, t, COURIER, dict(lh=(bx + 10, 600), rh=(bx + 40, 610), rh_curl=.8), seed=5)
    if taxi_x is not None: taxi(cr, taxi_x, 780, 1.25)
    if morning < .9: RAIN_ST.draw(cr, t, scale=1.2 + wind)
    if wind > 0:
        rng = np.random.default_rng(int(t * 3))
        for k in range(14):
            lx = (k * 157 + t * 900 * (1 + k % 3)) % (W + 200) - 100; ly = 300 + (k * 97 + 120 * math.sin(t * 2 + k)) % 600
            cr.save(); cr.translate(lx, ly); cr.rotate(t * 5 + k); ellipse(cr, 0, 0, 16, 8); fill(cr, (.75, .42, .12)); cr.restore()
    return c.array()[0]

def skyline(t, dark_from=362.0):
    c = Canvas(); cr = c.cr
    vgrad(cr, 0, 0, 0, H, [(0, (.04, .05, .08), 1), (.6, (.10, .12, .18), 1), (1, (.03, .03, .05), 1)]); cr.rectangle(0, 0, W, H); cr.fill()
    for k in range(6):  # clouds moving
        cx = (k * 400 + t * 25) % (W + 600) - 300; col(cr, (.15, .17, .22), .5); ellipse(cr, cx, 120 + k * 30, 360, 60); cr.fill()
    r = np.random.default_rng(41)
    for i in range(40):
        bx = i * 50 - 10; bh = r.uniform(120, 460) * (1.6 if i in (14, 15) else 1); depth = r.uniform(0, 1)
        col(cr, mix((.07, .08, .11), (.12, .13, .17), depth)); cr.rectangle(bx, 760 - bh, 48, bh); cr.fill()
        uptown = i > 30
        frac = 1.0 if uptown else 1 - ramp(t, dark_from + (30 - i) * .25, dark_from + (30 - i) * .25 + .6)
        for wy in range(int(760 - bh + 10), 750, 20):
            for wx in range(int(bx + 6), int(bx + 42), 12):
                if (wx * 7 + wy * 3) % 4 == 0 and frac > .05: col(cr, LAMP, .8 * frac); cr.rectangle(wx, wy, 5, 8); cr.fill()
    vgrad(cr, 0, 760, 0, H, [(0, (.06, .07, .1), 1), (1, (.02, .02, .03), 1)]); cr.rectangle(0, 760, W, H); cr.fill()
    RainField(400, 0, 0, W, H, seed=44).draw(cr, t, c=(.6, .7, .85))
    return c.array()[0]

# ---------------- diner ----------------
def diner(t, mom_P, maya_P=None, night=False, empty_seat=True, snow=False, lights=1.0, mugs=None, phone_scr=None):
    c = Canvas(); cr = c.cr
    vgrad(cr, 0, 0, 0, H, [(0, (.55, .42, .35) if not night else (.25, .18, .16), 1), (1, (.3, .2, .16) if not night else (.12, .08, .07), 1)]); cr.rectangle(0, 0, W, H); cr.fill()
    # big window
    wx, wy, ww, wh = 300, 60, 1320, 540
    if night: vgrad(cr, 0, wy, 0, wy + wh, [(0, (.05, .07, .12), 1), (1, (.12, .15, .22), 1)])
    elif snow: vgrad(cr, 0, wy, 0, wy + wh, [(0, (.75, .82, .9), 1), (1, (.95, .9, .82), 1)])
    else: vgrad(cr, 0, wy, 0, wy + wh, [(0, (.65, .80, .95), 1), (1, (1, .92, .75), 1)])
    cr.rectangle(wx, wy, ww, wh); cr.fill()
    cr.save(); cr.rectangle(wx, wy, ww, wh); cr.clip()
    for i in range(9): col(cr, (.45, .3, .25) if not night else (.08, .08, .1)); cr.rectangle(wx + i * 150, wy + 200 - (i % 3) * 40, 140, 400); cr.fill()
    if not night: taxi(cr, (t * 160) % (ww + 600) + wx - 300, wy + wh - 50, .55, lights=False)
    if night: RainField(160, wx, wy, wx + ww, wy + wh, seed=51).draw(cr, t)
    if snow:
        rr = np.random.default_rng(5)
        for k in range(160):
            sx = wx + (rr.uniform(0, ww) + 20 * math.sin(t + k)) % ww; sy = wy + (rr.uniform(0, wh) + t * rr.uniform(30, 80)) % wh
            col(cr, (1, 1, 1), .85); ellipse(cr, sx, sy, 4, 4); cr.fill()
        glow(cr, wx + ww * .55, wy + 120, 360, (1, .9, .6), .6)
    cr.restore()
    col(cr, (.75, .75, .78)); cr.set_line_width(20); cr.rectangle(wx, wy, ww, wh); cr.stroke(); cr.move_to(wx + ww / 2, wy); cr.line_to(wx + ww / 2, wy + wh); cr.stroke()
    for lx in (520, 960, 1400):
        col(cr, (.2, .15, .12)); cr.set_line_width(4); cr.move_to(lx, 0); cr.line_to(lx, 40); cr.stroke(); ellipse(cr, lx, 52, 40, 18); fill(cr, (.9, .75, .4))
        if lights > .1: glow(cr, lx, 70, 260, LAMP, .45 * lights)
    # booth backs (red)
    rrect(cr, 60, 420, 520, 520, 60); fill(cr, (.68, .14, .14)); rrect(cr, 1340, 420, 520, 520, 60); fill(cr, (.68, .14, .14))
    for bx in (60, 1340):
        for k in range(5): col(cr, (.5, .08, .08)); cr.set_line_width(6); cr.move_to(bx + 60 + k * 100, 450); cr.line_to(bx + 60 + k * 100, 900); cr.stroke()
    if maya_P is not None: maya_front(cr, 470, 470, .85, t, maya_P)
    elif empty_seat: glow(cr, 320, 700, 200, (0, 0, 0), .15)
    person(cr, 1450, 470, .85, t, MOM, mom_P, seed=7)
    # table
    vgrad(cr, 0, 840, 0, H, [(0, (.85, .85, .87), 1), (1, (.6, .6, .63), 1)]); poly(cr, [(200, 840), (1720, 840), (1820, H), (100, H)]); cr.fill()
    col(cr, (.75, .75, .78)); cr.set_line_width(10); cr.move_to(200, 842); cr.line_to(1720, 842); cr.stroke()
    for (sx, c_) in ((880, (.85, .85, .9)), (960, (.95, .9, .2)), (1040, (.85, .2, .15))):
        rrect(cr, sx - 22, 760, 44, 90, 8); fill(cr, c_); rrect(cr, sx - 22, 750, 44, 20, 4); fill(cr, (.8, .8, .82))
    if phone_scr: phone(cr, 1250, 950, .32, phone_scr, rot=.15)
    if mugs: mugs(cr)
    img = c.array()[0]
    if lights < 1: img = img * (.25 + .75 * lights)
    return img

# ---------------- the scenes ----------------
def contacts_screen(t, a):
    def scr(cr):
        cr.rectangle(0, 0, 300, 450); fill(cr, (.95, .95, .96)); rrect(cr, 0, 0, 300, 56, 0); fill(cr, (.3, .4, .55)); text(cr, 150, 38, "Contacts", 26, (1, 1, 1), center=True)
        names = ["", "", "", "", "Mom", "", "", ""]; off = 324 * ramp(t, a, a + 2.2)
        for i, n in enumerate(names):
            y = 80 + i * 56 - off + 220
            if y < 56 or y > 450: continue
            col(cr, (.85, .85, .87)); cr.set_line_width(1); cr.move_to(16, y + 44); cr.line_to(284, y + 44); cr.stroke()
            if n: rrect(cr, 4, y, 292, 44, 6); fill(cr, (1, .93, .8)); text(cr, 30, y + 31, n, 28, INK)
            else: rrect(cr, 30, y + 14, 120 + (i * 37) % 80, 14, 6); fill(cr, (.88, .88, .9))
    return scr

def s_02a(t):
    if t < 39.0: return street_night(t, courier=ramp(t, 35.5, 37.0), taxi_x=lerp(-600, 2600, ramp(t, 34.0, 36.6)))
    if t < 43.0:
        d = Canvas(); desk_top(d.cr, t); hx = 960
        phone(d.cr, hx, 560, 1.15, contacts_screen(t, 39.2), rot=-.05)
        hand(d.cr, hx + 120, 820 - 60 * min(1, (t - 39.2) % 0.8), 2.2, -math.pi / 2 - .3, .3)
        return d.array()[0]
    return diner(t, dict(look=.6, smile=.1, blink=1 if (t % 4) < .12 else 0), night=True, phone_scr=None)

def s_03(t):
    c = Canvas(); cr = c.cr; desk_top(cr, t)
    cr.save(); cr.translate(1300, 260); cr.rotate(-.08); rrect(cr, -330, -170, 660, 340, 6); fill(cr, (.93, .92, .88))
    col(cr, (.35, .35, .38), .8); cr.set_line_width(3)
    for k in range(3): rrect(cr, -290 + k * 210, -140, 170, 280, 24); cr.stroke(); rrect(cr, -270 + k * 210, -110, 130, 200, 6); cr.stroke()
    cr.restore()
    u = ramp(t, 48.0, 50.4)
    for side, who in ((-1, "maya"), (1, "mom")):
        x = 960 + side * lerp(330, 152, u); cr.save(); cr.translate(x, 640); cr.rotate(side * .04 * (1 - u))
        col(cr, (0, 0, 0), .35); rrect(cr, -150 + 12, -200 + 16, 300, 400, 4); cr.fill(); rrect(cr, -150, -200, 300, 400, 4); fill(cr, (.97, .96, .93))
        cr.translate(-136, -186); mini(cr, 272, 372, who, t); cr.restore()
    for side in (-1, 1):
        hx = 960 + side * lerp(560, 380, u); limb(cr, [(960 + side * 1100, 1180), (hx + side * 180, 900)], 120, MUSTARD); hand(cr, hx, 820, 2.4, math.pi / 2 + side * 1.1 + (math.pi if side > 0 else 0), .4, watch=side < 0)
    col(cr, (.95, .85, .3)); cr.set_line_width(14); cr.move_to(300, 980); cr.line_to(620, 900); cr.stroke(); col(cr, INK); cr.set_line_width(14); cr.move_to(620, 900); cr.line_to(650, 892); cr.stroke()
    return c.array()[0]

def code_screen(t, flipped):
    def ui_(cr):
        cr.rectangle(0, 0, 1640, 1000); fill(cr, (.12, .13, .16))
        for k in range(18):
            y = 60 + k * 48 - (t * 30 % 48); w = 200 + (k * 137) % 520
            rrect(cr, 60 + (k % 4) * 40, y, w, 18, 6); fill(cr, [(.5, .7, .9), (.9, .6, .4), (.6, .85, .5), (.85, .5, .8)][k % 4])
        phone(cr, 1230, 500, 1.4, pair_screen(t, flipped=flipped))
    return ui_

def s_03a(t):
    c = Canvas(); cr = c.cr
    OA.set_a_bg(cr, t)
    x, y, w, h = 230, 160, 1000, 610
    rrect(cr, x - 30, y - 30, w + 60, h + 60, 20); fill(cr, (.58, .58, .6))
    cr.save(); cr.translate(x, y); cr.scale(w / 1640, h / 1000); code_screen(t, flipped=True)(cr); cr.restore()
    vgrad(cr, 0, 800, 0, H, [(0, WOOD2, 1), (1, WOOD, 1)]); cr.rectangle(0, 800, W, 300); cr.fill()
    poly(cr, [(x - 60, y + h + 30), (x + w + 60, y + h + 30), (x + w + 160, H), (x - 160, H)]); fill(cr, (.66, .66, .68))
    # Maya's hand raising the sketch to compare
    u = ramp(t, 56.5, 57.6) * (1 - ramp(t, 63.0, 64.0))
    cr.save(); cr.translate(lerp(-300, 120, u), lerp(900, 420, u)); cr.rotate(-.12); rrect(cr, -150, -230, 300, 460, 6); fill(cr, (.93, .92, .88))
    col(cr, (.35, .35, .38)); cr.set_line_width(4); rrect(cr, -90, -170, 180, 320, 26); cr.stroke(); rrect(cr, -70, -130, 140, 220, 6); cr.stroke()
    ellipse(cr, -25, 0, 30, 34); cr.stroke(); ellipse(cr, 30, 0, 30, 34); cr.stroke(); cr.restore()
    hand(cr, lerp(-200, 220, u), lerp(1000, 640, u), 2.0, -math.pi / 2 + .4, .7, watch=True)
    maya_back(cr, 1680, 330, 1.15, t, dict(cheek=0, nod=0))
    return c.array()[0]

def s_03b(t):
    u = t - 66.0
    rot = -math.pi / 2 * ramp(t, 67.0, 68.0) * (1 - ramp(t, 70.0, 70.6))
    tilt = -.35 * ramp(t, 67.4, 68.2) * (1 - ramp(t, 70.0, 70.6))
    laugh = ramp(t, 68.4, 68.9)
    return shop_front(t, dict(tilt=tilt, smile=lerp(-.2, .95, laugh), open=.6 * laugh, brow=lerp(-.5, .4, laugh), blink=1 if 72.5 < t < 72.65 else 0, look=.2),
                      hold_phone=(pair_screen(t, flipped=t < 70.3), rot))

def s_04(t):
    lift = ramp(t, 75.5, 77.0)
    mx, my = lerp(1640, 1560, lift), lerp(900, 640, lift)
    def mugs(cr): mug(cr, mx, my, 1.0, YELLOW, 1, True, t)
    return diner(t, dict(smile=lerp(.3, .95, lift), open=.4 * lift, brow=.3 * lift, rh=(mx + 90, my + 20), rh_curl=.8, blink=1 if (t % 5) < .12 else 0, look=-.2), mugs=mugs)

def s_05(t):
    c = Canvas(); cr = c.cr; desk_top(cr, t)
    u = ramp(t, 96.0, 96.6)
    for side, who in ((-1, "maya"), (1, "mom")):
        x = 960 + side * lerp(380, 172, u)
        def scr(cr_, who=who):
            mini(cr_, 300, 450, who, t)
        phone(cr, x, 520, 1.0, scr)
        hand(cr, x + side * 190, 800, 2.6, -math.pi / 2 - side * .25, .55, watch=side < 0)
    return c.array()[0]

def s_05a(t):
    c = Canvas(); cr = c.cr; desk_top(cr, t)
    phone(cr, 960, 560, 1.25, pair_screen(t), rot=1.52)
    u = ramp(t, 109.5, 111.0) * (1 - ramp(t, 116.0, 117.0))
    hand(cr, lerp(1500, 1050, u), lerp(-200, 380, u), 2.4, math.pi * .62, .9, skin=(.8, .62, .48), watch=False)
    glow(cr, lerp(1600, 1100, u), 400, 300, (1, 1, 1), .10 * u)
    return c.array()[0]

PHOTOS = np.random.default_rng(61).uniform(0, 1, (90, 5))
def photo_wall(cr, t, x0, y0, x1, y1, peel=0.0):
    for i, (u, v, a, b, c_) in enumerate(PHOTOS):
        x = x0 + u * (x1 - x0); y = y0 + v * (y1 - y0)
        if peel > 0 and x < x0 + (x1 - x0) * peel: continue
        cr.save(); cr.translate(x, y); cr.rotate((a - .5) * .3)
        rrect(cr, -50, -38, 100, 76, 3); fill(cr, (.95, .94, .9)); cr.translate(-44, -32)
        mini(cr, 88, 64, "maya" if c_ < .3 else "mom", t, mug=False, bg=[(.6, .4, .3), (.3, .45, .6), (.7, .6, .3), (.4, .5, .4)][i % 4]); cr.restore()

def s_06(t):
    c = Canvas(); cr = c.cr
    night_window(cr, 0, 0, W, H, t, RainField(260, 0, 0, W, H, seed=71), taxi_at=lerp(-400, 2400, ((t - 120) / 7) % 1))
    person(cr, 400, 520, .8, t, dict(FRIEND_LOOKS[6], skin=(.12, .12, .15), skin_sh=(.1, .1, .12), hair=(.08, .08, .1), top=(.1, .1, .12), top_sh=(.08, .08, .1)), dict(), seed=3)
    photo_wall(cr, t, 80, 60, 1840, 1000)
    cr.save(); cr.rectangle(1100, 300, 500, 500); cr.clip(); col(cr, (.9, .75, .5), .25); cr.paint(); cr.restore()
    person(cr, 1350, 470, .55, t, MAYA, dict(brow=-.7, look=-.8, smile=-.4, open=.1), seed=2)
    col(cr, (.05, .05, .06)); cr.set_line_width(30); cr.rectangle(15, 15, W - 30, H - 30); cr.stroke()
    return c.array()[0]

def s_06a(t):
    c = Canvas(); cr = c.cr
    night_window(cr, 0, 0, W, H, t, RainField(300, 0, 0, W, H, seed=72))
    person(cr, 760, 470, .9, t, dict(FRIEND_LOOKS[7], top=(.15, .15, .18)), dict(brow=-.2, look=.3), seed=8)
    col(cr, (.15, .15, .18)); cr.move_to(500, 220); cr.curve_to(600, 30, 920, 30, 1020, 220); cr.close_path(); cr.fill()  # umbrella
    peel = ramp(t, 133.5, 136.5)
    photo_wall(cr, t, 80, 60, 1840, 1000, peel=peel)
    maya_back(cr, 1600, 380, 1.2, t, dict())
    hand(cr, lerp(1200, 500, peel), lerp(380, 520, peel), 2.0, math.pi * 1.1, .8, watch=True)
    if 139.0 <= t:  # her sketch: she takes the public wall out
        cr.save(); cr.translate(960, 560); rrect(cr, -380, -260, 760, 520, 8); fill(cr, (.95, .94, .9))
        text(cr, -330, -190, "OTHER HALF", 40, INK); text(cr, -330, -80, "• send half a picture", 34, INK, bold=False)
        text(cr, -330, 0, "• to one person", 34, INK, bold=False); text(cr, -330, 80, "• public wall", 34, INK, bold=False)
        k = ramp(t, 142.6, 143.4); col(cr, MAG); cr.set_line_width(8); cr.move_to(-340, 68); cr.line_to(-340 + 330 * k, 68 - 10 * k); cr.stroke()
        cr.restore()
    return c.array()[0]

def s_07(t):
    c = Canvas(); cr = c.cr; desk_top(cr, t)
    cr.save(); cr.translate(960, 640); poly(cr, [(-380, -200), (380, -200), (380, 260), (-380, 260)]); fill(cr, (.93, .88, .76))
    u = ramp(t, 147.0, 148.4)
    cr.save(); cr.translate(0, lerp(-380, 20, u)); rrect(cr, -280, -200, 560, 380, 4); fill(cr, (.97, .96, .93)); cr.translate(-266, -186); mini(cr, 532, 352, "mom", t); cr.restore()
    poly(cr, [(-380, -200), (0, 60), (380, -200), (380, 260), (-380, 260)]); fill(cr, (.90, .84, .70))
    f = ramp(t, 149.6, 150.4)
    poly(cr, [(-380, -200), (0, lerp(-460, 60, f)), (380, -200)]); fill(cr, (.86, .79, .64))
    if f >= 1: ellipse(cr, 0, 60, 46, 46); fill(cr, (.7, .1, .1)); ellipse(cr, 0, 60, 30, 30); col(cr, (.55, .05, .05)); cr.set_line_width(4); cr.stroke()
    cr.restore()
    hand(cr, lerp(1600, 1300, u) if t < 150 else lerp(1300, 1700, ramp(t, 151, 152)), lerp(200, 380, u), 2.3, math.pi * .9, .6, watch=True)
    return c.array()[0]

def s_07a(t):
    c = Canvas(); cr = c.cr; desk_top(cr, t)
    phone(cr, 620, 520, 1.15, lambda cr_: mini(cr_, 300, 450, "mom", t))
    def blank(cr_):
        cr_.rectangle(0, 0, 300, 450); fill(cr_, (.18, .18, .2)); ellipse(cr_, 150, 210, 40, 40); col(cr_, (.5, .5, .55)); cr_.set_line_width(6); cr_.stroke()
        rrect(cr_, 120, 225, 60, 50, 8); fill(cr_, (.5, .5, .55))
    phone(cr, 1300, 520, 1.15, blank)
    return c.array()[0]

def s_08(t):
    c = Canvas(); cr = c.cr; u = (t - 165) / 11
    s = 1 + .25 * u; cr.translate(W / 2, H / 2); cr.scale(s, s); cr.translate(-W / 2, -H / 2 + 30 * u)
    vgrad(cr, 0, 0, 0, H, [(0, (.03, .04, .09), 1), (1, (.08, .1, .18), 1)]); cr.rectangle(-200, -200, W + 400, H + 400); cr.fill()
    r = np.random.default_rng(81)
    for k in range(300): col(cr, LAMP, r.uniform(.2, .7)); ellipse(cr, r.uniform(-200, W + 200), r.uniform(650, 1200), 2, 2); cr.fill()
    ellipse(cr, 960, 560, 640, 300); fill(cr, (.18, .18, .22)); ellipse(cr, 960, 560, 560, 250); fill(cr, (.30, .28, .32))
    ellipse(cr, 960, 570, 420, 170); fill(cr, (.72, .32, .22)); ellipse(cr, 960, 570, 330, 120); fill(cr, (.25, .55, .28))
    for k in range(260):  # crowd flashes
        a = k / 260 * 2 * math.pi; rr = r.uniform(.82, .98)
        x = 960 + 600 * rr * math.cos(a); y = 560 + 280 * rr * math.sin(a)
        if (k * 7 + int(t * 8)) % 23 == 0: glow(cr, x, y, 14, (1, 1, 1), .9)
        else: col(cr, [(.9, .3, .3), (.3, .5, .9), (.95, .9, .8)][k % 3], .7); ellipse(cr, x, y, 3, 3); cr.fill()
    for k in range(8):
        a = k / 8 * 2 * math.pi; x = 960 + 650 * math.cos(a); y = 560 + 310 * math.sin(a)
        col(cr, (.8, .8, .85)); cr.set_line_width(6); cr.move_to(x, y); cr.line_to(x, y - 140); cr.stroke(); glow(cr, x, y - 150, 120, (1, 1, .9), .6)
    return c.array()[0]

def s_08a(t):
    c = Canvas(); cr = c.cr; u = t - 176
    vgrad(cr, 0, 0, 0, 600, [(0, (.05, .06, .12), 1), (1, (.2, .2, .28), 1)]); cr.rectangle(0, 0, W, 640); cr.fill()
    for k in range(40): col(cr, [(.9, .3, .3), (.3, .5, .9), (.95, .9, .8)][k % 3], .6); cr.rectangle((k * 53 - u * 900) % (W + 100) - 50, 300 + (k * 37) % 300, 40, 30); cr.fill()
    vgrad(cr, 0, 640, 0, H, [(0, (.72, .25, .18), 1), (1, (.55, .18, .12), 1)]); cr.rectangle(0, 640, W, 440); cr.fill()
    for k in range(6): col(cr, (1, 1, 1), .7); cr.set_line_width(6); cr.move_to(0, 700 + k * 70); cr.line_to(W, 700 + k * 70 + k * 10); cr.stroke()
    for k, (sh, c_) in enumerate([(0, YELLOW), (1.3, (.9, .9, .95)), (2.1, (.95, .3, .2))]):
        x = (u * 520 + k * 700) % (W + 600) - 300; ph = u * 9 + sh
        for leg in (0, 1):
            a = math.sin(ph + leg * math.pi); kx = x + 120 * a; ky = 760 + 40 * max(0, -math.cos(ph + leg * math.pi))
            col(cr, (.35, .22, .15)); cr.set_line_width(46); cr.move_to(x, 380); cr.line_to(x + 60 * a, 600); cr.line_to(kx, ky - 60); cr.stroke()
            rrect(cr, kx - 60, ky - 70, 140, 56, 24); fill(cr, c_)
    return c.array()[0]

def cafe(t, cheer_t=None, phone_state=None, selfie=False):
    c = Canvas(); cr = c.cr
    vgrad(cr, 0, 0, 0, H, [(0, (.30, .24, .20), 1), (1, (.16, .12, .10), 1)]); cr.rectangle(0, 0, W, H); cr.fill()
    for k in range(6): rrect(cr, 100 + k * 300, 80, 240, 300, 10); fill(cr, (.55, .45, .30)); col(cr, (1, .9, .6), .5); cr.rectangle(120 + k * 300, 100, 200, 260); cr.fill()
    rrect(cr, 60, 400, 300, 240, 10); fill(cr, (.75, .73, .68)); rrect(cr, 80, 420, 260, 180, 6); fill(cr, (.2, .45, .25))
    col(cr, (.9, .3, .25)); cr.rectangle(100, 520, 220, 12); cr.fill()
    for k in range(4):
        x = (t * 160 + k * 60) % 220 + 100; col(cr, (1, 1, 1)); ellipse(cr, x, 500 + k * 6, 6, 10); cr.fill()
    def ch(tt, i):
        if cheer_t is None: return (.1, .2, 0)
        a = ramp(tt, cheer_t + (i % 3) * .15, cheer_t + .3 + (i % 3) * .15)
        return (a, .3 + .6 * a, 30 * a * abs(math.sin(tt * 6 + i)))
    crowd(cr, t, [(330, 6, .42), (520, 5, .55)], seed=9, cheer=ch)
    if selfie:
        look = FRIEND_LOOKS[0]; up = ramp(t, cheer_t or 999, (cheer_t or 999) + .4)
        person(cr, 960, 520, .8, t, look, dict(smile=.6 + .4 * up, open=.2 + .6 * up, rh=(1300, 300), rh_curl=.7), seed=11)
        phone(cr, 1330, 260, .35, lambda c_: mini(c_, 300, 450, "maya", t, mug=False, bg=(.4, .3, .25)), rot=.2)
    return c.array()[0]

def s_09(t):
    if t < 196.0: return cafe(t, cheer_t=187.4, selfie=True)
    return s_09a(t)

def half_photo(t, progress, sharp=1.0):
    def scr(cr):
        cr.rectangle(0, 0, 300, 450); fill(cr, (.12, .12, .14))
        cr.save(); cr.rectangle(0, 0, 300, 450 * progress); cr.clip()
        cr.save(); cr.scale(1, 1); mini(cr, 300, 450, "maya", t, mug=False, bg=(.5, .35, .25)); cr.restore(); cr.restore()
        if progress < 1: spinner(cr, 150, 320, 34, t)
    return scr

def s_09a(t):
    base = cafe(t, cheer_t=187.4)
    c = Canvas(); cr = c.cr
    limb(cr, [(1500, 1200), (1180, 850)], 130, (.75, .15, .14)); hand(cr, 1120, 800, 2.4, -math.pi / 2 - .5, .8, skin=FRIEND_LOOKS[0]["skin"], watch=False)
    phone(cr, 1060, 560, .95, half_photo(t, .5))
    l = c.array()
    return over(cv2.GaussianBlur(base, (0, 0), 4), l)

def s_10(t):
    c = Canvas(); cr = c.cr; u = t - 214
    vgrad(cr, 0, 0, 0, H, [(0, (.78, .55, .40), 1), (.55, (.85, .62, .45), 1), (1, (.6, .35, .22), 1)]); cr.rectangle(0, 0, W, H); cr.fill()
    glow(cr, 1500, 160, 300, (1, .95, .85), .6)
    for k, (yy, cc) in enumerate([(560, (.62, .38, .26)), (640, (.68, .42, .28)), (760, (.72, .45, .30))]):
        cr.move_to(0, yy);
        for x in range(0, W + 100, 100): cr.line_to(x, yy - 40 * math.sin(x / 300 + k + u * .05 * (k + 1)))
        cr.line_to(W, H); cr.line_to(0, H); cr.close_path(); fill(cr, cc)
    rx = 500 + u * 40
    for k in range(20): col(cr, (.8, .55, .4), .3 * (1 - k / 20)); ellipse(cr, rx - 200 - k * 30, 780 - k * 3, 40 + k * 4, 20 + k * 2); cr.fill()
    rrect(cr, rx - 220, 560, 440, 120, 16); fill(cr, (.85, .83, .78)); rrect(cr, rx - 160, 470, 160, 100, 10); fill(cr, (.78, .76, .7))
    col(cr, (.5, .5, .52)); cr.set_line_width(14); cr.move_to(rx + 80, 560); cr.line_to(rx + 120, 380); cr.stroke(); rrect(cr, rx + 70, 330, 110, 60, 10); fill(cr, (.85, .83, .78))
    ellipse(cr, rx + 150, 360, 16, 16); fill(cr, (.2, .2, .25))
    for wx in (rx - 200, rx - 60, rx + 80, rx + 210):
        cr.save(); cr.translate(wx, 720); ellipse(cr, 0, 0, 62, 62); fill(cr, (.25, .24, .24)); cr.rotate(u * 2.4)
        for k in range(6): col(cr, (.45, .44, .44)); cr.set_line_width(8); cr.move_to(0, 0); cr.line_to(56 * math.cos(k * math.pi / 3), 56 * math.sin(k * math.pi / 3)); cr.stroke()
        cr.restore()
    if u < 1.5:  # the spinner becomes the wheel
        a = 1 - ramp(t, 214.6, 215.4); cr.rectangle(0, 0, W, H); col(cr, (0, 0, 0), .6 * a); cr.fill(); spinner(cr, rx + 80, 720, 70, t)
    return c.array()[0]

def s_10a(t):
    c = Canvas(); cr = c.cr; u = t - 227
    vgrad(cr, 0, 0, 0, H, [(0, (.10, .12, .30), 1), (.6, (.85, .45, .30), 1), (1, (.95, .70, .35), 1)]); cr.rectangle(0, 0, W, H); cr.fill()
    for k in range(40): col(cr, (1, 1, 1), max(0, .8 - u * .0) * ((k * 37) % 10) / 10); ellipse(cr, (k * 211) % W, (k * 97) % 400, 2, 2); cr.fill()
    vgrad(cr, 0, 780, 0, H, [(0, (.2, .12, .1), 1), (1, (.1, .06, .05), 1)]); cr.move_to(0, 800)
    for x in range(0, W + 100, 120): cr.line_to(x, 790 - 30 * math.sin(x / 260))
    cr.line_to(W, H); cr.line_to(0, H); cr.close_path(); cr.fill()
    tilt = -.5 + .25 * ramp(t, 227.5, 233)
    col(cr, (.2, .2, .22)); cr.set_line_width(26); cr.move_to(1100, 820); cr.line_to(1180, 560); cr.line_to(1260, 820); cr.stroke()
    cr.save(); cr.translate(1180, 540); cr.rotate(tilt); ellipse(cr, 0, 0, 360, 120); fill(cr, (.85, .83, .80))
    ellipse(cr, 0, 10, 330, 100); fill(cr, (.65, .63, .62)); col(cr, (1, .8, .5), .9); cr.set_line_width(8); cr.arc(0, 0, 360, math.pi * (1.1 + .2 * u / 13), math.pi * (1.3 + .2 * u / 13)); cr.stroke()
    col(cr, (.4, .4, .42)); cr.set_line_width(8); cr.move_to(0, 0); cr.line_to(0, -200); cr.stroke(); cr.restore()
    # the tiny picture first, then the big one
    cr.save(); cr.translate(300, 200)
    k = ramp(t, 228.2, 229.0); rrect(cr, 0, 0, 120 * k + 1, 80 * k + 1, 4); fill(cr, (.9, .6, .4))
    if t > 230.5: big = ramp(t, 230.5, 232); rrect(cr, 0, 120, 360 * big + 1, 240 * big + 1, 4); fill(cr, (.85, .58, .42)); col(cr, (.5, .3, .2)); ellipse(cr, 180 * big, 260, 60 * big + 1, 30 * big + 1); cr.fill()
    cr.restore()
    if t > 233.4: phone(cr, 1500, 600, .7 * ramp(t, 233.4, 234.0), half_photo(t, .5))
    return c.array()[0]

def s_11(t):
    def scr(cr): mini(cr, 300, 450, "maya", t, mug=False, bg=(.35, .3, .26))
    return shop_front(t, dict(smile=lerp(.0, .8, ramp(t, 247, 248)), brow=lerp(-.2, .6, ramp(t, 246.5, 247.5)), look=.3, blink=1 if 251.3 < t < 251.45 else 0),
                      hold_phone=(scr, 0))

def s_11a(t):
    base = cafe(t, cheer_t=256.2)
    c = Canvas(); cr = c.cr
    sharp = ramp(t, 260.4, 261.2)
    def scr(cr_):
        mini(cr_, 300, 450, "maya", t, mug=False, bg=(.5, .35, .25))
    tmp = Canvas(300, 450); scr(tmp.cr); rgb, a = tmp.array()
    small = cv2.resize(cv2.resize(rgb, (12, 18), interpolation=cv2.INTER_AREA), (300, 450), interpolation=cv2.INTER_NEAREST)
    shown = small * (1 - sharp) + rgb * sharp
    phone(cr, 960, 700, .8, lambda c_: None)
    l = c.array(); img = over(base, l)
    # paste the preview into the phone screen area
    x0, y0, s = int(960 - 150 * .8), int(700 - 225 * .8), .8
    pr = cv2.resize(shown, (int(300 * s), int(450 * s)))
    img[y0:y0 + pr.shape[0], x0:x0 + pr.shape[1]] = pr
    return img

def s_12(t):
    c = Canvas(); cr = c.cr
    vgrad(cr, 0, 0, 0, H, [(0, (.75, .82, .9), 1), (1, (.95, .9, .8), 1)]); cr.rectangle(0, 0, W, H); cr.fill()
    rrect(cr, 1100, 80, 900, 700, 10); fill(cr, (.85, .9, .95)); col(cr, (1, 1, 1), .6); cr.rectangle(1140, 120, 820, 620); cr.fill()
    for k in range(6): rrect(cr, 1180 + k * 130, 500, 90, 30, 6); fill(cr, (.7, .75, .8))
    vgrad(cr, 0, 760, 0, H, [(0, (.55, .55, .58), 1), (1, (.4, .4, .43), 1)]); cr.rectangle(0, 760, W, H); cr.fill()
    taxi(cr, ((t - 265) * 300) % (W + 600) - 300, 960, .9, lights=False)
    def ch(tt, i): return (.3 * (i % 2), .3 + .3 * math.sin(tt * 3 + i) ** 2, 8 * abs(math.sin(tt * 4 + i)))
    crowd(cr, t, [(420, 8, .38), (560, 7, .5)], seed=12, cheer=ch)
    up = ramp(t, 265.6, 266.6)
    person(cr, 1550, 470, .62, t, FRIEND_LOOKS[4], dict(smile=.95, open=.7, rh=(1620, lerp(560, 120, up)), rh_curl=.8), seed=21)
    rrect(cr, 1570, lerp(470, 20, up), 120, 90, 8); fill(cr, (.97, .97, .98))
    return c.array()[0]

def s_12a(t):
    c = Canvas(); cr = c.cr
    vgrad(cr, 0, 0, W, H, [(0, (.86, .86, .88), 1), (1, (.66, .66, .70), 1)]); cr.rectangle(0, 0, W, H); cr.fill()
    mug(cr, 1450, 480, 1.6, YELLOW, 1, True, t)
    tilt = .25 * ramp(t, 276, 279)
    def scr(cr_):
        cr_.rectangle(0, 0, 300, 450); fill(cr_, (.1, .1, .12)); spinner(cr_, 150, 225, 40, t)
        person(cr_, 150, 200 + 40 * tilt, .3, t, MOM, dict(look=0), seed=7); cr_.rectangle(0, 0, 300, 450); col(cr_, (.05, .05, .06), .75); cr_.fill(); spinner(cr_, 150, 300, 30, t)
    phone(cr, 800, 600, 1.15, scr, rot=-.3 + tilt)
    col(cr, (.3, .3, .3), .5); cr.set_line_width(3)
    for k in range(5): cr.move_to(640 + k * 60, 480 + k * 20); cr.line_to(700 + k * 50, 520 + k * 22); cr.stroke()  # scratches
    return c.array()[0]

def s_13(t):
    c = Canvas(); cr = c.cr; desk_top(cr, t)
    for k in range(6):
        x = 260 + k * 280; on = ramp(t, 284.5 + k * 1.3, 285 + k * 1.3) if k < 5 else 0
        cup_first = t > 300.0
        def scr(cr_, k=k, on=on):
            if k == 4 and t > 299.5:
                cr_.rectangle(0, 0, 300, 450); fill(cr_, (.95, .93, .88)); mug(cr_, 150, 260, .9, YELLOW, 1, False)
                if t > 302.5: mini(cr_, 300, 450, "mom", t)
            else: mini(cr_, 300, 450, "mom", t)
        phone(cr, x, 500, .62 if k != 4 else .7, scr, lit=on)
        col(cr, (.9, .9, .9)); cr.set_line_width(6); cr.move_to(x, 690); cr.curve_to(x, 800, x + 40, 900, x + 80, 1100); cr.stroke()
    tap = abs(math.sin((t - 292) * 3)) if 292 < t < 300 else 0
    hand(cr, 1700, 760 - 30 * tap, 2.3, -math.pi / 2 - .5, .3, watch=True)
    return c.array()[0]

def s_14(t):
    c = Canvas(); cr = c.cr
    vgrad(cr, 0, 0, 0, H, [(0, (.05, .05, .12), 1), (1, (.15, .1, .2), 1)]); cr.rectangle(0, 0, W, H); cr.fill()
    for k in range(8): col(cr, [(1, .3, .6), (.3, .8, 1), (1, .8, .3)][k % 3], .7); rrect(cr, 100 + k * 230, 120 + (k % 3) * 40, 160, 50, 8); cr.fill(); glow(cr, 180 + k * 230, 145 + (k % 3) * 40, 160, [(1, .3, .6), (.3, .8, 1), (1, .8, .3)][k % 3], .25)
    vgrad(cr, 0, 700, 0, H, [(0, (.12, .1, .16), 1), (1, (.05, .05, .08), 1)]); cr.rectangle(0, 700, W, H); cr.fill()
    for k in range(20): col(cr, [(1, .3, .6), (.3, .8, 1), (1, .8, .3)][k % 3], .25); cr.rectangle((k * 97) % W, 760 + (k * 41) % 280, 12, 80); cr.fill()
    for i, x in enumerate((380, 760, 1140, 1520)):
        ph = (t - 308) * 4.2 + i * .4
        person(cr, x, 450, .55, t, FRIEND_LOOKS[[3, 6, 4, 5][i]], dict(smile=.9, open=.5, arms_up=.5 + .5 * math.sin(ph), jump=40 * max(0, math.sin(ph * 2)), tilt=.15 * math.sin(ph)), seed=30 + i)
    RainField(300, 0, 0, W, H, seed=91).draw(cr, t)
    return c.array()[0]

def s_14a(t):
    c = Canvas(); cr = c.cr
    vgrad(cr, 0, 0, 0, H, [(0, (.30, .30, .30), 1), (1, (.18, .18, .19), 1)]); cr.rectangle(0, 0, W, H); cr.fill()
    rrect(cr, 120, 260, 360, 520, 14); fill(cr, COPIER); rrect(cr, 1460, 260, 360, 520, 14); fill(cr, COPIER)
    vgrad(cr, 0, 820, 0, H, [(0, (.4, .36, .32), 1), (1, (.25, .22, .2), 1)]); cr.rectangle(0, 820, W, H); cr.fill()
    for i, x in enumerate((560, 860, 1160, 1400)):
        jt = 319.0 + i * .22; ph = ((t - jt) % 2.2) / .9
        j = 260 * max(0, math.sin(min(ph, 1) * math.pi)) if t > jt else 0
        person(cr, x, 480, .48, t, [MAYA, FRIEND_LOOKS[2], FRIEND_LOOKS[5], FRIEND_LOOKS[6]][i], dict(smile=.9, open=.6, arms_up=.8 if j > 20 else .2, jump=j), seed=40 + i)
    r = np.random.default_rng(int(t * 2))
    for k in range(10): cr.save(); cr.translate((k * 197 + t * 60) % W, (k * 113 + t * 140) % 800); cr.rotate(t + k); rrect(cr, -30, -20, 60, 40, 2); fill(cr, (.95, .95, .92)); cr.restore()
    return c.array()[0]

def s_14b(t):
    c = Canvas(); cr = c.cr; desk_top(cr, t)
    rrect(cr, 120, 120, 420, 300, 40); fill(cr, (.92, .92, .9)); rrect(cr, 200, 380, 260, 30, 6); fill(cr, (.75, .75, .75))
    u = ramp(t, 327.4, 328.6); v = ramp(t, 328.4, 329.4)
    cr.save(); cr.translate(lerp(700, 1150, u), 600); cr.rotate(-.1); rrect(cr, -230, -160, 460, 320, 4); fill(cr, (.97, .96, .93)); cr.translate(-220, -150); pair_screen(t)(cr) if False else None
    cr.save(); cr.rectangle(0, 0, 220, 300); cr.clip(); mini(cr, 220, 300, "maya", t); cr.restore(); cr.save(); cr.translate(220, 0); cr.rectangle(0, 0, 220, 300); cr.clip(); mini(cr, 220, 300, "mom", t); cr.restore(); cr.restore()
    hand(cr, lerp(500, 950, u), 760, 2.2, 0.1, .5, watch=True)
    cr.save(); cr.translate(lerp(1900, 1350, v), 300); cr.rotate(.2); rrect(cr, -140, -60, 280, 120, 6); fill(cr, (.55, .68, .5)); col(cr, (.35, .48, .3)); cr.set_line_width(4); rrect(cr, -120, -42, 240, 84, 4); cr.stroke(); text(cr, -14, 14, "1", 44, (.25, .38, .22)); cr.restore()
    hand(cr, lerp(2100, 1560, v), 320, 2.2, math.pi + .2, .5, skin=(.8, .62, .48), watch=False)
    mug(cr, 300, 900, 1.0, RED, 1, True, t)
    return c.array()[0]

def s_15(t):
    flick = 1.0
    if t >= 345.5: flick = [1, .45, 1, 1, .35, .9, 1, .3][int((t - 345.5) * 9) % 8]
    arrived = t > 338.6
    def scr(cr_):
        if arrived: cr_.rectangle(0, 0, 300, 450); fill(cr_, (.95, .93, .88)); mug(cr_, 150, 260, .9, YELLOW, 1, False)
        else: cr_.rectangle(0, 0, 300, 450); fill(cr_, (.1, .1, .12)); spinner(cr_, 150, 225, 40, t)
    return diner(t, dict(smile=.7 if arrived else .1, look=.4, blink=1 if (t % 4.5) < .12 else 0, lh=(1350, 900), rh=(1440, 900), lh_curl=.7, rh_curl=.7), night=True, lights=flick,
                 phone_scr=None, mugs=lambda cr: (mug(cr, 1650, 900, .9, YELLOW, 1, True, t), phone(cr, 1395, 860, .33, scr, rot=0)))

def s_15a(t):
    return street_night(t, lights=1 - ramp(t, 351.5, 359.5), wind=.6 + .4 * math.sin(t), shop_text=False)

def s_16(t):
    if t < 372.0: return skyline(t)
    def scr(cr_):
        cr_.rectangle(0, 0, 300, 450); fill(cr_, (.1, .1, .12)); mini(cr_, 300, 300, "maya", t)
        rrect(cr_, 30, 330, 240, 80, 10); fill(cr_, (.25, .25, .28)); text(cr_, 150, 380, "No connection", 26, (.9, .5, .5), center=True)
    return shop_front(t, dict(brow=-.8, smile=-.5, look=.1, blink=1 if 375 < t < 375.12 else 0), dark=1.0, glow_phone=True, hold_phone=(scr, 0))

def s_17(t):
    look_up = ramp(t, 386.0, 387.0) * (1 - ramp(t, 390, 391))
    def scr(cr_):
        cr_.rectangle(0, 0, 300, 450); fill(cr_, (.1, .1, .12)); mini(cr_, 300, 300, "maya", t)
        txt = "Saved here ✓" if t > 392 else "Sending..."; rrect(cr_, 30, 330, 240, 80, 10); fill(cr_, (.25, .25, .28)); text(cr_, 150, 380, txt, 26, AMBER, center=True)
    return shop_front(t, dict(brow=lerp(-.8, .2, look_up), smile=-.3, look=lerp(.1, -.6, look_up), tilt=-.1 * look_up), dark=1.0, glow_phone=True, hold_phone=(scr, 0))

def s_17a(t):
    c = Canvas(); cr = c.cr
    vgrad(cr, 0, 0, 0, H, [(0, (.03, .03, .05), 1), (1, (.06, .05, .05), 1)]); cr.rectangle(0, 0, W, H); cr.fill()
    rrect(cr, 300, 120, 1000, 640, 24); fill(cr, (.18, .18, .2)); cr.rectangle(340, 160, 920, 560); fill(cr, (.04, .04, .05))
    left = 1 if t < 400.4 else 1
    glow(cr, 800, 440, 300, AMBER, .25); rrect(cr, 770, 430, 60, 22, 4); fill(cr, AMBER if t < 412.2 else (.2, .2, .2))
    poly(cr, [(240, 780), (1360, 780), (1500, H), (100, H)]); fill(cr, (.22, .22, .24))
    hov = 30 * math.sin(t * 2)
    hand(cr, 1150, 860 + hov, 2.4, -math.pi / 2 - .6, .4, watch=True)
    phone(cr, 1650, 880, .5, lambda c_: mini(c_, 300, 450, "maya", t), rot=.3)
    return c.array()[0] * 1.0

def s_17b(t):
    c = Canvas(); cr = c.cr
    morning = .35
    vgrad(cr, 0, 0, 0, H, [(0, (.45, .5, .6), 1), (1, (.7, .65, .6), 1)]); cr.rectangle(0, 0, W, H); cr.fill()
    crowd(cr, t, [(380, 6, .38)], seed=17, cheer=lambda tt, i: (0, .1, 0))
    tap = 1 if (404.4 < t < 404.6 or 404.75 < t < 404.95) else 0
    person(cr, 1300, 430, .6, t, COURIER, dict(smile=.5, rh=(1180, 520 - 20 * tap), rh_curl=.9, lh=(1500, 900)), seed=5)
    RainField(80, 0, 0, W, H, seed=99).draw(cr, t)
    col(cr, (.05, .05, .06)); cr.set_line_width(36); cr.rectangle(0, 0, W, H); cr.stroke(); cr.move_to(960, 0); cr.line_to(960, H); cr.stroke()
    img = c.array()[0] * .8
    if t > 408.5:
        d = Canvas(); maya_back(d.cr, 400, 520, 1.1, t, dict()); img = over(img, d.array())
    return img

def s_18(t):
    c = Canvas(); cr = c.cr; desk_top(cr, t, lamp=False)
    cr.rectangle(0, 0, W, H); col(cr, (.6, .7, .8), .15); cr.fill()
    rrect(cr, 300, 260, 620, 380, 60); fill(cr, (.93, .92, .9)); rrect(cr, 360, 560, 500, 40, 8); fill(cr, (.3, .3, .32))
    out = ramp(t, 413.6, 415.8)
    cr.save(); cr.translate(610, 580 + 260 * out); rrect(cr, -230, -160 + 0, 460, 320 * out + 1, 4); fill(cr, (.97, .96, .93))
    cr.save(); cr.rectangle(-220, -150, 440, 300 * out); cr.clip(); cr.translate(-220, -150); mini(cr, 440, 300, "maya", t); cr.restore(); cr.restore()
    if t > 419.8:  # tear-off card and envelope
        k = ramp(t, 420, 422); cr.save(); cr.translate(1350, 640); rrect(cr, -260, -180, 520, 360, 6); fill(cr, (.93, .88, .76))
        col(cr, INK); cr.set_dash([12, 10]); cr.set_line_width(3); cr.move_to(0, -170); cr.line_to(0, 170); cr.stroke(); cr.set_dash([])
        text(cr, -230, -110, "REPLY HERE", 26, INK, mono=True); cr.restore()
    hand(cr, lerp(1700, 1000, ramp(t, 415.5, 416.8)), 900, 2.4, math.pi + .2, .6, watch=True)
    return c.array()[0]

def s_18a(t):
    c = Canvas(); cr = c.cr; u = t - 425
    vgrad(cr, 0, 0, 0, H, [(0, (.65, .75, .85), 1), (1, (.98, .88, .7), 1)]); cr.rectangle(0, 0, W, H); cr.fill()
    for i in range(14):
        bx = (i * 180 - u * 520) % (W + 400) - 200; col(cr, [(.55, .35, .28), (.6, .5, .4), (.45, .3, .25)][i % 3]); cr.rectangle(bx, 140, 176, 560); cr.fill()
        for wy in range(180, 640, 70):
            for wx in range(int(bx + 20), int(bx + 160), 45): col(cr, (.7, .78, .85)); cr.rectangle(wx, wy, 26, 40); cr.fill()
    for i in range(6):
        tx = (i * 360 - u * 700) % (W + 400) - 200; col(cr, (.35, .25, .18)); cr.set_line_width(18); cr.move_to(tx, 720); cr.line_to(tx, 480); cr.stroke()
        col(cr, (.85, .5, .15)); ellipse(cr, tx, 440, 110, 90); cr.fill()
    vgrad(cr, 0, 700, 0, H, [(0, (.45, .43, .42), 1), (1, (.3, .28, .28), 1)]); cr.rectangle(0, 700, W, H); cr.fill()
    for k in range(20): col(cr, (.9, .55, .2)); ellipse(cr, (k * 137 - u * 900) % W, 760 + (k * 61) % 260, 14, 7); cr.fill()
    bx, by = 960, 760
    for wx in (bx - 210, bx + 210):
        cr.save(); cr.translate(wx, by); col(cr, (.08, .08, .09)); cr.set_line_width(16); cr.arc(0, 0, 150, 0, 2 * math.pi); cr.stroke(); cr.rotate(u * 7)
        for k in range(12): col(cr, (.6, .6, .62)); cr.set_line_width(3); cr.move_to(0, 0); cr.line_to(140 * math.cos(k * math.pi / 6), 140 * math.sin(k * math.pi / 6)); cr.stroke()
        cr.restore()
    col(cr, (.75, .15, .12)); cr.set_line_width(20); poly(cr, [(bx - 210, by), (bx - 40, by - 250), (bx + 210, by), (bx + 10, by)]); cr.stroke()
    cr.move_to(bx - 40, by - 250); cr.line_to(bx + 120, by - 260); cr.stroke()
    ped = u * 7
    for leg in (0, 1):
        a = ped + leg * math.pi; fx, fy = bx + 70 * math.cos(a), by + 70 * math.sin(a)
        col(cr, (.17, .2, .26)); cr.set_line_width(50); cr.move_to(bx - 60, by - 330); cr.line_to(bx + 20 + 40 * math.cos(a), by - 170 + 30 * math.sin(a)); cr.line_to(fx, fy); cr.stroke()
    bob = 10 * math.sin(u * 14)
    person(cr, bx - 40, by - 640 + bob, .5, t, COURIER, dict(smile=.4, lh=(bx + 110, by - 280), rh=(bx + 130, by - 270), lh_curl=.8, rh_curl=.8), seed=5)
    cr.save(); cr.translate(bx - 220, by - 380 + 1.6 * bob); cr.rotate(.1 * math.sin(u * 14)); rrect(cr, -80, -60, 160, 120, 18); fill(cr, (.45, .30, .18)); cr.restore()
    return c.array()[0]

def s_19(t):
    c = Canvas(); cr = c.cr
    vgrad(cr, 0, 0, 0, H, [(0, (.7, .78, .85), 1), (1, (.95, .88, .75), 1)]); cr.rectangle(0, 0, W, H); cr.fill()
    rrect(cr, 900, 80, 900, 900, 10); fill(cr, (.75, .2, .18)); rrect(cr, 1000, 180, 520, 800, 6); fill(cr, (.9, .85, .7))
    glow(cr, 1260, 400, 400, LAMP, .4)
    u = ramp(t, 436.0, 437.5)
    person(cr, 1300, 430, .7, t, MOM, dict(smile=lerp(.3, .95, ramp(t, 437.8, 438.6)), open=.3 * ramp(t, 437.8, 438.6), lh=(lerp(1150, 1000, u), 700), lh_curl=.8), seed=7)
    person(cr, 520, 470, .7, t, COURIER, dict(smile=.6, rh=(lerp(850, 1000, u), 700), rh_curl=.8), seed=5)
    cr.save(); cr.translate(lerp(880, 1000, u), 690); rrect(cr, -90, -60, 180, 120, 6); fill(cr, (.93, .88, .76)); cr.restore()
    vgrad(cr, 0, 960, 0, H, [(0, (.5, .48, .45), 1), (1, (.35, .33, .3), 1)]); cr.rectangle(0, 960, W, H); cr.fill()
    for k in range(12): col(cr, (.9, .55, .2)); ellipse(cr, (k * 157) % W, 990 + (k * 23) % 80, 14, 7); cr.fill()
    return c.array()[0]

def s_19a(t):
    c = Canvas(); cr = c.cr
    vgrad(cr, 0, 0, W, H, [(0, (.86, .86, .88), 1), (1, (.7, .7, .73), 1)]); cr.rectangle(0, 0, W, H); cr.fill()
    rrect(cr, 560, 300, 800, 520, 6); fill(cr, (.97, .95, .9))
    lift = ramp(t, 445.2, 446.4)
    if lift > .2: col(cr, (.55, .33, .18), .75 * min(1, lift * 2)); cr.set_line_width(12); cr.arc(960, 560, 100, 0, 2 * math.pi); cr.stroke()
    draw = ramp(t, 447.0, 450.0)
    if draw > 0: col(cr, (.25, .25, .27)); cr.set_line_width(7); cr.arc(1090, 560, 46, -math.pi / 2, -math.pi / 2 + math.pi * draw); cr.stroke()
    if lift < 1: mug(cr, 960 + 10 * lift, 580 - 500 * lift, 1.5, YELLOW, 1, True, t)
    pa = -math.pi / 2 + math.pi * draw; px, py = 1090 + 46 * math.cos(pa), 560 + 46 * math.sin(pa)
    if t > 446.6:
        col(cr, (.95, .8, .2)); cr.set_line_width(22); cr.move_to(px, py); cr.line_to(px + 260, py + 300); cr.stroke(); col(cr, INK); cr.set_line_width(8); cr.move_to(px, py); cr.line_to(px + 20, py + 24); cr.stroke()
        hand(cr, px + 200, py + 260, 2.2, -math.pi * .75, .7, skin=MOM["skin"], watch=False)
    mini_env = Canvas();
    cr.save(); cr.translate(250, 760); cr.rotate(-.2); rrect(cr, -160, -110, 320, 220, 4); fill(cr, (.93, .88, .76)); cr.restore()
    return c.array()[0]

def s_19b(t):
    k = ramp(t, 455.6, 456.6)
    return shop_front(t, dict(smile=lerp(0, .95, k), open=.3 * k, brow=lerp(0, .5, k), look=lerp(.3, -.1, k), blink=1 if 455.2 < t < 455.35 else 0), card=True) * np.array([1.05, 1.0, .95], np.float32)

def s_20(t):
    lift = ramp(t, 466.0, 469.6); clink = t >= 470.0
    def mugs(cr):
        lx = lerp(760, 925, lift); rx = lerp(1160, 995, lift); y = lerp(900, 700, lift)
        if t > 470.0 and t < 470.25: glow(cr, 960, y - 30, 120, (1, 1, 1), .8)
        mug(cr, lx, y, 1.0, RED, -1, True, t); mug(cr, rx, y, 1.0, YELLOW, 1, True, t)
    lift_y = lerp(900, 700, lift)
    return diner(t, dict(smile=.85, open=.5 * lift, look=-.6, rh=None) if False else dict(smile=.9, open=.45 * lift, look=-.6, lh=(lerp(1100, 1050, lift), lift_y + 10), lh_curl=.8),
                 maya_P=dict(smile=.9, open=.5 * lift, look=.6, earrings=True, rh=(lerp(720, 880, lift), lift_y + 10), rh_curl=.8), snow=True, mugs=mugs)

SCENES = [(30.0, lambda t: shop_front(t, dict(smile=lerp(.6, -.2, ramp(t, 32.8, 33.6)), brow=lerp(.4, -.4, ramp(t, 32.8, 33.6)), look=-.4))),
          (34.0, s_02a), (47.0, s_03), (56.0, s_03a), (66.0, s_03b), (74.0, s_04), (96.0, s_05), (108.0, s_05a), (120.0, s_06), (133.0, s_06a),
          (146.0, s_07), (156.0, s_07a), (165.0, s_08), (176.0, s_08a), (187.0, s_09), (201.0, s_09a), (214.0, s_10), (227.0, s_10a),
          (240.0, s_11), (255.0, s_11a), (265.0, s_12), (275.0, s_12a), (283.0, s_13), (308.0, s_14), (318.0, s_14a), (327.0, s_14b),
          (333.0, s_15), (349.0, s_15a), (360.0, s_16), (380.0, s_17), (398.0, s_17a), (404.0, s_17b), (413.0, s_18), (425.0, s_18a),
          (435.0, s_19), (444.0, s_19a), (454.0, s_19b), (459.0, s_20), (478.2, lambda t: np.zeros((H, W, 3), np.float32))]

def picture(t):
    if t < 30.0: return OA.picture(t)
    for start, fn in reversed(SCENES):
        if t >= start:
            img = fn(t)
            if 477.4 <= t < 478.2: img = img * (1 - ramp(t, 477.4, 478.2))
            return img

def frame(i, rng, caps=True):
    t = i / FPS; img = grain_and_vignette(np.clip(picture(t), 0, 1), rng) if t < 478.2 else picture(t)
    if caps:
        ov = TL.overlay(t, True)
        if ov is not None: rgb, al = ov; img = img * (1 - al) + rgb * al
    return np.clip(img, 0, 1)

def render_chunk(k, i0, i1):
    enc = lambda p: subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "%dx%d" % (W, H), "-r", str(FPS), "-i", "-",
                                      "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p", p], stdin=subprocess.PIPE)
    pc, pt = enc(os.path.join(OUT, ".fa_cap%d.mp4" % k)), enc(os.path.join(OUT, ".fa_clean%d.mp4" % k))
    rng = np.random.default_rng(200 + k)
    for i in range(i0, i1):
        t = i / FPS; img = grain_and_vignette(np.clip(picture(t), 0, 1), rng) if t < 478.2 else picture(t)
        pt.stdin.write((np.clip(img, 0, 1) * 255).astype(np.uint8).tobytes())
        ov = TL.overlay(t, True)
        if ov is not None: rgb, al = ov; img = img * (1 - al) + rgb * al
        pc.stdin.write((np.clip(img, 0, 1) * 255).astype(np.uint8).tobytes())
        if (i - i0) % 480 == 0: print("chunk", k, "t", round(t, 1), flush=True)
    for p in (pc, pt): p.stdin.close(); p.wait()

def main():
    if sys.argv[1] == "still":
        for a in sys.argv[2:]:
            t = float(a); img = frame(int(round(t * FPS)), np.random.default_rng(0))
            cv2.imwrite(os.path.join(OUT, "f_%06.2f.jpg" % t), cv2.cvtColor((img * 255).astype(np.uint8), cv2.COLOR_RGB2BGR))
        return
    if sys.argv[1] == "chunk": render_chunk(*map(int, sys.argv[2:5])); return
    k = int(sys.argv[2]) if len(sys.argv) > 2 else 4; n = int(DUR * FPS); edges = [int(n * j / k) for j in range(k + 1)]
    if sys.argv[1] == "render":
        ps = [subprocess.Popen([sys.executable, __file__, "chunk", str(j), str(edges[j]), str(edges[j + 1])]) for j in range(k)]
        for p in ps: p.wait()
    wav = os.path.join(HERE, "..", "film", "out", "twenty-prompts.wav")
    jobs = []
    for kind, name, vf, br in (("cap", "twenty-prompts-animated-4k.mp4", ["-vf", "scale=3840:2160:flags=lanczos"], "6500k"), ("clean", "twenty-prompts-animated-textless-1080p.mp4", [], "6M")):
        lst = os.path.join(OUT, ".fa_%s.txt" % kind)
        with open(lst, "w") as f:
            for j in range(k): f.write("file '.fa_%s%d.mp4'\n" % (kind, j))
        jobs.append(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", lst, "-i", wav, "-map", "0:v", "-map", "1:a"] + vf +
                    ["-c:v", "libx264", "-preset", "medium", "-b:v", br, "-maxrate", "9M", "-bufsize", "14M", "-pix_fmt", "yuv420p", "-af", "volume=-1.2dB",
                     "-c:a", "aac", "-b:a", "256k", "-shortest", "-movflags", "+faststart", os.path.join(OUT, name)])
    ps = [subprocess.Popen(j) for j in jobs]
    for p in ps: p.wait()
    print("done")

if __name__ == "__main__":
    main()
