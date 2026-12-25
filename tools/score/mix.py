"""The desk: balances the stems, keeps the theme in front, lets big effects push the music down for a moment, and brings the whole film to one loudness line without steps. mix.py out.wav"""
import sys, os, json, numpy as np, engine as E, loud
from tempo import A, at
from scipy.io import wavfile
SR = 48000; LEN = 727.0; N = int(LEN * SR); H = os.path.dirname(os.path.abspath(__file__)); hop = .1; T = np.arange(int(LEN / hop)) * hop
WANT = {'night': -25, 'sunrise': -19.5, 'let time run': -21.5, 'magnetic field': -18, 'fall': -15, 'inside Neptune': -18.5, 'burst': -13.5, 'Saturn': -19.5, 'rings': -16.5, 'Jupiter': -13, 'great blow': -12, 'red dwarf': -20.5, 'flare': -16.5, 'Sun': -12.5, 'arches': -11.8, 'eruption': -10.8, 'Solar System': -17, 'giants': -15.5, 'flight': -14, 'Sirius': -12.5, 'dead star': -22, 'Rigel': -16.5, 'boils': -17, 'Betelgeuse': -12.5, 'SUPERNOVA': -9.5, 'dive': -13, 'neutron star': -15.5, 'flung out': -19, 'VY CMa': -14, 'thread': -15.5, 'M87*': -16, 'TON 618': -13.8, 'merger': -13., 'into Orion': -20.5, 'Orion': -16, 'star ignites': -15, 'home galaxy': -15, 'MILKY WAY': -10.8, 'bubbles': -16.5, 'gap': -25, 'dance': -17.5, 'first pass': -12.3, 'one galaxy': -13.5, 'jellyfish': -13.5, 'Virgo': -11.8, 'bent light': -18.5, 'rivers': -15.5, 'Laniakea': -11.8, 'horizon': -19, 'one note': -26, 'web': -14.5, 'hollow': -24.5, 'answers': -14.5, 'UNIVERSE': -8.6, 'alone': -15.5, 'touch': -13, 'lights out': -25, 'SILENCE': None, 'first light': -12.5, 'first stars': -17.5, 'Hoag': -17, 'Sombrero': -16, 'ours': -12.8, 'Omega': -13.5, 'Crab': -16, 'Helix': -19.5, 'TRAPPIST': -21.5, 'Voyager': -25.5, 'Sun again': -20.5, 'Pluto': -22, 'Uranus': -18.5, 'Mars': -20.5, 'far side': -24, 'EARTHRISE': -15, 'Earth': -11.5, 'lamps': -18, 'morning': -16.5}
SEC = [(n, a, b) for (n, a), (_, b) in zip(A, A[1:])]
BASE = dict(str=2., brs=0., cho=-4.5, org=-1.5, key=9., prc=0., mel=2., pls=6.)                       # one orchestra, one seating: these never move
WET = dict(str=1., brs=1.05, cho=1., org=1., key=1.05, prc=.9, mel=1.1, pls=.8)
db = lambda x: 10 ** (np.asarray(x) / 20)
def line(vals, lead=.5, slow=1.6):                                          # one value a section, joined without a step: quieter to louder quickly before the beat, louder to quieter slowly after it
    pts = []
    for i, (n, a, b) in enumerate(SEC):
        v = vals[i]
        if i: u = vals[i - 1]; pts += [(a - lead, u), (a, v)] if v > u else [(a - .15, u), (min(b - .1, a + slow), v)]
        else: pts.append((0, v))
    pts.append((LEN, vals[-1])); x, y = zip(*pts); return np.interp(T, np.maximum.accumulate(x), y)
