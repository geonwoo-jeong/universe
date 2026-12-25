"""Who can be heard: the loudness of every instrument on its own, before the rooms, in a stretch of the film. python stems.py 617.4 621 [624.6 628 ...]"""
import sys, json, collections, numpy as np, compose as C, engine as E
C.cues = json.load(open('cues.json')); C.write(); A = [float(v) for v in sys.argv[1:]]
for a, b in zip(A[::2], A[1::2]):
    n = int((b - a) * C.SR); bus = {}
    for t, ins, ar, k, g, pan, h, v in C.EV:
        if t < b and t > a - 12:
            x = C.make(ins, ar, k); x = x if ins in C.FRONT else C.trimmed(x, t); o = int(round((t - a) * C.SR)); nm = ar[0] + '~' if ins == 'rev' else ins; q = max(0, -o); e = min(x.shape[1], n - o)
            if e > q: y = bus.setdefault(nm, np.zeros((2, n), np.float32)); y[:, o + q:o + e] += x[:, q:e] * (C.MIX[ar[0] if ins == 'rev' else ins][0] * g)
    r = {k: -.691 + 10 * np.log10((E.fil(y, ('hs', 1500, .7, 4), ('hp', 38, .5)) ** 2).sum(0).mean() + 1e-9) for k, y in bus.items()}; top = max(r.values()); print(f'{a:6.1f}-{b:6.1f} ', '  '.join(f'{k} {v - top:.0f}' for k, v in sorted(r.items(), key=lambda z: -z[1])))
