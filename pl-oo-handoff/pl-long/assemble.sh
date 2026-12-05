#!/bin/bash
# Final PL long film: join the 110 4K segments (seg/B000-B109), add the mixed sound (work/sound.wav, loudnorm I=-16 TP=-1.6),
# encode to 3840x2160 under 380 MB (about 5 Mbit/s video + 160k AAC), then QA (LUFS, true peak, freeze, size).
# Usage: bash assemble.sh [OUT]
cd "$(dirname "$0")"; OUT=${1:-../previews/pl-long-4k.mp4}; L=work/segs.txt; : > $L
for b in $(seq 0 109); do f=seg/$(printf "B%03d" $b).mp4; [ -s $f ] || { echo "missing $f"; exit 1; }; echo "file '$PWD/$f'" >> $L; done
ffmpeg -y -v error -stats -f concat -safe 0 -i $L -i work/sound.wav -map 0:v -map 1:a \
  -c:v libx264 -preset medium -b:v 5000k -maxrate 7500k -bufsize 10000k -pix_fmt yuv420p -r 30 \
  -af "loudnorm=I=-16:TP=-1.6:LRA=11" -c:a aac -b:a 160k -ar 48000 -movflags +faststart "$OUT" || exit 1
ls -la "$OUT"; python3 -c "import os,sys; s=os.path.getsize('$OUT'); print('size MB', round(s/1e6,1), 'OK' if s<380e6 else 'TOO BIG')"
ffmpeg -nostats -i "$OUT" -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I|Peak):"
ffmpeg -nostats -i "$OUT" -vf "scale=480:-1,freezedetect=n=-60dB:d=3" -an -f null - 2>&1 | grep freeze_ | head
echo ASSEMBLED
