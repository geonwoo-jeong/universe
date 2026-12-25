"""Andromeda's disc, seen face-on: rings at their known radii and a realistic arm pitch and light profile; the individual
star clouds and dust filaments are generated element by element.  usage: prep_m31.py <assets_dir>"""
import sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
OUT = sys.argv[1]; N = 2048; KPC = 23.3; R = np.random.default_rng(31)                   # map half-width = 76,000 light-years
def save(a, n, q): Image.fromarray((np.clip(a, 0, 1)*255+.5).astype(np.uint8)).save(f'{OUT}/{n}', quality=q, subsampling=0, optimize=True); print(n, a.shape)
G = lambda a, s: nd.gaussian_filter(a, s)
def splat(x, y, w):                                                                      # bilinear deposit; x, y in map units -1..1
    u, v = (x*.5+.5)*N-.5, (y*.5+.5)*N-.5; i, j = np.floor(u).astype(int), np.floor(v).astype(int); fu, fv = u-i, v-j; o = np.zeros(N*N)
    for di, dj, k in ((0, 0, (1-fu)*(1-fv)), (1, 0, fu*(1-fv)), (0, 1, (1-fu)*fv), (1, 1, fu*fv)):
        a, b = i+di, j+dj; ok = (a >= 0) & (a < N) & (b >= 0) & (b < N); o += np.bincount((b*N+a)[ok], (w*k)[ok], N*N)
    return o.reshape(N, N).astype(np.float32)
def fbm(base, octs, seed):
    r = np.random.default_rng(seed); o = np.zeros((N, N), np.float32); a = 1; t = 0
    for i in range(octs):
        f = base*2**i; g = r.standard_normal((min(N, f+4),)*2).astype(np.float32); z = nd.zoom(g, N/(g.shape[0]-3), order=3)[:N, :N]; o += a*z; t += a*a; a *= .58
    return o/np.sqrt(t)
y, x = (np.mgrid[0:N, 0:N]+.5)/N*2-1; r = np.hypot(x, y); kpc = r*KPC
PITCH = np.radians(8.5); K = 1/np.tan(PITCH)
swirl = -1                                                                               # arms trail with the same hand as the previous map
def arm_theta(k, arm): return swirl*K*np.log(k/10.5)+arm*np.pi
def places(n, seed, inner=0.):                                                           # galactocentric radius and angle of n star-forming complexes
    q = np.random.default_rng(seed); kind = q.random(n); k = np.empty(n); th = q.random(n)*2*np.pi
    ring = kind < .26; k[ring] = q.normal(10.5, .75, ring.sum())
    ring2 = (kind >= .26) & (kind < .32); k[ring2] = q.normal(5.6, .45, ring2.sum())
    out = (kind >= .32) & (kind < .40); k[out] = q.normal(14.8, .9, out.sum())
    a = kind >= .40; k[a] = np.clip(q.gamma(6.0, 1.75, a.sum())+1.2, 3.0, 20.5); th[a] = arm_theta(k[a], q.integers(0, 2, a.sum()))+q.normal(0, .20, a.sum())+.35*np.sin(k[a]*1.1)
    k = np.clip(k*(1+.035*np.cos(th*2+.6)+.02*np.cos(th*3+2.)), .6, 22)-inner; return k, th
# young stars: complexes break into associations, associations into clusters
def young(n, seed, blue):
    q = np.random.default_rng(seed); k, th = places(n, seed+1); L = np.exp(q.normal(0, 1.0, n))*np.where(np.abs(k-10.5) < 1.6, 1.5, 1.)*np.exp(-(k-10)/14)
    px, py = k*np.cos(th), k*np.sin(th); t = th+swirl*(np.pi/2-PITCH)*1.; tx, ty = -np.sin(th)*np.cos(PITCH)*-swirl+np.cos(th)*np.sin(PITCH), np.cos(th)*np.cos(PITCH)*-swirl+np.sin(th)*np.sin(PITCH)
    s = np.exp(q.normal(-1.35, .45, n))
    for m, f in ((9, .42), (9, .36), (7, .33)):
        px, py, L, s, tx, ty = (np.repeat(v, m) for v in (px, py, L, s, tx, ty)); a, b = q.normal(0, 1, (2, len(px))); a = a*s*2.1; b = b*s*.62
        px = px+a*tx-b*ty; py = py+a*ty+b*tx; L = L*np.exp(q.normal(0, .8, len(px)))/m; s = s*f
    return px/KPC, py/KPC, L
