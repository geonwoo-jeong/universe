"""The Milky Way meets Andromeda: a self-gravitating N-body run, baked into tracks for src/objects/merger.js.

  python tools/merger.py sim  OUT.npz [halo particles per galaxy]     run the encounter (nested particle-mesh, live halos, bulges and discs)
  python tools/merger.py bake OUT.npz assets/merger.bin               fit, quantise and pack the tracks of the cold disc tracers

Units: kpc, Myr, 1e10 Msun. Axes are the film's world axes, so both discs have their true orientation in space and Andromeda
arrives from where it really stands in our sky. Live matter carries the gravity (dynamical friction comes for free); two polar grids of
massless tracers on cold circular orbits, one per disc, are what the film draws, as Toomre & Toomre did in 1972."""
import sys, time, numpy as np, numba as nb, scipy.fft as sf
from numba import njit, prange
G = 4.4985e-2                                                                  # kpc^3 / (1e10 Msun Myr^2)
KMS = 1.02271e-3                                                               # km/s in kpc/Myr
rng = np.random.default_rng(7)
GAL = np.array([.9677, .252, 0, -.0253, .0971, -.995, -.2507, .9628, .1003]).reshape(3, 3)   # rows: galaxy axes x, y, z in world axes (GAL_ROWS, M31_ROWS in journey.js)
M31 = np.array([.7325, -.6396, .2331, -.6807, -.6918, .2408, .0073, -.3351, -.9422]).reshape(3, 3)
SEP = np.array([-.6620, -.5992, .4502])                                         # Milky Way -> Andromeda today
KLY = .306601
# halo mass & scale, disc mass, scale length & height, bulge mass & scale, disc edge
MODEL = [dict(name='mw', ax=GAL, Mh=100., ah=32., Md=5.2, Rd=2.9, hz=.32, Mb=1.2, ab=.55, R=50 * KLY, map=1.3552),
         dict(name='m31', ax=M31, Mh=130., ah=35., Md=8.0, Rd=5.2, hz=.38, Mb=3.2, ab=.85, R=76 * KLY, map=1.0)]

# ---------------------------------------------------------------- gravity
@njit(parallel=True, fastmath=True, cache=True)
def deposit(x, m, sel, c, h, n, nt):
    g = np.zeros((nt, n, n, n), np.float32); N = len(x); s = (N + nt - 1) // nt
    for t in prange(nt):
        for i in range(t * s, min(N, (t + 1) * s)):
            if not sel[i]: continue
            a = (x[i, 0] - c[0]) / h + n / 2; b = (x[i, 1] - c[1]) / h + n / 2; d = (x[i, 2] - c[2]) / h + n / 2
            ia = int(np.floor(a)); ib = int(np.floor(b)); ic = int(np.floor(d))
            if ia < 0 or ib < 0 or ic < 0 or ia > n - 2 or ib > n - 2 or ic > n - 2: continue
            fa = a - ia; fb = b - ib; fc = d - ic; q = m[i]
            for u in range(2):
                wa = (fa if u else 1 - fa) * q
                for v in range(2):
                    wb = (fb if v else 1 - fb) * wa
                    g[t, ia + u, ib + v, ic] += wb * (1 - fc); g[t, ia + u, ib + v, ic + 1] += wb * fc
    r = np.zeros((n, n, n), np.float32)
    for i in prange(n):
        for t in range(nt): r[i] += g[t, i]
    return r
@njit(parallel=True, fastmath=True, cache=True)
def gradient(p, h):
    n = p.shape[0]; f = np.zeros((n, n, n, 3), np.float32); k = np.float32(-1 / (12 * h))
    for i in prange(2, n - 2):
        for j in range(2, n - 2):
            for l in range(2, n - 2):
                f[i, j, l, 0] = k * (8 * (p[i+1, j, l] - p[i-1, j, l]) - p[i+2, j, l] + p[i-2, j, l])
                f[i, j, l, 1] = k * (8 * (p[i, j+1, l] - p[i, j-1, l]) - p[i, j+2, l] + p[i, j-2, l])
                f[i, j, l, 2] = k * (8 * (p[i, j, l+1] - p[i, j, l-1]) - p[i, j, l+2] + p[i, j, l-2])
    return f
