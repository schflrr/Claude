"""Twenty Prompts, animated: shared drawing kit (cairo) and the house style.

Style: flat illustrated shapes with soft lamp-light gradients, rainy blue nights, warm interiors,
a little film grain. Everything is drawn as vectors every frame, so it can really move.
"""
import math
import numpy as np, cv2, cairo

W, H = 1920, 1080

# palette
NIGHT = (0.07, 0.10, 0.16); NIGHT2 = (0.12, 0.16, 0.25); RAINBLUE = (0.55, 0.68, 0.85)
LAMP = (1.0, 0.78, 0.45); AMBER = (0.95, 0.66, 0.23); MAG = (0.91, 0.23, 0.59)
CREAM = (0.93, 0.90, 0.84); INK = (0.17, 0.16, 0.14); SUN = (0.81, 0.42, 0.16)
WOOD = (0.27, 0.19, 0.14); WOOD2 = (0.36, 0.25, 0.17); METAL = (0.55, 0.55, 0.57); METAL2 = (0.38, 0.38, 0.41)
SKIN = (0.55, 0.35, 0.23); SKIN_SH = (0.43, 0.26, 0.17); HAIR = (0.10, 0.07, 0.06); HAIR_HI = (0.20, 0.14, 0.11)
MUSTARD = (0.79, 0.58, 0.16); MUSTARD_SH = (0.62, 0.43, 0.10); TEE = (0.16, 0.16, 0.18)
RED = (0.75, 0.15, 0.13); RED_SH = (0.55, 0.09, 0.08); GOLD = (0.93, 0.74, 0.30); YELLOW = (0.98, 0.76, 0.13)
TAXI = (0.98, 0.78, 0.14); COPIER = (0.80, 0.78, 0.73); COPIER_SH = (0.62, 0.60, 0.56)
TURQ = (0.20, 0.66, 0.69)

def ease(x): x = min(max(x, 0.0), 1.0); return x * x * (3 - 2 * x)
def ramp(t, a, b): return ease((t - a) / (b - a))
def lerp(a, b, u): return a + (b - a) * u
def mix(c1, c2, u): return tuple(lerp(a, b, u) for a, b in zip(c1, c2))
def wob(t, s, f=1.0): return math.sin(t * 1.7 * f + s) * .6 + math.sin(t * 3.1 * f + 2 * s) * .4

class Canvas:
    def __init__(self, w=W, h=H):
        self.w, self.h = w, h
        self.surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, w, h)
        self.cr = cairo.Context(self.surf); self.cr.set_line_join(cairo.LINE_JOIN_ROUND); self.cr.set_line_cap(cairo.LINE_CAP_ROUND)
    def array(self):
        self.surf.flush()
        a = np.ndarray((self.h, self.w, 4), np.uint8, self.surf.get_data()).copy()
        rgb = a[..., [2, 1, 0]].astype(np.float32) / 255.0; al = a[..., 3:].astype(np.float32) / 255.0
        return rgb, al  # premultiplied rgb, alpha

def col(cr, c, a=1.0): cr.set_source_rgba(c[0], c[1], c[2], a)

def rrect(cr, x, y, w, h, r):
    r = min(r, w / 2, h / 2)
    cr.new_sub_path(); cr.arc(x + w - r, y + r, r, -math.pi / 2, 0); cr.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    cr.arc(x + r, y + h - r, r, math.pi / 2, math.pi); cr.arc(x + r, y + r, r, math.pi, 1.5 * math.pi); cr.close_path()

def ellipse(cr, x, y, rx, ry, rot=0.0):
    cr.save(); cr.translate(x, y); cr.rotate(rot); cr.scale(max(rx, .01), max(ry, .01)); cr.arc(0, 0, 1, 0, 2 * math.pi); cr.restore()

def poly(cr, pts):
    cr.move_to(*pts[0])
    for p in pts[1:]: cr.line_to(*p)
    cr.close_path()

def fill(cr, c, a=1.0): col(cr, c, a); cr.fill()

def vgrad(cr, x0, y0, x1, y1, stops):
    g = cairo.LinearGradient(x0, y0, x1, y1)
    for o, c, a in stops: g.add_color_stop_rgba(o, c[0], c[1], c[2], a)
    cr.set_source(g)

def glow(cr, x, y, r, c, a=0.5):
    g = cairo.RadialGradient(x, y, 0, x, y, r); g.add_color_stop_rgba(0, c[0], c[1], c[2], a); g.add_color_stop_rgba(1, c[0], c[1], c[2], 0)
    cr.set_source(g); cr.arc(x, y, r, 0, 2 * math.pi); cr.fill()

def limb(cr, pts, width, c):
    """A rounded tube through the points (arms, fingers)."""
    cr.set_line_width(width); col(cr, c); cr.move_to(*pts[0])
    for p in pts[1:]: cr.line_to(*p)
    cr.stroke()

