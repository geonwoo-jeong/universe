import sys, numpy as np, loud
from scipy.io import wavfile; from scipy.signal import stft
from tempo import A
new, old, out = sys.argv[1:4]; rd = lambda p: wavfile.read(p)[1].T.astype(np.float32) / 32768
x = rd(new); L = loud.curve(x, 3., .5); o = rd(old) if old != '-' else None; Lo = loud.curve(o, 3., .5) if o is not None else None
f, t, Z = stft(x.mean(0), 48000, nperseg=8192, noverlap=8192 - 48000 // 4 if 8192 > 12000 else 0); P = 20 * np.log10(np.abs(Z) + 1e-6); W, H = 2900, 560; fr = np.geomspace(28, 16000, H)[::-1]; ti = np.linspace(0, 726, W); a = np.zeros((H, W)); jt = np.clip(np.searchsorted(t, ti), 0, len(t) - 1)
for i, q in enumerate(fr): a[i] = P[np.argmin(np.abs(f - q)), jt] + 3.5 * np.log2(q / 200)
a = np.clip((a + 95) / 65, 0, 1); im = np.stack([np.clip(a * 1.6 - .5, 0, 1), np.clip(a * 1.5 - .25, 0, 1) ** 1.2, np.clip(a * 1.2, 0, 1) * (1 - .4 * a)], -1); g = np.zeros((300, W, 3)); y = lambda v: int(np.clip((-4 - v) / 40 * 299, 0, 299))
for v in range(-10, -45, -10): g[y(v)] = .25
for l, c in ((Lo, (.45, .45, .5)), (L, (1., .8, .3))):
    if l is None: continue
    for i in range(W): v = np.interp(ti[i], np.arange(len(l)) * .5 + 1.5, l); k = y(v); g[max(0, k - 1):k + 2, i] = c
for n, s in A: j = int(s / 726 * W); g[:, min(W - 1, j)] = np.maximum(g[:, min(W - 1, j)], .22)
im = np.concatenate([im, g]); import zlib, struct; q = (np.clip(im, 0, 1) * 255).astype(np.uint8); raw = b''.join(b'\0' + r.tobytes() for r in q); ch = lambda k, d: struct.pack('>I', len(d)) + k + d + struct.pack('>I', zlib.crc32(k + d)); open(out, 'wb').write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', q.shape[1], q.shape[0], 8, 2, 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw, 6)) + ch(b'IEND', b''))
for nm, l in (('old', Lo), ('new', L)):
    if l is None: continue
    m = (np.arange(len(l)) * .5 < 595) ; q = l[m]; d = np.abs(q[4:] - q[:-4]); print(nm, 'jumps of the 3 s loudness over 2 s: median', round(float(np.median(d)), 2), 'over 6 dB', int((d > 6).sum()), 'over 10 dB', int((d > 10).sum()), 'range 5-95 %', np.percentile(q, [5, 95]).round(1))
