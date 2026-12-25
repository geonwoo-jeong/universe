"""Measures a finished mix against the film: python check.py film.wav [score.mp3]. Exit code 1 if a blow is late, a silence is not silent, or the ceiling is broken."""
import sys, re, subprocess, collections, numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly
import compose as C, engine as E
import json, plan
from plan import HITS, COMET, PLANETS, SILENT, HUSH, SMALL, LOUDEST
CUES = json.load(open("cues.json")); SCENES = [z[:2] for z in plan.scenes(CUES)]; PULSES = CUES['beams'][:13]
SR, w = wavfile.read(sys.argv[1]); x = w.astype(np.float32).T / 32768; n = x.shape[1]; m = x.mean(0); bad = []; db = lambda v: 10 * np.log10(v + 1e-12)
# ---- onsets: where the spectrum jumps most within a quarter of a second of the time asked for, to 2.5 ms
def flux(c, r=.25):
    H = 120; a = int((c - r) * SR); s = m[max(0, a - 512):int((c + r) * SR) + 512]; S = np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(s, 512)[::H] * np.hanning(512))); f = np.maximum(0, np.log1p(80 * S[2:]) - np.log1p(80 * S[:-2])).sum(1); return (max(0, a - 512) + (np.arange(len(f)) + 1) * H + 256) / SR, f
e = lambda a, b: db((x[:, int(a * SR):int(b * SR)] ** 2).mean())
print('HITS (ms from the picture, jump in dB)')
# the sunburst is searched within .12 s, not .25: just before it there is only radio static, and every crackle of that is a jump; the neutron star because its second beat, .147 s later, is the louder one
for k, c in HITS.items():
    T, f = flux(c, .12 if k in ('sunburst', 'neutron') else .25); d = 1000 * (T[f.argmax()] - c); j = e(c, c + .3) - e(c - .3, c - .03); ok = abs(d) <= 15; bad += [] if ok else [f'{k} lands {d:+.0f} ms']; print(f'  {k:12s}{c:7.1f} {d:+4.0f} ms {j:+5.1f} dB', '' if ok else '  <-- LATE', end='\n' if k != 'x' else '')
D = [1000 * (lambda T, f: T[f.argmax()] - c)(*flux(c, .07)) for c in PULSES]; print('  pulsar beats (ms):', ' '.join(f'{d:+.0f}' for d in D)); bad += ['pulsar drifts'] if max(map(abs, D)) > 15 else []
D = [1000 * (lambda T, f: T[f.argmax()] - c)(*flux(c, .10)) for c in COMET]; print('  ten large impacts (ms):', ' '.join(f'{d:+.0f}' for d in D)); bad += ['an impact is late'] if max(map(abs, D)) > 15 else []
D = [1000 * (lambda T, f: T[f.argmax()] - c)(*flux(c, .05)) for c in PLANETS]; print('  nine planets going by (ms):', ' '.join(f'{d:+.0f}' for d in D)); bad += ['a planet is late'] if max(map(abs, D)) > 15 else []
print('SILENCES')
for a, b in SILENT: v = e(a, b); p = 20 * np.log10(np.abs(x[:, int(a * SR):int(b * SR)]).max() + 1e-9); print(f'  {a}-{b}: {v:.0f} dBFS rms, peak {p:.0f}'); bad += [f'silence at {a} is {v:.0f} dBFS'] if v > -45 else []
q = np.array([e(t, t + .5) for t in np.arange(0, 721, .5)]); run = 0
for i, v in enumerate(q):
    run = run + 1 if v < -52 and not any(a - .5 <= i / 2 <= b for a, b in SILENT) else 0
    if run == 4: bad.append(f'dead stretch at {i/2-1.5:.0f} s'); print('  dead stretch at', i / 2 - 1.5)
