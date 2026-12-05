#!/bin/bash
# Relaunch after a container restart (idempotent): drop truncated PNGs, restart the queue if it isn't running.
cd "$(dirname "$0")"; mkdir -p full
python3 -c "
from PIL import Image; import glob, os
for p in glob.glob('full/*.png'):
    try: Image.open(p).load()
    except Exception: os.remove(p); print('removed', p)"
pgrep -f queue.sh >/dev/null || nohup ./queue.sh >> queue.log 2>&1 &
sleep 1; pgrep -af "build2|queue" | cut -c1-80
