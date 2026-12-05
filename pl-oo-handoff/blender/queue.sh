#!/bin/bash
# Render every PL shot in Blender, in order; safe to rerun (finished frames are skipped).
cd "$(dirname "$0")"
while pgrep -f "build.py exp render" >/dev/null; do sleep 30; done
mkdir -p full; cp -n render/*.png full/ 2>/dev/null
for r in "0 108" "108 198" "198 306" "306 408" "612 822" "822 1008" "1008 1260"; do
  set -- $r; echo "shot $1-$2 start $(date -u +%H:%M)"
  SPP=48 RES=0.75 ../bl/bin/python build2.py exp2 full $1 $2 2>&1 | grep --line-buffered -E "^frame|Traceback|rror:"
  echo "shot $1-$2 end $(date -u +%H:%M)"
done
echo ALLDONE
