import numpy as np
from scipy.signal import lfilter, resample_poly
SR = 48000
def kw(x): x = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585], x, axis=-1); return lfilter([1, -2, 1], [1, -1.99004745483398, .99007225036621], x, axis=-1)
def curve(x, win=.4, hop=.1):                                              # LUFS every hop seconds over a window
    y = (kw(x).astype(np.float64) ** 2).sum(0); c = np.concatenate([[0], np.cumsum(y)]); n = int((len(y) - win * SR) / (hop * SR)); i = (np.arange(n) * hop * SR).astype(int); return -.691 + 10 * np.log10((c[i + int(win * SR)] - c[i]) / (win * SR) + 1e-12)
def gated(l):                                                              # integrated loudness of a stretch of 400 ms blocks
    l = l[l > -70]
    if not len(l): return -99.
    m = lambda q: 10 * np.log10(np.mean(10 ** (q / 10))); k = l[l > m(l) - 10]; return float(m(k))
