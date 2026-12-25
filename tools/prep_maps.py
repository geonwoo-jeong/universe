"""Turn raw public imagery into runtime textures.   usage: prep_maps.py <raw_dir> <assets_dir>"""
import sys, numpy as np, OpenEXR
from PIL import Image
from scipy import ndimage as nd
Image.MAX_IMAGE_PIXELS = None
RAW, OUT = sys.argv[1], sys.argv[2]
LZ = Image.LANCZOS
def load(n, mode=None):
    im = Image.open(f'{RAW}/{n}'); return im.convert(mode) if mode else im
def save(im, name, q=88, sub=2):
    im.save(f'{OUT}/{name}', quality=q, subsampling=sub, optimize=True, progressive=False); print(name, im.size, flush=True)

# ---- Earth -------------------------------------------------------------
day = load('bm_jul_21600.jpg', 'RGB')
save(day.resize((8192, 4096), LZ), 'earth_day_8k.jpg', 86)
save(day.resize((4096, 2048), LZ), 'earth_day_4k.jpg', 88)
night = load('bmn_2016_3km.jpg', 'RGB')
n = np.asarray(night.resize((8192, 4096), LZ)).astype(np.float32)
# city lights = what is warmer/brighter than the moonlit base map
def lights(n):
    lum = n[...,0]*.5+n[...,1]*.4+n[...,2]*.1
    warm = np.clip((n[...,0]-n[...,2]*0.92)/60, 0, 1)
    base = np.clip((lum-38)/217, 0, 1)
    return np.clip(np.maximum(base, 0)*np.clip(warm*1.6+(lum>150), 0, 1), 0, 1)**0.8
bath = np.asarray(load('bath.jpg', 'L').resize((8192, 4096), Image.BOX)).astype(np.float32)
elev = np.asarray(load('elev.jpg', 'L').resize((8192, 4096), Image.BOX)).astype(np.float32)
water = np.clip((250-bath)/6, 0, 1)
print('bath land value', np.percentile(bath, [1, 50, 90, 99]), 'elev', np.percentile(elev, [1, 50, 90, 99.9]))
clouds = np.asarray(load('sss_8k_earth_clouds', 'L').resize((8192, 4096), LZ)).astype(np.float32)/255
def packed(a, b, c, size, name, q):
    im = Image.fromarray((np.dstack([a, b, c])*255+.5).astype(np.uint8))
    if im.size != size: im = im.resize(size, LZ)
    save(im, name, q, 0)          # 4:4:4 keeps the packed channels independent
L = lights(n)
for size, tag, q in (((8192, 4096), '8k', 84), ((4096, 2048), '4k', 86)):
    packed(L, clouds, water, size, f'earth_aux_{tag}.jpg', q)
e = elev/255
save(Image.fromarray((np.sqrt(e)*255).astype(np.uint8)).resize((4096, 2048), LZ), 'earth_elev.jpg', 88)
# 500 m/px regional patch, eastern Mediterranean + Nile: lon 8..44E lat 18..54N
x0, x1, y0, y1 = [int(v*240) for v in (8, 44, 90-54, 90-18)]
P = 4096
dp = load('bm_C1.jpg', 'RGB').crop((x0, y0, x1, y1)).resize((P, P), LZ)
np_ = np.asarray(load('bmn_C1.jpg', 'RGB').crop((x0, y0, x1, y1)).resize((P, P), LZ)).astype(np.float32)
save(dp, 'earth_patch_day.jpg', 84)
save(Image.fromarray((lights(np_)*255).astype(np.uint8)), 'earth_patch_night.jpg', 86)
ev = np.asarray(Image.open(f'{RAW}/elev_C1.tif').convert('L').crop((x0//2 if Image.open(f'{RAW}/elev_C1.tif').size[0]<20000 else x0, *(v//(2 if Image.open(f'{RAW}/elev_C1.tif').size[0]<20000 else 1) for v in (y0, x1, y1)))))
save(Image.fromarray((np.sqrt(ev/255.)*255).astype(np.uint8)).resize((2048, 2048), LZ), 'earth_patch_elev.jpg', 88)

# ---- Moon ---------------------------------------------------------------
import subprocess
subprocess.run(['magick', f'{RAW}/moon4k.tif', '-depth', '8', '-resize', '4096x2048', '-quality', '88', f'{OUT}/moon.jpg'], check=True)

# ---- gas giants ----------------------------------------------------------
save(load('sss_8k_jupiter', 'RGB'), 'jupiter.jpg', 90)
save(load('sss_8k_saturn', 'RGB').resize((2048, 1024), LZ), 'saturn.jpg', 92)
save(load('sss_2k_neptune', 'RGB'), 'neptune.jpg', 92)
r = np.asarray(Image.open(f'{RAW}/ring.png').convert('RGBA')).astype(np.float32)[250]
ring = Image.fromarray(np.repeat(r[None].astype(np.uint8), 4, 0), 'RGBA').resize((4096, 4), LZ); ring.save(f'{OUT}/saturn_ring.png'); print('ring', r[::1024])

# ---- sky -----------------------------------------------------------------
with OpenEXR.File(f'{RAW}/mw4k.exr') as f:
    ch = f.channels(); a = ch['RGB'].pixels if 'RGB' in ch else np.dstack([ch[c].pixels for c in 'RGB'])
a = np.nan_to_num(a.astype(np.float32)); print('mw range', a.max(), np.percentile(a, [50, 90, 99, 99.9]))
m = np.percentile(a, 99.95); np.save(f'{RAW}/mw.npy', a)
a = np.sqrt(np.clip(a/m, 0, 1)); save(Image.fromarray((a*255+.5).astype(np.uint8)), 'milkyway.jpg', 90, 0); print('mw scale', m)
