"""The orchestra. Every sound in the score is computed here from oscillators, noise and resonators; nothing is sampled."""
import numpy as np
from numba import njit
from scipy.signal import lfilter, butter, sosfilt, oaconvolve, resample_poly
SR = 48000
hz = lambda m: 440. * 2 ** ((np.asarray(m, float) - 69) / 12)
def env(n, *pts):                                                       # (time, level) pairs; a curve through them
    t, v = zip(*pts); return np.interp(np.arange(n) / SR, t, v).astype(np.float32)
def rng(s): return np.random.default_rng(int(s) & 0x7fffffff)

# ---------- kernels
@njit(fastmath=True, cache=True)
def ens(f, nv, det, vd, vr, va, wave, spread, late, seed):
    """An ensemble: nv players on one line, each with their own tuning, vibrato, drift and place on the stage."""
    n = len(f); out = np.zeros((2, n), np.float32); np.random.seed(seed)
    for v in range(nv):
        ph = np.random.random(); c = det * (0. if nv == 1 else (2. * v / (nv - 1) - 1.)) * (.7 + .6 * np.random.random()); r = vr * (.90 + .2 * np.random.random()); p1 = np.random.random() * 6.28; p2 = np.random.random() * 6.28; p3 = np.random.random() * 6.28
        dr = .13 + .4 * np.random.random(); on = np.random.random() * late * 48000; pan = 0. if nv == 1 else spread * (2. * ((v * 0.618034 + .31) % 1.) - 1.); gl = np.cos((pan + 1) * .785398) / np.sqrt(nv); gr = np.sin((pan + 1) * .785398) / np.sqrt(nv); sh = .10 + .16 * np.random.random()
        for i in range(n):
            t = i / 48000.; k = min(1., max(0., t / va)) if va > 0 else 1.
            cents = c + vd * k * np.sin(6.28318 * r * t + p1) + 2.6 * np.sin(6.28318 * dr * t + p2)
            dt = f[i] * (1. + cents * .00057779 + cents * cents * 1.67e-7) / 48000.; ph += dt
            if ph >= 1.: ph -= 1.
            x = 2. * ph - 1.
            if ph < dt: q = ph / dt; x -= q + q - q * q - 1.
            elif ph > 1. - dt: q = (ph - 1.) / dt; x -= q * q + q + q + 1.
            if wave == 1:                                                  # hollow: a pulse under the saw
                p = (ph + .5) % 1.; y = 2. * p - 1.
                if p < dt: q = p / dt; y -= q + q - q * q - 1.
                elif p > 1. - dt: q = (p - 1.) / dt; y -= q * q + q + q + 1.
                x = .72 * x - .42 * y
            a = 1. if i > on + 900 else max(0., (i - on) / 900.)
            a *= 1. - sh * (.5 + .5 * np.sin(6.28318 * dr * 1.7 * t + p3))
            out[0, i] += x * gl * a; out[1, i] += x * gr * a
    return out
@njit(fastmath=True, cache=True)
def svf(x, fc, q, mode):
    """Zero-delay state-variable filter with a moving cutoff. mode 0 low, 1 band, 2 high."""
    out = np.empty_like(x)
    for c in range(x.shape[0]):
        a = 0.; b = 0.
        for i in range(x.shape[1]):
            g = np.tan(3.14159265 * min(max(fc[i], 15.), 21000.) / 48000.); k = 1. / q; h = 1. / (1. + g * (g + k))
            v3 = x[c, i] - b; v1 = h * a + g * h * v3; v2 = b + g * h * a + g * g * h * v3; a = 2 * v1 - a; b = 2 * v2 - b
            out[c, i] = v2 if mode == 0 else (v1 * k if mode == 1 else x[c, i] - k * v1 - v2)
    return out
@njit(fastmath=True, cache=True)
def partials(n, fr, am, dec, ph, bend, btau):
    """Struck things: a bank of decaying modes, the whole bank bending in pitch as the skin relaxes."""
    out = np.zeros(n, np.float32)
    for k in range(len(fr)):
        p = ph[k]; e = am[k]; d = np.exp(-1. / (48000. * dec[k]))
        for i in range(n):
            p += 6.2831853 * fr[k] * (1. + bend * np.exp(-i / (48000. * btau))) / 48000.; out[i] += e * np.sin(p); e *= d
            if e < 1e-6: break
    return out
@njit(fastmath=True, cache=True)
def risset(n, rate, lo, octv, centre, width, saw, seed, r1):
    """Shepard-Risset glissando: rate in octaves a second, for ever up or for ever down; r1 is the rate at the end."""
    out = np.zeros((2, n), np.float32); np.random.seed(seed); pos = 0.
    ph = np.random.random((octv, 2))
    for i in range(n):
        pos += (rate + (r1 - rate) * i / n) / 48000.
        for k in range(octv):
            o = (k + pos) % octv; a = np.exp(-.5 * ((o - centre) / width) ** 2)
            if a < 1e-4: continue
            f = lo * 2. ** o
            for c in range(2):
                ph[k, c] += f * (1.0013 if c else .9987) / 48000.; q = ph[k, c] % 1.; s = np.sin(6.2831853 * q)
                if saw > 0: s += saw * (.5 * np.sin(12.566 * q) + .33 * np.sin(18.85 * q) + .25 * np.sin(25.13 * q) + .2 * np.sin(31.4 * q))
                out[c, i] += a * s
    return out
@njit(fastmath=True, cache=True)
def limiter(x, ceil, rel, pk):
    n = x.shape[1]; look = 240; g = np.ones(n, np.float32)
    for i in range(n):
        m = pk[i]; g[i] = 1. if m <= ceil else ceil / m
    dq = np.empty(n, np.int64); h = 0; t = 0; mn = np.empty(n, np.float32)       # sliding minimum over the look-ahead
    for i in range(n + look):
        if i < n:
            while t > h and g[dq[t - 1]] >= g[i]: t -= 1
            dq[t] = i; t += 1
        j = i - look
        if j >= 0:
            while dq[h] < j: h += 1
            mn[j] = g[dq[h]]
    a = 1.; r = 1. - np.exp(-1. / (48000. * rel)); sm = 1.
    for i in range(n):
        a = min(mn[i], a + (1. - a) * r); sm += (a - sm) * .025; k = min(sm, g[i]); x[0, i] *= k; x[1, i] *= k
    return x
@njit(fastmath=True, cache=True)
def glue(x, thr, ratio, att, rel):
    n = x.shape[1]; e = 0.; ka = 1 - np.exp(-1. / (48000. * att)); kr = 1 - np.exp(-1. / (48000. * rel)); g = 1.
    for i in range(n):
        p = .5 * (x[0, i] * x[0, i] + x[1, i] * x[1, i]); e += (p - e) * (ka if p > e else kr)
        if (i & 15) == 0: d = np.sqrt(e) / thr; g = 1. if d <= 1. else d ** (1. / ratio - 1.)
        x[0, i] *= g; x[1, i] *= g
    return x

# ---------- small tools
def bq(kind, f, q=.7, g=0.):
    w = 2 * np.pi * min(f, SR * .47) / SR; c, s = np.cos(w), np.sin(w); al = s / 2 / q; A = 10 ** (g / 40)
    if kind == 'bp': b, a = [al, 0, -al], [1 + al, -2 * c, 1 - al]
    elif kind == 'pk': b, a = [1 + al * A, -2 * c, 1 - al * A], [1 + al / A, -2 * c, 1 - al / A]
    elif kind == 'lp': b, a = [(1 - c) / 2, 1 - c, (1 - c) / 2], [1 + al, -2 * c, 1 - al]
    elif kind == 'hp': b, a = [(1 + c) / 2, -(1 + c), (1 + c) / 2], [1 + al, -2 * c, 1 - al]
    else:
        k = 2 * np.sqrt(A) * al
        if kind == 'ls': b, a = [A * (A + 1 - (A - 1) * c + k), 2 * A * (A - 1 - (A + 1) * c), A * (A + 1 - (A - 1) * c - k)], [A + 1 + (A - 1) * c + k, -2 * (A - 1 + (A + 1) * c), A + 1 + (A - 1) * c - k]
        else: b, a = [A * (A + 1 + (A - 1) * c + k), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - k)], [A + 1 - (A - 1) * c + k, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - k]
    return np.array(b) / a[0], np.array(a) / a[0]
def fil(x, *spec):
    for s in spec: b, a = bq(*s); x = lfilter(b, a, x, axis=-1)
    return x.astype(np.float32)
def noise(n, seed, ch=2): return rng(seed).standard_normal((ch, n)).astype(np.float32) * .3
def pan2(m, p): return np.stack([m * np.cos((p + 1) * np.pi / 4), m * np.sin((p + 1) * np.pi / 4)]).astype(np.float32)
def norm(x, r=.1): return x * (r / (np.sqrt(np.mean(x * x)) + 1e-9))
def curve(n, m, glide=0., frm=None):                                       # pitch in midi, optional slide from another note
    f = np.full(n, hz(m), np.float64)
    if frm is not None and glide > 0: k = np.minimum(1, np.arange(n) / SR / glide); k = k * k * (3 - 2 * k); f = hz(frm + (m - frm) * k)
    return f

# ---------- instruments: each returns stereo, about -20 dB RMS at vel 1. vel shapes tone as well as level
def strings(m, d, vel=1., att=.35, rel=.9, shape=None, bright=1., nv=12, frm=None, glide=.4, trem=0., seed=1):
    n = int((d + rel) * SR); f = curve(n, m, glide, frm); x = ens(f, nv, 9., 11., 5.3, .7, 0, .85, .05, seed)
    e = env(n, *(shape or [(0, 0), (att, 1), (d, .92)]), (d + rel, 0)) if shape is None else env(n, *shape, (d + rel, 0)); e = e ** 1.3
    fc = (hz(m) * 1.6 + 700 + 5200 * bright * vel * e).astype(np.float64); y = svf(x, fc, .62, 0); y = fil(y, ('hp', max(35, hz(m) * .7)), ('pk', 290, 1.4, 2.5), ('pk', 1150, 1.2, -2.5), ('pk', 2800, 1.2, 2.), ('hs', 7500, .7, -6))
    if trem: t = np.arange(n) / SR; y = y * (.55 + .45 * np.abs(np.sin(np.pi * trem * t + .4 * np.sin(5 * t)))).astype(np.float32)
    return y * e * .30 * vel
