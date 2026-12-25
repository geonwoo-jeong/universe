"""The orchestra: plays recorded notes at any pitch, length and strength. One hall, fixed seats, so that it is the same orchestra from the first bar to the last."""
import json, os, functools, numpy as np
from numba import njit
from scipy.signal import butter, sosfilt
SR = 48000; HERE = os.path.dirname(os.path.abspath(__file__)); IDX = json.load(open(HERE + '/index.json'))
if os.path.exists(HERE + '/index_sf.json'): IDX.update({k: v for k, v in json.load(open(HERE + '/index_sf.json')).items() if k in ('aah', 'ooh', 'str1', 'str2')})
@functools.lru_cache(maxsize=420)
def wav(key): return np.load(HERE + '/cache/' + key + '.npy').astype(np.float32)
@njit(fastmath=True, cache=True)
def play(x, n, r, a, b, xf, st):                                           # n samples at speed r, from st; past b it goes back to a with a crossfade of xf samples (a < 0: no loop)
    out = np.zeros((2, n), np.float32); N = x.shape[1]; p = float(st)
    for i in range(n):
        if a >= 0 and p >= b: p -= b - a
        k = int(p)
        if k + 2 >= N: break
        f = p - k; k0 = k - 1 if k > 0 else 0
        for c in range(2):
            y0, y1, y2, y3 = x[c, k0], x[c, k], x[c, k + 1], x[c, k + 2]; v = y1 + .5 * f * (y2 - y0 + f * (2 * y0 - 5 * y1 + 4 * y2 - y3 + f * (3 * (y1 - y2) + y3 - y0)))
            if a >= 0 and p > b - xf:
                u = (p - (b - xf)) / xf; q = p - (b - a); j = int(q); g = q - j
                if j >= 0: v = v * np.cos(u * 1.5707963) + (x[c, j] + g * (x[c, j + 1] - x[c, j])) * np.sin(u * 1.5707963)
            out[c, i] = v
        p += r
    return out
SEAT = dict(vln=-.50, vln2=-.12, vla=.20, vc=.46, cb=.58, solo=-.22, horn=-.36, tpt=.10, tbn=.36, tuba=.46, harp=-.62, piano=-.08, organ=0, pedal=0, timp=.14, chimes=-.4, glass=0, vibes=.4, glock=-.3, flute=-.10, oboe=.06, clar=.0, aah=0, ooh=0, str1=0, str2=0)
#          level of the family against the others at velocity 1, hall send, natural width
FAM = dict(vln=(1.00, .34, .8), vla=(.90, .34, .8), vc=(1.05, .32, .8), cb=(1.00, .24, .6), solo=(.85, .46, .4), horn=(1.15, .48, .5), tpt=(.78, .40, .4), tbn=(1.05, .36, .5), tuba=(.95, .28, .4), harp=(.55, .44, .6), piano=(.62, .36, .8), organ=(.85, .48, 1.), pedal=(1.10, .34, .8), timp=(1.0, .34, .5), chimes=(.40, .50, .6), glass=(.42, .55, .8), vibes=(.40, .50, .6), glock=(.22, .50, .5), flute=(.62, .46, .4), oboe=(.55, .44, .4), clar=(.60, .42, .4), aah=(1.05, .55, 1.), ooh=(.95, .58, 1.), str1=(.8, .4, 1.), str2=(.8, .4, 1.))
LOOPS = ('vln', 'vla', 'vc', 'cb', 'solo', 'horn', 'tpt', 'tbn', 'tuba', 'organ', 'organ_q', 'pedal', 'pedal_q', 'vln_tr', 'vla_tr', 'vc_tr', 'flute', 'oboe', 'clar', 'glass', 'aah', 'ooh', 'str1', 'str2')
fam = lambda i: i.split('_')[0]
def pick(inst, m, vel, alt=0):
    L = IDX[inst]
    if 'lo' in L[0]: z = [s for s in L if s['lo'] <= m <= s['hi']] or sorted(L, key=lambda s: abs(s['m'] - m))[:2]; return z[alt % len(z)]
    ls = sorted({s['l'] for s in L}); want = ls[min(len(ls) - 1, int(vel * len(ls) * .999))]; c = sorted(L, key=lambda s: abs(s['m'] - m) + 1.7 * abs(s['l'] - want) + (.6 if s['m'] < m - 4 else 0)); near = [s for s in c[:8] if abs(s['m'] - m) < abs(c[0]['m'] - m) + 2.6 and abs(s['l'] - c[0]['l']) < 2]; return near[alt % len(near)]
