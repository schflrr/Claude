#!/usr/bin/env python3
"""Default subtitle style (owner reference, 2026-12-03): heavy italic caps (Barlow Black Italic, extra lean),
white fill, thick black outline + soft drop shadow, no glow, clear word spacing, centred, balanced lines.
Highlight important words with {y:word} {r:word} {g:word} (yellow / red / green, the everyday three); also
{b:} blue, {p:} purple, {k:} pink, {o:} orange for occasional use. Punctuation stays attached.

CLI:  python3 -I tools/subtitle.py "IT SAYS I'M {r:SPOTTED}!" out.png [--size 96] [--width 900] [--case keep]
Jobs: {"type": "subtitle", "text": "...", "from": 1.0, "to": 2.5, "y": 0.78, "size": 96}  (render_clip.py)
"""
import json, os, re, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = os.path.join(ROOT, "assets/fonts/barlow-latin-900-italic.woff")
COLORS = {"w": (255, 255, 255), "y": (255, 232, 0), "r": (255, 28, 28), "g": (56, 240, 40),  # sampled from
          "b": (0, 222, 255), "p": (190, 40, 255), "k": (255, 40, 220), "o": (255, 128, 0)}  # the owner's pack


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


def render_font(text, out, size=96, width=900, upper=True):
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


LETTERS = os.path.join(ROOT, "assets/fonts/letters")
_cache = {}


def _font_glyph(ch, cap):
    """Digits/punctuation (not on the A-Z sheet): font glyph in the same treatment, at sheet scale.
    Returns (RGBA, baseline_y)."""
    f = ImageFont.truetype(FONT, 10); k = cap / (f.getbbox("H", anchor="ls")[3] - f.getbbox("H", anchor="ls")[1])
    f = ImageFont.truetype(FONT, max(8, round(10 * k * 0.97)))
    st = round(cap * 0.065); ext = (round(-cap * 0.05), round(cap * 0.10)); lean = 0.20
    W = int(f.getlength(ch) + cap * 1.2); H = int(cap * 2.2); by = int(cap * 1.4)
    body = Image.new("L", (W, H), 0); edge = Image.new("L", (W, H), 0)
    ImageDraw.Draw(body).text((cap * 0.5, by), ch, font=f, fill=255, anchor="ls")
    ImageDraw.Draw(edge).text((cap * 0.5, by), ch, font=f, fill=255, anchor="ls", stroke_width=st, stroke_fill=255)
    sh = lambda im: im.transform(im.size, Image.AFFINE, (1, lean, -lean * by, 0, 1, 0), Image.BICUBIC)
    body, edge = sh(body), sh(edge)
    sil = Image.new("L", (W, H), 0); n = max(abs(ext[0]), abs(ext[1]))
    for i in range(n + 1): sil.paste(255, (round(ext[0] * i / n), round(ext[1] * i / n)), edge)
    img = Image.merge("RGBA", (*[Image.new("L", (W, H), 6)] * 3, sil)); img.alpha_composite(Image.merge("RGBA", (*[Image.new("L", (W, H), 255)] * 3, body)))
    bb = img.getbbox(); return img.crop(bb), by - bb[1]


def _glyph(ch):
    """(RGBA white glyph at sheet scale, baseline offset from top, body_x0, body_x1). Letters come from the sheet."""
    if ch in _cache: return _cache[ch]
    m = json.load(open(os.path.join(LETTERS, "metrics.json"))); cap = m["_cap"]
    if ch in m and len(ch) == 1:
        g = m[ch]; k = cap / g["cap"]; im = Image.open(os.path.join(LETTERS, g.get("file", ch + ".png"))).convert("RGBA")
        if abs(k - 1) > 0.01: im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
        r = (im, g["base"] * k, g["body_x0"] * k, g["body_x1"] * k)
    else:
        im, base = _font_glyph(ch, cap)  # only for characters missing from both sheets (e.g. ":"); r = (im, base, cap * 0.05, im.width - cap * 0.12)
    _cache[ch] = r; return r


def _tint(im, col):
    if col == "w": return im
    r, g, b, a = im.split(); L = r
    return Image.merge("RGBA", tuple(L.point(lambda v, c=c: int(v * c / 255)) for c in COLORS[col]) + (a,))


def _profile(im, base):
    """Left/right edges of the solid glyph per row, keyed by row offset from the baseline."""
    import numpy as np
    a = np.asarray(im.getchannel("A")) > 110
    rows = {}
    for y in range(a.shape[0]):
        xs = np.flatnonzero(a[y])
        if xs.size: rows[round(y - base)] = (xs[0], xs[-1])
    return rows


