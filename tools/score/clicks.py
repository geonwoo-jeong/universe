"""Looks for clicks: python clicks.py film.wav t [t ...]. In half a second round each t, the sharpest millisecond above 8 kHz against its own neighbours (60 ms on both sides), dB. A blow or a crystal shows too, but at its own time; a click stands alone at a cut."""
import sys, numpy as np, engine as E
from scipy.io import wavfile
SR, w = wavfile.read(sys.argv[1]); x = w.astype(np.float32).T / 32768
for c in map(float, sys.argv[2:]):
    a = int((c - .35) * SR); y = E.fil(x[:, a:int((c + .35) * SR)], ('hp', 8000), ('hp', 8000)); y = (y[:, :y.shape[1] // 48 * 48].reshape(2, -1, 48) ** 2).sum((0, 2)); e = 10 * np.log10(y / 48 + 1e-13); r = [e[i] - np.max(np.r_[e[max(0, i - 60):i - 3], e[i + 4:i + 60]]) for i in range(100, len(e) - 100)]; i = int(np.argmax(r)); s = x[:, a:a + 33600]; j = np.abs(np.diff(s, axis=1)).max(0); k = int(j[4800:-4800].argmax()) + 4800
    print(f'{c:8.2f}  sharpest ms {r[i]:+5.1f} dB over its neighbours, at {c - .35 + (i + 100) * .001:.3f} ({e[i + 100]:.0f} dBFS);   largest step between samples {j[k]:.4f} at {c - .35 + k / SR:.3f}')
