"""N-body particles -> eight projected slabs per box (adaptive-kernel column density) + halo points.
usage: prep_web.py <run_dir> <assets_dir> <name> <slab thickness, fraction of box/8>"""
import sys, numpy as np
from numba import njit, prange
from PIL import Image
from scipy import ndimage as nd
RUN, OUT, NAME, TH = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4])
NG, N, S = 512, 2048, 8
pos = np.load(RUN+'/pos.npy', mmap_mode='r'); rho = np.load(RUN+'/rho.npy'); sm = nd.gaussian_filter(rho, .9, mode='wrap')
@njit(parallel=True, fastmath=True)
def splat(pos, sm, N, S, th):
    out = np.zeros((S, N, N), np.float32); ng = sm.shape[0]; sc = N/ng; sl = ng/S
    for s in prange(S):
        im = out[s]; z0 = (s+.5)*sl
        for p in range(pos.shape[0]):
            z = pos[p, 2]; dz = abs(z-z0)
            if dz > sl*.5*th: continue
            x, y = pos[p, 0], pos[p, 1]; d = sm[int(x) % ng, int(y) % ng, int(z) % ng]
            h = 2*sc*1.15*max(d, .02)**(-1/3)
            h = min(max(h, 1.3), 30.); w = 1-.75*max(dz/(sl*.5*th)-.6, 0)/.4
            cx, cy = x*sc, y*sc; r = int(h)+1; ih = 1/(h*h); nrm = w*3*ih/np.pi
            for i in range(int(cx)-r, int(cx)+r+1):
                for j in range(int(cy)-r, int(cy)+r+1):
                    q = ((i+.5-cx)**2+(j+.5-cy)**2)*ih
                    if q < 1: im[j % N, i % N] += nrm*(1-q)**2
    return out
im = splat(np.asarray(pos), sm, N, S, TH); im /= im.mean((1, 2))[:, None, None]
l = np.log10(np.maximum(im, 1e-3)); lo, hi = np.percentile(l, [2, 99.93]); print(NAME, 'log range', lo, hi, 'pct', np.percentile(l, [10, 50, 90, 99]).round(2))
v = np.clip((l-lo)/(hi-lo), 0, 1)
for s in range(S): Image.fromarray((v[s]*255+.5).astype(np.uint8)).save(f'{OUT}/web_{NAME}{s}.jpg', quality=84, optimize=True)
# halo points: brightest density peaks carry the visible galaxies
rng = np.random.default_rng(7); ii = np.minimum(np.asarray(pos).astype(np.int32), NG-1); d = sm[ii[:, 0], ii[:, 1], ii[:, 2]]
thr = np.percentile(d, 55); w = np.where(d > thr, (d/thr)**-.35, 0); M = 120_000; key = rng.random(len(w))**(1/np.maximum(w, 1e-9)); sel = np.argpartition(-key, M)[:M]; sel = sel[rng.permutation(M)]
b = np.zeros(M, dtype=[('p', '<u2', 3), ('d', 'u1'), ('r', 'u1')]); b['p'] = (np.asarray(pos)[sel]/NG*65536).astype(np.uint32) & 65535
x = np.log10(d[sel]); b['d'] = np.clip((x-np.log10(thr))/(np.percentile(x, 99.7)-np.log10(thr)), 0, 1)*255; b['r'] = rng.integers(0, 256, M); b.tofile(f'{OUT}/web_{NAME}.bin'); print('points', b.nbytes)
