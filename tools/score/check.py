"""What can be measured without ears: is every instrument on the beat, do the great moments land on the frame, is the silence silent, is the tone even, does it survive a small speaker."""
import sys, numpy as np, loud, engine as E, orch as O
from scipy.io import wavfile; from scipy.signal import welch, butter, sosfiltfilt
x = wavfile.read(sys.argv[1])[1].T.astype(np.float32) / 32768; SR = 48000; bad = 0
off = {}
for i, ms in dict(vln=(62, 74, 86), vla=(55, 65), vc=(38, 50, 62), cb=(29, 38), horn=(50, 62), tpt=(65, 74), tbn=(41, 53), tuba=(34,), solo=(69, 81), flute=(74, 86), oboe=(74,), clar=(64,), organ=(62,), pedal=(38,), piano=(38, 62, 86), harp=(62, 86), glock=(86, 98), vc_sp=(38, 50, 62), vla_sp=(62, 74), vln_sp=(62, 74), vc_pz=(50, 62), vla_pz=(62,), aah=(50, 62, 74), ooh=(62,)).items():
    q = []
    for m in ms:
        for sd in range(3): y, lead = O.note(i, m, 1.2, .7, att=.03, seed=sd, copies=2 if '_' in i else 1); e = np.convolve(np.abs(y).max(0), np.ones(480) / 480, 'same'); r = np.median(e[int(.3 * SR):int(1. * SR)]) if '_' not in i and i not in ('piano', 'harp', 'glock') else e.max(); q.append(np.argmax(e > .5 * r) / SR - lead)
    off[i] = np.median(q) * 1000
print('half strength after the beat, ms:', {k: round(float(v)) for k, v in off.items()})
H = dict(sunrise=13, clouds=56.4, burst=63.5, rings=87.2, jupiter=104, blow=108.4, flare=126, sunedge=141.7, arches=146.5, eruption=151.5, solar=162, sirius=191, rigel=213.5, betelgeuse=237, supernova=247.3, neutron=256.755, flung=263.922, vycma=276, m87=303, jets=333, merger=343.5, ignites=371.1, milkyway=401, firstpass=436, lastmerger=446.5, virgo=466, laniakea=506, web=536, universe=571, touch=584.5, firstlight=602.45, ours=630.5, omega=635, crab=641.4, earth=703)
e = np.sqrt(np.convolve((x ** 2).sum(0), np.ones(960) / 960, 'same')); o = []
for n, t in H.items(): i = int(t * SR); s = e[i - 14400:i + 14400:48]; d = s[20:] / (s[:-20] + 1e-3); k = np.argmax(d) + 10 - 300; before, after = 20 * np.log10(np.median(e[i - 14400:i - 1500]) + 1e-5), 20 * np.log10(e[i:i + 9600].max() + 1e-5); o.append((n, int(k), round(float(after - before), 1)))
print('hit: ms off, dB above the moment before'); print(' '.join(f'{n} {k:+d}/{g}' for n, k, g in o))
q = x[:, int(599.5 * SR):int(602.39 * SR)]; print('silence', float(np.abs(q).max()), ' true peak', round(float(20 * np.log10(E.between(x).max())), 2), 'dB')
f, P = welch(x.mean(0), SR, nperseg=16384); bands = [31.5 * 2 ** (i / 1) for i in range(10)]; print('octaves dB:', {int(b): round(float(10 * np.log10(P[(f > b / 1.41) & (f < b * 1.41)].sum() + 1e-12)), 1) for b in bands})
hp = sosfiltfilt(butter(4, 180, 'hp', fs=SR, output='sos'), x); a, b = loud.curve(x, 3, 1), loud.curve(hp, 3, 1); w = a > -60; d = (a - b)[w]; t = np.flatnonzero(w)[d > 5]; print('lost on a small speaker: median', round(float(np.median(d)), 1), 'LU; over 5 LU at', t[:40])
c = [np.corrcoef(x[0, i * SR:(i + 5) * SR], x[1, i * SR:(i + 5) * SR])[0, 1] for i in range(0, 595, 5)]; print('left and right alike: median', round(float(np.median(c)), 2), 'lowest', round(float(min(c)), 2)); m = np.abs(x).max(0); print('longest stretch under -45 dB outside the silence', max((len(s) for s in ''.join('1' if v < .0056 else '0' for v in m[:int(599 * SR)][:len(m[:int(599 * SR)]) // 480 * 480].reshape(-1, 480).max(1)).split('0')), default=0) / 100, 's')