up = lambda g: np.interp(np.arange(N) / SR, T, g).astype(np.float32)
def smooth(g, s): k = np.hanning(2 * int(s / hop / 2) + 3); k /= k.sum(); p = len(k) // 2; return np.convolve(np.pad(g, p, mode='edge'), k, 'valid')
def stem(s): return (np.load(f'{H}/out/{s}_dry.npy', mmap_mode='r')[:, :N] + WET.get(s, 1.) * np.load(f'{H}/out/{s}_hall.npy', mmap_mode='r')[:, :N]).astype(np.float32)
def sec(l): return [loud.gated(l[int(a / hop):max(int(a / hop) + 1, int(b / hop) - 3)]) for _, a, b in SEC]
def main(out):
    X = {s: stem(s) * db(BASE[s]).astype(np.float32) for s in BASE}; back = sum(X[s] for s in X if s not in ('mel', 'pls')); lb = sec(loud.curve(back)); lm = sec(loud.curve(X['mel'])); lp = sec(loud.curve(X['pls']))
    gm = [float(np.clip(b - .5 - m, -4, 9)) if m > -60 else 0. for b, m in zip(lb, lm)]; gp = [float(np.clip(b - 6.5 - p, -5, 7)) if p > -60 else 0. for b, p in zip(lb, lp)]                # the tune half a decibel under everything else together, the pulse well under it
    mus = back + X['mel'] * up(db(smooth(line(gm), .8))) + X['pls'] * up(db(smooth(line(gp), .8))); del X, back
    mus = E.fil(mus, ('hp', 26, .7), ('pk', 240, .8, -1.5), ('pk', 2600, .7, 1.2), ('hs', 8000, .7, 1.5)); lt = sec(loud.curve(mus)); g = [0. if WANT[n] is None else float(np.clip(WANT[n] - l, -16, 9)) for (n, a, b), l in zip(SEC, lt)]; i0 = [n for n, *_ in SEC].index('SILENCE'); g[i0] = g[i0 - 1]
    mus = mus * up(db(smooth(line(g), .6)))
    # ---------- effects: under them the music gives way, by as much as they are louder than it, never more than five decibels
    fx = stem('fx'); bed = stem('bed'); air = stem('air'); lf = loud.curve(fx, .2, hop); la = loud.curve(air, .4, hop); k = -20.5 - np.percentile(la, 97); air *= db(k).astype(np.float32)
    if os.path.exists(H + '/fxgain.json'): G = json.load(open(H + '/fxgain.json')); G = smooth(line([G[n] for n, *_ in SEC], lead=1., slow=2.), 1.2); q = up(db(G)); bed *= q; air *= q; lf = np.interp(T, np.arange(len(lf)) * hop + .1, lf); fx *= up(db(smooth(np.where(G > 0, G * np.clip((-13 - lf) / 9, 0, 1), G), .5))); lf = loud.curve(fx, .2, hop)      # masked.py works these out
    m = loud.curve(mus, 3., hop); m = np.interp(T, np.arange(len(m)) * hop + 1.5, m); f = np.interp(T, np.arange(len(lf)) * hop + .1, lf); duck = np.clip((f - (m - 5)) * .55, 0, 5.); d = duck.copy()
    for i in range(1, len(d)): d[i] = max(duck[i], d[i - 1] - 5. * hop / 1.4)
    d = smooth(d, .25); amb = bed + air; print('air raised by', round(float(k), 1), 'dB; music gives way more than 2 dB for', round(float((d > 2).mean() * LEN), 1), 's')
    m0 = loud.curve(mus, .4, hop); m0 = np.interp(T, np.arange(len(m0)) * hop + .2, m0); amb *= up(db(-np.clip((m0 + 15) * .35, 0, 3)))
    np.save(H + '/out/_mus.npy', mus * up(db(-d))); np.save(H + '/out/_fx.npy', fx + amb); x = mus * up(db(-d)) + fx + amb; t = np.arange(N) / SR
    still = np.interp(t, (0, 598.9, 599.45, 602.39, 602.4, LEN), (1, 1, 0, 0, 1, 1)); nova = np.interp(t, (0, 246.5, 247.2, 247.288, 247.29, LEN), (1, 1, .12, .12, 1, 1)); breath = np.zeros(N, np.float32)
    for h, deep in ((108.4, 8), (151.5, 9), (191., 8), (276., 7), (303., 11), (333., 9), (343.5, 15), (401., 9), (436., 9), (506., 7), (571., 14), (584.5, 8), (630.5, 6), (703., 8)): i = int((h - .012) * SR); k = int(.19 * SR); breath[i - k:i] = -deep * np.sin(np.linspace(0, np.pi / 2, k)) ** 1.6      # the breath before the blow
    x *= (still * nova).astype(np.float32) * db(breath).astype(np.float32)
    np.save(H + '/out/_premaster.npy', x); master(x, out)
def master(x, out):
    L = loud.curve(x); tot = loud.gated(L); g = db(-14.5 - tot); x = x * float(g); print('before the master', round(tot, 1), 'LUFS, raised', round(float(20 * np.log10(g)), 1)); x = E.glue(x.copy(), .22, 1.7, .05, .45); a = np.abs(x); x = np.where(a > .66, np.sign(x) * (.66 + .42 * np.tanh((a - .66) / .42)), x).astype(np.float32); print('soft clipped', round(float((a > .66).mean() * 100), 3), '%')
    x = E.limiter(x, .80, .16, E.between(x)); f = np.interp(np.arange(N) / SR, (0, .05, 722.4, 726.4, LEN), (0, 1, 1, 0, 0)).astype(np.float32); x = x * f; r = np.random.default_rng(1); dith = (r.random(x.T.shape) - r.random(x.T.shape)) * (np.abs(x.T) > 0); wavfile.write(out, SR, np.clip(np.round(x.T * 32767 + dith), -32767, 32767).astype(np.int16)); print('peak', round(float(np.abs(x).max()), 3), 'loudness', round(loud.gated(loud.curve(x)), 1))
if __name__ == '__main__': main(sys.argv[1])
