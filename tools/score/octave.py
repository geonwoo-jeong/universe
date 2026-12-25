# the names give the note but count octaves differently from one instrument to the next: the most common difference within an instrument is taken as right, and single notes heard an octave off are put back
import json, collections, re
from lib import NOTE, PC, HERE, SETS
I = json.load(open(HERE + '/index.json'))
for n in SETS:
    d = []
    for s in I[n]:
        g = list(NOTE.finditer(s['b'].replace('_', ' ')))
        if g: q = g[-1]; s['nm'] = 12 * (int(q[3]) + 1) + PC[q[1]] + (q[2] == '#') - (q[2] == 'b'); d.append(round((s['m'] - s['nm']) / 12))
    if not d: print(n, 'names without notes', [s['b'] for s in I[n]][:3]); continue
    o = collections.Counter(d).most_common(3); k = o[0][0]; fixed = 0
    for s in I[n]:
        if 'nm' in s and round((s['m'] - s['nm']) / 12) != k: s['m'] += 12 * (k - round((s['m'] - s['nm']) / 12)); fixed += 1
    ms = sorted({round(s['m']) for s in I[n]}); print(f'{n:8} octave offsets {o} moved {fixed}; now {ms[0]}-{ms[-1]} gap {max(b - a for a, b in zip(ms, ms[1:]))}')
json.dump(I, open(HERE + '/index.json', 'w'))
