#!/bin/bash
# Assemble the full Blender PL Short (1260 frames, 42 s) with its sound, then QA it.
# Cold open (0-108) and coin beat (408-612) come from their finished previews; every other frame from bout/
# (shot.sh has already filled the ChatGPT plate frames there from the current cut).
cd "$(dirname "$0")"; P=../previews; OUT=$P/pl-shrinking-blender.mp4
rm -rf asm && mkdir asm
ffmpeg -v error -i $P/pl-blender-cold-open.mp4 -start_number 0 -q:v 1 asm/%05d.jpg
ffmpeg -v error -i $P/pl-blender-coin-beat.mp4 -start_number 408 -q:v 1 asm/%05d.jpg
for i in $(seq 108 407) $(seq 612 1259); do f=$(printf %05d $i); [ -s bout/$f.jpg ] || { echo "MISSING $f"; exit 1; }; ln -f bout/$f.jpg asm/$f.jpg; done
[ $(ls asm | wc -l) = 1260 ] || { echo "frame count $(ls asm | wc -l)"; exit 1; }
ffmpeg -v error -y -framerate 30 -i asm/%05d.jpg -i ../pl-short/work/sound.wav -map 0:v -map 1:a \
  -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -af loudnorm=I=-16:TP=-1.6:LRA=11 -ar 48000 -c:a aac -b:a 192k -shortest -movflags +faststart $OUT
echo "== QA $OUT"; ffprobe -v error -show_entries format=duration:stream=width,height,r_frame_rate,nb_frames -of compact $OUT
ffmpeg -nostats -i $OUT -af ebur128=peak=true -f null - 2>&1 | grep -A12 "Summary:" | grep -E "I:|Peak:"
echo "freezes:"; ffmpeg -nostats -i $OUT -vf freezedetect=n=0.001:d=1.0 -map 0:v -f null - 2>&1 | grep -E "freeze_(start|duration)" || echo "  none over 1 s"
python3 - $OUT <<'PY'
import subprocess, sys, numpy as np
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", sys.argv[1], "-vf", "scale=54:96,format=gray", "-f", "rawvideo", "-"], capture_output=True).stdout
y = np.frombuffer(raw, np.uint8).reshape(-1, 96, 54).mean(axis=(1, 2)); d = np.abs(np.diff(y))
flashes = [i for i in range(1, len(y) - 1) if d[i - 1] > 40 and d[i] > 40]   # up-then-down luma spikes (flashing)
print(f"luma: frames={len(y)} max frame-to-frame change={d.max():.1f}/255 at frame {d.argmax() + 1}; flash events={len(flashes)}")
PY
echo ASMDONE
