"""TO SCALE: the score of the film, written against its clock, in film seconds.
One idea carries it: a theme whose every step is wider than the last (D E A E D), as every stop is larger than the last.
Every scene has its own orchestra; what they share is the theme, the silence before the blow, and the way home.

    python compose.py cues.json film.wav void.wav            the whole score, about 90 s on eight cores (numpy, scipy, numba)
    python compose.py cues.json part.wav - 220 252           only the seconds 220 to 252, at the same level as in the whole
    node cues.mjs ../work/src/journey.js                     reads the camera again after the film has been re-timed; the way home is timed by ARR below
    ./build.sh cues.json                                     render, level the scenes, check, score.mp3 and void.mp3 in one go

plan.py lists the scenes with the loudness each should have, the blows and the silences; balance.py sets faders.json from it; check.py measures;
meas.py compares stretches, also on small speakers; residue.py tells what the clipper adds; clicks.py looks for clicks at cuts;
stems.py tells who can be heard; clash.py looks for wrong notes; analyse.py draws the spectrogram; probe.py tries the instruments one by one; iter.sh is the working loop.
"""
import sys, json, functools, multiprocessing as mp, numpy as np, engine as E, plan
SR = E.SR; LEN = 727.; EV = []; cues = None; LATE = 20.; OFF = [0.]      # everything from Sirius to the last light was written for a cut without the Solar System; write() adds the twenty seconds
#        level  hall  void
MIX = dict(strings=(.60, .34, .05), spic=(.50, .20, .0), brass=(.62, .30, .04), braam=(.86, .30, .14), choir=(.62, .46, .12), stab=(.66, .40, .05), organ=(.62, .42, .10), taiko=(.74, .24, .03), boom=(.80, .08, .06), snare=(.26, .26, .0), tick=(.22, .20, .25), gong=(.40, .40, .20), crash=(.24, .32, .04),
           swell=(.42, .22, .0), piano=(.30, .30, .55), bell=(.16, .35, .55), pluck=(.17, .40, .15), ondes=(.62, .40, .40), drone=(.42, .10, .10), cluster=(.62, .42, .20), scrape=(.40, .30, .45), helio=(.34, .30, .05), relic=(.34, .35, .50),
           glass=(.40, .30, .50), crystal=(.13, .30, .50), flute=(.60, .30, .50), solo=(.34, .34, .12), mallet=(.30, .22, .06), clank=(.26, .20, .08), timp=(.62, .30, .05), thunder=(.60, .30, .25), breath=(.32, .20, .15), whistler=(.20, .30, .50), dawn=(.10, .30, .40), clockup=(.42, .18, .10), current=(.30, .25, .20),
           boil=(.55, .15, .10), fire=(.55, .15, .0), tear=(.55, .22, .05), blast=(.95, .22, .10), rings=(.55, .16, .06), chirp=(1.0, .06, .05), ringdown=(.80, .15, .30), whisper=(.30, .25, .40), redshift=(1., .20, .12), pulsar=(.80, .07, .02), beam=(.50, .12, .02),
           impact=(.90, .22, .10), pizz=(.26, .30, .08), tine=(.26, .34, .30), bronze=(.40, .30, .16), comet=(.50, .25, .20), streak=(.16, .12, .22), daf=(.60, .14, .03), voice=(1.25, .34, .34), reed=(.85, .30, .22), crab=(.80, .10, .04), unfold=(.95, .26, .10), passby=(.62, .16, .10), remains=(1., .0, .0), groan=(.60, .22, .10), step=(.60, .10, .04))
def P(t, ins, *a, g=1., pan=0., h=None, v=None, **k): EV.append((float(t) + OFF[0], ins, a, tuple(sorted(k.items())), g, pan, h, v))
def back(t, name, d, *a, **k): P(t - d, 'rev', name, d, *a, **k)             # an instrument played backwards so that it ends on t
_s = [0]
def sd(): _s[0] = (_s[0] * 7 + 13) % 9973; return _s[0]
sd4 = lambda: sd() % 5 + 1
q = lambda v: round(max(.05, min(1.25, v)) * 16) / 16

# ---------- harmony
Q = dict(m=(0, 3, 7), M=(0, 4, 7), add=(0, 2, 4, 7), m9=(0, 3, 7, 14), lyd=(0, 4, 7, 11, 14), sus=(0, 5, 7), dim=(0, 3, 6), dom=(0, 4, 7, 10), five=(0, 7))
UP = dict(lyd=(2, 4, 7, 11), m9=(3, 7, 10, 14))                                # rich chords leave the root to the bass
def vo(root, kind, centre, n):                                             # n chord tones packed around a centre
    pcs = {(root + i) % 12 for i in UP.get(kind, Q[kind])}; c = [m for m in range(20, 104) if m % 12 in pcs]; c.sort(key=lambda m: abs(m - centre)); out = []
    for m in c:
        if len(out) < n and not any(abs(m - o) in (1, 13) for o in out): out.append(m)              # no two held notes a semitone or a minor ninth apart
    return sorted(out)
low = lambda r, a=26: a + (r - a) % 12
def pad(t, d, root, kind, vel, who='sc', c=62, n=5, att=.5, sh=None, bright=1., vow=('u', 'a'), g=1., h=None, bass=True):
    for j, m in enumerate(vo(root, kind, c, n)):
        if 's' in who: P(t, 'strings', m, d, q(vel), att=att, bright=bright, seed=sd(), pan=(j / max(1, n - 1) - .5) * .9, shape=sh, g=g, h=h)
        if 'c' in who and 47 <= m + 0 <= 84: P(t, 'choir', m, d, q(vel), *vow, att=att, seed=sd(), pan=(.5 - j / max(1, n - 1)) * .9, shape=sh, g=g, h=h)
    if bass and ('s' in who or 'b' in who): P(t, 'strings', low(root, 33), d, q(vel), att=att, bright=.7, seed=sd(), shape=sh, g=g)
    if 'o' in who:
        for m in [low(root, 28), low(root, 28) + 12] + vo(root, kind, 58, 4): P(t, 'organ', m, d, q(vel), seed=sd(), shape=sh, g=g)
    if 'h' in who:
        for j, m in enumerate([low(root, 38)] + vo(root, kind, 55, 3)): P(t, 'brass', m, d, q(vel), att=att * .6, seed=sd(), pan=.35 - .2 * j, shape=sh, g=g)
def fan(t, notes, d, v, g=1., att=.03, tail=.45, growl=0., **k):              # brass struck together: a blow, then the room it leaves
    for j, m in enumerate(notes): P(t, 'brass', m, d, q(v), att=att, rel=.8, shape=((0, 0), (att, 1), (.4, .6), (max(.45, d), tail)), growl=growl, seed=sd(), pan=.4 - .8 * j / max(1, len(notes) - 1), g=g, **k)
def roll(t0, t1, v0=.15, v1=1., size=1.1, r0=9., r1=16., g=.62):             # drums gathering
    t = t0; i = 0
    while t < t1 - .03: u = (t - t0) / (t1 - t0); P(t, 'taiko', size, q(v0 + (v1 - v0) * u ** 1.7), seed=1 + i % 5, n_pl=2, pan=.35 * (-1) ** i, g=g); t += 1 / (r0 + (r1 - r0) * u); i += 1
def troll(t0, t1, m, v0, v1, r=13.):                                        # the same on a kettledrum
    t = t0; i = 0
    while t < t1 - .03: P(t, 'timp', m, q(v0 + (v1 - v0) * ((t - t0) / (t1 - t0)) ** 1.6), 1.6, seed=1 + i % 5, g=.55, pan=-.15); t += 1 / r; i += 1
def ost(t0, step, n, notes, v0, v1, acc=(1, .55, .7, .55, .9, .55, .7, .6), d=.17, bright=1., pan=0., g=1., octv=(0,), skip=(), ins='spic'):
    for i in range(n):
        m = notes[i % len(notes)] if not callable(notes) else notes(i)
        if m is None or i % 16 in skip: continue
        ve = (v0 + (v1 - v0) * i / n) * acc[i % len(acc)]
        for o in octv:
            if ins == 'spic': P(t0 + i * step, 'spic', m + o, q(ve), d=d, bright=bright, seed=1 + i % 4, pan=pan + (.25 if o else 0), g=g)
            else: P(t0 + i * step, ins, m + o, q(ve), seed=1 + i % 4, pan=pan + (.25 if o else 0), g=g)