def spic(m, vel=1., d=.20, bright=1., nv=6, seed=1):                        # short bow strokes, the engine of the score
    n = int((d + .22) * SR); f = curve(n, m); x = ens(f, nv, 8., 0., 5., 0., 0, .7, .008, seed); t = np.arange(n) / SR
    e = (np.minimum(1, t / .006) * np.exp(-np.maximum(0, t - .02) / (d * .62))).astype(np.float32); fc = hz(m) * 1.5 + 500 + 6500 * bright * vel * np.exp(-t / .055) + 1300 * vel * bright * np.exp(-t / .2)
    y = svf(x, fc.astype(np.float64), .75, 0) + fil(noise(n, seed + 5), ('bp', 2600, .9)) * np.exp(-t / .012).astype(np.float32) * .55; y = fil(y, ('hp', max(40, hz(m) * .8)), ('pk', 330, 1.3, 3.), ('pk', 2600, 1., 2.))
    return y * e * .62 * vel
def brass(m, d, vel=1., att=.09, rel=.35, shape=None, nv=5, growl=0., frm=None, seed=1):
    n = int((d + rel) * SR); t = np.arange(n) / SR; f = curve(n, m, .12, frm) * 2 ** (-.45 * np.exp(-t / .035) / 12); x = ens(f, nv, 6., 5., 5., .9, 1, .5, .018, seed)
    e = env(n, *(shape or [(0, 0), (att, 1), (att + .25, .82), (d, .86)]), (d + rel, 0)); b = (vel * e) ** 1.5
    fc = (hz(m) * (1.6 + 1.5 * vel) + 260 + 7200 * b * (1 - .35 * np.exp(-t / .05))).astype(np.float64); y = svf(svf(x, fc, .8, 0), fc * 1.25, .6, 0)
    if growl: y = y * (1 + growl * np.sin(2 * np.pi * (23 + hz(m) * .06) * t)).astype(np.float32)
    y = np.tanh(y * (1.4 + 3.2 * vel)) / (1.2 + 1.3 * vel); y = fil(y, ('hp', max(30, hz(m) * .6)), ('pk', 480, 1.1, 2.), ('pk', 1300, 1.2, 2.5), ('hs', 8000, .7, -5)); return y * e * .42 * vel
def braam(m, d=3.2, vel=1., seed=1, bend=0.):                               # the sound of something too large arriving
    n = int((d + 1.6) * SR); t = np.arange(n) / SR; e = env(n, (0, 0), (.035, 1), (.35, .78), (d * .6, .62), (d, .30), (d + 1.6, 0)); out = np.zeros((2, n), np.float32)
    for k, (o, a, nv) in enumerate([(0, 1., 7), (12, .75, 7), (19, .30, 5), (24, .26, 5)]):
        f = hz(m + o) * 2 ** ((bend * t / d - .7 * np.exp(-t / .05)) / 12); x = ens(f, nv, 13., 7., 4.4, .5, k % 2, .9, .02, seed + k); fc = (200 + hz(m + o) * 1.2 + 5200 * vel * e ** 2.2 * (1 + .25 * np.sin(2 * np.pi * 2.7 * t))).astype(np.float64); out += a * svf(svf(x, fc, .9, 0), fc, .6, 0)
    out = np.tanh(out * (2.2 + 2.6 * vel)) * .5; out *= (1 + .16 * np.sin(2 * np.pi * 27 * t) * np.exp(-t / .8)).astype(np.float32); s = np.sin(2 * np.pi * np.cumsum(hz(m) * (1 + .9 * np.exp(-t / .06))) / SR)
    out = fil(out, ('pk', 210, .9, 3.), ('pk', 900, 1., 2.5), ('hs', 7000, .7, -5)) + (np.tanh(s * 1.8) * .38).astype(np.float32); return out * e * .62 * vel
VOW = {'a': [(760, 1., 7), (1150, .62, 8), (2750, .26, 10), (3500, .22, 11), (4600, .08, 11)], 'o': [(480, 1., 7), (820, .50, 8), (2650, .11, 10), (3300, .10, 11)], 'u': [(330, 1., 6), (720, .20, 7), (2500, .04, 9)], 'm': [(260, 1., 4), (1100, .05, 6)], 'e': [(520, 1., 7), (1900, .45, 9), (2600, .34, 10), (3600, .16, 11)]}
def choir(m, d, vel=1., v0='u', v1='a', att=.6, rel=1.4, shape=None, nv=14, frm=None, glide=.6, seed=1):
    n = int((d + rel) * SR); f = curve(n, m, glide, frm); x = ens(f, nv, 13., 22., 5.6, .5, 0, .95, .07, seed); x = svf(x, np.full(n, 900. + hz(m) * 2.2), .6, 0) + .12 * x
    e = env(n, *(shape or [(0, 0), (att, 1), (d, .9)]), (d + rel, 0)); mix = np.clip(e * 1.3 - .15, 0, 1); k = 1.0 if m < 57 else 1.14; x = x + noise(n, seed + 9) * .05
    def sing(v): return sum(fil(x, ('bp', fo * k, q)) * a for fo, a, q in VOW[v]) + .10 * x
    y = sing(v0) * (1 - mix) + sing(v1) * mix * 1.05 if v0 != v1 else sing(v0); return fil(y, ('hp', max(70, hz(m) * .75)), ('hs', 9000, .7, 3)) * e * .95 * vel
def stab(m, vel=1., v='a', d=.26, seed=1): return choir(m, d, vel * 1.2, v, v, att=.03, rel=.28, nv=16, seed=seed)
def organ(m, d, vel=1., att=.05, rel=.4, shape=None, full=1., seed=1):       # ranks of pipes from 32 foot to mixtures
    n = int((d + rel) * SR); r = rng(seed); t = np.arange(n) / SR; out = np.zeros((2, n), np.float32); f0 = hz(m)
    for mul, a in [(.5, .55), (1, 1.), (2, .72), (3, .34 * full), (4, .46), (6, .20 * full), (8, .26 * full), (12, .12 * full), (16, .10 * full)]:
        for h, b in [(1, 1.), (2, .42), (3, .30), (4, .13), (5, .10)]:
            f = f0 * mul * h
            if f > 11000: break
            for c in range(2): out[c] += (a * b * np.sin(2 * np.pi * f * (1 + r.normal() * .0011) * t + r.random() * 6.28 + .10 * np.sin(2 * np.pi * (4.7 + .3 * c) * t))).astype(np.float32)
    e = env(n, *(shape or [(0, 0), (att, 1), (d, 1)]), (d + rel, 0)); c = fil(noise(n, seed), ('bp', min(6000, f0 * 6), 1.)) * np.exp(-t / .03).astype(np.float32); return (out * .055 + c * .15) * e * vel
def taiko(size=1., vel=1., seed=1, n_pl=4):                                 # a line of drummers, never quite together
    r = rng(seed); n = int((1.5 + 1.1 * size) * SR); out = np.zeros((2, n), np.float32)
    for k in range(n_pl):
        f0 = (62 / size) * (1 + r.normal() * .03); fr = f0 * np.array([1, 1.59, 2.14, 2.30, 2.65, 2.92, 3.6, 4.1]); am = np.array([1., .55, .42, .30, .26, .2, .12, .09]) * (1 + r.normal(size=8) * .2); dc = np.array([.46, .28, .20, .17, .14, .11, .07, .05]) * (.8 + .9 * size)
        x = partials(n, fr, am, dc, r.random(8) * 6.28, .55 * vel, .028); t = np.arange(n) / SR; hit = fil(noise(n, seed * 7 + k, 1)[0], ('bp', 420 / size ** .5, .7)) * np.exp(-t / .020) * 3.4 + fil(noise(n, seed * 11 + k, 1)[0], ('hp', 2400)) * np.exp(-t / .005) * 1.5 * vel
        x = np.tanh((x * .9 + hit * vel) * (1.1 + vel)) * .62; o = int(abs(r.normal()) * .007 * SR); x = np.concatenate([np.zeros(o, np.float32), x[:n - o]]); out += pan2(x, np.clip(r.uniform(-.75, .75), -1, 1)) / n_pl ** .5
    return out * .85 * vel
def boom(vel=1., f=33., d=3.4, seed=1):                                     # felt before it is heard; harmonics keep it alive on small speakers
    n = int(d * SR); t = np.arange(n) / SR; p = 2 * np.pi * np.cumsum(f * (1 + 3.2 * np.exp(-t / .035) + .5 * np.exp(-t / .25))) / SR; x = np.sin(p) * np.exp(-t / (d * .27)); x = np.tanh(x * 2.6) * .55 + .22 * np.sin(2 * p) * np.exp(-t / (d * .16)) + .10 * np.sin(3 * p) * np.exp(-t / (d * .10))
    y = pan2(x.astype(np.float32), 0) * 1.2; y += fil(noise(n, seed), ('lp', 190), ('hp', 40)) * np.exp(-t / (d * .22)).astype(np.float32) * 1.7; return y * np.minimum(1, t / .002).astype(np.float32) * vel
def snare(vel=1., seed=1):
    n = int(.42 * SR); t = np.arange(n) / SR; b = partials(n, np.array([186., 331., 412.]), np.array([.5, .25, .15]), np.array([.07, .05, .04]), np.zeros(3), .3, .01); return (fil(noise(n, seed), ('hp', 900), ('pk', 3800, .8, 4)) * (np.exp(-t / .045) + .2 * np.exp(-t / .13)).astype(np.float32) * .9 + pan2(b, .1) * .7) * .7 * vel
def tick(vel=1., f=2100., seed=1, pan=0.):
    n = int(.12 * SR); r = rng(seed); return pan2(partials(n, f * np.array([1, 1.48, 2.31, 3.9]), np.array([1, .6, .4, .2]), np.array([.014, .010, .007, .004]), r.random(4), 0., 1.), pan) * .55 * vel
