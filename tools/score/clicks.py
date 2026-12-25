import numpy as np, sys
from scipy.signal import butter, sosfilt
s = butter(4, 6000, 'hp', fs=48000, output='sos')
for n in ('str', 'mel', 'cho', 'brs', 'org', 'pls', 'key', 'fx', 'bed'):
    x = sosfilt(s, np.load(f'out/{n}_dry.npy', mmap_mode='r').mean(0)); a = np.abs(x); k = 480; m = a[:len(a) // 48 * 48].reshape(-1, 48).max(1); bg = np.array([np.median(m[max(0, i - 30):i + 30]) for i in range(0, len(m), 10)]).repeat(10)[:len(m)]; r = m / (bg + 2e-4); j = np.flatnonzero((r > 22) & (m > .004)); j = j[np.diff(j, prepend=-99) > 20]; print(n, len(j), 'sharp ticks', [(round(i / 1000, 2), round(float(m[i]), 3)) for i in j[:14]])
