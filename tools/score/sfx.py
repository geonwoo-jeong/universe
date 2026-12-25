"""The world of sound under and between the music: one continuous layer from the first second to the last, made only of what the picture does.
Air follows the measured motion of the picture, third by third of the screen. Beds hand over to each other from place to place. Events sit on the frame they belong to.
Every sound is given the loudness it shall have (LUFS, loudest 0.4 s), so that nothing is buried and nothing jumps out."""
import json, os, numpy as np
import engine as E
from engine import SR, noise, svf, fil, pan2, rng, env, norm, hz, partials
from motion import MOVE, LIGHT, passes
HERE = os.path.dirname(os.path.abspath(__file__)); cues = json.load(open(HERE + '/cues.json')); EV = []
QUIET = [(245.95, 247.28, 0.), (344.2, 351., .25), (598., 602.44, 0.), (687.6, 695.4, .0), (523., 535., .5), (549., 560., .35)]          # where there is nothing, there is nothing
def side(t): i = int(np.clip(t * 30, 0, len(MOVE) - 1)); a = MOVE[max(0, i - 8):i + 9]; return float(np.clip(1.6 * (a[:, 2].sum() - a[:, 0].sum()) / (a.sum() + 1e-4), -1, 1))
def F(t, name, *a, lufs=-20., pan=0., far=None, stem='fx', mid=False, end=False, **k): EV.append(('syn', t, stem, dict(name=name, a=a, k=k, lufs=lufs, pan=pan, mid=mid, end=end), 1., far))
def R(t, inst, which, lufs=-20., tune=1., rel=None, pan=0., far=None, ends=False, stem='fx'): EV.append(('hit', t, stem, dict(inst=inst, which=which, vel=1., tune=tune, rel=rel, pan=pan, ends=ends, lufs=lufs), 1., far))
def bed(t0, t1, name, *a, lufs=-30., fi=3., fo=3., pan=0., far=None, **k): d = t1 - t0; F(t0, name, d, *a, lufs=lufs, stem='bed', pan=pan, far=far, shape=((0, 0), (min(fi, d * .5), 1), (max(d - fo, d * .5), 1), (d, 0)), **k)
def shp(n, d, shape): return env(n, *(shape or [(0, 0), (d * .3, 1), (d * .7, 1), (d, 0)]))
# ---------- sounds that were not there yet
def hull(d, vel=1., shape=None, seed=1):                                    # the thing we travel in: a low D and its fifth, never quite still. It is there from the first second to the last
    n = int(d * SR); t = np.arange(n) / SR; r = rng(seed); out = np.zeros((2, n), np.float32)
    for f, a in ((36.71, .8), (73.42, 1.), (110., .42), (146.83, .30), (220., .10), (293.66, .06)):
        for c in range(2): out[c] += (a * np.sin(2 * np.pi * f * (1 + r.normal() * .0012) * t + r.random() * 6) * (.75 + .25 * np.sin(2 * np.pi * r.uniform(.03, .11) * t + r.random() * 6))).astype(np.float32)
    return norm(out + svf(noise(n, seed), 120 + 40 * np.sin(2 * np.pi * .05 * t), .8, 0) * 1.3, .1) * shp(n, d, shape) * vel
def rumble(d, vel=1., f=62., shape=None, seed=1):                           # weight: no note, only pressure that comes and goes
    n = int(d * SR); t = np.arange(n) / SR; r = rng(seed); w = .6 + .4 * np.sin(2 * np.pi * .13 * t + r.random() * 6) * np.sin(2 * np.pi * .071 * t + 1); return norm(svf(noise(n, seed), f * (1 + .5 * w), 1.1, 0) + .35 * svf(noise(n, seed + 1), np.full(n, f * 3.1), 1.4, 1), .1) * (w * shp(n, d, shape)).astype(np.float32) * vel
def sub(d, f0=70., f1=24., vel=1., seed=1):                                 # the floor going away
    n = int(d * SR); t = np.arange(n) / SR; u = t / d; p = 2 * np.pi * np.cumsum(f0 * (f1 / f0) ** (u ** .7)) / SR; x = np.tanh(1.8 * np.sin(p)) * .6 + .28 * np.sin(2 * p) + .16 * np.sin(3 * p) + .1 * np.sin(5 * p); return pan2((x * np.minimum(1, t / .01) * (1 - u) ** 1.2).astype(np.float32), 0) * vel
def shimmer(d, vel=1., root=74, shape=None, dens=2.2, seed=1):              # light of very many stars: single high tones of the key, each lit for a moment
    n = int(d * SR); r = rng(seed); out = np.zeros((2, n), np.float32); scale = np.array([0, 2, 7, 12, 14, 19, 24, 26, 31])
    for t0 in r.uniform(0, max(.1, d - .8), int(d * dens * 6)): k = int(r.uniform(.5, 2.4) * SR); i = int(t0 * SR); e = min(n, i + k); u = np.arange(e - i) / k; f = hz(root + r.choice(scale)) * (1 + r.normal() * .0012); out[:, i:e] += pan2((np.sin(2 * np.pi * f * u * k / SR) * np.sin(np.pi * u) ** 2 * r.uniform(.15, 1) * (600 / f) ** .5).astype(np.float32), r.uniform(-1, 1))
    return norm(out, .1) * shp(n, d, shape) * vel
