"""The sound of standing still out here: sixteen seconds of the film's own opening chord that close on themselves."""
import sys, numpy as np, orch as O, engine as E, sfx
from scipy.io import wavfile
SR = 48000; n = 34 * SR; dry = np.zeros((2, n), np.float32); wet = dry.copy()
def add(t, x, g=1., w=.5): i = int(t * SR); e = min(n, i + x.shape[1]); dry[:, i:e] += x[:, :e - i] * g; wet[:, i:e] += x[:, :e - i] * g * w
for t in np.arange(0, 30, 4.):
    k = int(t / 4) % 4
    for inst, m, v, g in (('cb', 38 if k % 2 == 0 else 33, .35, .9), ('vc', 50, .3, .8), ('vla', (57, 60, 57, 55)[k], .26, .7), ('vln', (74, 76, 69, 72)[k], .22, .5), ('ooh', (62, 64, 62, 57)[k], .3, .6), ('ooh', (69, 67, 69, 65)[k], .26, .5)): add(max(0, t - .5), O.note(inst, m, 5.4, v, att=2., rel=2.2, copies=2, seed=int(t) + m)[0], g)
r = np.random.default_rng(3)
for t in np.sort(r.uniform(0, 30, 9)): add(t, O.note('harp', int(r.choice([74, 77, 81, 86, 88])), 3., .25, seed=int(t * 9), pan=float(r.uniform(-.7, .7)))[0], 1.6, 1.6)
add(0, sfx.hull(33.), .16, .05); y = dry + E.convolve(wet, E.room([4.4, 4.1, 3.6, 2.9, 2.0, 1.1], .026, .035, 1)); L, f = 16 * SR, 4 * SR; y = y[:, 10 * SR:]; k = np.sqrt(np.linspace(0, 1, f)).astype(np.float32); z = y[:, :L].copy(); z[:, :f] = y[:, :f] * k + y[:, L:L + f] * k[::-1]
z = np.concatenate([z[:, -SR // 2:], z, z[:, :SR]], 1); z *= .062 / np.sqrt(np.mean(z ** 2)); wavfile.write(sys.argv[1], SR, (np.clip(z.T, -1, 1) * 32767).astype(np.int16)); print('void', z.shape[1] / SR, 's, peak', round(float(np.abs(z).max()), 3), 'seam', float(np.abs(z[:, SR // 2 + L] - z[:, SR // 2]).max()))
