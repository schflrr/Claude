"""Make the studio/phone upload copy of a finished export, as sharp as the size limit allows.

    python3 -I tools/upload_copy.py <master.mp4> <out_upload.mp4> [--max-mb 60] [--cap-kbps 20000]

Default (owner, 2026-12-10, "full and HD quality"): up to 60 MB and 20 Mbps, for the Railway studio, whose downloads go
through the browser's own downloader (no 16 MiB save-prompt limit). Short clips come out near master quality.
For the Claude artifact studio only, pass --max-mb 14.6 --cap-kbps 16000 (its save prompt fails over 16 MiB).

The video bitrate is chosen to fill the size limit (minus audio and container overhead), capped at
--cap-kbps, instead of a fixed 4000k. Short clips therefore get 8-16 Mbps instead of 4.
Two-pass libx264 (preset slow, high profile), faststart. AAC audio from the master is copied untouched (a second
AAC encode raised true peak by up to ~3 dB on limited masters); other audio is encoded to AAC 192k. Runs in a temp dir so the
pass logs never land in the project. If the result is still over the limit, it retries 6% lower.
"""
import os, subprocess, sys, tempfile


def dur(p):
    return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p],
                                capture_output=True, text=True, check=True).stdout)


def main():
    a = sys.argv[1:]
    def opt(k, d):
        return float(a[a.index(k) + 1]) if k in a else d
    src, out = os.path.abspath(a[0]), os.path.abspath(a[1])
    assert not os.path.exists(out), f'{out} exists (never overwrite; bump the version)'
    max_mb, cap = opt('--max-mb', 60), opt('--cap-kbps', 20000)
    d = dur(src)
    pr = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=codec_name,bit_rate',
                         '-of', 'csv=p=0', src], capture_output=True, text=True).stdout.strip().split(',')
    copy_audio = pr[0] == 'aac'
    akbps = (int(pr[1]) // 1000 + 8) if copy_audio and len(pr) > 1 and pr[1].isdigit() else 192
    acodec = ['-c:a', 'copy'] if copy_audio else ['-c:a', 'aac', '-b:a', '192k']
    kbps = min(cap, (max_mb * 8e6 * 0.97 / d) / 1000 - akbps)
    with tempfile.TemporaryDirectory() as t:
        for _ in range(6):
            v = f'{int(kbps)}k'
            base = ['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', src, '-c:v', 'libx264', '-preset', 'slow',
                    '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-b:v', v, '-maxrate', f'{int(kbps * 1.5)}k',
                    '-bufsize', f'{int(kbps * 2)}k', '-passlogfile', os.path.join(t, 'p')]
            subprocess.run(base + ['-pass', '1', '-an', '-f', 'mp4', os.devnull], check=True, cwd=t)
            tmp = os.path.join(t, 'o.mp4')
            subprocess.run(base + ['-pass', '2', *acodec, '-movflags', '+faststart', tmp],
                           check=True, cwd=t)
            mb = os.path.getsize(tmp) / 1e6
            if mb < max_mb + 0.3:
                os.replace(tmp, out) if os.path.dirname(tmp) == os.path.dirname(out) else subprocess.run(['cp', tmp, out], check=True)
                print(f'{out}: {mb:.1f} MB, video {v}, {d:.1f} s')
                return
            kbps *= 0.94
    sys.exit('could not get under the size limit')


if __name__ == '__main__':
    main()
