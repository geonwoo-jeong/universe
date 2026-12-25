// The Milky Way and Andromeda fall together, 386 to 420.5 on the journey's clock: where both nuclei are, how far the discs have turned, and the camera.
// Up to the first key of the simulation the fall is a smooth curve from today's separation; from there on it is the simulated orbit (tools/merger.py).
// Everything is a function of the clock alone. Lengths in kpc around the common centre of mass, which stays put.
import { V, DEG, clamp, smooth, lerp } from './math.js';
import { TRACK } from './encounter_track.js';
export const FALL = 387, PASS = 401, MERGE = 411.5, FROM = 386, TO = 420.5, KPC = 3.0857e16, KLY = .306601;
export const { t0, step, share, rate, om, c } = TRACK, N = c.length / 6;
// ---- today's places, filled in by journey.js
let u = [0, 0, 1], far = 783, dir1, slope1, dirv; export const place = { centre: [0, 0, 0] };
export function settle(home, other) {                                             // world positions of the two galaxies as they are now, km
  const d = V.sub(other, home); far = V.len(d) / KPC; u = V.norm(d); place.centre = V.mad(home, d, share);
  const s = t => { const [a, b] = track(t); return V.sub(b, a); }, a = s(t0), b = s(t0 + .02), l = V.len(a); dir1 = V.norm(a); slope1 = Math.log(V.len(b) / l) / .02; dirv = V.mul(V.sub(V.norm(b), dir1), 50);
}
const cr = (p, a, b, q, u) => a + .5 * u * (b - p + u * (2 * p - 5 * a + 4 * b - q + u * (3 * (a - b) + q - p)));
function track(t) {
  const x = clamp((t - t0) / step, 0, N - 1), i = Math.min(N - 2, Math.floor(x)), f = x - i, k = j => clamp(i + j, 0, N - 1) * 6, v = n => cr(c[k(-1) + n], c[k(0) + n], c[k(1) + n], c[k(2) + n], f);
  return [[v(0), v(1), v(2)], [v(3), v(4), v(5)]];
}
const herm = (a, ma, b, mb, h, x) => { const x2 = x * x, x3 = x2 * x; return a * (2 * x3 - 3 * x2 + 1) + h * ma * (x3 - 2 * x2 + x) + b * (3 * x2 - 2 * x3) + h * mb * (x3 - x2); };
export function nuclei(t) {
  if (t >= t0) return track(t); const x = clamp((t - FALL) / (t0 - FALL)), h = t0 - FALL, [a, b] = track(t0), l = V.len(V.sub(b, a));
  const s = Math.exp(herm(Math.log(far), 0, Math.log(l), slope1, h, x)), d = V.norm([0, 1, 2].map(i => herm(u[i], 0, dir1[i], dirv[i], h, x)));
  return [V.mul(d, -share * s), V.mul(d, (1 - share) * s)];
}
export const core = t => V.mul(V.add(...nuclei(t)), .5);
// ---- the discs turn: as rigid patterns at first, then ring by ring, which is where the simulated tracks take over
const NT = 800, RT = new Float64Array(NT + 1), BT = new Float64Array(NT + 1); for (let i = 1; i <= NT; i++) { const t = FALL + (t0 - FALL) * (i - .5) / NT, r = rate * smooth(FALL, t0, t), w = smooth(t0 - 1.5, t0 - .1, t), d = (t0 - FALL) / NT; RT[i] = RT[i - 1] + r * (1 - w) * d; BT[i] = BT[i - 1] + r * w * d; }
const tab = (T, t) => { const x = clamp((t - FALL) / (t0 - FALL)) * NT, i = Math.min(NT - 1, x | 0); return lerp(T[i], T[i + 1], x - i); };
export const turned = (t, i) => om[i] * tab(RT, t);                               // radians, clockwise, of the rigid pattern since the fall began
export const wind = t => ({ rigid: [0, 1].map(i => om[i] * (RT[NT] - tab(RT, t))), shear: BT[NT] - tab(BT, t), all: BT[NT], map: [0, 1].map(i => om[i] * RT[NT]), rate, t0, step });
// ---- the camera. Target: shares of the Milky Way's and Andromeda's nucleus and of the centre of mass, plus an offset in kly
// t, D kly, az, el, wMW, wM31, dx, dy, dz, sx, sy, roll, exp
const C = [
  [386,   null],
  [390,   215,   78,  32, 1.0, 0.0,  0, 0, 0,  .06, -.06,   0, .95],
  [393,   200,   83,  38, .95, .05,  0, 0, 0,  .01, -.01,   0, .95],
  [395.5, 200,  104,  40, .76, .24,  0, 0, 0,  .00,  .00,  -7, .95],
  [398.3, 170,  127,  30, .55, .45,  0, 0, 0,  .00,  .00, -23, .95],
  [401,    60,  150,   6, 0.5, 0.5,  0, 0, 0,  .00,  .00, -45, .95],
  [402.5, 122,  178,  14, 0.5, 0.5,  0, 0, 0,  .00,  .00, -57, .95],
  [404.5, 225,  212,  30, 0.5, 0.5,  0, 0, 0,  .00,  .00, -66, .95],
  [407,   235,  232,  32, 0.5, 0.5,  0, 0, 0,  .00,  .00, -66, .95],
  [409.5, 155,  246,  25, 0.5, 0.5,  0, 0, 0,  .00,  .00, -45, .95],
  [411.5,  92,  264,  12, 0.5, 0.5,  0, 0, 0,  .00,  .00, -24, .95],
  [413.4, 185,  289,  -1, 0.5, 0.5,  0, 0, 0,  .00,  .00,  -9, .95],
  [416.4, 300,  322, -14, 0.5, 0.5,  0, 0, 0,  .00, -.04,   0, .95],
  [420.5, null],
];
// C2 cubic spline with given end slopes: the orbit has no corners, not even in its acceleration
function c2(x, y, m0, m1) {
  const n = x.length, a = [], b = [], d = [], m = new Array(n); a[0] = 0; b[0] = 1; d[0] = m0;
  for (let i = 1; i < n - 1; i++) { const h0 = x[i] - x[i - 1], h1 = x[i + 1] - x[i], q = h1 / (h0 + h1), w = q - 0; const p = 2 - w * (i > 1 ? a[i - 1] : 0); a[i] = (1 - q) / p; d[i] = (3 * (q * (y[i] - y[i - 1]) / h0 + (1 - q) * (y[i + 1] - y[i]) / h1) - w * d[i - 1]) / p; }
  m[n - 1] = m1; for (let i = n - 2; i > 0; i--) m[i] = d[i] - a[i] * m[i + 1]; m[0] = m0;
  return t => { let i = 0; while (i < n - 2 && t > x[i + 1]) i++; const h = x[i + 1] - x[i], u = (t - x[i]) / h, u2 = u * u, u3 = u2 * u; return y[i] * (2 * u3 - 3 * u2 + 1) + h * m[i] * (u3 - 2 * u2 + u) + y[i + 1] * (3 * u2 - 2 * u3) + h * m[i + 1] * (u3 - u2); };
}
let S = null; const LY = 9.4607e12;
const row = p => [Math.log(p.D / LY / 1e3), p.az / DEG, p.el / DEG, null, null, 0, 0, 0, p.sx, p.sy, p.roll / DEG, Math.log(p.exp), p.look / DEG, p.lens];
export function camera(t, plain) {                                                // plain: the journey's own path, which this one leaves and joins again without a change of speed
  if (!S) {
    const e = 1e-3, a = row(plain(FROM - e)), a0 = row(plain(FROM - 2 * e)), b = row(plain(TO + e)), b1 = row(plain(TO + 2 * e)), ya = a, yb = b; ya[3] = 1; ya[4] = 0; yb[3] = yb[4] = .5; a0[3] = 1; a0[4] = 0; b1[3] = b1[4] = .5; yb[1] += 360; b1[1] += 360;
    const x = C.map(k => k[0]), Y = C.map((k, i) => i === 0 ? ya : i === C.length - 1 ? yb : [Math.log(k[1]), ...k.slice(2, 12), Math.log(k[12]), 0, 1]);
    S = ya.map((_, j) => c2(x, Y.map(y => y[j]), (a[j] - a0[j]) / e, (b1[j] - b[j]) / e));
  }
  const v = S.map(s => s(t)), [p, q] = nuclei(t), F = [0, 1, 2].map(i => (p[i] * v[3] + q[i] * v[4] + v[5 + i] * KLY) * KPC + place.centre[i]);
  return { F, D: Math.exp(v[0]) * 1e3 * LY, az: v[1] * DEG, el: v[2] * DEG, sx: v[8], sy: v[9], look: v[12] * DEG, roll: v[10] * DEG, exp: Math.exp(v[11]), t, lens: v[13] };
}
