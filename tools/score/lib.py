"""The recorded orchestra: finds every sample, hears its true pitch, trims its silence and keeps it as 48 kHz floats. Libraries: VSCO 2 CE and VCSL (both CC0), choir from MuseScore_General (MIT)."""
import re, os, sys, json, glob, numpy as np, multiprocessing as mp
from scipy.io import wavfile
from scipy.signal import resample_poly
SR = 48000; HERE = os.path.dirname(os.path.abspath(__file__)); L = HERE + '/lib/'; C = HERE + '/cache/'
V, W = L + 'VSCO-2-CE/', L + 'VCSL/'
SETS = {  # name: (glob, regexp for note and layer, lowest and highest midi note it can be)
 'vln': (V + 'Strings/Violin Section/susVib/*.wav', 55, 100), 'vla': (V + 'Strings/Viola Section/susvib/*.wav', 48, 93), 'vc': (V + 'Strings/Cello Section/susvib/*.wav', 36, 80), 'cb': (V + 'Strings/Solo Contrabass/SusVib/*.wav', 24, 62),
 'vln_sp': (V + 'Strings/Violin Section/[Ss]pic/*.wav', 55, 100), 'vla_sp': (V + 'Strings/Viola Section/spic/*.wav', 48, 93), 'vc_sp': (V + 'Strings/Cello Section/spic/*.wav', 36, 80), 'cb_sp': (V + 'Strings/Solo Contrabass/Spic/*.wav', 24, 62),
 'vln_tr': (V + 'Strings/Violin Section/[Tt]rem/*.wav', 55, 100), 'vla_tr': (V + 'Strings/Viola Section/trem/*.wav', 48, 93), 'vc_tr': (V + 'Strings/Cello Section/trem/*.wav', 36, 80),
 'vln_pz': (V + 'Strings/Violin Section/[Pp]izz/*.wav', 55, 100), 'vla_pz': (V + 'Strings/Viola Section/pizz/*.wav', 48, 93), 'vc_pz': (V + 'Strings/Cello Section/pizzT/*.wav', 36, 80), 'cb_pz': (V + 'Strings/Solo Contrabass/Pizz/*.wav', 24, 62),
 'solo': (V + 'Strings/Solo Violin/Arco Vib/*.wav', 55, 100),
 'horn': (V + 'Brass/F Horn/sus/*.wav', 30, 80), 'horn_st': (V + 'Brass/F Horn/stac/*.wav', 30, 80), 'tbn': (V + 'Brass/Tenor Trombone/sus/*.wav', 28, 74), 'tbn_st': (V + 'Brass/Tenor Trombone/stac/*.wav', 28, 74), 'tpt': (V + 'Brass/Trumpet/sus/*.wav', 52, 90), 'tpt_st': (V + 'Brass/Trumpet/stac/*.wav', 52, 90), 'tuba': (V + 'Brass/Tuba/sus/*.wav', 22, 62), 'tuba_st': (V + 'Brass/Tuba/stac/*.wav', 22, 62),
 'piano': (W + 'Chordophones/Zithers/Grand Piano, Steinway B/Sus/*.wav', 21, 108), 'harp': (W + 'Chordophones/Composite Chordophones/Concert Harp/*.wav', 23, 104), 'organ': (W + 'Aerophones/Edge-blown Aerophones/Pipe Organ/Loud/*.wav', 30, 100), 'organ_q': (W + 'Aerophones/Edge-blown Aerophones/Pipe Organ/Quiet/*.wav', 30, 100), 'pedal': (W + 'Aerophones/Edge-blown Aerophones/Pipe Organ/Loud Pedal/*.wav', 20, 70), 'pedal_q': (W + 'Aerophones/Edge-blown Aerophones/Pipe Organ/Quiet Pedal/*.wav', 20, 70),
 'timp': (W + 'Membranophones/Struck Membranophones/Timpani 2/Hit/*.wav', 34, 62), 'chimes': (W + 'Idiophones/Struck Idiophones/Tubular Bells 1/*.wav', 55, 85), 'glass': (W + 'Idiophones/Friction Idiophones/Wine Glasses/Sustains/*/*.wav', 60, 90), 'vibes': (W + 'Idiophones/Struck Idiophones/Vibraphone/**/*.wav', 50, 92), 'glock': (W + 'Idiophones/Struck Idiophones/Glockenspiel/*.wav', 70, 112),
 'flute': (V + 'Woodwinds/Flute*/*/*.wav', 58, 100), 'oboe': (V + 'Woodwinds/Oboe*/*/*.wav', 56, 96), 'clar': (V + 'Woodwinds/Clarinet*/*/*.wav', 48, 94)}
