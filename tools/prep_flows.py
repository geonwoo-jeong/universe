"""Peculiar-velocity streamlines from the 2MRS luminosity density (linear theory).
Only sources inside a sphere round Laniakea are used, i.e. the local flow with the outer tidal field
removed, which is how Tully et al. (2014) define the basin.   usage: prep_flows.py <assets_dir>"""
import sys, numpy as np, scipy.fft as sf
from scipy import ndimage as nd
A = sys.argv[1]
g = np.fromfile(A+'/galaxies_2mrs.bin', dtype=[('p', '<f4', 3), ('L', 'u1'), ('T', 'u1'), ('pad', '<u2')])
X = g['p'].astype(float); LK = g['L']/255*4.5+8; d = np.linalg.norm(X, axis=1)
C, RS = np.array([-46., 2., -2.]), 84.
phi = np.interp(d, [0, 20, 60, 100, 150, 200, 240], [1, 1, 1.6, 3.2, 9, 26, 60]); wt = 10**(LK-10.5)*np.minimum(phi, 14)
G, B = 160, 520.; h = B/G
H = np.histogramdd((X/B+.5)*G, bins=G, range=[(0, G)]*3, weights=wt)[0]
c = (np.indices((G,)*3)+.5)*h-B/2; rc = np.sqrt(((c-C[:, None, None, None])**2).sum(0)); win = np.clip((RS-rc)/22, 0, 1)
dl = nd.gaussian_filter(H, 2.5); dl = (dl/dl[rc < RS].mean()-1)*win
k = sf.fftfreq(G); K = np.stack(np.meshgrid(k, k, k, indexing='ij')); k2 = (K**2).sum(0); k2[0, 0, 0] = 1; dk = sf.fftn(dl)
V = np.stack([sf.ifftn(1j*K[i]/k2*dk).real for i in range(3)]); V /= np.sqrt((V[:, rc < 70]**2).sum(0).mean())
samp = lambda P: np.stack([nd.map_coordinates(V[i], ((P/B+.5)*G-.5).T, order=1, mode='nearest') for i in range(3)], 1)
def flow(P, n, ds):
    out = [P.copy()]
    for _ in range(n-1):
        v = samp(P); v /= np.linalg.norm(v, axis=1)[:, None]+.06; v2 = samp(P+v*ds/2); v2 /= np.linalg.norm(v2, axis=1)[:, None]+.06; P = P+v2*ds; out.append(P.copy())
    return np.stack(out, 1)
mw = flow(np.zeros((1, 3)), 400, 1.)[0]; print('Milky Way ->', mw[-1].round(1), mw[::50].round(0).tolist())
rng = np.random.default_rng(4); n = 5200; S = rng.normal(size=(n, 3)); S = C+S/np.linalg.norm(S, axis=1)[:, None]*(rng.random((n, 1))**.36)*118
P = flow(S, 480, .8); end = P[:, -1]; near = np.linalg.norm(end-mw[-1], axis=1) < 26
print('basin fraction', near.mean(), 'basin seeds centre', S[near].mean(0).round(1), 'rms radius', np.sqrt(((S[near]-S[near].mean(0))**2).sum(1).mean()).round(1))
M = 72; keep = np.concatenate([np.nonzero(near)[0][:1050], np.nonzero(~near)[0][:750]]); Q = np.empty((len(keep), M, 3)); 
for i, j in enumerate(keep):
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P[j], axis=0), axis=1))]); L = min(s[-1], 118); u = np.linspace(0, L, M)
    Q[i] = np.stack([np.interp(u, s, P[j][:, a]) for a in range(3)], 1)
o = np.zeros((len(keep), M, 4), '<i2'); o[..., :3] = np.clip(Q*100, -32767, 32767); o[..., 3] = near[keep][:, None]
o.tofile(A+'/flows.bin'); print('flows', o.shape, o.nbytes/1e6, 'MB'); print('attractor', mw[-1])
