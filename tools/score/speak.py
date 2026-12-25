# how long each recording takes to speak: the time until its envelope first reaches half of what it holds, stored with the sample
import json, numpy as np, os
from orch import HERE, LOOPS
for fn in ('index.json', 'index_sf.json'):
    I = json.load(open(HERE + '/' + fn))
    for n, L in I.items():
        q = []
        for s in L:
            if fn == 'index_sf.json' and n not in ('aah', 'ooh'): continue
            x = np.load(HERE + '/cache/' + s['f'] + '.npy', mmap_mode='r'); m = np.abs(np.asarray(x[:, :48000 * 3])).max(0); k = 480; e = np.sqrt(np.convolve(m ** 2, np.ones(k) / k, 'same')); ref = np.median(e[int(len(e) * .2):int(len(e) * .8)]) if n in LOOPS else e.max(); s['t50'] = float(np.argmax(e > .5 * ref) / 48000); q.append(s['t50'])
        if q: print(f'{n:8} half level after ms: median {np.median(q) * 1000:5.0f}  slowest {max(q) * 1000:5.0f}')
    json.dump(I, open(HERE + '/' + fn, 'w'))
