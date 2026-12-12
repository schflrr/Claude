"""Free motion for the stills: local mesh warps (hands, paper, breathing, hair, a blink).

Each function takes the time t (seconds, film time) and returns a displacement field (dx, dy) in
1920x1080 pixels. warp() applies it; warp4k() applies the same field to a 3840x2160 image.
"""
import math
import numpy as np, cv2

W, H = 1920, 1080
YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)

def ease(x): x = min(max(x, 0.0), 1.0); return x * x * (3 - 2 * x)
def ramp(t, a, b): return ease((t - a) / (b - a))

def poly_mask(pts, feather=41):
    m = np.zeros((H, W), np.float32); cv2.fillPoly(m, [np.int32(pts)], 1.0)
    return cv2.GaussianBlur(m, (feather | 1, feather | 1), 0)

def blob(cx, cy, rx, ry):
    return np.exp(-(((XX - cx) / rx) ** 2 + ((YY - cy) / ry) ** 2)).astype(np.float32)

def shifted(m, dx, dy):
    return cv2.warpAffine(m, np.float32([[1, 0, dx], [0, 1, dy]]), (W, H))

def warp(img, f):
    dx, dy = f
    return cv2.remap(img, XX - dx, YY - dy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)

def warp4k(img, f):
    dx, dy = f
    dx2 = cv2.resize(dx, (W * 2, H * 2)) * 2; dy2 = cv2.resize(dy, (W * 2, H * 2)) * 2
    Y2, X2 = np.mgrid[0:H * 2, 0:W * 2].astype(np.float32)
    return cv2.remap(img, X2 - dx2, Y2 - dy2, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)

def noise1(t, seed):  # smooth pseudo-random wobble in [-1, 1]
    return 0.5 * math.sin(t * 1.9 + seed) + 0.3 * math.sin(t * 3.7 + 2.1 * seed) + 0.2 * math.sin(t * 7.3 + 0.7 * seed)

# ---------- frame 01a: the catch ----------
HAND_A = poly_mask([(1025, 985), (1040, 900), (1150, 840), (1215, 775), (1300, 700), (1420, 560), (1560, 420), (1680, 330),
                    (1920, 250), (1920, 1080), (1300, 1080), (1150, 1010)], 31)
FING_A = HAND_A * np.clip((1420 - XX) / 380, 0, 1) * (YY > 840)
THUMB_A = HAND_A * np.clip((1420 - XX) / 300, 0, 1) * (YY <= 840) * (YY > 650)
FING_A = cv2.GaussianBlur(FING_A.astype(np.float32), (41, 41), 0); THUMB_A = cv2.GaussianBlur(THUMB_A.astype(np.float32), (41, 41), 0)

def _paper_mask(path_img):
    g = cv2.cvtColor((path_img * 255).astype(np.uint8), cv2.COLOR_RGB2GRAY)
    m = ((g > 150).astype(np.uint8)); box = np.zeros_like(m); box[150:1015, 470:1130] = 1
    m = cv2.dilate(m * box, np.ones((9, 9), np.uint8))
    return cv2.GaussianBlur(m.astype(np.float32), (21, 21), 0)
PAPER_A = None

def f01a(t, img):
    """07-11 s. Paper flutters; the hand drifts in, slides to the loose end and closes on it at 9.75 s."""
    global PAPER_A
    if PAPER_A is None: PAPER_A = _paper_mask(img) * (1 - HAND_A)
    u = t - 7.0
    reach = 12 * ramp(t, 7.0, 8.4) + 66 * ramp(t, 8.55, 9.7)  # px to the left
    lift = -10 * ramp(t, 9.7, 10.3)
    m = np.maximum(HAND_A, shifted(HAND_A, -reach, 0))
    dx = -reach * m + 1.5 * noise1(t, 1) * m
    dy = lift * m + 1.2 * noise1(t, 2) * m
    close = ramp(t, 9.62, 9.88)
    dy += -11 * close * shifted(FING_A, -reach, 0) + 11 * close * shifted(THUMB_A, -reach, 0)
    calm = 1 - 0.75 * ramp(t, 9.7, 10.2)  # caught paper stops fluttering
    wave = np.sin(YY * 0.018 - u * 7.0) * (YY / H) ** 1.5
    pdx = 9 * calm * wave * PAPER_A + (18 * ramp(t, 9.45, 9.8)) * PAPER_A * np.clip((YY - 700) / 300, 0, 1)
    pdy = 3 * calm * np.cos(XX * 0.02 - u * 6.0) * PAPER_A * (YY / H)
    return dx + pdx, dy + pdy

# ---------- frame 01: holding the receipt, breathing, hair ----------
HAND_1 = poly_mask([(1010, 760), (1100, 690), (1215, 700), (1395, 520), (1395, 905), (1275, 930), (1200, 1000), (1100, 1000), (1010, 900)], 31)
BODY_1 = poly_mask([(1290, 1080), (1330, 760), (1500, 600), (1720, 560), (1920, 520), (1920, 1080)], 81)
HAIR_1 = poly_mask([(1390, 0), (1920, 0), (1920, 420), (1640, 480), (1520, 620), (1430, 600), (1390, 300)], 61)
EAR_1 = blob(1662, 430, 34, 40)

def f01(t):
    br = math.sin(2 * math.pi * t / 3.8)
    dx = (2.0 * noise1(t, 4)) * HAND_1 + 1.6 * math.sin(t * 1.1) * HAIR_1 * np.clip((1700 - XX) / 300, 0, 1) + 2.2 * math.sin(t * 2.4) * EAR_1
    dy = (1.5 * noise1(t, 5) - 3 * ramp(t, 0.1, 0.35) * (1 - ramp(t, 0.35, 0.8))) * HAND_1 - 3.0 * br * BODY_1 * np.clip((YY - 560) / 500, 0, 1) \
         + 1.2 * math.sin(t * 0.9 + 1) * HAIR_1 + 1.5 * abs(math.sin(t * 2.4)) * EAR_1
    return dx.astype(np.float32), dy.astype(np.float32)

# ---------- frame 02: typing, breathing, one blink ----------
FING_2 = blob(760, 690, 70, 35)
BODY_2 = poly_mask([(1040, 1080), (1060, 520), (1180, 440), (1330, 450), (1500, 560), (1650, 1080)], 81)
LID_2 = blob(1050, 332, 14, 6)  # upper lid of the visible eye

def f02(t, blink=True):
    br = math.sin(2 * math.pi * t / 3.4)
    tap = sum(math.exp(-((t - k) / 0.04) ** 2) for k in np.arange(19.15, 21.0, 0.19))
    blink = math.exp(-((t - 20.35) / 0.06) ** 2) if blink else 0.0
    dx = np.zeros((H, W), np.float32) + 1.0 * noise1(t, 7) * BODY_2
    dy = 3.5 * tap * FING_2 - 2.4 * br * BODY_2 * np.clip((YY - 450) / 500, 0, 1) + 9 * blink * LID_2
    return dx.astype(np.float32), dy.astype(np.float32)
