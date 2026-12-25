"""Hubble/Spitzer imagery -> nebula relief, galaxy disc maps, galaxy sprite atlas.
usage: prep_deep.py <raw2_dir> <assets_dir> [orion|mw|atlas ...]"""
import sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
Image.MAX_IMAGE_PIXELS = None
RAW, OUT = sys.argv[1:3]; WHAT = sys.argv[3:] or ['orion', 'mw', 'atlas']
def load(n, size, box=None):
    im = Image.open(f'{RAW}/{n}.jpg'); im.draft('RGB', (size[0]*2, size[1]*2)) if not box else None
    im = im.convert('RGB'); im = im.crop(box) if box else im
    return np.asarray(im.resize(size, Image.LANCZOS)).astype(np.float32)/255
lin = lambda a: np.where(a <= .04045, a/12.92, ((a+.055)/1.055)**2.4)
enc = lambda a: np.where(a <= .0031308, a*12.92, 1.055*np.clip(a, 1e-9, None)**(1/2.4)-.055)
def save(a, n, q=90, sub=0): Image.fromarray((np.clip(a, 0, 1)*255+.5).astype(np.uint8)).save(f'{OUT}/{n}', quality=q, subsampling=sub, optimize=True); print(n, a.shape)
G = lambda a, s: nd.gaussian_filter(a, (s, s, 0) if a.ndim == 3 else s)
lum = lambda a: a @ np.array([.3, .59, .11], np.float32)
def inpaint(a, mask):                                     # push-pull: coarse fill refined by finer valid data
    w = 1-mask; out = None
    for s in (96, 48, 24, 12, 6, 3):
        ws = G(w, s); f = G(a*w[..., None], s)/np.maximum(ws, 1e-3)[..., None]; v = np.clip((ws-.04)*5, 0, 1)[..., None]
        out = f if out is None else out*(1-v)+f*v
    k = np.clip(G(mask, 1.2)*2.2, 0, 1)[..., None]
    return a*(1-k)+out*k
def rng(seed): return np.random.default_rng(seed)
def fbm(n, base, octs, seed, ridged=False, stretch=(1, 1)):
    r = rng(seed); o = np.zeros((n, n), np.float32); a = 1; t = 0
    for i in range(octs):
        f = base*2**i; g = r.standard_normal((min(n, int(f*stretch[0])+4), min(n, int(f*stretch[1])+4))).astype(np.float32)
        z = nd.zoom(g, (n/(g.shape[0]-3), n/(g.shape[1]-3)), order=3)[:n, :n]
        o += a*((1-np.abs(z)*1.3) if ridged else z); t += a; a *= .55
    return o/t