METAL = np.array([1., 1.47, 1.83, 2.09, 2.56, 2.77, 3.39, 3.82, 4.07, 4.93, 5.36, 6.12, 6.79, 7.83, 8.54, 9.92, 11.3, 12.9, 14.7, 16.8])
def gong(vel=1., f=62., d=9., swell=.35, seed=1):                            # tam-tam: the shimmer blooms after the blow
    n = int(d * SR); r = rng(seed); t = np.arange(n) / SR; out = []
    for c in range(2): k = len(METAL); x = partials(n, f * METAL * (1 + r.normal(size=k) * .004), (.9 / (1 + .10 * np.arange(k))) * r.uniform(.6, 1.2, k), d * .30 / (1 + .13 * np.arange(k)), r.random(k) * 6.28, 0., 1.); out.append(x)
    s = fil(noise(n, seed + 3), ('hp', 1800), ('pk', 5200, .7, 5)) * ((1 - np.exp(-t / swell)) * np.exp(-t / (d * .20))).astype(np.float32); return (np.stack(out) * .16 + s * .55) * np.minimum(1, t / .004).astype(np.float32) * vel
def crash(vel=1., d=4.5, seed=1): n = int(d * SR); t = np.arange(n) / SR; return fil(noise(n, seed), ('hp', 2600), ('pk', 6500, .7, 4)) * (.75 * np.exp(-t / .5) + .4 * np.exp(-t / (d * .32))).astype(np.float32) * .9 * vel
def swell(d, vel=1., seed=1, lo=300., hi=9000., curve_=3.):                  # a breath in: noise and metal rising into the next blow
    n = int(d * SR); u = np.arange(n) / n; e = (u ** curve_).astype(np.float32); x = svf(noise(n, seed), (lo * (hi / lo) ** (u ** 1.4)).astype(np.float64), 1.1, 1); g = gong(1., 90., d + .2, .05, seed)[:, :n][:, ::-1]; k = np.minimum(1, (n - np.arange(n)) / (SR * .012)).astype(np.float32); return (x * 1.5 * e + g * .5 * e ** .6) * k * vel
def piano(m, vel=1., d=6., seed=1):                                         # felt hammers on slightly inharmonic strings
    n = int(d * SR); r = rng(seed); f = hz(m); k = np.arange(1, 15); k = k[f * k < 9000]; B = 4e-4 * (f / 260) ** .8; out = []
    for c in range(2):
        x = np.zeros(n, np.float32)
        for s in (-.4, .5): x += partials(n, f * k * np.sqrt(1 + B * k * k) * 2 ** ((s + r.normal() * .25) / 1200 * 2), (k ** -1.0) * np.exp(-k * (.62 - .38 * vel)) * (1 + .25 * np.sin(k * 2.1 + c)), (2.6 * (220 / f) ** .5) / (1 + .42 * (k - 1)), r.random(len(k)) * 6.28, 0., 1.)
        out.append(x)
    t = np.arange(n) / SR; return (np.stack(out) * .55 + fil(noise(n, seed), ('bp', 420, .8)) * np.exp(-t / .012).astype(np.float32) * .35 * vel) * np.minimum(1, t / .003).astype(np.float32) * vel
def bell(m, vel=1., d=7., seed=1): n = int(d * SR); r = rng(seed); f = hz(m); fr = f * np.array([.5, 1, 1.19, 1.5, 2, 2.51, 2.66, 3.01, 4.1, 5.4]); fr = fr[fr < 15000]; k = len(fr); a = np.array([.30, 1, .45, .3, .7, .25, .2, .3, .2, .14])[:k]; return np.stack([partials(n, fr * (1 + r.normal(size=k) * .0009), a, d * .24 / (1 + .5 * np.arange(k)), r.random(k) * 6.28, 0., 1.) for _ in range(2)]) * .30 * vel
def pluck(m, vel=1., d=2.2, seed=1): n = int(d * SR); f = hz(m); k = np.arange(1, 12); k = k[f * k < 12000]; r = rng(seed); return pan2(partials(n, f * k * (1 + 2e-5 * k * k), np.abs(np.sin(k * .62)) / k ** 1.25, .75 / (1 + .55 * (k - 1)) * (330 / f) ** .4 * 1.4, r.random(len(k)) * .5, 0., 1.), r.uniform(-.6, .6)) * .9 * vel
def ondes(notes, vel=1., seed=1):                                           # a single gliding voice, half human: list of (midi, seconds)
    d = sum(x[1] for x in notes); n = int((d + 1.4) * SR); t = np.arange(n) / SR; m = np.zeros(n); i = 0
    for q, s in notes: j = min(n, i + int(s * SR)); m[i:j] = q; i = j
    m[i:] = notes[-1][0]; w = int(.11 * SR); m = np.convolve(np.pad(m, (w, w), 'edge'), np.hanning(2 * w + 1) / np.hanning(2 * w + 1).sum(), 'valid')[:n]; vib = .20 * np.clip((t % 9) / 1.2, 0, 1) * np.sin(2 * np.pi * 5.4 * t + .6 * np.sin(1.3 * t))
    p = 2 * np.pi * np.cumsum(hz(m + vib)) / SR; x = np.sin(p) + .42 * np.sin(2 * p + .3) + .20 * np.sin(3 * p) + .07 * np.sin(4 * p); x = x + fil(noise(n, seed, 1)[0], ('bp', 1800, .8)) * .05; e = env(n, (0, 0), (.5, .8), (d * .5, 1), (d - .2, .85), (d + 1.4, 0)); return fil(pan2(x.astype(np.float32), -.08), ('pk', 900, 1.2, 4), ('pk', 2700, 1.4, 5)) * e * .17 * vel
def drone(m, d, vel=1., shape=None, dark=1., seed=1):
    n = int(d * SR); t = np.arange(n) / SR; x = ens(np.full(n, hz(m)), 6, 7., 3., .2, 0., 0, .9, .5, seed) + .6 * ens(np.full(n, hz(m + 7)), 4, 6., 3., .17, 0., 0, .9, .5, seed + 1); y = svf(x, (130 + 260 / dark * (1 + .7 * np.sin(.31 * t + seed)) + hz(m)).astype(np.float64), 1.6, 0); s = np.sin(2 * np.pi * hz(m) * t).astype(np.float32); e = env(n, *(shape or [(0, 0), (min(4, d / 3), 1), (d - min(3, d / 3), 1), (d, 0)])); return (y * .34 + s * .22) * e * vel
def cluster(lo, hi, d, vel=1., slide=0., shape=None, voice='str', count=16, seed=1):  # many players, no two on the same note, all sliding
    r = rng(seed); n = int(d * SR); e = env(n, *(shape or [(0, 0), (d * .4, 1), (d * .8, 1), (d, 0)])); out = np.zeros((2, n), np.float32); u = np.arange(n) / n
    for k in range(count):
        a = lo + (hi - lo) * k / (count - 1); f = hz(a + slide * (u ** 1.3) * r.uniform(.3, 1.4) + .28 * np.sin(2 * np.pi * r.uniform(.05, .3) * u * d + r.random() * 6)); out += ens(f, 2, 6., 14., 5.8, .1, 0, .95, .2, seed + k) / count ** .5
    if voice == 'str': y = fil(svf(out, (1500 + 5200 * e * vel).astype(np.float64), .8, 0), ('hp', hz(lo) * .7), ('pk', 2900, 1., 4))
    else: y = sum(fil(out, ('bp', fo, q)) * a for fo, a, q in VOW[voice]) * 3. + .06 * out
    return y * e * .42 * vel
def scrape(d, vel=1., f=310., seed=1):                                      # bowed steel, close to a scream
    n = int(d * SR); r = rng(seed); u = np.arange(n) / n; x = noise(n, seed); y = np.zeros((2, n), np.float32)
    for k in range(9): fc = f * METAL[k] * (1 + .05 * np.sin(2 * np.pi * r.uniform(.1, .5) * u * d + r.random() * 6) + .10 * u * r.uniform(-1, 1)); y += svf(x, fc.astype(np.float64), 70., 1) * r.uniform(.4, 1.)
    return norm(y, .11) * env(n, (0, 0), (d * .35, 1), (d * .6, .7), (d, 0)) * vel

def helio(d, vel=1., centre=329.6, shape=None, seed=1):                       # the Sun rings: its real oscillation modes, 135.1 microhertz apart around 3090, sped up about a hundred thousand times
    n = int(d * SR); t = np.arange(n) / SR; r = rng(seed); out = np.zeros((2, n), np.float32); k = centre / 3090.
    for o in range(14, 32):
        for l, a in ((0, 1.), (1, 1.2), (2, .6)):
            nu = 135.1 * (o - (l == 2) + l / 2 + 1.45) - (9. if l == 2 else 0) - (3. if l == 1 else 0); g = a * np.exp(-.5 * ((nu - 3090) / 420) ** 2)
            for c in range(2): sl = .5 + .5 * np.sin(2 * np.pi * r.uniform(.05, .22) * t + r.random() * 6.28); out[c] += (g * sl * (np.sin(2 * np.pi * nu * k * t + r.random() * 6.28) + .5 * np.sin(np.pi * nu * k * t + r.random() * 6.28))).astype(np.float32)
    return norm(out, .1) * env(n, *(shape or [(0, 0), (d * .2, 1), (d * .85, 1), (d, 0)])) * vel
def relic(d, vel=1., base=146.83, shape=None, seed=1):                      # the first sound there was: a chord tuned to the acoustic peaks of the cosmic microwave background
    n = int(d * SR); t = np.arange(n) / SR; r = rng(seed); out = np.zeros((2, n), np.float32)
    for l, a in ((220., 1.), (537., .68), (810., .66), (1120., .46), (1440., .37)):
        for o, b in ((1., 1.), (.5, .5)):
            for j in range(3): f = base * o * l / 220. * (1 + (j - 1) * .0017); p = r.uniform(-.8, .8); out += pan2((a * b * (np.sin(2 * np.pi * f * t + r.random() * 6.28) + .22 * np.sin(4 * np.pi * f * t)) * (.6 + .4 * np.sin(2 * np.pi * r.uniform(.07, .3) * t + r.random() * 6.28))).astype(np.float32), p)
    return norm(out, .1) * env(n, *(shape or [(0, 0), (d * .3, 1), (d * .7, 1), (d, 0)])) * vel

# ---------- the second orchestra: one new voice, or several, for every scene
def ramp(t, pts, w=.06):                                                    # a line through (seconds, value) points, its corners rounded off over w seconds
    a, v = zip(*pts); y = np.interp(t, a, v); k = int(w * SR); h = np.hanning(2 * k + 1); return oaconvolve(np.pad(y, (k, k), 'edge'), h / h.sum(), 'valid')[:len(t)] if k else y
