"""Moves the fader of every scene so that it averages the loudness plan.py asks for. python balance.py film.wav; then render again."""
import sys, json, os, numpy as np, engine as E, plan
from scipy.io import wavfile
SR, w = wavfile.read(sys.argv[1]); x = w.astype(np.float32).T / 32768; k = E.fil(x, ('hs', 1500, .7, 4), ('hp', 38, .5)); c = np.concatenate([[0], np.cumsum((k ** 2).sum(0).astype(np.float64))]); L = lambda a, b: -.691 + 10 * np.log10((c[min(len(c) - 1, int(b * SR))] - c[int(a * SR)]) / ((b - a) * SR) + 1e-12)
S = plan.scenes(json.load(open('cues.json'))); f = json.load(open('faders.json')) if os.path.exists('faders.json') else {}; far = 0
for (a, n, want, _), (b, *_) in zip(S, S[1:]):
    if want is None: f[n] = f.get(prev, 0.) if n == 'tail' else 0.; continue
    d = want - L(a, b); far = max(far, abs(d)); f[n] = round(float(np.clip(f.get(n, 0.) + d * (1. if d < 0 else 1.15), -24, 16)), 1); prev = n
json.dump(f, open('faders.json', 'w'), indent=1); print('furthest from the plan by %.1f dB' % far)
