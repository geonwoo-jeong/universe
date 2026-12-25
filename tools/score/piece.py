"""TO SCALE. A chaconne: one ground in D, sixteen bars and their variations, under the whole film, and one theme above it whose every step is wider than the last (D E A E').
The orchestra grows with the scale: strings and piano for the planets, brass and organ from the Sun on, the choir for what light cannot leave and for the galaxies, all of it once, at the edge.
Everything is written in beats of the tempo map (tempo.py). What moves in the picture is not here but in sfx.py."""
import json, os, re, numpy as np
from tempo import at, beats, BEAT0, A, BEATS
HERE = os.path.dirname(os.path.abspath(__file__)); cues = json.load(open(HERE + '/cues.json')); EV = []
PC = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7, 'Ab': 8, 'A': 9, 'Bb': 10, 'B': 11}
Q = {'': (0, 4, 7), 'm': (0, 3, 7), '5': (0, 7), 's': (0, 5, 7), '9': (0, 2, 4, 7), 'M7': (0, 4, 7, 11), 'm9': (0, 3, 7, 14)}
# ---------- the ground: a chord and its number of beats, stretch by stretch
G = {'night': 'Dm4 C4 F4 Am4', 'sunrise': 'BbM74 F94 C94', 'let time run': 'Dm4 BbM74 A2', 'magnetic field': 'Dm4 C4 F4 Am4 A3', 'fall': 'Dm4 Bb4 C3', 'inside Neptune': 'Gm94 BbM74', 'burst': 'Dm4 C4 F4', 'Saturn': 'F94 Dm4 Gm94 Dm4', 'rings': 'Dm4 Bb4 Gm4 As2 A2 Dm4', 'Jupiter': 'Dm5', 'great blow': 'Bb4 A4', 'red dwarf': 'Dm4 C4 F5', 'flare': 'Dm4 Bb4 Gm4 As4 A3',
 'Sun': 'D6', 'arches': 'F#6', 'eruption': 'Bb6 D6', 'Solar System': 'Dm4 C4 A2', 'giants': 'Dm4 C4 F4 A3', 'flight': 'Bb4 C4 A2', 'Sirius': 'D3', 'dead star': 'Dm4 C4 F4 Am4 Bb4 A4', 'Rigel': 'Dm4 C4 F4 Am3', 'boils': 'Dm4 Bb4 Gm5', 'Betelgeuse': 'Dm4 Bb4 Gm4', 'SUPERNOVA': 'D5', 'dive': 'Bb3 F#3', 'neutron star': 'Dm8', 'flung out': 'Dm4 C4 F4 A2', 'VY CMa': 'Dm4 Bb4 Gm4', 'thread': 'A4 Dm4 Bb4 Gm4 A4', 'M87*': 'Dm8 Bb8 Gm8 Dm4 Bb4 A4', 'TON 618': 'Dm4 Eb4 A4', 'merger': 'D510',
 'into Orion': 'BbM74 F94 C94 Gm95', 'Orion': 'F96', 'star ignites': 'D4 A4 F#m4 G94 D4 A4', 'home galaxy': 'Bb4 C4 A4', 'MILKY WAY': 'D4 A4', 'bubbles': 'F#m4 G94 D4 BbM74', 'gap': 'As4', 'dance': 'Dm4 C4 F4 A2', 'first pass': 'Dm4 Gm4 Bb2 A2', 'one galaxy': 'D4 Bb4 D3', 'jellyfish': 'Dm4 C4 F2 A2', 'Virgo': 'D4 Bb3', 'bent light': 'F94 Dm4 Gm94 Dm4 As4', 'rivers': 'Dm4 C4 F4 Am4 C4', 'Laniakea': 'F4 Dm4', 'horizon': 'Gm94 Dm4 As4', 'one note': 'D516',
 'web': 'BbM74 F94 C92', 'hollow': 'Dm4 C4 F4 Am4 As4', 'answers': 'Bb4 C4 A4', 'UNIVERSE': 'D2 F#2 Bb2', 'alone': 'D10', 'touch': 'Eb7', 'lights out': 'Dm12', 'SILENCE': 'D54', 'first light': 'D8', 'first stars': 'G94 A4 A2', 'Hoag': 'D4 A3 G2', 'Sombrero': 'F#m4 G93', 'ours': 'D5', 'Omega': 'D4 Bb4', 'Crab': 'Gm4 A4', 'Helix': 'F#m4 D3 G2', 'TRAPPIST': 'Bm4 G94', 'Voyager': 'Bm4 As3', 'Sun again': 'D5', 'Pluto': 'BbM76', 'Uranus': 'F93 C93', 'Mars': 'Dm3 C3', 'far side': 'As9', 'EARTHRISE': 'D4 A3 G2', 'Earth': 'D4 F#4 Bb4', 'lamps': 'D6', 'morning': 'D911'}
CHORDS = []
for (n, _), k in zip(A, BEATS):
    b = BEAT0[n]; s = 0
    for c in G[n].split():
        r = re.match(r'([A-G][#b]?)(M7|m9|m|s|9|5)?(\d+)$', c); q = r[2] or ''; l = int(r[3]); CHORDS.append((b + s, l, PC[r[1]], q)); s += l
    assert s == k, (n, s, k)
def chords(b0, b1): return [(max(b, b0), min(b + l, b1) - max(b, b0), r, q) for b, l, r, q in CHORDS if b < b1 - 1e-6 and b + l > b0 + 1e-6]
def chord_at(b): return next((r, q) for a, l, r, q in reversed(CHORDS) if a <= b + 1e-6)
B = lambda n: BEAT0[n]
_s = [1]
def sd(): _s[0] = (_s[0] * 16807) % 2147483647; return _s[0] % 100000
FAMILY = dict(vln='str', vla='str', vc='str', cb='str', solo='key', horn='brs', tpt='brs', tbn='brs', tuba='brs', harp='key', piano='key', organ='org', pedal='org', timp='prc', chimes='key', glass='key', vibes='key', glock='key', flute='key', oboe='key', clar='key', aah='cho', ooh='cho', str1='str', str2='str')
_stem = [None]
def N(inst, b, m, l, vel, g=1., far=None, loose=1., **k):                     # one note: on beat b, l beats long
    t = float(at(b)); d = float(at(b + l)) - t; j = np.random.default_rng(sd()).normal(0, .005) * loose; EV.append(('note', max(0, t + j), _stem[0] or FAMILY[inst.split('_')[0]], dict(inst=inst, m=float(m), d=d, vel=float(np.clip(vel, .05, 1)), seed=sd(), **k), g, far))
def H(b, inst, which, vel, stem='prc', tune=1., rel=None, pan=0., far=None, sec=None, ends=False): EV.append(('hit', float(at(b)) if sec is None else sec, stem, dict(inst=inst, which=which, vel=float(vel), tune=tune, rel=rel, pan=pan, ends=ends), 1., far))
def S(b, name, *a, g=1., stem='prc', far=None, sec=None, **k): EV.append(('syn', float(at(b)) if sec is None else sec, stem, dict(name=name, a=a, k=k), g, far))
lerp = lambda a, b, u: a + (b - a) * np.clip(u, 0, 1)
# ---------- layers over the ground
def tones(r, q, lo, hi): p = {(r + i) % 12 for i in Q[q]}; return [m for m in range(lo, hi + 1) if m % 12 in p]
_last = {}
def lead(key, r, q, seats):                                                  # each voice moves as little as it can, and together they have the whole chord
    out = []; used = set(); need = {(r + i) % 12 for i in Q[q]}
    for i, (c, lo, hi) in enumerate(seats):
        p = _last.get((key, i), c); T = [m for m in tones(r, q, lo, hi) if m not in out] or tones(r, q, lo, hi); left = need - used
        m = min(T, key=lambda m: abs(m - p) + .55 * abs(m - c) + (0 if m % 12 in left or not left else 3.2) + (2.5 if any(abs(m - o) in (1, 2, 13) for o in out) else 0)); out.append(m); used.add(m % 12); _last[(key, i)] = m
    return out
