"""PL preview finish: copy, story clock, shrink pulses, coin bracket, the final 'You' marker. Reads work/frames/*.jpg(+.json)."""
import json, math, sys, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter
W, H, FPS = 1080, 1920, 30
FONT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../fonts/Figtree-VF.ttf")
def font(sz, wt):
    f = ImageFont.truetype(FONT, sz)
    try: f.set_variation_by_axes([wt])
    except Exception: pass
    return f
F_MAIN, F_NUM, F_CHIP, F_LAB = font(68, 640), font(56, 700), font(34, 600), font(36, 640)
CHALK, MARKER, GRAPH = (244, 242, 236), (235, 99, 255), (23, 26, 30)
def sm(a, b, x):
    u = min(1, max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u)
def alpha_in(t, a, b, r=0.25): return sm(a - 0.001, a + r, t) * (1 - sm(b - r, b + 0.001, t))
COPY = [(0.30, 5.70, "You shrink every\n10 seconds."), (6.90, 10.10, "The floor is a\nlong way down."),
        (15.00, 19.90, "Now you're as tall as\na coin is wide."), (21.90, 27.10, "One thread\ntowers over you."),
        (28.70, 33.30, "One drop\nblocks your path."), (37.60, 41.85, "All that happened\nbeside one shoe.")]
T_SHRINK = [6.0, 14.6, 21.4, 28.2, 34.6]
# story clock: story = screen + offset per stretch; each later stretch starts with a visible skip
SEG = [(0.0, 4.0), (13.6, 5.4), (20.4, 8.6), (27.4, 11.8), (33.6, 15.4)]
def story(t):
    k = max(i for i, (s, _) in enumerate(SEG) if t >= s); s, off = SEG[k]
    if k > 0 and t < s + 0.5:
        prev = s + SEG[k - 1][1]; new = s + off; u = sm(s, s + 0.5, t); return prev + (new - prev) * u + (t - s)
    return t + off
def skipping(t): return any(s <= t < s + 1.1 for s, _ in SEG[1:])
def halo_text(lay, xy, s, f, fill, al, spacing=14):
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0)); sd = ImageDraw.Draw(sh)
    sd.multiline_text(xy, s, font=f, anchor="mm", align="center", spacing=spacing, fill=GRAPH + (int(200 * al),), stroke_width=10, stroke_fill=GRAPH + (int(200 * al),))
    lay.alpha_composite(sh.filter(ImageFilter.GaussianBlur(14)))
    ImageDraw.Draw(lay).multiline_text(xy, s, font=f, anchor="mm", align="center", spacing=spacing, fill=fill + (int(255 * al),))
