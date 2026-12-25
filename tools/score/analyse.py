"""A picture of the whole score: spectrogram and loudness, six rows of 120 seconds. python analyse.py film.wav film.png [from to]"""
import sys, json, numpy as np, plan, engine as E
from scipy.io import wavfile
from scipy.signal import spectrogram, resample_poly
from PIL import Image, ImageDraw
SR, x = wavfile.read(sys.argv[1]); x = x.astype(np.float32).T / 32768; m = x.mean(0); S = [z[:2] for z in plan.scenes(json.load(open('cues.json')))]
A, Z_ = (float(sys.argv[3]), float(sys.argv[4])) if len(sys.argv) > 4 else (0., 720.); R = 6 if len(sys.argv) < 5 else 5; row = (Z_ - A) / R; m = m[int(A * SR):int(Z_ * SR)]; W, HT = 1560, 215
f, t, Z = spectrogram(resample_poly(m, 1, 2), SR / 2, nperseg=4096 if row > 40 else 2048, noverlap=2048 if row > 40 else 1536); Z = 10 * np.log10(Z + 1e-13); idx = np.searchsorted(f, np.geomspace(30, 11500, HT)).clip(1, len(f) - 1); Z = Z[idx][::-1]
kw = E.fil(x[:, int(A * SR):int(Z_ * SR)], ('hs', 1500, .7, 4), ('hp', 38, .5)); c = np.concatenate([[0], np.cumsum((kw ** 2).sum(0).astype(np.float64))]); n = len(c) - 1
im = Image.new('RGB', (W + 30, R * (HT + 85)), 'black'); d = ImageDraw.Draw(im)
for r in range(R):
    a = r * row; j = (t >= a) & (t < a + row); z = np.clip((Z[:, j] + 105) / 75, 0, 1); y = r * (HT + 85)
    if z.shape[1]: rgb = np.stack([np.clip(z * 2.2 - .5, 0, 1), np.clip(z * 2 - .95, 0, 1), np.clip(np.minimum(z * 2.4, 1.6 - z), 0, 1)], -1); w = int(W * z.shape[1] / max(1, row / (t[1] - t[0]))); im.paste(Image.fromarray((rgb * 255).astype(np.uint8)).resize((min(W, w), HT)), (30, y + 14))
    for i in range(W):
        q = a + i * row / W; i0, i1 = int(q * SR), int((q + .4) * SR)
        if i1 < n: l = -.691 + 10 * np.log10((c[i1] - c[i0]) / (i1 - i0) + 1e-9); h = max(0, (l + 45) * 1.6); d.line([(30 + i, y + HT + 80), (30 + i, y + HT + 80 - h)], fill=(120, 200, 140))
    for v in (-10, -20, -30): Y = y + HT + 80 - (v + 45) * 1.6; d.line([(30, Y), (30 + W, Y)], fill=(70, 70, 70)); d.text((4, Y - 6), str(v), fill=(160, 160, 160))
    for s, k in S:
        if a <= s - A < a + row: X = 30 + (s - A - a) / row * W; d.line([(X, y + 2), (X, y + HT + 80)], fill=(255, 255, 255)); d.text((X + 3, y + 1), f'{k} {s:.0f}', fill=(255, 255, 120))
im.save(sys.argv[2])
