"""Can each effect be heard through the music, and the music through the effects? Both are compared in 24 bands of hearing, 20 times a second; a sound counts as heard in a band where it is less than 4 dB under the other."""
import numpy as np, sfx, loud
from scipy.signal import stft
from tempo import A
SR = 48000; edge = np.array([60, 100, 200, 300, 400, 510, 630, 770, 920, 1080, 1270, 1480, 1720, 2000, 2320, 2700, 3150, 3700, 4400, 5300, 6400, 7700, 9500, 12000, 15500]); W = np.array([.4, .8, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, .9, .8, .6, .4])
def bands(p):
    x = np.load(p, mmap_mode='r'); out = []
    for i in range(0, x.shape[1], SR * 60): f, t, Z = stft(np.asarray(x[:, i:i + SR * 60]), SR, nperseg=4096, noverlap=4096 - 2400, boundary=None, padded=True); P = (np.abs(Z) ** 2).sum(0); k = int(round(min(SR * 60, x.shape[1] - i) / 2400)); B = np.stack([P[(f >= a) & (f < b)].sum(0) for a, b in zip(edge, edge[1:])]); B = np.pad(B, ((0, 0), (0, max(0, k - B.shape[1]))), mode='edge')[:, :k]; out.append(B)
    return 10 * np.log10(np.concatenate(out, 1) + 1e-12)
M, F = bands('out/_mus.npy'), bands('out/_fx.npy'); d = F - M; floor = -78
hf = ((d > -4) & (F > floor)) * W[:, None]; hm = ((d < 4) & (M > floor)) * W[:, None]; hf, hm = hf.sum(0) / W.sum(), hm.sum(0) / W.sum(); np.save('out/_heard.npy', np.stack([hf, hm]))
if __name__ == '__main__':
    low = []
    for e in sfx.write():
        t, stem, k = e[1], e[2], e[3]
        if stem == 'bed': continue
        n = k.get('name', k.get('inst')); 
        if n in ('crystal', 'tick', 'streak', 'step'): continue
        i = int(t * 20); s = hf[max(0, i - (20 if k.get('mid') or k.get('end') else 0)):i + 40]; low.append((round(float(np.percentile(s, 90)), 2), round(t, 1), n))
    low.sort(); print('effects hardest to hear (share of hearing they win at their best):', low[:28])
    print('section          effects heard in  | music heard in (share of the bands, median)')
    for (n, a), (_, b) in zip(A, A[1:]): q = slice(int(a * 20), int(b * 20)); print(f'{a:6.1f} {n:15} {np.median(hf[q]):.2f}  {np.median(hm[q]):.2f}   music under a third for {float((hm[q] < .33).mean() * (b - a)):.1f} s')
def solve():                                                                # one more fader a scene for all effects together: up until they are heard in a third of the bands, down until the music keeps more than half of them
    import json; G = {}
    old = json.load(open('fxgain.json')) if __import__('os').path.exists('fxgain.json') else {}
    LOUD = {'great blow': .45, 'SUPERNOVA': .4, 'merger': .4, 'touch': .3, 'inside Neptune': .5, 'gap': .6, 'hollow': .72, 'one note': .72, 'Mars': .68, 'alone': .62}
    for (n, a), (_, b) in zip(A, A[1:]):
        if n == 'SILENCE': G[n] = 0.; continue
        q = slice(int(a * 20), int(b * 20)); D, m, f = d[:, q], M[:, q], F[:, q]; w = W[:, None]
        sf = lambda g: float(np.median((((D + g > -4) & (f + g > floor)) * w).sum(0) / W.sum())); sm = lambda g: float(np.median((((D + g < 4) & (m > floor)) * w).sum(0) / W.sum())); g = 0.
        if sf(0) < .34: g = next((x for x in np.arange(0, 8.1, .5) if sf(x) >= .34), 8.)
        while g > -9 and sm(g) < LOUD.get(n, .60): g -= .5
        G[n] = round(float(np.clip(old.get(n, 0.) + g, -9, 3 if n in ('morning', 'lights out') else 8)), 1)
    json.dump(G, open('fxgain.json', 'w')); return G
