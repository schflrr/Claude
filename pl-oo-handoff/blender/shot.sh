#!/bin/bash
# shot.sh i0 i1 name: encode finished bout frames of one shot with the Short's audio (+ side-by-side), into review/previews
cd "$(dirname "$0")"; i0=$1; i1=$2; name=$3; O=../previews; A=$O/pl-shrinking-preview.mp4
rm -rf sh now && mkdir sh now
# the current (three.js) cut, for the side-by-side
ffmpeg -v error -ss $(python3 -c "print($i0/30)") -i $A -frames:v $(($i1-$i0)) -start_number $i0 now/%05d.jpg
python3 - "$i0" "$i1" <<'PY'
import sys, os
from PIL import Image, ImageDraw, ImageFont
i0, i1 = int(sys.argv[1]), int(sys.argv[2]); F = "now"
fd = "../fonts/"; font = ImageFont.truetype(fd + [f for f in os.listdir(fd) if f.endswith(".ttf")][0], 40)
for n, i in enumerate(range(i0, i1)):
    old = Image.open(f"{F}/{i:05d}.jpg"); b = f"bout/{i:05d}.jpg"
    if not os.path.exists(b): old.save(b, quality=95)   # ChatGPT plate frames: same as the current cut
    new = Image.open(b)
    W = Image.new("RGB", (1920, 1080), (14, 15, 18)); W.paste(old.resize((607, 1080)), (220, 0)); W.paste(new.resize((607, 1080)), (1093, 0)); d = ImageDraw.Draw(W)
    for x, t in [(220, "NOW"), (1093, "BLENDER")]: d.text((x + 303, 1040), t, font=font, fill=(255, 255, 255), anchor="mb", stroke_width=3, stroke_fill=(0, 0, 0))
    W.save(f"sh/s{n:04d}.jpg", quality=90); os.link(f"bout/{i:05d}.jpg", f"sh/n{n:04d}.jpg")
PY
ss=$(python3 -c "print($i0/30)"); du=$(python3 -c "print(($i1-$i0)/30)")
ffmpeg -v error -y -framerate 30 -i sh/n%04d.jpg -ss $ss -t $du -i $A -map 0:v -map 1:a -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest -movflags +faststart $O/pl-blender-$name.mp4
ffmpeg -v error -y -framerate 30 -i sh/s%04d.jpg -ss $ss -t $du -i $A -map 0:v -map 1:a -c:v libx264 -crf 18 -pix_fmt yuv420p -c:a aac -b:a 160k -shortest -movflags +faststart $O/pl-blender-vs-now-$name.mp4
ls -l $O/pl-blender-$name.mp4 $O/pl-blender-vs-now-$name.mp4