@njit(parallel=True, fastmath=True, cache=True)
def gather(x, sel, c, h, f, a):
    n = f.shape[0]
    for i in prange(len(x)):
        if not sel[i]: continue
        u = min(max((x[i, 0] - c[0]) / h + n / 2, 2), n - 3.01); v = min(max((x[i, 1] - c[1]) / h + n / 2, 2), n - 3.01); w = min(max((x[i, 2] - c[2]) / h + n / 2, 2), n - 3.01)
        ia = int(u); ib = int(v); ic = int(w); fa = u - ia; fb = v - ib; fc = w - ic
        for k in range(3):
            a[i, k] += (((f[ia, ib, ic, k] * (1 - fc) + f[ia, ib, ic+1, k] * fc) * (1 - fb) + (f[ia, ib+1, ic, k] * (1 - fc) + f[ia, ib+1, ic+1, k] * fc) * fb) * (1 - fa)
                      + ((f[ia+1, ib, ic, k] * (1 - fc) + f[ia+1, ib, ic+1, k] * fc) * (1 - fb) + (f[ia+1, ib+1, ic, k] * (1 - fc) + f[ia+1, ib+1, ic+1, k] * fc) * fb) * fa)
class Mesh:
    """isolated potential on an n^3 grid of cell h, softened by eps"""
    def __init__(s, n, h, eps):
        s.n, s.h = n, h; i = np.fft.fftfreq(2 * n, 1 / (2 * n)).astype(np.float32) * h; r2 = i[:, None, None] ** 2 + i[None, :, None] ** 2 + i[None, None, :] ** 2
        s.k = sf.rfftn((-G / np.sqrt(r2 + eps * eps)).astype(np.float32), workers=-1).astype(np.complex64)
    def field(s, x, m, sel, c):
        n = s.n; r = deposit(x, m, sel, c, s.h, n, nb.get_num_threads()); F = sf.rfftn(r, s=(2 * n,) * 3, workers=-1); F *= s.k
        return gradient(sf.irfftn(F, s=(2 * n,) * 3, workers=-1)[:n, :n, :n].copy(), s.h)
class Gravity:
    def __init__(s, coarse=(96, 5.0), fine=(128, .5)): s.C = Mesh(*coarse, coarse[1] * .8); s.F = Mesh(*fine, .45); s.R = fine[0] * fine[1] * .5 - 2.2
    def __call__(s, x, m, cen):
        a = np.zeros_like(x); d = [np.abs(x - c).max(1) < s.R for c in cen]; mid = np.mean(cen, 0).astype(np.float32); on = m > 0
        r = [((x - c) ** 2).sum(1) for c in cen]; own = [d[0] & (~d[1] | (r[0] <= r[1])), d[1] & (~d[0] | (r[1] < r[0]))]
        gather(x, ~(own[0] | own[1]), mid, s.C.h, s.C.field(x, m, on, mid), a)
        for i in range(2):                                                      # near a nucleus: the fine mesh for what is inside it, the coarse one for all the rest
            gather(x, own[i], mid, s.C.h, s.C.field(x, m, on & ~d[i], mid), a); gather(x, own[i], cen[i], s.F.h, s.F.field(x, m, on & d[i], cen[i]), a)
        return a

# ---------------------------------------------------------------- two galaxies in equilibrium
hern = lambda M, a, r: M * r * r / (r + a) ** 2
def cut(r, rc=170.): return np.exp(-(r / rc) ** 2)
def model(P):
    r = np.geomspace(.02, 400, 4000); rho = P['Mh'] * P['ah'] / (2 * np.pi * r * (r + P['ah']) ** 3) * cut(r); shell = 4 * np.pi * r * r * rho
    Mh = np.concatenate([[0], np.cumsum(.5 * (shell[1:] + shell[:-1]) * np.diff(r))]); Mb = hern(P['Mb'], P['ab'], r); Md = P['Md'] * (1 - (1 + r / P['Rd']) * np.exp(-r / P['Rd'])); M = Mh + Mb + Md
    def sig(rho): f = rho * G * M / r ** 2; c = np.cumsum((.5 * (f[1:] + f[:-1]) * np.diff(r))[::-1])[::-1]; return np.sqrt(np.concatenate([c, [c[-1]]]) / np.maximum(rho, 1e-30))
    return r, Mh, Mb, M, sig(rho), sig(P['Mb'] * P['ab'] / (2 * np.pi * r * (r + P['ab']) ** 3) * cut(r, 12.))
