#!/bin/bash
# Pull finished 4K segments from one GPU pod into pl-long/seg/ (atomic, checked with ffprobe); terminate the pod when its job is done
# and everything is back. Usage: blender/fetchseg.sh POD_ID TOKEN_FILE
cd "$(dirname "$0")/.."; POD=$1; T=$(cat "$2"); U=https://$POD-8000.proxy.runpod.net; mkdir -p seg
while true; do
  for f in $(curl -s -m 30 -H "X-Token: $T" "$U/list?seg" | python3 -c "import json,sys; print(' '.join(json.load(sys.stdin)))" 2>/dev/null); do
    [ -s seg/$f ] && continue
    curl -s -f -m 600 -H "X-Token: $T" $U/file/seg/$f -o seg/.$f.part && ffprobe -v error seg/.$f.part >/dev/null 2>&1 && mv seg/.$f.part seg/$f && echo "got $f"
  done
  st=$(curl -s -m 30 -H "X-Token: $T" $U/status | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['render'], d.get('segments'))" 2>/dev/null)
  echo "$(date -u +%H:%M) $POD: $st"
  case "$st" in done*) left=$(curl -s -m 30 -H "X-Token: $T" "$U/list?seg" | python3 -c "import json,sys,os; print(sum(1 for f in json.load(sys.stdin) if not os.path.exists('seg/'+f)))"); [ "$left" = 0 ] && break;; esac
  sleep 60
done
curl -s -m 60 https://api.runpod.io/graphql -H 'Content-Type: application/json' -d "{\"query\":\"mutation { podTerminate(input: {podId: \\\"$POD\\\"}) }\"}"; echo; echo "FETCHDONE $POD"