def pad(b0, b1, v0, v1, up=0, copies=2, who='vln vln vla vc', tr=False, att=.35, bass=True, g=1., bright=None, key='str', over=.12):
    C = dict(vln=[(76, 67, 91), (69, 60, 84)], vla=[(62, 53, 76)], vc=[(53, 43, 66)]); seats = []; ins = []; k = {}
    for w in who.split(): i = k.get(w, 0); k[w] = i + 1; c, lo, hi = C[w][min(i, len(C[w]) - 1)]; seats.append((c + up, lo + min(0, up), hi + max(0, up))); ins.append((w, i))
    for b, l, r, q in chords(b0, b1):
        v = lerp(v0, v1, (b - b0) / max(1, b1 - b0)); w = lerp(v0, v1, (b + l - b0) / max(1, b1 - b0)); sh = ((0, v / max(v, w)), (1, w / max(v, w)))
        for (i, n), m in zip(ins, lead(key + who, r, q, seats)): N(i + ('_tr' if tr else ''), b, m, l * (1 + over / max(1, l)), max(v, w), g=g, att=att, rel=.7, shape=sh, copies=copies, bright=bright, pan={('vln', 0): -.5, ('vln', 1): -.15}.get((i, n)))
        if bass: ground(b, b + l, v, w, g=g, bright=bright, att=att)
def low(r, a=26): return a + (r - a) % 12
def ground(b0, b1, v0, v1, g=1., pedal=0., piano=0., bright=None, att=.2, octave=True):  # the ground itself: basses, cellos an octave above; when it matters, a pedal pipe or a low string of the piano
    for b, l, r, q in chords(b0, b1):
        v = lerp(v0, v1, (b - b0) / max(1, b1 - b0)); w = lerp(v0, v1, (b + l - b0) / max(1, b1 - b0)); m = low(r, 28); sh = ((0, v / max(v, w)), (1, w / max(v, w)))
        N('cb', b, m, l * 1.04, max(v, w), g=g, att=att, rel=.6, copies=2, detune=4, bright=bright, shape=sh)
        if octave: N('vc', b, m + 12, l * 1.04, max(v, w) * .9, g=g * .8, att=att, rel=.6, copies=2, bright=bright, shape=sh)
        if pedal: N('pedal', b, m, l * 1.02, .7, g=g * pedal, att=.12, rel=.8); N('pedal', b, m - 12 if m >= 36 else m, l * 1.02, .7, g=g * pedal * .8, att=.12, rel=.8)
        if piano: N('piano', b, m, l, v, g=piano); N('piano', b, m - 12 if m - 12 >= 22 else m + 12, l, v, g=piano * .8)
CELL = (0, 7, 14, 7, 15, 14, 7, 14)                                         # the orbit: the one figure that keeps everything moving. Root, fifth, the ninth beyond the octave, back; the fifth of the eight is the third of the chord, high up
def orbit(*a, **k):                                                         # and so has the pulse
    _stem[0] = 'pls'; orbit_(*a, **k); _stem[0] = None
def orbit_(b0, b1, v0, v1, div=2, inst='vc_sp', base=50, dbl=None, g=1., skip=(), pan=None, turn=0, swell=True, bright=None):
    i = 0; n = int(round((b1 - b0) * div))
    for i in range(n):
        b = b0 + i / div; r, q = chord_at(b); u = i / max(1, n)
        if i % 8 in skip: continue
        root = base + (r - base) % 12; third = next((x for x in Q[q] if x in (3, 4)), 5); s = CELL[(i + turn) % 8]; s = 12 if s == 14 and (r, q) == (6, 'm') else s; m = root + (12 + third if s == 15 else s); v = lerp(v0, v1, u) * (1 if i % div == 0 else .74) * (1.1 if i % (4 * div) == 0 else 1)
        N(inst, b, m, .9 / div, v, g=g, rel=.25 if '_sp' in inst else None, copies=2 if '_sp' in inst or '_pz' in inst else 1, pan=pan, loose=.5, bright=bright)
        if dbl: N(dbl, b, m + 12, .9 / div, v * .9, g=g * .7, rel=.25 if '_sp' in dbl else None, copies=2 if '_sp' in dbl else 1, loose=.5, bright=bright)
def heart(b0, b1, v, every=4, second=1.5, tune=1.): # the pulse of the traveller, felt more than heard
    b = b0
    while b < b1 - .01:
        H(b, 'bd', 'hit_p', v, tune=.72 * tune); S(b, 'boom', .7, 36., 1.4, g=v * .5)
        if second and b + second < b1: H(b + second, 'bd', 'hit_p', v * .6, tune=.72 * tune); S(b + second, 'boom', .6, 36., 1.2, g=v * .28)
        b += every
def choir(b0, b1, v0, v1, seats=((62, 55, 72), (57, 50, 66), (69, 60, 77), (50, 43, 57)), vow='aah', g=1., att=.7, key='cho', soft=.5):
    for b, l, r, q in chords(b0, b1):
        v = lerp(v0, v1, (b - b0) / max(1, b1 - b0)); w = lerp(v0, v1, (b + l - b0) / max(1, b1 - b0)); sh = ((0, v / max(v, w)), (1, w / max(v, w)))
        for j, m in enumerate(lead(key, r, q, seats)):
            N(vow, b, m, l * 1.06, max(v, w), g=g, att=att, rel=1.2, copies=2, detune=7, shape=sh, pan=(-.4, .35, -.1, .15)[j % 4])
            if soft: S(b, 'choir', m, (float(at(b + l)) - float(at(b))) * 1.05, round(float(max(v, w)), 2), 'u' if vow == 'ooh' else 'o', 'u' if vow == 'ooh' else 'a', stem='cho', g=g * soft, att=att)
def organ(b0, b1, v0, v1, quiet=False, seats=((62, 55, 72), (69, 62, 79), (74, 67, 84), (57, 50, 66)), g=1., pedal=1.):
    x = '_q' if quiet else ''
    for b, l, r, q in chords(b0, b1):
        v = lerp(v0, v1, (b - b0) / max(1, b1 - b0)); w = lerp(v0, v1, (b + l - b0) / max(1, b1 - b0)); sh = ((0, v), (1, w))
        for m in lead('org', r, q, seats): N('organ' + x, b, m, l * 1.02, .8, g=g, att=.09, rel=.7, shape=sh)
        for m in (low(r, 26), low(r, 26) + 12): N('pedal' + x, b, m, l * 1.02, .8, g=g * pedal, att=.09, rel=.8, shape=sh)
def brass(b0, b1, v0, v1, who='horn horn tbn tbn tuba', g=1., att=.12, tail=.75, key='brs'):
    C = dict(horn=[(65, 57, 74), (60, 52, 69)], tbn=[(53, 45, 62), (48, 40, 57)], tuba=[(34, 29, 41)], tpt=[(74, 65, 82), (69, 62, 77)]); k = {}; seats = []; ins = []
    for w in who.split(): i = k.get(w, 0); k[w] = i + 1; seats.append(C[w][min(i, len(C[w]) - 1)]); ins.append(w)
    for b, l, r, q in chords(b0, b1):
        v = lerp(v0, v1, (b - b0) / max(1, b1 - b0)); w = lerp(v0, v1, (b + l - b0) / max(1, b1 - b0))
        for i, m in zip(ins, lead(key + who, r, '5' if False else q, seats)):
            if i == 'tuba': m = low(r, 29)
            N(i, b, m, l * 1.01, max(v, w), g=g, att=att, rel=.5, copies=2, shape=((0, 1 if w <= v else v / w), (.25, tail if w <= v else v / w * .9), (1, (w / v if w < v else 1) * (tail if w <= v else 1))))
# ---------- the theme: (semitones over D, beats)
TH = dict(A=[(0, 2), (2, 1), (7, 1), (14, 3), (12, 1), (10, 2), (7, 1), (5, 1), (7, 4)], B=[(0, 2), (2, 1), (7, 1), (15, 3), (14, 1), (12, 1.5), (10, .5), (8, 2), (7, 4)], C=[(7, 2), (14, 1), (15, 1), (19, 3), (17, 1), (15, 2), (14, 2), (12, 4)], D=[(0, 2), (2, 1), (7, 1), (16, 3), (18, 1), (20, 3), (22, 1), (24, 4)])
MAJ = {10: 11, 15: 16, 8: 9, 3: 4}
def tune(*a, **k):                                                          # the theme has a fader of its own
    _stem[0] = 'mel'; tune_(*a, **k); _stem[0] = None
