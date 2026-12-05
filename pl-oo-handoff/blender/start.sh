#!/bin/bash
# Relaunch everything after a container restart (idempotent).
cd "$(dirname "$0")"
python3 -c "
from PIL import Image; import glob, os
for p in glob.glob('full/*.png')+glob.glob('render/*.png'):
    try: Image.open(p).load()
    except Exception: os.remove(p); print('removed', p)"
if [ "$(ls render/*.png | wc -l)" -lt 204 ] && ! pgrep -f "build.py exp render" >/dev/null; then SPP=48 RES=0.75 nohup ../bl/bin/python build.py exp render >> render2.log 2>&1 & fi
sleep 2
pgrep -f queue.sh >/dev/null || nohup ./queue.sh >> queue.log 2>&1 &
sleep 1; pgrep -af "build|queue" | cut -c1-80
