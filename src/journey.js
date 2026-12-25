// The itinerary. Radii are measured values in km. Bodies are laid out side by side
// at true relative size (distances between them are compressed); from the Milky Way
// outward, positions follow the real sky wherever a catalogue exists.
import { V, DEG, spline, clamp, smooth, lerp, mvec } from './math.js';
import * as duel from './encounter.js';
import { descend, flight, HOMEWARD } from './descent.js';

export const LY = 9.4607e12, MPC = 3.0857e19, RSUN = 695700, AU = 1.495979e8;
export const SUN_AZ = 60 * DEG, SUN_EL = 12 * DEG;
export const dirVec = (az, el) => [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
export const SUN = dirVec(SUN_AZ, SUN_EL);

// id, radius (km), offset from previous body in units of THIS radius
const B = [
  ['earth', 6371, [0, 0, 0]],
  ['neptune', 24764, [-1.52, 0.09, -1.02], 1.2],             // close enough that its limb slides in beside a whole Earth
  ['saturn', 60268, [-3.0, -0.28, -1.1], 1.0],
  ['jupiter', 71492, [-4.15, 0.25, -1.0]],
  ['proxima', 0.1542 * RSUN, [-2.6, -0.1, -1.35], 7, [-0.78, 0, -5.54]],            // waits exactly behind Jupiter and rises over its limb
  ['sun', RSUN, [2.65, 0.22, 0.45]],
  ['sirius', 1.711 * RSUN, [2.2, 0.0, -0.7]],
  ['rigel', 78.9 * RSUN, [-1.35, 0.2, -0.75], 3],
  ['betelgeuse', 764 * RSUN, [1.4, -0.12, -0.75]],
  ['vycma', 1420 * RSUN, [-2.2, 0.1, -1.0]],
  ['m87bh', 1.919e10, [3.0, -1.6, -2.4]],          // Schwarzschild radius, 6.5e9 Msun (EHT 2019)
  ['ton618', 1.2019e11, [-19, 2, -5.5], 1.1],         // 4.07e10 Msun (Ge et al. 2019)
  ['orion', 12 * LY, [0, 0, 0]],
  ['milkyway', 50000 * LY, [0, 0, 0]],
  ['andromeda', 76000 * LY, [0, 0, 0]],
  ['cluster', 1.5 * MPC, [0, 0, 0]],
  ['laniakea', 80 * MPC, [0, 0, 0]],
  ['web', 190 * MPC, [0, 0, 0]],
  ['universe', 14250 * MPC, [0, 0, 0]],
];
// Three pockets in the itinerary. Inside them the journey's own clock all but stops while the camera goes somewhere else:
// out over the whole Solar System, down to the neutron star a supernova leaves behind, and on past the last light. `film` seconds include them, `journey` seconds do not.
export const LATE = 20, POCKET = { sol: { at: 160, len: LATE, w: 3 }, star: { at: 231 + LATE, len: 15, w: 3 }, dark: { at: 554 + LATE, len: 13, w: 3 } }, HOMEBOUND = 1000;
const grow = (x, w) => { if (x <= 0) return 0; const u = x / w; return u < 1 ? w * (u ** 3 - u ** 4 / 2) : x - w / 2; }, held = (T, p) => grow(T - p.at, p.w) - grow(T - p.at - p.len, p.w);
export const toJourney = T => { const p = POCKET.star, d = POCKET.dark; return T - held(T, POCKET.sol) - held(T, p) - (T > d.at + p.len ? T - d.at - p.len : 0); };
export const toFilm = j => { if (j <= POCKET.sol.at) return j; let a = j, b = j + POCKET.sol.len + POCKET.star.len; for (let i = 0; i < 44; i++) { const m = (a + b) / 2; if (toJourney(m) < j) a = m; else b = m; } return (a + b) / 2; };
export const bodies = {};
export const order = B.map(b => b[0]);
B.forEach(([id, R, off, far = 7, behind], i) => { bodies[id] = { id, i, R, off, far, behind, pos: [0, 0, 0], here: 0 }; });

// ---- galactic, supergalactic and world frames. North galactic pole tilts gently toward the viewer;
// from the Milky Way outward every direction below is the measured one.
const GN = V.norm([-.25, .96, .10]), GY = V.norm(V.mad([0, 0, -1], GN, -V.dot([0, 0, -1], GN))), GX = V.cross(GY, GN);
export const gal = (l, b) => { l *= DEG; b *= DEG; const y = Math.cos(l) * Math.cos(b), x = -Math.sin(l) * Math.cos(b), z = Math.sin(b); return [0, 1, 2].map(i => GX[i] * x + GY[i] * y + GN[i] * z); };
const SZ = gal(47.37, 6.32), SX = gal(137.37, 0), SY = V.cross(SZ, SX);
export const SG = { X: SX, Y: SY, Z: SZ };
export const sg = (l, b, d) => { l *= DEG; b *= DEG; const q = [Math.cos(b) * Math.cos(l) * d, Math.cos(b) * Math.sin(l) * d, Math.sin(b) * d]; return [0, 1, 2].map(i => SX[i] * q[0] + SY[i] * q[1] + SZ[i] * q[2]); };
export const GAL_ROWS = [...GX, ...GY, ...GN];                              // columns = galaxy axes: local -> world
export const GAL_LB = [GY, V.mul(GX, -1), GN];                              // l=0, l=90, b=90
export const SUN_IN_DISC = -26700 / 50000;
export const M87_DIR = sg(102.88, -2.35, 1), M31_DIR = gal(121.17, -21.57);
const u31 = M31_DIR, p31 = V.norm(V.cross(u31, V.norm([.35, .8, -.5]))), n31 = V.norm(V.mad(V.mul(u31, -Math.cos(77.3 * DEG)), p31, Math.sin(77.3 * DEG)));
const y31 = V.norm(V.mad(u31, n31, -V.dot(u31, n31)));
export const M31_ROWS = [...V.cross(y31, n31), ...y31, ...n31];
// The Local Group besides the two big spirals: galactic l, b, distance and half-width in kpc, look (0 dwarf spheroidal, 1 irregular, 2 spiral)
export const LOCAL = [[280.5, -32.9, 50, 6.5, 1], [302.8, -44.3, 62, 4.2, 1], [133.6, -31.3, 840, 13, 2], [25.3, -18.4, 460, 3, 1], [119, -3.3, 798, 2.6, 1], [129.7, -60.6, 755, 3.2, 1], [75.9, -73.6, 933, 3, 1],
  [119.8, -14.3, 712, 3.2, 0], [120.8, -14.5, 617, 3, 0], [226, 49.1, 254, 2.4, 0], [220.2, 67.2, 233, 2.3, 0], [196.9, 52.4, 800, 2.4, 1], [237.1, -65.7, 147, 2.6, 0], [287.5, -83.2, 86, 2.4, 0], [86.4, 34.7, 76, 2.3, 0],
  [105, 44.8, 78, 2.3, 0], [260.1, -22.2, 106, 2.3, 0], [243.5, 42.3, 86, 2.4, 0], [272.2, -68.9, 415, 2.3, 0], [322.9, -47.4, 887, 2.3, 0], [101.5, -72.9, 755, 2.3, 0], [94.8, -43.6, 920, 2.4, 1], [34, -31.3, 1070, 2.3, 1],
  [121.7, -24.8, 745, 2.5, 0], [128.9, -29.2, 652, 2.6, 0], [119.4, -26.3, 748, 2.3, 0], [126.2, -15.1, 773, 2.3, 0], [106, -36.3, 783, 2.3, 0], [109.5, -9.9, 762, 2.4, 0], [262.1, 23.1, 1300, 4, 1], [246.1, 39.9, 1430, 2.8, 1], [233.2, 43.8, 1430, 2.8, 1]]
  .map(([l, b, d, r, kind]) => ({ pos: V.mul(gal(l, b), d / 1000), r: r / 1000, kind }));
const absolute = {                                                              // relative to the Sun, km
  milkyway: V.mul(GY, 26700 * LY), andromeda: V.mul(M31_DIR, 2.54e6 * LY), cluster: V.mul(M87_DIR, 16.5 * MPC),
  laniakea: sg(170, 0, 1).map((_, i) => (SX[i] * -47 + SY[i] * 22) * MPC), web: [0, 0, 0], universe: [0, 0, 0],
};

// t, body, distance (in body radii), azimuth, elevation, frame shift x/y, look-up, roll, exposure, d(lnD)/dt
export const K = [
  // t     id           D      az    el    sx     sy    look  roll  exp   drift
  [0,    'earth',      1.064, -99,  45,   0.00, -0.10, 67.5, 58,  0.92, 0.0002],   // twelve seconds of night: the Sun comes up with the orchestra, at 13
  [13,   'earth',      1.068, -74.5, 44,   0.00, -0.10, 66.8, 74,  0.88, 0.003],
  [25,   'earth',      1.75,  -38,  28,   0.05, -0.05, 27.0, 55,  0.42, 0.07],
  [36,   'earth',      3.55,  -16,  11,   0.26,  0.00,  0.0, 6,   0.32, 0.02],
  [45,   'earth',      4.40,  -8,   8,    0.22,  0.00,  0.0, 0,   0.32, 0.03],
  [55.5, 'neptune',    1.075, -30,  9,    0.00,  -0.10, 60.0, 24, 0.50, -0.085, 1.0],  // it falls: the limb rises and leaves the picture
  [56.4, 'neptune',    0.9992, -27,  13,   0.00,  -0.08, 62.0, 18, 0.48, null, 1.0],     // through the cloud tops, on the score's blow
  [57.7, 'neptune',    0.970, -23,  17,   0.00,  -0.04, 82.0, 9, 0.46, null, 1.0],
  [60.0, 'neptune',    0.9655, -16, 21,   0.00,  -0.02, 90.0, 4, 0.46, null, 1.0],     // between the last two decks
  [62.2, 'neptune',    0.972, -10,  25,   0.00,  -0.04, 97.0, -2, 0.46, null, 1.0],
  [63.5, 'neptune',    0.9955, -6,   26,   0.00,  -0.08, 92.0, -6, 0.44, null, 1.0],     // out again
  [64.5, 'neptune',    1.12,  -3,   25,   0.00,  -0.12, 68.0, -10, 0.42, null, 1.0],
  [69.6, 'neptune',    3.90,  6,    6,    0.00,  0.00,  0.0, 0,   0.42, 0.05, 1.6],     // the Earth whole beside it
  [71.2, 'neptune',    4.25,  7,    6,    0.00,  0.00,  0.0, 0,   0.42, 0.05, 1.6],
  [80,   'saturn',     2.75,  -18,  24,   0.08,  -0.06, 6.0, 12,  0.40, 0.0, 1.15],
  [87.5, 'saturn',     2.02,  -4,   -20,  0.10,  0.00,  3.0, -7,  0.44, 0.012, 1.0],   // through the plane of the rings
  [93,   'saturn',     3.30,  4,    -24,  0.14,  0.00,  0.0, -4,  0.46, 0.05, 1.3],
  [104,  'jupiter',    2.55,  -27,  -14,  0.30,  0.16,  0.0, 6,   0.36, 0.02, 1.3],   // from below, with the southern limb in view: that is where the comet strikes
  [110,  'jupiter',    2.95,  -10,  -9,   0.27,  0.13,  0.0, 3,   0.36, 0.05, 1.5],
  [114,  'jupiter',    4.10,  8,    0,    0.20,  0.00,  0.0, 0,   0.36, 0.03],
  [126,  'proxima',    3.40,  -8,   3,    0.26,  0.00,  0.0, 0,   0.55, 0.02],
  [134,  'proxima',    4.30,  2,    2,    0.20,  0.00,  0.0, 0,   0.55, 0.03],
  [146.5,'sun',        1.62,  -20,  12,   0.10,  -0.16, 26.0, -14,  0.40, 0.03, 1.0],     // in under the arches
  [152,  'sun',        2.10,  -6,   8,    0.14,  -0.10, 12.0, -13,  0.40, 0.09, 1.1],
  [160,  'sun',        4.10,  8,    2,    0.20,  0.00,  0.0, -11,   0.42, 0.04, 1.6],
  [171,  'sirius',     3.00,  -4,   2,    0.54,  0.00,  0.0, -8,   0.34, -0.10],
  [173.6,'sirius',     2.35,  -1,   2,    0.60,  0.00,  0.0, -8,   0.34, 0.0],     // close by, and out of the picture: it belongs to the dead star now, see `aside`
  [179.4,'sirius',     2.60,  4,    3,    0.60,  0.00,  0.0, -8,   0.34, 0.04],
  [183,  'sirius',     5.60,  9,    3,    0.50,  0.00,  0.0, -6,   0.34, 0.38],
  [193,  'rigel',      3.30,  -8,   4,    0.26,  0.00,  0.0, 0,   0.34, 0.02],
  [203,  'rigel',      4.40,  4,    2,    0.20,  0.00,  0.0, 0,   0.34, 0.03],
  [217,  'betelgeuse', 2.90,  -10,  5,    0.26,  0.00,  0.0, -8,   0.46, 0.02],
  [229,  'betelgeuse', 3.80,  4,    2,    0.20,  0.00,  0.0, -7,   0.46, 0.03],
  [241,  'vycma',      1.72,  -10,  4,    0.40,  0.00,  0.0, 0,   0.46, 0.035],   // so close that the limb is a horizon
  [251,  'vycma',      4.10,  4,    3,    -0.06,  0.00,  0.0, 0,   0.46, 0.05],
  [254,  'vycma',      5.00,  4,    3,    -0.05,  0.00,  0.0, 0,   0.46, 0.11],
  [268,  'm87bh',      17.0,  -14,  7,    0.18,  0.00,  0.0, -8,  0.55, 0.02],
  [283,  'm87bh',      23.0,  14,   11,   0.14,  0.00,  0.0, -3,  0.55, 0.03],
  [298,  'ton618',     27.0,  -10,  9,    0.21,  0.00,  0.0, 6,   0.50, 0.02],
  [308.2,'ton618',     22.0,  9,    12,   0.18,  0.00,  0.0, 3,   0.50, 0.0],      // close to the two when they touch; the blow throws the camera out again
  [312,  'ton618',     40.0,  16,   13,   0.18,  0.00,  0.0, 2,   0.50, 0.05],
  [331,  'orion',      1.90,  -20,  6,    0.10,  0.00,  0.0, 0,   0.95, 0.02],
  [345,  'orion',      3.10,  8,    12,   0.10,  0.00,  0.0, 0,   0.95, 0.06],
  [366,  'milkyway',   2.55,  -16,  40,   0.14,  0.00,  0.0, 0,   0.95, 0.02],
  [377,  'milkyway',   3.20,  2,    26,   0.12,  0.00,  0.0, 0,   0.95, 0.03],
  [386,  'milkyway',   4.60,  -22,  -15,  0.06,  0.00,  0.0, 0,   0.95, 0.16],   // turn to look back at home before leaving it
  [400,  'andromeda',  3.00,  -32,  -32,  0.02,  0.00,  0.0, 0,   0.95, 0.03],
  [409,  'andromeda',  3.60,  -30,  -42,  0.00,  0.00,  0.0, 0,   0.95, 0.03],
  [420.5,'andromeda',  4.60,  -20,  -61,  0.04,  -0.44,  0.0, 0,   0.95, 0.01],
  [431,  'cluster',    0.085, -6,   -68,  0.18,  0.00,  0.0, 0,   0.95, 0.04],
  [441,  'cluster',    0.42,  18,   -62,  0.10,  0.00,  0.0, 0,   1.00, 0.16],
  [452,  'cluster',    1.35,  32,   -46,  0.04,  0.00,  0.0, 0,   1.00, 0.10],
  [471,  'laniakea',   2.00,  38,   24,   0.10,  -0.20,  0.0, 0,   1.00, 0.02],
  [485,  'laniakea',   2.90,  66,   17,   0.08,  -0.05,  0.0, 0,   1.00, 0.075],
  [488,  'laniakea',   3.72,  69,   16.6, 0.066, -0.035, 0.0, 0,   1.00, 0.135],   // a pull back into the web: it closes in from the edges while the supercluster shrinks to a knot in it
  [501,  'web',        4.10,  79,   16,   0.00,  0.00,  0.0, 0,   1.00, 0.062],
  [515,  'web',        9.60,  94,   13,   0.00,  0.00,  0.0, 0,   1.00, 0.17],
  [536,  'universe',   3.05,  110,  15,   0.00,  0.00,  0.0, 0,   1.00, 0.02],     // hollow() still leads here; the shell is crossed on the chord
  [541,  'universe',   3.20,  114,  13.5, -0.28, -0.04, 0.0, 0,   1.00, 0.02],     // to the left, for something is coming in from the right
  [545,  'universe',   3.55,  118,  12,   -0.29, -0.05, 0.0, 0,   1.00, 0.02],
  [554,  'universe',   4.30,  127,  9,    -0.27, -0.05, 0.0, 0,   1.00, 0.02],
];
const TURNED = K[K.length - 1][0];
export const OUTWARD = TURNED + POCKET.sol.len + POCKET.star.len + POCKET.dark.len, HOME = HOMEWARD, DURATION = OUTWARD + HOME;

const ts = K.map(k => k[0]);
const col = (i, tan) => spline(ts, K.map(k => k[i]), tan);
const lnD = spline(ts, K.map(k => Math.log(k[2] * bodies[k[1]].R)), K.map(k => k[10]));
const rest = K.map((k, i) => i === K.length - 1 ? 0 : null), az = col(3, rest), el = col(4, rest), sx = col(5, rest), sy = col(6, rest), look = col(7, rest), roll = col(8, rest);
const lexp = spline(ts, K.map(k => Math.log(k[9])));

// Between the two great spirals the camera first backs away until both share the frame, then falls toward the second.
// The sideways move keeps a constant pace as seen on screen: its speed follows the distance.
const LE = .06, lead = x => ((x + LE) ** .84 - LE ** .84) / ((1 + LE) ** .84 - LE ** .84);      // sets off early, but without a kick
const passing = spline([0, .19, .36, .53, .76, 1], [0, .028, .082, .50, .80, 1], [0, null, null, null, null, 0]);               // drift slowly past Andromeda, then race across the void
// On the way to Virgo the camera tilts up early, so the cluster is whole in the frame while Andromeda sinks away. Degrees, solved for a steady rise of the cluster on screen.
const tilt = spline([416.5, 418.5, 420.5, 422, 424, 426, 427.5, 428.4, 429, 429.5, 430, 430.5, 431], [0, .8, 2.6, 4.4, 7.2, 10.6, 13.0, 13.7, 12.7, 10.1, 5.8, 1.7, 0], [0, null, null, null, null, null, null, null, null, null, null, null, 0]);
const DUO = 2.55, bell = s => Math.sin(Math.PI * s) ** 2, duo = [0]; for (let i = 0; i < 400; i++) duo.push(duo[i] + Math.exp(DUO * bell((i + .5) / 400)) * Math.sin(Math.PI * (i + .5) / 400));
const duoAt = s => { const x = clamp(s) * 400, i = Math.min(399, x | 0); return lerp(duo[i], duo[i + 1], x - i) / duo[400]; };
// Bodies wait far off-screen and glide in while the camera retreats, so nothing ever pops.
const first = {}, last = {};
K.forEach(k => { first[k[1]] ??= k[0]; last[k[1]] = k[0]; });
export function layout(t) {
  let p = null;
  for (const id of order) {
    const b = bodies[id]; if (first[id] == null) { b.here = 0; continue; }
    if (!p) { b.pos = [0, 0, 0]; b.here = 1; p = b; continue; }
    if (absolute[id]) { b.pos = V.add(bodies.orion.pos, absolute[id]); b.here = t > last[p.id] - (id === 'milkyway' ? 14 : 0) || t > 366 ? 1 : 0; p = b; continue; }
    const t0 = last[p.id], t1 = first[id], s = smooth(t0, lerp(t0, t1, .88), t);
    b.here = t > t0 ? 1 : 0; if (b.behind) b.fade = smooth(114, 115, t);
    b.rest = V.mad(p.pos, b.off, b.R); b.pos = b.behind ? V.mad(p.pos, V.mix(b.behind, b.off, s), b.R) : V.mad(p.pos, b.off, b.R * (1 + b.far * (1 - s) * (1 - s))); p = b;
  }
}
// The way home is no rewind: after the last dark the universe begins again, and the camera comes down through it past other worlds. See descent.js.
export const FIRST = OUTWARD + .45;                                                   // when the first light comes
export const journeyTime = T => T <= OUTWARD ? toJourney(T) : HOMEBOUND;
// Leaving the merged galaxy the camera banks, so that it wheels out of the picture instead of sliding off the bottom.
const aside = t => t > 170.4 && t < 183.4 ? 46 * DEG * smooth(170.6, 173.4, t) * (1 - smooth(179.2, 182.6, t)) : 0;            // the camera turns from Sirius to its companion, and back
const bank = t => t > 420.8 && t < 430.8 ? -20 * DEG * smooth(420.8, 424.6, t) * (1 - smooth(425, 430.8, t)) : 0;
export function cameraAt(T) {
  T = clamp(T, 0, DURATION); if (T <= OUTWARD) { const c = hollow(dive(solar(path(toJourney(T)), T), T), T); c.roll += bank(c.t); if (T > 568) { const s = smooth(578.8, 583.6, T); c.sx *= s; c.sy *= s; } c.turn = aside(c.t); if (T >= SOL.to) for (const id of ['earth', 'neptune', 'saturn', 'jupiter', 'proxima', 'sun']) bodies[id].here = 0; return c; }      // left behind for good
  const c = descend(T - OUTWARD); for (const id of order) { const b = bodies[id]; b.pos = absolute[id] || [0, 0, 0]; b.here = id === 'milkyway' || id === 'andromeda' ? 1 : 0; }          // Earth stands at the origin now, and the sky is where it really is
  c.F = V.mad(c.pos, dirVec(c.az, c.el), -c.D * c.lens); c.t = HOMEBOUND; c.T = T; c.home = 1; c.first = T - FIRST; c.dark = T < FIRST ? 1 : 0; return c;
}
// Planets and stars are shot through a longer lens from further back, so round bodies stay round near the edge of the frame.
// Close passes use the short one.
const lens = spline(ts, K.map(k => k[11] ?? 1 + .75 * smooth(34, 60, k[0]) * (1 - smooth(250, 268, k[0]))), K.map(() => null));
// Between the Sun and Sirius the camera backs away until every planet circles in the frame, and on, until the Sun is one star among the others. Then it turns to the brightest of them and goes there.
// `sol` runs on film time. Sirius waits at its real distance; the journey's clock, which stood still over the Solar System, runs from 161.5 to 171 on the way.
const GAP = 8.6 * LY, ECL = V.norm([.13, .97, .20]), PULL = spline([160, 162, 164, 166, 168, 170, 172, 174, 176, 178, 180.4, 183], [.0305, .085, .52, 1.55, 3.1, 7.4, 16, 34, 66, 170, 430, 900].map(v => Math.log(v * AU)), [.02, null, null, null, null, null, null, null, null, null, null, .30]);
export const SOL = { from: 160, leave: 183, to: 171 + LATE, n: ECL, dir: null }; let SIR = null;
const NEAR = spline([183, 184.2, 185.1, 186, 187, 188, 189, 190, 191], [183, 184.4, 185.9, 187.16, 187.60, 187.99, 188.80, 189.74, 191]);                                    // most of the eight seconds belong to the last thousandth of the way, where Sirius turns out to be two stars
const solAz = T => -14 + 46 * smooth(160, 184, T), solEl = spline([160, 164, 168, 172, 176, 179.5, 183], [5, 5.5, 7.5, 10.5, 29, 24, 12]), solRoll = spline([160, 166, 172, 178, 183], [-11, -13, 6, 11, 4]);
export const solPath = T => { const d = dirVec(solAz(T) * DEG, solEl(T) * DEG), x = V.norm(V.cross([.3, .1, 1], ECL)), y = V.cross(ECL, x); return [Math.atan2(V.dot(d, y), V.dot(d, x)), Math.exp(PULL(T)) / AU]; };
function solar(c, T) {
  if (T <= SOL.from || T >= SOL.to) return c; if (!SIR) { SIR = plain(171); layout(c.t); SOL.dir = V.mul(dirVec(SIR.az, SIR.el), -1); }
  const S = bodies.sun, N = bodies.sirius, k = smooth(160, 163.5, T), w = smooth(SOL.leave - 2.2, SOL.leave + 2.0, T), az0 = lerp(c.az, solAz(T) * DEG, k), el0 = lerp(c.el, solEl(T) * DEG, k); for (const id of order) if (id !== 'sun' && (T > 163.4 || bodies[id].i > S.i)) bodies[id].here = 0;
  c.sol = T; c.lens0 = c.lens; c.sx = lerp(c.sx, .17 * (1 - smooth(175.5, 181, T)), k); c.sy *= 1 - k; c.look *= 1 - k; c.roll = lerp(c.roll, solRoll(Math.min(T, 183)) * DEG, k); c.exp = Math.exp(lerp(Math.log(c.exp), Math.log(.80), smooth(161, 166, T))); const lens = c.lens; c.lens = lerp(lens, 1, k);
  if (T < SOL.leave) { const L = Math.exp(PULL(T)); c.D = L / c.lens; c.F = S.pos; c.az = lerp(az0, SIR.az, w); c.el = lerp(el0, SIR.el, w); c.pos = V.mad(S.pos, dirVec(az0, el0), L); return c; }
  // across: away from the Sun on its own scale, down to Sirius on that of Sirius. The world is carried along so that Sirius stands where the journey expects it
  N.here = 1; S.pos = V.mad(N.pos, SOL.dir, -GAP); const L0 = Math.exp(PULL(SOL.leave)), A = V.mad(S.pos, dirVec(solAz(SOL.leave) * DEG, solEl(SOL.leave) * DEG), L0), D1 = SIR.D * SIR.lens, B = V.mad(N.pos, dirVec(SIR.az, SIR.el), D1), f = flight(A, A, L0, .30, B, B, D1, .10, SOL.to - SOL.leave, (NEAR(T) - SOL.leave) / (SOL.to - SOL.leave)), h = smooth(SOL.to - 2.2, SOL.to, NEAR(T));
  const own = { D: c.D, pos: V.mad(c.F, dirVec(c.az, c.el), c.D * lens), az: c.az, el: c.el, sx: SIR.sx, roll: c.roll }; const j = smooth(SOL.leave + 1, SOL.to - 1, T);
  c.lens = lerp(1, lens, smooth(SOL.to - 5, SOL.to, T)); c.pos = V.mix(f.w < .5 ? V.add(A, f.A) : V.add(B, f.B), own.pos, h); c.D = Math.exp(lerp(Math.log(f.D / c.lens), Math.log(own.D), h)); c.az = lerp(lerp(az0, SIR.az, w), own.az, h); c.el = lerp(lerp(el0, SIR.el, w), own.el, h);
  c.sx = SIR.sx * smooth(SOL.to - 4.5, SOL.to, T); c.sy = SIR.sy * j; c.look = SIR.look * j; c.roll = lerp(solRoll(183) * DEG, SIR.roll, smooth(SOL.leave, SOL.to - 1, T)); c.exp = Math.exp(lerp(Math.log(.80), Math.log(SIR.exp), smooth(SOL.to - 5, SOL.to - .5, T))); return c;
}
export const NS_R = 12;                                                             // km: the neutron star
// Into the star that exploded: eight powers of ten down, a few seconds there, and back out
function dive(c, T) {
  const p = POCKET.star, x = T - p.at, y = Math.max(0, T - 576); c.T = T; c.dark = smooth(OUTWARD - 12.5, OUTWARD - 2.5, T); if (y > 0) { const g = y * y / (y + 5); c.D *= Math.exp(.018 * g); c.az += .006 * g; c.el += .002 * g; c.roll += .005 * g; }       // it never stops drifting outward
  if (x <= 0 || x >= p.len + p.w) return c;
  const s = smooth(.2, 6.2, x) * (1 - smooth(p.len - 2.6, p.len + p.w - .2, x)), D = Math.exp(lerp(Math.log(c.D), Math.log(NS_R * lerp(13.5, 10.6, smooth(4, 13, x))), s)), k = (D / c.D) ** 1.35, b = bodies.betelgeuse;
  c.star = s; c.F = V.mix(b.pos, c.F, k); c.D = D; c.az += s * lerp(-.9, .55, smooth(2, 16, x)); c.el = lerp(c.el, .30, s); c.sx *= 1 - s; c.sy *= 1 - s; c.look *= 1 - s; c.roll += .30 * s; c.exp = Math.exp(lerp(Math.log(c.exp), Math.log(.42), s)); c.lens = lerp(c.lens, 1.25, s);
  return c;
}
// The web. The camera follows one thread of it, from Laniakea to the great knot where it ends. There the sound of the newborn universe breaks out (536), throws the camera back until
// the whole ring is in the frame, and beyond the knot it falls into a void where a single galaxy is left. Everything here in Mpc; the box is the N-body run of cosmos.knot(), the knot at its centre.
export const KNOT = (() => {
  const axis = [[0, 0, 0], [0, 3.6, -7.2], [0, 4.8, -14.9], [-.1, 4.2, -23.6], [-.9, 3.4, -32.5], [-3.2, 3.6, -41.4], [-6.7, 4.8, -50.2], [-10.5, 7.6, -62], [-12, 10.9, -70.9], [-10.7, 15.4, -79.8], [-5.7, 20.3, -88.6], [.1, 25.4, -97.5], [4.1, 29.7, -106.3], [6.4, 31.9, -114.5], [7.9, 32.4, -120.6]];
  const hole = [16, -66, -58], end = axis[14], turn = (z, x) => { const Z = V.norm(z), X = V.norm(V.mad(x, Z, -V.dot(x, Z))); return [Z, X, V.cross(Z, X)]; };
  const home = V.mul(absolute.laniakea, 1 / MPC), back = dirVec(69 * DEG, 16.6 * DEG), F = V.mul(back, -1), R = V.norm(V.cross(F, [0, 1, 0])), U = V.cross(R, F), ahead = V.norm(V.add(V.mul(F, .76), V.add(V.mul(R, .58), V.mul(U, .26))));
  const S = turn(end, [28, -64, 37]), W = turn(V.mul(ahead, -1), V.add(V.mul(U, -.85), V.mul(R, .5))), B = [0, 1, 2].flatMap(i => V.add(V.add(V.mul(W[0], S[0][i]), V.mul(W[1], S[1][i])), V.mul(W[2], S[2][i])));      // the thread runs from home into the depth of the picture, the void lies below and behind the knot
  const at = V.mad(home, ahead, V.len(end)), w = p => mvec(B, p), up = V.norm(V.mad(U, ahead, -V.dot(U, ahead))), side = V.cross(ahead, up);
  const L = V.sub(home, at), pts = [V.mad(L, back, 330), V.add(V.mad(L, back, 205), V.mul(up, 26)), V.add(V.mad(L, back, 95), V.mul(up, 40)), V.add(w(axis[13]), V.mad(V.mul(up, 24), side, -14)), V.add(w(axis[10]), V.mad(V.mul(up, 21), side, -14)), V.add(w(axis[7]), V.mad(V.mul(up, 18), side, -8))];
  // a smooth curve through those points, measured by its own length
  const P = [], len = [0]; for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < 40; j++) { const q = pts, a = q[i - 1] || V.mad(q[0], V.sub(q[1], q[0]), -1), b = q[i], c = q[i + 1], d = q[i + 2] || V.mad(c, V.sub(c, b), 1), t = j / 40; P.push([0, 1, 2].map(m => .5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t * t * t))); } P.push(pts[pts.length - 1]);
  for (let i = 1; i < P.length; i++) len.push(len[i - 1] + V.len(V.sub(P[i], P[i - 1])));
  const along = togo => { const s = Math.max(0, len[P.length - 1] - togo); let i = 1; while (i < P.length - 1 && len[i] < s) i++; return V.mix(P[i - 1], P[i], clamp((s - len[i - 1]) / (len[i] - len[i - 1]))); };
  return { at, B, home: L, hole: w(hole), up, side, ahead, along, length: len[P.length - 1], near: V.norm(P[P.length - 1]), close: V.len(P[P.length - 1]) };
})();
export const BELL = 536, ALONE = { film: [521, 576], pos: V.mul(V.add(KNOT.at, KNOT.hole), MPC), R: 46000 * LY };
const TOGO = spline([523.5, 526, 528.5, 531, 533.2, 535, 536], [1, .955, .80, .50, .19, .025, 0], [0, null, null, null, null, null, 0]);
const THROWN = spline([536, 536.45, 537.4, 539, 541, 543, 546, 549], [1, 1.06, 1.9, 4.4, 7.3, 8.6, 9.2, 9.6].map(Math.log), [0, null, null, null, null, null, null, null]);
const FALLEN = spline([543, 545, 547, 548.6, 550.2, 552, 553.7, 556, 560.5, 562.5, 564.5, 566.3, 568, 569.5, 571, 572, 573.5, 576], [600, 400, 170, 62, 15, 1.4, .078, .047, .052, .22, 6, 95, 900, 4500, 14250, 21500, 32500, 45601].map(Math.log), [0, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, .021]);      // out through the oldest light on the chord at 571
function hollow(c, T) {
  const [a, b] = ALONE.film; if (T <= a || T >= b) return c; const O = bodies.orion.pos, dir = dirVec(c.az, c.el), rel = p => V.mul(V.sub(V.mul(V.sub(p, O), 1 / MPC), KNOT.at), 1), was = rel(V.mad(c.F, dir, c.D * c.lens)), wa = smooth(522.4, 527.2, T), wc = smooth(543.2, 547.4, T), wd = smooth(563.5, 573, T);
  // along the thread, and thrown back from the knot
  const x = T - BELL, out = V.norm(V.add(V.mul(KNOT.near, 1), V.add(V.mul(KNOT.up, .62 * smooth(0, 7, x) + .02 * Math.max(0, x)), V.mul(KNOT.side, -.50 * smooth(0, 8, x) - .02 * Math.max(0, x))))), p = x < 0 ? KNOT.along(TOGO(T) * KNOT.length) : V.mul(out, KNOT.close * Math.exp(THROWN(T))), eye = V.mix(was, p, wa), look = V.norm(V.mix(V.mul(dir, -1), V.norm(V.mul(p, -1)), wa));
  // the fall: straight at the galaxy, turning slowly round it
  const D = Math.exp(FALLEN(T)), H = KNOT.hole, y = T - 545, from = V.norm(V.add(V.sub(V.mul(V.norm(V.add(KNOT.near, V.add(V.mul(KNOT.up, .75), V.mul(KNOT.side, -.62)))), 570), H), V.add(V.mul(KNOT.up, 9 * y), V.mul(KNOT.side, 11 * y)))), d2 = V.norm(V.mix(from, dir, wd)), base = rel(c.F), F = V.mix(H, base, Math.min(1, (D * MPC / c.D) ** 1.15)), fall = V.mad(F, d2, D);
  const pos = wc > 0 ? V.mix(eye, fall, wc) : eye, fwd = wc > 0 ? V.norm(V.mix(look, V.mul(d2, -1), wc)) : look, near = Math.log(V.len(p));
  c.pos = V.mad(O, V.add(pos, KNOT.at), MPC); c.pose = { fwd, up: [0, 1, 0] }; c.D = Math.exp(lerp(lerp(Math.log(c.D / MPC), near, wa), Math.log(D), wc)) * MPC; c.lens = 1;
  c.flight = { rel: pos, k: smooth(521.4, 527, T) * (1 - smooth(547.6, 550.6, T)) + smooth(565.5, 566.7, T) * (1 - smooth(567.1, 568.1, T)) }; c.hollow = smooth(545, 547, T) * (1 - smooth(564, 566, T)); c.sx = lerp(c.sx * (1 - wa), c.sx, wd) + .10 * smooth(550, 553, T) * (1 - smooth(561, 564, T)); c.sy *= 1 - wa * (1 - wd);
  c.roll = c.roll * (1 - wa * (1 - wd)) + DEG * (-7 * smooth(526, 531, T) * (1 - smooth(533, 536, T)) + 5 * smooth(537, 545, T) * (1 - smooth(556, 566, T))); return c;
}
export const TOUCHED = 584.5;
// Imagine another one, so much larger that its wall hardly curves. It drifts in, touches (584.5) and dents the shell. In radii of our own horizon, on film time.
const NEXT = T => { const F = V.mul(dirVec(118 * DEG, 12 * DEG), -1), R = V.norm(V.cross(F, [0, 1, 0])), U = V.cross(R, F); return V.norm(V.add(V.mul(R, .94), V.add(V.mul(U, .20), V.mul(F, lerp(-.21, .05, smooth(584.2, 588.6, T)))))); }, WIDE = 7, APART = spline([580, 581.5, 583, 584.5, 585.9, 587.6, 591, 597, 602], [7, 2.9, .85, 0, -.20, -.36, -.46, -.50, -.51], [0, null, null, null, null, null, null, null, 0]);
export function meet(T) {
  if (T < 580 || T > OUTWARD) return null; const R = WIDE, d = 1 + R + APART(T), h = (d * d + 1 - R * R) / (2 * d), a = Math.sqrt(Math.max(0, 1 - h * h)), x = T - TOUCHED, c = clamp((T - 589.7) / 6.1) ** 1.25;
  return { seat: Math.min(h, 1), bub: [...V.mul(NEXT(T), d), R], touch: x > 0 ? a : 0, die: c, k: smooth(580, 581.4, T) * (1 - smooth(592.4, 597.4, T)), heat: x > 0 ? (1.05 + 2.6 * Math.exp(-x * 1.1)) * (1 - smooth(589.8, 595.5, T)) : 0, ring: [x > 0 ? .85 * Math.exp(-x * .10) * (1 - c) : 0, Math.asin(Math.min(1, a)) + Math.max(0, x) * .46, 0, c], front: [Math.max(0, x - .2) * .30, x > 0 ? smooth(.1, 1, x) * (1 - smooth(588.6, 592, T)) : 0] };
}
function plain(t, fall) {
  layout(t); if (fall) collide(t);
  let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
  const a = bodies[K[i][1]], b = bodies[K[i + 1][1]], pair = b.id === 'andromeda' && a !== b, u = (pair ? lead : x => x)((t - K[i][0]) / (K[i + 1][0] - K[i][0])), turn = b.id === 'cluster' && a !== b ? -4 * bell(clamp(u)) : 0, D = Math.exp(lnD(t) + (pair ? DUO * bell(clamp(u)) : 0));
  let F = a.pos;
  if (a !== b) {
    const Da = K[i][2] * a.R, Db = K[i + 1][2] * b.R, to = b.rest || b.pos, L = V.len(V.sub(to, a.pos)), s = b.id === 'cluster' ? passing((t - K[i][0]) / (K[i + 1][0] - K[i][0])) : smooth(K[i][0], K[i + 1][0], t); let w;
    if (pair) w = duoAt(u);
    else if (L > 4 * Db) {                                                             // long flight: leave a and approach b exponentially, in units of the camera distance
      const k = Math.log(1 + .5 * L / Math.min(Da, Db)), half = x => .5 * (Math.exp(2 * k * x) - 1) / (Math.exp(k) - 1);
      w = s < .5 ? half(s) : 1 - half(1 - s);
    } else {                                                                      // neighbours: pan in step with the zoom, or in time when there is hardly any zoom
      const z = clamp((D - Da) / (Db - Da)); w = lerp(s, z * z * (3 - 2 * z), smooth(.8, 2.2, Math.abs(Math.log(Db / Da)))); if (b.id === 'ton618') w = smooth(0, 1, z ** 1.6); if (b.id === 'laniakea') { const b = (.30 * smooth(K[i][0], K[i][0] + 8, t) + .60 * smooth(K[i][0] + 4.5, K[i][0] + 12.5, t)) * D / L; w = lerp(b / (1 + b ** 3) ** (1 / 3), 1, smooth(K[i][0] + 9, K[i + 1][0], t)); }   // lead: the attractor is in frame before its streams light up
    }
    F = V.mix(a.pos, to, w);
  }
  return { F, D, az: az(t) * DEG, el: (el(t) + turn) * DEG,          // turn: look toward the Virgo Cluster early, so it grows straight ahead
     sx: sx(t), sy: sy(t) - .42 * smooth(346, 354.5, t) * (1 - smooth(355.5, 364, t)), look: (look(t) + (t > 416.5 && t < 431 ? tilt(t) : 0)) * DEG, roll: roll(t) * DEG, exp: Math.exp(lexp(t)), t, lens: lens(t) };
}
// From 386 to 431 the two great spirals move: they fall together, pass, and merge. duel.camera() takes over from 386 to 420.5; then the flight to Virgo goes on as before,
// only that it sets off from the merged galaxy. The orbit around the pair is a full turn, hence the 360 degrees.
function collide(t) {
  if (t <= duel.FALL) return; const [a, b] = duel.nuclei(t), at = p => V.mad(duel.place.centre, p, duel.KPC);
  bodies.milkyway.pos = at(a); bodies.andromeda.pos = t < duel.MERGE + 3 ? at(b) : at(V.mix(b, duel.core(t), smooth(duel.MERGE + 3, duel.TO - 1, t)));
}
function path(t) {
  if (!duel.place.set) { layout(400); duel.settle(bodies.milkyway.pos, bodies.andromeda.pos); duel.place.set = true; }
  if (t > 308.1 && t < 311.5) { const c = plain(t - .37 * clamp((t - 308.1) / .37) * (1 - smooth(308.5, 311.5, t))); layout(t); c.t = t; return c; }      // while the two black holes touch, the camera holds its breath too
  if (t <= duel.FROM) return plain(t);
  if (t < duel.TO) { const c = duel.camera(t, x => plain(x, true)); layout(t); collide(t); return c; }
  const c = plain(t, true); c.az += 2 * Math.PI; return c;
}
