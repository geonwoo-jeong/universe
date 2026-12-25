import numpy as np, piece as P
from tempo import A, beats
EV = P.write(); name = lambda t: [n for n, a in A if a <= t + .05][-1]; PN = 'C C# D Eb E F F# G Ab A Bb B'.split(); out = {}
for e in EV:
    if e[0] != 'note' or e[2] not in ('mel', 'pls', 'cho', 'str', 'brs'): continue
    d = e[3]; b = float(beats(e[1] + .02)); l = float(beats(e[1] + d['d'])) - b; b0 = b
    while b < b0 + l - .3:
        r, q = P.chord_at(b + .05); c = {(r + i) % 12 for i in P.Q[q]}; pc = round(d['m']) % 12; end = min(b0 + l, next((a for a, *_ in P.CHORDS if a > b + .06), 9999)); hold = end - b
        if pc not in c and any((pc - x) % 12 in (1, 11) for x in c) and hold >= (1.5 if e[2] == 'mel' else 1.2) and e[2] != 'pls': k = (name(e[1]), round(b, 1), PN[pc], PN[r] + q, e[2]); out.setdefault(k, [0, 0.]); out[k][0] += 1; out[k][1] = round(hold, 1)
        b = end
for k, v in out.items(): print(k, 'players', v[0], 'beats', v[1])
