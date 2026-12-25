"""2MRS, HYG and WMAP products -> compact runtime binaries.
usage: prep_cosmos.py <raw_dir> <assets_dir>"""
import sys, csv, numpy as np, scipy.fft as sf
from scipy import ndimage as nd
from PIL import Image
RAW, OUT = sys.argv[1:3]
rng = np.random.default_rng(7)

# ---- 2MRS galaxies, Tully (2015) group distances ----------------------------
rows, on = [], False
for ln in open(RAW+'/tully.tsv', encoding='latin1'):
    if ln.startswith('#Table'): on = 'table5' in ln; hdr = None; continue
    if not on or ln.startswith('#') or not ln.strip(): continue
    c = ln.rstrip('\n').split('\t')
    if hdr is None: hdr = c; print(hdr); skip = 2; continue
    if skip: skip -= 1; continue
    rows.append(c)
ix = {n: i for i, n in enumerate(hdr)}
col = lambda n: np.array([float(r[ix[n]]) if r[ix[n]].strip() else np.nan for r in rows])
l, b, T, LK, dist, vc = (col(n) for n in ('SGLON', 'SGLAT', 'MType', 'logLKi', 'Dist', 'Vcmba'))
nm = col('Nmb'); print('galaxies', len(rows), 'dist', np.nanpercentile(dist, [1, 50, 99, 100]), 'L', np.nanpercentile(LK, [1, 50, 99]))
ok = np.isfinite(dist*l*b*LK) & (dist > 0); l, b, T, LK, dist, nm, vc = (a[ok] for a in (l, b, T, LK, dist, nm, vc))
r = dist + rng.normal(0, 1, len(dist))*np.minimum(0.45*np.sqrt(np.maximum(nm-1, 0))*.35, 1.4)
r = np.maximum(r, .3); lr, br = np.radians(l), np.radians(b)
X = np.stack([np.cos(br)*np.cos(lr), np.cos(br)*np.sin(lr), np.sin(br)], 1)*r[:, None]     # supergalactic Mpc
order = np.argsort(-LK); X, LK, T, dist = X[order], LK[order], T[order], dist[order]
out = np.zeros(len(X), dtype=[('p', '<f4', 3), ('L', 'u1'), ('T', 'u1'), ('pad', '<u2')])
out['p'] = X; out['L'] = np.clip((LK-8)/4.5*255, 0, 255); out['T'] = np.clip((np.where(T > 20, 3, T)+5)/15*255, 0, 255)
out['pad'] = rng.integers(0, 65536, len(X)); out.tofile(OUT+'/galaxies_2mrs.bin'); print('2mrs', out.nbytes/1e6, 'MB')

# linear-theory peculiar velocity field from the luminosity density
G, B = 128, 480.0
phi = np.interp(dist, [0, 20, 60, 100, 150, 200, 240], [1, 1, 1.6, 3.2, 9, 26, 60])      # selection-function weight
wt = 10**(LK-10.5)*np.minimum(phi, 14)
g = ((X/B+.5)*G); H = np.histogramdd(g[(np.abs(X) < B/2).all(1)], bins=G, range=[(0, G)]*3, weights=wt[(np.abs(X) < B/2).all(1)])[0]
c = (np.indices((G,)*3)+.5)/G*B-B/2; rad = np.sqrt((c**2).sum(0)); win = np.clip((200-rad)/40, 0, 1)
mean = H[rad < 150].mean(); dl = (H/mean-1)*win; dl = nd.gaussian_filter(dl, 1.5)
k = sf.fftfreq(G); K = np.stack(np.meshgrid(k, k, k, indexing='ij')); k2 = (K**2).sum(0); k2[0,0,0] = 1; dk = sf.fftn(dl)
V = np.stack([sf.ifftn(1j*K[i]/k2*dk).real for i in range(3)])
V *= 1/np.sqrt((V[:, rad < 100]**2).sum(0).mean())
samp = lambda P: np.stack([nd.map_coordinates(V[i], ((P/B+.5)*G-.5).T, order=1, mode='nearest') for i in range(3)], 1)
# seeds on a jittered ball, integrate downstream with RK2
S = rng.normal(size=(60000, 3)); S = S/np.linalg.norm(S, axis=1)[:, None]*(rng.random(60000)[:, None]**(1/3))*150
S = S[:2600]; path = [S]; P = S.copy(); ds = 1.6
for i in range(159):
    v1 = samp(P); v1 /= np.linalg.norm(v1, axis=1)[:, None]+.08; v2 = samp(P+v1*ds*.5); v2 /= np.linalg.norm(v2, axis=1)[:, None]+.08
    P = P+v2*ds; path.append(P.copy())
path = np.stack(path, 1); end = path[:, -1]
# basins: cluster stream end points
from scipy.cluster.hierarchy import fcluster, linkage
lab = fcluster(linkage(end, 'single'), 9, 'distance'); u, n = np.unique(lab, return_counts=True)
top = u[np.argsort(-n)][:8]
for t in top: print('basin', n[u == t][0], end[lab == t].mean(0).round(1))
np.savez(RAW+'/streams.npz', path=path, lab=lab, end=end, V=V)
# which basin does the Milky Way (origin) drain into?
Q = np.zeros((1, 3)); tr = [Q.copy()]
for i in range(400):
    v1 = samp(Q); Q = Q+v1/(np.linalg.norm(v1)+.05)*1.; tr.append(Q.copy())
print('Milky Way flows to', Q.round(1), 'via', np.concatenate(tr)[::60].round(1).tolist())