def tune_(b, k, who, vel, root=62, major=False, stretch=1., upto=99, frm=0, last=None, g=1., end=None, **kw):
    s = 0
    for i, (x, l) in enumerate(TH[k] if isinstance(k, str) else k):
        if i < frm: continue
        if i >= upto: break
        if major and k != 'D': x = MAJ.get(x, x)
        L = l * stretch; L = last if last and i == upto - 1 else L; v = vel * (1.06 if l >= 3 else .96); m = root + x; w = b + s; s += L
        for inst, o, gg, cp in WHO[who]:
            sus = inst not in ('piano', 'harp', 'vibes', 'glock', 'chimes') and '_' not in inst
            N(inst, w, m + o, L * (1.05 if sus else 1.), v, g=g * gg, **({**dict(att=.07, rel=.4, copies=cp, shape=((0, .82), (.35, 1), (1, .8)) if l >= 2 else None), **kw} if sus else kw))
WHO = dict(piano=[('piano', 0, 1.1, 1)], piano8=[('piano', 0, 1., 1), ('piano', 12, .7, 1)], cello=[('vc', -12, 1.5, 1)], cellos=[('vc', -12, 1.3, 3), ('vla', -12, .8, 2)], violins=[('vln', 0, 1.2, 3), ('vln', 12, .9, 3)], strings=[('vln', 12, 1.15, 3), ('vln', 0, 1.0, 3), ('vla', 0, .9, 2), ('vc', -12, 1.0, 2)], high=[('vln', 12, 1.1, 2)], solo=[('solo', 0, 1.3, 1)], solo8=[('solo', 12, 1.2, 1)], horn=[('horn', -12, 1.15, 1)], horns=[('horn', -12, 1.25, 4), ('horn', 0, .45, 2)], lowbrass=[('tbn', -12, 1.2, 3), ('horn', -12, .9, 3), ('tuba', -24, .9, 2)], tutti=[('horn', 0, 1.0, 4), ('horn', -12, 1.0, 3), ('tbn', -12, .9, 3), ('tpt', 0, .62, 2)],
           flute=[('flute', 12, 1.4, 1)], flutelow=[('flute', 0, 1.4, 1)], oboe=[('oboe', 12, 1.2, 1)], clar=[('clar', 0, 1.3, 1)], harp=[('harp', 0, 1.3, 1), ('harp', 12, .8, 1)], box=[('glock', 24, .9, 1), ('harp', 12, 1., 1), ('vibes', 12, .8, 1)], choir=[('aah', 0, 1.3, 2), ('ooh', 0, .6, 1)], women=[('aah', 12, 1.0, 2), ('aah', 0, .8, 2)])
# ---------- blows
def left(b): return next((a + l - b for a, l, *_ in CHORDS if a <= b + 1e-6 < a + l), 4.)                # beats until the next chord
def fan(b, r, q, vel, l=2., g=1., who='tpt horn horn tbn tbn tuba'):
    l = min(l, left(b))
    C = dict(tpt=(74, 69), horn=(65, 62), tbn=(53, 50), tuba=(34, 34)); k = {}
    for w in who.split(): i = k.get(w, 0); k[w] = i + 1; T = tones(r, q, C[w][i % 2] - 6, C[w][i % 2] + 6); m = min(T, key=lambda m: abs(m - C[w][i % 2])) if w != 'tuba' else low(r, 29); N(w, b, m, l, vel, g=g, att=.02, rel=.7, copies=2, loose=0, shape=((0, 1), (.12, 1), (.3, .62), (1, .5)))
def blow(b, size=1., brs=True, organ_=0., far=None, sec=None):                  # everything at once. size .3 a door, 1 a world
    r, q = chord_at(b); t = float(at(b)) if sec is None else sec
    H(b, 'bd', 'hit_ff' if size > .6 else 'hit_f', 1.0 * size, tune=.80, sec=sec); H(b, 'bdn', 'v7', .9 * size, tune=.62, sec=sec, pan=-.15); H(b, 'tom', .95, .5 * size, tune=.55, sec=sec, pan=.3); S(b, 'boom', 1., 33., 3.6, g=.9 * size, sec=sec); S(b, 'taiko', 1.35, 1., g=.55 * size, sec=sec)
    if size > .45: H(b, 'gong', 1. if size > .7 else .5, .42 * size, sec=sec); H(b, 'crash', 'ff', .34 * size, pan=-.3, sec=sec); H(b, 'clash', 'ff', .20 * size, pan=.35, sec=sec)
    if brs and sec is None: fan(b, r, q, min(1, .55 + .45 * size), l=1.5 + 2.5 * size, g=.9 * size)
    if sec is None: N('timp', b, low(r, 36), 2.5, min(1, .4 + .6 * size), g=1.0 * size, loose=0); N('piano', b, low(r, 24), min(4, left(b)), .95, g=.8 * size, loose=0); N('piano', b, low(r, 24) + 12, min(4, left(b)), .95, g=.6 * size, loose=0)
def rise(b1, l, vel=1., drums=True, cym='cresc_4s', sec=None):               # the breath before a blow: it ends exactly on it
    t1 = float(at(b1)) if sec is None else sec; t0 = float(at(b1 - l)) if sec is None else sec - l * .83
    H(0, 'cym', cym, .5 * vel, sec=t1, ends=True)
    S(0, 'swell', t1 - t0, 1., g=.30 * vel, sec=t0)
    if drums:
        n = int((t1 - t0) * 13); r, q = chord_at(b1)
        for i in range(n): u = i / n; H(0, 'bdn', 'v3', (.10 + .55 * u ** 2) * vel, tune=.72, sec=t0 + (t1 - t0) * u, pan=.2 * (-1) ** i)
def drums(b0, b1, v0, v1, pat='big'):                                       # hands and mallets on big skins: always the same figure, three and three and two, so that one knows it when it comes back
    P = dict(big='X..x..x.', full='X.oxo.xo', drive='XooxooxoXooxxoxo', slow='X.....x.')[pat]; n = int(round((b1 - b0) * (4 if pat == 'drive' else 2))); dv = 4 if pat == 'drive' else 2
    for i in range(n):
        c = P[i % len(P)]; v = lerp(v0, v1, i / max(1, n)); b = b0 + i / dv
        if c == '.': continue
        if c == 'X': H(b, 'bd', 'hit_f', .85 * v, tune=.86); S(b, 'taiko', 1.35, .8, g=.45 * v); H(b, 'tom', .8, .3 * v, tune=.6, pan=-.2)
        elif c == 'x': H(b, 'bdn', 'v5', .7 * v, tune=.95, pan=.25); S(b, 'taiko', .9, .7, g=.30 * v)
        else: H(b, 'frame', 'HDrumL_Hit_v2', .34 * v, tune=.9, pan=-.35 if i % 2 else .4)
def arps(b0, b1, v0, v1, inst='harp', div=4, base=50, span=(0, 1, 2, 3, 4, 5, 4, 3, 2, 3, 4, 5, 6, 5, 4, 3), g=1.):
    n = int(round((b1 - b0) * div))
    for i in range(n): b = b0 + i / div; r, q = chord_at(b); T = tones(r, q, base, base + 40); N(inst, b, T[min(len(T) - 1, span[i % len(span)])], 2.5, lerp(v0, v1, i / n) * (1 if i % div == 0 else .8), g=g, loose=.8)
def stars(b0, b1, v, inst='glock', per=1.5, lo=74, hi=98, g=1., seed=1):       # single high notes, always of the chord, never on the beat
    r_ = np.random.default_rng(seed); b = b0 + r_.uniform(0, 1)
    while b < b1: r, q = chord_at(b); T = tones(r, q, lo, hi); N(inst, b, int(r_.choice(T)), 3, v * r_.uniform(.6, 1), g=g, pan=float(r_.uniform(-.8, .8))); b += r_.exponential(1 / per) + .12