def line(notes, n, port=.05, tail=0.):                                      # (midi or None for a rest, seconds) -> pitch curve, loudness, seconds since each note began
    m = np.zeros(n); g = np.zeros(n); age = np.zeros(n); i = 0; last = next(q for q, _ in notes if q is not None)
    for q, s in notes:
        j = min(n, i + int(s * SR)); m[i:j] = last if q is None else q; g[i:j] = q is not None; age[i:j] = np.arange(j - i) / SR; last = last if q is None else q; i = j
    m[i:] = last; age[i:] = 9.; k = max(1, int(port * SR)); h = np.hanning(2 * k + 1); f = lambda x: oaconvolve(np.pad(x, (k, k), 'edge'), h / h.sum(), 'valid')[:n]; return f(m), np.clip(f(g), 0, 1), age
def rev(name, d, *a, **k):                                                  # any of the others, played backwards into its own beginning
    x = globals()[name](*a, **k)[:, :int(d * SR)][:, ::-1]; n = x.shape[1]; o = int(d * SR) - n; x = x * np.minimum(1, np.minimum(np.arange(n) / (SR * .08), (n - np.arange(n)) / (SR * .006))).astype(np.float32); return np.pad(x, ((0, 0), (o, 0))) if o > 0 else x
@njit(fastmath=True, cache=True)
def reel(x, p):                                                             # read a recording at any speed, between its samples
    out = np.zeros((x.shape[0], len(p)), np.float32)
    for c in range(x.shape[0]):
        for i in range(len(p)):
            j = int(p[i]); u = p[i] - j
            if j < 1 or j + 2 >= x.shape[1]: continue
            a, b, k, l = x[c, j - 1], x[c, j], x[c, j + 1], x[c, j + 2]; out[c, i] = b + .5 * u * (k - a + u * (2 * a - 5 * b + 4 * k - l + u * (3 * (b - k) + l - a)))
    return out
def redshift(d, cross, tau, tape, vel=1., floor=110.):
    """What is carried over the horizon by the growing of space. The tape is a passage for any instruments: (second, instrument, arguments, options, gain, pan).
    Its light reaches us ever later, so pitch, tempo and brightness all sink by the same factor, and nothing after the second `cross` ever arrives."""
    n = int(d * SR); t = np.arange(n) / SR; k = 1 + np.exp(-cross / tau); rate = k / (1 + np.exp(np.minimum(50, (t - cross) / tau))); p = np.cumsum(rate); m = int(p[-1]) + 8; x = np.zeros((2, m), np.float32)
    for at, name, a, o, g, pan in tape:
        i = int(at * SR) + 1
        if i >= m: continue
        y = globals()[name](*a, **dict(o))[:, :m - i]; x[:, i:i + y.shape[1]] += y * np.array([[min(1., 1 - pan)], [min(1., 1 + pan)]], np.float32) ** .8 * g
    y = fil(svf(reel(x, p), 300 + 19000 * rate ** 1.9, .6, 0), ('hp', floor), ('hp', floor)); return y * (rate ** .7 * np.minimum(1, (n - np.arange(n)) / (SR * 1.2)) ** 1.5).astype(np.float32) * vel
def glass(m, d, vel=1., att=.45, rel=1.8, bend=None, seed=1):               # wet fingers on the rims of glasses; bend: (seconds, semitones) points
    n = int((d + rel) * SR); t = np.arange(n) / SR; r = rng(seed); b = ramp(t, bend, .18) if bend else 0. * t; f = hz(m + b + .035 * np.sin(2 * np.pi * .23 * t + r.random() * 6)); out = np.zeros((2, n), np.float32)
    for c in range(2):
        for h, a, ct in ((1, 1., 0.), (1, .45, 3.1), (2, .17, 1.), (3, .075, -2.), (4.01, .03, 0.)): out[c] += (a * (1 - .16 * (.5 + .5 * np.sin(2 * np.pi * r.uniform(2.6, 4.6) * t + r.random() * 6.28))) * np.sin(2 * np.pi * np.cumsum(f * h * 2 ** ((ct + r.normal() * .8) / 1200)) / SR + r.random() * 6.28)).astype(np.float32)
    out += svf(noise(n, seed + 3), f * 1.0, 26., 1) * .22; e = env(n, (0, 0), (att, 1), (max(att + .05, d), .82), (d + rel, 0)) ** 1.6; return out * e * .13 * vel
def crystal(m, vel=1., d=2.6, seed=1):                                      # a diamond falling on a diamond
    n = int(d * SR); r = rng(seed); f = hz(m) * np.array([1, 2.756, 5.404, 8.933, .502]) * (1 + r.normal(size=5) * .002); k = f < 19000; a = np.array([1., .55, .30, .16, .10])[k]; dc = d * np.array([.20, .10, .05, .03, .16])[k]; f = f[k]; t = np.arange(n) / SR
    x = np.stack([partials(n, f * (1 + r.normal(size=len(f)) * .0006), a, dc, r.random(len(f)) * 6.28, 0., 1.) for _ in range(2)]); return (x * .5 + fil(noise(n, seed), ('hp', 5000)) * np.exp(-t / .0022).astype(np.float32) * 1.1) * vel * .8
def flute(notes, vel=1., breath=.5, seed=1):                                # an alto flute, more air than tone; it gets lonely easily
    d = sum(s for _, s in notes); n = int((d + .9) * SR); t = np.arange(n) / SR; m, g, age = line(notes, n, .045); vib = np.clip((age - .35) / .7, 0, 1); f = hz(m + .16 * vib * np.sin(2 * np.pi * 4.9 * t + .7 * np.sin(1.1 * t)) - .5 * np.exp(-age / .045)); p = 2 * np.pi * np.cumsum(f) / SR
    sw = .82 + .18 * np.sin(2 * np.pi * 4.9 * t - .6 + .7 * np.sin(1.1 * t)) * vib; x = np.sin(p) + .34 * vel * np.sin(2 * p + .4) + .13 * vel * np.sin(3 * p) + .04 * np.sin(4 * p); ns = noise(n, seed); air = svf(ns, f, 14., 1) * 2.6 + svf(ns, f * 2, 11., 1) * 1.3 + fil(ns, ('bp', 3300, .7)) * .5; chiff = (1 + 2.2 * np.exp(-age / .05)).astype(np.float32)
    return fil(pan2((x * sw).astype(np.float32), 0.) * .30 + air * breath * .34 * chiff, ('hp', 170)) * (g ** 1.5 * np.minimum(1, (n - np.arange(n)) / (SR * .5))).astype(np.float32) * .55 * vel
def solo(notes, vel=1., low=0., port=.055, seed=1, shape=None):                         # one string player, close; low 0 violin, 1 cello
    d = sum(s for _, s in notes); n = int((d + .8) * SR); t = np.arange(n) / SR; m, g, age = line(notes, n, port); vib = np.clip((age - .16) / .5, 0, 1); f = hz(m + .24 * vib * np.sin(2 * np.pi * 5.6 * t + .8 * np.sin(1.7 * t))); x = ens(f, 1, 0., 0., 5., 0., 0, 0., .0, seed) + .5 * ens(f * 1.0011, 2, 3., 3., 4.6, .2, 0, .5, .02, seed + 1)
    e = (g ** 1.2 * (.80 + .20 * np.minimum(1, age / .10)) * (1 - .10 * np.clip(age / 3, 0, 1))).astype(np.float32); e *= np.minimum(1, (n - np.arange(n)) / (SR * .6)).astype(np.float32); e = e if shape is None else e * env(n, *shape); y = svf(x, (f * 1.4 + 1500 + 4200 * vel * e).astype(np.float64), .7, 0)
    res = ((105, 1.5, 4), (225, 2., 4), (430, 2., 3), (1500, 1.4, 2.5), (2600, 1.6, 2)) if low else ((285, 2., 4), (470, 2.4, 4), (1050, 1.5, -3), (2900, 1.2, 5)); y = fil(y, *[('pk', a, b, c) for a, b, c in res], ('hs', 8000, .7, -5), ('hp', 60 if low else 170)); return (y * .34 + fil(noise(n, seed + 7), ('bp', 3400, .8)) * .035) * e * vel
def mallet(m, vel=1., metal=0., seed=1):                                    # wood on wood, or on metal: the teeth of the clockwork
    f = hz(m); r = rng(seed); d = (1.1 + 1.6 * metal); n = int(d * SR); t = np.arange(n) / SR; q = (220 / f) ** .5; fr = f * np.array([1, 3.93 + .07 * metal, 9.24, 13.3 + metal * 3]); k = fr < 15000; am = np.array([1., .34 + .3 * metal, .16 + .1 * metal, .06])[k] * np.array([1, vel, vel, vel])[k]; dc = np.array([.30, .075, .030, .012])[k] * q * (1 + 3.2 * metal)
    x = np.stack([partials(n, fr[k] * (1 + r.normal(size=k.sum()) * .001), am, dc, r.random(k.sum()) * .5, 0., 1.) for _ in range(2)]); return (x * .72 + fil(noise(n, seed), ('bp', 1500 + 1200 * metal, .8)) * np.exp(-t / .006).astype(np.float32) * 1.3 * vel) * vel * .8
def clank(vel=1., f=520., d=.5, seed=1):                                    # iron
    n = int(d * SR); r = rng(seed); t = np.arange(n) / SR; k = METAL[:14] * f; k = k[k < 16000]; j = len(k); x = np.stack([partials(n, k * (1 + r.normal(size=j) * .006), r.uniform(.4, 1.1, j), d * .26 / (1 + .16 * np.arange(j)), r.random(j) * 6.28, .02, .01) for _ in range(2)]) * .3
    return np.tanh((x + fil(noise(n, seed), ('hp', 1800)) * np.exp(-t / .004).astype(np.float32) * 2.2) * 1.7) * .62 * vel
def timp(m, vel=1., d=2.8, seed=1):                                         # a drum with a note
    n = int(d * SR); r = rng(seed); f = hz(m); t = np.arange(n) / SR; fr = f * np.array([1, 1.504, 1.742, 2., 2.245, 2.494, 2.98, 3.5]); am = np.array([1., .72, .25, .44, .18, .22, .12, .07]); dc = d * np.array([.30, .22, .08, .15, .07, .10, .05, .04]); x = np.stack([partials(n, fr * (1 + r.normal(size=8) * .0015), am, dc, r.random(8) * .8, .05 * vel, .04) for _ in range(2)])
    return np.tanh((x * .75 + fil(noise(n, seed), ('lp', 700), ('hp', 60)) * np.exp(-t / .016).astype(np.float32) * 2.4 * vel) * (1 + .6 * vel)) * .60 * vel