if 'orion' in WHAT:
    N = 4096; a = load('heic0601a', (N, N)); L = lum(a)
    hp = L-nd.median_filter(nd.zoom(L, .25, order=1), 9).repeat(4, 0).repeat(4, 1)[:N, :N]
    pk = (nd.maximum_filter(L, 13) == L) & (hp > .17)
    ys, xs = np.nonzero(pk); print('star candidates', len(ys))
    mask = np.zeros((N, N), np.float32); stars = []; yy, xx = np.mgrid[-160:161, -160:161]
    for y, x in zip(ys, xs):
        c = L[max(y-60, 0):y+61, max(x-60, 0):x+61]; bg = np.median(c)
        # radius where the profile falls to the background
        r = 2
        while r < 150 and np.mean([L[min(max(int(y+r*np.sin(t)), 0), N-1), min(max(int(x+r*np.cos(t)), 0), N-1)] for t in np.arange(8)*np.pi/4+.39])-bg > .035: r += 2
        if r > 60: r = 60
        R = r*1.35+3; y0, y1, x0, x1 = max(y-160, 0), min(y+161, N), max(x-160, 0), min(x+161, N)
        sy, sx = yy[y0-y+160:y1-y+160, x0-x+160:x1-x+160], xx[y0-y+160:y1-y+160, x0-x+160:x1-x+160]
        d = np.hypot(sx, sy); m = d < R
        if r > 9: m |= ((np.abs(sx) < 3+r*.12) | (np.abs(sy) < 3+r*.12)) & (d < r*5)
        mask[y0:y1, x0:x1] = np.maximum(mask[y0:y1, x0:x1], m)
        col = lin(a[max(y-2, 0):y+3, max(x-2, 0):x+3]).reshape(-1, 3).mean(0) if r < 6 else lin(a[max(y-r, 0):y+r+1, max(x-r, 0):x+r+1]).reshape(-1, 3).mean(0)
        stars.append((x/N, y/N, (r/6)**2*(hp[y, x]+.1), *(col/max(col.max(), 1e-3))))
    print('masked', mask.mean()); b = inpaint(a, nd.maximum_filter(mask, 3))
    lo = b-G(b, 1.2); lo *= (1-np.clip(G(mask, 2)*3, 0, 1))[..., None]; b = G(b, .6)+lo*.5
    b = nd.zoom(b, (.5, .5, 1), order=1); n = 2048
    # relief: concave ionised wall, dust nearer the viewer, band-passed luminance for texture
    Lb = lum(b); y, x = np.mgrid[0:n, 0:n]/n; cx, cy = .455, .44
    r2 = ((x-cx)/.5)**2+((y-cy)/.52)**2
    z = -.30+.42*np.clip(r2, 0, 1.6)**.8
    z += .75*np.clip(.16-G(Lb, 26), 0, 1)*np.exp(-r2*2.2)+(G(Lb, 10)-G(Lb, 60))*.34+(G(Lb, 3)-G(Lb, 12))*.10
    z = G(z, 3); print('relief', z.min(), z.max())
    save(b, 'orion_color.jpg', 90, 2); save(np.repeat(((G(z, 24)+.5)/1.2)[::4, ::4, None], 3, 2), 'orion_depth.jpg', 95)
    # one star per light source: drop plateau repeats and anything lying on a brighter star's diffraction spikes
    keep = np.zeros((0, 3))
    out = []
    for q in sorted(stars, key=lambda s: -s[2]):
        if len(out) >= 1800: break
        if len(keep):
            dx, dy = np.abs(keep[:, 0]-q[0]), np.abs(keep[:, 1]-q[1]); ex = .0035+.0011*np.sqrt(keep[:, 2])
            if ((np.hypot(dx, dy) < ex) | ((np.minimum(dx, dy) < .0016) & (np.maximum(dx, dy) < ex*5))).any(): continue
        out.append(q); keep = np.vstack([keep, [q[0], q[1], q[2]]])
    s = np.array(out, np.float32); s.tofile(f'{OUT}/orion_stars.bin'); print('stars', s.shape, s[:4])