# ==================================================================== the piece
def planets():
    b = B('night'); tune(b, 'A', 'piano', .34, g=1.1); N('piano', b, 38, 8, .26, g=.8); N('piano', b + 8, 41, 8, .26, g=.7); N('vln', b + 2, 86, 14, .22, g=.30, att=3., copies=2, rel=1.); N('vln', b + 6, 81, 10, .22, g=.30, att=3., copies=2, rel=1.); ground(b + 8, b + 16, .15, .42, g=.55, att=1.2)
    choir(b + 8, b + 16, .12, .4, vow='ooh', g=.45, att=1.5); rise(B('sunrise'), 5, .55, drums=False)
    b = B('sunrise'); H(b, 'bd', 'hit_mf', .45, tune=.8); S(b, 'boom', .8, 36., 3., g=.45); pad(b, b + 12, .62, .42, up=2, copies=3); ground(b, b + 12, .6, .4, piano=.35); choir(b, b + 12, .45, .3, vow='ooh', g=.6); tune(b, [(0, 2), (2, 1), (7, 1), (10, 3), (7, 1), (5, 4)], 'horns', .55, g=.95); arps(b, b + 12, .5, .3, div=2, g=.8); H(b, 'cym', 'hit_mp', .2)
    b = B('let time run'); e = B('fall')                                       # time is let go: the orbit sets in, and from here to the last dark it is never far away
    orbit(b, b + 10, .28, .42, div=2, inst='vc_pz', base=50, g=.9); orbit(b, b + 10, .22, .38, div=2, inst='piano', base=62, g=.55); pad(b, b + 10, .22, .32, copies=2, who='vla vc', g=.8); heart(b, b + 10, .5)
    b = B('magnetic field'); orbit(b, e, .40, .62, div=2, inst='vc_sp', base=50); orbit(b, e, .30, .60, div=4, inst='vla_sp', base=62, g=.55, turn=2); orbit(b, e, .30, .42, div=2, inst='piano', base=62, g=.5); pad(b, e, .30, .52, copies=2); tune(b, 'A', 'cellos', .56, g=1.0); choir(b + 8, e, .2, .5, vow='ooh', g=.55); heart(b, e, .6); stars(b, b + 16, .3, per=.9, g=.7, seed=3)
    b = e; e = B('inside Neptune'); tune(b, 'B', 'horns', .74, upto=6, g=1.05); pad(b, e, .55, .85, copies=3, tr=True); orbit(b, e, .6, .9, div=4, inst='vc_sp', base=50, dbl='vln_sp'); drums(b, e, .45, .9); ground(b, e, .6, .85, piano=.4); rise(e, 5, .9)
    b = e; blow(b, .55, brs=False); e = B('burst'); ground(b, e, .5, .4, bright=420, g=1.1); pad(b, e, .34, .30, who='vla vc', bright=700, bass=False, tr=True); arps(b, e, .34, .45, inst='harp', div=3, base=62, g=.9); stars(b, e, .5, per=3.2, lo=80, hi=104, g=.9, seed=5); stars(b, e, .35, inst='vibes', per=1.4, lo=66, hi=88, seed=6); choir(b, e, .3, .3, vow='ooh', g=.5); heart(b, e, .7); rise(e, 4, .8, drums=False)
    b = e; e = B('Saturn'); blow(b, .6); tune(b, 'A', 'strings', .82, upto=7, last=3, g=1.05); tune(b, 'A', 'horns', .74, upto=7, last=3, g=.8); pad(b, e, .66, .40, copies=3); orbit(b, e, .72, .40, div=4, inst='vc_sp', base=50, dbl='vla_sp'); drums(b, b + 8, .7, .4); arps(b, e, .6, .4, div=4, g=.8)
    b = e; e = B('rings'); tune(b, 'C', 'cello', .52, root=62, g=1.35); pad(b, e, .30, .36, copies=2, who='vln vln vla'); ground(b, e, .32, .4, g=.8); arps(b, e, .34, .46, div=2, g=.95); orbit(b, e, .22, .44, div=2, inst='vla_pz', base=62, g=.8); heart(b, e, .5); rise(e, 4, .5, drums=False)
    b = e; e = B('Jupiter'); blow(b, .35, brs=False); tune(b, 'B', 'strings', .66, g=.95); pad(b, b + 14, .55, .40, copies=3, who='vla vc'); orbit(b, b + 14, .62, .40, div=4, inst='vc_sp', base=50, dbl='vln_sp', g=.9); orbit(b + 14, e, .36, .55, div=2, inst='vc_pz', base=50); arps(b, b + 14, .5, .36, g=.7); drums(b, b + 12, .5, .35); pad(b + 14, e, .30, .55, copies=2, who='vla vc', tr=True); heart(b + 14, e, .7); rise(e, 4, .9)
    b = e; m = B('great blow'); e = B('red dwarf'); blow(b, .75); brass(b, m, .72, .85); drums(b, m, .95, 1.); orbit(b, e, .85, .5, div=4, inst='vc_sp', base=38, dbl='vla_sp'); pad(b, e, .7, .4, copies=3, tr=True); tune(b, [(0, 2), (2, 1), (7, 2)], 'lowbrass', .86)
    blow(m, .95); tune(m, [(15, 3), (14, 1), (7, 4)], 'tutti', .84, g=.95); brass(m, e, .8, .45); drums(m, e, .85, .35); ground(m, e, .85, .45, pedal=.5)
def dwarf_and_sun():
    b = B('red dwarf'); e = B('flare'); tune(b, 'A', 'solo8', .36, upto=8, last=2, g=1.0); pad(b, e, .24, .30, copies=2, who='vln vla vc', g=.9); choir(b, e, .22, .3, vow='ooh', g=.55); orbit(b, e, .26, .34, div=2, inst='vc_pz', base=50, g=.85); heart(b, e, .5); rise(e, 4, .6, drums=False)
    b = e; e = B('Sun'); blow(b, .5, brs=False); tune(b, 'B', 'cellos', .60, g=1.05); pad(b, e, .40, .66, copies=3, tr=True); orbit(b, e, .40, .70, div=2, inst='vc_sp', base=50, dbl='vla_sp'); choir(b + 8, e, .3, .6, vow='aah', g=.6); drums(b + 8, e, .3, .8); ground(b + 8, e, .5, .75, pedal=.35); rise(e, 5, 1.)
    b = e; e = B('Solar System'); m = B('eruption')                              # the first time the ground climbs by thirds: D, F sharp, B flat, D. The organ comes in here, and with it the scale of stars
    blow(b, .75); organ(b, e, .62, .95, g=.9); brass(b, e, .62, .92, who='horn horn tbn tbn tuba'); choir(b, e, .5, .85, g=.95); pad(b, e, .7, .92, copies=3, up=2); orbit(b, e, .7, .9, div=4, inst='vc_sp', base=50, dbl='vln_sp', g=.9); drums(b, m, .6, .85); drums(m, e, 1., .7, 'full')
    blow(B('arches'), .7); blow(m, 1.); blow(m + 6, .7); tune(b, [(0, 2), (2, 1), (7, 3), (16, 4), (18, 2), (20, 4), (22, 2), (24, 5)], 'tutti', .86); tune(b, [(0, 2), (2, 1), (7, 3), (16, 4), (18, 2), (20, 4), (22, 2), (24, 5)], 'strings', .85, root=62, g=.95); arps(b, e, .7, .5, g=.6)
def solar():
    b = B('Solar System'); m = B('giants'); e = B('flight'); blow(b, .45, brs=False); tune(b, 'A', 'flute', .5, upto=5, g=.95); tune(b, 'A', 'harp', .5, upto=5); orbit(b, e, .42, .46, div=2, inst='vc_pz', base=50); orbit(b, e, .34, .5, div=4, inst='vla_sp', base=62, g=.6); orbit(b, e, .3, .36, div=2, inst='glock', base=86, g=.55, skip=(1, 3, 6)); pad(b, e, .34, .5, copies=2); heart(b, m, .6)
    blow(m, .45, brs=False); tune(m, 'A', 'horns', .68, upto=8, g=1.0); tune(m, 'A', 'violins', .62, upto=8, g=.8); drums(m, m + 12, .5, .35); choir(m, e, .4, .3, vow='aah', g=.55); ground(m, e, .55, .35, pedal=.3)
    b = e; e = B('Sirius'); pad(b, e, .34, .85, copies=3, up=2); orbit(b, e, .36, .85, div=4, inst='vc_sp', base=50, dbl='vln_sp'); choir(b, e, .3, .85, g=.8); brass(b + 4, e, .4, .85); drums(b + 4, e, .3, .9); tune(b, [(8, 3), (7, 1), (10, 3), (14, 3)], 'horns', .66); rise(e, 6, 1.)
    b = e; e = B('dead star'); blow(b, .8); pad(b, e, .8, .4, copies=3, up=5); organ(b, e, .8, .3, g=.7); choir(b, e, .8, .4, g=.8); stars(b, e, .7, per=5, seed=8); tune(b, [(12, 3)], 'strings', .8)