def thunder(d, vel=1., seed=1):                                             # lightning a long way down
    n = int(d * SR); r = rng(seed); t = np.arange(n) / SR; e = np.zeros(n)
    for q, a in [(0., 1.)] + [(x, r.uniform(.3, .9)) for x in np.sort(r.uniform(.12, d * .45, 5))]: k = np.maximum(0, t - q); e += (t >= q) * a * np.minimum(1, k / .012) * np.exp(-k / (.22 + .16 * d))
    x = noise(n, seed); y = svf(x, 60 + 520 * np.exp(-t / .5) + 90 * e, .8, 0) * 3.2 + svf(x, 300 + 1500 * np.exp(-t / .08), .9, 1) * np.exp(-t / .16).astype(np.float32) * .8; return np.tanh(y * e.astype(np.float32) * 1.4) * .8 * np.minimum(1, (n - np.arange(n)) / (SR * .4)).astype(np.float32) * vel
def breath(d, vel=1., lo=300., hi=2500., rate=.4, q_=1.4, shape=None, seed=1):   # moving air: wind, a lost atmosphere, the solar wind
    n = int(d * SR); t = np.arange(n) / SR; r = rng(seed); u = .5 + .5 * (.6 * np.sin(2 * np.pi * rate * t + r.random() * 6) + .4 * np.sin(2 * np.pi * rate * 2.37 * t + r.random() * 6)); x = svf(noise(n, seed), lo * (hi / lo) ** u, q_, 1); return norm(x, .1) * env(n, *(shape or [(0, 0), (d * .3, 1), (d * .7, 1), (d, 0)])) * (.55 + .45 * u).astype(np.float32) * vel
def whistler(d, vel=1., f0=6200., f1=420., seed=1):                         # what lightning becomes after a journey along the Earth's magnetic field: the high notes arrive first
    n = int(d * SR); t = np.arange(n) / SR; b = d / (np.sqrt(f0 / f1) - 1); f = (b * np.sqrt(f0) / (t + b)) ** 2; x = np.sin(2 * np.pi * np.cumsum(f) / SR) * .16 + svf(noise(n, seed), f, 34., 1)[0] * .9; e = env(n, (0, 0), (.03, 1), (d * .6, .7), (d, 0)); return pan2((x * e).astype(np.float32), 0.) * vel
def dawn(d, vel=1., shape=None, seed=1):                                    # and the magnetosphere's own birdsong, the dawn chorus
    n = int(d * SR); r = rng(seed); out = np.zeros((2, n), np.float32)
    for t0 in np.sort(r.uniform(0, max(.1, d - .5), int(d * 7))): k = int(r.uniform(.09, .34) * SR); f0 = r.uniform(700, 1900); u = np.arange(k) / k; x = np.sin(2 * np.pi * np.cumsum(f0 * (1 + r.uniform(.4, 1.3) * u ** 1.8)) / SR) * np.sin(np.pi * u) ** 1.5 * r.uniform(.2, 1.); i = int(t0 * SR); e = min(n, i + k); out[:, i:e] += pan2(x[:e - i].astype(np.float32), r.uniform(-.9, .9))
    return out * .2 * env(n, *(shape or [(0, 0), (d * .3, 1), (d * .7, 1), (d, 0)])) * vel
def clockup(d, r0, r1, hold, vel=1., seed=1):                               # a clock running faster and faster until its ticks fuse into a note
    n = int((d + hold) * SR); t = np.arange(n) / SR; u = np.clip((t - 2) / (d - 2), 0, 1); rate = r0 * (r1 / r0) ** (u ** 1.35); ph = np.cumsum(rate) / SR; k = np.flatnonzero(np.diff(np.floor(ph), prepend=-1) > 0); x = np.zeros((2, n), np.float32)
    for i, j in enumerate(k): x[:, j] += np.array([1., .55] if i % 2 else [.55, 1.], np.float32) / max(1., rate[j] / 3) ** .42
    q = int(.16 * SR); w = np.arange(q) / SR; g = np.sin(2 * np.pi * 587.3 * w) * np.exp(-w / .012) + .8 * np.sin(2 * np.pi * 1318.5 * w) * np.exp(-w / .007) + .9 * np.sin(2 * np.pi * 146.8 * w) * np.exp(-w / .030) + rng(seed).normal(size=q) * np.exp(-w / .0015) * .6; y = np.stack([oaconvolve(x[c], g)[:n] for c in range(2)]).astype(np.float32)
    e = env(n, (0, 1), (d, 1), (d + hold * .3, .75), (d + hold, 0)); return fil(y, ('hs', 5000, .7, -4)) * e * .62 * vel
def current(m, d, vel=1., mel=((0., 8.), (1., 8.)), shape=None, seed=1):     # a million amperes singing: one buzzing note whose own overtones carry the tune
    n = int(d * SR); t = np.arange(n) / SR; r = rng(seed); f = hz(m) * (1 + .0008 * np.sin(2 * np.pi * .7 * t)); x = ens(f, 3, 2.5, 2., 3., .1, 0, .7, 0., seed); a, h = zip(*mel); h = np.asarray(h, float)[np.clip(np.searchsorted(a, t, 'right') - 1, 0, len(h) - 1)]; k = int(.05 * SR); w = np.hanning(2 * k + 1); h = oaconvolve(np.pad(h, (k, k), 'edge'), w / w.sum(), 'valid')[:n]
    y = svf(x, f * h, 30., 1) * 7. + svf(x, f * h * 2, 24., 1) * 2.4 + svf(x, f * 3.02, 9., 1) * .6 + .10 * fil(x, ('lp', 900)); sp = svf(noise(n, seed + 2), np.full(n, 4200.), 1.2, 1) * (np.maximum(0, np.sin(2 * np.pi * hz(m) * t)) ** 12).astype(np.float32); am = (.82 + .18 * np.sin(2 * np.pi * 9.3 * t + 2 * np.sin(1.9 * t))).astype(np.float32)
    return norm(y + sp * .8, .1) * am * env(n, *(shape or [(0, 0), (d * .2, 1), (d * .85, 1), (d, 0)])) * vel
def boil(d, vel=1., rate=11., lo=46., shape=None, seed=1):                  # cells of gas wider than worlds, coming up
    n = int(d * SR); r = rng(seed); out = np.zeros((2, n), np.float32)
    for t0 in r.uniform(0, d - .7, int(d * rate)): z = r.random() ** 2; k = int((.10 + .42 * (1 - z)) * SR); u = np.arange(k) / k; f0 = lo * (1 + 5.5 * z); x = np.sin(2 * np.pi * np.cumsum(f0 * (.75 + 1.1 * u ** 2.2)) / SR) * np.minimum(1, u * 9) * (1 - u) ** 1.3 * r.uniform(.3, 1.) * (1 - .45 * z); i = int(t0 * SR); e = min(n, i + k); out[:, i:e] += pan2(np.tanh(x[:e - i] * 2.4).astype(np.float32), r.uniform(-.8, .8))
    return (out * .22 + svf(noise(n, seed + 1), np.full(n, 120.), .8, 0) * .25) * env(n, *(shape or [(0, 0), (d * .3, 1), (d * .9, 1), (d, 0)])) * vel
def fire(d, vel=1., shape=None, seed=1):                                    # roar and crackle
    n = int(d * SR); r = rng(seed); t = np.arange(n) / SR; x = svf(noise(n, seed), 420 + 260 * np.sin(2 * np.pi * .9 * t + 2 * np.sin(1.3 * t)), .7, 0) * 1.1; c = np.zeros((2, n), np.float32); j = r.integers(0, n, int(d * 42)); c[r.integers(0, 2, len(j)), j] = r.exponential(1., len(j)) * r.choice([-1, 1], len(j)); q = np.arange(int(.03 * SR)) / SR; h = np.exp(-q / .0035) * r.normal(size=len(q))
    return (x + np.stack([oaconvolve(c[k], h)[:n] for k in range(2)]).astype(np.float32) * .16) * env(n, *(shape or [(0, 0), (d * .3, 1), (d * .9, 1), (d, 0)])) * .6 * vel
def tear(d, vel=1., lo=240., hi=4200., shape=None, seed=1):                 # something enormous coming loose along a seam
    n = int(d * SR); r = rng(seed); t = np.arange(n) / SR; u = t / d; k = np.cumsum(r.uniform(.003, .016, int(d * 130)) * SR).astype(int); g = np.interp(np.arange(n), k, r.random(len(k)) ** 2.2); x = noise(n, seed) * g.astype(np.float32) * 3; y = svf(x, lo * (hi / lo) ** (u ** .8), 1.2, 1) + svf(x, np.full(n, 160.), .9, 0) * 1.4
    return np.tanh(y * 1.8) * .5 * np.minimum(1, t / .003).astype(np.float32) * env(n, *(shape or [(0, 1), (.5, .55), (d * .92, 1), (d, 0)])) * vel
def blast(d, vel=1., top=16000., fall=1.1, floor=75., seed=1):              # a star, all at once
    n = int(d * SR); t = np.arange(n) / SR; x = noise(n, seed); turb = (1 + .45 * np.sin(2 * np.pi * 3.1 * t + 3 * np.sin(2.2 * t)) * (1 - np.exp(-t / .6)) + .25 * np.sin(2 * np.pi * 7.7 * t + 2 * np.sin(5 * t)) * (1 - np.exp(-t))).astype(np.float32)
    fc = floor + top * np.exp(-t / fall) + 900 * np.exp(-t / (fall * 3)); y = svf(x, fc, .7, 0) * np.minimum(9., (14000 / fc) ** .42).astype(np.float32) * 1.5; s = np.sin(2 * np.pi * np.cumsum(23 + 75 * np.exp(-t / .16)) / SR) * np.exp(-t / (d * .16)); e = (.30 * np.exp(-t / .30) + .70 * np.exp(-t / (d * .30))) * np.minimum(1, t / .0012) * np.minimum(1, (n - np.arange(n)) / (SR * .5))
    return (np.tanh(y * turb * 1.6) * .9 * e.astype(np.float32) + pan2((np.tanh(s * 2.2) * .34).astype(np.float32), 0.)) * .7 * vel
