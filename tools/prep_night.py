# The American night at 500 m a pixel, for the last flight: cut from NASA Black Marble 2016, tile B1.
# python prep_night.py BlackMarble_2016_B1.jpg ../assets/earth_night_west.jpg
import sys, numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
src, out = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGB'); s = im.size[0] / 90
c = im.crop((0, int(36*s), int(36*s), int(72*s))).resize((4096, 4096), Image.LANCZOS); n = np.asarray(c).astype(np.float32)
lum = n[...,0]*.5+n[...,1]*.4+n[...,2]*.1; warm = np.clip((n[...,0]-n[...,2]*.92)/60, 0, 1); base = np.clip((lum-30)/225, 0, 1)
L = np.clip(base*np.clip(warm*1.6+(lum>150), 0, 1), 0, 1)
L = L**.95; Image.fromarray((L*255).astype(np.uint8)).save(out, quality=84, optimize=True)
