#!/usr/bin/env python3
"""Default subtitle style (owner reference, 2026-12-03): heavy italic caps (Barlow Black Italic, extra lean),
white fill, thick black outline + soft drop shadow, no glow, clear word spacing, centred, balanced lines.
Highlight important words with {y:word} {r:word} {g:word} (yellow / red / green, the everyday three); also
{b:} blue, {p:} purple, {k:} pink, {o:} orange for occasional use. Punctuation stays attached.

CLI:  python3 -I tools/subtitle.py "IT SAYS I'M {r:SPOTTED}!" out.png [--size 96] [--width 900] [--case keep]
Jobs: {"type": "subtitle", "text": "...", "from": 1.0, "to": 2.5, "y": 0.78, "size": 96}  (render_clip.py)
"""
import os, re, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = os.path.join(ROOT, "assets/fonts/barlow-latin-900-italic.woff")
COLORS = {"w": (255, 255, 255), "y": (255, 210, 26), "r": (255, 46, 46), "g": (59, 225, 90),
          "b": (40, 200, 255), "p": (190, 70, 255), "k": (255, 70, 200), "o": (255, 140, 20)}


def parse(text, upper=True):
    """-> list of words; each word is a list of (segment, colour) so 'SPOTTED!' can be red + white."""
    marked = re.sub(r"\{([yrgwbpko]):([^}]*)\}", lambda m: " ".join(f"\x01{m.group(1)}{w}\x02" for w in m.group(2).split()), text)
    words = []
    for tok in marked.split():
        segs = []
        for m in re.finditer(r"\x01([yrgwbpko])([^\x02]*)\x02|([^\x01]+)", tok):
            s, c = (m.group(2), m.group(1)) if m.group(1) else (m.group(3), "w")
            segs.append((s.upper() if upper else s, c))
        words.append(segs)
    return words


def wrap(words, f, space, width):
    wl = [sum(f.getlength(s) for s, _ in w) for w in words]
    def greedy(lim):
        lines, cur, cw = [], [], 0
        for i, ww in enumerate(wl):
            if cur and cw + space + ww > lim:
                lines.append(cur); cur, cw = [], 0
            cw += (space if cur else 0) + ww; cur.append(i)
        return lines + [cur]
    n = len(greedy(width))
    lo, hi = max(wl), width  # narrowest limit that keeps the same line count = balanced lines
    while hi - lo > 2:
        mid = (lo + hi) / 2
        lo, hi = (lo, mid) if len(greedy(mid)) <= n else (mid, hi)
    return [[words[i] for i in l] for l in greedy(hi)], wl


def render(text, out, size=96, width=900, upper=True):
    """Matches the owner's A-Z sheet: heavy italic (Barlow Black Italic + extra lean), letter tracking, thin black
    outline, solid black 3D extrusion down-left. White words: no glow. Highlighted words: a soft glow in their own
    colour (the pack's colour examples). Red outer glow of the sheet is left out on purpose (owner)."""
    f = ImageFont.truetype(FONT, size)
    track = size * 0.045; space = size * 0.28; lean = 0.14
    wlen = lambda w: sum(f.getlength(ch) + track for s, _ in w for ch in s) - track
    words = parse(text, upper)
    # wrap on tracked widths
    class _F:  # adapter so wrap() measures tracked words
        def getlength(self, s): return sum(f.getlength(ch) + track for ch in s) - track
    lines, _ = wrap(words, _F(), space, width / 0.9)
    stroke = max(3, round(size * 0.06)); ext = (round(-size * 0.035), round(size * 0.075))
    lh = round(size * 1.08); pad = stroke + size // 2
    lw = [sum(wlen(w) for w in l) + space * (len(l) - 1) for l in lines]
    W = int(max(lw)) + pad * 2 + int(lean * (lh * len(lines))); H = lh * len(lines) + pad * 2
    fill = Image.new("RGBA", (W, H), (0, 0, 0, 0)); df = ImageDraw.Draw(fill)
    edge = Image.new("L", (W, H), 0); de = ImageDraw.Draw(edge)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0)); dg = ImageDraw.Draw(glow)
    y = pad
    for l, w_ in zip(lines, lw):
        x = (W - w_) / 2
        for w in l:
            for s, c in w:
                for ch in s:
                    de.text((x, y), ch, font=f, fill=255, stroke_width=stroke, stroke_fill=255)
                    df.text((x, y), ch, font=f, fill=COLORS[c] + (255,))
                    if c != "w":
                        dg.text((x, y), ch, font=f, fill=COLORS[c] + (255,), stroke_width=stroke * 3, stroke_fill=COLORS[c] + (255,))
                    x += f.getlength(ch) + track
            x += space - track
        y += lh
    shear = lambda im: im.transform(im.size, Image.AFFINE, (1, lean, -lean * H * 0.75, 0, 1, 0), Image.BICUBIC)
    fill, edge, glow = shear(fill), shear(edge), shear(glow)
    sil = Image.new("L", (W, H), 0)  # outline + solid extrusion = stacked copies of the outline silhouette
    n = max(abs(ext[0]), abs(ext[1]))
    for i in range(n + 1):
        sil.paste(255, (round(ext[0] * i / n), round(ext[1] * i / n)), edge)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    g = glow.filter(ImageFilter.GaussianBlur(size * 0.12)); g.putalpha(g.getchannel("A").point(lambda v: int(v * 0.55)))
    img.alpha_composite(g)
    img.alpha_composite(Image.merge("RGBA", (*[Image.new("L", (W, H), 8)] * 3, sil)))
    img.alpha_composite(fill)
    img = img.crop(img.getbbox())
    img = img.resize((round(img.width * 0.9), img.height), Image.LANCZOS)  # the sheet's letters are a touch narrower
    img.save(out)
    return img.size, [" ".join("".join(s for s, _ in w) for w in l) for l in lines]


if __name__ == "__main__":
    a = sys.argv[1:]; kw = {}
    if "--size" in a: kw["size"] = int(a[a.index("--size") + 1])
    if "--width" in a: kw["width"] = int(a[a.index("--width") + 1])
    if "--case" in a and a[a.index("--case") + 1] == "keep": kw["upper"] = False
    print(a[1], *render(a[0], a[1], **kw))
