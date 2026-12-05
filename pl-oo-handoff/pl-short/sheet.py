import sys, glob
from PIL import Image
fs = sys.argv[2:]; ims = [Image.open(f).resize((360, 640)) for f in fs]
sh = Image.new("RGB", (360 * len(ims), 640)); [sh.paste(im, (360 * i, 0)) for i, im in enumerate(ims)]; sh.save(sys.argv[1], quality=88)