def _layout_word(chars, cap, track):
    """Optical spacing: each glyph sits so its closest point to the previous glyphs is `track` away."""
    placed, right, x_prev = [], {}, 0
    for ch in chars:
        im, b, _, _ = _glyph(ch); prof = _profile(im, b)
        if not placed: x = 0
        else:
            need = [right[y] - l + track for y, (l, r) in prof.items() if y in right]
            x = max(need) if need else x_prev + cap * 0.3
        for y, (l, r) in prof.items():
            # widen each row's profile a little vertically so diagonals don't tuck under each other
            for dy in (-6, -3, 0, 3, 6):
                right[y + dy] = max(right.get(y + dy, -1e9), x + r)
        placed.append((ch, x)); x_prev = x + im.width
    width = max(x + _glyph(ch)[0].width for ch, x in placed) if placed else 0
    return placed, width


def render(text, out, size=72, width=900, upper=True):
    """Owner's A-Z sheet, letter by letter (cut from the sheet, red glow removed), optically spaced.
    size = cap height in px. Highlighted words are tinted (black outline stays) with a soft glow in their colour."""
    m = json.load(open(os.path.join(LETTERS, "metrics.json"))); cap = m["_cap"]
    sc = size / cap; space = cap * 0.32; track = cap * 0.035
    words = parse(text, True)
    laid = {}
    def wlay(w):
        key = tuple(w)
        if key not in laid:
            chars = [(ch, c) for s, c in w for ch in s]
            pl, wd = _layout_word([ch for ch, _ in chars], cap, track)
            laid[key] = ([(ch, x, c) for (ch, x), (_, c) in zip(pl, chars)], wd)
        return laid[key]
    class _M:  # wrap() measures a whole word through its segments; give it the laid-out width
        def getlength(self, s): return 0
    # wrap by laid-out widths (same balanced approach as wrap())
    wl = [wlay(w)[1] for w in words]
    def greedy(lim):
        out_l, cur, cw = [], [], 0
        for i, ww in enumerate(wl):
            if cur and cw + space + ww > lim: out_l.append(cur); cur, cw = [], 0
            cw += (space if cur else 0) + ww; cur.append(i)
        return out_l + [cur]
    lim = width / sc; n = len(greedy(lim)); lo, hi = max(wl), lim
    while hi - lo > 2:
        mid = (lo + hi) / 2; lo, hi = (lo, mid) if len(greedy(mid)) <= n else (mid, hi)
    lines = greedy(hi)
    lh = cap * 1.30; ascent = max(_glyph(c)[1] for c in "AQ"); pad = int(cap * 0.5)
    lw = [sum(wl[i] for i in l) + space * (len(l) - 1) for l in lines]
    W = int(max(lw) + pad * 2); H = int(lh * len(lines) + pad * 2)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0)); txt = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for li, (l, w_) in enumerate(zip(lines, lw)):
        x0 = (W - w_) / 2; base = pad + li * lh + ascent
        for i in l:
            for ch, x, c in wlay(words[i])[0]:
                im, b, _, _ = _glyph(ch); pos = (round(x0 + x), round(base - b))
                t = _tint(im, c); txt.alpha_composite(t, pos)
                if c != "w": glow.alpha_composite(t, pos)
            x0 += wl[i] + space
    out_im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    if glow.getbbox():
        blur = lambda im: im.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(cap * 0.10))
        g = Image.merge("RGBA", (*blur(glow.convert("RGB")).split(), blur(glow.getchannel("A")).point(lambda v: int(v * 0.6))))
        out_im.alpha_composite(g)
    out_im.alpha_composite(txt)
    out_im = out_im.crop(out_im.getbbox())
    out_im = out_im.resize((round(out_im.width * sc), round(out_im.height * sc)), Image.LANCZOS)
    out_im.save(out)
    return out_im.size, [" ".join("".join(s for s, _ in words[i]) for i in l) for l in lines]


if __name__ == "__main__":
    a = sys.argv[1:]; kw = {}
    if "--size" in a: kw["size"] = int(a[a.index("--size") + 1])
    if "--width" in a: kw["width"] = int(a[a.index("--width") + 1])
    if "--case" in a and a[a.index("--case") + 1] == "keep": kw["upper"] = False
    print(a[1], *render(a[0], a[1], **kw))