def rings(d=2.9, at=1.4, vel=1., n_=620, seed=1):                           # between the boulders: thousands of tons of ice going by on both sides
    n = int((d + .5) * SR); r = rng(seed); out = np.zeros((2, n), np.float32); T = np.clip(at + r.normal(size=n_) * d * .21, 0, d); t = np.arange(n) / SR
    for t0 in T:
        big = r.random() ** 3; f0 = 3600 * (1 - big) ** 1.5 + r.uniform(260, 900); k = int((.03 + .16 * big) * SR); fr = f0 * np.array([1, 1.58, 2.24, 2.92, 3.61]); fr = fr[fr < 17000]; x = partials(k, fr, r.uniform(.3, 1., len(fr)), (.006 + .034 * big) / (1 + .4 * np.arange(len(fr))), r.random(len(fr)) * 6.28, .15, .006); i = int(t0 * SR); e = min(n, i + k); c = np.exp(-((t0 - at) / (d * .22)) ** 2); out[:, i:e] += pan2(x[:e - i], np.clip(r.uniform(-1, 1) * 1.3, -1, 1)) * (.12 + .5 * c) * r.uniform(.3, 1.) * (.5 + big)
    for j in range(16):                                                      # the near ones have air, and a pitch that drops as they pass
        t0 = np.clip(at + r.normal() * d * .20, .12, d - .1); w = r.uniform(.035, .09); u = (t - t0) / w; g = np.exp(-u * u); f = 1500 * r.uniform(.5, 1.6) * (1 - .45 * np.tanh(u)); s = 1 if j % 2 else -1; m = svf(noise(n, seed + j, 1), f, 2.2, 1)[0] * g.astype(np.float32); p = np.clip(s * (.2 + .8 * np.clip(.5 + u * .5, 0, 1)), -1, 1); out += np.stack([m * np.cos((p + 1) * np.pi / 4), m * np.sin((p + 1) * np.pi / 4)]).astype(np.float32) * 1.6
    e = np.exp(-((t - at) / (d * .24)) ** 2).astype(np.float32); return np.tanh((out + svf(noise(n, seed + 50), 700 + 5200 * e.astype(np.float64), .9, 1) * e * .7) * 1.5) * .6 * vel
def chirp(d, f1, vel=1., p=.5, seed=1):                                     # two black holes falling together, in the shape general relativity gives it: pitch grows as (time left) to the -3/8
    n = int(d * SR); tau = np.maximum(d - np.arange(n) / SR, 9e-4); f = f1 * tau ** -.375; ph = 2 * np.pi * np.cumsum(f) / SR; a = (tau ** -p) / (.02 ** -p); a = np.minimum(a, 1.15); br = np.clip(.4 + a * 1.2, 0, 1); out = np.zeros((2, n), np.float32)
    for h, g in ((1, 1.), (2, .55), (3, .30), (4, .22), (6, .12)): out += np.stack([np.sin(h * ph), np.sin(h * ph + 1.35)]).astype(np.float32) * (g * (br if h > 1 else np.ones(n))).astype(np.float32)
    orb = .72 + .28 * np.sin(ph / 16); return np.tanh(out * 1.3) * (a * orb).astype(np.float32) * np.minimum(1, (n - np.arange(n)) / (SR * .003)).astype(np.float32) * .62 * vel
def ringdown(d, f=138.6, tau=1.25, vel=1., seed=1):                         # and the sound of space settling afterwards
    n = int(d * SR); t = np.arange(n) / SR; out = np.zeros((2, n), np.float32); r = rng(seed)
    for h, a, k in ((1, 1., 1.), (1.503, .5, .62), (2.01, .45, .5), (2.99, .25, .33), (.5, .8, 1.15), (4.2, .16, .22), (6.3, .10, .14)):
        for c in range(2): out[c] += (a * np.exp(-t / (tau * k)) * np.sin(2 * np.pi * f * h * (1 + .010 * np.exp(-t / 1.2) * np.sin(2 * np.pi * 6.2 * t + c * np.pi)) * t + r.random() * .6)).astype(np.float32)
    sh = np.stack([1 + .55 * np.exp(-t / 2.4) * np.sin(2 * np.pi * (8.5 * t - .75 * t * t * (t < 5)) + c * np.pi * .5) for c in range(2)]).astype(np.float32); return np.tanh(out * sh * 1.1) * .55 * np.minimum(1, t / .0015).astype(np.float32) * np.minimum(1, (n - np.arange(n)) / (SR * .5)).astype(np.float32) * vel
def whisper(d, vel=1., nv=7, shape=None, seed=1):                           # voices with no words in them
    n = int(d * SR); r = rng(seed); out = np.zeros((2, n), np.float32); w = np.hanning(int(.035 * SR)); w /= w.sum()
    for v in range(nv):
        x = noise(n, seed * 31 + v, 1)[0]; k = np.concatenate([[0], np.cumsum(r.uniform(.07, .24, int(d * 9)))]); ch = r.integers(0, 6, len(k)); i = np.searchsorted(k, np.arange(n) / SR, 'right') - 1; amp = (r.random(len(k)) ** 1.5 * (r.random(len(k)) > .22))[i]; y = np.zeros(n)
        for c, vw in enumerate(('a', 'o', 'u', 'e', 'S', 'F')): g = oaconvolve((ch[i] == c) * amp, w, 'same'); s = fil(x, ('hp', 4800 if vw == 'S' else 2300), ('lp', 9500)) * .30 if vw in 'SF' else sum(fil(x, ('bp', fo * (1.05 + .12 * (v % 3)), q * 1.4)) * a for fo, a, q in VOW[vw][:4]) * 1.5; y += s * g
        out += pan2(y.astype(np.float32), r.uniform(-.95, .95))
    return norm(out, .1) * env(n, *(shape or [(0, 0), (d * .4, 1), (d * .8, 1), (d, 0)])) * vel
def pulsar(vel=1., side=0, seed=1):                                         # a beam of the neutron star going by: iron, a jolt, nothing human
    n = int(.62 * SR); t = np.arange(n) / SR; s = np.tanh(np.sin(2 * np.pi * np.cumsum((58 if side else 46) * (1 + 2.6 * np.exp(-t / .012))) / SR) * 3.2) * np.exp(-t / .085); z = np.sign(np.sin(2 * np.pi * (185 if side else 131) * t)) * np.exp(-t / .045) * .7; c = clank(1., 860. if side else 610., .34, seed); y = pan2((s * .60 + z).astype(np.float32), .0); y[:, :c.shape[1]] += c * 1.05
    return np.tanh((y + fil(noise(n, seed), ('bp', 3000, .5)) * np.exp(-t / .010).astype(np.float32) * 1.8) * 1.6) * .6 * np.minimum(1, t / .0008).astype(np.float32) * vel
def beam(d=.58, vel=1., hi=6500., seed=1):                                  # the light of it sweeping from left to right, brightest half way
    n = int(d * SR); u = np.arange(n) / n; g = np.exp(-((u - .5) / .13) ** 2); m = svf(noise(n, seed, 1), 300 + hi * g, 2.4, 1)[0] * g; p = (u + 0) * np.pi / 2; return np.stack([m * np.cos(p), m * np.sin(p)]).astype(np.float32) * 1.1 * vel

# ---------- rooms and the final mix
# ---------- made for the second cut: a comet on Jupiter, the Solar System, the galaxy torn by the wind, and the way home
def impact(size=1., vel=1., seed=1):                                        # a mountain at sixty kilometres a second into a world with no ground: a crack, a planet struck like a bell, and the plume going up
    r = rng(seed); d = 1.6 + 3.2 * size; n = int(d * SR); t = np.arange(n) / SR; f = 58 / (1 + .9 * size); s = np.sin(2 * np.pi * np.cumsum(f * (1 + 3.4 * np.exp(-t / .035) + .5 * np.exp(-t / .22))) / SR) * np.exp(-t / (.30 + .75 * size))
    crack = fil(noise(n, seed), ('hp', 900)) * (np.exp(-t / .004) * 2.6 + .5 * np.exp(-t / .05)).astype(np.float32); fr = 118 / (1 + .5 * size) * np.array([1, 1.506, 1.742, 2.21, 2.76, 3.33, 4.17, 5.43, 6.8]) * (1 + r.normal(size=9) * .01)
    ring = np.stack([partials(n, fr * (1 + r.normal(size=9) * .002), np.array([1, .8, .5, .6, .4, .35, .25, .2, .12]), d * np.array([.30, .24, .2, .15, .12, .1, .07, .05, .04]), r.random(9) * 6.28, .10, .05) for _ in range(2)])
    plume = svf(noise(n, seed + 3), 160 + 2600 * size * (1 - np.exp(-t / .5)) * np.exp(-t / (.5 + .7 * size)) + 90, 1.1, 1) * ((1 - np.exp(-t / .10)) * np.exp(-t / (.35 + .55 * size))).astype(np.float32) * 3.2
    x = pan2(np.tanh(s * 2.6).astype(np.float32) * .42, 0.) + ring * .62 + crack * 1.5 * (.5 + .5 * size) + plume * 2.6 * size ** .6; return np.tanh(x * (1. + .8 * size)) * np.minimum(1, (n - np.arange(n)) / (SR * .3)).astype(np.float32) * .72 * vel
def pizz(m, vel=1., d=1.1, seed=1):                                         # a whole section plucking: a thud of fingers, then a note already leaving
    n = int(d * SR); r = rng(seed); f = hz(m); t = np.arange(n) / SR; out = np.zeros((2, n), np.float32); k = np.arange(1, 10); k = k[f * k < 9000]; tau = .30 * (220 / f) ** .55
    for i in range(4): o = int(abs(r.normal()) * .004 * SR); x = partials(n - o, f * k * (1 + r.normal() * .0022) * (1 + 6e-4 * k * k) ** .5, vel ** (.25 * (k - 1)) * np.array([1, .9, .55, .42, .25, .2, .12, .1, .06])[:len(k)], tau / (1 + .42 * (k - 1)), r.random(len(k)) * .6, .012, .02); out[:, o:] += pan2(x, r.uniform(-.6, .6)) * .5
    return fil(out + fil(noise(n, seed + 2), ('bp', 1300 + f, .8)) * np.exp(-t / .006).astype(np.float32) * .8, ('pk', 260, 1.2, 3.), ('pk', 1100, 1.2, 2.), ('hp', max(35, f * .6))) * .72 * vel
