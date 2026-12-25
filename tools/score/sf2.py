"""Takes single instruments out of a SoundFont: their samples, loops, root keys and key ranges."""
import struct, numpy as np, json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
def chunks(b, o, e):
    while o + 8 <= e: k = b[o:o + 4]; n = struct.unpack_from('<I', b, o + 4)[0]; yield k, o + 8, n; o += 8 + n + (n & 1)
def load(path):
    b = np.memmap(path, np.uint8, 'r'); raw = bytes(b[:12]); assert raw[:4] == b'RIFF'; D = {}
    mv = memoryview(b)
    def ch(o, e):
        while o + 8 <= e: k = bytes(mv[o:o + 4]); n = struct.unpack('<I', mv[o + 4:o + 8])[0]; yield k, o + 8, n; o += 8 + n + (n & 1)
    for k, o, n in ch(12, len(b)):
        if k == b'LIST':
            for q, p, m in ch(o + 4, o + n): D[q] = (p, m)
    T = lambda k, f: [struct.unpack_from(f, mv, D[k][0] + i) for i in range(0, D[k][1] - struct.calcsize(f) + 1, struct.calcsize(f))]
    return b, D, dict(phdr=T(b'phdr', '<20sHHHIII'), pbag=T(b'pbag', '<HH'), pgen=T(b'pgen', '<HH'), inst=T(b'inst', '<20sH'), ibag=T(b'ibag', '<HH'), igen=T(b'igen', '<HH'), shdr=T(b'shdr', '<20sIIIIIBbHH'))
s16 = lambda v: v - 65536 if v > 32767 else v
def zones(h, prog, bank=0):
    P = h['phdr']; i = next(i for i, p in enumerate(P[:-1]) if p[1] == prog and p[2] == bank); out = []
    for pb in range(P[i][3], P[i + 1][3]):
        g = dict(h['pgen'][h['pbag'][pb][0]:h['pbag'][pb + 1][0]])
        if 41 not in g: continue
        I = h['inst'][g[41]], h['inst'][g[41] + 1]; base = {}
        for ib in range(I[0][1], I[1][1]):
            q = dict(h['igen'][h['ibag'][ib][0]:h['ibag'][ib + 1][0]])
            if 53 not in q: base = q; continue
            z = {**base, **q}; s = h['shdr'][z[53]]; kr = z.get(43, 127 << 8); out.append(dict(name=s[0].split(b'\0')[0].decode('latin1'), a=s[1], b=s[2], la=s[3], lb=s[4], sr=s[5], root=(z[58] if z.get(58, 65535) < 128 else s[6]) - s16(z.get(51, 0)) - (s16(z.get(52, 0)) + s[7]) / 100, lo=kr & 255, hi=kr >> 8, pan=s16(z.get(17, 0)), vel=z.get(44, 127 << 8)))
    return P[i][0].split(b'\0')[0].decode('latin1'), out
if __name__ == '__main__':
    b, D, h = load(HERE + '/lib/MuseScore_General.sf2'); so = D[b'smpl'][0]; idx = json.load(open(HERE + '/index.json')) if os.path.exists(HERE + '/index.json') else {}
    for prog, nm in ((52, 'aah'), (53, 'ooh'), (48, 'str1'), (49, 'str2')):
        n, z = zones(h, prog); print(nm, n, len(z), 'zones'); seen = {}
        for i, q in enumerate(z):
            x = np.frombuffer(bytes(b[so + 2 * q['a']:so + 2 * q['b']]), '<i2').astype(np.float32) / 32768; key = f'{nm}_{i}'; np.save(HERE + '/cache/' + key, np.stack([x, x]))
            d = dict(f=key, m=q['root'] + 12 * np.log2(48000 / q['sr']), l=1, n=len(x), rms=float(np.sqrt((x ** 2).mean())), pk=float(np.abs(x).max()), b=q['name'], la=q['la'] - q['a'], lb=q['lb'] - q['a'], lo=q['lo'], hi=q['hi'], pan=q['pan'] / 500, sr=q['sr']); idx.setdefault(nm, []); idx[nm] = [y for y in idx[nm] if y['f'] != key] + [d]
        print('  ', [(q['name'], q['lo'], q['hi'], round(q['root'], 2), round((q['b'] - q['a']) / q['sr'], 1), q['pan']) for q in z][:14])
    json.dump(idx, open(HERE + '/index_sf.json', 'w'))
