#!/bin/bash
# Muted rough cut of the long film: three.js frames (every STEP-th frame) -> overlays -> MP4. Safe to rerun.
cd "$(dirname "$0")"; : "${STEP:=3}" "${VW:=960}" "${VH:=540}"; R=rough
mkdir -p $R/raw $R/out
for c in $(seq 0 1500 16500); do VW=$VW VH=$VH STEP=$STEP node page/render.mjs frames $c $((c+1500 > 16500 ? 16500 : c+1500)) $R/raw 2>&1 | grep -E "pageerror|frame" ; done
python3 comp.py $R/raw $R/out
fps=$(python3 -c "print(30/$STEP)")
ls $R/out/*.jpg | awk '{print "file \x27" $0 "\x27"}' | sed "s|$R/out/|out/|" > $R/list.txt
ffmpeg -v error -y -r $fps -f concat -safe 0 -i <(ls $PWD/$R/out/*.jpg | sed "s|^|file '|;s|$|'|") -c:v libx264 -crf 22 -pix_fmt yuv420p -r 30 -movflags +faststart ../previews/pl-long-roughcut.mp4
ls -l ../previews/pl-long-roughcut.mp4; echo ROUGHDONE