yx, yy, yl = young(2900, 100, 1); print('stars', len(yx)); raw = splat(yx, yy, yl)
blue = raw*.30+G(raw, 1.1)*1.1+G(raw, 3.2)*1.3+G(raw, 10)*1.1+G(raw, 30)*.9
hx, hy, hl = young(300, 400, 0); keep = R.random(len(hx)) < .10; h0 = splat(hx[keep], hy[keep], hl[keep]**1.5*30); hii = G(h0, .7)*1.0+G(h0, 1.8)*1.2
# dust: filaments walk along the arms, pushed about by a turbulent field, and shed short spurs at steep angles
fx, fy = np.gradient(G(fbm(9, 5, 7), 2)); fm = np.percentile(np.hypot(fx, fy), 90); fx, fy = fx/fm, fy/fm
def walk(n, seed, steps, off, width, spur):
    q = np.random.default_rng(seed); k, th = places(n, seed+1, .55); px, py = k*np.cos(th)/KPC, k*np.sin(th)/KPC; ln = (np.exp(q.normal(0, .55, n))*steps*.45).clip(12, steps); wob = np.zeros(n); A = np.exp(q.normal(0, .6, n))*np.exp(-np.abs(k-9)/8.5)
    X, Y, W = [], [], []; h = 1.6/N
    for i in range(steps):
        th = np.arctan2(py, px); wob = wob*.97+q.normal(0, .10 if spur else .042, n); a = PITCH+off*np.sin(np.pi*min(1, i/40))+wob
        dx, dy = np.sin(th)*swirl*np.cos(a)*-1+np.cos(th)*np.sin(a), -np.cos(th)*swirl*np.cos(a)*-1+np.sin(th)*np.sin(a)
        ii, jj = np.clip(((py*.5+.5)*N).astype(int), 0, N-1), np.clip(((px*.5+.5)*N).astype(int), 0, N-1); dx = dx+fy[ii, jj]*.24; dy = dy-fx[ii, jj]*.24
        px = px+dx*h; py = py+dy*h; w = np.sin(np.pi*np.clip(i/ln, 0, 1))**.8*A*(.45+.55*np.sin(i*.09+wob*6)**2); X.append(px); Y.append(py); W.append(w)
    X, Y, W = map(np.concatenate, (X, Y, W)); m = W > .01; return G(splat(X[m], Y[m], W[m]), width)*width
walks = [walk(210, 11, 900, 0., 3.2, 0), walk(420, 21, 700, 0., 1.5, 0), walk(1500, 31, 300, 0., .85, 0), walk(2200, 41, 110, .42, .95, 1), walk(700, 51, 80, -.3, .9, 1)]
for w in walks: w /= np.percentile(w, 99.0)
clump = np.exp(np.clip(.75*fbm(30, 6, 61), -2.2, 1.2))*(.75+.35*fbm(130, 4, 62)).clip(.15, 2)
dust = (walks[0]*.50+walks[1]*.62+walks[2]*.42+walks[3]*.26+walks[4]*.12+G(walks[0]+walks[1], 9)*.35)*clump; dust *= np.clip(kpc/2.4-.15, .0, 1)*np.clip((21.5-kpc)/6, 0, 1); dust = dust**1.35*.8; dust = dust/(1+.30*dust)
# old stars: smooth, golden inside, pale outside
old = 1.05*np.exp(-kpc/2.1)+.70*np.exp(-kpc/4.7); warm = np.clip((kpc-1.)/10, 0, 1)[..., None]; colr = np.array([1., .77, .50])*(1-warm)+np.array([.86, .88, 1.])*warm
mott = 1+.10*fbm(60, 5, 71)+.05*fbm(300, 2, 72); e = (old*mott)[..., None]*colr
b = blue/np.percentile(blue, 98.5); b = b/(1+.16*b); e += b[..., None]*np.array([.46, .66, 1.])*.23+np.clip(b-.9, 0, 9)[..., None]*np.array([.75, .86, 1.])*.10
e += (hii/np.percentile(hii[hii > 1e-6], 97)).clip(0, 3)[..., None]*np.array([1., .26, .40])*.075
e *= np.exp(-dust[..., None]*np.array([.50, .72, 1.0])*.85); e *= (np.clip((1-r)/.22, 0, 1)**1.3)[..., None]
e /= np.percentile(e@np.array([.3, .59, .11]), 99.3); save(np.sqrt(np.clip(e/1.6, 0, 1)), 'm31_disc.jpg', 90)
Image.fromarray((np.sqrt(np.clip(dust*.62, 0, 1))*255+.5).astype(np.uint8)).save(f'{OUT}/m31_dust.jpg', quality=86, optimize=True)
