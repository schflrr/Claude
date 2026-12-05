#!/bin/bash
# Runs on a GPU pod from the job root (the pl-oo-handoff layout): for each 150-frame block, render in Cycles,
# finish at 4K, encode a 5 s segment to seg/BNNN.mp4, then drop the frames. Usage: bash pl-long/blender/job.sh BLOCK...
# Env: SPP, RES, DEVICE (OPTIX), PY (Blender's python, default /bl/bin/python).
cd "$(dirname "$0")/.."; PY=${PY:-/bl/bin/python}; mkdir -p seg png fin
for b in "$@"; do
  case $b in f*) f=${b#f}; KK=10; [ $f -ge 11400 ] && [ $f -lt 14850 ] && KK=10000; K=$KK $PY blender/build.py exp bench 0 16500 $f; continue;; esac   # benchmark: one frame, no finish
  s=$(printf "%03d" $b); [ -s seg/B$s.mp4 ] && continue
  i0=$((b*150)); i1=$(( i0+150 < 16500 ? i0+150 : 16500 ))
  KK=10; [ $b -ge 76 ] && [ $b -le 98 ] && KK=10000   # 6:20-8:15: micro chapters built at 1e4x
  if [ $i0 -lt 16200 ]; then K=$KK $PY blender/build.py exp png $i0 $(( i1 < 16200 ? i1 : 16200 )) || { echo "render failed B$s"; continue; }; fi
  $PY blender/finish.py exp png fin $i0 $i1 || { echo "finish failed B$s"; continue; }
  ffmpeg -y -loglevel error -framerate 30 -start_number $i0 -i fin/%05d.jpg -frames:v $((i1-i0)) -c:v libx264 -preset medium -crf 14 -pix_fmt yuv420p -r 30 seg/.B$s.mp4 && mv seg/.B$s.mp4 seg/B$s.mp4 && echo "segment B$s"
  for i in $(seq $i0 $((i1-1))); do f=$(printf "%05d" $i); rm -f fin/$f.jpg; [ $i -ne 16199 ] && rm -f png/$f.png; done
done
echo JOBDONE