# ---- scene by scene
kw = E.fil(x, ('hs', 1500, .7, 4), ('hp', 38, .5)); c = np.concatenate([[0], np.cumsum((kw ** 2).sum(0).astype(np.float64))]); L = lambda a, b: -.691 + 10 * np.log10((c[min(n, int(b * SR))] - c[int(a * SR)]) / ((min(n, int(b * SR)) - int(a * SR))) + 1e-12)
C.cues = CUES; C.write() if not C.EV else None; print(len(C.EV), 'events, and', sum(len(e[2][3]) - 1 for e in C.EV if e[1] == 'redshift'), 'more notes inside the tapes of the horizon'); F = np.fft.rfftfreq(8192, 1 / SR); Wn = np.hanning(8192); prev = None; rows = []
RUN = dict(strings=1, brass=1, choir=1, organ=1, drone=1, braam=1, cluster=2, glass=1, breath=0, solo=0, flute=0, ondes=0, voice=0, reed=0)
print('SCENES                        LUFS  top3s  low1s  centroid  <150Hz >4k  notes/s  contrast  main voices')
for (a, k), (b, _) in zip(SCENES, SCENES[1:]):
    P = np.mean([np.abs(np.fft.rfft(m[i:i + 8192] * Wn)) ** 2 for i in range(int(a * SR), int(min(b * SR, n) - 8192), 4096)] or [np.zeros(4097)], 0) + 1e-15; A = np.sqrt(P); cen = float((A * F)[F > 25].sum() / A[F > 25].sum()); lo, hi = db(P[(F > 25) & (F < 150)].sum() / P.sum()), db(P[F > 4000].sum() / P.sum())
    ev = [q_ for q_ in C.EV if a - .05 <= q_[0] < b - .05]; wt = collections.Counter()
    for t, ins, ar, kw_, g, *_ in ev: nm = ar[0] if ins == 'rev' else ins; d = ar[1] if ins in RUN and len(ar) > 1 and isinstance(ar[1], (int, float)) and ins != 'cluster' else ar[2] if ins == 'cluster' else sum(z[1] for z in ar[0]) if ins in ('solo', 'flute', 'ondes', 'voice', 'reed') else ar[0] if ins in ('breath', 'blast', 'rings', 'chirp', 'helio', 'boil', 'fire', 'tear', 'whisper', 'relic', 'clockup', 'dawn', 'ringdown', 'thunder', 'unfold', 'crab', 'comet') else .35; wt[nm] += (C.MIX[nm][0] * g) * min(d, b - a) ** .7
    s = np.array([L(t, t + 3) for t in np.arange(a, max(a + .1, b - 3), .5)]) if b - a > 3.5 else np.array([L(a, b)]); z = np.array([L(t, t + 1) for t in np.arange(a, max(a + .1, b - 1), .5)]); l = L(a, b)
    v = np.array([l / 6, np.log2(cen) * 2, lo / 6, hi / 8, np.log2(1 + len(ev) / (b - a))]); con = 0 if prev is None else np.sqrt(((v - prev) ** 2).sum()); prev = v
    print(f'{a:6.1f} {k:20s} {l:6.1f} {s.max():6.1f} {z.min():6.1f}  {cen:7.0f}  {lo:6.1f} {hi:6.1f}  {len(ev)/(b-a):5.1f}   {con:5.1f}    ', ', '.join(z_ for z_, _ in wt.most_common(5)))
g = np.array([L(t, t + .4) for t in np.arange(0, 726, .1)]); g = g[g > -70]; g2 = g[g > db(np.mean(10 ** (g / 10))) - 10]; st = np.array([L(t, t + 3) for t in np.arange(0, 719, .5)])
print('integrated %.1f LUFS; short-term: 5%% %.1f, median %.1f, 95%% %.1f, loudest %.1f at %.0f s' % (db(np.mean(10 ** (g2 / 10))), *np.percentile(st, [5, 50, 95]), st.max(), st.argmax() / 2)); top = [(round(float(st[int(t * 2)]), 1), t) for t in (247.5, 343.5, 401, 436, 571, 584.5, 634.2, 695.9)]; print('  short-term from', ', '.join(f'{t}: {v}' for v, t in top)); print('  samples at the ceiling: %d' % (np.abs(x) > .74).sum())
far = L(LOUDEST, LOUDEST + 3) - max(L(t, t + 3) for t in np.arange(0, 719, .1) if abs(t - LOUDEST) > 3); print('three seconds from %g: %.1f LUFS, %+.1f LU over the loudest three anywhere else' % (LOUDEST, L(LOUDEST, LOUDEST + 3), far)); bad += ['the universe is not the loudest'] if far < 0 else []
hs = E.fil(x, ('hp', 180, .7), ('hp', 180, .7)); hs = E.fil(hs, ('hs', 1500, .7, 4), ('hp', 38, .5)); hc = np.concatenate([[0], np.cumsum((hs ** 2).sum(0).astype(np.float64))]); H = lambda a, b: -.691 + 10 * np.log10((hc[int(b * SR)] - hc[int(a * SR)]) / ((b - a) * SR) + 1e-12)
for a, b, k in HUSH: print(f'  hush {a}-{b}: {L(a, b):.1f} LUFS'); bad += [f'no hush at {a}'] if L(a, b) > k else []
for a, b, k in SMALL: print(f'  small speakers {a}-{b}: {L(a, b):.1f} LUFS, {L(a, b) - H(a, b):.1f} LU lost'); bad += [f'{a} is lost on small speakers'] if L(a, b) - H(a, b) > k else []
for f in sys.argv[1:]:
    o = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', f, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr; o = o[o.rfind('Summary'):]; I, R, TP = (float(re.search(p + r'\s+(-?[\d.]+)', o).group(1)) for p in ('I:', 'LRA:', 'Peak:')); print(f'{f}: {I} LUFS, range {R} LU, true peak {TP} dBFS'); bad += [f'{f} true peak {TP}'] if TP > -1 else []
print('OK' if not bad else 'PROBLEMS: ' + '; '.join(bad)); sys.exit(bool(bad))