def sirius_to_nova():
    b = B('dead star'); e = B('Rigel'); tune(b, 'A', 'piano8', .40, g=1.1); N('piano', b, 38, 8, .3, g=.8); N('piano', b + 8, 41, 8, .3, g=.8); choir(b, b + 16, .22, .3, vow='ooh', g=.65); ground(b, b + 16, .22, .32, g=.75, att=.8); N('vln', b, 86, 15, .25, g=.32, att=2.5, copies=2); heart(b, b + 16, .45); stars(b, b + 16, .3, per=.7, g=.8, seed=9)
    pad(b + 16, e, .34, .66, copies=3); orbit(b + 16, e, .34, .62, div=2, inst='vc_sp', base=50, dbl='vla_sp'); choir(b + 16, e, .3, .55, g=.6); tune(b + 16, [(8, 3), (10, 1), (7, 4)], 'horns', .55); rise(e, 5, .8)
    b = e; e = B('boils'); blow(b, .5, brs=False); pad(b, e, .5, .38, copies=3); ground(b, e, .55, .4, piano=.3)                                             # a light echo: the theme, and each time it comes back from farther out, later and paler
    for k, (w, o, v, g) in enumerate((('strings', 0, .66, .85), ('flute', 2, .5, .85), ('oboe', 4, .4, .7), ('harp', 6, .45, 1.), ('solo8', 8, .3, .7))): tune(b + o, 'A', w, v, upto=9 - 0 if o == 0 else (7, 6, 4, 3)[k - 1], g=g, **(dict(far=.9) if o > 2 else {}))
    orbit(b, e, .46, .40, div=4, inst='vla_sp', base=62, g=.6); orbit(b, e, .44, .4, div=2, inst='vc_pz', base=50); choir(b, e, .4, .3, vow='ooh', g=.6); drums(b, b + 8, .4, .25)
    b = e; e = B('Betelgeuse'); tune(b, 'B', 'cellos', .56, upto=9, last=3); pad(b, e, .40, .62, copies=3, tr=True, who='vla vc'); choir(b, e, .34, .62, seats=((50, 43, 57), (57, 50, 62), (45, 38, 50)), g=.9); ground(b, e, .5, .66, pedal=.4); orbit(b, e, .34, .6, div=2, inst='vc_sp', base=38); drums(b, e, .35, .65, 'slow'); rise(e, 5, .8)
    b = e; e = b + 10.2; blow(b, .75); tune(b, 'B', 'tutti', .82, upto=8, g=.9); tune(b, 'B', 'strings', .8, upto=8, g=.9); brass(b, e, .72, .95); organ(b, e, .5, .9, g=.8); choir(b, e, .6, .95, g=.95); pad(b, e, .7, .95, copies=3, tr=True); orbit(b, e, .7, 1., div=4, inst='vc_sp', base=50, dbl='vln_sp'); drums(b, e, .7, 1.1, 'full')
    b = B('SUPERNOVA'); e = B('dive'); H(b, 'cym', 'cresc_2s', .5, ends=True); blow(b, 1.25); blow(b + .02, .8, brs=False); organ(b, e, 1., .8, g=1.15); choir(b, e, 1., .8, g=1.2, att=.05); pad(b, e, 1., .8, copies=4, up=5, att=.03); brass(b, e, 1., .8, who='tpt tpt horn horn tbn tbn tuba', g=1.1, att=.03); tune(b, [(12, 5)], 'strings', 1., root=62)
    b = e; e = B('neutron star'); pad(b, e, .8, .45, copies=3, tr=True); organ(b, e, .75, .35, g=.8); brass(b, e, .75, .4); choir(b, e, .75, .4, g=.9); tune(b, [(24, 1.5), (20, 1.5), (16, 1.5), (12, 1), (8, .5)], 'strings', .8); drums(b, e, .8, .5, 'full')
def neutron_to_giant():
    b = B('neutron star'); e = B('flung out'); blow(b, .7, brs=False)
    for i in range(24): N('vc_sp', b + i / 3, (38, 45, 50, 45, 53, 50)[i % 6], .3, .62 if i % 3 else .82, g=1., copies=2, rel=.15, loose=.2); N('vla_sp', b + i / 3, (62, 69, 62, 74, 69, 62)[i % 6], .25, .5, g=.7, copies=2, rel=.12, loose=.2)      # three turns of the star to two beats: its own rhythm, inside ours
    N('tuba', b, 38, 8, .6, g=.8, att=.05, copies=2); N('cb', b, 38, 8, .7, g=.9, copies=2); tune(b + 2, [(0, 1.33), (2, .67), (7, 4)], 'horns', .62, g=.9); pad(b, e, .4, .34, who='vln vln', copies=2, tr=True, bass=False, up=2)
    b = e; e = B('VY CMa'); tune(b, 'A', 'cello', .46, upto=8, last=2, g=1.3); pad(b, e, .26, .40, copies=2, who='vln vln vla'); ground(b, e, .30, .5, g=.8); orbit(b, e, .24, .42, div=2, inst='vc_pz', base=50, g=.8); choir(b + 4, e, .2, .5, vow='ooh', g=.6); heart(b, e, .5); rise(e, 5, .85)
    b = e; m = B('thread'); e = B('M87*'); blow(b, .85); tune(b, [(0, 2), (2, 1), (7, 1), (15, 3), (14, 1), (12, 1.5), (10, .5), (8, 2)], 'lowbrass', .84, g=1.05); brass(b, m, .8, .6); organ(b, m, .7, .5, g=.85); choir(b, m, .7, .55, seats=((50, 43, 57), (57, 50, 62), (62, 55, 69), (45, 38, 50)), g=1.); pad(b, m, .74, .55, copies=3); drums(b, m, .8, .5, 'slow')
    tune(m, [(7, 4), (0, 2), (2, 1), (7, 1), (15, 3), (14, 1), (12, 1.5), (10, .5), (8, 2), (7, 4)], 'strings', .60, g=.95); pad(m, e, .46, .9, copies=3); ground(m, e, .5, .9, pedal=.4)
    orbit(m, m + 8, .40, .5, div=2, inst='vc_sp', base=50, dbl='vla_sp'); orbit(m + 8, m + 14, .5, .66, div=3, inst='vc_sp', base=50, dbl='vla_sp'); orbit(m + 14, e, .66, 1., div=4, inst='vc_sp', base=50, dbl='vln_sp'); choir(m + 4, e, .3, .85, g=.8); brass(m + 12, e, .5, .92); drums(m + 8, e, .4, 1.05); rise(e, 6, 1.)
def holes():                                                                # here the ground is all there is: twice as slow, and everything above it is far away
    b = B('M87*'); e = B('TON 618'); blow(b, 1.); organ(b, b + 4, .9, .3, g=.9); N('horn', b, 50, 5, .9, g=1.1, copies=3); N('tbn', b, 38, 5, .9, g=1.1, copies=3); choir(b, b + 4, .8, .4, g=.9)
    ground(b, e, .6, .62, pedal=.75, octave=True); choir(b + 4, e, .34, .55, seats=((50, 43, 57), (45, 38, 50), (57, 50, 62)), g=.95, vow='aah', att=1.6); pad(b + 4, e, .20, .42, who='vln vln', copies=3, tr=True, bass=False, up=9, g=.8, att=2.)
    tune(b + 6, [(0, 4), (2, 2), (7, 4), (15, 5), (14, 3), (12, 3), (10, 1), (8, 4), (7, 4)], 'horn', .46, far=.9, g=1.15); heart(b + 4, e, .8, every=4, second=1.5); orbit(b + 20, e, .22, .6, div=2, inst='vc_sp', base=38, g=.9); tune(b + 24, [(12, 6), (14, 6)], 'high', .3, g=.6); rise(e, 5, .9)
    b = e; e = B('merger'); blow(b, .75, brs=False); O = cues['orbit']                                                  # the steps are the quarter turns of the two black holes, nearer and nearer to each other
    for i, t in enumerate(O):
        if t < at(b) - .1: H(0, 'bd', 'hit_mf', .5, tune=.72, sec=t); continue
        u = (t - 333) / 10.5; H(0, 'bd', 'hit_f', .6 + .4 * u, tune=.76, sec=t, pan=.3 * (-1) ** i); S(0, 'taiko', 1.35, .8, g=.35 + .25 * u, sec=t)
    pad(b, e, .5, 1., copies=4, tr=True); brass(b, e, .5, 1., g=1.05); choir(b, e, .5, 1., g=1.05); organ(b + 4, e, .5, 1., g=.9); orbit(b, b + 4, .6, .7, div=3, inst='vc_sp', base=50, dbl='vla_sp'); orbit(b + 4, e, .7, 1., div=4, inst='vc_sp', base=50, dbl='vln_sp'); ground(b, e, .7, 1., pedal=.7); tune(b, [(0, 2), (2, 1), (7, 1), (13, 4), (19, 4)], 'tutti', .88)
    rise(e, 6, 1.1); b = e; blow(b, 1.1, organ_=1.); N('pedal_q', b + 1.5, 38, 8.5, .5, g=.55, att=1.5, rel=2.); N('vln', b + 3, 86, 7, .2, g=.25, att=2.5, copies=2, rel=1.5); N('piano', b + 5, 62, 5, .24, g=.8, far=.9)
