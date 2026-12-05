#!/bin/bash
# Pull finished frames from the GPU pod into full/ (atomic), then terminate the pod once all are back.
# Usage: gpu/fetch.sh POD_ID TOKEN_FILE EXPECTED
cd "$(dirname "$0")/.."; POD=$1; T=$(cat "$2"); N=$3; U=https://$POD-8000.proxy.runpod.net; got=0
while true; do
  for f in $(curl -s -m 30 -H "X-Token: $T" $U/list | python3 -c "import json,sys; print(' '.join(json.load(sys.stdin)))" 2>/dev/null); do
    [ -s full/$f ] && continue
    curl -s -f -m 60 -H "X-Token: $T" $U/file/$f -o full/.$f.part && python3 -c "from PIL import Image; Image.open('full/.$f.part').load()" 2>/dev/null && mv full/.$f.part full/$f && got=$((got+1))
  done
  st=$(curl -s -m 30 -H "X-Token: $T" $U/status | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['render'], d['done'])" 2>/dev/null)
  echo "$(date -u +%H:%M) fetched=$got pod: $st"
  case "$st" in done*) left=$(curl -s -m 30 -H "X-Token: $T" $U/list | python3 -c "import json,sys,os; print(sum(1 for f in json.load(sys.stdin) if not os.path.exists('full/'+f)))"); [ "$left" = 0 ] && break;; esac
  sleep 30
done
curl -s -m 60 https://api.runpod.io/graphql -H 'Content-Type: application/json' -d "{\"query\":\"mutation { podTerminate(input: {podId: \\\"$POD\\\"}) }\"}"; echo; echo FETCHDONE