if 'mw' in WHAT:
    n = 2048; src = Image.open(f'{RAW}/mw_hurt.jpg'); print('hurt', src.size)
    a = lin(load('mw_hurt', (n, n))); L = lum(a)
    y, x = (np.mgrid[0:n, 0:n]+.5)/n*2-1; r = np.hypot(x, y); th = np.arctan2(y, x)
    arm = G(L, 7); trend = G(L, 70); con = np.clip((arm-trend)/(trend+.02), -1, 2)
    # dust sits on the inner (concave, leading) edge of each arm: shift arms inward and take the ridge
    lr = np.log(np.maximum(r, .02))
    def sample(f, rr, tt): return nd.map_coordinates(f, [((rr*np.sin(tt))+1)*n/2-.5, ((rr*np.cos(tt))+1)*n/2-.5], order=1, mode='constant')
    inner = sample(con, r*1.055+.006, th); lane = np.clip(inner*1.2-con*.35, 0, 1.2)
    # turbulence sheared along log-spirals (pitch ~ 13 deg) -> feathers and spurs
    u = th/(2*np.pi)*3; def_w = fbm(n, 6, 5, 11)*.5
    def spiral(base, seed, sh, ridged=True):
        t = fbm(1024, base, 5, seed, ridged); k = sh
        U = ((th+k*lr)/(2*np.pi)*1024*2+def_w*70) % 1023; V = ((lr*1.0+4)*230+def_w*40) % 1023
        return nd.map_coordinates(t, [V, U], order=1, mode='wrap')
    s1, s2 = spiral(7, 3, 4.3), spiral(18, 5, 3.2); fil = np.clip(s1*.6+s2*.55-.20, 0, 1)
    fine = fbm(n, 60, 5, 21, True); dust = lane*(.35+1.4*fil)+np.clip(fil-.20, 0, 1)*1.05*np.clip(trend*9, 0, 1)
    dust = np.clip(dust*(.65+.7*np.clip(fine, 0, 1)), 0, 1)*np.clip((r-.10)/.10, 0, 1)*np.clip((.86-r)/.3, 0, 1)
    dust = np.maximum(dust, .5*np.exp(-((np.abs(np.sin(th*1.0+.95+lr*.4))*r)/.012)**2)*np.exp(-((r-.15)/.09)**2))
    # clumpy star clouds, H II regions
    gr = fbm(n, 90, 4, 31); br = 1+(np.clip(1+gr*.55*np.clip(con+.35, 0, 1), .3, 3)-1)*np.clip((r-.24)/.08, 0, 1)
    kn = fbm(n, 150, 3, 41); hii = np.clip(kn-.95, 0, 1)*np.clip(con*1.6, 0, 1.3)*2.4; ob = np.clip(fbm(n, 200, 3, 43)-.85, 0, 1)*np.clip(con*1.5, 0, 1.3)*1.6
    e = a*br[..., None]*(1+np.clip(con, -.4, 1)[..., None]*.55)
    e *= np.array([1.04, .98, .93]); e += (hii*trend*5)[..., None]*np.array([1., .22, .34])+(ob*trend*5)[..., None]*np.array([.55, .75, 1.])
    e *= np.clip((1.-r)/.10, 0, 1)[..., None]; e = np.clip(e, 0, None); e /= np.percentile(lum(e), 99.7)
    out = np.dstack([np.sqrt(np.clip(e/1.6, 0, 1)), np.sqrt(np.clip(dust, 0, 1))])
    save(out[..., :3], 'mw_disc.jpg', 91); save(np.repeat(out[..., 3:], 3, 2), 'mw_dust.jpg', 88, 2)