def radio(d, vel=1., shape=None, seed=1):                                   # everyone, from four hundred kilometres up: carriers, a murmur, static
    n = int(d * SR); t = np.arange(n) / SR; r = rng(seed); w = E.whisper(d + .1, 1., 6, None, seed + 5)[:, :n]; x = fil(w, ('hp', 420), ('lp', 2600)) * 1.2 + svf(noise(n, seed), 1500 + 700 * np.sin(2 * np.pi * .07 * t), 1.2, 1) * .16
    for i in range(5): t0 = r.uniform(0, d); f = r.uniform(700, 2100); g = np.exp(-((t - t0) / r.uniform(.5, 1.6)) ** 2); x += pan2((np.sin(2 * np.pi * np.cumsum(f * (1 + .25 * np.tanh((t - t0) * r.choice([-1, 1])))) / SR) * g * .02).astype(np.float32), r.uniform(-.8, .8))
    return norm(x, .1) * shp(n, d, shape) * vel
def skr(d, vel=1., shape=None, seed=1):                                     # Saturn's own radio, brought down to where we can hear it: tones that slide and answer each other
    n = int(d * SR); t = np.arange(n) / SR; r = rng(seed); out = np.zeros((2, n), np.float32)
    for i in range(int(d * .8)):
        t0 = r.uniform(0, d - 2.5); l = r.uniform(2, 5); k = min(int(l * SR), n - int(t0 * SR)); u = np.arange(k) / k; f0 = r.uniform(420, 1300); f = f0 * 2 ** (r.uniform(-.9, .5) * u + .12 * np.sin(2 * np.pi * r.uniform(.5, 2) * u)); x = np.sin(2 * np.pi * np.cumsum(f) / SR + 1.2 * np.sin(2 * np.pi * np.cumsum(f * .5) / SR)) * np.sin(np.pi * u) ** 1.5; i0 = int(t0 * SR); out[:, i0:i0 + k] += pan2((x * r.uniform(.3, 1)).astype(np.float32), r.uniform(-.9, .9))
    return norm(out, .1) * shp(n, d, shape) * vel
def crackle(d, vel=1., rate=26., shape=None, seed=1):                       # radiation
    n = int(d * SR); r = rng(seed); c = np.zeros((2, n), np.float32); j = r.integers(0, n, int(d * rate)); c[r.integers(0, 2, len(j)), j] = r.exponential(1., len(j)) * r.choice([-1, 1], len(j)); return norm(fil(c, ('bp', 2600, .6)) + svf(noise(n, seed), np.full(n, 5200.), 1., 1) * .012, .03) * shp(n, d, shape) * vel
def suit(d, vel=1., shape=None, seed=1):                                    # one's own breath inside a helmet
    n = int(d * SR); t = np.arange(n) / SR; x = np.zeros((2, n), np.float32); t0 = .25; r = rng(seed); q = noise(n, seed)
    while t0 < d - 1: a, b = r.uniform(1.0, 1.25), r.uniform(1.25, 1.6); g = np.where((t > t0) & (t < t0 + a), np.sin(np.pi * np.clip((t - t0) / a, 0, 1)) ** 1.3, 0); h = np.where((t > t0 + a + .18) & (t < t0 + a + .18 + b), np.sin(np.pi * np.clip((t - t0 - a - .18) / b, 0, 1) ** .7) ** 1.2, 0); x += svf(q, 1150 + 700 * g, 2.2, 1) * g.astype(np.float32) * .8 + svf(q, 620 + 260 * h, 1.7, 1) * h.astype(np.float32); t0 += a + b + r.uniform(.75, 1.0)
    return norm(fil(x, ('lp', 3000), ('hp', 180)), .1) * shp(n, d, shape) * vel
def water(d, vel=1., shape=None, seed=1):                                   # a river that is not there any more
    n = int(d * SR); r = rng(seed); out = np.zeros((2, n), np.float32)
    for t0 in r.uniform(0, max(.1, d - .2), int(d * 95)): k = int(r.uniform(.012, .06) * SR); u = np.arange(k) / k; f = r.uniform(420, 2300) * (1 + .7 * u ** 2); i = int(t0 * SR); e = min(n, i + k); out[:, i:e] += pan2((np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * u) * (1 - u) * r.uniform(.2, 1)).astype(np.float32)[:e - i], r.uniform(-.9, .9))
    return norm(out + fil(noise(n, seed), ('bp', 900, .5)) * .10, .1) * shp(n, d, shape) * vel
def surf(d, vel=1., shape=None, seed=1):                                    # the sea
    n = int(d * SR); t = np.arange(n) / SR; out = np.zeros((2, n), np.float32)
    for c, ph in ((0, 0.), (1, 1.1)): w = (.5 + .5 * np.sin(2 * np.pi * t / 5.6 + ph)) ** 2.2; out[c] = svf(noise(n, seed + c, 1), 260 + 1900 * w, .7, 0)[0] * (.25 + .75 * w).astype(np.float32)
    return norm(out, .1) * shp(n, d, shape) * vel