def birth():
    b = B('into Orion'); e = B('Orion'); pad(b, e, .18, .55, copies=3); arps(b + 4, e, .3, .5, div=2, g=.9); choir(b, e, .18, .5, vow='ooh', g=.75); tune(b + 2, [(0, 2), (2, 1), (7, 5), (0, 2), (2, 1), (7, 4)], 'flutelow', .42, g=1.0); heart(b + 4, e, .45); orbit(b + 8, e, .22, .5, div=2, inst='vla_pz', base=62, g=.8); stars(b, e, .35, per=1., g=.8, seed=12); rise(e, 5, .7, drums=False)
    b = e; e = B('star ignites'); H(b, 'bd', 'hit_mf', .5, tune=.8); pad(b, e, .6, .72, copies=3, up=2); choir(b, e, .5, .66, vow='aah', g=.8); arps(b, e, .55, .7, g=.9); tune(b, [(7, 2), (14, 1), (15, 1), (19, 2)], 'horns', .62); ground(b, e, .6, .7, piano=.3); rise(e, 4, .8, drums=False)
    b = e; e = B('home galaxy'); blow(b, .5, brs=False); tune(b, 'A', 'violins', .70, major=True, g=1.0); tune(b, 'A', 'horns', .60, major=True, g=.75); pad(b, b + 16, .62, .40, copies=3); orbit(b, b + 16, .46, .40, div=4, inst='vla_sp', base=62, g=.55); orbit(b, e, .44, .4, div=2, inst='vc_pz', base=50); arps(b, b + 16, .55, .4, g=.8); choir(b, b + 16, .5, .3, vow='ooh', g=.65)
    tune(b + 16, 'A', 'piano8', .46, major=True, upto=5, g=1.0); pad(b + 16, e, .34, .40, copies=2); heart(b + 16, e, .5)
    b = e; e = B('MILKY WAY'); pad(b, e, .42, .92, copies=3, up=2); orbit(b, e, .42, .92, div=4, inst='vc_sp', base=50, dbl='vln_sp'); brass(b, e, .4, .92); choir(b, e, .4, .9, g=.85); drums(b, e, .4, 1.); tune(b, [(8, 3), (7, 1), (10, 3), (12, 1), (14, 4)], 'horns', .74); ground(b, e, .5, .9, pedal=.5); rise(e, 7, 1.1)
def galaxies():
    b = B('MILKY WAY'); m = B('bubbles'); e = B('gap'); blow(b, 1.05)                                                 # home, from outside: the whole theme, the whole orchestra, in the major
    tune(b, 'A', 'strings', .95, major=True, g=1.1); tune(b, 'A', 'tutti', .9, major=True, upto=5); tune(b + 8, [(11, 2), (7, 1), (5, 1), (7, 4)], 'horns', .62); organ(b, m, .9, .75, g=.95); organ(m, m + 8, .5, .3, quiet=True, g=.9); choir(b, e, .95, .3, g=1.05); pad(b, m, .9, .8, copies=4, up=2); pad(m, e, .55, .28, copies=3); brass(b, m, .85, .7, who='tpt horn horn tbn tbn tuba'); orbit(b, m, .85, .75, div=4, inst='vc_sp', base=50, dbl='vln_sp'); orbit(m, m + 12, .46, .26, div=2, inst='vc_pz', base=50); drums(b, m, 1., .8, 'full'); arps(b, m + 8, .7, .34, g=.8); ground(b, m, .9, .7, pedal=.6); heart(m, m + 12, .6)
    tune(m + 8, [(12, 2), (11, 1), (7, 1), (12, 4)], 'solo8', .4, g=1.); b = e; N('solo', b, 81, 4.2, .28, g=1., att=.5, rel=1.); N('ooh', b, 69, 4, .2, g=.4, att=.8, copies=2)
    b = B('dance'); e = B('first pass'); tune(b, 'A', 'cello', .54, upto=8, last=2, g=1.25); tune(b + 2, 'A', 'solo8', .46, upto=7, g=1.); pad(b, e, .30, .60, copies=2, who='vln vla vc'); orbit(b, e, .32, .66, div=2, inst='vc_pz', base=50); orbit(b + 6, e, .3, .7, div=4, inst='vla_sp', base=62, g=.7); arps(b, e, .34, .6, div=2, g=.9); heart(b, b + 8, .55); drums(b + 8, e, .35, .8); choir(b + 6, e, .25, .66, g=.6); rise(e, 5, 1.)
    b = e; e = B('one galaxy'); blow(b, .9); tune(b, [(0, 2), (2, 1), (7, 1), (12, 3), (10, 1), (8, 2), (7, 2)], 'strings', .86); tune(b + 2, [(0, 2), (2, 1), (8, 3), (5, 2), (7, 2)], 'tutti', .82, g=.9); pad(b, e, .74, .85, copies=4); brass(b, e, .66, .85); orbit(b, e, .78, .9, div=4, inst='vc_sp', base=50, dbl='vla_sp'); drums(b, e, .85, .95, 'full'); choir(b, e, .6, .85, g=.85); ground(b, e, .75, .9, pedal=.5); arps(b, e, .6, .7, g=.6); rise(e, 5, .9)
    b = e; e = B('jellyfish'); blow(b, .85); tune(b, [(0, 2), (2, 1), (7, 1), (12, 4), (12, 3)], 'violins', .74, g=1.); tune(b, [(0, 2), (2, 1), (7, 1), (12, 4), (12, 3)], 'horns', .7); pad(b, e, .75, .22, copies=4); choir(b, e, .75, .2, g=.95); organ(b, b + 8, .6, .3, g=.75); arps(b, e, .5, .26, div=2, g=.8); ground(b, e, .7, .2, g=.9)
    b = e; e = B('Virgo'); orbit(b, e, .5, .92, div=4, inst='vc_sp', base=50, dbl='vla_sp'); orbit(b, e, .4, .7, div=2, inst='piano', base=38, g=.7); drums(b, e, .55, 1., 'drive'); pad(b, e, .4, .85, copies=3, tr=True); tune(b, [(0, 2), (2, 1), (7, 1), (14, 3), (12, 1), (10, 2), (7, 2)], 'horns', .78); choir(b + 4, e, .3, .85, g=.8); brass(b + 6, e, .5, .9); rise(e, 5, 1.)
    b = e; e = B('bent light'); blow(b, .95); organ(b, e, .95, .6, g=1.); choir(b, e, 1., .6, g=1.2); pad(b, e, .85, .5, copies=4, up=2); brass(b, e, .85, .5); tune(b, [(12, 2), (14, 1), (19, 1), (20, 3)], 'strings', .8); drums(b, b + 4, .8, .5, 'slow')
    b = e; e = B('rivers'); tune(b, 'C', 'oboe', .46, g=1.05, root=50); tune(b, 'C', 'solo', .34, g=.8); choir(b, e, .34, .3, vow='ooh', g=.85); pad(b, e, .30, .34, copies=3, who='vln vln vla', g=.85); ground(b, e, .32, .4, g=.8); arps(b, e, .34, .34, div=2, g=.8); heart(b, e, .5); stars(b, e, .3, inst='vibes', per=1., lo=70, hi=90, seed=14)
    b = e; e = B('Laniakea'); tune(b, 'A', 'cellos', .62); tune(b + 8, [(10, 2), (7, 1), (5, 1), (7, 4), (10, 2), (12, 1), (14, 1)], 'violins', .66, g=.8); pad(b, e, .36, .86, copies=3); orbit(b, e, .34, .86, div=4, inst='vla_sp', base=62, dbl=None, g=.75, turn=3); orbit(b, e, .36, .86, div=4, inst='vc_sp', base=50); arps(b, e, .4, .7, g=.95); choir(b + 8, e, .3, .8, g=.8); brass(b + 12, e, .4, .85); drums(b + 8, e, .3, .95); ground(b, e, .4, .85, pedal=.35); rise(e, 6, 1.)