if 'atlas' in WHAT:
    T = 256; tiles = []
    def window(t):
        yy, xx = (np.mgrid[0:T, 0:T]+.5)/T*2-1; r = np.hypot(xx, yy); return t*np.clip((1-r)/.22, 0, 1)[..., None]**1.2
    def add(t, gain=None):
        t = window(np.clip(t, 0, None)); g = np.percentile(lum(t), 99.6); tiles.append(np.sqrt(np.clip(t/max(g, 1e-4)/1.25, 0, 1)))
    def crop(n, cx, cy, rad, bg=.0, squash=1., rot=0., mask=None):
        im = Image.open(f'{RAW}/{n}.jpg'); W, H = im.size; R = rad*W; t = lin(np.asarray(im.convert('RGB').crop([int(v) for v in (cx*W-R, cy*H-R, cx*W+R, cy*H+R)]).resize((T*2, T*2), Image.LANCZOS)).astype(np.float32)/255)
        t = np.clip(t-bg, 0, None); g = np.linspace(-1, 1, T); X, Y = np.meshgrid(g, g); c, s_ = np.cos(rot), np.sin(rot); U, V = X*c+Y*s_, (-X*s_+Y*c)/squash
        return np.dstack([nd.map_coordinates(nd.gaussian_filter(t[..., i], (.8/squash, .8)), [(V+1)*T-.5, (U+1)*T-.5], order=1, mode='constant') for i in range(3)])
    def disc(name, squash, rot, bulge):
        d = np.asarray(Image.open(f'{OUT}/{name}_disc.jpg').resize((T*2, T*2), Image.LANCZOS)).astype(np.float32)/255; d = d**2; g = np.linspace(-1, 1, T); X, Y = np.meshgrid(g, g); c, s_ = np.cos(rot), np.sin(rot); U, V = X*c+Y*s_, -X*s_+Y*c
        o = np.dstack([nd.map_coordinates(nd.gaussian_filter(d[..., i], (.7/squash, .7)), [(V/squash+1)*T-.5, (U+1)*T-.5], order=1, mode='constant') for i in range(3)])
        b = np.exp(-np.sqrt((U/.05)**2+(V/.05/max(squash, .62))**2)**.8)*bulge; return o/max(squash, .25)**.4+b[..., None]*np.array([1., .80, .55])
    for sq, ro in ((1., 0), (.72, .5), (.45, 2.2), (.24, .9), (.12, 2.6)): add(crop('heic0602a', .4865, .51, .39, .004, sq, ro))
    for sq, ro in ((1., .4), (.66, 1.8), (.36, .3)):
        add(crop('heic0506a', .392, .493, .335, .006, sq, ro))
    for sq, ro in ((.95, .2), (.6, 1.2), (.33, 2.8), (.14, .4)): add(disc('mw', sq, ro, .9))
    for sq, ro in ((.8, .1), (.22, .7), (.4, 2.0), (.12, 1.4)): add(disc('m31', sq, ro, 1.6))
    s1 = crop('opo0328a', .505, .56, .46, .010); add(s1)
    add(crop('heic1107a', .47, .22, .30, .012)); add(crop('heic1107a', .44, .73, .21, .012))
    def seg(name, scale, want, lo, hi, thr):
        im = Image.open(f'{RAW}/{name}.jpg').convert('RGB'); W, H = im.size; a = lin(np.asarray(im.resize((W//scale, H//scale), Image.LANCZOS)).astype(np.float32)/255); L = lum(a)
        bg = nd.zoom(nd.percentile_filter(L[::16, ::16], 25, 25), 16, order=1); bg = np.pad(bg, ((0, max(0, L.shape[0]-bg.shape[0])), (0, max(0, L.shape[1]-bg.shape[1]))), 'edge')[:L.shape[0], :L.shape[1]]
        S = G(L, 1.2)-bg; lab, k = nd.label(S > thr); ob = nd.find_objects(lab); c = []
        for i, o in enumerate(ob):
            hh, ww = o[0].stop-o[0].start, o[1].stop-o[1].start; z = max(hh, ww)
            if z < lo or z > hi or min(hh, ww) < z*.16: continue
            m = lab[o] == i+1; area = m.sum(); fill = area/(hh*ww)
            if fill < .46: continue                                          # diffraction spikes and blends
            pk = L[o].max(); conc = pk/max(L[o][m].mean(), 1e-4)
            if conc > 9 or a[o][..., 0].max()-a[o][..., 1].max() > .35: continue             # stars
            c.append((z, i+1, (o[0].start+o[0].stop)/2, (o[1].start+o[1].stop)/2))
        c.sort(reverse=True); print(name, 'objects', len(c)); c = c[:want*2]; r = rng(3); r.shuffle(c); got = 0
        for z, i, yc, xc in c:
            R = z*1.05; y0, y1, x0, x1 = int(yc-R), int(yc+R), int(xc-R), int(xc+R)
            if y0 < 0 or x0 < 0 or y1 >= L.shape[0] or x1 >= L.shape[1]: continue
            t = a[y0:y1, x0:x1]; lb = lab[y0:y1, x0:x1] == i; w = nd.binary_dilation(nd.binary_fill_holes(lb), iterations=int(z*.10)+1).astype(np.float32); w = np.clip(G(w, z*.075+1)*1.7-.35, 0, 1)
            b = np.percentile(t[~lb].reshape(-1, 3), 45, axis=0) if (~lb).sum() > 50 else 0; t = np.clip(t-b, 0, None)*w[..., None]
            add(nd.zoom(t, (T/t.shape[0], T/t.shape[1], 1), order=1)[:T, :T]); got += 1
            if got >= want: break
    seg('heic0814a', 1, 14, 40, 420, .045); seg('heic1711a', 1, 14, 40, 400, .06); seg('heic0611b', 1, 26, 34, 300, .035)
    print('tiles', len(tiles)); tiles = (tiles+tiles)[:64]
    A = np.vstack([np.hstack(tiles[i*8:i*8+8]) for i in range(8)]); save(A, 'galaxy_atlas.jpg', 90)
    # Ultra Deep Field, star-suppressed, as the lensed source plane
    u = lin(load('heic0611b', (2048, 2048))); u = np.clip(u-np.percentile(u.reshape(-1, 3), 50, axis=0), 0, None); save(np.sqrt(np.clip(u*1.6, 0, 1)), 'hudf.jpg', 88, 2)
