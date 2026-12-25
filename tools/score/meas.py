"""Loudness of a mix over given stretches, whole and through a 180 Hz high-pass (a laptop's speakers). python meas.py film.wav 343.5 344.4 [a b ...]   |   python meas.py film.wav curve from to step"""
import sys, numpy as np, engine as E
from scipy.io import wavfile
SR, w = wavfile.read(sys.argv[1]); x = w.astype(np.float32).T / 32768; A = sys.argv[2:]
K = lambda y: np.concatenate([[0], np.cumsum((E.fil(y, ('hs', 1500, .7, 4), ('hp', 38, .5)) ** 2).sum(0).astype(np.float64))])
c, s = K(x), K(E.fil(x, ('hp', 180, .7), ('hp', 180, .7))); L = lambda c, a, b: -.691 + 10 * np.log10((c[min(len(c) - 1, int(b * SR))] - c[int(a * SR)]) / ((b - a) * SR) + 1e-12)
if A[0] == 'curve':
    a, b, d = map(float, A[1:4])
    for t in np.arange(a, b, d): l, h = L(c, t, t + d), L(s, t, t + d); print(f'{t:7.2f} {l:6.1f} {h:6.1f} ' + '#' * int(max(0, l + 60)))
else:
    A = list(map(float, A))
    for a, b in zip(A[::2], A[1::2]): l, h = L(c, a, b), L(s, a, b); y = x[:, int(a * SR):int(b * SR)]; print(f'{a:7.2f}-{b:7.2f}  {l:6.1f} LUFS   small speakers {h:6.1f}  loss {l - h:4.1f}   rms {10 * np.log10((y ** 2).mean() + 1e-12):6.1f} dBFS  peak {20 * np.log10(np.abs(y).max() + 1e-9):5.1f}')