def iso(n): u = 2 * rng.random(n) - 1; p = 2 * np.pi * rng.random(n); s = np.sqrt(1 - u * u); return np.stack([s * np.cos(p), s * np.sin(p), u], 1)
def build(P, nh, nd, nbl):
    r, Mh, Mb, M, sh, sb = model(P); X, V, W = [], [], []
    vesc = np.sqrt(2 * G * M / r) * 1.25
    for Mc, sg, n, rmax in ((Mh, sh, nh, 330.), (Mb, sb, nbl, 14.)):
        top = np.interp(rmax, r, Mc); q = np.interp(rng.random(n) * top, Mc, r); v = rng.normal(size=(n, 3)) * np.interp(q, r, sg)[:, None]; l = np.linalg.norm(v, axis=1); lim = .92 * np.interp(q, r, vesc); v *= np.minimum(1, lim / l)[:, None]
        X.append(iso(n) * q[:, None]); V.append(v); W.append(np.full(n, top / n))
    R = np.linspace(0, 12, 4000); q = np.interp(rng.random(nd) * .995, 1 - (1 + R) * np.exp(-R), R) * P['Rd']; ph = 2 * np.pi * rng.random(nd); z = P['hz'] * np.arctanh(np.clip(2 * rng.random(nd) - 1, -.999, .999))
    vc = np.sqrt(G * np.interp(q, r, M) / np.maximum(q, .05)); Sg = P['Md'] / (2 * np.pi * P['Rd'] ** 2) * np.exp(-q / P['Rd']); kap = 1.45 * vc / np.maximum(q, .4)
    sR = np.minimum(1.35 * 3.36 * G * Sg / kap, .45 * vc); sz = np.sqrt(np.pi * G * Sg * P['hz']); drift = np.sqrt(np.maximum(vc ** 2 - sR ** 2 * (2 * q / P['Rd'] - .5), .2 * vc ** 2))
    vR = rng.normal(size=nd) * sR; vt = -(drift + rng.normal(size=nd) * sR * .7)                  # both discs turn clockwise about +z: their arms trail
    X.append(np.stack([q * np.cos(ph), q * np.sin(ph), z], 1)); V.append(np.stack([vR * np.cos(ph) - vt * np.sin(ph), vR * np.sin(ph) + vt * np.cos(ph), rng.normal(size=nd) * sz], 1)); W.append(np.full(nd, P['Md'] / nd))
    tag = np.concatenate([np.full(nh, 0), np.full(nbl, 1), np.full(nd, 2)]); X, V, W = np.concatenate(X), np.concatenate(V), np.concatenate(W); X -= np.average(X, 0, W); V -= np.average(V, 0, W)
    return (X @ P['ax']).astype(np.float32), (V @ P['ax']).astype(np.float32), W.astype(np.float32), tag

NR, NA = 88, 256                                                                    # rings and spokes of each tracer grid
def grid(P):                                                                      # ring radii: finer inside, out to where the map ends
    u = np.arange(NR) / (NR - 1); return .35 + (P['R'] * (1.30 if P['name'] == 'mw' else .985) - .35) * (.62 * u + .38 * u * u)

def centre(x, v, w, c):
    for r in (6., 3., 1.5, 1.0): d = ((x - c) ** 2).sum(1) < r * r; c = np.average(x[d], 0, w[d]) if d.sum() > 60 else c
    d = ((x - c) ** 2).sum(1) < 4; return c.astype(np.float32), np.average(v[d], 0, w[d]) if d.sum() > 20 else None