def ignite(size=1., vel=1., root=62, seed=1):                               # a star takes: the gas falls in, it catches, light goes out in all directions
    a = .55 + .5 * size; d = a + 2.6 + 1.6 * size; n = int(d * SR); t = np.arange(n) / SR; k = t - a; inn = np.clip(t / a, 0, 1) ** 3 * (k < 0); out = (k >= 0) * np.exp(-np.maximum(k, 0) / (.5 + .5 * size)); q = noise(n, seed)
    x = svf(q, 160 + 2600 * inn + 60, 1.2, 1) * inn.astype(np.float32) * 1.4 + svf(q, 140 + 5200 * np.exp(-np.maximum(k, 0) / .22) * (k >= 0), .8, 0) * (out * np.minimum(1, np.maximum(k, 0) / .004)).astype(np.float32) * 1.7; s = np.sin(2 * np.pi * np.cumsum(38 + 60 * np.exp(-np.maximum(k, 0) / .1)) / SR) * out * .5; y = np.zeros((2, n), np.float32)
    for j, m in enumerate((0, 7, 12, 14, 19, 24, 31)): y += pan2((np.sin(2 * np.pi * hz(root + 12 + m) * t + j) * (k >= 0) * np.minimum(1, np.maximum(k, 0) / .25) * np.exp(-np.maximum(k, 0) / (1.0 + size - .07 * j)) * .05).astype(np.float32), (-1) ** j * .7)
    return (x + pan2(np.tanh(s * 1.6).astype(np.float32), 0) + y) * np.minimum(1, (n - np.arange(n)) / (SR * .4)).astype(np.float32) * vel
def sink(d, m, vel=1., seed=1):                                             # a galaxy leaving faster than its light can follow: every tone drops, slows and darkens by the same factor
    n = int(d * SR); t = np.arange(n) / SR; u = t / d; r = rng(seed); z = 2 ** (-2.3 * u ** 1.6); out = np.zeros((2, n), np.float32)
    for h, a in ((1, 1.), (2, .5), (3, .34), (4, .2), (6, .12)):
        for c in range(2): out[c] += (a * np.sin(2 * np.pi * np.cumsum(hz(m) * h * z * (1 + .004 * np.sin(2 * np.pi * np.cumsum(5.2 * z) / SR))) / SR + r.random() * 6)).astype(np.float32)
    return norm(svf(out, 300 + 5200 * z ** 2, .8, 0), .1) * (np.minimum(1, t / (d * .12)) * (1 - u) ** 1.1).astype(np.float32) * vel
def plasma(d, vel=1., shape=None, seed=1):                                  # the note of the hot gas between the galaxies: a B flat, fifty-seven octaves below any piano, brought up to the edge of hearing
    n = int(d * SR); t = np.arange(n) / SR; x = np.zeros((2, n), np.float32); r = rng(seed)
    for f, a in ((29.14, .7), (58.27, 1.), (116.54, .55), (174.6, .32), (233.1, .16)):
        for c in range(2): x[c] += (a * np.sin(2 * np.pi * f * (1 + r.normal() * .002) * t + r.random() * 6) * (.55 + .45 * np.sin(2 * np.pi * (.21 + .02 * c) * t + f))).astype(np.float32)
    return norm(np.tanh(x) + svf(noise(n, seed), np.full(n, 150.), .8, 0) * .7, .1) * shp(n, d, shape) * vel
def beeps(d, vel=1., seed=1):                                               # telemetry, a hundred and sixty bits a second, from twenty-three watts
    n = int(d * SR); t = np.arange(n) / SR; r = rng(seed); b = r.integers(0, 2, int(d * 11) + 2)[(t * 11).astype(int)]; g = (np.sin(2 * np.pi * .23 * t) > -.2) * 1.; k = np.hanning(385); g = np.convolve(g, k / k.sum(), 'same'); return pan2((np.sin(2 * np.pi * np.cumsum(np.where(b, 1174.7, 880.)) / SR) * g * .1).astype(np.float32), .15) * vel
# ---------- the air, worked out in one piece for the whole film
def air():
    n = int(741 * SR); t = np.arange(n) / SR; ts = np.arange(len(MOVE)) / 30; sp = np.convolve(cues['speed'], np.ones(7) / 7, 'same'); s = np.interp(t, np.arange(len(sp)) / 10, sp); out = np.zeros((2, n), np.float32); q = np.ones(n)
    for a, b, l in QUIET: q = np.minimum(q, np.interp(t, (a - .05, a + .35, b - .6, b), (1, l, l, 1)) if l or a != 245.95 else np.interp(t, (a - .05, a + .1, b - .01, b), (1, l, l, 1)))
    q *= np.interp(t, (0, 1.5, 719, 725), (0, 1, 1, 0)); swirl = .80 + .20 * np.sin(2 * np.pi * .31 * t + 2 * np.sin(2 * np.pi * .083 * t))
    for c, p in ((0, -.85), (1, 0.), (2, .85)):
        m = np.interp(t, ts, MOVE[:, c]); k = np.clip(np.maximum(m / .070, np.clip(s / 1.9, 0, 1) ** 1.3 * .62), 0, 1.25); g = k ** .85 * q * swirl
        x = svf(noise(n, 700 + c, 1), 150 + 1500 * k, .85, 1)[0] * 1.15 + svf(noise(n, 710 + c, 1), 900 + 5200 * k, 1.3, 1)[0] * .30 * k + svf(noise(n, 720 + c, 1), 60 + 110 * k, .9, 0)[0] * .9 * k
        th = (p + 1) * np.pi / 4; y = (x * g).astype(np.float32); out[0] += y * np.cos(th); out[1] += y * np.sin(th)
    return out
