"""One pulse for the whole film. Between two moments that must fall on a beat the tempo is whatever fits a whole number of beats; the numbers are chosen so that it never leaves the neighbourhood of 72 and moves as little as possible from one stretch to the next."""
import numpy as np
A = [('night', 0), ('sunrise', 13), ('let time run', 23), ('magnetic field', 31), ('fall', 47), ('inside Neptune', 56.4), ('burst', 63.5), ('Saturn', 74), ('rings', 87.2), ('Jupiter', 104), ('great blow', 108.4), ('red dwarf', 115), ('flare', 126), ('Sun', 141.7), ('arches', 146.5), ('eruption', 151.5), ('Solar System', 162), ('giants', 170.6), ('flight', 183), ('Sirius', 191), ('dead star', 193.4), ('Rigel', 213.5), ('boils', 226), ('Betelgeuse', 237), ('SUPERNOVA', 247.3), ('dive', 251.5), ('neutron star', 256.755), ('flung out', 263.922), ('VY CMa', 276), ('thread', 286), ('M87*', 303), ('TON 618', 333), ('merger', 343.5), ('into Orion', 352), ('Orion', 366), ('star ignites', 371.1), ('home galaxy', 391), ('MILKY WAY', 401), ('bubbles', 407.7), ('gap', 421), ('dance', 424), ('first pass', 436), ('one galaxy', 446.5), ('jellyfish', 456), ('Virgo', 466), ('bent light', 472), ('rivers', 489), ('Laniakea', 506), ('horizon', 513), ('one note', 523), ('web', 536), ('hollow', 544.6), ('answers', 561), ('UNIVERSE', 571), ('alone', 576), ('touch', 584.5), ('lights out', 590), ('SILENCE', 599.5), ('first light', 602.45), ('first stars', 609.05), ('Hoag', 617), ('Sombrero', 624.4), ('ours', 630.5), ('Omega', 635), ('Crab', 641.4), ('Helix', 648.4), ('TRAPPIST', 655.8), ('Voyager', 662.6), ('Sun again', 668.2), ('Pluto', 672.7), ('Uranus', 677.4), ('Mars', 682.7), ('far side', 687.9), ('EARTHRISE', 695.6), ('Earth', 703), ('lamps', 712.9), ('morning', 718.05), ('end', 727)]
WANT = {'neutron star': 67.19, 'SILENCE': None}                               # three turns of the neutron star are two beats
def solve(base=72.):
    n = len(A) - 1; cand = []
    for i in range(n):
        d = A[i + 1][1] - A[i][1]; b = WANT.get(A[i][0], base) or base; k0 = d * b / 60; cand.append([(k, 60 * k / d) for k in range(max(1, int(k0) - 2), int(k0) + 4)])
    cost = [{} for _ in range(n)]
    def own(i, k, t): b = WANT.get(A[i][0], base) or base; return 9 * (t / b - 1) ** 2 * min(8, k) / 8 * 10 + (0 if k % 4 == 0 else .035 if k % 2 == 0 else .16)
    for i in range(n):
        for k, t in cand[i]:
            c = own(i, k, t); cost[i][k] = (c, None) if not i else min(((cost[i - 1][q][0] + 14 * (np.log(t / u)) ** 2 + c, q) for q, u in cand[i - 1]))
    k = min(cost[-1], key=lambda x: cost[-1][x][0]); ks = [k]
    for i in range(n - 1, 0, -1): k = cost[i][k][1]; ks.append(k)
    return ks[::-1]
BEATS = solve(); T0 = {a: t for a, t in A}; START = np.cumsum([0] + BEATS); _t = np.array([t for _, t in A])
BEAT0 = {a: int(b) for (a, _), b in zip(A, START)}
def at(beat): return np.interp(beat, START, _t)                              # seconds of a beat counted from the first bar
def beats(sec): return np.interp(sec, _t, START)
if __name__ == '__main__':
    for (a, t), (_, u), k in zip(A, A[1:], BEATS): print(f'{t:8.2f} {a:16} {k:3} beats at {60 * k / (u - t):5.1f}')
    print('beats in all', START[-1])