def sim(out, nh=300000, psi=62., vr=230., vt=75., sep=150., T0=-150., T1=1300., dt=1.5, verbose=True, coarse=(96, 5.0), snap=(), every=6., tracers=True):
    A = [build(P, nh, nh // 3, nh // 6) for P in MODEL]; Mt = [a[2].sum() for a in A]; f = Mt[1] / sum(Mt)
    # plane of the orbit: its angular momentum lies between the two spins, so both discs are met at about 60 degrees, prograde: the geometry of the Antennae
    S0, S1 = -GAL[2], -M31[2]; p0 = S0 - S0 @ SEP * SEP; p0 /= np.linalg.norm(p0); q0 = np.cross(SEP, p0); sgn = np.sign(S1 @ q0); L = np.cos(np.radians(psi)) * p0 + sgn * np.sin(np.radians(psi)) * q0; T = np.cross(L, SEP)
    if verbose: print('inclinations', np.degrees(np.arccos([S0 @ L, S1 @ L])).round(1), 'masses', np.round(Mt, 1))
    dx, dv = sep * SEP, (-vr * SEP + vt * T) * KMS
    x = np.concatenate([A[0][0] - f * dx, A[1][0] + (1 - f) * dx]).astype(np.float32); v = np.concatenate([A[0][1] - f * dv, A[1][1] + (1 - f) * dv]).astype(np.float32); w = np.concatenate([A[0][2], A[1][2]])
    n0 = len(A[0][2]); tag = np.concatenate([A[0][3], A[1][3] + 3]); nuc = [tag == 1, tag == 4]; cen = [(-f * dx).astype(np.float32), ((1 - f) * dx).astype(np.float32)]
    g = Gravity(coarse); nm = len(x); M = NR * NA; t = 0.; a = g(x, w, cen); rec, C, times, V2, snaps, born, peri, om = [], [], [], [], [], None, None, None; t_last = time.time(); prev = 1e9; k = 0; nx = -1e9
    while True:
        v += a * dt / 2; x += v * dt; t += dt; cv = []
        for i in range(2): c, u = centre(x[:nm][nuc[i]], v[:nm][nuc[i]], w[:nm][nuc[i]], cen[i] + (cv0[i] * dt if k else 0)); cen[i] = c; cv.append(u if u is not None else np.zeros(3))
        cv0 = [np.asarray(q, np.float32) for q in cv]; a = g(x, w, cen); v += a * dt / 2; k += 1; s = float(np.linalg.norm(cen[1] - cen[0]))
        if peri is None and s > prev and s < 60: peri = t - dt; print(f'pericentre {prev:.1f} kpc at {peri:.0f} Myr, passing at {np.linalg.norm(cv[1]-cv[0])/KMS:.0f} km/s')
        prev = s
        if born is None and tracers and s < T0_SEP:                                                      # the cold discs start here, on circular orbits in the field as it is now
            X, U, om = [], [], []
            for i, P in enumerate(MODEL):
                R = grid(P); ph = np.arange(NA) / NA * 2 * np.pi; Q = np.stack([np.repeat(R, NA) * np.tile(np.cos(ph), NR), np.repeat(R, NA) * np.tile(np.sin(ph), NR), np.zeros(M)], 1)
                p = (Q @ P['ax'] + cen[i]).astype(np.float32); own = g(np.concatenate([x[:nm], p]), np.concatenate([w[:nm], np.zeros(M, np.float32)]), cen)[nm:]
                e = np.stack([np.tile(np.cos(ph), NR), np.tile(np.sin(ph), NR), np.zeros(M)], 1) @ P['ax']; vc = np.sqrt(np.maximum(-(own * e).sum(1).reshape(NR, NA).mean(1) * R, 1e-6)); om.append(vc / R)
                tq = np.stack([np.tile(np.sin(ph), NR), -np.tile(np.cos(ph), NR), np.zeros(M)], 1) @ P['ax']; X.append(p); U.append((tq * np.repeat(vc, NA)[:, None] + cv[i]).astype(np.float32))
            x = np.concatenate([x[:nm]] + X); v = np.concatenate([v[:nm]] + U); w = np.concatenate([w[:nm], np.zeros(2 * M, np.float32)]); a = g(x, w, cen); born = t; nx = t; print(f'tracers at {t:.0f} Myr, {s:.0f} kpc; v_c(8 kpc) = {np.interp(8, grid(MODEL[0]), om[0]*grid(MODEL[0]))/KMS:.0f}, {np.interp(8, grid(MODEL[1]), om[1]*grid(MODEL[1]))/KMS:.0f} km/s')
        if born is not None and t >= nx - 1e-6: rec.append(x[nm:].copy()); C.append(np.array(cen)); times.append(t); nx += every
        elif born is None: C.append(np.array(cen)); times.append(t); rec.append(None)
        if verbose and k % 40 == 0: print(f't={t:.0f} sep={s:.1f}  {(time.time()-t_last)/40:.2f} s/step', flush=True); t_last = time.time()
        if t > (peri or 1e9) + T1 or t > 3000: break
    keep = [i for i, q in enumerate(rec) if q is not None]; inb = [i for i, q in enumerate(rec) if q is None]
    live = tag > 0; j = rng.permutation(np.flatnonzero(live))[:60000]
    np.savez(out, P=np.array([rec[i] for i in keep], np.float32), C=np.array([C[i] for i in keep]), t=np.array([times[i] for i in keep]) - peri, Ci=np.array([C[i] for i in inb]), ti=np.array([times[i] for i in inb]) - peri, om=np.array(om), end=x[:nm][j], endtag=tag[j], endw=w[:nm][j])
T0_SEP = 66.

# ---------------------------------------------------------------- bake: from simulated time to the film's clock, then into as few bytes as it takes
PASS, MERGE, LAST, STEP = 401.0, 411.5, 425.0, .28                              # journey seconds: the two hits of the music, last key, key spacing
def clock(smerge):                                                               # Myr of the simulation per second of film: slow for the pass, fast while the tails grow, slow again for the end
    k = np.array([[394, 31], [401, 33], [402.2, 42], [404, 72], [406.5, 80], [409, 70], [411.5, 52], [414, 60], [417, 44], [420, 18], [423, 5], [425, 0]], float); T = np.linspace(394, 426, 32001)
    from scipy.interpolate import PchipInterpolator
    def run(g): r = PchipInterpolator(k[:, 0], np.where((k[:, 0] > 402) & (k[:, 0] < 411), k[:, 1] * g, k[:, 1]))(np.minimum(T, 425)); S = np.concatenate([[0], np.cumsum(.5 * (r[1:] + r[:-1]) * np.diff(T))]); return S - np.interp(PASS, T, S), r
    a, b = .3, 3.
    for _ in range(60): g = (a + b) / 2; (S, r) = run(g); a, b = (g, b) if np.interp(MERGE, T, S) < smerge else (a, g)
    return (lambda t: np.interp(t, T, S)), (lambda t: np.interp(t, T, r)), g
def rice(blocks):                                                                # each row of residuals: 4 bits for the parameter, then zigzag Rice codes
    z = np.where(blocks >= 0, 2 * blocks.astype(np.int64), -2 * blocks.astype(np.int64) - 1); best = np.stack([(z >> k).sum(1) + z.shape[1] * (k + 1) for k in range(16)], 1); return _rice(z, best.argmin(1)), best.min(1).sum() / 8 / 1e6
@njit(cache=True)
def _rice(z, K):
    n = 0
    for i in range(z.shape[0]):
        n += 4
        for v in z[i]: n += (v >> K[i]) + 1 + K[i]
    out = np.zeros((n + 7) // 8 + 8, np.uint8); p = 0
    for i in range(z.shape[0]):
        k = K[i]
        for b in range(4): out[p >> 3] |= ((k >> b) & 1) << (p & 7); p += 1
        for v in z[i]:
            q = v >> k; p += q; out[p >> 3] |= 1 << (p & 7); p += 1               # q zeros, a one, k low bits
            for b in range(k): out[p >> 3] |= ((v >> b) & 1) << (p & 7); p += 1
    return out[:(p + 7) // 8]
def bake(src, out, qr=.03):
    from scipy.ndimage import gaussian_filter1d as gf
    d = np.load(src); t, P, C = d['t'], d['P'], d['C']; C = gf(np.concatenate([2 * C[0] - C[12:0:-1], C, 2 * C[-1] - C[-2:-14:-1]]), 1.2, axis=0)[12:-12]; M = NR * NA; sep = np.linalg.norm(C[:, 1] - C[:, 0], axis=1); near = sep < 4.2; j = len(t) - 1
    late = [i for i in range(len(t)) if sep[i] == sep[max(0, i - 8):i + 9].min() and t[i] > 300]; print('close passages', [(round(float(t[i])), round(float(sep[i]), 1)) for i in late][:6]); smerge = float(t[late[1]])
    S, rate, g = clock(smerge); FIRST = float(np.interp(t[0], S(np.linspace(394, 401, 7001)), np.linspace(394, 401, 7001))); K = int(round((LAST - FIRST) / STEP)) + 1; tk = FIRST + STEP * np.arange(K); over = 6; tf = FIRST + STEP / over * np.arange(-over, (K - 1) * over + over + 1); sf_ = np.clip(S(tf), t[0], t[-1]); print(f'merge at {smerge:.0f} Myr, tempo x{g:.2f}, first key {S(FIRST):.0f}, last {S(LAST):.0f} of {t[-1]:.0f}, {K} keys from {FIRST:.3f}')
    # nuclei on the film's clock
    i_ = np.clip(np.searchsorted(t, sf_, 'right') - 1, 0, len(t) - 2); h_ = t[i_ + 1] - t[i_]; u_ = (sf_ - t[i_]) / h_
    def at(A):                                                                   # cubic Hermite; the snapshots are not quite evenly spaced
        sh = (-1,) + (1,) * (A.ndim - 1); u = u_.astype(np.float32).reshape(sh); h = h_.astype(np.float32).reshape(sh); p, q_ = A[i_], A[i_ + 1]; a, b = np.maximum(i_ - 1, 0), np.minimum(i_ + 2, len(t) - 1)
        m0 = (q_ - A[a]) / (t[i_ + 1] - t[a]).astype(np.float32).reshape(sh); m1 = (A[b] - p) / (t[b] - t[i_]).astype(np.float32).reshape(sh); return p * (2 * u ** 3 - 3 * u * u + 1) + h * m0 * (u ** 3 - 2 * u * u + u) + q_ * (3 * u * u - 2 * u ** 3) + h * m1 * (u ** 3 - u * u)
    Cf = at(C.astype(np.float32)); com = (Cf[0, 0] * MODEL[0]['Mh'] + Cf[0, 1] * MODEL[1]['Mh']) / (MODEL[0]['Mh'] + MODEL[1]['Mh']); pick = slice(over, over + (K - 1) * over + 1, over); q = np.zeros((2, M, K, 3), np.int64); ign = np.zeros((2, M, 2)); R0 = np.array([grid(m) for m in MODEL]); om = np.zeros((2, NR))
    for i, m in enumerate(MODEL):
        X = (P[:, i * M:(i + 1) * M] - C[:, None, i]) @ m['ax'].T.astype(np.float32); r = np.hypot(X[..., 0], X[..., 1]); th = np.unwrap(np.arctan2(X[..., 1], X[..., 0]), axis=0); f = at(np.stack([r, th, X[..., 2]], 2).astype(np.float32)); f = gf(f, .42 * over, axis=0, mode='nearest')[pick]; g0 = at(np.stack([r, th, X[..., 2]], 2).astype(np.float32))[over]; f[0] = g0
        h = (np.arange(M) % NA) / NA * 2 * np.pi; f[..., 1] += np.round((h - f[0, :, 1]) / (2 * np.pi)) * 2 * np.pi
        # where and when each patch of this disc crosses the disc of the other galaxy: that is where gas meets gas
        o = MODEL[1 - i]; Y = (P[:, i * M:(i + 1) * M] - C[:, None, 1 - i]) @ o['ax'].T.astype(np.float32); ry = np.hypot(Y[..., 0], Y[..., 1]); w = (np.abs(t) < 130)[:, None] * np.exp(-(Y[..., 2] / 1.5) ** 2) * np.exp(-ry / (o['R'] * .42)); a = w.max(0); ign[i, :, 0] = np.clip(a, 0, 1); ign[i, :, 1] = np.interp(t[w.argmax(0)], S(tf), tf)
        om[i] = d['om'][i]; q[i, :, :, 0] = np.round(f[..., 0] / qr).T; q[i, :, :, 1] = np.round(f[..., 1] * 32768 / np.pi).T; q[i, :, :, 2] = np.round(f[..., 2] / qr).T
    def resid(a, sh):                                                              # a: (M, K). Extrapolate in time, then take away what the neighbour on the same ring did
        e = a.copy(); e[:, 1] = a[:, 1] - a[:, 0]; e[:, 2:] = a[:, 2:] - 2 * a[:, 1:-1] + a[:, :-2]; e = e.reshape(NR, NA, -1) ; s = e.copy(); s[:, 1:] = e[:, 1:] - ((e[:, :-1] * sh) >> 3); return s.reshape(M, -1)
    parts, size = [], []
    lay = np.zeros((2, 3), np.int64)
    for i in range(2):
        for c in range(3):
            a = q[i, :, :, c]
            if c == 1:                                                              # angles are stored coarser where a step is short anyway: 1 unit = about qr along the orbit
                sh_ = np.clip(np.floor(np.log2(np.maximum(qr / np.maximum(np.median(q[i, :, :, 0] * qr, 1), .3) * 32768 / np.pi, 1))), 0, 7).astype(int); sh_ = np.repeat(sh_.reshape(NR, NA).min(1), NA); a = np.round(a / (1 << sh_)[:, None]).astype(np.int64); shift = sh_[::NA]; parts_shift.append(shift)
            opt = []
            for s in (0, 3, 5, 7): opt.append(rice(resid(a, s))[1])
            s = (0, 3, 5, 7)[int(np.argmin(opt))]; b, mb = rice(resid(a, s)); parts.append(b); size.append((i, c, s, round(len(b) / 1e6, 2), [round(o, 2) for o in opt])); lay[i, c] = s
    for z in size: print(z)
    head = np.array([0x4d47, NR, NA, K, *lay.ravel(), *[len(b) for b in parts]], np.int32); num = np.concatenate([[FIRST, STEP, qr], *R0, *om, (Cf[pick] - com).ravel(), S(tk), rate(tk)]).astype(np.float32); sh = np.concatenate(parts_shift).astype(np.uint8)
    ig = np.concatenate([np.round(ign[..., 0].ravel() * 255), np.round(np.clip((ign[..., 1].ravel() - 398.5) / 5, 0, 1) * 255)]).astype(np.uint8)
    trk = ','.join(f'{v:.2f}'.rstrip('0').rstrip('.') for v in (Cf[pick] - com).ravel()); open('src/encounter_track.js', 'w').write(f'// Written by tools/merger.py: the two nuclei in kpc around the common centre of mass, Milky Way first, one pair every `step` journey seconds.\nexport const TRACK = {{ t0: {FIRST:.4f}, step: {STEP}, share: {MODEL[1]["Mh"] / (MODEL[0]["Mh"] + MODEL[1]["Mh"]):.5f}, rate: {float(rate(FIRST)):.3f}, om: [{", ".join(f"{np.interp(.62 * m["R"], R0[i], om[i]):.5f}" for i, m in enumerate(MODEL))}], c: [{trk}] }};\n')
    blob = head.tobytes() + num.tobytes() + sh.tobytes() + ig.tobytes() + b''.join(b.tobytes() for b in parts); open(out, 'wb').write(blob); print(f'{len(blob)/1e6:.2f} MB')
parts_shift = []
if __name__ == '__main__':
    if sys.argv[1] == 'sim': sim(sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 600000, **{k: float(v) for k, v in (a.split('=') for a in sys.argv[4:])})
    else: bake(sys.argv[2], sys.argv[3])
