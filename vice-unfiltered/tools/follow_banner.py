#!/usr/bin/env python3
"""End-of-clip "Follow for more" banner (Stream Unfiltered).

Usage:
  python3 -I tools/follow_banner.py png  <style> "<streamer>" out.png
  python3 -I tools/follow_banner.py apply <style> "<streamer>" in.mp4 out.mp4 --start <s> [--mode none|clone|static]
        [--ext 1.5] [--y 0.2] [--sting 1|2|3] [--hit 0.40] [--no-sound] [--static-db -18]
  The banner must start after the last subtitle line ends (owner: one text at a time).

Styles: sticker (black tilted card, pink shadow), pill (white rounded pill), tag (yellow block).
The banner pops in (0.22 s), holds, and fades out on the last frame. It sits in the top third so it
never covers subtitles (y 0.8). Sound (owner rule 2026-12-12): the banner sting from tools/banner_sting.py,
a swoosh on the pop-in, then a mouse click and a glass ding (--sting picks the variant, rotate it across a
batch; --hit moves the click into a pause when speech runs under the banner; --no-sound for none).
The source export is never overwritten: write to a new version name.
"""
import os
import subprocess
import sys
import tempfile

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
F = lambda n: os.path.join(ROOT, "assets", "fonts", n)
ANTON, MONT = F("anton-latin-400-normal.woff"), F("montserrat-latin-700-normal.woff")
if not os.path.exists(MONT):
    MONT = F("montserrat-latin-600-normal.woff")
INK, CREAM, PINK, YEL = (21, 20, 19, 255), (241, 233, 216, 255), (217, 19, 111, 255), (255, 210, 26, 255)


def tw(d, s, f):
    b = d.textbbox((0, 0), s, font=f)
    return b[2] - b[0], b[3] - b[1], b


def banner(style, name):
    name = name.upper() if style != "pill" else name
    if style == "sticker":
        f1, f2, f3 = ImageFont.truetype(ANTON, 96), ImageFont.truetype(ANTON, 64), ImageFont.truetype(MONT, 26)
        d = ImageDraw.Draw(Image.new("RGBA", (10, 10)))
        w1, h1, b1 = tw(d, "FOLLOW", f1); w2, h2, b2 = tw(d, f"FOR MORE {name}", f2)
        W = max(w1, w2) + 80; H = 96 + 64 + 92
        card = Image.new("RGBA", (W + 24, H + 24), (0, 0, 0, 0)); c = ImageDraw.Draw(card)
        c.rectangle([12, 12, W + 12, H + 12], fill=PINK); c.rectangle([0, 0, W, H], fill=INK)
        c.text(((W - w1) / 2 - b1[0], 22 - b1[1]), "FOLLOW", font=f1, fill=YEL)
        c.text(((W - w2) / 2 - b2[0], 22 + 96 + 14 - b2[1]), f"FOR MORE {name}", font=f2, fill=CREAM)
        w3, h3, b3 = tw(c, "STREAM UNFILTERED", f3)
        c.text(((W - w3) / 2 - b3[0], H - 40 - b3[1]), "STREAM UNFILTERED", font=f3, fill=(241, 233, 216, 170))
        return card.rotate(2, resample=Image.BICUBIC, expand=True)
    if style == "pill":
        f1 = ImageFont.truetype(MONT, 54)
        d = ImageDraw.Draw(Image.new("RGBA", (10, 10)))
        s = f"Follow for more {name}"; w, h, b = tw(d, s, f1)
        W, H = w + 120, 110
        im = Image.new("RGBA", (W + 20, H + 20), (0, 0, 0, 0))
        sh = Image.new("RGBA", im.size, (0, 0, 0, 0)); ImageDraw.Draw(sh).rounded_rectangle([10, 16, W + 10, H + 16], H // 2, fill=(0, 0, 0, 110))
        im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(6)))
        c = ImageDraw.Draw(im); c.rounded_rectangle([10, 10, W + 10, H + 10], H // 2, fill=(255, 255, 255, 255))
        c.ellipse([34, 10 + H / 2 - 13, 60, 10 + H / 2 + 13], fill=PINK)
        c.text((80 - b[0], 10 + (H - h) / 2 - b[1]), s, font=f1, fill=INK)
        return im
    if style == "tag":
        f1 = ImageFont.truetype(ANTON, 78)
        d = ImageDraw.Draw(Image.new("RGBA", (10, 10)))
        s = f"FOLLOW FOR MORE {name}"; w, h, b = tw(d, s, f1)
        W, H = w + 70, h + 44
        im = Image.new("RGBA", (W + 14, H + 14), (0, 0, 0, 0)); c = ImageDraw.Draw(im)
        c.rectangle([10, 10, W + 10, H + 10], fill=INK); c.rectangle([0, 0, W, H], fill=YEL)
        c.text(((W - w) / 2 - b[0], (H - h) / 2 - b[1]), s, font=f1, fill=INK)
        return im.rotate(-1.5, resample=Image.BICUBIC, expand=True)
    raise SystemExit("style must be sticker, pill or tag")


def fit(im, maxw=900):
    if im.width > maxw:
        im = im.resize((maxw, round(im.height * maxw / im.width)), Image.LANCZOS)
    return im


def probe(p):
    o = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=codec_type,r_frame_rate",
                        "-of", "default=nw=1", p], capture_output=True, text=True).stdout
    dur = float([l for l in o.splitlines() if l.startswith("duration=")][0].split("=")[1])
    fr = [l.split("=")[1] for l in o.splitlines() if l.startswith("r_frame_rate=") and l != "r_frame_rate=0/0"][0]
    n, d = fr.split("/"); return dur, float(n) / float(d), "codec_type=audio" in o