lp = lambda x, f: sosfilt(butter(2, f, 'lp', fs=SR, output='sos'), x).astype(np.float32)
hp = lambda x, f: sosfilt(butter(2, f, 'hp', fs=SR, output='sos'), x).astype(np.float32)
def note(inst, m, d, vel=.6, att=None, rel=None, shape=None, seed=0, copies=1, detune=5., pan=None, vib=True, bright=None):
    """d: seconds it is held. shape: (fraction of d, level) points, the bow or breath of the phrase. copies: more desks, each from another recording, a little apart in tune, time and place."""
    f = fam(inst); r = np.random.default_rng(seed * 7919 + int(m * 10)); lev, _, width = FAM[f]; sus = inst in LOOPS; rel = rel if rel is not None else (.45 if sus else 1.2); att = att if att is not None else (.02 if not sus else .06); n = int((d + rel) * SR) + 64; out = np.zeros((2, n + 4800), np.float32); lead = .06 if sus else .05 if '_' in inst else .012      # every recording is entered so that it has half its strength 'lead' seconds after we start, and we start that much before the beat
    for c in range(copies):
        s = pick(inst, m, vel, c + seed % 7); x = wav(s['f']); ce = 0. if copies == 1 else detune * (2 * c / (copies - 1) - 1); sp = 2 ** ((m - s['m'] + ce / 100) / 12); a = b = xf = -1; N = x.shape[1]; q = s.get('t50', 0.) / sp; st = int(max(0, q - lead) * sp * SR); late = max(0., lead - q)
        if sus:
            if 'la' in s and s['lb'] - s['la'] > 2000: a, b = s['la'], s['lb']; xf = min(400, a)
            elif 'la' in s: a, b, xf = int(N * .25), int(N * .85), int(N * .1)
            else: a, b = int(N * .28), int(N * .80); xf = int(min(.35 * SR, (b - a) * .4))
        y = play(x, n, sp, a, b, xf, st); g = 10 ** ((-24 + 22 * (vel - 1)) / 20) / max(1e-4, s['rms']) if sus else 10 ** ((-20 + 24 * (vel - 1)) / 20) / max(1e-3, s['pk'] * .32)
        p = (SEAT.get(f, 0) if pan is None else pan) + (0 if copies == 1 else (.28 * (2 * c / (copies - 1) - 1))); p = max(-1, min(1, p)); mid = (y[0] + y[1]) * .5; side = (y[0] - y[1]) * .5 * width; th = (p + 1) * np.pi / 4; y = np.stack([mid * np.cos(th) * 1.414 + side, mid * np.sin(th) * 1.414 - side]); o = int((late + r.uniform(0, .018 if copies > 1 else .003)) * SR); out[:, o:o + n] += y * (g / copies ** .62)
    N = out.shape[1]; t = np.arange(N) / SR; e = np.minimum(1, t / max(.002, att)); e = e * e * (3 - 2 * e) if att > .05 else e
    if shape is not None: e = e * np.interp(t / max(d, .01), *zip(*shape))
    tail = t > d; e[tail] *= np.exp(-(t[tail] - d) / (rel * .30)); k = max(1, int(.02 * SR)); e[-k:] *= np.linspace(1, 0, k); out *= e.astype(np.float32)
    if bright is not None: out = lp(out, bright)
    return out * lev, lead + (.008 if copies > 1 else 0)
def hit(inst, which=0, vel=1., tune=1., rel=None, pan=0.):                    # a drum, gong or cymbal: 'which' picks among the recordings by loudness, 0 soft to 1 hard, or by part of its name
    L = IDX[inst]; s = next((q for q in L if which in q['b']), L[0]) if isinstance(which, str) else sorted(L, key=lambda q: q['pk'])[min(len(L) - 1, int(which * len(L)))]; x = wav(s['f']); n = int(x.shape[1] / tune) - 4; y = play(x, n, tune, -1, 0, 0, 0) / max(1e-3, s['pk'])
    if rel: y *= np.exp(-np.maximum(0, np.arange(n) / SR - rel) / (rel * .5)).astype(np.float32)
    k = min(n, 2400); y[:, -k:] *= np.linspace(1, 0, k); return y * vel * np.array([[min(1., 1 - pan)], [min(1., 1 + pan)]], np.float32)
