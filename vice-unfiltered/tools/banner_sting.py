#!/usr/bin/env python3
"""Follow-banner sting (Stream Unfiltered, owner rule 2026-12-12).

When the "Follow for more <name>" banner pops in, three short sounds play in order:
a swoosh as the pill flies in, a mouse click (the follow button being pressed), then a glass ding.
Variants rotate the swoosh and click so a batch doesn't sound identical; the glass ding is in every one.

Usage (add the sting to a finished clip; picture is copied untouched, audio re-encoded once):
  python3 -I tools/banner_sting.py <in.mp4> <out.mp4> --at <banner start s> [--variant 1|2|3] [--gain 0]
        [--hit 0.40]   (click time after the banner start; the ding follows 0.12 s later)
`--at` is the first frame of the banner's pop-in (follow_banner's --start). tools/follow_banner.py uses
the same sting for new banners (variant via --sting N, or --no-sound for none).

Sounds: assets/USER_ADDED/sfx/banner_sting/ (SFX Kit by Wyzowl, CC0 1.0: free for commercial use, no credit).
The source file is never overwritten.
"""
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = os.path.join(ROOT, "assets", "USER_ADDED", "sfx", "banner_sting")

# (file, offset from the banner start in s, gain dB). The swoosh's offset puts its loudest point on the
# fast first part of the 0.22 s pop-in; the click ("hit", default 0.40 s, once the pill has settled) and the
# ding right after it. Where speech carries on under the banner, move the hit into a pause (--hit) so the
# click and ding never sit on a word.
VARIANTS = {
    1: [("whoosh-fast-medium.flac", -0.045, 0.0), ("click-mouse-medium.flac", "hit", 6.0),
        ("foley-glass-touch.flac", "hit+0.12", 5.0)],
    2: [("swish-medium.flac", -0.025, 0.0), ("click-mouse-firm.flac", "hit", 4.0),
        ("foley-glass-touch.flac", "hit+0.12", 5.0)],
    3: [("zip-in-medium.flac", -0.115, -1.0), ("click-mouse-medium.flac", "hit", 6.0),
        ("foley-glass-touch.flac", "hit+0.12", 5.0), ("tone-ding-high.flac", "hit+0.13", -6.0)],
}


def inputs_and_filter(t0, variant=1, first_index=1, gain=0.0, label="sting", hit=0.40):
    """ffmpeg input args plus a filter_complex chunk that outputs [label]: the sting placed at t0 (stereo 48 kHz)."""
    parts = VARIANTS[int(variant)]
    args, chains, labels = [], [], []
    for k, (f, off, g) in enumerate(parts):
        if isinstance(off, str):
            off = hit + (float(off[4:]) if off.startswith("hit+") else 0.0)
        p = os.path.join(D, f)
        if not os.path.exists(p):
            raise SystemExit(f"missing sting sound {p}")
        args += ["-i", p]
        ms = max(0, int(round((t0 + off) * 1000)))
        chains.append(f"[{first_index + k}:a]aformat=channel_layouts=stereo:sample_rates=48000,"
                      f"volume={g + gain:.1f}dB,adelay={ms}|{ms}[s{k}]")
        labels.append(f"[s{k}]")
    chains.append(f"{''.join(labels)}amix=inputs={len(labels)}:duration=longest:normalize=0[{label}]")
    return args, ";".join(chains)


def apply(src, dst, t0, variant=1, gain=0.0, hit=0.40):
    if os.path.exists(dst):
        raise SystemExit(f"{dst} exists; exports never overwrite, bump the version")
    args, fc = inputs_and_filter(t0, variant, 1, gain, hit=hit)
    fc += (";[0:a]aformat=channel_layouts=stereo:sample_rates=48000[o];"
           "[o][sting]amix=inputs=2:duration=first:normalize=0,aresample=192000,"
           "alimiter=limit=0.79:attack=0.3:release=80:level=false,aresample=48000[a]")
    subprocess.run(["ffmpeg", "-hide_banner", "-v", "error", "-i", src, *args, "-filter_complex", fc,
                    "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k",
                    "-movflags", "+faststart", dst], check=True)


if __name__ == "__main__":
    a = sys.argv[1:]
    if len(a) < 2 or "--at" not in a:
        raise SystemExit(__doc__)
    opt = lambda k, d: float(a[a.index(k) + 1]) if k in a else d
    apply(a[0], a[1], opt("--at", 0), int(opt("--variant", 1)), opt("--gain", 0.0), opt("--hit", 0.40))
    print(f"{a[1]}: banner sting v{int(opt('--variant', 1))} at {opt('--at', 0):.3f}s")