def tine(m, vel=1., d=2.6, seed=1):                                         # the comb of a music box
    n = int(d * SR); r = rng(seed); f = hz(m); t = np.arange(n) / SR; fr = f * np.array([1, 2.0, 3.01, 6.27, 9.4]); k = fr < 16000; x = np.stack([partials(n, fr[k] * (1 + r.normal(size=k.sum()) * .0007), np.array([1, .22, .12, .20, .06])[k], d * np.array([.34, .20, .12, .05, .03])[k] * (700 / f) ** .3, r.random(k.sum()) * .4, 0., 1.) for _ in range(2)])
    return (x * .6 + fil(noise(n, seed), ('bp', 4200, 1.2)) * np.exp(-t / .003).astype(np.float32) * .7 + fil(noise(n, seed + 1), ('bp', 700, 1.)) * np.exp(-t / .012).astype(np.float32) * .5) * .6 * vel
def bronze(m, vel=1., d=5., seed=1):                                        # a great bell, rung in earnest: the clapper, the hum an octave below, and the minor third no one ever tuned away
    n = int(d * SR); r = rng(seed); f = hz(m); t = np.arange(n) / SR; fr = f * np.array([.5, 1, 1.2, 1.5, 2, 2.5, 2.67, 3.0, 4.03, 5.1, 6.3]); k = fr < 14000; z = k.sum(); am = np.array([.55, .8, .55, .30, 1., .32, .3, .42, .34, .2, .14])[:z] * vel ** (.18 * np.arange(z)); dc = d * np.array([.42, .24, .20, .13, .12, .08, .07, .06, .045, .03, .02])[:z]
    x = np.stack([partials(n, fr[:z] * (1 + r.normal(size=z) * .0012), am, dc, r.random(z) * 6.28, 0., 1.) for _ in range(2)]); return np.tanh((x * .42 + fil(noise(n, seed), ('bp', 2600, .8)) * np.exp(-t / .007).astype(np.float32) * 1.6) * 1.3) * np.minimum(1, (n - np.arange(n)) / (SR * .2)).astype(np.float32) * .5 * vel
def comet(d, m, vel=1., seed=1):                                            # comes from nowhere, screams round the Sun at its middle, and is gone: pitch and light both follow its speed
    n = int(d * SR); t = np.arange(n) / SR - d / 2; r = rng(seed); sp = 1 / (1 + (t / .16) ** 2) ** (1 / 3.); f = hz(m - 19 + 26 * sp); p = 2 * np.pi * np.cumsum(f) / SR; e = (sp ** 2.2 * np.minimum(1, (d / 2 - np.abs(t)) / .2)).astype(np.float32)
    x = np.sin(p) + .5 * np.sin(2.003 * p + 1) + .22 * np.sin(3.01 * p); fz = svf(noise(n, seed), f * 1.5, 5., 1) * 2.2 + svf(noise(n, seed + 1), np.minimum(16000, f * 5), 1.2, 1) * .8 * np.maximum(0, np.sin(2 * np.pi * 23 * t + 3 * np.sin(9 * t))).astype(np.float32); q = np.clip(t / (d / 2) * 1.6, -1, 1) * (1 if r.random() < .5 else -1)
    return (np.stack([x * np.cos((q + 1) * np.pi / 4), x * np.sin((q + 1) * np.pi / 4)]).astype(np.float32) * .34 + fz * np.stack([1 - q * .7, 1 + q * .7]).astype(np.float32)) * e * .5 * vel
def streak(m, side, vel=1., d=.55, seed=1):                                 # a star going by a traveller: it comes from ahead a fifth too high and leaves at the edge a fifth too low
    n = int(d * SR); t = np.arange(n) / SR; u = (t - d * .45) / (d * .13); f = hz(m - 7 * np.tanh(u)); p = 2 * np.pi * np.cumsum(f) / SR; e = (np.exp(-.5 * (u / 1.5) ** 2) * np.minimum(1, t / .01)).astype(np.float32); w = side * (1 / (1 + np.exp(-u * 1.4)))
    x = np.sin(p) + .35 * np.sin(2 * p) + .12 * np.sin(3 * p); a = svf(noise(n, seed), f * 2.2, 2.5, 1); return (np.stack([x * np.cos((w + 1) * np.pi / 4), x * np.sin((w + 1) * np.pi / 4)]).astype(np.float32) + a * np.stack([1 - w, 1 + w]).astype(np.float32) * .8) * e * .4 * vel
def daf(kind=0, vel=1., seed=1):                                            # a big frame drum with rings on the inside: 0 the open palm in the middle, 1 the fingers at the rim, 2 the rings shaken
    n = int((.9, .35, .30)[kind] * SR); r = rng(seed); t = np.arange(n) / SR; j = np.stack([partials(n, r.uniform(3800, 9800, 16), r.uniform(.3, 1., 16), r.uniform(.02, .09, 16), r.random(16) * 6.28, 0., 1.) for _ in range(2)]) * .10
    if kind == 2: return j * (np.minimum(1, t / .03) * 1.6).astype(np.float32) * vel
    f = (71, 205)[kind] * (1 + r.normal() * .015); x = partials(n, f * np.array([1, 1.59, 2.14, 2.65, 3.16]), np.array(((1., .4, .25, .12, .1), (.7, .8, .6, .5, .4))[kind]), np.array(((.22, .12, .08, .05, .04), (.05, .05, .04, .03, .03))[kind]), r.random(5), .35 * (kind == 0), .02)
    return (pan2(np.tanh((x + fil(noise(n, seed, 1)[0], ('bp', (600, 2700)[kind], .8)) * np.exp(-t / (.007, .010)[kind]) * (2., 3.4)[kind]) * 1.6), r.uniform(-.2, .2)) * .75 + j * (.7, 1.1)[kind]) * vel * .8
def sung(m, g, age, t, vow, seed, vel=1., deep=.42):                        # one human voice from its pitch: a buzz, a throat, and a vibrato that only comes when the note is held
    n = len(t); vib = np.clip((age - .30) / .55, 0, 1); f = hz(m + deep * vib * np.sin(2 * np.pi * 5.35 * t + .5 * np.sin(1.3 * t)) + .06 * np.sin(2 * np.pi * .7 * t + seed) - .55 * np.exp(-age / .045)); p = 2 * np.pi * np.cumsum(f) / SR; F1, F2, F3 = dict(a=(820, 1250, 2900), o=(520, 900, 2750), u=(400, 760, 2650))[vow]
    F1 = np.maximum(F1, f * 1.04); x = np.zeros(n); bright = .62 + .38 * vel * g                          # a soprano opens her mouth until the first resonance sits on the note
    for h in range(1, 15):
        fh = f * h; a = (1 / (1 + ((fh - F1) / (110 + .10 * F1)) ** 2) + .55 / (1 + ((fh - F2) / 150) ** 2) + .30 / (1 + ((fh - F3) / 260) ** 2) + .05) * bright ** (h - 1) / h ** .35; x += a * np.sin(h * p + .3 * h) * (fh < 9000)
    b = svf(noise(n, seed), np.maximum(900., f * 2.), 1.4, 1) * .16; return x * g ** 1.3 * (1 + .10 * vib * np.sin(2 * np.pi * 5.35 * t + 1.)), b * g ** .8
def voice(notes, vel=1., vow='a', shape=None, radio=0., seed=1, port=.07):  # a woman, alone. radio 1: the same voice from the edge of the Solar System, through twenty-three watts and a scratched record
    d = sum(s for _, s in notes); n = int((d + .9) * SR); t = np.arange(n) / SR; m, g, age = line(notes, n, port); x, b = sung(m, g, age, t, vow, seed, vel); e = np.minimum(1, (n - np.arange(n)) / (SR * .7)); e = e * (env(n, *shape) if shape else 1.)
    y = (x * .30 * e).astype(np.float32); y = pan2(y, 0.) + b * (e * .5).astype(np.float32)[None]
    if not radio: return fil(y, ('hp', 180), ('pk', 3000, 1.2, 2.5), ('hs', 9000, .7, 2.)) * .62 * vel
    r = rng(seed + 5); z = fil(np.tanh(y.mean(0) * 2.6)[None], ('hp', 520), ('hp', 520), ('lp', 2300), ('lp', 2300))[0] * 1.5; hole = np.ones(n); w = .93 + .07 * np.sin(2 * np.pi * .9 * t)                      # it fades with the turning of the dish
    for _ in range(int(d * 2.2)): i = int(r.integers(0, n)); k = int(r.uniform(.012, .06) * SR); hole[i:i + k] *= r.uniform(.05, .5)
    hole = np.convolve(hole, np.ones(180) / 180, 'same'); c = np.zeros(n); i = r.integers(0, n, int(d * 16)); c[i] = r.standard_normal(len(i)) * r.random(len(i)) ** 3 * 2.4; c = fil(c, ('bp', 1700, 1.2)); return pan2((z * w * hole + c * radio).astype(np.float32), 0.) * .62 * vel
def reed(notes, vel=1., seed=1, port=.06):                                  # an old double reed out of apricot wood: hollow, cylindrical, close to weeping
    d = sum(s for _, s in notes); n = int((d + .6) * SR); t = np.arange(n) / SR; m, g, age = line(notes, n, port); vib = np.clip((age - .25) / .5, 0, 1); f = hz(m + .32 * vib * np.sin(2 * np.pi * 5.0 * t + .9 * np.sin(1.9 * t)) - .9 * np.exp(-age / .06)); x = ens(f, 1, 0., 0., 5., 0., 1, 0., 0., seed) + .35 * ens(f * 1.002, 1, 0., 3., 4.4, .1, 1, 0., 0., seed + 1)
    e = (g ** 1.2 * (.86 + .14 * vib * np.sin(2 * np.pi * 5.0 * t + .8)) * np.minimum(1, (n - np.arange(n)) / (SR * .4))).astype(np.float32); y = svf(x, (f * 2.2 + 900 + 1500 * vel * e).astype(np.float64), .8, 0); y = fil(y, ('pk', 520, 1.4, 6.), ('pk', 1150, 1.6, 5.), ('pk', 2700, 1.4, -4.), ('hp', 190), ('hs', 6000, .7, -8)); return (y * .30 + svf(noise(n, seed + 7), np.maximum(700., f * 3), 1.2, 1) * .06) * e * vel