def edge():
    b = B('Laniakea'); m = B('horizon'); e = B('one note'); blow(b, .95); tune(b, 'C', 'strings', .92, upto=5, g=1.1); tune(b, 'C', 'tutti', .8, upto=5, root=50, g=.95); organ(b, m, .8, .6, g=.85); choir(b, m, .85, .6, g=1.); pad(b, m, .85, .6, copies=4); brass(b, m, .75, .55); orbit(b, m, .8, .6, div=4, inst='vc_sp', base=50, dbl='vla_sp'); drums(b, m, .85, .5, 'full'); ground(b, m, .85, .6, pedal=.5)
    tune(m, [(15, 2), (14, 2), (12, 4), (7, 4)], 'violins', .55, g=.95)                          # the horizon closes: one section after another is no longer there
    N('vln', m, 86, 4.5, .5, copies=3, att=.3, rel=1.5); N('vln', m, 77, 7, .5, copies=3, att=.3, rel=1.5); N('vla', m, 69, 9, .45, copies=2, att=.3, rel=1.5); N('vc', m, 55, 11, .5, copies=2, att=.3, rel=2.); choir(m, m + 6, .5, .2, g=.8); orbit(m, m + 6, .5, .2, div=2, inst='vc_pz', base=50); ground(m, m + 8, .5, .25); N('solo', m + 8, 74, 8, .3, g=.9, att=1., rel=1.5)
    b = e; e = B('web'); N('vc', b, 50, 12, .32, g=1.1, copies=1, att=.8, rel=2.5); N('glass', b + 4, 81, 9, .3, g=.8, att=1.5, rel=2.); N('glass', b + 7, 76, 9, .3, g=.8, att=1.5, rel=2.); N('glass', b + 9, 86, 7, .3, g=.7, att=1.5, rel=2.); stars(b + 4, e, .35, per=1.6, lo=81, hi=98, g=.9, seed=21); stars(b + 6, e, .3, inst='harp', per=1.2, lo=74, hi=98, seed=22); N('ooh', b + 6, 62, 10, .3, g=.6, att=2.5, copies=2); N('ooh', b + 8, 69, 8, .3, g=.6, att=2.5, copies=2); N('cb', b + 8, 38, 8, .4, g=.8, copies=2, att=3.); rise(e, 6, .7, drums=False)
    b = e; e = B('hollow'); blow(b, .7, brs=False); choir(b, e, .75, .55, g=1.15); pad(b, e, .62, .40, copies=4, up=5); organ(b, e, .6, .3, quiet=True, g=1.); arps(b, e, .6, .4, g=1.); orbit(b, e, .5, .4, div=4, inst='glock', base=74, g=.5, skip=(1, 3, 5, 6)); tune(b, [(8, 3), (7, 1), (10, 3), (14, 1), (14, 2)], 'women', .6, g=.8); ground(b, e, .7, .4, pedal=.6); drums(b, b + 8, .5, .3, 'slow')
    b = e; e = B('answers'); tune(b + 1, 'A', 'horn', .42, far=1.1, g=1.0); N('pedal_q', b, 38, 10, .4, g=.5, att=2., rel=2.); N('pedal_q', b + 10, 33, 10, .4, g=.5, att=2., rel=2.); N('vln', b + 4, 93, 14, .15, g=.2, att=4., copies=2, rel=2.); N('piano', b, 38, 6, .25, g=.7, far=.8); N('piano', b + 16, 33, 4, .25, g=.7, far=.8)      # one horn where there are no walls
    b = e; e = B('UNIVERSE')                                                      # and then, from everywhere, answers
    for i, (o, w, r, v) in enumerate(((0, 'horn', 62, .45), (1, 'flute', 62, .5), (2, 'solo', 74, .5), (3, 'clar', 62, .55), (4, 'horns', 62, .6), (5, 'violins', 62, .62), (6, 'cellos', 62, .66), (7, 'women', 62, .7), (8, 'tutti', 62, .78))): tune(b + o, [(0, 1), (2, .5), (7, 1.5 + (o < 8) * 1.)], w, v, root=r - (4 if o in (4, 5) else 0) * 0, g=.9)
    pad(b, e, .30, .95, copies=4, tr=True, up=2); orbit(b, e, .3, .95, div=4, inst='vc_sp', base=50, dbl='vln_sp'); choir(b, e, .3, .98, g=1.); brass(b + 4, e, .5, 1.); organ(b + 4, e, .4, 1., g=.95); drums(b, e, .3, 1.15); drums(b + 8, e, .8, 1.1, 'drive'); ground(b, e, .5, 1., pedal=.7); rise(e, 8, 1.3)
    b = e; e = B('alone'); blow(b, 1.35); blow(b + 2, 1.); blow(b + 4, 1.1)                         # the edge: the ground climbs once more by thirds, with everyone there is
    organ(b, e, 1., 1., g=1.25); choir(b, e, 1., 1., g=1.35, att=.08); pad(b, e, 1., 1., copies=4, up=5, att=.05); brass(b, e, 1., 1., who='tpt tpt horn horn tbn tbn tuba', g=1.2, att=.04); tune(b, [(12, 2), (16, 2), (20, 2)], 'strings', 1., g=1.25); tune(b, [(12, 2), (16, 2), (20, 2)], 'tutti', 1., root=50, g=1.); orbit(b, e, 1., 1., div=4, inst='vc_sp', base=50, dbl='vln_sp'); drums(b, e, 1.1, 1.1, 'drive'); ground(b, e, 1., 1., pedal=1.)
    b = e; e = B('touch'); blow(b, 1.); tune(b, [(24, 4)], 'strings', .8, g=.8); organ(b, b + 4, .9, .1, g=1.); choir(b, b + 6, .85, .12, g=1.); pad(b, b + 5, .8, .1, copies=4, up=5); brass(b, b + 3, .85, .3); ground(b, b + 6, .8, .1, pedal=.5); tune(b + 5, [(12, 1.5), (14, 1), (19, 2)], 'solo', .34, far=1., root=62, g=1.); N('cb', b + 6, 39, 3.8, .5, g=.9, att=2.4, rel=.1, copies=2); N('vc_tr', b + 6, 51, 3.8, .5, g=.7, att=2.4, rel=.1, copies=2)
    b = e; e = B('SILENCE'); blow(b, 1.2, brs=False)
    for m in (38, 39, 50, 51, 57, 58, 62, 63, 69, 70): N('tbn' if m < 60 else 'horn', b, m, 3.4, .95, g=.72, copies=2, att=.02, rel=1., loose=0, shape=((0, 1), (.2, .8), (1, .3)))      # two keys a semitone apart, one from each side
    for i, m in enumerate((62, 63, 69, 70, 74, 75)): N('aah', b, m, 4, .95, g=.9, copies=2, att=.05, pan=-.8 if i % 2 else .8, shape=((0, 1), (1, .2)))
    N('organ', b, 50, 4, .8, g=.6, shape=((0, 1), (1, .1))); N('organ', b, 51, 4, .8, g=.6, shape=((0, 1), (1, .1))); b = B('lights out')
    for i, (m, l) in enumerate(((74, 3), (69, 4.5), (65, 6), (62, 7.5), (57, 9), (50, 10.6))): N('ooh', b, m, l, .34, g=.8, att=.8, rel=1., copies=2); N('vla' if m > 55 else 'vc', b, m, l, .28, g=.7, att=.8, rel=1., copies=2)      # put out from the top down
    N('cb', b, 38, 11.2, .36, g=1., att=1., rel=.8, copies=2); tune(b + 2, [(0, 2.5), (2, 2.5), (7, 3)], 'piano', .26, g=1., far=.8)
