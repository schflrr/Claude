"""Prepare the illustration plates (ChatGPT stills, chosen by the owner) for animation at 4K.
art/dish.png (+ dish_excl.png: the dish and hill, where nothing twinkles), art/galaxy.png, art/nebula.png,
and art/<name>_stars.npz (labelled star map, for twinkling). Usage: python art.py"""
import os, numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); os.chdir(HERE)
W, H = 3840, 2160
def up(name):
    im = cv2.imread(f"art/src/{name}.png")
    im = cv2.resize(im, (W, H), interpolation=cv2.INTER_LANCZOS4)
    bl = cv2.GaussianBlur(im, (0, 0), 2.0); return cv2.addWeighted(im, 1.35, bl, -0.35, 0)
def stars(img, name, sky_mask=None):
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.float32)
    top = g - cv2.morphologyEx(g, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))
    m = (top > 28).astype(np.uint8)
    if sky_mask is not None: m &= sky_mask
    n, lab = cv2.connectedComponents(m)
    lab = cv2.dilate(lab.astype(np.float32), np.ones((3, 3))).astype(np.int32)   # a little halo per star
    np.savez_compressed(f"art/{name}_stars.npz", lab=lab.astype(np.int32), n=n); print(name, "stars", n)
# ---- dish: grabCut on a 1/4 size copy, seeded with the obvious parts
d = up("dish"); s = cv2.resize(d, (W // 4, H // 4), interpolation=cv2.INTER_AREA); h, w = s.shape[:2]
hsv = cv2.cvtColor(s, cv2.COLOR_BGR2HSV)
mask = np.full((h, w), cv2.GC_PR_BGD, np.uint8)
mask[: int(h * 0.25), :] = cv2.GC_BGD; mask[:, int(w * 0.45):] = cv2.GC_BGD           # top band and right side: sky
mask[int(h * 0.92):, :] = cv2.GC_FGD                                                     # bottom rows: hill
left = np.zeros((h, w), bool); left[int(h * 0.28): int(h * 0.86), int(w * 0.07): int(w * 0.40)] = True
mask[left] = cv2.GC_PR_FGD
mask[left & (hsv[..., 2] > 150) & (hsv[..., 1] < 70)] = cv2.GC_FGD                      # the white dish structure
# hill: for every column, below the first dark row from the bottom that turns into sky
for x in range(w):
    col = hsv[:, x, 2]; y = h - 1
    while y > h * 0.7 and col[y] < 70: y -= 1
    mask[min(h - 1, y + 6):, x] = cv2.GC_FGD
bg, fg = np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64)
cv2.grabCut(s, mask, None, bg, fg, 6, cv2.GC_INIT_WITH_MASK)
m = np.where((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
m = cv2.resize(m, (W, H), interpolation=cv2.INTER_LINEAR); m = cv2.GaussianBlur(m, (0, 0), 1.5)
cv2.imwrite("art/dish_mask.png", m)
mb = (m > 128).astype(np.uint8) * 255; ex = cv2.morphologyEx(mb, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (121, 121)))   # fills the dish's open mesh
ff = ex.copy(); cv2.floodFill(ff, np.zeros((H + 2, W + 2), np.uint8), (W - 1, 0), 255); ex = ex | cv2.bitwise_not(ff)   # and any hole left inside it
ex = cv2.dilate(ex, np.ones((41, 41), np.uint8)); cv2.imwrite("art/dish_excl.png", ex); cv2.imwrite("art/dish.png", d)
hole = ex
stars(d, "dish", (hole == 0).astype(np.uint8))
for n in ("galaxy", "nebula"):
    im = up(n); cv2.imwrite(f"art/{n}.png", im); stars(im, n)
im = up("thumb_bh"); cv2.imwrite("art/thumb_bh.png", im)
print("ok")