def crab(d, vel=1., f=30.87, seed=1, shape=None, f1=None):                           # thirty flashes a second: a neutron star turning so fast that its beat is a note
    n = int(d * SR); t = np.arange(n) / SR; ph = (f * t if f1 is None else np.cumsum(f * (f1 / f) ** (t / d)) / SR) % 1.; a = np.exp(-ph / .035) + .6 * np.exp(-((ph - .42) % 1.) / .05); ns = noise(n, seed); fc = 700 + 2600 * (.5 + .5 * np.sin(2 * np.pi * .55 * t - 1.4)) ** 2; x = svf(ns * (a * 3.).astype(np.float32), fc, 2.2, 1) * 1.5 + pan2(np.tanh((a - .25) * 2.2).astype(np.float32), 0.) * .5
    return fil(np.tanh(fil(x, ('hp', 45), ('pk', 95, 1., 5.), ('pk', 1900, 1.2, 4.)) * 1.5), ('hs', 9000, .7, -4)) * env(n, *(shape or [(0, 0), (.006, 1), (d * .7, .8), (d, 0)])) * .5 * vel
def unfold(d, notes, frm=74., open_=1.15, vel=1., shape=None, seed=1):      # everything there will ever be, starting from one note: every line leaves it and spreads to its own place
    n = int(d * SR); t = np.arange(n) / SR; r = rng(seed); out = np.zeros((2, n), np.float32); k = np.clip(t / open_, 0, 1); e = env(n, *(shape or [(0, 0), (.02, .35), (open_, 1.), (d * .8, .8), (d, 0)]))
    for j, m in enumerate(notes):
        w = k ** r.uniform(1.6, 3.2); w = w * w * (3 - 2 * w); f = hz(frm + (m - frm) * w + 1.6 * np.sin(np.pi * k) * np.sin(2 * np.pi * r.uniform(.6, 1.7) * t + r.random() * 6)); y = ens(f, 4, 9., 6., 5., .3, 0, .9, .0, seed + j); fc = (f * 1.8 + 500 + 6800 * vel * (.25 + .75 * k) * e).astype(np.float64); out += svf(y, fc, .65, 0) * (.8 if m < 45 else 1.) * (1. if m < 84 else .7)
    return fil(out, ('hp', 28), ('pk', 290, 1.2, -1.5), ('pk', 2800, 1., 2.)) * e / len(notes) ** .5 * .62 * vel
def passby(d, vel=1., f=150., side=1., grit=0., tone=.5, seed=1):           # something very large going out of the picture close by the lens: loudest at the middle of d, falling in pitch, and off to one side
    n = int(d * SR); t = np.arange(n) / SR; u = (t - d * .5) / (d * .13); a = 1 / (1 + u * u) ** 1.15 * np.minimum(1, np.minimum(t, d - t) / (d * .12)); dop = 2 ** (-.42 * np.tanh(u * .8)); w = side / (1 + np.exp(-u * 1.1)); L = np.stack([np.cos((w + 1) * np.pi / 4), np.sin((w + 1) * np.pi / 4)]).astype(np.float32)
    x = svf(noise(n, seed), f * dop * (1 + 1.6 * a), .8, 1) * 1.7 + svf(noise(n, seed + 1), f * 6 * dop * (1 + a), 1.1, 1) * .35; p = 2 * np.pi * np.cumsum(f * .5 * dop) / SR; s = np.tanh(1.5 * np.sin(p) + .6 * np.sin(1.498 * p + 1)) * tone * .45
    if grit: r = rng(seed + 9); c = np.zeros((2, n)); k = r.integers(0, n, int(d * 260)); c[r.integers(0, 2, len(k)), k] = r.standard_normal(len(k)) * r.random(len(k)) ** 2; x = x + fil(c, ('bp', 2300, .7)) * grit * 3.2
    return (x + s.astype(np.float32)) * L * (a ** 1.3).astype(np.float32) * vel
# ---------- made for version 47: what is left after the merger, metal under a bow for the giants, and boots on the Moon
def remains(d, f=34.65, vel=1., tau=2.6, seed=1):                           # after the loudest thing there is: one note under all hearing, and over it, so that a small speaker holds on to it as well, the ghost of its eighth and twelfth overtone
    n = int(d * SR); t = np.arange(n) / SR; r = rng(seed); ph = 2 * np.pi * np.cumsum(3.4 * np.exp(-t / 2.2) + .35) / SR; sh = 1 - .30 * np.exp(-t / 3.) * (.5 + .5 * np.sin(ph))          # space still shaking, ever slower
    x = np.stack([np.sin(2 * np.pi * f * t + .3 * c) + .30 * np.sin(4 * np.pi * f * t + c) for c in range(2)]) * np.exp(-t / tau) * sh; y = np.zeros((2, n))
    for h, a, k in ((8, 1., 1.7), (8.03, .55, 1.4), (12.02, .50, 1.2), (16.05, .16, .8)):
        for c in range(2): y[c] += a * np.sin(2 * np.pi * f * h * (1 + r.normal() * .0009) * t + r.random() * 6.28) * np.exp(-t / (tau * k))
    return ((x * .50 + y * .105 * (1 - .5 * (1 - sh))) * np.minimum(1, t / .25) * np.minimum(1, (n - np.arange(n)) / (SR * 1.2))).astype(np.float32) * vel
def groan(d, m, vel=1., bend=None, body=215., shape=None, seed=1):          # a hull of steel under a bow as long as a street: the string sticks and slips far below, but what sounds is the plate, between 200 and 900 hertz
    n = int(d * SR); t = np.arange(n) / SR; r = rng(seed); f = hz(m + (ramp(t, bend, .25) if bend else 0. * t) + .22 * np.sin(2 * np.pi * .37 * t + r.random() * 6)); bow = .72 + .28 * np.interp(t, np.arange(0, d + .3, .11), r.random(len(np.arange(0, d + .3, .11))))
    x = ens(f, 3, 8., 9., 3.1, .3, 0, .8, .05, seed) + noise(n, seed + 1) * 1.1; y = np.zeros((2, n), np.float32); k = f / f[0]
    for j, q in enumerate((1., 1.47, 1.83, 2.56, 3.39, 4.07)): y += svf(x, (body * q * (1 + .012 * np.sin(2 * np.pi * r.uniform(.15, .5) * t + r.random() * 6)) * k ** .5).astype(np.float64), 26., 1) * (1., .9, .75, .55, .32, .20)[j]
    return norm(fil(y, ('hp', 190, .7), ('lp', 1500, .7)), .1) * (bow * env(n, *(shape or [(0, 0), (d * .45, 1), (d * .7, .8), (d, 0)]))).astype(np.float32) * vel
def step(vel=1., seed=1):                                                   # one step on the Moon, heard from inside the suit: the heel goes in, dry powder gives way grain by grain, the toe follows, and the cloth of the leg swings on
    n = int(.62 * SR); t = np.arange(n) / SR; r = rng(seed); out = np.zeros((2, n), np.float32)
    for at, dur, a, k in ((0., .075, 1., 46), (.135, .10, .62, 40)):
        for t0 in at + dur * r.random(k) ** 1.5: j = int(r.uniform(.006, .016) * SR); u = np.arange(j) / SR; g = np.sin(2 * np.pi * r.uniform(260, 880) * u + r.random() * 6) * np.exp(-u / r.uniform(.0018, .0045)) * r.uniform(.3, 1.) * a; i = int(t0 * SR); out[:, i:i + j] += pan2(g.astype(np.float32), r.uniform(-.25, .25))
    ns = noise(n, seed + 3); press = svf(ns, 330 + 240 * np.exp(-t / .05), 1.1, 1) * (np.exp(-t / .045) + .5 * np.exp(-((t - .165) / .05) ** 2)).astype(np.float32); cloth = svf(ns[::-1], 520 + 260 * np.sin(2 * np.pi * 1.7 * t), 1.6, 1) * np.exp(-((t - .29) / .095) ** 2).astype(np.float32)
    return fil(out * .30 + press * .85 + cloth * .55, ('hp', 200, .7), ('lp', 1400, .7)) * np.minimum(1, t / .0015).astype(np.float32) * np.minimum(1, (n - np.arange(n)) / (SR * .1)).astype(np.float32) * vel

def room(rt, pre, size, seed, bright=1.):
    """A stereo impulse response: scattered early reflections, then noise whose bass outlives its treble."""
    n = int(max(rt) * 1.05 * SR); r = rng(seed); t = np.arange(n) / SR; out = np.zeros((2, n), np.float32); ed = [0, 160, 500, 1400, 3600, 8000, 0]; lv = np.array([1.1, 1., .85, .62 * bright, .34 * bright, .13 * bright])
    for c in range(2):
        w = r.standard_normal(n)
        for b in range(6): s = butter(2, ed[b + 1], 'low', fs=SR, output='sos') if b == 0 else butter(2, ed[b], 'high', fs=SR, output='sos') if b == 5 else butter(2, ed[b:b + 2], 'band', fs=SR, output='sos'); out[c] += (sosfilt(s, w) * np.exp(-6.91 * t / rt[b]) * lv[b]).astype(np.float32)
        out[c] *= np.minimum(1, t / size) ** 1.5; k = r.integers(int(.008 * SR), int(.09 * SR), 26); out[c, k] += (r.normal(size=26) * 14 * np.exp(-k / SR / .05)).astype(np.float32)
    out = np.pad(out, ((0, 0), (int(pre * SR), 0))); return fil(out / np.sqrt((out ** 2).sum() / 2), ('hp', 45))
def between(x, w=1 << 20):                                                 # the true peak around every sample, found between the samples at four times the rate
    n = x.shape[1]; pk = np.empty(n, np.float32)
    for i in range(0, n, w): a, b = max(0, i - 64), min(n, i + w + 64); y = np.abs(resample_poly(x[:, a:b], 4, 1, axis=1)).max(0).reshape(-1, 4).max(1); y = np.maximum(y, np.roll(y, 1)); pk[i:min(n, i + w)] = y[i - a:i - a + min(n, i + w) - i]
    return pk
def convolve(x, ir): return np.stack([oaconvolve(x[c], ir[c])[:x.shape[1]] for c in range(2)]).astype(np.float32)