def write():
    P = lambda t: side(t)
    # one thread through everything
    bed(0, 252, 'hull', lufs=-37, fi=2., fo=6.); bed(246, 598.5, 'hull', lufs=-36.5, fi=8., fo=9., seed=2); bed(604, 726, 'hull', lufs=-37.5, fi=5., fo=7., seed=3)
    # ---------- night over the cities, sunrise, the field
    bed(0, 15, 'radio', lufs=-33, fi=1.5, fo=3.); bed(9, 25, 'breath', 1., 180., 900., .2, .9, lufs=-29, fi=5, fo=4)
    for t, d, p in ((2.6, 1.9, -.6), (5.9, 1.4, .5), (8.8, 2.1, .1)): F(t, 'whistler', d, 1., 4800., 420., lufs=-34, pan=p, far=.8)
    F(13, 'ignite', .9, 1., 62, lufs=-24, mid=False); bed(13, 24, 'shimmer', 1., 74, lufs=-35)
    F(23., 'clockup', 8., 1., 73.42, 13., 1.05, lufs=-27); bed(30, 48, 'dawn', 1., lufs=-29, fi=2., fo=2.); bed(33, 48, 'breath', 1., 900., 6500., .5, lufs=-27, fi=6, fo=1.5)
    for t, d, l, p in ((31.1, 2.4, -25, -.5), (32.7, 1.7, -29, .5), (34.6, 2.8, -25, .2), (36.9, 1.6, -28, -.7), (38.3, 2.2, -26, .6), (41.2, 1.8, -27, -.3), (43.4, 2.3, -25, .4)): F(t, 'whistler', d, lufs=l, pan=p); F(t + d * .62, 'whistler', d * 1.4, 1., 4800., 380., lufs=l - 7, pan=-p, far=.6)
    # ---------- Neptune: the fall, the inside, the way out
    F(47.2, 'breath', 9.2, 1., 260., 3000., .3, lufs=-18, shape=((0, 0), (3, .35), (9.1, 1.4), (9.2, 0))); F(56.4, 'blast', 3.6, 1., 13000., .16, 60., lufs=-13); F(56.4, 'sub', 3.0, 80., 30., lufs=-17); F(56.7, 'breath', 6.9, 1., 60., 210., .3, 1., lufs=-19, shape=((0, 0), (.6, 1), (6.2, 1.2), (6.9, 0)))
    for t, d, l, p in ((57.7, 3., -20, -.5), (59., 3.6, -17, .4), (60.6, 2.6, -20, -.2), (61.6, 2.4, -17, .3)): F(t, 'thunder', d, lufs=l, pan=p)
    F(58.1, 'groan', 4.6, 26., lufs=-25, pan=-.2); r = np.random.default_rng(4)
    for t in np.sort(r.uniform(57.6, 63., 46)): F(float(t), 'crystal', int(r.choice([86, 88, 93, 98, 100, 105])), 1., 1.4, lufs=-30 + 5 * r.random(), pan=float(r.uniform(-.9, .9)))
    F(63.5, 'blast', 2.6, 1., 15000., .3, 160., lufs=-16); F(63.5, 'breath', 9., 1., 400., 4200., .35, lufs=-20, shape=((0, 1), (.8, .8), (9, 0)))
    # ---------- Saturn, Jupiter, the comet
    bed(73, 97, 'skr', lufs=-31, fi=4, fo=5); bed(74, 95, 'shimmer', 1., 79, lufs=-33, seed=3); F(85.75, 'rings', 2.95, 1.45, 1.15, lufs=-12); F(87.2, 'thunder', 2.4, lufs=-17); F(87.2, 'ringdown', 3., 146.83, .7, lufs=-22)
    bed(95, 117, 'breath', 1., 110., 640., .22, 1., lufs=-26, fi=5, fo=3); bed(97, 116, 'rumble', 1., 58., lufs=-27); F(99.4, 'current', 38, 5., 1., lufs=-27, pan=.4)
    for t in (100.2, 102.1, 103.1): F(t, 'thunder', 2.6, lufs=-24, pan=float(r.uniform(-.6, .6)), far=.5)
    for t, s, l in ((104.7, .56, -14), (105.1, .32, -20), (105.55, .61, -13), (105.95, .34, -20), (106.4, .65, -12.5), (106.85, .38, -19), (108.4, 1.25, -8.5), (109.35, .68, -13), (109.7, .3, -20), (110.1, .78, -12), (110.7, .81, -12), (110.95, .28, -21), (111.15, .32, -20), (111.4, .36, -19), (111.6, .33, -20), (111.95, .68, -13), (112.45, .60, -13), (112.8, .34, -20), (113., .3, -21), (113.2, .33, -21), (113.6, .63, -14)):
        F(t, 'impact', s, 1., lufs=l - 1.5, pan=P(t) * .7)
        if s > .5: F(t, 'swell', .55 + .3 * s, 1., lo=1200., hi=9500., lufs=l - 9, pan=P(t - .3) * .8, end=True)
    F(108.4, 'thunder', 4.6, lufs=-14); F(108.4, 'sub', 3.6, 74., 26., lufs=-15); R(108.4, 'gong', 'gong_2', lufs=-19, tune=.6)
    # ---------- the red dwarf, the Sun
    bed(115, 141, 'crackle', 1., 22., lufs=-33, fi=4); bed(116, 139, 'breath', 1., 600., 3600., .17, 2., lufs=-29, fi=6, fo=5); bed(116, 140, 'boil', 1., 6., 50., lufs=-29, fi=5, fo=4)
    for t, l in ((126., -15), (133.6, -20)): F(t, 'tear', 2.4, 1., 700., 5200., lufs=l, shape=((0, 1), (.4, .7), (2.4, 0))); F(t, 'ignite', .8, 1., 62, lufs=l - 1, end=False); F(t, 'crackle', 3.5, 1., 160., lufs=l - 10, shape=((0, 1), (3.5, 0)))
    bed(136.5, 163.5, 'fire', lufs=-18, fi=6, fo=3.5); bed(137, 163, 'boil', 1., 11., 42., lufs=-20, fi=6, fo=3); F(138, 'helio', 13.3, 1., 369.99, lufs=-24, shape=((0, 0), (5, 1), (11.5, 1), (13.3, 0))); F(151.5, 'helio', 10.4, 1., 293.66, lufs=-23, shape=((0, 0), (1, 1), (8, 1), (10.4, 0)))
    F(146.5, 'tear', 3.4, 1., 200., 2600., lufs=-18); F(150.4, 'tear', 1.3, 1., 2600., 240., lufs=-15)
    for s in (1., -1.): F(150.4, 'passby', 6.6, 1., 74. if s > 0 else 68., s, 0., 1., lufs=-16)
    F(151.5, 'blast', 5., 1., 9000., .7, 80., lufs=-11); F(151.5, 'tear', 10.6, 1., 180., 5200., lufs=-16); F(151.5, 'sub', 4., 70., 25., lufs=-15)
    # ---------- the Solar System: worlds and comets go by
    F(162., 'sub', 2.6, 60., 28., lufs=-19); bed(161, 184, 'breath', 1., 180., 1500., .22, 1., lufs=-28, fi=3, fo=3); bed(163, 184, 'shimmer', 1., 74, lufs=-34, seed=5)
    for i, (t, f) in enumerate(((164.3, 420.), (165.6, 360.), (166.5, 330.), (167.8, 380.), (170.6, 95.), (172.3, 110.), (174.2, 170.), (175.6, 180.), (177., 420.))): F(t, 'passby', 1.7 if f > 200 else 3., 1., f, 1. if P(t) >= 0 else -1., 0., .7, lufs=-20 if f > 200 else -16, mid=True)
    for t, m, l in ((168., 86, -24), (170.4, 93, -26), (171.8, 89, -23), (172.6, 98, -27), (173.6, 86, -24), (174.9, 93, -26), (176.2, 89, -25)): F(t, 'comet', 2., m, lufs=l)
    F(177.5, 'breath', 6., 1., 160., 1300., .3, 1., lufs=-21, shape=((0, 0), (2, 1), (6, 0)))
    # ---------- star to star
    r = np.random.default_rng(8)
    for u in np.sort(r.random(64) ** .6): t = 183.6 + 7.2 * u; F(float(t), 'streak', int(r.choice([74, 79, 81, 86, 88])), float(r.choice([-1, 1]) * r.uniform(.5, 1)), 1., float(r.uniform(.3, .55)), lufs=-31 + 8 * u)
    F(191., 'ignite', 1.6, 1., 69, lufs=-12, end=False); F(191., 'blast', 2.2, 1., 16000., .3, 300., lufs=-15); bed(191, 214, 'shimmer', 1., 81, lufs=-32, fi=1, seed=6); bed(192.5, 214, 'rumble', 1., 48., lufs=-29, fi=2.5); bed(193, 200, 'crackle', 1., 14., lufs=-34)
    F(193.07, 'passby', 2.6, 1., 60., -1., 0., 1., lufs=-19, mid=True); F(210.7, 'swell', 2.8, 1., lo=700., lufs=-21)
    F(213.5, 'blast', 3., 1., 16000., .22, 300., lufs=-12); F(213.5, 'ringdown', 4., 293.66, .9, lufs=-22)
    for i, t in enumerate((214.55, 215.6, 216.8, 218.1, 219.55, 221.1, 222.8, 224.5)): F(t, 'swell', .9, 1., lo=900., hi=7000., lufs=-25 - .6 * i, pan=-.8 if i % 2 else .8); F(t + .9, 'crystal', (86, 93, 89, 98, 91, 86, 93, 81)[i], 1., 2., lufs=-28 - .5 * i, pan=-.8 if i % 2 else .8, far=.6)      # the flash runs out through the dust: one shell after another lights up
    bed(212, 229, 'breath', 1., 500., 2400., .2, 1.4, lufs=-30)
    # ---------- the dying star
    bed(225, 245.9, 'boil', 1., 12., 42., lufs=-19, fi=4, fo=.12); bed(228, 245.9, 'rumble', 1., 52., lufs=-21, fi=5, fo=.12); F(233.2, 'groan', 6.4, 27., lufs=-23, pan=-.3); F(239.6, 'groan', 5.6, 29., lufs=-21, pan=.35); F(243.1, 'swell', 2.75, 1., lufs=-17)
    F(245.8, 'sub', 1.5, 95., 20., lufs=-14); F(247.3, 'blast', 9.5, 1.25, 17000., 1.5, 80., lufs=-7.); F(247.3, 'impact', 1.6, 1., lufs=-10); F(247.3, 'tear', 3.2, 1., 300., 7000., lufs=-13, shape=((0, 1), (3.2, 0))); F(247.35, 'sub', 5., 66., 20., lufs=-13); R(247.3, 'gong', 'gong_2', lufs=-16, tune=.5)
    F(251.4, 'breath', 5.3, 1., 260., 5600., .6, lufs=-15, shape=((0, 0), (1.5, .6), (5.2, 1.4), (5.3, 0)))
    for i, t in enumerate(cues['beams']):
        if t < 263.9: F(t, 'pulsar', 1., i % 2, lufs=-18); F(t - .29, 'beam', .58, 1., 5200. + 1300 * (i % 2), lufs=-20); R(t, 'bd', 'hit_f', lufs=-19, tune=.7)
    F(263.92, 'blast', 3., 1., 12000., .4, 120., lufs=-13); F(263.92, 'breath', 5., 1., 300., 4200., .5, lufs=-18, shape=((0, 1.2), (5, 0)))
    # ---------- the largest star, and what eats it
    bed(265, 303, 'boil', 1., 3., 30., lufs=-25, fi=5, fo=1.); bed(266, 303, 'rumble', 1., 44., lufs=-24, fi=4, fo=1.); F(268.6, 'groan', 7., 29., lufs=-22, pan=-.3); F(270.3, 'groan', 5.4, 36., lufs=-26, pan=.5); F(276., 'sub', 4., 64., 24., lufs=-15); R(276., 'gongv', 'gongHit_f', lufs=-19, tune=.55)
    for i, t in enumerate((277.3, 279.8, 282.3, 284.8)): F(t, 'breath', 2.2, 1., 120., 700., .8, lufs=-22, pan=(-.5, .5)[i % 2], shape=((0, 0), (.5, 1), (2.2, 0)))
    F(286., 'tear', 5., 1., 160., 1500., lufs=-22, shape=((0, 0), (2.5, 1), (5, 0))); F(289.5, 'breath', 13.5, 1., 200., 5200., .5, 1.2, lufs=-16.5, shape=((0, 0), (6, .35), (13.3, 1.5), (13.5, 0))); F(294, 'whisper', 9., lufs=-27, shape=((0, 0), (8.6, 1), (9, 0)))
    F(303., 'sub', 6., 72., 18., lufs=-11); R(303., 'gong', 'gong_2', lufs=-15, tune=.42); F(303.2, 'whisper', 14., 1., 9, lufs=-29, shape=((0, 0), (4, 1), (9, .7), (14, 0))); bed(303, 343.4, 'rumble', 1., 40., lufs=-21, fi=2.5, fo=.1, seed=4); bed(305, 334, 'breath', 1., 70., 300., .11, 1.6, lufs=-26, fi=5)
    for t, p, m in ((309., -.4, 26.), (314.5, .4, 24.), (320.5, -.2, 25.)): F(t, 'groan', 5.2, m, lufs=-24, pan=p, far=.5)
    for i, (t, d, m, l) in enumerate(((324.9, 1.9, 24., -22), (326.4, 1.9, 25., -21), (327.8, 2.1, 27., -20), (329.3, 2.4, 28., -20))): F(t, 'groan', d, m, lufs=l, pan=.4 if i % 2 else -.4)
    F(325., 'chirp', 18.5, 110., lufs=-14.5); F(333., 'blast', 3.4, 1., 14000., .5, 90., lufs=-11); F(333., 'breath', 10.4, 1., 700., 7000., 1.3, .8, lufs=-18, shape=((0, 1), (6, .8), (10.3, 1.3), (10.4, 0)))
    F(343.5, 'ringdown', 5.2, 146.83, 1.35, lufs=-10); F(343.5, 'blast', 3.6, 1., 16000., .3, 70., lufs=-9); F(343.5, 'impact', 1.4, 1., lufs=-10); F(343.6, 'remains', 6.6, 36.71, 1., 2.7, lufs=-24)
    # ---------- where stars are born; home from outside
    bed(351, 392, 'breath', 1., 220., 1000., .13, .8, lufs=-29, fi=5, fo=5); bed(354, 392, 'shimmer', 1., 77, lufs=-32, fi=5, fo=4, seed=7)
    for t, m, p in ((363.94, 86, 0), (365.5, 89, .5), (367.06, 93, -.8), (368.62, 88, .6), (374.09, 93, -.7), (375.66, 98, .3), (376.83, 90, .3), (378.39, 97, -.7), (380.34, 105, .8)): F(t, 'ignite', .15, 1., m - 12, lufs=-27, pan=p)
    F(371.1, 'ignite', 1.5, 1., 62, lufs=-14); F(371.1, 'breath', 4., 1., 300., 2800., .5, lufs=-22, shape=((0, 1), (4, 0))); F(390.8, 'breath', 10.2, 1., 200., 4600., .4, lufs=-18, shape=((0, 0), (5, .4), (10, 1.3), (10.2, 0)))
    F(401., 'blast', 4., 1., 7000., .9, 90., lufs=-14); F(401., 'sub', 3.6, 62., 27., lufs=-17); bed(401, 425, 'shimmer', 1., 74, lufs=-30, fi=1.5, seed=8); bed(402, 424, 'rumble', 1., 50., lufs=-28)
    F(405.2, 'swell', 2.5, 1., lo=80., hi=1400., lufs=-20); F(407.7, 'sub', 3.2, 34., 84., lufs=-20); F(407.7, 'breath', 6., 1., 120., 900., .3, lufs=-20, shape=((0, .8), (1, 1), (6, 0)))
    # ---------- two galaxies, one falling through the gas, a thousand
    bed(423, 457, 'shimmer', 1., 74, lufs=-31, seed=9); bed(425, 457, 'rumble', 1., 46., lufs=-25, fi=5)
    for t, l in ((436., -11), (446.5, -12)): F(t, 'blast', 4., 1., 11000., .5, 90., lufs=l); F(t, 'sub', 4., 70., 25., lufs=l - 2)
    for s in (1., -1.): F(436.1, 'passby', 5., 1., 66. + 6 * s, s, 0., 1., lufs=-16, mid=True); F(446.6, 'passby', 4., 1., 80. + 6 * s, s, 0., 1., lufs=-18, mid=True)
    F(455.8, 'breath', 10.6, 1., 420., 5200., .7, 1.2, lufs=-15.5, shape=((0, 0), (3, .8), (9.6, 1.1), (10.6, 0))); F(457., 'tear', 9., 1., 300., 3400., lufs=-22, shape=((0, 0), (4, 1), (8.4, 1), (9, 0)))
    F(466., 'sub', 5., 66., 24., lufs=-14); bed(466, 492, 'plasma', lufs=-23, fi=1.5, fo=5); bed(467, 508, 'shimmer', 1., 74, lufs=-32, seed=10)
    for t, p in ((472.4, -.5), (477.2, .5), (482., -.3)): F(t, 'swell', 1.6, 1., lo=300., hi=3200., lufs=-25, pan=p); F(t + 1.6, 'ringdown', 3., 220., .8, lufs=-28, pan=-p, far=.6)                  # light bent round the cluster
    # ---------- the rivers, the horizon, the web, the hollow
    bed(488, 508, 'breath', 1., 260., 2600., .35, .9, lufs=-23, fi=4, fo=3); F(506., 'sub', 4., 62., 25., lufs=-15); R(506., 'gong', 'gong_2', lufs=-19, tune=.6)
    for i, (t, d, m, l, p) in enumerate(((512.7, 4.4, 86, -23, -.8), (513.6, 4.8, 81, -23, .8), (514.8, 5.2, 79, -24, -.4), (516., 5.4, 74, -24, .5), (517.2, 5.6, 72, -25, -.6), (518.6, 5.6, 69, -26, .3), (520., 5.4, 62, -28, 0.))): F(t, 'sink', d, m, lufs=l, pan=p, far=.4)
    bed(521, 537, 'breath', 1., 2500., 9000., .2, 3., lufs=-37, fi=4, fo=2)
    r = np.random.default_rng(12)
    for u in np.sort(r.random(40) ** .5): F(float(524.5 + 11 * u), 'crystal', int(r.choice([86, 89, 93, 98, 101, 105])), 1., 2.4, lufs=-35 + 8 * u, pan=float(r.uniform(-.9, .9)), far=.4)
    for t, l in ((536., -12), (540., -19), (544., -22)): F(t, 'bronze', 38, 1., 7., lufs=l - 1); R(t, 'gong', 'gong_2', lufs=l - 2, tune=.7); F(t, 'blast', 3.5, 1., 3200., .8, 70., lufs=l - 3)          # the newborn universe rang like a bell
    for s in (1., -1.): F(537.1, 'passby', 3.4, 1., 120. + 10 * s, s, 0., .8, lufs=-17, mid=True)
    bed(545, 562, 'breath', 1., 1200., 3800., .15, 2., lufs=-38, fi=3, fo=2)
    # ---------- the edge, the touch, the end
    bed(561, 578, 'shimmer', 1., 74, lufs=-27, fi=6, fo=5, seed=11); F(564.4, 'breath', 6.6, 1., 240., 6800., .5, lufs=-15, shape=((0, 0), (3, .4), (6.5, 1.5), (6.6, 0))); F(571., 'blast', 7., 1.2, 15000., 1.2, 75., lufs=-9); F(571., 'impact', 1.6, 1., lufs=-10); F(571., 'sub', 6., 74., 22., lufs=-12); F(572.5, 'relic', 10.5, 1., 146.83, lufs=-20, shape=((0, 0), (2, 1), (8, .8), (10.5, 0)))
    F(577.6, 'breath', 7., 1., 60., 380., .25, 1.2, lufs=-23, pan=.5, shape=((0, 0), (5.5, 1.2), (6.8, 1.4), (7, 0))); F(579.9, 'groan', 4.6, 27., lufs=-19, pan=.6); F(581.4, 'groan', 3., 28., lufs=-18, pan=-.6)
    F(584.5, 'impact', 1.6, 1., lufs=-8); F(584.5, 'blast', 5., 1., 9000., .5, 70., lufs=-10); F(584.5, 'sub', 5., 78., 19., lufs=-11); F(584.6, 'tear', 4.6, 1., 200., 3800., lufs=-16, shape=((0, 1), (4.6, 0))); F(586.4, 'relic', 8., 1., 155.56, lufs=-23, shape=((0, 0), (1.5, 1), (8, 0)))
    bed(589, 598.9, 'breath', 1., 120., 500., .1, 1., lufs=-33, fi=2, fo=7)
    # ---------- the way home
    F(602.45, 'blast', 6.5, 1.2, 16000., 1.4, 90., lufs=-9); F(602.45, 'sub', 5., 80., 27., lufs=-13); F(602.7, 'relic', 7., 1., 146.83, lufs=-19, shape=((0, 0), (.6, 1), (4, .8), (7, 0)))
    for t, b, x in cues['stars']: F(t - .02, 'crystal', int(74 + (0, 7, 12, 14, 19, 24)[int(t * 131) % 6]), 1., 1.6, lufs=-33 + 6 * min(1, b), pan=float(np.clip(x, -1, 1)) * .9)
    for t, b, x in cues['stars'][:36:3]: F(t - .1, 'ignite', .25, 1., 62, lufs=-26, pan=float(np.clip(x, -1, 1)) * .8)
    bed(608, 656, 'shimmer', 1., 74, lufs=-31, fi=3, fo=4, seed=13); bed(617, 636, 'rumble', 1., 50., lufs=-27, fi=3); F(630.5, 'sub', 4., 62., 26., lufs=-16); F(635., 'blast', 2.4, 1., 9000., .4, 200., lufs=-16); bed(634.5, 641.4, 'crackle', 1., 90., lufs=-30, fi=1, fo=.5)
    F(641.4, 'impact', .8, 1., lufs=-14); F(641.4, 'crab', 3.7, 1., 29.14, lufs=-17); F(645., 'crab', 3.4, 1., 29.14, lufs=-22, f1=1.25); bed(647, 657, 'breath', 1., 260., 1100., .15, .8, lufs=-28)
    for i, t in enumerate(np.arange(655.8, 661.8, .425)): F(float(t), 'tick', 1., (2100., 1580.)[i % 2], lufs=-32, pan=(-.4, .4)[i % 2])
    bed(661, 669, 'radio', lufs=-29, fi=1, fo=1, seed=9); F(662.9, 'beeps', 5., lufs=-32, far=.3); F(668.2, 'ignite', .5, 1., 69, lufs=-21)
    bed(671.5, 678, 'breath', 1., 900., 4200., .3, 2.4, lufs=-31, fi=1.5); bed(676.5, 683.5, 'breath', 1., 150., 900., .3, 1., lufs=-26, fi=1); bed(681.8, 688, 'breath', 1., 500., 2600., .5, 1.8, lufs=-26, fi=1, fo=1); bed(683.2, 687.8, 'water', lufs=-31, fi=1.4, fo=1.4, far=.6)
    bed(687.8, 696, 'suit', lufs=-29, fi=.8, fo=1.6)
    for i, t in enumerate(np.arange(688.6, 695., .62)): F(float(t), 'step', 1., lufs=-25 + (i % 2), pan=(.12, -.12)[i % 2], seed=i + 1)
    F(695.6, 'ignite', .7, 1., 62, lufs=-25); bed(695, 704, 'shimmer', 1., 74, lufs=-32, fi=2); bed(696, 705, 'breath', 1., 200., 1000., .2, .9, lufs=-28)
    F(703., 'sub', 3.4, 60., 29., lufs=-18); bed(702, 716, 'surf', lufs=-23, fi=3, fo=4); bed(703, 715, 'breath', 1., 420., 2600., .4, 1.6, lufs=-25, fi=2, fo=3)
    bed(711.5, 725.5, 'radio', lufs=-32, fi=3, fo=5); F(718.05, 'ignite', .6, 1., 62, lufs=-26)
    # ---------- and everything that goes by close to us
    busy = [161, 178, 191, 191.3, 246, 252, 255, 265, 343, 344, 435, 437, 536, 538, 570.5, 572]
    for t, over, s, x0, x1, l in passes():
        t = float(t); l = float(l)
        if any(a <= t <= b for a, b in zip(busy[::2], busy[1::2])) or s < .03: continue
        x = x1 if abs(x1) > .12 else x0; lv = float(np.clip(-21 + 9 * np.log10(s / .05), -25, -14)); f = float(np.interp(s, (.03, .1, .25), (260, 130, 80))); d = float(np.clip(l * 1.5, 1.3, 3.4))
        for sg in ((1., -1.) if abs(x) < .12 else (float(np.sign(x)),)): F(t, 'passby', d, 1., f * (1 + .05 * sg), sg, .12, .6, lufs=lv - (2 if abs(x) < .12 else 0), mid=True)
    return EV
if __name__ == '__main__': import collections; write(); print(len(EV), collections.Counter(e[3].get('name', 'recorded') for e in EV))
