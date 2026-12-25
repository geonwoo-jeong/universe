"""What the eye gets, as numbers a sound can follow: motion of the left, middle and right third without the flicker of light, 30 a second (seen.json is measured from the film itself), and every moment something goes by."""
import json, os, numpy as np
from scipy.signal import find_peaks
H = os.path.dirname(os.path.abspath(__file__)); D = np.array(json.load(open(H + '/seen.json'))); FPS = 30; L, M, W = D[:, :3], D[:, 3:6], D[:, 6:]
dL = np.abs(np.diff(L, axis=0, prepend=L[:1])); m = np.maximum(0, M - 1.1 * dL); med = np.stack([np.median(np.stack([np.roll(m[:, c], k) for k in range(-3, 4)]), 0) for c in range(3)], 1); m = np.minimum(m, med * 2.2 + .002)
w = np.hanning(9); w /= w.sum(); MOVE = np.stack([np.convolve(m[:, c], w, 'same') for c in range(3)], 1); LIGHT = np.stack([np.convolve(L[:, c], w, 'same') for c in range(3)], 1)
def passes(prom=.55):
    s = MOVE.sum(1); w = np.hanning(121); slow = np.convolve(s, w / w.sum(), 'same') + .012; r = s / slow; out = []
    for i in find_peaks(r, prominence=prom, distance=18)[0]:
        a = slice(max(0, i - 20), i); b = slice(i, i + 20); x = lambda q: float((MOVE[q, 2].sum() - MOVE[q, 0].sum()) / (MOVE[q].sum() + 1e-6)); h = s > s[i] * .55; j = i
        while j > 0 and h[j]: j -= 1
        k = i
        while k < len(h) - 1 and h[k]: k += 1
        out.append((round(i / FPS, 2), round(float(r[i]), 2), round(float(s[i]), 3), round(x(a), 2), round(x(b), 2), round((k - j) / FPS, 2)))
    return out
if __name__ == '__main__':
    p = passes(); print(len(p), 'time, over its surroundings, size, side before, side after, seconds'); print('\n'.join(map(str, p)))
