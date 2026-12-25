"""Plays the written notes (piece.py) and the effects (sfx.py) into stems: out/<stem>_dry.npy and _hall.npy. render.py [music|sfx] [from to]"""
import sys, os, numpy as np, multiprocessing as mp, functools
import orch as O, engine as E, loud
SR = 48000; LEN = 727.0; HERE = os.path.dirname(os.path.abspath(__file__))
@functools.lru_cache(maxsize=300)
def synth(name, a, k): import sfx; return getattr(sfx if hasattr(sfx, name) and name not in ('F', 'R') else E, name)(*a, **dict(k)).astype(np.float32)
def aim(x, lufs):                                                          # as loud as asked, measured where it is loudest
    w = int(.52 * SR); y = x if x.shape[1] > w else np.pad(x, ((0, 0), (0, w - x.shape[1]))); return x * 10 ** ((lufs - loud.curve(y, .4, .05).max()) / 20)
def bal(x, p): return x * np.array([[min(1., 1 - p)], [min(1., 1 + p)]], np.float32)
SEND = dict(prc=.34, cho=.55, str=.36, brs=.42, key=.44, org=.48, fx=.22, bed=.10)
import loud as _l
def one(e):
    kind, t, stem, d, g, far = e
    if kind == 'note': x, lead = O.note(**d); t -= lead; s = O.FAM[d['inst'].split('_')[0]][1]
    elif kind == 'hit':
        d = dict(d); ends = d.pop('ends'); l = d.pop('lufs', None); x = O.hit(**d) * .30; s = SEND[stem]; x = x if l is None else aim(x, l)
        if ends: t -= (int(np.argmax(np.abs(x).max(0))) if x.shape[1] else 0) / SR
        else: t -= .009
    else:
        a = d['a']; k = dict(d['k']); k.setdefault('seed', int(t * 97) % 5 + 1); x = synth(d['name'], a, tuple(sorted(k.items()))) * (1.05 if d['name'] == 'choir' else .55); s = SEND[stem]
        if 'lufs' in d: x = bal(aim(x, d['lufs']), d['pan']); t -= x.shape[1] / SR * (.5 if d['mid'] else 1 if d['end'] else 0)
    f = far or 0.; return t, stem, x * g * (1 - .62 * min(1, f)), s * g * (1 + 1.5 * f) / max(1e-9, g * (1 - .62 * min(1, f)))
def job(evs):
    t0 = min(e[1] for e in evs) - 9; o0 = int(t0 * SR); acc = {}
    done = [one(e) for e in evs]; end = max(int(t * SR) - o0 + x.shape[1] for t, _, x, _ in done) + 8
    for t, st, x, s in done:
        i = int(t * SR) - o0
        if i < 0: x = x[:, -i:]; i = 0
        if st not in acc: acc[st] = np.zeros((2, 2, end), np.float32)
        acc[st][0, :, i:i + x.shape[1]] += x; acc[st][1, :, i:i + x.shape[1]] += x * s
    return o0, acc
def run(EV, a=0., b=LEN):
    ev = sorted((e for e in EV if a - 16 < e[1] < b), key=lambda e: e[1]); ch, cur = [], []
    for e in ev:
        if cur and (len(cur) >= 90 or e[1] - cur[0][1] > 9): ch.append(cur); cur = []
        cur.append(e)
    ch.append(cur); N = int((LEN + 14) * SR); bus = {}
    with mp.get_context('spawn').Pool(9) as pool:
        for o, acc in pool.imap_unordered(job, ch):
            for st, x in acc.items():
                if st not in bus: bus[st] = np.zeros((2, 2, N), np.float32)
                i = max(0, -o); j = min(x.shape[2], N - o); bus[st][:, :, o + i:o + j] += x[:, :, i:j]
    return bus
if __name__ == '__main__':
    import importlib; what = sys.argv[1]; a, b = (float(sys.argv[2]), float(sys.argv[3])) if len(sys.argv) > 3 else (0., LEN); m = importlib.import_module(dict(music='piece', sfx='sfx')[what]); bus = run(m.write(), a, b)
    if what == 'sfx': y = m.air(); bus['air'] = np.stack([y, y * .12])
    os.makedirs(HERE + '/out', exist_ok=True); ir = E.room([4.4, 4.1, 3.6, 2.9, 2.0, 1.1], .026, .035, 1)
    for st, x in bus.items(): np.save(f'{HERE}/out/{st}_dry.npy', x[0]); np.save(f'{HERE}/out/{st}_hall.npy', E.convolve(x[1], ir)); print(st, 'peak', round(float(np.abs(x[0]).max()), 2), 'rms', round(float(np.sqrt((x[0] ** 2).mean())), 4), flush=True)
