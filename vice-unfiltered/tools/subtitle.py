#!/usr/bin/env python3
"""Default subtitle style (owner reference, 2026-12-03): heavy italic caps (Montserrat Black Italic),
white fill, thick black outline + soft drop shadow, no glow, clear word spacing, centred, balanced lines.
Highlight important words with {y:word} {r:word} {g:word} (yellow / red / green, the everyday three); also
{b:} blue, {p:} purple, {k:} pink, {o:} orange for occasional use. Punctuation stays attached.

CLI:  python3 -I tools/subtitle.py "IT SAYS I'M {r:SPOTTED}!" out.png [--size 84] [--width 900] [--case keep]
Jobs: {"type": "subtitle", "text": "...", "from": 1.0, "to": 2.5, "y": 0.78, "size": 84}  (render_clip.py)
"""
import os, re, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = os.path.join(ROOT, "assets/fonts/montserrat-latin-900-italic.woff")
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


def render(text, out, size=84, width=900, upper=True):
    f = ImageFont.truetype(FONT, size)
    space = size * 0.30
    lines, _ = wrap(parse(text, upper), f, space, width)
    stroke = max(4, round(size * 0.11)); lh = round(size * 1.12); pad = stroke * 3
    lw = [sum(f.getlength(s) for w in l for s, _ in w) + space * (len(l) - 1) for l in lines]
    W = int(max(lw)) + pad * 2; H = lh * len(lines) + pad * 2
    txt = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(txt)
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0)); ds = ImageDraw.Draw(sh)
    y = pad
    for l, w_ in zip(lines, lw):
        x = (W - w_) / 2
        for w in l:
            for s, c in w:
                ds.text((x + size * 0.05, y + size * 0.07), s, font=f, fill=(0, 0, 0, 200), stroke_width=stroke, stroke_fill=(0, 0, 0, 200))
                d.text((x, y), s, font=f, fill=COLORS[c] + (255,), stroke_width=stroke, stroke_fill=(0, 0, 0, 255))
                x += f.getlength(s)
            x += space
        y += lh
    sh = sh.filter(ImageFilter.GaussianBlur(size * 0.04)); sh.alpha_composite(txt)
    img = sh.crop(sh.getbbox()); img.save(out)
    return img.size, [" ".join("".join(s for s, _ in w) for w in l) for l in lines]


if __name__ == "__main__":
    a = sys.argv[1:]; kw = {}
    if "--size" in a: kw["size"] = int(a[a.index("--size") + 1])
    if "--width" in a: kw["width"] = int(a[a.index("--width") + 1])
    if "--case" in a and a[a.index("--case") + 1] == "keep": kw["upper"] = False
    print(a[1], *render(a[0], a[1], **kw))