# ---- stars -------------------------------------------------------------------
rd = csv.DictReader(open(RAW+'/hyg.csv')); R = []
for s in rd:
    if s['id'] == '0': continue
    try: R.append((float(s['ra'])*np.pi/12, np.radians(float(s['dec'])), float(s['mag']), float(s['ci'] or .6), float(s['dist']), float(s['absmag'])))
    except ValueError: pass
R = np.array(R); sky = R[R[:, 2] < 8.2]; sky = sky[np.argsort(sky[:, 2])]
D = np.stack([np.cos(sky[:,1])*np.cos(sky[:,0]), np.cos(sky[:,1])*np.sin(sky[:,0]), np.sin(sky[:,1])], 1)
o = np.zeros(len(sky), dtype=[('d', '<i2', 3), ('m', 'u1'), ('c', 'u1')])
o['d'] = np.round(D*32767); o['m'] = np.clip((sky[:,2]+2)/12*255, 0, 255); o['c'] = np.clip((sky[:,3]+.4)/2.4*255, 0, 255)
o.tofile(OUT+'/stars_sky.bin'); print('sky stars', len(o), o.nbytes/1e3, 'kB')

# ---- CMB: WMAP 9-yr ILC, HEALPix nested nside 512 -> equirect ------------------
raw = open(RAW+'/wmap.fits', 'rb').read(); off = 0
def hdr_at(o):
    h = {}; 
    while True:
        blk = raw[o:o+2880].decode('ascii', 'replace'); o += 2880; done = False
        for i in range(0, 2880, 80):
            cd = blk[i:i+80]
            if cd.startswith('END'): done = True
            if cd[8:9] == '=': h[cd[:8].strip()] = cd[10:].split('/')[0].strip().strip("'").strip()
        if done: return h, o
h0, off = hdr_at(0); h1, off = hdr_at(off); print({k: h1[k] for k in ('NAXIS1', 'NAXIS2', 'ORDERING', 'NSIDE', 'TFORM1', 'TTYPE1') if k in h1})
nside = int(h1['NSIDE']); rb = int(h1['NAXIS1']); nr = int(h1['NAXIS2'])
m = np.frombuffer(raw, np.uint8, rb*nr, off).reshape(nr, rb)[:, :rb]
m = np.frombuffer(m[:, :4].tobytes(), '>f4') if h1['TFORM1'] in ('E', '1E') else np.frombuffer(m[:, :int(h1['TFORM1'][:-1])*4].tobytes(), '>f4')
m = m.astype(np.float32); print('cmb', m.shape, m.std())
def ang2pix_nest(ns, th, ph):
    z = np.cos(th); za = np.abs(z); tt = (ph % (2*np.pi))/(np.pi/2)
    eq = za <= 2/3
    t1 = ns*(.5+tt); t2 = ns*z*.75
    jp = np.floor(t1-t2).astype(np.int64); jm = np.floor(t1+t2).astype(np.int64)
    ifp, ifm = jp//ns, jm//ns
    face = np.where(ifp == ifm, (ifp & 3)+4, np.where(ifp < ifm, ifp & 3, (ifm & 3)+8))
    ix = jm & (ns-1); iy = ns-(jp & (ns-1))-1
    nt = np.minimum(tt.astype(np.int64), 3); tp = tt-nt; tmp = ns*np.sqrt(3*(1-za))
    jp2 = np.minimum((tp*tmp).astype(np.int64), ns-1); jm2 = np.minimum(((1-tp)*tmp).astype(np.int64), ns-1)
    face = np.where(eq, face, np.where(z >= 0, nt, nt+8))
    ix = np.where(eq, ix, np.where(z >= 0, ns-jm2-1, jp2)); iy = np.where(eq, iy, np.where(z >= 0, ns-jp2-1, jm2))
    def spread(v):
        v = v & 0xffff; v = (v | v << 8) & 0x00ff00ff; v = (v | v << 4) & 0x0f0f0f0f; v = (v | v << 2) & 0x33333333; return (v | v << 1) & 0x55555555
    return face*ns*ns+spread(ix)+(spread(iy) << 1)
W, HH = 2048, 1024
th = (np.arange(HH*2)+.5)/(HH*2)*np.pi; ph = (np.arange(W*2)+.5)/(W*2)*2*np.pi
TH, PH = np.meshgrid(th, ph, indexing='ij'); E = m[ang2pix_nest(nside, TH, PH)]
E = E.reshape(HH, 2, W, 2).mean((1, 3)); s = E.std(); print('cmb sigma mK', s)
Image.fromarray((np.clip(E/(4*s)*.5+.5, 0, 1)*255+.5).astype(np.uint8)).save(OUT+'/cmb.jpg', quality=93)

# galactic plane residual: the ILC map keeps a thin foreground stripe on the equator; bridge it from the rows either side
f = OUT+'/cmb.jpg'; a = np.asarray(Image.open(f).convert('L')).astype(float); H, W = a.shape
c = H//2; band = 9; up, dn = a[c-band-6:c-band].mean(0), a[c+band:c+band+6].mean(0); r = np.random.default_rng(1)
g = nd.gaussian_filter(r.standard_normal((H, W)), 3.2, mode='wrap'); g *= a.std()/g.std()
for i in range(-band, band+1):
    t = (i+band)/(2*band); m = nd.gaussian_filter1d(up*(1-t)+dn*t, 3, mode='wrap'); bad = np.exp(-(i/5.)**2)
    a[c+i] = a[c+i]*(1-bad)+bad*((m-128)*.6+128+g[c+i]*.8)
Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(f, quality=93)