def arp(root, kind, base, shape=(0, 1, 2, 1, 3, 2, 1, 2, 0, 1, 2, 1, 4, 3, 2, 1)):
    c = [m for m in range(base, base + 96) if (m - root) % 12 in {x % 12 for x in Q[kind]}]; return [c[k] - 12 * max(0, -(-(c[k] - 100) // 12)) for k in shape]
def drums(t0, step, bars, pats, vel, v1=None, n=16, g=1.):                 # pats: {(kind, size): 'X..x'}
    for b in range(bars):
        k = vel + ((v1 if v1 is not None else vel) - vel) * b / max(1, bars - 1)
        for (kind, size), p in pats.items():
            pp = p[b % len(p)] if isinstance(p, (list, tuple)) else p
            for i, c in enumerate(pp):
                if c == '.': continue
                ve = k * {'X': 1., 'x': .62, 'o': .36}[c]; t = t0 + (b * n + i) * step
                if kind == 't': P(t, 'taiko', size, q(ve), seed=1 + (i * 3 + b) % 5, pan={1.35: 0, .9: -.3, .6: .4}.get(size, 0), g=g)
                elif kind == 's': P(t, 'snare', q(ve), seed=1 + (i + b) % 5, pan=.12, g=g)
                elif kind == 'k': P(t, 'tick', q(ve), size, seed=1 + i % 5, pan=.7 * np.sin(i * 1.9), g=g)
B, M_, S_ = ('t', 1.35), ('t', .9), ('t', .6); SN = ('s', 0)
G3 = {B: ['X..X..X.X..X..x.', 'X..X..X.X.X.X.X.'], M_: ['..x..x..x..x..xx', '..x..x..x.x.xxxx'], S_: 'xoxoxoxoxoxoxoxo', SN: ['....X.......X...', '....X.......X.xx']}
# the theme, in semitones over the root and beats; minor and major dress
TH = [[(0, 2), (2, 1), (7, 1), (14, 3), (12, 1), (10, 2), (7, 1), (5, 1), (7, 4)], [(0, 2), (2, 1), (7, 1), (15, 3), (14, 1), (12, 1.5), (10, .5), (8, 2), (7, 4)], [(7, 2), (14, 1), (15, 1), (19, 3), (17, 1), (15, 2), (14, 2), (12, 4)], [(0, 2), (2, 1), (7, 1), (16, 3), (18, 1), (20, 3), (22, 1), (24, 4)]]
MAJ = {10: 11, 15: 16, 8: 9, 3: 4}
HM = [[(0, 'm'), (10, 'M'), (3, 'M'), (7, 'm')], [(0, 'm'), (8, 'lyd'), (5, 'm'), (7, 'M')], [(3, 'M'), (0, 'm'), (5, 'm'), (0, 'm')], [(0, 'M'), (4, 'M'), (8, 'M'), (0, 'M')]]   # the last one climbs by major thirds and lands an octave higher
HJ = [[(0, 'M'), (7, 'M'), (4, 'm'), (5, 'lyd')], [(0, 'M'), (8, 'lyd'), (5, 'm'), (7, 'M')], [(4, 'm'), (0, 'M'), (9, 'm'), (5, 'add')], HM[3]]
def tune(t, beat, root, k, vel, who, major=False, octv=(0,), g=1., leg=1.02, h=None, upto=99):
    prev = None
    for m, b in TH[k][:upto]:
        if major and k != 3: m = MAJ.get(m, m) if k != 1 else m
        for o in octv:
            n = root + m + o; d = b * beat * leg; a = min(.22, d * .3); f = None if prev is None else prev + o
            if who == 'brass': P(t, 'brass', n, d, q(vel), att=.05, rel=.25, nv=6, growl=.10 * (vel > .85), seed=sd(), g=g, pan=.15, h=h)
            elif who == 'strings': P(t, 'strings', n, d, q(vel), att=a, rel=.5, bright=1.2, nv=14, frm=f, glide=.10, seed=sd(), g=g, pan=-.25, h=h)
            elif who == 'choir': P(t, 'choir', n, d, q(vel), 'a', 'a', att=a, rel=.7, frm=f, glide=.12, seed=sd(), g=g, h=h)
            elif who == 'horn': P(t, 'brass', n, d, q(vel * .72), att=.12, rel=.5, nv=5, seed=sd(), g=g * 1.25, h=.5 if h is None else h, pan=.3)
            elif who == 'glass': P(t, 'glass', n, d, q(vel), att=a, seed=sd(), g=g)
            elif who == 'piano': P(t, 'piano', n, q(vel), seed=sd4(), g=g)
        prev = root + m; t += b * beat
    return t
def solve(f, y, a, b):                                                     # when does a growing function reach y
    for _ in range(40): m = (a + b) / 2; a, b = (m, b) if f(m) < y else (a, m)
    return (a + b) / 2
OCT = (0, 1, 3, 4, 6, 7, 9, 10)                                             # the octatonic scale: horror's own alphabet
octa = lambda x, r: r + 12 * int(x // 8) + OCT[int(x % 8)]

# =============================================================================================== the scenes
def night():                                                                # 0-13 one note of the theme per city light, over almost nothing
    P(0, 'drone', 26, 17, .8, shape=((0, 0), (4.5, .5), (12.5, 1), (17, 0)), seed=1); P(4, 'drone', 38, 12, .6, shape=((0, 0), (5, .4), (8.8, 1), (12, 0)), seed=4)
    for t, m, v in [(1.2, 62, .45), (2.7, 64, .4), (4.4, 69, .5), (6.6, 76, .55), (9.4, 86, .6)]: P(t, 'piano', m, v, seed=2); P(t + .02, 'bell', m + 12, v * .5, seed=2)
    r = np.random.default_rng(5)
    for t in np.sort(r.uniform(2, 12.5, 22)): P(t, 'bell', int(r.choice([86, 88, 93, 95, 98, 100, 81])), q(r.uniform(.1, .3)), 4., seed=sd4(), pan=r.uniform(-.8, .8), g=.7)
    for m in (86, 93, 98): P(4, 'strings', m, 8.9, .3, shape=((0, 0), (4, .4), (8.85, 1.)), trem=7., seed=sd(), rel=.12)
    for m in (50, 57, 62): P(8, 'choir', m, 4.9, .7, 'm', 'u', shape=((0, 0), (2.4, .3), (4.85, 1.)), rel=.15, seed=sd())
    for m in (38, 45, 50, 57): P(9.4, 'brass', m, 3.5, .8, shape=((0, 0), (1.4, .12), (3.45, 1.)), rel=.08, seed=sd())
    troll(10.4, 12.75, 38, .08, .85); P(9.6, 'swell', 3.2, .9, seed=3)
def sunrise():                                                              # 13-23 the whole orchestra opens like an eye
    for x, v in ((0, 1.25),): P(13, 'boom', v, 31., seed=1); P(13, 'taiko', 1.35, v, seed=1, n_pl=6); P(13, 'timp', 38, 1.2, 4., seed=1); P(13, 'crash', v, 6., seed=1); P(13, 'gong', 1.1, 58., 10., seed=2)
    pad(13., 3.6, 38, 'add', 1.05, 'sco', 68, 7, .05, vow=('a', 'a')); pad(13., 3.6, 38, 'M', 1., 'h', att=.04); fan(13., (62, 66, 69, 74, 78, 81), 3.2, 1.1)
    for m, b, d in [(0, 0, .5), (2, .5, .25), (7, .75, .25), (14, 1., 2.4)]: [P(13. + b, 'brass', 62 + m + o, d, 1.1, att=.03, rel=.6, nv=7, seed=sd(), g=1. if not o else .7) for o in (0, 12)]
    for i, (r_, k) in enumerate([(38, 'add'), (45, 'M'), (42, 'm'), (43, 'add')]): pad(16.4 + 1.68 * i, 1.9, r_, k, .72 - .11 * i, 'sc', 66 - i, 6, .3); [P(16.4 + 1.68 * i + j * .105, 'pluck', m, q(.6 - .015 * j), seed=1 + j % 5, pan=-.6 + j * .08) for j, m in enumerate(arp(r_, k, 50, tuple(range(11)) + (10, 9, 8, 7, 6)))]
    tune(16.4, .42, 74, 0, .8, 'strings', True, (0, -12)); tune(16.4, .42, 50, 0, .7, 'horn', True)
def lapse():                                                                # 23-47 time lets go: a clock runs so fast that it becomes a note; every day is a breath, and the breaths come faster
    P(23., 'clockup', 8., 1., 73.416, 13., 1.05, seed=2); P(22.6, 'drone', 26, 7.4, .5, shape=((0, 0), (1.2, 1), (5.4, 1), (7.4, 0)), seed=23)                   # under the first slow ticks, or the gaps between them sound like a fault
    turn = lambda t: 13 * (2 * ((t - 23) / 33) ** 3 - ((t - 23) / 33) ** 4); at = lambda n: solve(turn, n, 23, 56)          # the globe's own turning in the film
    CH = [(38, 'm'), (34, 'add'), (41, 'add'), (43, 'm'), (38, 'five'), (36, 'add'), (45, 'm')]; sung = lambda a, b: {(50 + m) % 12 for (m, _), t0, t1 in zip(TH[0], 33 + .85 * np.cumsum([0] + [z for _, z in TH[0]]), 33 + .85 * np.cumsum([z for _, z in TH[0]])) if t0 < b - .1 and t1 > a + .1}
    clean = lambda c, a, b: not any((x + c[0] - y) % 12 in (1, 11) for x in Q[c[1]] for y in sung(a, b)); last = 6
    for k in range(13):
        a, b = at(k / 2) if k else 28., min(47.05, at((k + 1) / 2)); day = k % 2; u = k / 12; d = b - a; last = next((z % 7 for z in range(last + 1, last + 8) if clean(CH[z % 7], a, b)), 4); r_, kd = CH[last]
        if a > 46.9: break
        sh = ((0, 0), (min(.22, d * .3), 1), (d * .55, .55), (d, .25)); pad(a, d, r_, kd, .42 + .5 * u, 'sc' if day else 's', 72 if day else 57, 5, sh=sh, vow=('o', 'a'), bright=1.4 if day else .7, g=1. if k else .6)
        if k: P(a, 'taiko', 1.35 if not day else 1., q(.5 + .55 * u), seed=1 + k % 5, n_pl=4); P(a, 'brass', low(r_, 38), d, q(.45 + .5 * u), shape=sh, rel=.2, seed=sd())
        if day: P(a, 'crash', q(.2 + .5 * u), 2., seed=1 + k % 5, pan=-.3)
        for j in range(8 if k > 1 else 4):                                    # eight notes to half a day, however short the day has become
            t = at(k / 2 + j / 16) if k > 1 else at(k / 2 + j / 8); a_ = arp(r_, kd, 50 + 12 * day, (0, 2, 1, 3, 2, 4, 3, 5))
            if 25.5 < t < 47: P(t, 'spic', a_[j], q(.4 + .5 * u), d=.15, seed=1 + j % 4, pan=-.5 if day else .5); P(t, 'pluck', a_[j] + 12, q(.35 + .4 * u), seed=1 + j % 5, pan=.5 if day else -.5)
    tune(33., .85, 50, 0, .85, 'horn'); tune(33., .85, 62, 0, .62, 'brass', g=.8)
    for t, d, v, p in [(31.1, 2.4, .9, -.5), (32.7, 1.7, .6, .5), (34.6, 2.8, 1., .2), (36.9, 1.6, .7, -.7), (38.3, 2.2, .9, .6), (41.2, 1.8, .8, -.3), (43.4, 2.3, .9, .4)]: P(t, 'whistler', d, v, seed=int(t), pan=p); P(t + d * .62, 'whistler', d * 1.4, v * .35, 4800., 380., seed=int(t) + 1, pan=-p)
    P(31.4, 'dawn', 14., 1., seed=4); P(38.5, 'breath', 8.3, .8, 900., 7000., .5, shape=((0, 0), (7., 1), (8.3, 0)), seed=5)                   # the golden wind
    for j, m in enumerate((74, 81, 86, 88, 93)): P(39.5 + .5 * j, 'strings', m, 7.4 - .5 * j, .6, trem=9., bright=1.6, shape=((0, 0), (6.5 - .5 * j, 1), (7.35 - .5 * j, .8)), rel=.2, seed=sd(), pan=-.6 + .3 * j)
    P(43.9, 'swell', 3.05, .7, seed=5)
def neptune():                                                              # 47-73.8 falling, through the roof of a world, the blue abyss, and out again
    P(47.05, 'boom', .8, 30., seed=2); N = 26; fall = lambda u: 47.3 + 9.0 * u ** .66
    SC = [94, 92, 90, 89, 87, 85, 84, 82, 80, 78, 77, 75, 73, 72, 70, 68, 66, 65, 63, 61, 60, 58, 56, 54, 53, 51]
    for i, m in enumerate(SC):
        t = fall(i / N); d = fall((i + 1) / N) - t; v = .5 + .5 * i / N
        for o, p in ((0, -.5), (-12, .4)): P(t, 'strings', m + o, d * 1.15, q(v), att=min(.12, d * .4), rel=.35, frm=m + o + 2, glide=.12, trem=9. if not o else 0., bright=1.3, seed=sd(), pan=p)
        P(t, 'taiko', 1.2, q(v * .8), seed=1 + i % 5, n_pl=3)
    for i, (r_, k) in enumerate([(34, 'm'), (30, 'M'), (27, 'm'), (29, 'sus')]): pad(47.2 + 2.3 * i, 2.5, r_, k, .45 + .13 * i, 'cb', 72 - 5 * i, 4, .3, vow=('u', 'e'))
    P(49., 'cluster', 82, 92, 7.3, .8, slide=-26., shape=((0, 0), (6.9, 1), (7.3, 0)), seed=9, g=.6); P(53.2, 'swell', 3.05, 1., seed=6); P(47.2, 'breath', 9.1, 1.1, 300., 2600., .3, shape=((0, 0), (9., 1), (9.1, 0)), seed=3)
    for m in (34, 46): P(52.4, 'brass', m, 3.85, .95, shape=((0, 0), (1.5, .12), (3.8, 1)), rel=.08, seed=sd())
    # 56.4 through the clouds: one enormous splash, and the high sounds go out as if a door had closed
    P(56.4, 'blast', 3.6, 1.1, 13000., .16, 60., seed=3); P(56.4, 'boom', 1.2, 26., 5., seed=4); P(56.4, 'timp', 34, 1.2, 4., seed=2); P(56.4, 'taiko', 1.5, 1.2, seed=3, n_pl=7); P(56.4, 'gong', 1., 41., 10., seed=5); P(56.4, 'crash', .7, 1.2, seed=3)
    P(56.6, 'drone', 22, 7., 1.2, shape=((0, 0), (.8, 1), (6.6, 1), (7., 0)), seed=6); P(56.6, 'drone', 34, 7., .55, shape=((0, 0), (1.5, 1), (6.4, 1), (7., 0)), seed=8); P(56.7, 'breath', 6.8, 1.2, 60., 210., .3, 1., seed=8)
    for m in (34, 41, 46, 53): P(57., 'choir', m, 6., .8, 'm', 'u', att=1.6, rel=.7, seed=sd(), h=.8, v=.35)
    for t, d, v, p in [(57.7, 3., .7, -.5), (59.0, 3.6, 1., .4), (60.6, 2.6, .75, -.2), (61.6, 2.4, 1.1, .3)]: P(t, 'thunder', d, v, seed=int(t * 10), pan=p)
    r = np.random.default_rng(12); D = [118, 116, 113, 111, 109, 106, 104, 101, 99, 97, 94, 92]
    for t0 in np.sort(r.uniform(57.1, 62.7, 34)):                           # each diamond glitters as it goes by, always downwards
        i, k, p, v = int(r.integers(0, 7)), int(r.integers(2, 6)), r.uniform(-.9, .9), r.uniform(.35, 1.)
        for j in range(k): P(t0 + j * r.uniform(.055, .10), 'crystal', D[i + j], q(v * .8 ** j), r.uniform(1.6, 3.4), seed=1 + int(r.integers(0, 6)), pan=float(np.clip(p + j * .05, -1, 1)), v=.7)
    for m, t in ((82, 57.6), (89, 59.2), (85, 60.7)): P(t, 'glass', m, 2.2, .5, seed=m, v=.8)
    P(61.9, 'swell', 1.48, 1.1, seed=3, lo=120., hi=5000.); P(61.8, 'cluster', 34, 58, 1.6, .8, slide=20., voice='o', shape=((0, 0), (1.55, 1), (1.6, 0)), seed=14)
    # 63.5 out into the light, D flat major, wind in the face
    P(63.5, 'crash', 1.2, 6., seed=2); P(63.5, 'taiko', 1.1, 1.1, seed=2, n_pl=6); P(63.5, 'timp', 37, 1.1, seed=3); P(63.5, 'boom', .8, 36., seed=2); fan(63.5, (61, 65, 68, 73, 77, 80, 85), 1.6, 1.15); pad(63.5, 2.2, 37, 'M', 1., 'sc', 76, 6, .03, vow=('a', 'a'), bright=1.6)
    for i, (r_, k) in enumerate([(37, 'M'), (32, 'M'), (41, 'm'), (42, 'add'), (37, 'sus')]):
        t = 63.5 + 2.08 * i; v = (.85, .85, .8, .65, .45)[i]; pad(t, 2.2, r_, k, v * .85, 'sc', 72 - i, 6, .15, bright=1.4, vow=('e', 'a')); [P(t + x, 'timp', low(r_, 36), q(v * (.9 if not x else .5)), seed=2) for x in (0, .78, 1.56)]
        ost(t, .13, 16, arp(r_, k, 70, (0, 2, 1, 3, 2, 4, 3, 5, 4, 6, 5, 4, 3, 2, 1, 0)), v * .7, v * .55, d=.11, pan=.4)
    tune(63.5, .52, 61, 0, 1., 'brass', True, g=1.05); tune(63.5, .52, 73, 0, .8, 'strings', True, (0, 12)); P(63.5, 'breath', 9., 1., 500., 3800., .35, shape=((0, 1), (3, .6), (9, 0)), seed=6)
def saturn():                                                               # 74-97.5 the great wheel: harp, celesta, horns; then the rings themselves
    bar = 11.8 / 6; st = bar / 12
    for i, (r_, k) in enumerate([(33, 'M'), (30, 'm'), (26, 'lyd'), (23, 'm'), (25, 'M'), (30, 'm')]):
        t = 74 + bar * i; v = .5 + .06 * i
        for j, x in enumerate((0, 2, 4, 6, 5, 4, 3, 5, 7, 6, 4, 2)): P(t + j * st, 'pluck', arp(r_, k, 45, (x,))[0], q(v * (1.2 if j % 3 == 0 else .75)), 2.6, seed=1 + j % 5, pan=-.45); P(t + j * st, 'crystal', arp(r_, k, 81, (0, 2, 1, 3, 2, 4, 3, 5))[j % 8], q(v * (.75 if j % 3 == 0 else .4)), 1.8, seed=1 + j % 5, pan=.8 * np.sin(j * .52 + i))
        pad(t, bar * 1.06, r_, k, v * .85, 's', 68, 5, .35); P(t, 'timp', low(r_, 38), q(v), seed=1 + i % 5); P(t + bar * .75, 'timp', low(r_, 38), q(v * .5), seed=2)
        for j in (0, 3, 6, 9): P(t + j * st, 'spic', low(r_, 33), q(v), d=.3, seed=1 + j % 4)
    tune(74 + bar, bar / 4, 54, 1, .85, 'horn'); tune(74 + bar, bar / 4, 66, 1, .62, 'strings', octv=(0, 12))
    r = np.random.default_rng(8); u = np.sort(r.random(26)) ** .55
    for x in u: P(82.6 + 3.3 * x, 'crystal', int(r.integers(96, 118)), q(.2 + .6 * x), 1., seed=1 + int(x * 5), pan=r.uniform(-1, 1))      # the first grains
    # 85.8-88.6 down through the plane: harmony stops, only ice goes by
    P(85.75, 'rings', 2.95, 1.45, 1.15, seed=3); P(85.6, 'drone', 21, 3.4, 1.1, shape=((0, 0), (1.55, 1), (3.4, 0)), seed=3); P(85.5, 'cluster', 88, 98, 3.2, .8, shape=((0, 0), (1.68, 1), (1.72, .3), (3.2, 0)), slide=5., seed=33, g=.55); roll(85.9, 87.1, .2, .8, .7, 14, 26, .5); roll(87.32, 88.7, .8, .1, .6, 26, 9, .5)
    P(87.2, 'clank', 1.25, 1180., .9, seed=2); P(87.2, 'clank', 1.2, 2950., .5, seed=3); P(87.2, 'snare', 1.25, seed=3); P(87.2, 'boom', 1.1, 37., 3.6, seed=3); P(87.2, 'taiko', .8, 1.2, seed=4, n_pl=7); P(87.2, 'crash', .9, 2.5, seed=4); P(87.2, 'thunder', 2.4, .7, seed=9)
    # the far side: the same chord, but the floor has gone
    for i, (r_, k) in enumerate([(33, 'add'), (26, 'lyd'), (33, 'add')]): pad(88.5 + 2.9 * i, 3.4, r_, k, .55 - .07 * i, 'sc', 71, 6, .9, vow=('u', 'a'), h=.7, bass=i < 2)
    for t, m, d in [(89.4, 64, 1.1), (90.5, 69, .55), (91.05, 71, 2.2), (93.6, 69, .55), (94.15, 64, 2.4)]: P(t, 'brass', m, d, .5, att=.12, rel=.8, seed=sd(), h=.8, pan=.3)
    for t in 88.6 + 8 * r.random(20) ** 1.8: P(t, 'crystal', int(r.choice([93, 97, 100, 105, 109, 112])), q(r.uniform(.15, .5)), 3., seed=2, pan=r.uniform(-1, 1), v=.8)
STRIKES = [(104.70, .55), (105.10, .22), (105.55, .62), (105.95, .26), (106.40, .66), (106.85, .30), (108.40, 1.), (109.35, .70), (109.70, .20), (110.10, .84), (110.70, .88), (110.95, .18), (111.15, .22), (111.40, .28), (111.60, .24), (111.95, .70), (112.45, .60), (112.80, .26), (113.00, .20), (113.20, .24), (113.60, .64)]      # from objects/comet.js
def jupiter():                                                              # 97.5-117 clockwork: Io, Europa and Ganymede keep 4 : 2 : 1, and one turn of Io is one statement of the theme. Then twenty-one pieces of a comet are thrown into the works
    b = .6875; HR = [(26, 'm')] * 2 + [(26 + a, k) for a, k in HM[0]] + [(26, 'm'), (27, 'M')]; ch = lambda t: HR[max(0, min(7, int((t - 98.5) // 2.75)))]          # 98.5 is half a turn of Io before the arrival
    LY = ((98.5, b / 4, 62, 'wood', .55, .8, (0, 2, 4, 3, 5, 4, 2, 1)), (101.25, b / 2, 50, 'metal', .6, .85, (0, 2, 4, 3, 5, 4, 2, 1)), (104., b, 38, 'low', .8, 1., (0, 2, 4, 3, 5, 4, 2, 1))); r = np.random.default_rng(1994)
    for t0, step, base, kind, v0, v1, sh in LY:
        t, i = t0, 0
        while t < 115.0:
            r_, k = ch(t + .01); m = arp(r_, k, base, sh)[i % 8]; v = (v0 + (v1 - v0) * min(1, (t - t0) / 9)) * (1. if i % 4 == 0 else .72); w = (t - 104) / 11 * 2 * np.pi; hurt = t > 108; t_ = t; i += 1; t += step
            if 107.6 < t_ < 108.95: continue
            if hurt: m -= int(r.integers(0, 3)); t_ += r.uniform(0, .5) * step * .4; v *= .8                                          # afterwards the gears still turn, but teeth are missing and the axle is bent
            if hurt and r.random() < .36: continue
            if kind == 'wood': P(t_, 'mallet', m, q(v), seed=1 + i % 4, pan=.85 * np.sin(w)); P(t_, 'mallet', m + 12, q(v * .6), seed=1 + i % 4, pan=.85 * np.sin(w)); P(t_, 'tick', q(v * .5), 2600., seed=1 + i % 5, pan=.85 * np.sin(w))
            elif kind == 'metal': P(t_, 'mallet', m + 12, q(v * .8), 1., seed=1 + i % 4, pan=.8 * np.sin(w / 2 + 2), g=.8); P(t_, 'spic', m, q(v), d=.24, seed=1 + i % 4, pan=.8 * np.sin(w / 2 + 2)); P(t_, 'clank', q(v * .55), 930., .25, seed=1 + i % 4, pan=.8 * np.sin(w / 2 + 2))
            elif not hurt: P(t_, 'brass', m, .34, q(v), att=.015, rel=.16, growl=.15, nv=6, seed=1 + i); P(t_, 'taiko', 1.1, q(v * .8), seed=1 + i % 5, n_pl=4); P(t_, 'spic', m, q(v), d=.3, seed=1 + i % 4)
    # a string of pearls: twenty-one of them, one behind the other, on their way in
    for i in range(21): t = 101. + 3.6 * (i / 21) ** .9; m = octa(20 - i, 74); P(t, 'spic', m, q(.35 + .025 * i), d=.16, bright=1.5, seed=1 + i % 4, pan=.9 - .06 * i, g=1.1); P(t, 'strings', m, 104.6 - t, .22, trem=11., nv=2, att=.02, frm=m, bright=1.5, seed=60 + i, pan=.9 - .06 * i, g=.5)
    # 104 mass: no cymbal, no scream, only weight
    P(104., 'timp', 26, 1.25, 5., seed=1); P(104., 'timp', 38, 1.2, 4., seed=2); P(104., 'taiko', 1.7, 1.2, seed=2, n_pl=8); P(104., 'boom', 1.15, 29., 5., seed=1); P(104., 'gong', .7, 44., 9., seed=4); fan(104., (38, 45, 50, 57), 2.4, 1.15, growl=.12); troll(102.6, 103.85, 38, .15, .8)
    for i in range(2):
        t = 104 + 2.75 * i; r_, k = HM[0][i]; r_ += 26; P(t, 'organ', low(r_, 26), 2.8, 1., seed=sd(), full=.3); P(t, 'organ', low(r_, 26) + 12, 2.8, .8, seed=sd(), full=.3); pad(t, 2.8, r_, k, .55 + .06 * i, 'c' if i else 'b', 60, 4, .3, vow=('o', 'o')); P(t, 'strings', low(r_, 33), 2.8, .9, att=.05, seed=sd())
        if i: P(t, 'taiko', 1.6, 1., seed=1 + i, n_pl=6); P(t, 'timp', low(r_, 33), .9, seed=1 + i)
    tune(104., b, 50, 0, 1., 'brass', upto=4); tune(104., b, 62, 0, .7, 'horn', upto=4)                                                  # struck dumb on its highest note
    P(99.5, 'current', 38, 8.3, .95, mel=((0, 8), (2.2, 9), (3.3, 12), (4.5, 8), (7.25, 9)), shape=((0, 0), (4.4, .55), (8.3, 1)), seed=2, pan=.35)
    for i, (t, m) in enumerate(STRIKES):
        P(t, 'impact', round(.15 + m * (1.1 if m == 1 else .75), 3), q(.45 + .8 * m), seed=11 + i, pan=-.25 + .1 * (i % 6))
        if m > .5: P(t, 'taiko', 1.3, q(.5 + .6 * m), seed=1 + i % 5, n_pl=5); P(t, 'clank', q(.4 + .6 * m), 300. + 90 * (i % 4), 1.1, seed=1 + i, pan=.3 * (-1) ** i)
    # 108.4 the great one, out of nothing
    T = 108.4; P(T, 'boom', 1.25, 26., 6., seed=6); P(T, 'gong', 1.25, 37., 12., seed=5); P(T, 'gong', 1., 71., 7., seed=2); P(T, 'taiko', 1.7, 1.25, seed=5, n_pl=8); P(T, 'timp', 26, 1.25, 5., seed=4); P(T, 'thunder', 4.2, 1.1, seed=7); P(T, 'crash', 1., 2.2, seed=1); fan(T, (38, 39, 45, 51, 56, 57, 63), 1.1, 1.25, att=.008, growl=.35)
    for j, m in enumerate((62, 63, 68, 69, 74, 75)): P(T, 'choir', m, 5.6, 1.2, 'a', 'o', shape=((0, 0), (.02, 1), (1.2, .55), (5.6, .12)), rel=.6, nv=16, seed=80 + j, frm=m, pan=-.8 + .32 * j)
    P(T, 'cluster', 86, 98, 4.6, 1., slide=-13., shape=((0, 0), (.01, 1), (1., .5), (4.6, 0)), seed=21, g=.7); P(108.5, 'drone', 26, 8., 1., shape=((0, 0), (.4, 1), (5.5, .7), (8., 0)), seed=14)
    for t, m, d in [(109., 38, .5), (109.6, 39, .4), (110.1, 44, 1.5), (111.95, 39, .42), (112.45, 38, 1.1), (113.6, 37, 1.6)]: [P(t, 'brass', m + o, d, .95, att=.03, rel=.35, growl=.3, nv=6, frm=m + o + 1.2, seed=sd()) for o in (0, 12)]                       # the theme again, with its bones broken
    for i, t in enumerate((109.35, 110.7, 112.45)): P(t, 'cluster', 57 + 4 * i, 68 + 5 * i, 1.5, .8 - .1 * i, slide=(5., -6., 7.)[i], voice='a', shape=((0, 0), (.02, 1), (1.5, 0)), seed=44 + i)
    P(109.2, 'current', 38, 7.7, .6, mel=((0, 18), (1.2, 17), (2., 12), (4.4, 16), (5.8, 12)), shape=((0, 0), (1., 1), (4., .7), (7.7, 0)), seed=2, pan=.35)
    t, st = 115., b / 4
    while t < 117.6: P(t, 'mallet', 62 if int(t * 50) % 2 else 68, q(.7 - .2 * (t - 115)), seed=2, pan=.4); st *= 1.17; t += st                 # the escapement runs down
def proxima():                                                              # 114.9-138 a quiet star that is not safe; a flute for a world losing its air
    for m in (52, 53, 59, 64): P(114.9, 'choir', m, 3.4, .8, 'u', 'a', shape=((0, 0), (2.2, 1.), (3.4, .15)), rel=1.6, seed=sd(), h=.9)     # a red sun rises behind the planet
    P(116.8, 'drone', 28, 21., .75, seed=6); P(118.5, 'breath', 19.3, .75, 700., 4200., .17, 2.2, shape=((0, 0), (6, .35), (7.4, .35), (7.6, 1.), (10, .55), (15.0, .4), (15.3, .8), (19.3, 0)), seed=4)
    P(118.4, 'flute', ((71, 1.7), (72, .45), (71, 1.0), (None, .5), (64, 1.3), (65, .45), (71, 1.9)), .9, seed=1, v=.6); P(127.6, 'flute', ((76, 1.6), (77, .5), (76, .8), (71, 1.5), (None, .6), (70, 1.0), (69, .5), (64, 3.)), 1., .65, seed=2, v=.7)
    r = np.random.default_rng(21); t = 117.2
    while t < 137.6:
        k = 2.2 + 34 * np.exp(-(t - 126) / .9) * (t > 126) + 20 * np.exp(-(t - 133.6) / .7) * (t > 133.6); t += r.exponential(1 / k); P(t, 'tick', q(r.uniform(.25, 1.)), float(r.uniform(1700, 3600)), seed=1 + int(r.integers(0, 5)), pan=r.uniform(-.8, .8), g=1.3)   # radiation, counted
    for t, v, f in ((126., 1., 0), (133.6, .55, 3)):
        P(t, 'crash', q(v), 2.2, seed=3); P(t, 'boom', q(v * .8), 40., 2.4, seed=2); P(t, 'clank', q(v), 1480., .6, seed=3); P(t, 'cluster', 82 + f, 94 + f, 4., v, shape=((0, 0), (.012, 1), (.5, .45), (4., 0)), slide=-7., seed=20 + f, g=.9); P(t, 'scrape', 4.5, v * .8, 620. + 40 * f, seed=5 + f, g=.8); P(t, 'tear', 1.8, v * .7, 900., 5200., shape=((0, 1), (.4, .4), (1.8, 0)), seed=6 + f)
        for m in (64, 65, 71, 77): P(t, 'brass', m + f, .22, q(v * 1.1), att=.008, rel=.35, seed=sd(), g=.8)
    P(124.6, 'swell', 1.35, .6, seed=4, lo=900.)
def sun():                                                                  # 138-162 an organ is lit rank by rank; then the arches; then one of them lets go
    P(138., 'helio', 8.4, .9, shape=((0, 0), (6, .6), (8.3, 1.), (8.4, 0))); P(138., 'fire', 24., 1.1, shape=((0, 0), (8., .7), (13., .6), (23., 1.), (24., 0)), seed=2)
    for m, t, v in [(28, 138.2, .4), (40, 139.8, .5), (47, 141., .5), (52, 142.1, .6), (56, 143.1, .65), (59, 144., .7), (64, 144.8, .8), (68, 145.5, .85)]: P(t, 'organ', m, 146.22 - t, v, rel=.12, shape=((0, 0), (.4, .6), (146.2 - t, 1.)), seed=sd())
    for i in range(6): P(138.6 + 1.3 * i, 'cluster', 40 + 4 * i, 52 + 4 * i, 1.9, .4 + .08 * i, slide=7. * (-1) ** i, voice='str', seed=60 + i, g=.5)
    troll(143., 146.2, 40, .1, .9); P(142.4, 'swell', 3.75, 1., seed=9, curve_=2.4)
    P(146.5, 'boom', 1.1, 33., 5., seed=1); P(146.5, 'timp', 40, 1.2, 4., seed=1); P(146.5, 'gong', 1., 62., 9., seed=2); P(146.5, 'crash', 1., seed=3); P(146.5, 'taiko', 1.35, 1.1, seed=3, n_pl=6)
    for i, (t, d, r_) in enumerate([(146.5, 2.5, 28), (149., 2.5, 24)]):
        pad(t, d * 1.02, r_, 'M', 1., 'oc', 69, 6, .04, vow=('a', 'a')); P(t, 'strings', low(r_, 33), d, .9, att=.05, seed=sd()); P(t, 'timp', low(r_, 36), .9, seed=2)
        for a in range(2):                                                    # an arch: up one side, down the other
            for j in range(16): z = np.sin(np.pi * (j + .5) / 16); m = arp(r_, 'M', 52, (int(round(z * 10)),))[0]; t_ = t + a * 1.25 + j * .078; p = -.9 + 1.8 * j / 15; P(t_, 'spic', m, q(.6 + .4 * z), d=.14, seed=1 + j % 4, pan=p * (-1) ** a); P(t_, 'pluck', m + 12, q(.5 + .4 * z), seed=1 + j % 5, pan=p * (-1) ** a)
    # 138-141.7 warm light from the right, before there is anything to see; then the edge of it
    P(137.6, 'breath', 7.2, 1.1, 260., 2600., .8, 1.1, shape=((0, 0), (3.6, 1.), (4.6, .6), (7.2, 0)), seed=41, pan=.7); [P(138.2, 'strings', m, 3.5, .8, shape=((0, 0), (2.6, .5), (3.45, 1.), (3.5, .9)), rel=.12, seed=sd(), pan=.75) for m in (40, 47, 52, 56, 64)]; [P(138.6, 'brass', m, 3.08, .7, shape=((0, 0), (2.2, .3), (3.05, 1.), (3.08, .9)), rel=.08, nv=5, seed=sd(), pan=.65) for m in (40, 47, 52)]
    P(141.7, 'timp', 40, .85, 3.5, seed=3); P(141.7, 'gong', .5, 82., 7., seed=2); P(141.7, 'organ', 40, 2.4, .8, att=.02, rel=1., seed=sd()); P(141.7, 'organ', 28, 2.4, .8, att=.02, rel=1., seed=sd()); [P(141.7, 'strings', m, 2.6, .8, att=.03, shape=((0, 0), (.03, 1), (2.6, 0)), seed=sd(), pan=.4) for m in (52, 59, 64, 71, 76)]
    # 150.4 it lets go, and the shock runs over the whole face of the Sun, from the middle to both edges, ever wider
    P(150.4, 'tear', 1.3, 1.1, 2600., 240., seed=8); P(150.4, 'taiko', 1.2, 1.2, seed=2, n_pl=5); P(150.4, 'timp', 36, 1.2, 2., seed=2); P(150.4, 'crash', .8, 2.5, seed=4); P(150.4, 'clank', 1.1, 520., .8, seed=3, g=1.6); P(150.4, 'passby', 6.6, 1.25, 74., 1., 0., 1., seed=5, g=2.); P(150.4, 'passby', 6.6, 1.1, 68., -1., 0., 1., seed=6, g=2.)
    for i in range(26): a = 6.4 * (i / 26) ** 1.12; w = min(1., .12 + a / 6.4); r_ = 24 if a < 1.02 else (32, 28, 24, 32, 28)[int((a - 1.02) // 2.1)]; P(150.62 + a, 'timp', low(r_, 36) + (12, 7, 0)[i // 9], q(1.05 - .6 * a / 6.4), 1.3, seed=1 + i % 5, pan=float(w * (-1) ** i), g=.9); P(150.62 + a + .06, 'taiko', .7, q(.85 - .5 * a / 6.4), seed=1 + i % 5, n_pl=2, pan=float(-w * (-1) ** i))
    s = .2625; P(151.5, 'tear', 10.6, 1.15, 180., 5200., seed=4); P(151.5, 'boom', 1.2, 30., 5., seed=3); P(151.5, 'clank', 1., 390., 1., seed=2); P(151.5, 'taiko', 1.5, 1.2, seed=4, n_pl=8); P(151.5, 'crash', 1.1, 4., seed=2); P(150.6, 'swell', .84, .8, seed=5)
    for j, m in enumerate((32, 39, 44, 51)): P(151.5, 'brass', m + 12, 1.1, 1.2, att=.02, frm=m, growl=.3, nv=7, rel=.2, seed=sd(), pan=-.4 + .25 * j)
    for i, (r_, o) in enumerate([(32, 0), (28, 0), (24, 12), (32, 12), (28, 24)]):             # each chord a major third below the last, and each one higher
        t = 151.5 + 2.1 * i; v = .8 + .07 * i; pad(t, 2.13, r_, 'M', v, 'oc', 62 + 3.2 * i, 6, .05, vow=('a', 'a')); pad(t, 2.1, r_, 'M', v * .8, 'h', att=.03); P(t, 'strings', low(r_, 33), 2.1, .95, att=.04, seed=sd())
        ost(t, s / 2, 16, arp(r_, 'M', 52 + o // 2, (0, 1, 2, 3, 4, 5, 6, 7) if i % 2 else (0, 2, 1, 3, 2, 4, 3, 5)), v, v + .05, octv=(0, 12), pan=-.3)
        for m, b in [(0, 0), (2, 2), (7, 3), (14, 4), (12, 7)]: [P(t + b * s, 'brass', (56, 52, 60, 68, 64)[i] + m + o_, {0: 2, 2: 1, 7: 1, 14: 3, 12: 1}[m] * s, q(.85 + .07 * i), att=.04, rel=.3, nv=6, seed=sd(), g=.95 if not o_ else .55) for o_ in (0, 12)]
    drums(151.5, s, 5, {('t', 1.5): 'X..X..X.', ('t', .9): '.xx.xx.x', ('t', .6): 'oxoxoxxx'}, .75, 1.15, n=8); roll(159.4, 161.95, .3, 1.15, 1.3, 9, 20); P(158.2, 'swell', 3.75, 1.2, seed=2); P(151.5, 'helio', 10.4, 1., shape=((0, .5), (9, 1), (10.4, .8)), seed=2)
PLANETS = [('mercury', .2408, 164.3, 26), ('venus', .6152, 165.6, -24), ('earth', 1., 166.5, 18), ('mars', 1.8808, 167.8, -22), ('jupiter', 11.862, 170.6, -17), ('saturn', 29.457, 172.3, 16), ('uranus', 84.02, 174.2, -20), ('neptune', 164.8, 175.6, 22), ('pluto', 248., 177., -52)]      # years, when each passes the camera and on which side, from objects/planetary.js
NOTE = {n: 60 + round(-12 * np.log2(y)) % 12 for n, y, *_ in PLANETS}         # their years, raised by octaves until they can be heard, with Earth's as C: Db Ab C Db F Db G Ab Db. The Solar System is a major seventh chord with a raised fourth
def solar():                                                                # 162-183 wheels within wheels. Each planet joins as it goes by, one round of sixteen plucked notes to its year, and the years run faster the further out we are:
    Y = np.array(cues['years']); TY = 157 + .05 * np.arange(len(Y)); year = lambda t: float(np.interp(t, TY, Y)); when = lambda y: float(np.interp(y, Y, TY))          # so every wheel speeds up until it is a shimmer, while a larger, slower one has already begun underneath it
    HS = [(162., 37, 'add'), (164.3, 37, 'add'), (165.6, 32, 'M'), (166.5, 29, 'm'), (167.8, 34, 'm'), (169.2, 30, 'add'), (170.6, 37, 'M'), (172.3, 30, 'M'), (174.2, 27, 'M'), (175.6, 32, 'M'), (177., 37, 'add'), (180.4, 37, 'five'), (183., 37, 'five')]; hs = lambda t: [z for z in HS if z[0] <= t + .02][-1][1:]
    T = 162.; P(T, 'crash', 1.1, 7., seed=4); P(T, 'timp', 37, 1.2, 4., seed=3); P(T, 'boom', .9, 34.6, 5., seed=2); P(T, 'gong', .7, 69., 9., seed=1); P(T, 'taiko', 1.35, .9, seed=2, n_pl=6); fan(T, (49, 56, 61, 68, 73, 77, 80, 85), 1.8, 1.05, tail=.4); P(T, 'bronze', 61, .8, 6., seed=2)          # the first wide view there is
    WH = dict(mercury=('pizz', 85, .75), venus=('pluck', 80, .9), earth=('pizz', 73, .95), mars=('spic', 66, .8), jupiter=('brass', 49, .8), saturn=('pizz', 56, 1.1), uranus=('pluck', 61, 1.1), neptune=('pizz', 44, 1.25), pluto=('pizz', 32, 1.25)); RING = (0, 1, 2, 3, 4, 5, 6, 7, 8, 7, 6, 5, 4, 3, 2, 1)
    for z, (name, yr, t0, side) in enumerate(PLANETS):
        who, base, v = WH[name]; m = NOTE[name] + (36, 24, 24, 12, -12, -12, -12, -24, -24)[z]; big = name in ('jupiter', 'saturn', 'neptune')
        P(t0, 'bronze', m, q(.7 + .3 * big), 5., seed=1 + z, pan=side / 40, g=1.7); P(t0, 'pluck', m + 12, 1., 3., seed=1 + z % 5, pan=side / 40, g=2.4); P(t0, 'pizz', m + 12, .9, seed=1 + z % 5, pan=side / 40, g=1.6); P(t0, 'timp', low(hs(t0)[0], 36), q(.55 + .07 * z), 2.4, seed=1 + z % 5)          # it goes by
        for n in range(1, 400):
            t = when(year(t0) + n * yr / 16); d = when(year(t0) + (n + 1) * yr / 16) - t
            if t > 182.8 or d < .062: break
            r_, k = hs(t); a = arp(r_, k, base, RING)[n % 16]; x = min(1, (d - .055) / .07) * min(1., .55 + .15 * n) * min(1, max(0, (183.4 - t) / 3.4)) ** 1.4; pn = float(.9 * np.sin(2 * np.pi * n / 16 + side / 20)); vv = q(v * (1. if n % 4 == 0 else .72))
            if who == 'pizz': P(t, 'pizz', a, vv, seed=1 + n % 5, pan=pn, g=x * (2. if base < 60 else 2.6))
            elif who == 'pluck': P(t, 'pluck', a, vv, 1.6, seed=1 + n % 5, pan=pn, g=x * 2.6)
            elif who == 'spic': P(t, 'spic', a, vv, d=.13, seed=1 + n % 4, pan=pn, g=x * 1.7)
            else: P(t, 'brass', a, min(.16, d), vv, att=.012, rel=.12, nv=5, seed=1 + n % 6, pan=pn, g=x)
    for (t, r_, k), (t1, *_) in zip(HS, HS[1:]):
        u = max(0., 1 - max(0, t - 176.9) / 5); big = 170 < t < 176.5; pad(t, (t1 - t) * 1.06, r_, k, (.95 if t == 162 else .22 if t < 170 else .95) * u + .2, 'sc' if t == 162 or t > 176.5 else 's' if t < 170 else 'sco', 66 if t < 170 else 69, 6, .05 if t in (162., 170.6) else .18, vow=('o', 'a') if big or t == 162 else ('u', 'o'))
        if big: pad(t, t1 - t, r_, k if k != 'lyd' else 'M', .85, 'h', att=.04)
    LEAD = [(162., 73, .9), (162.9, 75, .5), (163.4, 80, .9), (164.3, 87, 1.3), (165.6, 84, .9), (166.5, 80, .65), (167.15, 84, .65), (167.8, 85, .9), (168.7, 77, .5), (169.2, 80, .8), (170., 82, .6), (170.6, 85, 1.1), (171.7, 84, .6), (172.3, 82, 1.2), (173.5, 80, .7), (174.2, 79, 1.), (175.2, 75, .4), (175.6, 80, 1.4), (177., 77, 1.5), (178.5, 75, .8), (179.3, 73, 2.2)]
    for j, (t, m, d) in enumerate(LEAD):                                      # over them one long tune that reaches a new world with every other note
        f = LEAD[j - 1][1] if j else None; v = 1. if t < 176 else .8 - .15 * (t - 176) / 3; P(t, 'strings', m, d * 1.04, q(v * (.75 if 164 < t < 170 else 1.)), att=min(.12, d * .25), rel=.4, bright=1.3, nv=16, frm=f, glide=.09, seed=sd(), pan=-.2); P(t, 'strings', m - 12, d * 1.04, q(v * .8), att=min(.12, d * .25), rel=.4, frm=f and f - 12, glide=.09, seed=sd(), pan=-.35)
        if t < 164 or 170 < t < 177: P(t, 'brass', m - 12, d * .98, q((.62 if t < 170 else 1.) * v), att=.05, rel=.3, nv=6, seed=sd(), pan=.3, h=.5)
        if 170.5 < t < 177: P(t, 'brass', m - (0 if m < 84 else 12), d * .98, 1., att=.03, rel=.3, nv=6, seed=sd(), pan=.05, g=.7)
    P(170.6, 'crash', 1., 5., seed=2); P(170.6, 'taiko', 1.5, 1.1, seed=4, n_pl=7); P(170.6, 'boom', .9, 36., 4., seed=3); troll(169.4, 170.5, 44, .2, .9); [P(t, 'taiko', 1.2, .8, seed=2, n_pl=5) for t in (172.3, 174.2, 175.6)]
    for i, t in enumerate((169., 171.4, 172.8, 173.6, 174.6, 175.9, 177.2)): P(t - 1., 'comet', 2., (92, 97, 89, 99, 94, 101, 90)[i], (1., .8, 1.1, .8, 1., .8, .9)[i], seed=3 + i, g=1.8)                                                       # comets, each loudest where it turns
    P(175.8, 'breath', 8.4, .9, 180., 1500., .22, 1., shape=((0, 0), (2.4, 1), (5., .8), (8.4, 0)), seed=31); P(176.6, 'drone', 25, 7.6, .9, shape=((0, 0), (2., 1), (5., .6), (7.6, 0)), seed=25)          # the bubble: the last wind of the Sun, leaning on what lies outside
def crossing():                                                             # 183-191 one star among the others; and then 8.6 light-years in six seconds
    P(182.9, 'solo', ((73, .7), (75, .6), (80, 1.7)), .7, 0., .08, shape=((0, .4), (1.3, 1.), (3.7, 0)), seed=13, h=.7, v=.7); P(183.2, 'strings', 97, 4., .22, shape=((0, 0), (1.4, 1), (4., .4)), nv=2, seed=14, v=.4)
    r = np.random.default_rng(86); sp = cues['speed']; t = 184.5; SC = [m for m in range(68, 104) if (m - 32) % 12 in (0, 2, 4, 7, 9, 11)]
    while t < 190.55: v = sp[int(t * 10)]; t += r.exponential(1 / (2.5 + 8.5 * v)); u = (t - 184.5) / 6; P(t - .22, 'streak', int(r.choice(SC)), float(r.choice([-1, 1]) * r.uniform(.5, 1.)), q(r.uniform(.4, .75) + .5 * u), round(float(r.uniform(.42, .62) - .16 * min(1, v / 4)), 2), seed=1 + int(r.integers(0, 7)))
    for i, (r_, k) in enumerate([(30, 'add'), (37, 'add'), (34, 'm'), (39, 'sus')]):
        t = 184.9 + 1.5 * i; v = .3 + .22 * i; d = 1.52 if i < 3 else 1.55; [P(t, 'strings', m, d, q(v), trem=(7., 9., 11., 14.)[i], att=.12, bright=1.2 + .15 * i, seed=sd(), pan=-.7 + .28 * j) for j, m in enumerate(vo(r_, k, 68 + 4 * i, 6))]; pad(t, d, r_, k, v, 'cb', 60 + 4 * i, 4, .3, vow=('u', 'a'))
        P(t, 'brass', low(r_, 44), d, q(v), shape=((0, 0), (d * .9, 1), (d, .6)), rel=.15, seed=sd()); P(t, 'brass', low(r_, 44) + 7, d, q(v), shape=((0, 0), (d * .9, 1), (d, .6)), rel=.15, seed=sd())
def sirius():                                                               # (191) cold white light with no floor under it; then two worlds the size of Earth and one instrument
    P(170.0, 'swell', .95, .8, seed=5, lo=2500., hi=12000.)
    P(171., 'crash', 1.1, 5., seed=5); P(171., 'crystal', 104, 1.2, 4., seed=2); P(171., 'crystal', 111, 1.1, 4., seed=3); P(171., 'bell', 92, 1., 7., seed=2); P(171., 'clank', .6, 2400., 1.2, seed=5); P(171., 'timp', 56, .7, seed=2); fan(171., (68, 72, 75, 80, 82, 87), 1.9, 1.2, att=.012, tail=.6)
    for m in (75, 80, 84, 87, 92): P(171., 'choir', m if m < 85 else m - 12, 1.9, 1., 'e', 'e', att=.03, rel=1., seed=sd()); P(171., 'strings', m, 2., 1., att=.03, bright=1.8, rel=.7, seed=sd())
    t = 173.5
    for m, d in [(80, 1.5), (82, .75), (87, .75), (94, 2.1), (92, .8), (87, 1.1), (85, .7), (87, 1.4)]: P(t, 'glass', m, d * 1.05, 1., att=min(.3, d * .4), seed=sd(), pan=-.45, v=.7); t += d
    t = 176.5
    for m, d in [(68, 1.5), (70, .75), (75, .75), (82, 2.1), (80, .8), (75, 1.8)]: P(t, 'glass', m, d * 1.05, .95, att=min(.3, d * .4), seed=sd(), pan=.5, v=.7); t += d                                      # Earth answers, the same tune an octave down
    # the dead star swings the Earth round itself, a lap in two and a half seconds: eight notes to the lap, the brightest when it passes in front
    th = lambda t: .62 + .30 * (t - 174) + 2 * np.pi / 2.5 * (max(0., t - 174.3) - (1 - np.exp(-1.5 * max(0., t - 174.3))) / 1.5)                        # its angle in show.js
    for k in range(-3, 28):
        t = solve(th, np.pi / 2 + k * np.pi / 4, 173.6, 184.); w = float(np.interp(t, (174., 174.9, 180., 182.4), (.2, 1., .9, .1))); near = .5 + .5 * np.cos(k * np.pi / 4)
        if t < 182.4: m = (99, 96, 92, 87, 84, 87, 92, 96)[k % 8]; pn = float(-.8 * np.sin(k * np.pi / 4)); P(t, 'pluck', m - 12, q(w * (.45 + .55 * near)), 1.6, seed=1 + k % 5, pan=pn, g=1.6); P(t, 'crystal', m, q(w * (.25 + .75 * near)), 1.8, seed=1 + k % 5, pan=pn, g=1.2); k % 8 == 0 and P(t, 'bell', 80, .5 * w, 5., seed=2, pan=0.)
def rigel():                                                                # 182.6-206 held breath; one flash; and then its echo, slice by slice, for twelve seconds
    bar = 24 / 14; s = bar / 16; t0 = 193.5 - 6 * bar
    P(182.8, 'drone', 24, 4., .7, shape=((0, 0), (2, 1), (4., 0)), seed=2)
    for b, (r_, k) in enumerate([(24, 'm'), (24, 'm'), (32, 'lyd'), (32, 'lyd'), (29, 'm'), (31, 'M')]):
        t = t0 + b * bar; v = .22 + .12 * b; ost(t, s, 16 if b < 5 else 14, arp(r_, k, 48, (0, 0, 1, 0, 0, 2, 0, 1)), v, v + .12, octv=(0, 12) if b > 2 else (0,), pan=-.4, bright=.7 + .1 * b); ost(t, s, 16 if b < 5 else 14, arp(r_, k, 60, (2, 1, 2, 2, 3, 2, 1, 2)), v * .7, v * .8, pan=.45, bright=.8)
        P(t, 'strings', low(r_, 36), bar * 1.02, q(v + .15), trem=12., att=.1, seed=sd()); P(t, 'brass', low(r_, 48), bar, q(v + .1), shape=((0, 0), (bar * .9, 1), (bar, .4)), rel=.1, seed=sd(), pan=.3); [P(t + x * s, 'timp', 36, q(v * a), 1.6, seed=2) for x, a in ((0, 1.), (3, .5), (6, .7))]
    P(190.6, 'swell', 2.6, 1.1, seed=4, lo=900.); troll(191.6, 193.15, 36, .2, .9, 16.)
    P(193.5, 'crash', 1.25, 5., seed=2); P(193.5, 'clank', 1.2, 1750., 1.1, seed=4); P(193.5, 'taiko', .8, 1.25, seed=5, n_pl=8); P(193.5, 'boom', 1., 42., 2.6, seed=2); P(193.5, 'blast', 2.4, .55, 16000., .22, 300., seed=6); P(193.5, 'snare', 1.2, seed=2); fan(193.5, (60, 67, 72, 75, 79, 84, 87), .5, 1.25, att=.008, tail=.7); [P(193.5, 'stab', m, 1.1, 'e', .3, seed=sd()) for m in (72, 79, 84)]
    # the figure, thrown out into the dust: each shell further away, slower, darker, on other instruments
    SL = [(193.62, .10, 72, 'brass', 1.1, .35), (194.55, .115, 70, 'brass', .9, .6), (195.6, .13, 63, 'horn', .95, .8), (196.8, .15, 67, 'choir', .85, .9), (198.1, .175, 72, 'spic', .8, .9), (199.55, .20, 68, 'mallet', .8, 1.), (201.1, .235, 65, 'pluck', .85, 1.), (202.8, .27, 67, 'glass', .7, 1.), (204.5, .30, 72, 'piano', .5, 1.)]
    for i, (t, st, r_, who, v, h) in enumerate(SL):
        k = 'M' if i % 4 in (1, 2) else 'five'; p = .75 * (-1) ** i; dd = (SL[i + 1][0] - t) if i < 8 else 1.1
        for j, m in enumerate((0, 2, 7, 14, 12)):
            d = st if j < 3 else st * (3 if j == 3 else 2); t_ = t + (0, 1, 2, 3, 6)[j] * st; vv = q(v * (1.1 if j == 3 else .85))
            if who in ('brass', 'horn'): [P(t_, 'brass', r_ + m + o, d, vv, att=.012, rel=.3, nv=6, seed=sd(), pan=p, h=h, v=h * .3, g=1. if not o else .6) for o in ((0, 12) if i == 0 else (0,))]
            elif who == 'choir': P(t_, 'choir', r_ + m, d * 1.1, vv, 'a', 'a', att=.03, rel=.5, seed=sd(), pan=p, h=h, v=.4)
            elif who == 'spic': [P(t_, 'spic', r_ + m + o, vv, d=.2, seed=1 + j % 4, pan=p, h=h, v=.4) for o in (0, 12)]
            elif who == 'glass': P(t_, 'glass', r_ + m + 12, d * 1.1, vv, att=.06, seed=sd(), pan=p)
            else: P(t_, who, r_ + m + 12 * (who == 'mallet'), vv, seed=1 + j % 5, pan=p, h=h, v=.7)
        for j, m in enumerate(vo(low(r_, 36), 'five', 70 - i, 3)): P(t, 'strings', m, dd * 1.4, q(.7 - .055 * i), shape=((0, 0), (.10, 1), (dd, .35), (dd * 1.4, 0)), rel=.1, bright=1.3 - .1 * i, seed=sd(), pan=p * .8, h=h)
        P(t, 'swell', .5, .3, seed=1 + i % 5, lo=1500., hi=6000., pan=p); P(t, 'timp', low(r_, 36), q(.8 - .08 * i), seed=1 + i % 5, h=h, pan=p * .4)
def betelgeuse():                                                           # 206-227.2 boiling; a companion grinding through it; then the light goes out
    P(206., 'boil', 20., 1.1, 12., 42., shape=((0, 0), (5, .6), (15, 1.), (19.5, 1.1), (20., 0)), seed=3); P(206., 'drone', 28, 11.5, 1., seed=4)
    for i, (r_, k) in enumerate([(28, 'm'), (28, 'm'), (27, 'M'), (26, 'five'), (23, 'M')]):
        t = 206.2 + 2.15 * i; v = .45 + .09 * i; [P(t, 'brass', m, 2.1, q(v), shape=((0, 0), (1.3, 1), (2.1, .4)), growl=.25, nv=6, rel=.3, seed=sd()) for m in (r_ + 12, r_ + 19 - (k == 'dim'))]; pad(t, 2.2, r_, k, v, 's', 58, 4, .4, bright=.6); P(t, 'timp', r_ + 12, q(v), 3., seed=1 + i)
    troll(214.6, 216.85, 28 + 12, .1, .8, 11.); P(215.2, 'swell', 1.7, .8, seed=5, lo=90., hi=2200.)
    P(217., 'taiko', 1.6, 1.2, seed=1, n_pl=8); P(217., 'gong', 1.1, 40., 11., seed=3); P(217., 'boom', 1., 30., 5., seed=5); P(217., 'timp', 28 + 12, 1.1, 4., seed=4); P(217., 'braam', 28, 1.4, .9, seed=2); s = .55
    for b, (r_, k) in enumerate(zip((28, 27, 26, 25, 24, 23, 22, 23), ('m', 'M', 'five', 'dim', 'lyd', 'M', 'dim', 'M'))):              # a bass that can only sink, under a tune that will not
        t = 217 + 1.1 * b; v = .8 + .05 * b; [P(t, 'brass', r_ + 12 + o, 1.12, q(v), att=.05, growl=.2, nv=7, seed=sd()) for o in (0, 12)]; P(t, 'organ', r_, 1.12, q(v), seed=sd(), full=.4); P(t, 'taiko', 1.4, q(v), seed=1 + b % 5, n_pl=5)
        for j, m in enumerate(vo(28 if k != 'M' else 23, 'm' if k != 'M' else 'M', 62 + b * 1.4, 4)): P(t, 'strings', m, 1.12, q(.6 + .05 * b), trem=11., att=.05, rel=.15, seed=sd(), pan=.5 - .3 * j); P(t, 'choir', m, 1.12, q(.5 + .07 * b), 'o', 'a', att=.12, rel=.3, seed=sd())
    tune(217., s, 52, 1, 1., 'brass', upto=8)
    t, i, st = 212.5, 0, .19                                                 # the companion: a small hard star going round, 13.7 seconds a turn, faster in its own voice as it digs in
    while t < 225.55:
        c = i // 6; m = octa(c * .55 + (0, 2, 1, 3, 2, 4)[i % 6], 73); w = 1. + (t - 219) * .46; v = .35 + .75 * (t - 212.5) / 13; P(t, 'brass', int(m), st * .9, q(v), att=.01, rel=.08, nv=2, growl=.3, seed=1 + i % 9, pan=.85 * np.cos(w), g=.62); P(t, 'spic', int(m) - 12, q(v), d=.1, bright=1.4, seed=1 + i % 4, pan=.85 * np.cos(w)); t += st; st = max(.085, st * .991); i += 1
    P(213.5, 'scrape', 11.9, .9, 190., seed=8); 
    for t in (219.6, 221.5, 223.0, 224.1, 224.8, 225.25, 225.5): P(t, 'boom', .9, 44., 1.2, seed=2); P(t + .16, 'boom', .6, 40., 1.2, seed=3)
    P(222.8, 'cluster', 60, 80, 2.95, 1., slide=9., voice='a', shape=((0, 0), (2.85, 1), (2.95, 0)), seed=31); P(222.9, 'swell', 2.85, .9, seed=7)
    P(225.75, 'cluster', 40, 76, 1.0, .8, slide=-40., shape=((0, 1), (.25, .5), (1., 0)), seed=35, h=.1, v=0.)                       # 225.8 everything goes out
def supernova():                                                            # 227.3
    T = 227.3; P(T, 'blast', 9.5, 1.25, 17000., 1.5, 80., seed=1); P(T, 'boom', 1.25, 25., 6., seed=2); [P(T, 'taiko', z, 1.25, seed=k, n_pl=8) for k, z in ((1, 1.7), (2, 1.2), (3, .7))]; P(T, 'crash', 1.25, 7., seed=2); P(T, 'crash', 1.1, 5., seed=4, pan=-.5); P(T, 'gong', 1.25, 47., 12., seed=2); P(T, 'gong', 1.1, 83., 9., seed=4); P(T, 'clank', 1.25, 240., 1.6, seed=3); P(T, 'tear', 3., 1., 300., 7000., shape=((0, 1), (3., 0)), seed=9)
    P(T, 'braam', 28, 3.4, 1.25, seed=3, bend=-1.); P(T, 'braam', 35, 2.8, 1., seed=2, g=.6)
    for m in (28, 40, 41, 47, 52, 53, 59, 64): P(T, 'organ', m, 1.9, 1.2, att=.01, rel=.8, seed=sd())
    for m in (64, 65, 71, 76, 77, 83): P(T, 'choir', m, 1.7, 1.25, 'a', 'a', att=.02, rel=.7, nv=18, seed=sd(), pan=.12 * (m - 74))
    fan(T, (52, 53, 59, 64, 65, 71, 76, 77), 1.8, 1.25, att=.008, growl=.3); P(T, 'cluster', 70, 94, 2.6, 1.2, slide=10., shape=((0, 1), (1.8, .7), (2.6, 0)), count=22, seed=40)
    pad(228.9, 3.6, 28, 'M', 1.1, 'sco', 68, 7, sh=((0, 0), (.7, 1), (2., .8), (3.6, 0)), vow=('a', 'a')); [P(228.9, 'brass', m, 3.4, 1.1, shape=((0, 0), (.6, 1), (2., .7), (3.4, 0)), rel=.2, nv=7, seed=sd()) for m in (40, 47, 52, 56, 59, 64, 68, 71)]          # inside the roar, a pure major chord: it is also beautiful
    [P(T + x, 'taiko', 1.6, q(1.1 - .16 * x), seed=1 + i, n_pl=6) for i, x in enumerate((.9, 1.55, 2.1, 2.9, 3.5))]
def neutron():                                                              # 231.5-249 eight powers of ten straight down, and at the bottom a machine
    BEAMS = [x - LATE for x in cues['beams']][:13]; BEAT = (BEAMS[-1] - BEAMS[0]) / 12; OFF[0] += BEAMS[0] - 237                # when a beam passes the camera, measured in the film: about every .6 s
    P(231.4, 'cluster', 64, 92, 5.45, 1.1, slide=-44., shape=((0, 0), (.8, .8), (5.3, 1), (5.45, 0)), count=24, seed=50); P(231.6, 'breath', 5.25, 1.25, 260., 5200., .6, shape=((0, 0), (5.15, 1), (5.25, 0)), seed=9); P(233.4, 'swell', 3.45, 1.15, seed=6, curve_=2.2); P(232., 'scrape', 4.9, .9, 480., seed=4)
    for m, f in ((88, 40), (83, 35), (76, 28)): P(231.8, 'solo', tuple((m + (f - m) * (j / 40) ** 1.25, 5. / 41) for j in range(41)), 1., .0, .10, seed=m, g=.8)
    t, st = 231.7, .42
    while t < 236.8: P(t, 'taiko', .9, q(.5 + .13 * (t - 231.7)), seed=1 + int(t * 9) % 5, n_pl=3, pan=.5 * np.sin(t * 5)); P(t, 'tick', q(.6 + .1 * (t - 231.7)), 1500. + 260 * (t - 231.7), seed=1 + int(t * 9) % 5, g=1.4); st = max(BEAT / 8, st * .93); t += st
    OFF[0] -= BEAMS[0] - 237
    for i, t in enumerate(BEAMS):
        z = i % 2; w = i // 4; v = min(1.25, .95 + .1 * w)
        P(t, 'pulsar', v, z, seed=1 + i % 3); P(t - BEAT / 2, 'beam', BEAT, .8 + .15 * w, 6500. if z else 5200., seed=1 + i % 4); P(t, 'boom', .9, 41. if z else 34.6, .55, seed=1 + i % 3, g=.7); P(t, 'taiko', 1.1, q(v * .8), seed=1 + i % 5, n_pl=2)
        r_ = 36 if z else 30                                                 # F sharp and C: as far apart as two notes can be
        if i < 12:
            for j in range(4): P(t + j * BEAT / 4, 'clank', q((.55 if j else .8) + .1 * w), 1240. if j != 2 else 930., .16, seed=1 + j, pan=-.6 + .4 * j); P(t + j * BEAT / 4, 'spic', r_ + 12 + (0, 0, 1, 0)[j], q(.8 + .1 * w), d=.10, bright=1.4, seed=1 + j, pan=-.3); P(t + j * BEAT / 4, 'tick', .9, 3100., seed=1 + j, pan=.6 - .4 * j)
            if w >= 1: P(t + BEAT / 2, 'brass', r_ + 12, .13, 1.1, att=.008, rel=.08, growl=.35, seed=1 + i); P(t + BEAT / 2, 'brass', r_ + 13, .13, 1., att=.008, rel=.08, growl=.35, seed=2 + i); P(t + BEAT / 2, 'snare', .9, seed=1 + i % 5)
            if w >= 2: [P(t, 'stab', m, 1.1, 'a', .16, seed=sd()) for m in (66, 67, 72)]; [P(t + j * BEAT / 8, 'snare', q(.35 + .08 * j), seed=1 + j % 5, g=.8) for j in range(8)]
    for m, t in ((90, 236.95), (91, 239.4), (96, 241.7)): P(t, 'strings', m, BEAMS[-1] - .08 - t, .8, trem=4 / BEAT, bright=1.8, shape=((0, 0), (.4, .7), (BEAMS[-1] - .18 - t, 1.)), rel=.05, seed=sd(), g=.8)                         # the whine of the thing
    T = BEAMS[-1]; P(T, 'boom', 1.2, 30., 4., seed=4); P(T, 'crash', 1.1, 3., seed=1); P(T, 'clank', 1.2, 330., 1.4, seed=1); fan(T, (42, 43, 48, 54, 55, 60), .5, 1.2, att=.008, growl=.3)
    P(T + .1, 'cluster', 34, 58, 4.6, 1., slide=34., shape=((0, .3), (1.6, 1), (4.6, 0)), count=20, seed=55); P(T, 'breath', 5., 1.1, 300., 4200., .5, shape=((0, .4), (1.4, 1), (5., 0)), seed=11)                                 # flung out
def vycma():                                                                # 248-268 the largest and the most tired: a funeral for something still burning
    P(247.6, 'drone', 29, 8.4, .95, seed=18); P(249., 'boil', 17., .5, 3., 30., seed=9)
    for i, t in enumerate((251., 253.5)): P(t, 'timp', 41 - 12, q(.5 + .15 * i), 4., seed=1 + i); P(t, 'taiko', 1.7, q(.45 + .15 * i), seed=2, n_pl=5); [P(t, 'brass', m, 2.2, .55 + .1 * i, shape=((0, 0), (.9, 1), (2.2, .1)), rel=.3, nv=7, seed=sd()) for m in (29, 36, 41)]
    P(248.6, 'groan', 7., 29, 1.6, ((0, 0), (3.2, -.6), (7., .9)), 215., ((0, 0), (2.4, .7), (4.9, 1.), (6.6, .9), (7., 0)), seed=3, pan=-.35); P(250.1, 'groan', 5.6, 36, 1.12, ((0, 0), (5.6, -1.2)), 322., ((0, 0), (1.6, .8), (4., 1.), (5.6, 0)), seed=8, pan=.45)      # everything else here lies below 180 hertz, and a laptop has nothing there: steel under a bow,
    for i, t in enumerate((249.6, 252.3)): P(t, 'breath', 2.9, 1.3 + .2 * i, 210., 620., .17, 1.2, ((0, 0), (1.25, 1), (1.7, .55), (2.9, 0)), seed=21 + i)          # and it breathes
    P(253.8, 'swell', 2., .7, seed=2, lo=60., hi=900.)
    for i, (r_, k) in enumerate([(29, 'm'), (25, 'M'), (34, 'm'), (24, 'M')]):
        t = 256 + 2.5 * i; r_ = low(r_, 24); v = 1.1 - .06 * i
        P(t, 'taiko', 1.8, q(v * 1.1), seed=2 + i % 3, n_pl=8); P(t, 'timp', low(r_, 29), q(v), 4.5, seed=1 + i); P(t, 'gong', q(v * (.9 if i == 0 else .5)), 38., 10., seed=2 + i % 3); P(t, 'boom', q(v), 27., 5.5, seed=2)
        [P(t, 'brass', m, 2.35, q(v), frm=m + .9, att=.05, shape=((0, 0), (.05, 1), (.6, .72), (1.7, .30), (2.35, .12)), rel=.3, nv=8, growl=.12, seed=sd(), pan=-.3 + .12 * j) for j, m in enumerate([low(r_, 29), low(r_, 29) + 7, low(r_, 29) + 12] + vo(r_, k, 52, 3))]
        [P(t, 'choir', m, 2.4, q(v * .9), 'o', 'o', shape=((0, 0), (.10, 1), (.9, .7), (2.4, .15)), rel=.3, nv=18, seed=sd(), g=1.1) for m in vo(r_, k, 53, 3) + [low(r_, 36)]]; P(t, 'strings', low(r_, 29), 2.5, 1., att=.06, bright=.5, seed=sd()); P(t + 1.3, 'breath', 1.2, 1., 120., 700., .8, seed=20 + i)
        P(t + 1.875, 'taiko', 1.5, .55, seed=3, n_pl=4); P(t + 2.19, 'taiko', 1.5, .45, seed=4, n_pl=4)
    tune(256., .625, 41, 1, 1.1, 'brass', octv=(0, 12), g=1.1); tune(256., .625, 53, 1, .8, 'strings')
def m87():                                                                  # 266-298 one thread wound round nothing. The turns get closer and quicker, the clock gets slower; then no floor
    def thread(t0, t1, c, A, turns, v, low_, pan, g):
        N = []; T = 0; n = 0
        while T < t1 - t0 - .05: u = T / (t1 - t0); d = .30 * (1 - u) ** 1.1 + .055; w = turns * u ** 1.7 * 2 * np.pi; N.append((int(octa(round(8 + A * (1 - u) ** .8 * np.sin(w)), c - 12)), d)); T += d; n += 1
        P(t0, 'solo', tuple(N), v, low_, .03, seed=int(c), pan=pan, g=g)
    thread(266.2, 282.45, 61, 9, 13, 1., 1., -.3, 1.1); thread(270.2, 282.45, 73, 9, 15, .9, 0., .4, .9); thread(274.4, 282.45, 85, 8, 13, .9, 0., 0., .7)
    t, d = 266.2, .125
    while t < 297: P(t, 'tick', q(max(.45, .9 - (t - 266) * .014)), 1900. - 14 * (t - 266), seed=1 + int(t * 7) % 5, pan=.5 * (-1) ** int(t * 3), g=1.6); t += d; d *= 1.068 if d < 2.2 else 1.
    P(266., 'drone', 25, 17., .9, seed=11); P(271., 'cluster', 49, 61, 11.4, .8, voice='u', shape=((0, 0), (5, .3), (11.3, 1.), (11.4, 0)), seed=30); P(276., 'whisper', 6.4, .9, shape=((0, 0), (6.3, 1), (6.4, 0)), seed=2)
    for i, t in enumerate((268.6, 271.6, 274.4, 277., 279.4, 281.4)): P(t, 'brass', 25 + 12, 2., q(.4 + .08 * i), shape=((0, 0), (1., 1), (2., 0)), growl=.25, nv=6, seed=sd()); P(t + .5, 'brass', 26 + 12, 1.7, q(.35 + .08 * i), shape=((0, 0), (.9, 1), (1.7, 0)), nv=6, seed=sd())
    P(278.4, 'swell', 4.05, 1.2, seed=8, curve_=4.)
    # 283 not a blow from outside but the floor giving way
    T = 283.; P(T, 'boom', 1.25, 23., 7., seed=5, v=.3); P(T, 'pulsar', 1.1, 0, seed=2); P(T, 'braam', 25, 5.5, 1.1, seed=4, bend=-5.); P(T, 'gong', 1.1, 33., 13., seed=3); P(T, 'cluster', 37, 61, 7., 1.2, voice='a', count=22, shape=((0, 0), (.012, 1), (1.6, .6), (7, 0)), slide=-14., seed=31); P(T, 'cluster', 78, 98, 5., .8, shape=((0, 0), (.012, 1), (.7, .3), (5, 0)), slide=-3., seed=32, g=.7)
    [P(T, 'organ', m, 3.4, .9, att=.01, rel=2.4, seed=sd()) for m in (25, 37, 38, 44, 50)]; P(284., 'drone', 25, 21., 1.1, shape=((0, 0), (2, 1), (16, .8), (21, 0)), seed=12)
    P(284.6, 'whisper', 12.6, 1.1, 9, shape=((0, 0), (3, 1), (10, .8), (12.6, 0)), seed=3)
    for i, (t, r_) in enumerate(((287.6, 26), (292.4, 24))): P(t, 'boom', .9 - .1 * i, 28., 5., seed=3, v=.25); P(t, 'gong', .5, 36., 10., seed=1 + i); P(t, 'braam', r_, 4.4, .65, seed=2 + i, bend=-1.5, h=.6); P(t + .6, 'cluster', 50 + 3 * i, 62 + 4 * i, 4.4, .7, voice='o' if i else 'u', slide=(-1) ** i * 4., seed=34 + i); P(t + 1.4, 'scrape', 4.2, .75, 230. + 70 * i, seed=53 + i); P(t + 1., 'cluster', 80 + i, 92 + i, 3.6, .5, slide=-9. + 12 * i, seed=44 + i, g=.7)
def ton618():                                                               # 297-332 a march whose steps are the orbits of two black holes: they shorten as (time left) to the 3/8, then space rings
    TC = 323.5; at = [x - LATE for x in cues['orbit'] if x - LATE < TC - .15]; at = [t for t in (304.9, 306.4, 307.8) if t < at[0] - .6] + at; when = lambda n: (at + [TC])[n]      # every step is a quarter turn of the smaller hole round the greater, as the film shows it
    for i, (m, t, d) in enumerate([(37, 297.4, 1.6), (38, 299., .8), (37, 299.8, 1.6), (36, 301.4, .8), (37, 302.2, 2.6)]): [P(t, 'brass', m + o, d, .7 + .04 * i, att=.1, rel=.3, nv=7, growl=.15, seed=sd()) for o in (0, -12)]; P(t, 'timp', m, .7, 3.5, seed=1 + i); P(t, 'choir', m + 12, d, .6, 'o', 'o', att=.15, seed=sd())
    N = len(at) - 1; nth = lambda t: next(n for n in range(N + 1) if at[n] > t); J, I2, I3 = nth(312.95), nth(317.2), nth(320.6)
    for n in range(N + 1):
        t = when(n); d = when(n + 1) - t; u = n / N; v = .6 + .6 * u; r_ = 25 + 3 * (t > 309.5) + 3 * (n >= J) + 3 * (n >= I2) + 3 * (n >= I3); x = (0, 1, 0, -1, 0, 1, 3, 1)[n % 8]; sub = 8 if d > 1.05 else 6 if d > .72 else 4 if d > .42 else 2 if d > .2 else 1
        P(t, 'taiko', 1.4, q(v * 1.05), seed=1 + n % 5, n_pl=6 if d > .3 else 3); P(t, 'timp', low(r_ + x, 33), q(v), 1.8, seed=1 + n % 5); [P(t, 'brass', r_ + 12 + x + o, d * .8, q(v), att=.02, rel=.12, growl=.25, nv=6, seed=sd(), g=1. if not o else .7) for o in (0, 12)]
        if t < 309.5: [P(t, 'brass', r_ + o + x, d * .7, q(v * .7), att=.03, rel=.15, growl=.3, nv=4, seed=90 + n, g=1.3) for o in (24, 36)]                          # the same two octaves up, where a small speaker can still say it
        if t > 309.5: P(t, 'strings', r_ + 24 + x, d * .9, q(v), att=.02, rel=.1, seed=sd())
        for j in range(sub):
            tj = t + d * j / sub; P(tj, 'spic', r_ + 24 + (0, 0, 1, 0)[j % 4], q(v * (.9 if j == 0 else .65)), d=min(.16, d / sub), seed=1 + j, pan=-.3); P(tj, 'spic', r_ + 36 + (0, 0, 1, 0)[j % 4], q(v * (.8 if j == 0 else .55)), d=min(.16, d / sub), seed=1 + j, pan=.35)
            if j % 2 and n > 2: P(tj, 'snare', q(v * .7), seed=1 + j)
        if n >= J: [P(t, 'stab', m, q(v * .9), 'a' if n >= I2 else 'o', min(.24, d * .6), seed=sd()) for m in (r_ + 36, r_ + 37, r_ + 43)]
    for i, (t, m, d) in enumerate(((302.6, 25, 2.6), (304.9, 24, 1.7), (306.4, 25, 1.6), (307.8, 27, 2.0), (309.3, 28, 2.4))): P(t, 'groan', d, m, (.84, 1.20, 1.40, 1.48, 1.1)[i], ((0, 0), (d, -.8 if i % 2 else .7)), (208., 220., 233., 262., 277.)[i], ((0, 0), (.10, .8), (d * .55, 1.), (d, 0)), seed=5 + i, pan=(-1) ** i * .4); P(t, 'cluster', 53 + i, 59 + i, d * .95, (.52 + .06 * i), slide=-1.5, voice='o', shape=((0, 0), (d * .4, 1), (d * .95, 0)), count=10, seed=80 + i, pan=(-1) ** i * -.3)      # the march begins under a laptop's hearing; so the plate it is struck on answers, step by step, until the strings are there
                                                                             # 313: the jets light, two columns, one up and one down
    P(313., 'boom', 1.1, 31., 5., seed=2); P(313., 'taiko', 1.5, 1.2, seed=3, n_pl=7); P(313., 'crash', 1., 5., seed=3); P(313., 'gong', .9, 52., 9., seed=4); P(313., 'timp', 37, 1.1, 4., seed=2); fan(313., (43, 50, 55, 62, 67, 74), 2.2, 1.15, att=.012)
    for m in (31, 43, 50, 55, 62, 67): P(313., 'organ', m, 3.0, 1., att=.02, rel=.6, seed=sd())
    for j in range(22): P(313. + j * .075, 'brass', 43 + int(round(j * 1.9)) - (43 + int(round(j * 1.9)) - 43) % 12 + min((0, 2, 4, 7, 9, 11, 12), key=lambda z: abs(z - (int(round(j * 1.9)) % 12))), .09, q(1.05 - .02 * j), att=.01, rel=.1, seed=1 + j, pan=.9, g=.6); P(313. + j * .075, 'spic', max(24, 91 - int(round(j * 2.6))), q(1. - .02 * j), d=.1, bright=1.4, seed=1 + j % 4, pan=-.9)
    P(311.6, 'swell', 1.35, .9, seed=4)
    for i, (n0, n1) in enumerate(((J, I2), (I2, I3), (I3, N))): a, b = when(n0), min(when(n1), 323.1); r_ = 31 + 3 * i; pad(a, b - a, r_, 'M', .8 + .1 * i, 'oc', 66 + 3 * i, 6, .12, vow=('a', 'a')); P(a, 'braam', low(r_, 25), 3., .9, seed=1 + i)
    P(305., 'chirp', 18.5, 110., 1.2, seed=1); P(311., 'chirp', 12.5, 220., .55, .7, seed=2); P(320.6, 'swell', 2.6, 1.1, seed=3); P(319., 'cluster', 60, 84, 4.2, 1., voice='a', slide=14., shape=((0, 0), (4.1, 1), (4.2, 0)), seed=71)
    # 323.5 they are one
    P(TC, 'ringdown', 5.2, 138.59, 1.35, 1.25, seed=1); P(TC, 'ringdown', 4.2, 415.3, .8, .5, seed=2); P(TC, 'boom', 1.25, 27., 5., seed=2); P(TC, 'blast', 3., .8, 16000., .3, 70., seed=5); P(TC, 'taiko', 1.7, 1.25, seed=2, n_pl=8); P(TC, 'crash', 1.25, 3.5, seed=2); P(TC, 'gong', 1.1, 69.3, 8., seed=2); P(TC, 'clank', 1.2, 560., 1.8, seed=4)
    fan(TC, (49, 56, 61, 68, 73, 80), .8, 1.25, att=.008); [P(TC, 'organ', m, .9, 1.2, att=.006, rel=.5, seed=sd()) for m in (25, 37, 49, 56, 61, 68)]; [P(TC, 'choir', m, .9, 1.25, 'a', 'a', att=.015, rel=1.2, nv=18, seed=sd()) for m in (61, 68, 73, 80)]
    for i, x in enumerate(np.cumsum([.12, .125, .13, .14, .15, .165])): P(TC + x, 'taiko', 1.2, q(1.05 * np.exp(-x / 1.4)), seed=1 + i % 5, n_pl=2, pan=.6 * (-1) ** i, g=.8)                      # space shuddering; the rest of it is in what remains
    # .9 s later the desk cuts everything (CUT, below). None of it was light: a black hole in the dark, and this one note. The orchestra is not let in again before 350
    P(TC, 'remains', 6.6, 34.65, .42, 2.7, seed=1, h=0., v=0.)
    P(329.7, 'glass', 85, 4.2, .4, att=1.2, seed=3); P(330.1, 'strings', 92, 4.6, .22, shape=((0, 0), (1.8, 1), (4.6, 0)), nv=4, seed=73, v=.4)
SPARKS = [346 + .78125 * x for x in (-2, 0, 2, 4, 6, 8, 9.5, 11, 13, 14.5, 16.5, 19)]      # when the stars come on: in the show these can be lit on the same seconds
def orion():                                                                # 331-371 birth. G flat, warm, room to breathe; every new star adds its note to one chord
    for i, (r_, k, d) in enumerate([(30, 'add', 5.4), (23, 'lyd', 5.0), (25, 'sus', 5.0)]): t = (331.4, 336.2, 341.)[i]; pad(t, d, r_, k, .42 + .06 * i, 'sc', 60 + 2 * i, 5, 1.8, vow=('m', 'u'), h=.6)
    P(332., 'breath', 14., .35, 200., 900., .15, .8, seed=12); [P(341. + j * .39, 'pluck', m, q(.25 + .02 * j), seed=1 + j % 5, pan=-.5 + j * .08) for j, m in enumerate(arp(25, 'sus', 49, (0, 2, 4, 5, 7, 5, 4, 5, 6, 7, 8, 7)))]
    bt = .78125; PR = [(30, 'add'), (32, 'M'), (27, 'm9'), (23, 'lyd'), (30, 'add'), (25, 'add'), (23, 'lyd'), (28, 'lyd')]
    P(346., 'bell', 78, .7, 7., seed=2); P(346., 'piano', 42, .7, seed=1); P(346., 'piano', 54, .5, seed=2); P(346., 'pluck', 66, .9, 3., seed=2); P(346., 'timp', 42, .35, seed=2)
    for b, (r_, k) in enumerate(PR):
        t = 346 + b * 4 * bt; pad(t, 4 * bt * 1.08, r_, k, .55 + .035 * b, 'sc', 66, 6, .7 if b else .25); P(t, 'strings', low(r_, 30), 3.3, .6, att=.4, seed=sd())
        for j, m in enumerate(arp(r_, k, 54, (0, 2, 4, 6, 8, 7, 5, 3, 2, 4, 6, 8, 9, 8, 6, 4))): P(t + j * bt / 4, 'pluck', m, q(.45 + .2 * (j % 4 == 0)), seed=1 + j % 5, pan=.4 * np.sin(j * .8))
        if b: P(t, 'piano', low(r_, 42), .5, seed=1)
    NB = [(73, 1), (85, 3), (84, 1), (82, 2), (80, 1), (77, 4), (78, 1), (75, 3), (73, 3), (70, 1), (82, 3), (80, 1), (78, 2), (77, 2)]; P(346 + bt, 'ondes', tuple((m, b * bt) for m, b in NB), 1.1, seed=1); t = 346 + 16 * bt
    for m, b in [(66, 1), (78, 3), (77, 1), (75, 3), (73, 1), (80, 3), (78, 1), (82, 3)]: P(t, 'strings', m, b * bt * 1.05, .9, att=.2, bright=1.3, nv=16, seed=sd()); P(t, 'strings', m + 12, b * bt * 1.05, .55, att=.2, seed=sd()); t += b * bt
    for i, t in enumerate(SPARKS):
        r_, k = PR[max(0, min(7, int((t - 346 + .01) // (4 * bt))))] if t > 345.9 else (25, 'sus'); m = [x for x in range(82, 118) if (x - r_) % 12 in {y % 12 for y in UP.get(k, Q[k])}][(0, 2, 4, 1, 3, 5, 2, 4, 6, 3, 5, 7)[i]]; p = .8 * np.sin(i * 2.4)
        back(t, 'crystal', .5, m, .6, 1.6, seed=1 + i % 5, pan=p, g=.7); P(t, 'crystal', m, 1.1, 4., seed=1 + i % 5, pan=p, v=.9); P(t, 'bell', m, .6, 6., seed=1 + i % 5, pan=p, v=.9); P(t, 'glass', m - 12, 2.4, .35, att=.08, seed=sd(), pan=p)
def milkyway():                                                             # 371-401 the theme entire, broad, on kettledrums and not on a kit; then two ghosts rise from the centre
    bar = 5 / 3; s = bar / 16; t0 = 371.
    for b, (r_, k) in enumerate([(34, 'M'), (34, 'M'), (36, 'M'), (36, 'M'), (33, 'sus'), (33, 'M')]):
        t = t0 + b * bar; u = b / 5; pad(t, bar * 1.05, r_, k, .45 + .45 * u, 'sch', 64 + b, 5, .3); P(t, 'timp', low(r_, 36), q(.4 + .5 * u), seed=2); up = arp(r_, k, 46 + 2 * b, tuple(range(8)) + tuple(range(7, -1, -1)) if b < 4 else tuple(range(16)))
        ost(t, s, 16 if b < 5 else 12, [min(m, 96) for m in up], .35 + .5 * u, .45 + .5 * u, octv=(0,), pan=-.3); [P(t + j * s * 2, 'pluck', arp(r_, k, 58, (0, 2, 4, 6, 8, 6, 4, 2))[j], q(.5 + .4 * u), seed=1 + j % 5, pan=.4) for j in range(8)]
    roll(376.8, 380.45, .1, .9, 1.2, 9, 18); troll(377., 380.45, 45, .1, .9); P(376.2, 'swell', 4.3, 1.2, seed=7)
    T = 381.; P(T, 'boom', 1.2, 36.7, 5., seed=1); P(T, 'timp', 38, 1.25, 4.5, seed=2); P(T, 'timp', 45, 1., 4., seed=3); P(T, 'taiko', 1.4, 1.2, seed=1, n_pl=7); P(T, 'crash', 1.2, 7., seed=1); P(T, 'crash', 1., 6., seed=3, pan=.5); P(T, 'gong', 1.1, 58., 11., seed=2); fan(T, (50, 57, 62, 66, 69, 74), 1.6, 1.2)
    for b in range(4):
        r_, k = HJ[0][b]; r_ += 26; t = T + b * bar; v = (1., .95, .92, .85)[b]; pad(t, bar * 1.05, r_, k, v, 'sco', 69, 7, .06, vow=('a', 'a')); pad(t, bar, r_, k, v * .85, 'h', att=.05); [P(t + x * bar, 'timp', low(r_, 38), q(v * a), seed=2) for x, a in ((0, 1.), (.5, .7), (.75, .8), (.875, .7))]; P(t, 'taiko', 1.35, q(v), seed=1 + b, n_pl=6)
        for j in range(16): P(t + j * s, 'spic', arp(r_, k, 62, (0, 2, 4, 5, 7, 8, 9, 10, 9, 8, 7, 5, 4, 2, 1, 0))[j], q(v * .75), d=.12, seed=1 + j % 4, pan=-.8 + j * .1)
        if b == 2: P(t, 'crash', .8, seed=2)
    tune(T, bar / 4, 62, 0, 1.1, 'brass', True, (0, 12)); tune(T, bar / 4, 74, 0, .95, 'strings', True, (0, 12)); tune(T, bar / 4, 74, 0, .75, 'choir', True, (0,)); tune(T, bar / 4, 50, 0, .9, 'horn', True)
    T += 4 * bar                                                             # 387.7: everything lets go at once
    for p, z in ((-.85, 0), (.85, 5)):                                        # and out of the middle two hollow voices swell, one up to each side
        for j, m in enumerate((50, 57, 62, 69)): P(385.6 + .4 * j, 'choir', m + 24, 9.6 - .4 * j, .85, 'u', 'o', frm=m, glide=9., shape=((0, 0), (3.2, .9), (7., 1.), (9.6 - .4 * j, .1)), rel=1.4, seed=80 + j + z, pan=p, h=.9, v=.5); P(386. + .4 * j, 'glass', m + 24, 8.5, .55, att=2.5, bend=((0, -12.), (8., 0.)), seed=90 + j + z, pan=p)
    P(386., 'boom', .5, 24., 6., seed=2, v=.5); P(386., 'drone', 26, 8., .8, seed=9); back(388.2, 'gong', 2.6, .5, 52., 5., seed=2)
    for b in range(4): r_, k = (HJ[1][:3] + [(7, 'sus')])[b]; r_ += 26; t = T + b * bar; pad(t, bar * 1.1, r_, k, .42, 's', 60, 4, .6, bass=False); [P(t + j * bar / 8, 'pluck', arp(r_, k, 62, (0, 2, 4, 6, 7, 6, 4, 2))[j], .4, seed=1 + j % 5, pan=.5 * np.sin(j)) for j in range(8)]
    tune(T, bar / 4, 50, 1, .8, 'horn', True, h=.9, upto=8)
    T += 4 * bar - .1                                                        # 394.2: home, seen once more on the way out; strings alone
    for b in range(4): r_, k = HJ[3][b]; r_ += 26; t = T + b * 1.5; pad(t, 1.62, r_, k, (.55, .62, .62, .5)[b], 's', 66 + 2 * b, 6, .3)
    tune(T, .375, 62, 3, .75, 'strings', True, (0,)); tune(T, .375, 62, 3, .5, 'horn', True)
def andromeda():                                                            # 400-432 two lines that circle, cross, part and cannot; a waltz to the end of two galaxies
    for t, m, v in [(401.1, 74, .42), (402.4, 76, .36)]: P(t, 'piano', m, v, 8., seed=2, v=1.1); P(t + .03, 'bell', m + 12, .14, 8., seed=3, v=1.1)
    bt = .5; W = [(35, 'm9'), (31, 'M'), (28, 'm'), (30, 'M'), (35, 'm'), (31, 'add'), (28, 'm'), (30, 'M')]                                  # B minor, three in a bar
    c = [(47, 1.), (54, .5), (59, 1.), (62, .5), (64, 1.), (59, .5), (58, 1.), (61, .5), (62, 1.), (66, .5), (67, 1.), (62, .5)]; vln = [(None, 1.5), (86, 1.), (83, .5), (83, .5), (79, 1.), (79, .25), (78, .75), (82, .5), (83, 1.), (78, .5), (74, 1.), (71, .5)]          # one climbs, one comes down
    P(404., 'solo', tuple((m, d * 1.) for m, d in c), 1., 1., .09, seed=5, pan=-.5, g=1.25); P(404., 'solo', tuple(vln), .95, 0., .09, seed=6, pan=.5, g=1.05)
    def waltz(t, b, r_, k, v, full):
        P(t, 'pluck', low(r_, 35), q(v * 1.2), 2.4, seed=2); P(t, 'spic', low(r_, 35), q(v), d=.3, seed=1); [P(t + x * b, 'pluck', m, q(v * .8), seed=3, pan=.3) for x in (1, 2) for m in vo(r_, k, 62, 3)]; pad(t, 3 * b * 1.1, r_, k, v * .62, 'sc' if full else 's', 60, 4, min(.4, b), bass=False)
        if full:
            P(t, 'timp', low(r_, 38), q(v), seed=2); [P(t + x * b, 'spic', m, q(v * .75), d=.12, seed=2, pan=.3) for x in (1, 2) for m in vo(r_, k, 66, 3)]
    for i in range(6): waltz(404 + 1.5 * i, bt, *W[i], .45 + .06 * i, False)
    t = 413.                                                                  # they see each other: faster, higher and lower
    for i, b in enumerate((.42, .33, .25)): waltz(t, b, *W[4 + i], .7 + .12 * i, True); t += 3 * b
    P(413., 'solo', ((54, .42), (59, .42), (62, .42), (67, .33), (71, .33), (74, .33), (76, .25), (79, .25), (83, .2)), 1.1, 1., .05, seed=7, pan=-.4, g=1.3); P(413., 'solo', ((90, .42), (86, .42), (83, .42), (79, .33), (74, .33), (71, .33), (67, .25), (64, .25), (59, .2)), 1.1, 0., .05, seed=8, pan=.4)
    P(413.6, 'swell', 2.25, 1., seed=6); troll(414.2, 415.8, 47, .2, 1.)
    T = 416.                                                                  # the first time through: both keys at once, and every string dragged out into a tail
    P(T, 'boom', 1.25, 30.9, 5., seed=3); P(T, 'timp', 35, 1.25, 4., seed=3); P(T, 'taiko', 1.4, 1.25, seed=2, n_pl=8); P(T, 'crash', 1.25, 7., seed=3); P(T, 'crash', 1.1, 5., seed=1, pan=-.5); P(T, 'gong', 1.25, 61.7, 11., seed=1); fan(T, (47, 55, 62, 66, 69, 74, 78, 81), 1.9, 1.25, att=.012); P(T, 'blast', 3., .5, 14000., .4, 120., seed=7)
    for j, (m, s_) in enumerate(((59, 24), (62, 17), (66, 12), (74, -12), (78, -19), (86, -24))): P(T, 'cluster', m, m + .5, 5.2, 1.15, slide=s_ * .8, shape=((0, 0), (.02, 1), (2.6, .7), (5.2, 0)), count=6, seed=90 + j, pan=-.8 + .32 * j, g=.62)
    pad(T, 2.4, 31, 'lyd', 1.1, 'sco', 70, 7, .04, vow=('a', 'a')); pad(T, 2.2, 31, 'lyd', 1., 'h', att=.03)
    t = T + 2.4; BR = (.70, .62, .54, .47, .41, .36, .31, .27, .235, .205, .18, .16); k_ = (426.5 - t) / (3 * sum(BR))                       # round and round each other, each turn shorter
    MV = [78, 83, 81, 79, 78, 74, 76, 79, 83, 82, 78, 85, 86, 85, 83, 83, 79, 86, 88, 86, 83, 85, 82, 90, 90, 86, 83, 86, 83, 91, 88, 91, 83, 94, 90, 85]; MC = [47, 54, 59, 55, 59, 62, 52, 59, 64, 54, 61, 66, 59, 62, 66, 62, 67, 62, 64, 67, 71, 66, 61, 58, 59, 66, 71, 67, 71, 74, 71, 67, 64, 66, 70, 73]; PC = [(35, 'm'), (31, 'add'), (28, 'm'), (30, 'M')]
    for i, b in enumerate(BR):
        b *= k_; v = .62 + .05 * i; waltz(t, b, *PC[i % 4], v, True)
        for j in range(3): [P(t + j * b, 'strings', MV[3 * i + j] + o, b * 1.05, q(v + .15), att=min(.1, b * .3), rel=.3, bright=1.3, nv=14, seed=sd(), pan=.45 * np.cos(i + j / 3), g=.9) for o in (0, -12)]; P(t + j * b, 'strings', MC[3 * i + j], b * 1.05, q(v + .2), att=min(.1, b * .3), rel=.25, nv=12, seed=sd(), pan=-.45 * np.cos(i + j / 3)); P(t + j * b, 'brass', MC[3 * i + j], b * .95, q(v), att=.04, rel=.15, seed=sd(), pan=-.3)
        if i > 3: P(t, 'taiko', 1.3, q(v), seed=1 + i % 5, n_pl=5); [P(t + x * b, 'taiko', .8, q(v * .6), seed=2) for x in (1, 2)]
        t += 3 * b
    P(422.6, 'swell', 3.75, 1.15, seed=5); troll(424.4, 426.4, 47, .2, 1.1)
    T = 426.5                                                                 # one light. B major
    P(T, 'crash', 1.2, 8., seed=4); P(T, 'boom', 1., 31., 5., seed=1); P(T, 'timp', 35, 1.1, 4., seed=1); P(T, 'gong', .8, 61.7, 11., seed=3); P(T, 'taiko', 1.35, 1., seed=4, n_pl=6); fan(T, (47, 54, 59, 63, 66, 71, 75), 2.4, 1.05, tail=.5); [P(T, 'bell', m, .8, 8., seed=2 + i, v=.8) for i, m in enumerate((83, 87, 90))]
    for i, (r_, k, d) in enumerate([(35, 'add', 2.2), (28, 'lyd', 1.8), (35, 'add', 3.4)]): pad((426.5, 428.6, 430.3)[i], d, r_, k, .95 - .22 * i, 'sc', 71 - i, 7, .05 if not i else .5, vow=('a', 'a'))
    for j in range(24): P(T + .1 + j * .13 + .004 * j * j, 'pluck', arp(35, 'add', 95, (0,))[0] - (0, 3, 5, 8, 12, 15, 17, 20, 24, 27, 29, 32)[j % 12] - 0, q(.8 - .025 * j), seed=1 + j % 5, pan=.8 * np.sin(j * .7))              # gold dust coming down
    P(427., 'solo', ((87, 1.4), (85, .5), (83, 2.8)), .7, 0., .12, seed=9, g=.8)
def jelly():                                                                # 456-466 a galaxy falls into a headwind of a hundred million degrees and burns as it comes apart. Seven to the bar, C, the scale of the desert
    t0 = 456.1; e = 1.25 / 7; bar = 1.25; SCL = (0, 1, 4, 5, 7, 8, 10); deg = lambda i, c=48: c + 12 * (i // 7) + SCL[i % 7]
    for b in range(8):
        t = t0 + b * bar; v = min(1.15, .5 + .1 * b)
        for i, c in enumerate(('D.tD.tr', 'D.tDttr', 'DrtD.tt', 'DttDtrt')[b % 4] if b < 7 else 'DtDtDtD'):
            if c != '.' and t + i * e < 465.9: P(t + i * e, 'daf', 'Dtr'.index(c), q(v * (1. if i in (0, 3) else .75)), seed=1 + (i + b) % 5, pan=.25 * np.sin(i))
        for i in range(7):                                                    # the wind it runs into: low strings and plucked basses, the same bar again and again, each time a little higher
            if t + i * e > 465.85: continue
            m = deg((0, 0, 1, 0, 0, 2, 1)[i] + (0, 0, 0, 2, 0, 2, 4, 4)[b], 36); P(t + i * e, 'pizz', m + 12, q(v * (1.1 if i in (0, 3, 5) else .7)), seed=1 + i % 5, pan=-.3, g=.85); P(t + i * e, 'spic', m, q(v * (1.1 if i in (0, 3, 5) else .6)), d=.13, seed=1 + i % 4, pan=-.1)
        if b in (2, 4, 5, 6): [P(t + x * e, 'brass', m, .13, q(v), att=.01, rel=.12, growl=.25, nv=5, seed=sd(), pan=.4) for x in ((3, 5) if b < 6 else (3, 4, 5, 6)) for m in (48, 55, 60 + (b > 4))]
        if b: P(t, 'taiko', 1.2, q(v * .8), seed=1 + b % 5, n_pl=4)
    P(455.6, 'breath', 10.6, 1.1, 500., 5200., .7, 1.2, shape=((0, 0), (3., .5), (8., 1.), (9.4, .5), (10.6, 0)), seed=17); P(456., 'drone', 36, 10., .5, seed=36)
    MEL = [(67, 4), (68, 1), (67, 1), (65, 1), (64, 3), (65, 1), (67, 1), (64, 1), (61, 1), (60, 7), (67, 2), (72, 3), (70, 1), (68, 1), (70, 4), (68, 1), (67, 1), (65, 1), (67, 1), (68, 1), (70, 1), (72, 1), (73, 1), (76, 1), (77, 1)]; t = t0; prev = None
    for j, (m, n) in enumerate(MEL):
        d = n * e; v = min(1.2, .75 + .02 * j); [P(t, 'strings', m + o, d * 1.04, v, att=.03, rel=.12, bright=1.5, nv=16, frm=prev and prev + o, glide=.07, trem=0., seed=sd(), pan=-.15, g=1.45 if not o else 1.05) for o in (0, -12)]
        if n > 2:                                                             # what is torn out of every long note trails away behind it, frays, and here and there a star is lit in it
            for z, f in enumerate((-5, -9, 4)): P(t + .12 + .07 * z, 'strings', min((n_ for n_ in range(40, 100) if n_ % 12 in (0, 4, 7, 10) and abs(n_ - m) % 12 not in (1, 11)), key=lambda n_: abs(n_ - m - f)), d + 1.3, .55, frm=m, glide=d + 1.1, trem=11. + 3 * z, nv=3, bright=1.7, shape=((0, 0), (.1, 1), (d + 1.3, 0)), rel=.05, seed=sd(), pan=(.5, .8, .95)[z])
            [P(t + .3 + .19 * z, 'crystal', 96 + (z * 5 + j) % 14, q(.5 - .05 * z), 1.6, seed=1 + z % 5, pan=min(1., .4 + .1 * z)) for z in range(6)]
        prev = m; t += d
    T = 463.6; P(T, 'crash', 1.2, 4., seed=2); P(T, 'taiko', 1.4, 1.2, seed=1, n_pl=7); P(T, 'boom', 1., 32.7, 3., seed=2); P(T, 'timp', 36, 1.2, seed=1); [P(T, 'brass', m, .9, 1.2, frm=m - 5, att=.02, rel=.3, growl=.3, nv=7, seed=sd()) for m in (48, 55, 60, 67)]
    [P(T, 'strings', m, 1.25, 1.2, att=.012, bright=1.8, nv=16, seed=sd(), rel=.2) for m in (67, 79, 91)]
    for z in range(16):                                                       # closest: all sixty-four strands go by, and we are inside them
        m = (79, 77, 76, 73, 72, 70, 68, 67)[z % 8] + 12 * (z % 3 == 0); f = (-14, -8, -19, 5, -11, 9, -24, -6)[z % 8]; P(T + .035 * z, 'solo', tuple((m + f * (x / 14) ** 1.4, 2.3 / 15) for x in range(15)), .8, float(z % 2), .08, seed=30 + z, pan=float(np.clip(-1 + z / 7.5, -1, 1)), g=.45, shape=((0, 0), (.03, 1), (2.3, 0)))
    r = np.random.default_rng(64); [P(T + 2.4 * x, 'crystal', int(r.integers(90, 116)), q(r.uniform(.4, 1.) * (1 - .6 * x)), 1.5, seed=1 + int(r.integers(0, 5)), pan=r.uniform(-1, 1)) for x in np.sort(r.random(26) ** 1.3)]
def virgo():                                                                # 432-470 a thousand galaxies, one choir, unaccompanied; then gravity bends the light, and the notes
    bar = 40 / 14
    P(433.6, 'drone', 24, 4., .7, shape=((0, 0), (1.4, 1), (4., 0)), seed=14); P(433.9, 'choir', 48, 2., .5, 'm', 'm', att=.9, rel=1., seed=sd()); P(434., 'bell', 36, .5, 9., seed=2, g=2.2, v=.9); P(434., 'bell', 48, .3, 9., seed=3, g=1.6, v=.8)
    CHO = [(24, 'm'), (32, 'lyd'), (29, 'm'), (31, 'M'), (27, 'M'), (34, 'M'), (31, 'm'), (32, 'lyd')]
    P(446., 'bell', 36, 1.1, 10., seed=2, g=2.4, v=.9); P(446., 'bell', 48, .9, 10., seed=4, g=1.8, v=.9); P(446., 'timp', 36, .9, 4., seed=2); P(446., 'gong', .4, 65.4, 9., seed=2)
    for i, (r_, k) in enumerate(CHO):
        t = 446 + i * bar; v = (1.15, 1.05, 1., 1., 1.05, 1.1, .85, .7)[i]; vs = vo(r_, k, 62, 6)
        for j, m in enumerate(vs + [low(r_, 36), low(r_, 43)]): P(t, 'choir', m, bar * 1.03, q(v), 'a' if i in (0, 4, 5) else 'o', 'a', att=.05 if i == 0 else .22, rel=.9, nv=18, seed=sd(), pan=-.8 + 1.6 * j / 7, h=.8, v=.35, g=1.25)
        if i in (2, 4, 6): P(t, 'bell', low(r_, 36), .7, 9., seed=2, g=2., v=.9)
        if i >= 2: [P(t, 'strings', m, bar * 1.05, q(.35 + .05 * i), att=.7, seed=sd()) for m in [low(r_, 33)] + vo(r_, k, 58, 2)]
    tune(446 + 4 * bar, bar / 4, 63, 0, 1.1, 'choir', True, (0, 12), g=1.1, upto=8)
    r = np.random.default_rng(31)                                              # arcs: a glass note leaves its place in the chord, leans past the mass, and comes back
    for i in range(17):
        t = 451.7 + i * .95; r_, k = CHO[min(7, int((t + .6 - 446) // bar))]; m = vo(r_, k, 82 + (i * 5) % 11, 3)[i % 3]; b = (3.2, -4.1, 5., -2.6, 6.)[i % 5]; d = 2.1 + .3 * (i % 3); p = .85 * np.sin(i * 1.9)
        for o, z in ((0, 0.), (0, .35)): P(t + z, 'glass', m + o, d, q(.75 + .02 * i - z), att=.3, bend=((0, 0), (d * .30, 0), (d * .55, b * (1 - z)), (d * .85, 0)), seed=sd(), pan=float(np.clip(p + z, -1, 1)), v=.7)
        if i % 3 == 1: P(t, 'strings', m + 12 if m < 82 else m, d, .5, trem=8., frm=m + (12 if m < 82 else 0) + b, glide=d * .7, bright=1.6, att=.4, seed=sd(), pan=-p)
def laniakea():                                                             # 469-493 rivers: two currents of strings running into one valley, over a tune that never hurries
    bar = 5 / 3; s = bar / 24; t0 = 486 - 9 * bar; KL = [(28, 'm')] + [(28 + a, k) for a, k in HM[1]] + [(28, 'm'), (26, 'M'), (31, 'M'), (23, 'M')] + [(28 + a, k) for a, k in HM[0]]
    for b, (r_, k) in enumerate(KL):
        t = t0 + b * bar; u = min(1, b / 9); up = tuple(range(12)); dn = tuple(range(11, -1, -1)); v = .22 + .63 * u + .08 * max(0, b - 9); last = 20 if b == 8 else 24; w = v + .06 * (b > 9)
        ost(t, s, last, arp(r_, k, 52, up + dn), v * .9, w, (1, .6, .7, .85, .6, .7), d=.09, pan=-.75, bright=.6 + .5 * u); ost(t, s, last, arp(r_, k, 64, dn + up), v * .75, w * .85, (1, .6, .7, .85, .6, .7), d=.09, pan=.75, bright=.6 + .5 * u); pad(t, bar * 1.05, r_, k, .32 + .42 * u + .08 * max(0, b - 9), 'sb', 64, 4, .25)
        if b % 2 == 0: [P(t + j * s, 'pluck', arp(r_, k, 50, (14 - j,))[0], q(v * .9), seed=1 + j % 5, pan=-.6 + .1 * j) for j in range(14)]
        if b > 8: [P(t + x * bar, 'timp', low(r_, 38), q(.95 * a), seed=1 + b % 5) for x, a in ((0, 1.), (.375, .6), (.75, .8))]; P(t, 'taiko', 1.35, .95, seed=1 + b % 5, n_pl=5); [P(t + j * bar / 12, 'taiko', .6, .3 + .2 * (j % 3 == 0) + .08 * (b - 9), seed=1 + j % 5, n_pl=2, pan=.4) for j in range(12)]; P(t, 'brass', low(r_, 35), bar, .85, att=.08, seed=sd())
        if b > 10: pad(t, bar * 1.02, r_, k, .7 + .3 * (b - 11), 'co', 69, 5, .3, vow=('o', 'a'), bass=False, g=1.25)
    tune(t0 + bar, bar / 4, 52, 1, .7, 'horn'); tune(t0 + 5 * bar, bar / 4 * .98, 52, 0, .65, 'horn', upto=6); P(482., 'swell', 3.85, 1., seed=2); troll(483.4, 485.8, 40, .1, .9)
    T = 486.; P(T, 'timp', 40, 1.2, 4., seed=1); P(T, 'timp', 28 + 7, 1., 4., seed=2); P(T, 'taiko', 1.5, 1.15, seed=3, n_pl=7); P(T, 'crash', 1.1, 6., seed=4); P(T, 'boom', 1., 41., 3.6, seed=1); P(T, 'gong', .7, 82., 8., seed=3); fan(T, (52, 59, 64, 67, 71, 76), 1.3, 1.1)
    tune(T, bar / 4, 52, 0, 1., 'brass', octv=(0, 12)); tune(T, bar / 4, 76, 0, .85, 'strings', octv=(0,)); tune(T, bar / 4, 64, 0, .6, 'choir'); P(FALL - 2.6, 'swell', 2.6, .8, seed=6); troll(FALL - 1.6, FALL - .04, 35, .25, .9, 15.)
FALL = 486 + 20 / 3                                                         # the second verse begins on the crest, and is never finished
def horizon():                                                              # 492.7-512 the space between them grows faster than they can fall. The orchestra is carried off voice by voice, the outermost registers first:
    # each sinks, slows and darkens by one and the same factor, and the tune stays for ever on the note before its last. In the middle one cello is left.
    gone = lambda u: 493 + 12 * solve(lambda x: x * x * (3 - 2 * x), u, 0, 1) - FALL      # when the closing rim (`he` in main.js) has passed this share of the way in
    s = 5 / 72; bt = .5; up = tuple(range(12)); dn = tuple(range(11, -1, -1)); X = lambda t, ins, *a, g=1., pan=0., **k: (float(t), ins, a, tuple(sorted(k.items())), g * MIX[ins][0], pan)
    def lost(u, tape, g=1., floor=110.): c = gone(u); tau = min(1.2, .3 + .2 * c); P(FALL, 'redshift', round(c + 3.2 * tau, 3), round(c, 4), round(tau, 4), tuple(tape), floor=floor, g=g)
    def river(base, shape, pan, v, d=.09, br=1.1): n = arp(28, 'm', base, shape); return [X(i * s, 'spic', n[i % 24], q(v * (1, .6, .7, .85, .6, .7)[i % 6]), d=d, bright=br, seed=1 + i % 4, pan=pan) for i in range(150)]
    def verse(root, who, v, pan, o=(0,)):
        t, out, prev = 0., [], None
        for m, b in TH[1]:
            for a in o: out.append(X(t, who, root + m + a, b * bt * 1.03, v, *(('a', 'a') if who == 'choir' else ()), att=.04 if who == 'brass' else min(.2, b * .12), rel=.35, seed=sd(), pan=pan, **({} if prev is None or who == 'brass' else dict(frm=prev + a, glide=.1))))
            prev = root + m; t += b * bt
        return out
    held = lambda ins, ms, v, pan, c, *a, **k: [X(0., ins, m, c + 2., v, *a, seed=sd(), pan=pan + .2 * j, **k) for j, m in enumerate(ms)]
    lost(.035, held('strings', (95, 100), .7, -.9, 3, att=.05, trem=9., nv=8) + [X(i * s, 'pluck', arp(28, 'm', 86, dn)[i % 12], .7, seed=1 + i % 5, pan=.85) for i in range(60)])                                     # the top
    lost(.06, held('organ', (28, 40), 1., 0., 3) + [X(0, 'braam', 28, 3.6, .8, seed=3), X(0, 'boom', .9, 41., 3.4, seed=2)] + [X(i * bt / 2, 'taiko', 1.4, (1., .5, .7, .5)[i % 4], seed=1 + i % 5, n_pl=5) for i in range(10)], floor=25.)    # and the bottom
    lost(.13, river(76, dn + up, .9, .85)); lost(.18, held('brass', (35, 40), .95, -.3, 4, att=.05) + held('strings', (28, 35, 40), .9, -.4, 4, att=.05) + [X(i * bt, 'timp', (40, 35)[i % 2], .9, seed=1 + i % 5) for i in range(9)], floor=30.)
    lost(.26, verse(76, 'strings', 1., -.75, (0, 12))); lost(.31, river(40, up + dn, -.8, .95, .11)); lost(.38, verse(64, 'choir', .9, .5, (0, 12))); lost(.45, verse(40, 'brass', .9, -.45))
    lost(.52, river(64, dn + up, .6, .8)); lost(.56, held('choir', (59, 67, 71), .75, -.3, 8, 'o', 'a', att=.1)); lost(.61, verse(64, 'strings', .95, .35)); lost(.655, river(52, up + dn, -.4, .8, .10))
    lost(.70, held('strings', (55, 59, 67), .6, -.2, 9, att=.1, nv=7)); lost(.74, [X(i * s * 2, 'pluck', arp(28, 'm', 59, (0, 2, 4, 1, 3, 5, 2, 4))[i % 8], .85, seed=1 + i % 5, pan=.3 * np.sin(i)) for i in range(75)], 1.6)              # the last sparks
    P(495.4, 'solo', ((64, 508 - 495.4), (68, 6.6)), .62, 1., .30, 5, shape=((0, 0), (3.5, .55), (7.6, 1.), (9.4, .62), (12.4, .8), (15., .7), (19.2, 0)), h=.6, v=.5, pan=.04)                                                       # what is left: E, then the web's own third
KEY = (33, 37, 41, 45)
def web():                                                                  # 503.6-533 frost: one crystal, almost nothing, then two, then everywhere. The theme at seven speeds at once, the same at every scale, up a major third each time.
    # From 524.5 the camera falls into it: what was small grows large, so every speed is halved, and halved again, until the quickest of them is one slow note, and then none
    MO = (0, 2, 7, 14, 24, 14, 7, 2); r = np.random.default_rng(77); mode = lambda t: KEY[(t >= 507.99) + (t >= 515.99) + (t >= 519.99)]
    lit = lambda t: float(np.clip((t - 501.5) / 11.5, 0, 1) ** 2 * (3 - 2 * np.clip((t - 501.5) / 11.5, 0, 1))) ** 1.25       # how much of the web can be seen yet (`dawn` in main.js)
    P(503., 'breath', 12., .5, 2500., 9000., .2, 3., seed=14, shape=((0, 0), (8., .9), (9., 1), (12., 0))); [P(504.6 + .6 * j, 'strings', m, 3.6 - .6 * j, .3, shape=((0, 0), (2.4 - .6 * j, .45), (3.5 - .6 * j, .7)), trem=7., rel=.3, nv=6, seed=sd(), pan=-.5 + .5 * j) for j, m in enumerate((81, 88, 93))]; [P(508., 'strings', m, 7.85, .4, shape=((0, 0), (.4, .4), (4., .9), (7.8, 1.)), trem=7. + j, rel=.1, nv=6, seed=sd(), pan=-.5 + .5 * j) for j, m in enumerate((80, 85, 92))]
    live = [(503.6, 88, 0., 0), (505.1, 93, .5, 1)]                                                # each crystal grows two branches a little later, a little to the side
    while live:
        t, m, p, g_ = live.pop(0); m_ = min(range(m - 6, m + 7), key=lambda x: (0 if (x - mode(t)) % 12 in (0, 2, 7) else 9) + abs(x - m)); P(t, 'crystal', m_, q(.5 + .05 * g_ * r.random() + .1), 2.4, seed=1 + int(r.integers(0, 5)), pan=float(np.clip(p, -1, 1)), v=.8, g=.12 + .88 * lit(t))
        if g_ < 7: [live.append((t + r.uniform(1., 2.) * .97 ** g_, int(np.clip(m + r.choice([-12, -7, -5, 5, 7, 12]), 81, 117)), p + r.normal() * .35, g_ + 1)) for _ in range(2 if r.random() < .86 else 1) if t < 515]
    for u0, unit, kind, base, v0, v1 in [(504, .125, 'pluck', 72, .25, .75), (508, .25, 'mallet', 60, .3, .8), (516, .0625, 'crystal', 84, .3, .55), (516, .5, 'strings', 60, .75, 1.), (516, 1., 'choir', 48, .8, 1.1), (517, .125, 'spic', 60, .5, 1.), (517, .25, 'spic', 48, .55, 1.05), (516, 2., 'brass', 36, .85, 1.1), (516, 4., 'organ', 24, .9, 1.15)]:
        t, i, unit0 = u0, 0, unit
        while t < 533.:
            w = max(0., (t - 524.4) / 8.); unit = unit0 * 2 ** (6 * w ** 1.25); fade = max(0., 1 - w) ** 1.2                      # the zoom, as time
            if unit > max(1.7, unit0 * 1.02) or (unit0 >= 1 and w > 0): break
            r_ = mode(t + .001) - 33; m = base + 9 + r_ + MO[i % 8]; m -= 12 * (m > (112 if kind == 'crystal' else 100 if kind in ('spic', 'pluck', 'mallet') else 88)); m -= 12 * (m > 112); v = q(v0 + (v1 - v0) * min(1, (t - u0) / (524 - u0)) * (.35 + .65 * fade)); d = unit; a = 1. if i % 4 == 0 else .7
            if kind == 'spic': P(t, 'spic', m, q(v * a), d=min(.18, unit * 1.1), seed=1 + i % 4, pan=-.4 if unit > .2 else .4)
            elif kind == 'pluck': P(t, 'pluck', m, q(v * a), 1.2, seed=1 + i % 5, g=.9 * lit(t), pan=.5 * np.sin(i * .4))
            elif kind == 'crystal': P(t, 'crystal', m, q(v * a), .8, seed=1 + i % 5, g=.7, pan=.8 * np.sin(i * .23))
            elif kind == 'mallet': P(t, 'mallet', m, q(v * a), 1., seed=1 + i % 4, pan=-.5, g=.8 * lit(t))
            elif kind == 'strings': [P(t, 'strings', m + o, d * 1.05, v, att=.06, rel=.25, bright=1.2, seed=sd(), g=.9) for o in (0, 12)]
            elif kind == 'choir': [P(t, 'choir', m + o, d * 1.05, v, 'o', 'a', att=.12 if i else .02, rel=.4, seed=sd()) for o in (0, 12)]
            elif kind == 'brass': [P(t, 'brass', m + o, d, v, att=.05, seed=sd(), nv=6, shape=((0, 0), (.05, .8), (d * .4, .55), (d, 1))) for o in (0, 12)]
            else: [P(t, 'organ', m + o, d, v, seed=sd()) for o in (0, 12, 19)]; P(t, 'braam', low(m, 25), 3.4, q(v * .7), seed=sd4())
            t += unit; i += 1
    T = 516.; P(T, 'clank', 1.1, 2100., 1.4, seed=2); P(T, 'crystal', 101, 1.2, 4., seed=2); P(T, 'crystal', 108, 1.2, 4., seed=4); P(T, 'crash', .8, 5., seed=1); P(T, 'timp', 46, .9, seed=2); P(T, 'boom', .8, 29., 5., seed=2); [P(T, 'strings', m, 3., .8, att=.02, bright=1.7, shape=((0, 0), (.02, 1), (1., .5), (3., 0)), seed=sd()) for m in (65, 72, 77, 84, 89)]
    for t, d, r_, k, v in ((516., 4.1, 34, 'add', .75), (520., 4.5, 38, 'add', 1.)): pad(t, d, r_, k, v, 'sc', 68, 6, .25, vow=('o', 'a')); P(t, 'gong', q(v * .8), 55., 8., seed=3); P(t, 'timp', low(r_, 36), v, seed=2)
    drums(516., .125, 2, {('t', .6): 'x..x..x.x..x..x.', ('t', .9): 'X.......x.......'}, .55, .7); drums(520., .125, 2, {B: 'X.....X...X.....', M_: '...x..x..x..x.x.', S_: 'xoxoxoxoxoxoxoxo'}, .9, 1.05); P(518.6, 'swell', 1.38, .7, seed=4); P(520., 'crash', .9, 4., seed=2); P(520., 'taiko', 1.4, 1., seed=2, n_pl=6)
    pad(524.5, 5., 38, 'five', .75, 's', 74, 6, .1, sh=((0, 1), (2., .6), (5., 0)))
def hollow():                                                               # 533-551 one horn in a place without walls, so that it has no echo. It asks twice. Then the camera draws back, and there is an answer; and then answers from everywhere
    P(530.6, 'drone', 26, 11.4, .22, shape=((0, 0), (2.5, .8), (9., .8), (11.4, 0)), seed=26, h=0., v=0.); P(531., 'breath', 11., .30, 1200., 3800., .15, 2., shape=((0, 0), (2., 1), (9., .8), (11., 0)), seed=33, h=0., v=0.)
    for t, m, d, v in ((533.6, 50, .95, .55), (534.55, 52, .5, .55), (535.05, 57, 2.3, .7), (538.0, 50, .8, .6), (538.8, 52, .45, .6), (539.25, 57, .75, .7), (540.0, 64, 1.7, .8)): P(t, 'brass', m, d * 1.02, q(v), att=.07, rel=.28, nv=1, growl=0., seed=5, g=1.5, h=0., v=0.)
    r = np.random.default_rng(1960); HS = ((541.2, 26, 'add'), (544.2, 30, 'add'), (546.4, 34, 'add'), (548.2, 38, 'add'), (549.5, 33, 'sus')); t = 541.3; n = 0; hr = lambda t: [z for z in HS if z[0] <= t + .01][-1][1]
    while t < 550.05:
        u = (t - 541.3) / 8.8; sp = 1. * (1 - .80 * u ** .8); r_ = hr(t); deg = int(r.choice([0, 0, 7, 2, 0, 7])); oc = int(r.integers(int(4 - 2.2 * u), int(6 + 2.6 * u))) * 12; root = r_ % 12 + deg + oc; root -= 12 * (root > 92); root += 12 * (root < 38); vv = q(.42 + .6 * u ** 1.3); p = float(np.clip(r.uniform(-1, 1) * (.35 + u), -1, 1)); far = (1. - .6 * u, .8 - .7 * u)
        who = ('brass', 'solo', 'flute', 'choir', 'brass', 'strings', 'solo')[n] if n < 7 else ('brass', 'strings', 'choir', 'solo', 'pluck', 'bell', 'crystal', 'spic', 'mallet', 'strings')[int(r.integers(0, 10))]; x = (.36 * sp, .20 * sp, .95 * sp); seq = tuple(zip((root, root + 2, root + 7), x))
        if who in ('solo', 'flute'):
            root = min(root, 86) - (12 if root > 80 else 0); seq = tuple(zip((root, root + 2, root + 7), x)); P(t, who, seq, vv, *((float(root < 60), .05) if who == 'solo' else (.4,)), seed=1 + n % 9, pan=p, h=far[0], v=far[1], g=1.2)
        else:
            tt = t
            for k, (m, d) in enumerate(seq):
                if who == 'brass': P(tt, who, min(m, 84), d, vv, att=.03, rel=.3, nv=1 + int(3 * u), growl=0., seed=1 + n % 11, pan=p, h=far[0], v=far[1])
                elif who == 'choir': P(tt, who, float(np.clip(m, 50, 86)), d, vv, 'a', 'a', att=.04, rel=.4, nv=4 + int(8 * u), seed=1 + n % 11, pan=p, h=far[0], v=far[1])
                elif who == 'strings': P(tt, who, m, d, vv, att=.04, rel=.4, nv=4 + int(8 * u), seed=1 + n % 11, pan=p, h=far[0], v=far[1])
                elif who == 'pluck': P(tt, who, m, vv, seed=1 + k, pan=p, h=far[0], g=1.4)
                elif who in ('bell', 'crystal'): P(tt, who, m + (12 if m < 80 else 0), vv, 3., seed=1 + k, pan=p, g=1.3)
                elif who == 'mallet': P(tt, who, m, vv, 1., seed=1 + k % 4, pan=p)
                else: P(tt, who, m, vv, d=.16, seed=1 + k % 4, pan=p)
                tt += d
        t += .95 * np.exp(-3.55 * u ** .85); n += 1
    for (t, r_, k), (t1, *_) in zip(HS, HS[1:] + ((550.15, 0, 0),)): u = (t - 541.2) / 8.8; pad(t, (t1 - t) * 1.05, r_, k, .3 + .75 * u, 'sc' if u < .7 else 'sco', 62 + 10 * u, 5 + int(3 * u), .5 - .35 * u, bass=u > .3, vow=('u', 'a')); u > .3 and P(t, 'timp', low(r_, 36), q(.4 + .7 * u), seed=2)
    P(546.4, 'boom', .8, 33., 3., seed=2); P(548.2, 'boom', .9, 36., 3., seed=2); t = 545.4
    while t < 550.1: u = (t - 545.4) / 4.7; P(t, 'taiko', (1.2, .7)[int(t * 37) % 2], q(.25 + .85 * u ** 1.4), seed=1 + int(t * 31) % 5, n_pl=3, pan=.5 * np.sin(t * 7)); t += .30 * (1 - u) ** 1.2 + .045
    P(544.6, 'swell', 5.5, 1.25, seed=4, curve_=3.4)
def universe():                                                             # 551-564 the largest chord of the film, and it is struck once: D, and out of it two more, a major third apart each time, already leaving. The circle closes only when nobody is playing any more
    T = 551.; P(T, 'boom', 1.1, 36.7, 5., seed=1); [P(T, 'taiko', z, 1.1, seed=k, n_pl=8) for k, z in ((3, 1.6), (4, 1.), (5, .7))]; P(T, 'timp', 38, 1.1, 5., seed=3); P(T, 'crash', 1.25, 5.5, seed=3); P(T, 'crash', 1.2, 4.5, seed=1, pan=.5); P(T, 'gong', 1.25, 58., 9., seed=3); P(T, 'gong', 1., 87., 7., seed=1); P(T, 'braam', 26, 3.6, .85, seed=3); fan(T, (50, 57, 62, 66, 69, 74, 78, 81), 2.6, 1.25, att=.015, tail=.7)
    for i, (t, D, r_, v, mel) in enumerate(((T, 2.6, 26, 1., ((62, 0., 1.), (64, 1., .5), (69, 1.5, 1.15))), (T + 2.6, 1.15, 34, .78, ((77, 0., 1.15),)), (T + 3.75, 1.35, 30, .56, ((78, 0., 1.4),)))):
        sh = None if i < 2 else ((0, 0), (.06, 1), (.45, .7), (D, 0)); pad(t, D * 1.03, r_, 'M', 1.15 * v, 'sco', 68 + 2 * i, 8, .05, vow=('a', 'a'), sh=sh); pad(t, D, r_, 'M', 1.1 * v, 'h', att=.04, sh=sh)
        if not i: [P(t, 'organ', m, D, 1.1, att=.02, rel=.5, seed=sd()) for m in (38, 50, 57, 62, 66, 69, 74)]; [P(t, 'strings', m, D, 1.1, att=.03, bright=1.5, nv=16, seed=sd(), pan=.5 * (-1) ** m) for m in (86, 90, 93, 98)]; [P(t, 'choir', m, D, 1.2, 'a', 'a', att=.03, rel=.5, nv=20, seed=sd(), pan=.12 * (m - 72)) for m in (62, 69, 74, 78, 81)]
        for j in range(int(D / .125)): w = v * (1 if i < 2 else 1 - j / 11); P(t + j * .125, 'spic', arp(r_, 'M', 50, (0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 3, 4, 5, 6, 7, 8, 9, 10, 9, 8, 7))[j % 32], q(.85 * w), d=.14, seed=1 + j % 4, pan=-.7 + 1.4 * (j % 16) / 15); P(t + j * .125, 'crystal', arp(r_, 'M', 90, (0, 2, 1, 3, 2, 4, 3, 5))[j % 8], q(.6 * w), 1.4, seed=1 + j % 5, pan=.8 * np.sin(j * .9))
        if i: P(t, 'boom', v, 33., 2.4, seed=1 + i); P(t, 'taiko', 1.5, v, seed=1 + i, n_pl=7); P(t, 'gong', .6 * v, 58., 5., seed=1 + i); P(t, 'crash', .7 * v, 3., seed=1 + i)
        [P(t + x, 'timp', low(r_, 36), q(a * v), 2.4, seed=2) for x, a in ((0, 1.), (1., .45), (1.5, .55), (2., .6), (2.25, .6), (2.4, .65)) if x < D and (i < 2 or not x)]
        for m, b, d in mel: [P(t + b, 'brass', m + o, d, 1.2 * v, att=.05, rel=.4, nv=7, seed=sd(), shape=sh, g=1. if not o else .7) for o in (0, 12)]; P(t + b, 'choir', m + 12 - 12 * (m > 72), d, 1.1 * v, 'a', 'a', att=.08, rel=.6, nv=18, seed=sd(), shape=sh); P(t + b, 'strings', m + 12, d, v, att=.06, seed=sd(), shape=sh)
    drums(T, .125, 1, {B: '......X.X...X.X.', M_: '..x..x....x..xxx'}, .7); P(551., 'relic', 9.4, .6, shape=((0, 0), (1.5, 1), (4., .5), (6., .20), (9., .12), (9.4, 0)), h=.2)
    # 576-580 the universe, alone on the screen. One violin so far away that it is mostly its own echo, over the oldest light there is: D E A, and E again. The fifth note of the theme would be the D. It does not come; something else does
    P(556., 'solo', ((86, 1.05), (88, .55), (93, 1.3), (88, 2.)), .62, 0., .10, seed=17, shape=((0, 0), (.5, .8), (1.7, .9), (2.2, 1.), (3.1, .8), (4.2, .5), (4.9, 0)), h=1.1, v=1.3, g=.6); P(556.2, 'glass', 98, 3.4, .22, att=1.2, rel=.9, seed=9, h=.5, v=.8); P(555.4, 'drone', 26, 4.9, .16, shape=((0, 0), (1., 1), (3.4, .8), (4.9, 0)), seed=5, h=.2, v=.2)
OTHERS = ((565.3, 68.5, .29, (0, 2, 7, 14, 12, 7), 'glass', -.85, 3), (565.55, 55.33, .41, (0, 1, 6, 13, 12, 6), 'choir', .9, 2), (565.95, 80.7, .19, (0, 2, 4, 8, 10, 14, 20, 16), 'mallet', -.3, 3), (566.3, 49.6, .53, (0, 2.4, 7.2, 14.4, 9.6), 'bronze', .5, 1), (566.65, 73.15, .33, (0, -2, -7, -14, -12, -5), 'strings', -.65, 1), (567., 91.4, .23, (0, 3.16, 7.02, 9.69, 14.04, 12), 'bell', .75, 1))
def others():                                                               # 565-569.7 through the open scar: this is only a guess, the same tune in worlds with other laws, each in its own tuning, its own tempo and its own scale, and none of them can hear the rest
    G = .80                                                                 # below the wound, and below the first lamps of dark()
    for t0, root, st, seq, who, p, n in OTHERS:
        for k in range(int((569.3 - t0) / st)):
            t = t0 + k * st; m = root + seq[k % len(seq)]; w = np.sin(np.pi * min(1., (t - t0 + .3) / (569.7 - t0))) ** .7; vv = q(.85 * w)
            if who in ('glass', 'strings', 'choir'): P(t, who, m, st * 1.3, vv, *(('u', 'o') if who == 'choir' else ()), att=.09, rel=.5, seed=1 + k % 7, pan=p, h=.7, v=.5, g=G, **(dict(trem=9., nv=5) if who == 'strings' else dict(nv=9) if who == 'choir' else {}))
            elif who == 'mallet': P(t, who, m, vv, 1., seed=1 + k % 4, pan=p, h=.5, v=.4, g=G)
            else: P(t, who, m, vv, 2.4, seed=1 + k % 5, pan=p, h=.5, v=.4, g=G * (1.5 if who == 'bell' else 1.))
        P(t0 - .3, 'drone', low(round(root), 36) + root % 1, 569.6 - t0, .5, shape=((0, 0), (1., 1), (568.2 - t0, .7), (569.6 - t0, 0)), seed=int(root), pan=p, g=G)
def touched():                                                              # 560-569 another universe comes in from the right. It has its own pitch, a quarter-tone off every note of ours. From 563.8 nothing (CUT, below); at 564.5 they touch, and where they do they beat against each other
    T = 564.5; G = 3.                                                       # G: loud enough for the fader not to have to pull up the echo of what was before
    P(T - 4.6, 'drone', 31.5, 4.6, .8, shape=((0, 0), (1.6, .5), (3.6, 1.), (4.6, 1.)), seed=41, pan=.6, g=G); [P(T - 4.5 + .5 * j, 'strings', m, 4.5 - .5 * j, .75, att=.8, frm=m + 2.6, glide=4.4 - .5 * j, bright=.55, shape=((0, 0), (1.4, .5), (3.6, 1.)), nv=9, seed=44 + j, pan=.7 - .5 * j, h=.5, g=G) for j, m in enumerate((29.5, 41.5))]          # it bends as it comes, as if the weight of it pulled the note down
    P(T - 4.4, 'groan', 4.4, 31.5, .85, ((0, 0), (1.5, -.3), (4.4, -2.4)), 236., ((0, 0), (1.8, .5), (3.6, 1.), (4.4, 1.)), seed=46, pan=.55, g=G); P(T - 3., 'cluster', 43.5, 50.5, 3., .7, slide=-5., shape=((0, 0), (2.2, 1), (3., 1.)), seed=42, pan=.6, g=G)
    [P(T - 4.7 + .9 * j, 'glass', m, 4.7 - .9 * j, v, att=.9, rel=.1, bend=((0, 0), (1.2, 0), (4. - .9 * j, -.9 - .5 * j), (4.7 - .9 * j, -1.2 - .6 * j)), seed=47 + j, pan=.8 - .5 * j, h=.4, v=.7, g=G) for j, (m, v) in enumerate(((88.5, .85), (94.37, .6)))]         # high above it a harmonic that is in no key of ours: it enters a quarter-tone over the violin's last E, and slides
    P(T, 'boom', 1.3, 29., 6., seed=4); P(T, 'gong', 1.25, 41., 11., seed=5, pan=.4); P(T, 'gong', .9, 60., 9., seed=6, pan=-.4); P(T, 'braam', 31.5, 4.2, 1.05, seed=2, pan=.6); P(T + .02, 'braam', 26, 3.6, .8, seed=4, pan=-.6); P(T, 'taiko', 1.7, 1.25, seed=4, n_pl=8); P(T, 'impact', 1.25, 1.2, seed=7); P(T, 'crash', .9, 3.5, seed=2); P(T + .1, 'clank', 1., 1300., 2.4, seed=3, pan=.3); P(T, 'drone', 31.5, 5., .9, shape=((0, 0), (.02, 1), (2., .6), (5., 0)), seed=41, pan=.75)
    for i, t in enumerate((.9, 1.95, 3.2, 4.7)): v = q(.85 * .70 ** i); P(T + t, 'boom', v, 31., 3., seed=1 + i); P(T + t, 'taiko', 1.7, q(v * .8), seed=1 + i, n_pl=5); P(T + t + .05, 'bell', 57.5 + (0, 6, 3, 9)[i], q(v * .6), 5., seed=1 + i, pan=.5)      # the shell buckles, and each wave comes later and weaker
def dark():                                                                 # 567-579.4 ten to the hundredth years: the oldest chord there is, put out one voice at a time
    P(566.8, 'relic', 7.2, 1.1, shape=((0, .8), (1.5, 1), (4., .6), (7.2, 0)), seed=2, v=.6)
    for j, (m, t) in enumerate(((38, 570.6), (45, 571.8), (50, 572.9), (57, 573.9), (66, 574.8), (62, 575.7), (69, 576.6), (81, 577.5))): P(567.2, 'strings', m, t - 567.2, .55, shape=((0, 0), (1.2, 1), (t - 567.5, .7), (t - 567.2, .5)), rel=.35, nv=6, seed=sd(), pan=-.7 + .2 * j, h=.4, v=.1)     # each goes out like a lamp
    r = np.random.default_rng(100); t, d = 568.4, .10
    while t < 578.: P(t, 'bell', int(r.choice([86, 93, 98, 90, 81, 102])) - 12 * int((t - 567) // 4), q(.62 - .04 * (t - 568)), 2.5, seed=1 + int(r.integers(0, 5)), pan=r.uniform(-.9, .9), v=.35); t += d; d *= 1.17                    # the last stars, ever further apart
    P(568., 'glass', 74, 11.2, .8, att=1.5, rel=.12, seed=5, h=.25, v=.0); P(568.5, 'strings', 74, 10.7, .30, shape=((0, 0), (2, 1), (7, .7), (10.65, .55)), rel=.1, nv=3, seed=6, h=.25, v=0.)
# ------------------------------------------------------------------------------- the way home, 602.45-721, in film seconds. Nothing is played back.
# One long line holds it together: every arrival is the next note of the theme, D E A E D C A G A, each in a harmony, a tempo and a set of instruments of its own;
# then B on Uranus, C sharp on Mars, a held breath over the dark side of the Moon, and with the Earth rises the D.
ARR = dict(first=602.45, hoag=617., gap=620., sombrero=624.4, ours=630.5, omega=634., heart=635., crab=641.4, helix=648.4, trappist=655.8, voyager=663.4, burst=668.2, pluto=672.7, uranus=677.4, mars=682.7, hidden=687.9, rise=695.6, earth=703.)
def firstlight():                                                           # 602.45-609 the last note of the old universe, D, is the first one of the new, and out of it comes everything at once
    T = ARR['first']; P(T, 'strings', 74, 1.4, 1.1, att=.004, rel=.8, bright=1.7, nv=16, seed=3); P(T, 'choir', 74, 1.4, 1., 'a', 'a', att=.006, rel=.8, nv=16, seed=4); P(T, 'bell', 74, 1., 6., seed=2, g=1.5); P(T, 'crystal', 98, 1.1, 5., seed=3); P(T, 'crash', .7, 6., seed=6)
    P(T, 'unfold', 6.6, (22, 34, 41, 46, 53, 58, 62, 65, 70, 74, 77, 82, 86, 94), 74., 1.15, 1.2, shape=((0, 0), (.012, .55), (1.15, 1.), (3.2, .75), (5., .55), (6.6, 0)), seed=5)
    P(T + 1.1, 'boom', .9, 29.1, 6., seed=3); [P(T + .9, 'choir', m, 3.6, 1.1, 'o', 'a', att=.35, rel=1.8, nv=18, frm=74, glide=.5, seed=sd(), pan=-.8 + .32 * j) for j, m in enumerate((53, 58, 65, 70, 77, 82))]; [P(T + 1.1, 'organ', m, 2.6, .9, att=.3, rel=1.5, seed=sd()) for m in (22, 34, 46, 53, 58, 65, 74)]
    P(T + .2, 'relic', 6.8, 1.2, 116.54, shape=((0, 0), (1.4, .8), (4.8, 1.), (6.8, 0)), seed=1, h=.25, v=.3, g=2.4)
    ts = [604.35, 604.80, 605.33, 605.95, 606.67, 607.5]                     # sound goes through the light: pressed together, let go, each wave longer than the last, and at 607.5 it cools and the sound stands still
    for n, (a, b) in enumerate(zip(ts, ts[1:])):
        d = b - a
        for m in ((34, 41, 46, 53) if n % 2 == 0 else (58, 62, 65, 70, 74, 82)): P(a, 'strings', m, d * 1.35, .95 - .08 * n, shape=((0, 0), (d * .5, 1.), (d * 1.35, 0)), rel=.05, bright=1.3, seed=sd(), pan=(-.5, .5)[n % 2])
        P(a + d * .42, 'timp', (34, 41)[n % 2], q(.8 - .1 * n), 2.4, seed=1 + n)
    for j, (m, t) in enumerate(((82, 607.9), (77, 608.3), (70, 608.7), (65, 609.0), (74, 610.2))): P(607.3, 'strings', m, t - 607.3, .5, shape=((0, 0), (.4, 1), (t - 607.6, .5), (t - 607.3, .3)), rel=.4, nv=6, seed=sd(), pan=-.6 + .3 * j)                   # the glow goes red, and out
    P(607.4, 'drone', 31, 3.1, .7, shape=((0, 0), (1., 1), (2.1, 1), (3.1, 0)), seed=31)
def firststars():                                                           # 609-617 matches struck in the dark, on the seconds the film strikes them; then the galaxies are there, and we are in the middle of them at a gallop
    ch = lambda t: (31, 'm9') if t < 610.45 else (27, 'lyd') if t < 611.3 else (29, 'add'); big = [z for z in cues['stars'] if z[1] > .62]
    for n, (t, b, x) in enumerate(cues['stars']):
        r_, k = ch(t); m = (86, 79, 91, 74, 84, 94, 89, 82, 96, 77)[(n * 7) % 10]; v = min(1.15, .35 + .45 * b)
        if b > .62:
            d = max(.7, 613.1 - t); P(t, 'strings', m, d, q(v), shape=((0, 0), (.05, 1), (.5, .45), (d * .8, .6), (d, 0)), frm=m - 17, glide=.13, trem=8. + n % 5, bright=1.7, nv=4, rel=.1, seed=sd(), pan=x); P(t + .06, 'crystal', m + 12 if m < 92 else m, q(v), 2.6, seed=1 + n % 5, pan=x, g=1.3); P(t, 'crash', q(.35 * b), .5, seed=1 + n % 6, pan=x)
            if b > 1.25: P(t, 'taiko', 1., q(.25 + .32 * b), seed=1 + n % 5, n_pl=2, pan=x * .5); P(t, 'brass', low(r_, 46) + (0, 7)[n % 2], .8, q(.3 + .3 * b), att=.03, rel=.6, nv=4, seed=sd(), pan=-x)
        elif n % 2: P(t, 'crystal', m + 12 if m < 92 else m, q(.18 + .5 * b), 1.2, seed=1 + n % 5, pan=x)
    pad(610.5, 1.2, 27, 'lyd', .45, 'sb', 60, 4, .5); e = 1.1 / 6; RC = [(611.5, 27, 'lyd'), (612.6, 29, 'add'), (613.7, 24, 'M'), (614.8, 26, 'M'), (615.9, 26, 'dom')]
    for b, (t, r_, k) in enumerate(RC):
        v = .62 + .11 * b; pad(t, 1.13, r_, k, v, 'sc', 66 + 2 * b, 6, .08, vow=('o', 'a')); pad(t, 1.08, r_, k if k != 'lyd' else 'M', v * .85, 'h', att=.05)
        for i in range(6): P(t + i * e, 'spic', arp(r_, k, 50, (0, 2, 4, 5, 4, 2) if b % 2 else (0, 1, 3, 4, 5, 6))[i], q(v * (1, .55, .7, .9, .55, .75)[i]), d=.12, seed=1 + i % 4, pan=-.4); P(t + i * e, 'spic', arp(r_, k, 62, (5, 4, 2, 0, 2, 4))[i], q(v * (1, .55, .7, .9, .55, .75)[i] * .85), d=.12, seed=2 + i % 3, pan=.4)
        for i, a in ((0, 1.), (2, .5), (3, .8), (5, .6)): P(t + i * e, 'taiko', 1.2 if i % 3 == 0 else .7, q(v * a), seed=1 + (i + b) % 5, n_pl=4, pan=.2 * (-1) ** i)
        P(t, 'timp', low(r_, 36), q(v), 1.6, seed=1 + b % 5); P(t + 3 * e, 'timp', low(r_ + 7, 36), q(v * .7), 1.4, seed=1 + b % 5)
    prev = None
    for t, m, d in ((611.5, 65, .73), (612.23, 67, .37), (612.6, 72, 1.1), (613.7, 79, .73), (614.43, 76, .37), (614.8, 78, .73), (615.53, 81, .37), (615.9, 81, .55), (616.45, 83, .19), (616.64, 84, .34)):
        [P(t, 'brass', m + o, d, .95, att=.04, rel=.2, nv=6, seed=sd(), pan=.2) for o in (0, -12)]; P(t, 'strings', m + 12 if m < 80 else m, d * 1.03, .95, att=.05, rel=.2, bright=1.4, nv=16, frm=prev and (prev + 12 if m < 80 else prev), glide=.06, seed=sd(), pan=-.2); prev = m
    r = np.random.default_rng(12)
    for n, t in enumerate(np.linspace(611.9, 616.1, 17)): m = int(r.choice([62, 65, 67, 69, 72, 74, 77])); P(t, 'solo', tuple((m + 5 - 10 / (1 + np.exp(-(x - 5) * .9)), .09) for x in range(11)), .9, float(m < 68), .03, seed=1 + n, pan=(-1) ** n * r.uniform(.6, 1.), g=1.9, shape=((0, 0), (.45, 1), (.95, 0)))              # a galaxy goes by
def ringworld():                                                            # 617-624.2 Hoag: a ring of the young round a heart of the old. A round for three flutes, sent round the room; in the middle low strings that do not move. At 620 we go through the gap between them
    T = ARR['hoag']; G_ = ARR['gap']; P(T, 'bell', 74, 1., 7., seed=2, g=2.2); P(T, 'crystal', 98, 1.1, 4., seed=2); P(T, 'crystal', 105, 1., 4., seed=4, pan=.4); P(T, 'timp', 43, .7, 3., seed=2); [P(T + .028 * j, 'pluck', m, .95 - .03 * j, 3., seed=1 + j % 5, pan=-.7 + .14 * j) for j, m in enumerate((43, 50, 55, 59, 62, 66, 69, 74, 78, 81, 86))]
    for m, v in ((31, .7), (43, .75), (50, .7), (55, .6), (59, .65)): P(T, 'strings', m, 4.6, v, shape=((0, 0), (.25, 1.), (3.2, .85), (4.6, 0)), bright=.7, seed=sd()); P(T, 'choir', max(47, m), 3.9, .55, 'u', 'a', shape=((0, 0), (.5, .6), (3., 1.), (3.9, 0)), rel=.5, nv=8, seed=sd()) if m > 45 else None
    P(T, 'strings', 86, 3.1, .7, att=.02, rel=1., nv=12, bright=1.2, seed=sd(), pan=-.1); RG = (86, 81, 83, 78, 79, 74, 76, 81); st = .2
    for w in range(3):
        t = T + .02 + w * .533; k = 0
        while t < 624.: x = max(0., (t - 621.) / 3.2); s_ = st * (1 + 1.5 * x ** 1.4); a = 2 * np.pi * (k / 8 + w / 3); m = RG[k % 8] - (0, 0, 12)[w] - 2 * int(3 * x); P(t, 'flute', ((m, s_ * 1.12),), q((1. if k % 8 == 0 else .8) * (1 - .75 * x)), .35, seed=1 + (k + w) % 7, pan=float(.95 * np.sin(a)), h=.25 + .35 * (.5 - .5 * np.cos(a)), g=1.5); (k % 2 == 0) and P(t, 'crystal', m + 12, q(.55 * (1 - x)), 1.2, seed=1 + k % 5, pan=float(.95 * np.sin(a))); t += s_; k += 1
    P(G_, 'pluck', 40, 1., 3., seed=2, g=1.5); P(G_, 'bell', 88, .9, 5., seed=3, g=2.6); P(G_, 'crash', .75, 3., seed=5); P(G_, 'crystal', 100, 1.1, 3., seed=2, pan=-.7, g=1.6); P(G_, 'crystal', 107, 1.1, 3., seed=3, pan=.7, g=1.6); P(G_, 'timp', 40, .7, 3., seed=3); P(G_ - 1.1, 'passby', 2.2, .7, 420., -1., 0., 0., seed=21); P(G_ - 1.1, 'passby', 2.2, .7, 470., 1., 0., 0., seed=22)
    for j in range(26): a = (j - 13) / 13; P(G_ + .45 * np.sign(a) * abs(a) ** 1.4, 'pluck', arp(28, 'm9', 52, (j if j < 16 else 30 - j,))[0], q(.95 - .5 * abs(a)), 2., seed=1 + j % 5, pan=float(np.clip((-1) ** j * (.2 + abs(a)), -1, 1)), g=1.3)                       # the ring goes by on every side
def widebrim():                                                             # 622.2-628.3 the Sombrero: darkness with an edge of light. Low brass and basses round nine billion Suns; over them one line, broad as the brim, from the left to the right
    T = ARR['sombrero']; P(T - 2.2, 'strings', 33, 2.1, .8, shape=((0, 0), (1.95, 1.), (2.1, .2)), seed=2); P(T - 2.2, 'strings', 40, 2.1, .7, shape=((0, 0), (1.95, 1.), (2.1, .2)), seed=3); P(T, 'timp', 33, 1.1, 4., seed=1); P(T, 'taiko', 1.6, .9, seed=2, n_pl=6); P(T, 'gong', .7, 41., 8., seed=4)
    for t, d, ms, b in ((T, 1.75, (33, 40, 45, 52, 57, 60), 21), (T + 1.7, 2., (29, 41, 48, 53, 57, 60), 29)):
        for j, m in enumerate(ms): P(t, 'brass', m, d, .95, att=.05, rel=.45, nv=7, seed=sd(), pan=.45 - .18 * j, shape=((0, 0), (.05, 1.), (.7, .75), (d, .8)))
        [P(t, 'organ', m, d, .75, att=.08, seed=sd(), full=.3) for m in (b, b + 12, b + 24)]; [P(t, 'choir', m, d, .8, 'o', 'u', att=.12, rel=.8, nv=16, seed=sd(), g=1.1) for m in (48, 52 if t == T else 53, 57, 60)]
    t = T; prev = None; n = 0
    for m, d in ((64, 1.12), (65, .28), (64, .3), (69, .75), (67, .3), (65, .25), (64, .95)): p = -.8 + 1.6 * (t - T) / 3.7; [P(t, 'strings', m + o, d * 1.05, 1.15, att=.05 if n == 0 else .08, rel=.25, bright=1.25, nv=20, frm=prev and prev + o, glide=.09, seed=sd(), pan=p, g=g_) for o, g_ in ((0, 1.2), (-12, 1.), (12, .55))]; prev = m; t += d; n += 1
def ours():                                                                 # 628.3-633.8 this one is ours: it does not come nearer so much as fill everything. The horns have the theme; nothing is home yet, it is in F
    CH = ((628.3, 1.15, 29, 'add'), (629.45, 1.05, 34, 'M'), (630.5, 1.25, 29, 'M'), (631.75, 1.05, 31, 'm'), (632.8, .98, 31, 'M'))
    for i, (t, d, r_, k) in enumerate(CH):
        v = (.42, .52, .85, .95, 1.1)[i]; pad(t, d * 1.05, r_, k, v, 'sc' if i < 2 else 'sco', 64 + 3 * i, 6, .25 if i < 2 else .06, vow=('u', 'a') if i < 2 else ('a', 'a')); i > 1 and pad(t, d, r_, k, v * .95, 'h', att=.05); P(t, 'timp', low(r_, 36), q(v * .9), 2., seed=1 + i)
        for j in range(int(d / .0875)): P(t + j * .0875, 'pluck', arp(r_, k, 53 + 2 * i, tuple(range(12)) + tuple(range(11, 3, -1)))[j % 20], q(v * .85), seed=1 + j % 5, pan=-.7 + .07 * (j % 20), g=1.1)
    prev = None
    for t, m, d in ((628.3, 53, .55), (628.85, 55, .3), (629.15, 60, .3), (629.45, 67, .8), (630.25, 65, .25), (630.5, 69, 1.2), (631.7, 67, .55), (632.25, 70, .55), (632.8, 71, .5), (633.3, 74, .47)):
        v = .7 if t < 630 else 1.1; [P(t, 'brass', m + o, d, v, att=.06, rel=.3, nv=6, seed=sd(), pan=.25) for o in ((0,) if t < 630 else (0, 12))]; t > 630 and [P(t, 'strings', m + o, d * 1.03, 1.1, att=.05, rel=.3, bright=1.35, nv=18, frm=prev and prev + o, glide=.08, seed=sd(), pan=-.25) for o in (12, 24 if m < 72 else 12)]; prev = m
    P(630.5, 'crash', 1., 5., seed=3); P(630.5, 'boom', .8, 43.6, 4., seed=2); P(630.5, 'taiko', 1.4, 1., seed=3, n_pl=6); troll(631.9, 633.72, 43, .25, 1.05, 15.); P(631.5, 'swell', 2.27, 1.1, seed=5)
PEAL = (84, 83, 81, 79, 77, 76, 74, 72)
def tenmillion():                                                           # 634-641.2 Omega Centauri: ten million old stars. Eight bells are rung in changes, no row the same twice. For one second we are outside; from 635 we are in it, C has turned to E, and everything sounds
    T = ARR['omega']; M_ = ARR['heart']; O_ = 638.3; P(T, 'crash', 1.2, 6., seed=2); P(T, 'timp', 36, .9, 4., seed=1); P(M_, 'taiko', 1.5, 1.1, seed=1, n_pl=7); P(M_, 'boom', 1., 41.2, 4., seed=2); P(M_, 'timp', 40, 1.2, 4., seed=1); P(M_, 'crash', 1.1, 5., seed=4); fan(M_, (52, 59, 64, 68, 71, 76, 80), 1.6, 1.1, att=.012)
    for t, d, r_, k in ((T, 1., 24, 'M'), (M_, 1.65, 28, 'M'), (M_ + 1.65, 1.65, 33, 'M'), (O_, 1.7, 28, 'M')):
        u = 1. if t < O_ - .01 else .5; t < M_ - .01 or pad(t, d * 1.05, r_, k, 1. * u, 'sco' if u == 1 else 's', 72, 7, .04 if t == M_ else .1, vow=('a', 'a')); r_ == 33 and P(t, 'timp', 45, .8, 3., seed=2)
        for m in vo(r_, k, 86, 6): P(t, 'strings', m, d * 1.05, .9 * u, trem=12. + m % 5, bright=1.8, nv=8, att=.05, rel=.3, seed=sd(), pan=-1 + 2 * ((m * 7) % 11) / 10)
    row = list(range(8)); t = T; st = .105; n = 0
    while t < 640.6:                                                          # plain hunt: neighbours change places, first the pairs from the front, then those inside
        for i, b in enumerate(row):
            if t > 640.7: break
            u = max(0., (t - O_) / 2.6); m = PEAL[b] if t < M_ - .02 else (83, 83, 80, 78, 76, 76, 75, 71)[b]; P(t, 'bronze', m, q((1.05 if i == 0 else .85) * (1 - .75 * min(1, u))), 3.2, seed=1 + b, pan=-.85 + 1.7 * b / 7, g=1.7, h=.5 + .4 * min(1, u)); t += st * (1 + 2.2 * u ** 1.5)
        k = n % 2; row = row[:k] + [x for a in range(k, 7, 2) for x in (row[a + 1], row[a])] + (row[7:] if k else []); n += 1; t < 640. and P(t, 'bronze', 52, q(1. * (1 - .7 * min(1., max(0., (t - O_) / 2.6)))), 5., seed=3, g=2.)
    r = np.random.default_rng(47); t = T
    while t < 639.6: x = (t - 636.6) / 1.4; dens = 4 + 38 * np.exp(-x * x); m = int(r.choice([88, 91, 95, 96, 100, 103] if t < M_ else [88, 92, 95, 100, 104, 107, 112])); P(t, 'crystal', m, q(r.uniform(.3, .75) + .3 * np.exp(-x * x)), 1.4, seed=1 + int(r.integers(0, 5)), pan=r.uniform(-1, 1)); t += r.exponential(1 / dens)
    prev = None
    for t, m, d in ((T, 76, .5), (T + .5, 79, .5), (M_, 83, 1.15), (M_ + 1.15, 80, .5), (M_ + 1.65, 85, 1.05), (M_ + 2.7, 83, .3), (M_ + 3., 81, .3), (O_, 80, 1.6)): [P(t, 'strings', m + o, d * 1.03, 1.05 if t < O_ - .01 else .7, att=.03, rel=.35, bright=1.4, nv=18, frm=prev and prev + o, glide=.07, seed=sd(), pan=-.1, g=1.1) for o in (0, 12)]; prev = m
    C_ = ARR['crab']; P(C_ - 2.2, 'strings', 98, 2.05, .8, shape=((0, 0), (1.9, 1.), (2.05, .9)), rel=.03, bright=1.9, nv=8, trem=0., seed=9); back(C_ - .08, 'crash', 1.6, .8, 2.2, seed=3); P(C_ - 1.8, 'cluster', 47, 59, 1.7, .7, slide=12., shape=((0, 0), (1.6, 1), (1.7, 0)), seed=47)          # 1054: a star no one had seen before
PULSE = 'X.xX.xX.X.xX.xx.'
def lighthouse():                                                           # 641.4-648.2 the Crab: thirty flashes a second make a note, the lowest B there is. The rhythm is cut out of that note with scissors. Then it tires, as such stars do, until the note falls apart into beats
    T = ARR['crab']; e = .1; P(T, 'impact', .55, .9, seed=7); P(T, 'clank', 1., 740., 1.4, seed=3); fan(T, (47, 54, 59, 62, 66, 71, 74), .8, 1.15, att=.008, growl=.25); P(T, 'cluster', 78, 97, 2.6, .8, slide=-9., shape=((0, 0), (.01, 1), (2.6, 0)), seed=105); P(T, 'crash', .9, 2.5, seed=1)
    pts = [(0, 0)]                                                            # its own light, gated
    for i in range(36): c = PULSE[i % 16]; g_ = {'X': 1., 'x': .7, '.': .10}[c]; pts += [(i * e + .004, g_), (i * e + e * .82, g_ * .8), (i * e + e - .002, .06)]
    P(T, 'crab', 3.62, 1.2, 30.87, 1, tuple(pts) + ((3.62, .06),), g=1.8); P(T, 'crab', 3.62, .8, 61.74, 2, tuple(pts) + ((3.62, .06),), pan=.3, g=1.7)
    for i in range(36):
        t = T + i * e; c = PULSE[i % 16]; r_ = 35 if i < 16 else 31 if i < 26 else 30; a = {'X': 1., 'x': .7, '.': .4}[c]
        P(t, 'spic', arp(r_, 'm' if i < 16 else 'M', 59, (0, 3, 1, 4, 2, 5, 3, 6))[i % 8], q(a * .95), d=.08, bright=1.5, seed=1 + i % 4, pan=.7 * np.sin(i * .8)); P(t, 'tick', q(.5 + .4 * a), 4200., seed=1 + i % 5, pan=-.6 + 1.2 * (i % 2))
        if c == 'X': P(t, 'brass', r_ + 12, .09, 1., att=.008, rel=.06, growl=.3, nv=6, seed=1 + i % 6); P(t, 'taiko', .9, q(.7 + .2 * (i % 16 == 0)), seed=1 + i % 5, n_pl=2); P(t, 'pizz', r_ + 12, 1., seed=1 + i % 5, g=.7)
    for t, m, d in ((T, 74, 1.15), (T + 1.15, 73, .2), (T + 1.35, 71, .25), (T + 1.6, 74, .55), (T + 2.15, 79, .45), (T + 2.6, 78, .98)): P(t, 'brass', m, d, 1.1, att=.02, rel=.2, nv=2, growl=.12, seed=sd(), pan=-.1, g=1.05); P(t, 'brass', m - 12, d, .9, att=.02, rel=.2, nv=4, seed=sd(), pan=.2)
    P(T + 3.6, 'crab', 3.35, 1.15, 30.87, 3, ((0, 0), (.01, 1), (2., .9), (3.1, .6), (3.35, 0)), f1=1.25, g=1.5); pad(T + 3.6, 2.7, 30, 'M', .55, 's', 64, 5, .1, sh=((0, .8), (1., .6), (2.9, 0)), bass=False)
    for i, t in enumerate((646.3, 646.75, 647.35, 648.1)): P(t, 'taiko', 1.1, q(.6 - .08 * i), seed=1 + i, n_pl=1); 
def elegy():                                                                # 648-656 the Helix: a star like the Sun, at its end. Four strings, close, in F minor; every chord keeps one note too long
    Z = 1.02; T = ARR['helix']; P(T, 'pluck', 41, .7, 4., seed=2, g=1.3); P(T, 'bell', 84, .35, 6., seed=3)
    P(T, 'solo', ((84, 1.62), (82, .42), (80, .5), (79, 1.12), (77, .3), (80, 3.6)), 1., 0., .09, 41, ((0, 0), (.06, .85), (1., 1.), (3.4, .9), (5.4, .5), (7.6, 0)), pan=-.45, g=1.15)
    P(T, 'solo', ((68, Z), (72, Z * .75), (70, Z * 1.25), (67, Z * .8), (68, 1.6)), .8, 1., .09, 42, ((0, 0), (.1, .8), (3., 1.), (4.4, .6), (5.8, 0)), pan=-.15, g=1.05)
    P(T, 'solo', ((60, Z), (65, Z), (61, Z), (63, Z * .5), (61, Z * .5), (60, 1.5)), .8, 1., .09, 43, ((0, 0), (.1, .8), (3., 1.), (4.4, .6), (5.6, 0)), pan=.2, g=1.05)
    P(T, 'solo', ((41, Z), (37, Z), (46, Z), (39, Z), (44, 1.6)), 1., 1., .06, 44, ((0, 0), (.05, 1.), (3., 1.), (4.4, .7), (5.7, 0)), pan=.45, g=1.2)
    for t, r_, k in ((T, 41, 'm'), (T + Z, 37, 'M'), (T + 2 * Z, 34, 'm'), (T + 3 * Z, 39, 'sus'), (T + 4 * Z, 44, 'M')): pad(t, Z * 1.1 if t < T + 4 else 1.9, r_, k, .30, 's', 60, 3, .3, bright=.7)
    P(T + 3.1, 'glass', 96, 2.6, .55, att=.5, seed=5); P(T + 3.1, 'glass', 92, 2.6, .4, att=.6, seed=6)             # inside, the small white thing that was its heart
    P(652.5, 'strings', 80, 4.2, .35, shape=((0, 0), (1., .8), (3.4, 1.), (4.2, 0)), nv=3, seed=7, v=.4)                       # A flat; the next world hears it as G sharp
YEAR7 = ((1.510826, 87.98, .75), (2.421937, 79.84, .85), (4.049219, 71., .95), (6.101013, 64., 1.), (9.207540, 57., 1.05), (12.352446, 52., 1.1), (18.772866, 45., 1.2))
def musicbox():                                                             # 654.2-663 TRAPPIST-1: seven worlds whose years keep the time 24 : 15 : 9 : 6 : 4 : 3 : 2, true to nature. The same numbers as intervals are a chord of A major. All seven strike together on arrival
    T = ARR['trappist']; wind = lambda x: x if x < 660.6 else 660.6 + 1.5 * (np.exp((x - 660.6) / 1.5) - 1)              # afterwards the spring runs down
    for z, (y, m, v) in enumerate(YEAR7):
        p = y * .142
        for n in range(-int(1.7 / p), 60):
            t = T + n * p
            if t > 662.: break
            tt = wind(t)
            if tt > 662.9: break
            w = min(1., .25 + .75 * (t - 654.) / 1.7) * (1. if t < 660.6 else max(.2, 1 - .6 * (t - 660.6))); P(tt, 'tine', m, q(v * w * (1.15 if n == 0 else .85)), 2.8, seed=1 + (n + z) % 5, pan=float(.75 * np.sin(2.4 * n + z)), g=1.25)
            if z > 3: P(tt, 'pluck', m, q(v * w * .7), 2.5, seed=1 + n % 5, pan=-.3 + .2 * (z - 4), g=1.1)
    P(661.0 - .8, 'passby', 1.6, .8, 150., .8, 0., .7, seed=31)               # the fifth of them goes by, wet and warm
    P(T, 'strings', 33, 5.2, .5, shape=((0, 0), (.3, 1), (4., .8), (5.2, 0)), bright=.6, seed=3); P(T, 'strings', 69, 5., .5, shape=((0, 0), (.2, .9), (3., .7), (5., 0)), nv=6, seed=4, pan=-.2); P(T + .2, 'choir', 57, 4.4, .4, 'u', 'u', att=.7, rel=.8, nv=6, seed=5); P(T, 'strings', 76, 4.2, .35, att=.6, nv=5, seed=6, pan=.3)
SONG = ((69, .7), (72, .4), (74, 1.7), (76, .5), (74, .7), (None, .8), (79, 2.2))
def voyager():                                                              # 662-670.4 one woman's voice, on a gold record, through twenty-three watts. No bass, no room, nothing else. As we come near the crackle thins, and she is simply there. At 667.4 the Sun goes behind the dish and she stops; at 668.2 it bursts out again, on her highest note
    P(669.50 - .35, 'passby', .55, .75, 330., -1., .7, .2, seed=33)           # the rim of the dish, a few metres away
    T = ARR['voyager']; B_ = ARR['burst']; P(T - 1.4, 'voice', ((69, 1.4),) + SONG[:5] + ((None, .75),), .9, 'u', ((0, 0), (1.39, 0), (1.42, 1.), (2.5, 1.), (4.2, .5), (5.3, .15), (5.5, 0)), 1., 7, h=.05, v=0., g=1.1)
    P(T, 'voice', SONG, .9, 'a', ((0, 0), (1.1, 0), (2.8, .9), (4., 1.), (4.85, 1.), (6.2, .8), (7.6, 0)), 0., 7, h=.18, v=.24, g=1.05); P(T - 1.4, 'drone', 31, 8.4, .12, shape=((0, 0), (1.5, 1), (7., 1), (8.4, 0)), seed=8, h=0., v=0.)
    P(B_, 'crystal', 103, .8, 4., seed=2); P(B_, 'crystal', 91, .7, 4., seed=3); P(B_, 'bell', 79, .4, 5., seed=2); [P(B_, 'strings', m, 2.4, .32, shape=((0, 0), (.03, 1), (1., .6), (2.4, 0)), nv=4, seed=sd(), pan=p, v=.3) for m, p in ((91, -.4), (86, .4), (67, 0.))]
    # and then one bright Sun, and one faint blue dot. This dot was everyone. Nothing sounds but the D on which the whole film began, on the same piano, with one cello breathing under it
    P(670.95, 'piano', 62, .34, 5., seed=2, h=.10, v=.25); P(671., 'strings', 50, 1.5, .20, shape=((0, 0), (.6, 1), (1.5, 0)), rel=.25, nv=1, bright=.6, seed=9, h=.1, v=0.)
def heartofice():                                                           # 672.3-677 Pluto: first a black disc in a ring of blue light, and that is cold glass, bowed at the rim. Then, from 673.6 to 675.8, day comes over it and opens the white heart: two horns, and they are warm
    T = ARR['pluto']; P(T - .4, 'glass', 91, 1.5, .4, att=.38, seed=1); P(T, 'crystal', 93, .9, 5., seed=2); P(T, 'crystal', 99, .7, 5., seed=3); P(T, 'pluck', 63, .8, 4., seed=2, g=1.4); P(T, 'bell', 81, .5, 7., seed=4)
    for j, (m, a) in enumerate(((81, .02), (86, .06), (91, .1), (77, .6), (67, .8))): P(T, 'glass', m, 3.7 - .2 * j, .75, att=a, rel=1.1, seed=sd(), pan=-.8 + .4 * j, bend=((0, 0), (2.7, 0), (3.9, (-1., 0., 1., 0., -1.)[j])))
    for m, v in ((39, .5), (46, .4), (55, .45), (65, .4), (70, .4), (79, .4)): P(673.4, 'strings', m, 3.3, v, shape=((0, 0), (1.9, 1.), (2.4, .85), (3.3, 0)), bright=.8, seed=sd(), pan=(m - 58) / 40)
    for t, d, a, b, v in ((673.6, .72, 58, 55, .4), (674.32, .40, 60, 57, .5), (674.72, .43, 62, 58, .62), (675.15, 1.0, 65, 62, .78), (676.15, .8, 63, 55, .5)): P(t, 'brass', a, d * 1.04, v, att=.12, rel=.5, nv=3, growl=0., seed=sd(), pan=.15, g=1.35, h=.5); P(t, 'brass', b, d * 1.04, v * .9, att=.12, rel=.5, nv=3, growl=0., seed=sd(), pan=.4, g=1.35, h=.5)
    P(676.1 - .75, 'passby', 1.5, .8, 260., 1., .15, .25, seed=34)            # out to the right, thin and cold
    r = np.random.default_rng(1992); t = 676.0                                # tumbling ice, each with two faces
    while t < 677.35: p = r.uniform(-1, 1); m = int(r.choice([99, 101, 103, 106, 108, 110])); v = q(r.uniform(.3, .8)); P(t, 'crystal', m, v, .7, seed=1 + int(r.integers(0, 5)), pan=p, g=1.3); P(t + r.uniform(.05, .13), 'clank', v * .7, float(r.uniform(2600, 5200)), .12, seed=1 + int(r.integers(0, 5)), pan=p * .8); t += r.exponential(.085)
def onitsside():                                                            # 677-682.8 Uranus rolls round the Sun lying down. So the chords fall over: what stands upright on the first beat lies flat on the next, and gets up again. Five to the bar
    T = ARR['uranus']; b = .30; CH = ((35, (47, 54, 59, 63, 66, 70, 75)), (32, (44, 51, 59, 63, 66, 71, 78)), (28, (40, 52, 59, 63, 66, 71, 75)), (30, (42, 49, 57, 61, 66, 69, 73)))
    for i, (r_, ms) in enumerate(CH):
        t = T + i * 5 * b / 1.25; v = (1., .9, .85, .6)[i]; P(t, 'timp', low(r_, 35), v * .7, 2., seed=1 + i)
        for g_, (o, sp, up) in enumerate(((0, .004, 1), (.36, .075, 1), (.90, .004, -1))):
            for j, m in enumerate(ms[::up]): P(t + o + sp * j, 'pluck', m, q(v * (1., .8, .7)[g_]), 2., seed=1 + j % 5, pan=float(np.clip((-1) ** i * (-.9 + .3 * j) * (sp > .01), -1, 1)), g=1.25); g_ == 0 and P(t, 'mallet', m + 12, q(v * .6), 1., seed=1 + j % 4, g=.8)
        pad(t, 1.25, r_, 'mM'[i % 2 == 0], .35 * v, 's', 62, 4, .3, bright=.8)
    P(T, 'ondes', ((83, .92), (82, .24), (78, .5), (85, .75), (83, .5), (78, 1.1)), .85, seed=3, pan=-.2, g=.9)
    P(681.25 - 1.3, 'passby', 2.6, 1., 88., -1., 0., 1., seed=35)             # out to the left, and it takes its time
    r = np.random.default_rng(1801); t = 681.05                               # stones
    while t < 682.35: p = r.uniform(-1, 1); v = q(r.uniform(.3, .8)); P(t, 'clank', v, float(r.uniform(260, 620)), .16, seed=1 + int(r.integers(0, 5)), pan=p); P(t, 'mallet', int(r.integers(36, 52)), v, seed=1 + int(r.integers(0, 4)), pan=p); t += r.exponential(.10)
def rivers():                                                               # 681.2-687.5 Mars: the driest place in the film. An old reed, no room round it. It remembers water: far behind, a harp runs downhill once, and is gone
    T = ARR['mars']; P(T - .02, 'reed', ((73, 1.05), (74, .2), (73, .2), (71, .4), (69, .28), (71, .22), (68, .75), (66, .35), (68, 1.3)), 1., 3, h=.12, v=.08, g=1.1); P(681.3, 'strings', 42, 5.2, .42, shape=((0, 0), (1.3, 1), (3.8, .8), (5.2, 0)), bright=.55, seed=2); P(681.3, 'strings', 49, 5.2, .36, shape=((0, 0), (1.3, 1), (3.8, .8), (5.2, 0)), bright=.55, seed=3)
    P(686.62 - .75, 'passby', 1.5, .85, 190., -1., .8, .4, seed=36, g=1.6)            # out to the left, with sand in it
    P(681.2, 'breath', 5.4, .35, 700., 3000., .5, 2.2, shape=((0, 0), (1.5, 1), (4., .8), (5.4, 0)), seed=6); P(T, 'pluck', 54, .9, 2., seed=1, g=1.8); P(T, 'timp', 42, .45, 2.5, seed=2)
    [P(T + 1.55 + .062 * j + .0009 * j * j, 'pluck', m, q(.5 - .012 * j), 1.6, seed=1 + j % 5, pan=.8 - .07 * j, h=1.4, v=1.) for j, m in enumerate((97, 95, 93, 90, 88, 85, 83, 81, 78, 76, 73, 71, 69, 66, 64, 61, 59, 57, 54, 52))]
def farside():                                                              # 686.4-695.3 the tiny Earth is one high D, until the Moon puts it out. Then no Earth, no stars, no sound but steps: twelve people walked here. At the end everything leans on A and waits
    T = ARR['hidden']; P(686.4, 'strings', 98, T - 686.4, .5, shape=((0, 0), (.8, 1.), (T - 686.4 - .01, .9)), rel=.02, nv=3, seed=7, h=.15, v=.05); P(686.4, 'glass', 86, T - 686.4, .4, att=.5, rel=.03, seed=3, h=.15, v=.05)
    P(686.8, 'strings', 33, 2.2, .5, shape=((0, 0), (1.1, 1.), (2.2, 0)), bright=.5, seed=2); P(T, 'timp', 33, .3, 3., seed=1); P(688., 'drone', 33, 7.3, .35, shape=((0, 0), (1., .35), (4.5, .4), (7.1, 1.), (7.3, 0)), seed=7)
    for i in range(12): P(688.9 + .48 * i, 'taiko', 1.4, q(.19 + .006 * i), seed=1 + i % 5, n_pl=1, pan=.14 * (-1) ** i, v=.35, g=.85); P(688.9 + .48 * i, 'timp', 33, .15, 1.2, seed=1 + i % 5, pan=.1 * (-1) ** i, g=.85); P(688.9 + .48 * i, 'step', q(1. + .02 * i), seed=3 + i, pan=.18 * (-1) ** i, g=1.4)          # the thud is below what a laptop can play; the powder and the cloth of the suit are not
    for m, t, v in ((45, 692.8, .3), (52, 693.5, .3), (57, 694., .35), (62, 694.35, .35), (64, 694.7, .4)): P(t, 'strings', m, 695.28 - t, v, shape=((0, 0), (695.2 - t, 1.), (695.28 - t, .7)), rel=.06, seed=sd(), nv=8)
def earthrise():                                                            # 695.6-703 the question from the first bar of the night, answered, by everyone, not loudly; and it is she who sings it
    T = ARR['rise']; b = .4625; P(T, 'timp', 38, .8, 4., seed=1); P(T, 'boom', .6, 36.7, 5., seed=2); P(T, 'bell', 74, .7, 8., seed=2, g=1.4); P(T, 'gong', .3, 73., 9., seed=3); [P(T + .03 * j, 'pluck', m, .85 - .03 * j, 4., seed=1 + j % 5, pan=-.7 + .15 * j) for j, m in enumerate((38, 45, 50, 57, 62, 66, 69, 74, 78, 81))]
    CH = ((0, 3, 38, 'add', 38), (3, 1, 33, 'M', 37), (4, 2, 35, 'm9', 35), (6, 2, 38, 'M', 42), (8, 2, 31, 'lyd', 43), (10, 1.5, 33, 'sus', 45), (11.5, .5, 33, 'M', 45), (12, 2, 31, 'M', 43), (14, 1.25, 28, 'm9', 40), (15.25, .75, 33, 'dom', 33))
    for i, (x, n, r_, k, bs) in enumerate(CH):
        t = T + x * b; v = (.50, .54, .66, .74, 1., .95, .95, .78, .66, .58)[i]; d = n * b; pad(t, d * 1.08, r_, k, v, 'sc', 62 + (4 if 4 <= i <= 7 else 0), 6, .06 if i == 0 else .14, vow=('u', 'a'), bass=False); [P(t, 'strings', m, d * 1.08, q(v), att=.06 if i == 0 else .12, bright=.75, seed=sd()) for m in (bs, bs - 12 if bs > 37 else bs)]; i > 1 and pad(t, d * 1.04, r_, k if k in ('m', 'M') else 'five', v * .62, 'h', att=.16)
        for j in range(int(round(n * 4))): P(t + j * b / 4, 'pluck', arp(r_, k, 50, (0, 2, 4, 5, 7, 5, 4, 2))[j % 8], q(v * .62), 2.4, seed=1 + j % 5, pan=-.5 + .14 * (j % 8))
        i and P(t, 'timp', low(bs, 36), q(v * .45), 2., seed=1 + i % 5)
    MEL = ((62, 2), (64, 1), (69, 1), (76, 2.75), (74, 1.25), (78, 2), (76, 1.5), (73, .5), (74, 1.5), (71, .5), (69, 1.25), (73, .75))
    P(T, 'voice', tuple((m, n * b) for m, n in MEL), 1.1, 'a', ((0, .75), (1.6, .9), (2.2, 1.), (4.6, 1.), (6.2, .8), (7.4, .55), (7.9, 0)), 0., 7, h=.42, v=.3, g=1.05); t = T; prev = None                      # the voice from the golden record, with nothing between us any more
    for n_, (m, n) in enumerate(MEL):
        d = n * b; v = (.45, .45, .5, .72, .72, 1., .95, .9, .8, .7, .62, .55)[n_]; [P(t, 'strings', m + o, d * 1.05, v, att=.05 if n_ == 0 else min(.16, d * .3), rel=.45, bright=1.15, nv=18, frm=prev and prev + o, glide=.11, seed=sd(), pan=-.3 + .3 * (o == 0), g=g_) for o, g_ in ((12, 1.05), (0, .8))]; prev = m; t += d
    prev = None
    for x, m, n in ((1.5, 54, 1.5), (3, 52, 1), (4, 50, 1), (5, 54, 1), (6, 57, 1), (7, 54, 1), (8, 59, 1.5), (9.5, 57, .5), (10, 62, 1.5), (11.5, 61, .5), (12, 59, 2), (14, 55, 1.25), (15.25, 57, .75)): P(T + x * b, 'solo', ((m, n * b * 1.04),), .75, 1., .08, seed=61 + int(x), pan=.4, g=.9)                                             # and a cello under it that has its own mind
def earth():                                                                # 703-721 Earth. The theme once more while we fall round the world, from noon over Africa into the night over America; then only lamps, and the five notes of the first page. The last one is the Sun
    T = ARR['earth']; P(T, 'timp', 38, .4, 4., seed=2); P(T, 'pluck', 38, .7, 5., seed=2); P(T, 'pluck', 50, .6, 5., seed=3); pad(T, 3.4, 38, 'add', .52, 'sc', 62, 6, .12, sh=((0, 0), (.12, 1.), (1.4, .8), (2.4, .7), (3.4, 0)), vow=('a', 'u')); P(T, 'drone', 26, 3.6, .55, shape=((0, 0), (1., 1), (2.6, .9), (3.6, 0)), seed=1)
    P(T, 'strings', 74, 2.9, .5, shape=((0, 0), (.1, 1), (2.2, .6), (2.9, 0)), nv=10, frm=73, glide=.12, seed=5, pan=-.2)
    for t, m, v in ((T, 62, .5), (T + .9, 69, .35), (T + 1.7, 74, .3)): P(t, 'piano', m, v, 4., seed=2, v=.6)
    b = .4625; S = 705.5                                                   # the pulse of the rising Earth, taken up again
    CH = ((0, 4, 31, 'lyd', 43), (4, 2, 38, 'M', 42), (6, 2, 28, 'm9', 40), (8, 3, 35, 'm9', 35), (11, 2, 31, 'M', 43), (13, 3.2, 33, 'sus', 45))
    for i, (x, n, r_, k, bs) in enumerate(CH):
        t = S + x * b; d = n * b; v = (.62, .82, .92, 1., .86, .62)[i]; pad(t, d * 1.1, r_, k, v, 'sc', 64, 6, .3 if i == 0 else .14, vow=('u', 'a'), bass=False); [P(t, 'strings', m, d * 1.08, q(v), att=.3 if i == 0 else .12, bright=.75, seed=sd()) for m in (bs, bs - 12 if bs > 37 else bs)]; 0 < i < 5 and pad(t, d * 1.04, r_, k if k == 'M' else 'five', v * .6, 'h', att=.18)
        for j in range(int(round(n * 4))): P(t + j * b / 4, 'pluck', arp(r_, k, 50, (0, 2, 4, 5, 7, 5, 4, 2))[j % 8], q(v * .55 * (1 - .045 * max(0, x + j / 4 - 11.5))), 2.4, seed=1 + j % 5, pan=-.5 + .14 * (j % 8))
        i and P(t, 'timp', low(bs, 36), q(v * .42), 2., seed=1 + i % 5)
    MEL = ((74, 1.5), (76, .5), (81, 3), (79, 1), (78, 2), (76, 1), (74, 1), (78, 1.5), (76, .5), (78, 1), (81, 1.5), (76, 2.1)); t = S; prev = None
    for n_, (m, n) in enumerate(MEL):
        d = n * b; v = (.5, .55, .85, .85, .95, .9, .9, 1., .9, .85, .75, .5)[n_]; [P(t, 'strings', m + o, d * 1.05, v, att=.10 if n_ == 0 else min(.16, d * .3), rel=.5, bright=1.1, nv=18, frm=prev and prev + o, glide=.11, seed=sd(), pan=-.3 + .3 * (o == 0), g=g_) for o, g_ in ((12, .95), (0, .85))]; prev = m; t += d
    for x, m, n in ((1.5, 55, 1.5), (3, 57, 1), (4, 54, 2), (6, 55, 1), (7, 52, 1), (8, 59, 1.5), (9.5, 61, .5), (10, 62, 1), (11, 59, 2), (13, 57, 2.6)): P(S + x * b, 'solo', ((m, n * b * 1.04),), .75, 1., .08, seed=81 + int(x), pan=.4, g=.9)
    P(706., 'breath', 7.2, .4, 500., 2600., .5, 2.0, shape=((0, 0), (3., 1), (5.6, .7), (7.2, 0)), seed=8)
    P(712.4, 'drone', 26, 6.2, .5, shape=((0, 0), (1.4, 1), (5., .8), (6.2, .5)), seed=1); P(712.9, 'strings', 81, 5.1, .22, shape=((0, 0), (1.2, 1.), (4.2, .8), (5.1, .6)), nv=4, seed=17, h=.6, v=.3, pan=.3)       # one long high A, the edge of the night
    r = np.random.default_rng(6); [P(t, 'bell', int(r.choice([86, 93, 98, 90, 81, 88])), q(r.uniform(.12, .28)), 4., seed=sd4(), pan=r.uniform(-.8, .8), g=.7) for t in np.sort(r.uniform(712.9, 717.6, 13))]        # the lights, still on
    for t, m, v in ((714.1, 62, .5), (714.78, 64, .42), (715.42, 69, .48), (716.2, 76, .5)): P(t, 'piano', m, v, 6., seed=2, v=.8); P(t + .01, 'bell', m + 12, v * .4, seed=2)
    M = 718.05; [P(716.3, 'strings', m, M - 716.3, .55, shape=((0, 0), (1.2, .5), (M - 716.3 - .03, 1.), (M - 716.3, .8)), rel=.12, nv=10, seed=sd(), pan=p_) for m, p_ in ((57, -.4), (64, .3), (69, -.2), (73, .4))]
    for m, v in ((86, .62), (74, .6), (62, .5), (50, .5), (38, .6)): P(M, 'piano', m, v, 7., seed=2, v=.8); m > 60 and P(M + .01, 'bell', m + 12, v * .45, seed=2)
    P(M, 'timp', 38, .6, 4.5, seed=1); P(M, 'boom', .45, 36.7, 5., seed=2); P(M, 'gong', .3, 73., 8., seed=3); [P(M + .035 * j, 'pluck', m, .75 - .03 * j, 5., seed=1 + j % 5, pan=-.7 + .15 * j) for j, m in enumerate((38, 45, 50, 57, 62, 66, 69, 74, 78, 81))]
    pad(M, 7.6, 38, 'add', .9, 'sc', 66, 7, .10, sh=((0, 0), (.10, .75), (.7, 1.), (2.6, .7), (5., .35), (7.6, 0)), vow=('u', 'a')); [P(M, 'strings', m, 7.4, v, shape=((0, 0), (.12, .8), (.8, 1.), (3., .6), (5.6, .3), (7.4, 0)), nv=14, bright=1.1, seed=sd(), pan=p_, frm=f_, glide=.12) for m, v, p_, f_ in ((86, .5, -.2, 85), (78, .5, .3, 76), (74, .55, -.4, 73), (50, .6, .2, None), (38, .6, 0., None))]
    [P(M + z, 'bell', m, v, 5., seed=sd4(), pan=p_, g=.8) for z, m, v, p_ in ((.9, 93, .22, .5), (1.7, 90, .18, -.5), (2.7, 98, .15, .2), (3.9, 86, .14, -.2))]
SCENES = [(f, 0.) for f in (night, sunrise, lapse, neptune, saturn, jupiter, proxima, sun, solar, crossing)] + [(f, LATE) for f in (sirius, rigel, betelgeuse, supernova, neutron, vycma, m87, ton618, orion, milkyway, andromeda)] + [(jelly, 0.)] + [(f, LATE) for f in (virgo, laniakea, horizon, web, hollow, universe, touched, others, dark)] \
    + [(f, 0.) for f in (firstlight, firststars, ringworld, widebrim, ours, tenmillion, lighthouse, elegy, musicbox, voyager, heartofice, onitsside, rivers, farside, earthrise, earth)]
def write():
    for f, late in SCENES: _s[0] = 0; OFF[0] = late; f()
    OFF[0] = 0.

# =============================================================================================== the desk
# faders: one position per scene of plan.py, set by balance.py from what check.py measures
HOLE = []                                                                   # (from, seconds): short total gaps, added by the scenes themselves
# before the largest arrivals the players stop for a moment: (blow, how long, how deep). What they have played goes on ringing in the hall: cut that too, and it sounds like a fault
DUCK = [(13., .24, -20), (47., .10, -9), (56.4, .20, -26), (63.5, .06, -10), (87.2, .07, -16), (104., .14, -12), (108.4, .55, -34), (126., .07, -10), (141.7, .06, -8), (146.5, .26, -20), (151.5, .08, -10), (162., .24, -20), (170.6, .05, -8), (191., .12, -14), (213.5, .34, -28), (237., .12, -10), (247.296, 1.15, -60), (256.755, .26, -60), (276., .16, -10), (303., .50, -34), (333., .10, -12), (343.5, .36, -26), (401., .50, -26), (436., .20, -18), (446.5, .22, -22), (463.6, .08, -10), (466., .10, -12), (506., .18, -14), (536., .12, -10), (571., .86, -36),
        (617., .16, -16), (624.4, .10, -12), (630.5, .05, -7), (634., .20, -22), (635., .05, -10), (641.4, .09, -16), (695.6, .28, -20), (718.05, .09, -9)]
# and once there is nothing at all: (fades from, gone by, until)
MUTE = [(597.9, 599.45, 602.446)]
# where the hall may not ring on either: (what was played before it fades from, is down by, to what share; the wind outside comes back at)
CUT = [(344.40, 344.55, 0., 350.), (583.66, 583.86, .05, 584.5)]
def cut(t, a, b, left, back=None): u = np.clip((t - a) / (b - a), 0, 1); w = left + (1 - left) * (.5 + .5 * np.cos(np.pi * u)); return (w if back is None else np.maximum(w, np.interp(t, (back, back + .5), (0, 1)))).astype(np.float32)
def rests(t):
    c = np.zeros(len(t))                                                    # in dB
    for a, d, db in DUCK: u = np.interp(t, (a - d - .07, a - d + .09, a - .012, a - .004), (0, 1, 1, 0)); c += db * u * u * (3 - 2 * u)
    return (10 ** (c / 20)).astype(np.float32)
# every scene stands in its own room: (from, how much hall, how much of the vast one behind it)
ROOM = [(0, 1, 1.2), (13, 1, 1), (23, .45, .5), (31, 1, 1.2), (47, .9, .8), (56.4, .9, 1.6), (63.5, 1, .8), (74, .7, .7), (85.7, .3, .15), (88.7, 1.2, 1.5), (97.5, .3, .25), (104, .6, .4), (107.9, .8, .7), (108.39, 1., .9), (114.9, 1, 1.4), (138, 1, 1), (146.5, 1.25, 1.2), (151.5, .8, .6), (162, .6, .3), (170.6, .8, .5), (177, 1., 1.2), (183, .9, 1.6), (187, .7, .7), (191, 1., 1.), (193.4, .9, 1.5), (202.6, .45, .3), (213.5, .9, 1.2), (226, .8, .6), (237, .75, .4), (247.3, 1, 1), (251.5, .7, .5), (256.73, .12, 0), (263.95, .9, .8), (276, .8, .6), (286, .7, .8), (303, 1, 1.2), (318, .5, .35), (343.5, .8, 1.4), (352, 1, 1),
        (391, .85, .6), (407.7, 1.2, 1.5), (424, .6, .4), (436, 1, 1), (438.4, .6, .4), (446.5, 1.1, 1.1), (456, .4, .3), (463.6, .7, .6), (466, 1.5, 1.3), (489, .6, .4), (506, .75, .5), (513, .9, 1.1), (523, .8, 1.5), (536, .75, .7), (545, .7, 1.), (550, .6, .5), (553.2, .12, .04), (561., .5, .5), (566, .9, .8), (571, 1.1, 1), (575.4, 1.2, 1.5), (580., .7, .7), (584.48, 1., 1.3), (587.5, .8, .6), (602.44, 1.2, 1.3), (607.5, .8, 1.6), (612, .6, .4), (617., .8, 1.), (624.4, 1.3, .9), (628.3, .9, .6), (634., 1.25, 1.1), (641.38, .22, .08), (645., .6, .7), (648.2, .5, .3), (652.5, .7, 1.), (655.8, .45, .6), (662.2, .5, .4), (668.36, .9, 1.3), (677.4, .7, .8), (682.4, .4, .3), (687.88, .35, .5), (689., .9, 1.4), (695.6, 1.1, .8), (703., 1, 1.2)]
def room_at(t, k):
    pts = []; g0 = None
    for r in ROOM: g = r[k]; pts += [(max(0, r[0] - .14), g if g0 is None else g0), (r[0] - .02 if r[0] else .001, g)]; g0 = g
    return np.interp(t, *zip(*pts)).astype(np.float32)
# endless glissandi: (from, seconds, octaves a second at first and at last, level)
SLIDE = [(47.2, 9.1, -.10, -.55, .10), (151.5, 10.4, .10, .50, .10), (251.4, 5.25, -.25, -2.2, .17), (264.1, 4.6, 1.6, .10, .09), (287., 15.4, -.03, -.35, .09), (304., 14., -.03, -.06, .06), (562.5, 7.6, .05, 1.1, .12)]
def automation(n):
    t = np.arange(n) / SR; f = json.load(open('faders.json')); pts = []; g0 = None
    for a, name, _, ramp in plan.scenes(cues)[:-1]: d = f.get(name, 0.); pts += [(max(0, a - ramp), d if g0 is None else g0), (max(0, a - ramp) + ramp + .001, d)]; g0 = d
    g = 10 ** (np.interp(t, *zip(*pts)) / 20); front = g.copy()
    for a, d in HOLE: i = int(a * SR); k = int(d * SR); g[i:i + k] *= 10 ** (np.interp(np.arange(k), [0, .02 * SR, k - .002 * SR, k], [0, -40, -40, 0]) / 20)
    for a, b, c in MUTE: i, j, k = (int(x * SR) for x in (a, b, c)); u = np.linspace(0, 1, j - i); g[i:j] *= (1 - u) ** 2 * 10 ** (-u * 1.5); g[j:k] = 0.
    for a, b, c in MUTE: front[int(a * SR):int(c * SR)] = 0.
    return g.astype(np.float32), front.astype(np.float32)

FRONT = ('chirp', 'remains')                                                # heard even while everything else is taken away
SHORT = ('spic', 'taiko', 'snare', 'tick', 'boom', 'crash', 'gong', 'pluck', 'bell', 'stab', 'piano', 'crystal', 'mallet', 'clank', 'timp', 'pulsar', 'beam')
@functools.lru_cache(maxsize=900)
def make(ins, a, k): return getattr(E, ins)(*a, **dict(k))
def trimmed(x, t0):                                                         # a player who began before a CUT stops with it
    for a, b, left, _ in CUT:
        if t0 < a + .01 < t0 + x.shape[1] / SR: x = x * cut(t0 + np.arange(x.shape[1]) / SR, a, b, left)
    return x
def job(evs):
    parts = []; t0 = evs[0][0]; end = 0
    for t, ins, a, k, g, pan, h, v in evs: x = make(ins, a, k) if ins in SHORT else getattr(E, ins)(*a, **dict(k)); x = trimmed(x, t) if ins not in FRONT else x; parts.append((int(round((t - t0) * SR)), x, a[0] if ins == 'rev' else ins, g, pan, h, v)); end = max(end, parts[-1][0] + x.shape[1])
    out = np.zeros((4, 2, end), np.float32)
    for o, x, ins, g, pan, h, v in parts:
        L, H, Vv = MIX[ins]; pan = float(np.clip(pan, -1, 1)); p = np.array([[min(1., 1 - pan)], [min(1., 1 + pan)]], np.float32) ** .8; y = x * p * (L * g); e = o + x.shape[1]
        out[3 if ins in FRONT else 0, :, o:e] += y; out[1, :, o:e] += y * (H if h is None else h); vv = Vv if v is None else v
        if vv: out[2, :, o:e] += y * vv
    return int(round(t0 * SR)), out
def main():
    global cues
    a, b = (float(sys.argv[4]), float(sys.argv[5])) if len(sys.argv) > 5 else (0., LEN)
    cues = json.load(open(sys.argv[1])); write(); ev = sorted((e for e in EV if a - 14 < e[0] < b), key=lambda e: e[0]); N = int(LEN * SR); print(len(ev), 'events', flush=True); assert min(e[0] for e in ev) >= 0; bus = [np.zeros((2, N + SR * 26), np.float32) for _ in range(4)]
    ch, cur = [], []
    for e in ev:
        if cur and (len(cur) >= 260 or e[0] - cur[0][0] > 14): ch.append(cur); cur = []
        cur.append(e)
    ch.append(cur)
    with mp.get_context('spawn').Pool(8) as pool:
        for o, x in pool.imap_unordered(job, ch):
            for i in range(4): bus[i][:, o:o + x.shape[2]] += x[i]
    # from here on only the asked-for part, with twelve seconds before it for the rooms to fill
    i0 = max(0, int((a - 12) * SR)); i1 = min(N, int(b * SR)); bus = [x[:, i0:i1].copy() for x in bus]; n = i1 - i0; t = np.arange(i0, i1) / SR; sp = np.interp(t, np.arange(len(cues['speed'])) / 10, np.convolve(cues['speed'], np.ones(7) / 7, 'same'))
    # the air moving past: noise steered by the camera's real speed
    k = np.clip(sp / 1.9, 0, 1) ** 1.2 * np.interp(t, (598, 602, 611, 616, 640, 652, 659, 661.5, 672.7, 674.6, 686, 687.6, 703, 708, 711, 713.4), (1, 0, 0, .55, .45, .30, .15, 0, 0, .14, .12, 0, 0, .5, .4, 0)); w = E.svf(E.noise(n, 77), 170 + 1500 * k, .9, 1); w2 = E.svf(E.noise(n, 78), 900 + 5200 * k, 1.4, 1); air = ((w * .55 + w2 * .10 * k) * (.008 + .30 * k)).astype(np.float32)
    for z in CUT: air *= cut(t, *z)
    bus[0] += air; bus[1] += air * .3
    for f, d, r0, r1, g in SLIDE:
        if f + d < i0 / SR or f > i1 / SR: continue
        m = int(d * SR); x = E.risset(m, r0, 30., 8, 3.6, 1.35, .45, 5, r1).astype(np.float32) * g * E.env(m, (0, 0), (min(4., d * .4), .8), (d - .06, 1), (d, 0)); i = int(f * SR) - i0; p, z = max(0, -i), min(m, n - i); bus[0][:, i + p:i + z] += x[:, p:z]; bus[1][:, i + p:i + z] += x[:, p:z] * .5
    c = rests(t); bus[0] *= c; bus[1] *= c; bus[2] *= c                       # before the rooms, not after
    rooms = E.room([4.6, 4.2, 3.7, 3.0, 2.0, 1.1], .026, .035, 1), E.room([9., 10., 9., 7., 4.5, 2.], .06, .25, 2, .8); hall, void = (E.convolve(bus[1 + i], r) for i, r in enumerate(rooms))
    for a_, b_, left, _ in CUT:                                              # and what the rooms still hold of them goes too: it is worked out once more on its own and taken away, so that whoever plays next finds an empty hall
        i, j = int(a_ * SR) - i0, int(b_ * SR) - i0; s = max(0, i - 12 * SR); e = min(n, j + 12 * SR)
        if j <= 0 or i >= n: continue
        for y, q, r in ((hall, bus[1], rooms[0]), (void, bus[2], rooms[1])): z = np.zeros((2, e - s), np.float32); z[:, :min(j, e) - s] = q[:, s:min(j, e)]; m = max(i, 0); y[:, m:e] -= E.convolve(z, r)[:, m - s:] * (1 - cut(t[m:e], a_, b_, left))
    x = bus[0] + hall * 1.25 * room_at(t, 1) + void * 1.6 * room_at(t, 2); fr = bus[3]; del hall, void, bus
    eq = (('hp', 24, .7), ('ls', 95, .7, -2.5), ('pk', 260, .8, -2.), ('pk', 3200, .8, 2.), ('hs', 7000, .7, 3.)); g, f = automation(N); x = E.fil(x, *eq) * g[i0:i1] + E.fil(fr, *eq) * f[i0:i1]; master(x, sys.argv[2], a, i0)
LEVEL = .62
def report(x, i0):                                                         # how hard each loud scene leans on the clipper
    m = np.abs(x).max(0); o = []
    for (a, n, *_), (b, *_) in zip(plan.scenes(cues), plan.scenes(cues)[1:]):
        y = m[max(0, int(a * SR) - i0):max(0, int(b * SR) - i0)]
        if len(y) and (y > .8).mean() > .002: o.append(f'{n} {100 * (y > .62).mean():.1f}/{100 * (y > 1).mean():.2f}% {y.max():.1f}')
    print('over .62 / over 1, peak:', '; '.join(o))
def master(x, out, a, i0):
    from scipy.io import wavfile
    x = x * LEVEL; raw = np.abs(x).max(); x = E.glue(x.copy(), .24, 1.6, .06, .5); report(x, i0); x = np.where(np.abs(x) > .62, np.sign(x) * (.62 + .5 * np.tanh((np.abs(x) - .62) / .5)), x).astype(np.float32); x = E.limiter(x, .745, .14, E.between(x))
    f = E.env(int(LEN * SR), (0, 0), (.05, 1), (722.4, 1), (726.4, 0))[i0:i0 + x.shape[1]]; x = (x * f)[:, int(a * SR) - i0:]; r = np.random.default_rng(1); d = (r.random(x.T.shape) - r.random(x.T.shape)) * (np.abs(x.T) > 0); wavfile.write(out, SR, np.clip(np.round(x.T * 32767 + d), -32767, 32767).astype(np.int16)); print('peak before the desk %.2f, after %.3f' % (raw, np.abs(x).max()))
def void(out):                                                             # the sound of standing still out here: a sixteen-second loop
    from scipy.io import wavfile
    n = 34 * SR; x = np.zeros((2, n), np.float32); w = np.zeros((2, n), np.float32); r = np.random.default_rng(3)
    def add(t, y, g, h): i = int(t * SR); e = min(n, i + y.shape[1]); x[:, i:e] += y[:, :e - i] * g; w[:, i:e] += y[:, :e - i] * h
    for m, g in ((26, .5), (38, .28)): add(0, E.drone(m, 34, 1., ((0, 1), (34, 1)), seed=m), g, .1)
    for i in range(9): add(i * 4 - 1 if i else 0, E.choir((62, 57, 64, 50, 69)[i % 5], 5, .5, 'm', 'u', att=2.2, rel=3., seed=i + 1), .10, .5); add(i * 3.7, E.cluster(74 + 3 * (i % 3), 82 + 2 * (i % 4), 6, .4, slide=(-1) ** i * 2., seed=i + 90), .012, .16)
    for t in np.sort(r.uniform(0, 30, 12)): add(t, E.bell(int(r.choice([74, 81, 86, 88, 93])), .4, seed=int(t * 9) + 1), .01, .16)
    y = x + E.convolve(w, E.room([9., 10., 9., 7., 4.5, 2.], .06, .25, 2, .8)) * 1.4; L, f = 16 * SR, 4 * SR; y = y[:, 10 * SR:]; k = np.sqrt(np.linspace(0, 1, f)).astype(np.float32); z = y[:, :L].copy(); z[:, :f] = y[:, :f] * k + y[:, L:L + f] * k[::-1]
    z = np.concatenate([z[:, -SR // 2:], z, z[:, :SR]], 1); z *= .062 / np.sqrt(np.mean(z ** 2)); wavfile.write(out, SR, (np.clip(z.T, -1, 1) * 32767).astype(np.int16)); print('void', z.shape[1] / SR, 's, peak', np.abs(z).max(), 'seam', np.abs(z[:, SR // 2 + L] - z[:, SR // 2]).max())
if __name__ == '__main__':
    if sys.argv[3] != '-': void(sys.argv[3])
    main()