HITS = {'bd': W + 'Membranophones/Struck Membranophones/Bass Drum 2/*.wav', 'bd1': W + 'Membranophones/Struck Membranophones/Bass Drum 1/*.wav', 'bdn': V + 'Percussion/BDrumNewhit*.wav', 'gong': W + 'Idiophones/Struck Idiophones/Gong [12]/*.wav', 'gongv': V + 'Percussion/gong*.wav', 'cym': W + 'Idiophones/Struck Idiophones/Suspended Cymbal 1/*.wav', 'cymv': V + 'Percussion/susCymb1*.wav', 'crash': V + 'Percussion/cymbal-crash*.wav', 'clash': W + 'Idiophones/Struck Idiophones/Clash Cymbals 1/*.wav', 'frame': W + 'Membranophones/Struck Membranophones/Frame Drum/*.wav', 'tom': W + 'Membranophones/Struck Membranophones/Tom [12]/*.wav', 'snare': V + 'Percussion/Snare2-*.wav', 'alien': V + 'Percussion/alien*.wav'}
NOTE = re.compile(r'(?<![A-Za-z])([A-G])(#|b)?(-?\d)(?![0-9])'); PC = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
def read(p):
    sr, x = wavfile.read(p); x = x.astype(np.float32) / (32768. if x.dtype == np.int16 else 2147483648. if x.dtype == np.int32 else 1.)
    x = x.T if x.ndim == 2 else np.stack([x, x]); x = x[:2]
    if sr != SR: g = np.gcd(sr, SR); x = resample_poly(x, SR // g, sr // g, axis=1).astype(np.float32)
    m = np.abs(x).max(0); pk = m.max() + 1e-9; i = max(0, int(np.argmax(m > pk * .012)) - 240); e = len(m) - int(np.argmax(m[::-1] > pk * .0012)); return x[:, i:e]
def pitch(x, lo, hi):                                                      # fundamental by the common comb of its spectrum, between two midi notes
    m = x.mean(0); n = min(len(m), SR * 2); s = m[int(min(len(m) * .15, 9600)):][:n]
    if len(s) < 4096: return None
    N = 1 << 18; F = np.abs(np.fft.rfft(s * np.hanning(len(s)), N)); F = np.log1p(F / (F.max() + 1e-12) * 300); k = np.arange(lo, hi + .01, .05); f = 440 * 2 ** ((k - 69) / 12); sc = np.zeros(len(k))
    for h, w in zip(range(1, 9), (1, .9, .8, .7, .55, .45, .35, .3)): sc += w * np.interp(f * h, np.arange(len(F)) * SR / N, F)
    for h in (.5, 1.5, 2.5): sc -= .45 * np.interp(f * h, np.arange(len(F)) * SR / N, F)
    return k, sc
def one(a):
    name, p, lo, hi, key = a
    try: x = read(p)
    except Exception as e: return name, p, None, str(e)[:80]
    b = os.path.basename(p); m = None; out = C + key + '.npy'
    if lo is not None:
        g = list(NOTE.finditer(b.replace('_', ' '))); r = pitch(x, lo, hi)
        if r is None: return name, p, None, 'too short'
        k, sc = r
        if g: q = g[-1]; pc = (PC[q[1]] + (q[2] == '#') - (q[2] == 'b')) % 12; d = np.abs((k - pc + 6) % 12 - 6); sc = np.where(d < .62, sc, -99)
        i = int(np.argmax(sc)); m = float(k[i])
    v = re.search(r'[_ -](?:vl?|v)(\d)', b); l = int(v[1]) if v else {'ppp': 1, 'pp': 1, 'p': 1, 'mp': 2, 'mf': 2, 'f': 3, 'ff': 4, 'fff': 4}.get((re.search(r'[_ -](p{1,3}|m[pf]|f{1,3})\d?(?=[_. -]|\d)', b) or [0, ''])[1], 2)
    np.save(out, x.astype(np.float16) if False else x); w = x[:, :SR * 2]; return name, p, dict(f=key, m=m, l=l, n=x.shape[1], rms=float(np.sqrt((w ** 2).mean())), pk=float(np.abs(x).max()), b=b), None
if __name__ == '__main__':
    os.makedirs(C, exist_ok=True); jobs = []
    for n, (g, lo, hi) in SETS.items(): jobs += [(n, p, lo, hi, f'{n}_{i}') for i, p in enumerate(sorted(glob.glob(g, recursive=True)))]
    for n, g in HITS.items(): jobs += [(n, p, None, None, f'{n}_{i}') for i, p in enumerate(sorted(glob.glob(g)))]
    idx = {}; bad = []
    with mp.Pool(8) as pool:
        for n, p, d, e in pool.imap(one, jobs, 4): idx.setdefault(n, []); (idx[n].append(d) if d else bad.append((p, e)))
    json.dump(idx, open(HERE + '/index.json', 'w')); print(len(bad), 'unreadable', bad[:3])
    for n, v in idx.items():
        if v and v[0]['m'] is not None:
            ms = sorted({round(x['m']) for x in v}); print(f"{n:8} {len(v):4} notes {ms[0]}-{ms[-1]}, widest gap {max([b - a for a, b in zip(ms, ms[1:])] or [0])}, layers {sorted({x['l'] for x in v})}, seconds {np.median([x['n'] for x in v]) / SR:.1f}, off by {np.median([abs(x['m'] - round(x['m'])) for x in v]):.2f}")
        else: print(f'{n:8} {len(v):4} hits', [x['b'] for x in v][:60:7])