def two_bone(sx, sy, ex, ey, l1, l2, bend=1):
    """Elbow position for a two-segment arm from shoulder (sx,sy) to hand (ex,ey)."""
    dx, dy = ex - sx, ey - sy; d = max(1e-3, min(math.hypot(dx, dy), l1 + l2 - 1e-3))
    a = math.acos(max(-1, min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))))
    base = math.atan2(dy, dx) + bend * a
    return sx + l1 * math.cos(base), sy + l1 * math.sin(base)

# ---------- rain and city ----------
class RainField:
    def __init__(self, n, x0, y0, x1, y1, seed=1, speed=(600, 1400), length=(18, 50)):
        r = np.random.default_rng(seed); self.box = (x0, y0, x1, y1)
        self.x = r.uniform(x0, x1, n); self.y = r.uniform(y0, y1, n); self.v = r.uniform(*speed, n); self.l = r.uniform(*length, n); self.a = r.uniform(.15, .5, n)
    def draw(self, cr, t, c=RAINBLUE, scale=1.0):
        x0, y0, x1, y1 = self.box; cr.set_line_width(1.6 * scale)
        y = y0 + (self.y - y0 + self.v * t) % (y1 - y0)
        for xi, yi, li, ai in zip(self.x, y, self.l, self.a):
            col(cr, c, ai); cr.move_to(xi, yi); cr.line_to(xi + li * .08, yi + li * scale); cr.stroke()

class Drops:  # beads running down glass
    def __init__(self, n, x0, y0, x1, y1, seed=2):
        r = np.random.default_rng(seed); self.box = (x0, y0, x1, y1)
        self.x = r.uniform(x0, x1, n); self.y = r.uniform(y0, y1, n); self.s = r.uniform(2, 6, n); self.v = r.uniform(5, 60, n); self.ph = r.uniform(0, 6, n)
    def draw(self, cr, t):
        x0, y0, x1, y1 = self.box
        for xi, yi, si, vi, ph in zip(self.x, self.y, self.s, self.v, self.ph):
            yy = y0 + (yi - y0 + vi * t * (0.5 + 0.5 * math.sin(t * .7 + ph) ** 2)) % (y1 - y0)
            col(cr, (0.8, 0.88, 1.0), .35); ellipse(cr, xi, yy, si * .7, si); cr.fill()
            col(cr, (1, 1, 1), .5); ellipse(cr, xi - si * .2, yy - si * .3, si * .2, si * .25); cr.fill()

def bokeh(cr, pts, t):
    for (x, y, r, c, ph) in pts:
        a = .28 + .12 * math.sin(t * 1.3 + ph)
        glow(cr, x, y, r, c, a)

def city_bokeh(seed, n, x0, y0, x1, y1):
    r = np.random.default_rng(seed); cs = [LAMP, (1, .55, .35), (.6, .8, 1), (1, .9, .6), (.9, .3, .3)]
    return [(r.uniform(x0, x1), r.uniform(y0, y1), r.uniform(14, 46), cs[r.integers(0, len(cs))], r.uniform(0, 6)) for _ in range(n)]

def taxi(cr, x, y, s=1.0, lights=True):
    cr.save(); cr.translate(x, y); cr.scale(s, s)
    if lights:
        glow(cr, 150, 30, 140, (1, .95, .7), .55); glow(cr, -150, 30, 80, (1, .2, .15), .5)
    rrect(cr, -160, -10, 320, 70, 20); fill(cr, TAXI)
    poly(cr, [(-90, -10), (-60, -60), (70, -60), (110, -10)]); fill(cr, TAXI)
    poly(cr, [(-78, -14), (-55, -52), (0, -52), (0, -14)]); fill(cr, (.25, .3, .4))
    poly(cr, [(8, -14), (8, -52), (64, -52), (96, -14)]); fill(cr, (.25, .3, .4))
    rrect(cr, -18, -78, 36, 16, 4); fill(cr, (1, .95, .8))
    for wx in (-100, 100): ellipse(cr, wx, 60, 30, 30); fill(cr, (.08, .08, .09))
    col(cr, (1, .97, .8)); ellipse(cr, 152, 18, 10, 8); cr.fill()
    cr.restore()

def grain_and_vignette(img, rng, amt=.016):
    yy, xx = np.mgrid[0:img.shape[0], 0:img.shape[1]].astype(np.float32)
    v = (1 - .25 * (((xx - img.shape[1] / 2) / (img.shape[1] / 2)) ** 2 + ((yy - img.shape[0] / 2) / (img.shape[0] / 2)) ** 2))[..., None]
    return np.clip(img * v + rng.normal(0, amt, (img.shape[0], img.shape[1], 1)).astype(np.float32), 0, 1)

def over(dst, layer):
    rgb, a = layer
    return dst * (1 - a) + rgb

def blur_layer(layer, sigma):
    if sigma <= .05: return layer
    rgb, a = layer
    return cv2.GaussianBlur(rgb, (0, 0), sigma), cv2.GaussianBlur(a[..., 0], (0, 0), sigma)[..., None]