def home():
    b = B('first light'); e = B('first stars'); blow(b, 1.1); organ(b, b + 6, 1., .15, g=1.1); choir(b, e, 1., .12, g=1.2, att=.03); pad(b, e, .95, .10, copies=4, up=5, att=.03); brass(b, b + 4, .9, .3, who='tpt horn horn tbn tbn tuba', att=.03); tune(b, [(12, 5)], 'strings', .9); arps(b, b + 6, .7, .25, g=.9)
    b = e; e = B('Hoag')
    for t, br, x in cues['stars'][::2]:
        r, q = chord_at(beats(t)); T = tones(r, q, 74, 98); N(['glock', 'harp', 'vibes'][int(t * 97) % 3], float(beats(t)), T[int(t * 131) % len(T)], 3, .25 + .3 * min(1, br), g=.9, pan=float(x) * .8, loose=0)
    pad(b, e, .22, .62, copies=3, up=2); orbit(b + 2, e, .24, .62, div=2, inst='vc_pz', base=50); orbit(b + 4, e, .24, .64, div=4, inst='vla_sp', base=62, g=.7); choir(b + 2, e, .2, .5, vow='ooh', g=.7); heart(b + 2, e, .55); ground(b, e, .25, .6); rise(e, 4, .55, drums=False)
    b = e; o = B('ours'); s = B('Sombrero'); O = B('Omega'); c = B('Crab'); h = B('Helix'); t = B('TRAPPIST'); v = B('Voyager')      # the ground is in the major now, and it goes on under all of them: it is one road
    tune(b, 'A', 'flute', .56, major=True, upto=5, last=2, g=1.05); tune(b, 'A', 'violins', .52, major=True, upto=5, last=2, g=.7); tune(s, [(11, 2), (7, 1), (5, 1), (7, 3)], 'horns', .64, g=1.05); tune(o, [(12, 2), (14, 1), (19, 2)], 'strings', .85, g=1.1); tune(o, [(12, 2), (14, 1), (19, 2)], 'tutti', .74, root=50, g=.95); tune(O, [(0, 2), (2, 1), (7, 1), (15, 3), (14, 1)], 'women', .74, g=1.05); tune(O, [(0, 2), (2, 1), (7, 1), (15, 3), (14, 1)], 'violins', .74); tune(c, [(12, 1.5), (10, .5), (8, 2), (7, 4)], 'cellos', .62, g=1.05); tune(h, [(7, 2), (14, 1), (16, 1), (19, 3), (17, 2)], 'cello', .46, root=62, g=1.35); tune(t, [(16, 2), (14, 2), (12, 4)], 'box', .5, g=1.2); tune(v + 1, [(0, 2), (2, 1), (7, 3)], 'solo', .34, g=1., far=.8)
    orbit(b, c, .46, .60, div=2, inst='vc_pz', base=50); orbit(b, h, .42, .5, div=4, inst='vla_sp', base=62, g=.6); orbit(o, h, .6, .5, div=4, inst='vc_sp', base=50, g=.85); orbit(h, v, .34, .26, div=2, inst='harp', base=62, g=.8); orbit(t, v, .34, .3, div=2, inst='glock', base=86, g=.45, skip=(1, 3, 6)); pad(b, o, .44, .6, copies=3); pad(o, c, .8, .62, copies=4, up=2); pad(c, h, .55, .4, copies=3); pad(h, v, .32, .24, copies=2); arps(b, c, .42, .56, g=.8)
    choir(b, o, .34, .55, vow='ooh', g=.65); choir(o, c, .82, .6, g=1.); choir(c, t, .4, .2, vow='ooh', g=.7); blow(o, .7); organ(o, c, .7, .5, g=.8); blow(O, .6, brs=False); brass(o, O, .7, .6); brass(O, c, .55, .5, who='horn horn tbn tuba'); drums(o, h, .7, .35); ground(o, h, .75, .45, pedal=.5); heart(b, o, .55); heart(h, v, .45); stars(O, c, .6, inst='chimes', per=2.4, lo=72, hi=88, g=1., seed=30); stars(O, c, .5, per=4, seed=31); blow(c, .4, brs=False); rise(o, 4, .8)
    pad(v, B('Sun again'), .16, .2, copies=2, who='vln vln', bass=False, up=5, g=.6); heart(v, B('Sun again'), .35); b = B('Sun again'); p = B('Pluto'); u = B('Uranus'); m = B('Mars'); f = B('far side'); e = B('EARTHRISE')
    pad(b, p, .42, .16, copies=3, up=2); N('piano', b, 62, 5, .36, g=1.); N('piano', b + 2, 74, 3, .3, g=.9, far=.7); choir(b, p, .3, .15, vow='ooh', g=.7)
    for i, x in enumerate((81, 77, 86)): N('glass', p + i * .5, x, 5.5, .35, g=.85, att=.7, rel=1.5)
    pad(p, u, .18, .38, copies=2, who='vln vla vc'); arps(p + 2, u, .3, .4, div=2, base=62, g=.9); tune(p + 2, [(14, 2), (12, 2)], 'high', .3, g=.8); arps(u, m, .5, .4, g=1., span=(7, 6, 5, 4, 3, 2, 1, 0)); pad(u, m, .42, .36, copies=3); orbit(u, f, .36, .3, div=2, inst='vc_pz', base=50); tune(u, [(10, 2), (7, 1), (5, 3)], 'violins', .46, g=.85); choir(u, m, .36, .3, vow='ooh', g=.7); heart(u, f, .5)
    tune(m, [(0, 2), (2, 1), (7, 1), (5, 2)], 'clar', .46, g=1.2); pad(m, f, .30, .18, copies=2, who='vla vc'); pad(f, e, .10, .44, copies=3, who='vln vla vc', att=1.5, g=.9); ground(f + 4, e, .14, .5, att=1.); tune(f + 1, [(0, 2), (2, 2), (7, 3)], 'piano', .28, g=1.1); choir(f + 4, e, .12, .5, vow='ooh', g=.8); rise(e, 5, .7, drums=False)
    b = e; m = B('Earth'); e = B('lamps'); H(b, 'bd', 'hit_mf', .5, tune=.8); S(b, 'boom', .9, 36., 3.4, g=.5)                          # Earthrise: the question of the first bar, answered by everyone
    tune(b, 'A', 'violins', .72, major=True, upto=5, last=2, g=1.1); tune(b, 'A', 'horns', .66, major=True, upto=5, last=2, g=.95); pad(b, m, .58, .78, copies=4); choir(b, m, .5, .72, g=.9); arps(b, m, .55, .66, g=.9); orbit(b, e, .42, .72, div=4, inst='vla_sp', base=62, g=.65); orbit(b, e, .44, .72, div=2, inst='vc_sp', base=50); ground(b, m, .6, .8, piano=.3, pedal=.35); drums(b + 4, m, .3, .65); rise(m, 5, .9)
    blow(m, .8); tune(m, 'D', 'strings', .92, upto=8, g=1.15); tune(m, 'D', 'tutti', .82, upto=8, g=.95); pad(m, e, .8, .9, copies=4, up=2); choir(m, e, .8, .9, g=1.1); organ(m, e, .7, .85, g=.95); brass(m, e, .7, .85, who='tpt horn horn tbn tbn tuba'); ground(m, e, .85, .95, pedal=.7); arps(m, e, .7, .7, g=.8); drums(m, e, .7, .85, 'full')
    b = e; e = B('morning'); H(b, 'bd', 'hit_mf', .4, tune=.8); pad(b, b + 4, .6, .14, copies=3, up=2); choir(b, b + 4, .55, .12, vow='ooh', g=.8); tune(b, [(24, 3)], 'violins', .5, g=.8); tune(b + 2, [(0, 1.5), (2, 1), (7, 1.5)], 'piano', .34, g=1.15); N('piano', b, 38, 6, .4, g=.8); rise(e, 3, .4, drums=False)
    b = e; S(b, 'boom', .8, 36., 3.4, g=.4); H(b, 'bd', 'hit_mf', .4, tune=.8); pad(b, b + 6, .58, .30, copies=4, up=2, over=1.5); ground(b, b + 7, .55, .3, piano=.4); choir(b, b + 6, .45, .2, vow='ooh', g=.9); tune(b, [(0, 1), (2, .5), (7, .5), (12, 1), (14, 5)], 'piano8', .46, g=1.1); tune(b, [(12, 5)], 'violins', .45, g=.7); arps(b, b + 4, .45, .25, div=2, g=.9); tune(b, [(0, 6)], 'horn', .4, g=.9)
def write(): planets(); dwarf_and_sun(); solar(); sirius_to_nova(); neutron_to_giant(); holes(); birth(); galaxies(); edge(); home(); return EV
if __name__ == '__main__': import collections; write(); print(len(EV), collections.Counter(e[2] for e in EV), collections.Counter(e[0] for e in EV))
