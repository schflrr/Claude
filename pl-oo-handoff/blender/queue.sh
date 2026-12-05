#!/bin/bash
# Render the remaining PL shots in Blender, in order; safe to rerun (finished frames are skipped).
# After each shot: overlays (finish.py) and a preview clip (shot.sh) into ../previews.
cd "$(dirname "$0")"; mkdir -p full
: "${SPP:=24}" "${RES:=0.75}"
for r in "108 198 wide" "198 306 c1" "306 408 chair-climb" "612 822 e" "822 1008 rug-drop" "1008 1260 micro-pullback"; do
  set -- $r; echo "shot $1-$2 start $(date -u +%H:%M)"
  SPP=$SPP RES=$RES ../bl/bin/python build2.py exp2 full $1 $2 2>&1 | grep --line-buffered -E "^frame|Traceback|rror:"
  python3 finish.py full $1 $2 && ./shot.sh $1 $2 $3
  echo "shot $1-$2 end $(date -u +%H:%M)"
done
echo ALLDONE