def overlay(t, info):
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    # clock (top centre, under the platform's top icons)
    ca = 1 - sm(37.0, 37.6, t)
    if ca > 0.003:
        st = story(t); left = 10 - (st % 10); cx, cy, r = 540, 210, 62
        pulse = max([1 - (t - ts) / 0.6 for ts in T_SHRINK if 0 <= t - ts < 0.6] + [0])
        bg = Image.new("RGBA", (W, H), (0, 0, 0, 0)); bd = ImageDraw.Draw(bg); bd.ellipse((cx - r - 16, cy - r - 16, cx + r + 16, cy + r + 16), fill=GRAPH + (int(150 * ca),))
        lay.alpha_composite(bg.filter(ImageFilter.GaussianBlur(10))); d = ImageDraw.Draw(lay)
        d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=(167, 170, 178, int(120 * ca)), width=5)
        col = tuple(int(CHALK[i] + (MARKER[i] - CHALK[i]) * pulse) for i in range(3))
        d.arc((cx - r, cy - r, cx + r, cy + r), -90, -90 + 360 * left / 10, fill=col + (int(255 * ca),), width=9)
        if pulse > 0: d.ellipse((cx - r - 14 * (1 - pulse) - 4, cy - r - 14 * (1 - pulse) - 4, cx + r + 14 * (1 - pulse) + 4, cy + r + 14 * (1 - pulse) + 4), outline=MARKER + (int(200 * pulse * ca),), width=4)
        d.text((cx, cy - 4), f"{math.ceil(left - 1e-6) if left > 0.02 else 10}", font=F_NUM, anchor="mm", fill=CHALK + (int(255 * ca),))
        d.text((cx, cy + 34), "s", font=F_CHIP, anchor="mm", fill=(167, 170, 178, int(255 * ca)))
        if skipping(t):
            s0 = max(s for s, _ in SEG if s <= t); al = alpha_in(t, s0, s0 + 1.1, 0.15) * ca
            tw = d.textlength("Skip ahead >>", font=F_CHIP); x0 = cx - tw / 2 - 22; y0 = cy + r + 24
            d.rounded_rectangle((x0, y0, x0 + tw + 44, y0 + 54), 27, fill=(37, 40, 46, int(235 * al)))
            d.text((cx, y0 + 27), "Skip ahead >>", font=F_CHIP, anchor="mm", fill=CHALK + (int(255 * al),))
    # copy
    for a, b, s in COPY:
        al = alpha_in(t, a, b)
        if al > 0.003: halo_text(lay, (W / 2, 420), s, F_MAIN, CHALK, al)
    d = ImageDraw.Draw(lay)
    # shrink pulse around the figure (one soft chalk ring, no flash)
    for ts in T_SHRINK:
        u = (t - ts) / 0.7
        if 0 <= u < 1 and info.get("figMid"):
            x, y, ok = info["figMid"]
            if ok and -200 < x < W + 200:
                top = info["figTop"][1]; foot = info["figFoot"][1]; rr = max(40, abs(foot - top) * 0.9) + 120 * u
                d.ellipse((x - rr, y - rr, x + rr, y + rr), outline=CHALK + (int(170 * (1 - u)),), width=5)
    # coin bracket: coin width beside figure height
    al = alpha_in(t, 14.95, 16.15, 0.2)
    if al > 0.003:
        (lx, ly, _), (rx, ry, _) = info["coinL"], info["coinR"]; yb = max(ly, ry) + 40
        c = CHALK + (int(255 * al),)
        d.line((lx, yb, rx, yb), fill=c, width=5); d.line((lx, yb - 16, lx, yb + 16), fill=c, width=5); d.line((rx, yb - 16, rx, yb + 16), fill=c, width=5)
        fx = info["figFoot"][0] + 70; fy0, fy1 = info["figTop"][1], info["figFoot"][1]
        d.line((fx, fy0, fx, fy1), fill=c, width=5); d.line((fx - 16, fy0, fx + 16, fy0), fill=c, width=5); d.line((fx - 16, fy1, fx + 16, fy1), fill=c, width=5)
        halo_text(lay, ((lx + rx) / 2, yb + 50), "about 2 cm", F_LAB, CHALK, al); halo_text(lay, (fx + 120, (fy0 + fy1) / 2), "about 2 cm", F_LAB, CHALK, al)
        d = ImageDraw.Draw(lay)
    # final: where you are
    al = alpha_in(t, 39.9, 42.2, 0.4)
    if al > 0.003 and info.get("micro"):
        x, y, _ = info["micro"]; d.ellipse((x - 16, y - 16, x + 16, y + 16), outline=MARKER + (int(255 * al),), width=5)
        d.line((x + 12, y - 12, x + 52, y - 52), fill=MARKER + (int(255 * al),), width=4)
        halo_text(lay, (x + 92, y - 72), "You", F_LAB, MARKER, al)
    return lay
def comp(i, src, dst):
    t = i / FPS; info = json.load(open(src + ".json")); im = Image.open(src).convert("RGBA")
    im.alpha_composite(overlay(t, info)); im.convert("RGB").save(dst, quality=94)
if __name__ == "__main__":
    os.makedirs("work/out", exist_ok=True)
    if len(sys.argv) > 1:
        for a in sys.argv[1:]:
            i = round(float(a) * FPS); comp(i, f"work/frames/{i:05d}.jpg", f"work/out/still_{a}.jpg")
    else:
        for i in range(1260): comp(i, f"work/frames/{i:05d}.jpg", f"work/out/{i:05d}.jpg")
        print("ok")