def apply(style, name, src, dst, start=None, mode="none", ext=1.5, y=0.2, sound=True, static_db=-18.0, sting=1, hit=0.40):
    """mode none: banner from `start` to the end. clone: hold the last frame so the banner gets `ext` s.
    static: cut at `start` (where the closing static or the end is) and append `ext` s of synthesized TV static
    (same look as render_clip's), banner over it; the static sound plays 0.35 s then drops under the banner."""
    if os.path.exists(dst):
        raise SystemExit(f"{dst} exists; exports never overwrite, bump the version")
    total, fps, has_a = probe(src)
    t0 = total - 1.6 if start is None else float(start)
    if mode == "static": end = t0 + ext
    elif mode == "clone": end = max(total, t0 + ext)
    else: end = total
    dur = end - t0
    base = fit(banner(style, name))
    tmp = tempfile.mkdtemp()
    n = int(round(dur * fps))
    for i in range(n):
        t = i / fps
        if t < 0.22:
            k = t / 0.22; s = 1.08 * (1 - (1 - k) ** 3) if k < 0.75 else 1.08 - 0.08 * (k - 0.75) / 0.25
        else:
            s = 1.0
        a = 1.0 if t < dur - 0.18 else max(0.0, (dur - t) / 0.18)
        s = max(s, 0.02)
        im = base.resize((max(1, round(base.width * s)), max(1, round(base.height * s))), Image.LANCZOS)
        if a < 1: im.putalpha(im.getchannel("A").point(lambda v: int(v * a)))
        fr = Image.new("RGBA", (1080, 1920), (0, 0, 0, 0))
        fr.alpha_composite(im, (round(540 - im.width / 2), round(y * 1920 - im.height / 2)))
        fr.save(os.path.join(tmp, f"f{i:04d}.png"))
    cmd = ["ffmpeg", "-v", "error", "-i", src, "-framerate", f"{fps:.6f}", "-i", os.path.join(tmp, "f%04d.png")]
    W, H = 1080, 1920
    if mode == "static":
        g = 10 ** (static_db / 20) / 0.2  # anoisesrc white at a=0.2 is about -14 dBFS RMS before filtering
        cmd += ["-f", "lavfi", "-i", f"color=c=gray:s={W}x{H}:r={fps:.6f}:d={ext:.4f}",
                "-f", "lavfi", "-i", f"anoisesrc=d={ext:.4f}:c=white:a=0.2:r=48000,highpass=f=250,lowpass=f=7000,"
                f"volume={g:.4f},volume='if(lt(t,0.35),1,max(0.06,1-(t-0.35)/0.3))':eval=frame,afade=t=out:st={ext-0.08:.4f}:d=0.08,"
                "aformat=channel_layouts=stereo:sample_rates=48000"]
        fc = (f"[0:v]trim=0:{t0:.4f},setpts=PTS-STARTPTS[mv];[2:v]noise=alls=100:allf=t+u,hue=s=0,eq=contrast=1.4,"
              f"format=yuv420p,setsar=1[sv];[mv][sv]concat=n=2:v=1:a=0[vv];"
              f"[0:a]atrim=0:{t0:.4f},asetpts=PTS-STARTPTS,aformat=channel_layouts=stereo:sample_rates=48000[ma];"
              f"[ma][3:a]concat=n=2:v=0:a=1[aa]")
        pin = 4
    elif mode == "clone":
        pad = max(0.0, end - total)
        fc = f"[0:v]tpad=stop_mode=clone:stop_duration={pad:.4f}[vv];[0:a]apad=pad_dur={pad:.4f},aformat=channel_layouts=stereo:sample_rates=48000[aa]"
        pin = 2
    else:
        fc = "[0:v]null[vv];[0:a]aformat=channel_layouts=stereo:sample_rates=48000[aa]"
        pin = 2
    fc += f";[1:v]setpts=PTS+{t0:.4f}/TB[b];[vv][b]overlay=0:0:eof_action=pass,format=yuv420p[v]"
    if sound:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import banner_sting
        args, sfc = banner_sting.inputs_and_filter(t0, sting, pin, hit=hit)
        cmd += args
        fc += f";{sfc};[aa][sting]amix=inputs=2:duration=first:normalize=0,aresample=192000,alimiter=limit=0.7:attack=0.3:release=80:level=false,aresample=48000,afade=t=in:d=0.03[a]"
    else:
        fc += ";[aa]aresample=192000,alimiter=limit=0.7:attack=0.3:release=80:level=false,aresample=48000,afade=t=in:d=0.03[a]"
    cmd += ["-filter_complex", fc, "-map", "[v]", "-map", "[a]", "-c:a", "aac", "-b:a", "256k",
            "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-r", f"{fps:.6f}", "-t", f"{end:.4f}",
            "-movflags", "+faststart", dst]
    subprocess.run(cmd, check=True)
    return t0, end


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a or a[0] not in ("png", "apply"):
        raise SystemExit(__doc__)
    if a[0] == "png":
        fit(banner(a[1], a[2])).save(a[3]); print(a[3])
    else:
        opt = lambda k, d: float(a[a.index(k) + 1]) if k in a else d
        mode = a[a.index("--mode") + 1] if "--mode" in a else "none"
        t0, end = apply(a[1], a[2], a[3], a[4], start=opt("--start", None), mode=mode, ext=opt("--ext", 1.5),
                        y=opt("--y", 0.2), sound="--no-sound" not in a, static_db=opt("--static-db", -18.0),
                        sting=int(opt("--sting", 1)), hit=opt("--hit", 0.40))
        print(f"banner {a[1]} {t0:.2f}-{end:.2f}s ({mode}) -> {a[4]}")
