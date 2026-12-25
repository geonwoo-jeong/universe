// The way home. Nothing from the way out is played back: the universe begins again, and we come down through it past things not seen before,
// in the order of their true distance from Earth, so that one number can count down to zero. Positions are along one line of sight; distances and sizes are measured ones.
// `d` is seconds since the turning point. Lengths in km, Earth at the origin.
import { V, clamp, smooth, lerp, spline, DEG } from './math.js';
const LY = 9.4607e12, MPC = 3.0857e19;
const dir = (az, el) => [Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG)];
export const HOMEWARD = 119, EARTH_R = 6371, MOON_R = 1737.4, MOON_L = 384400;
// id, radius, distance from Earth, d on arrival and on leaving, camera distance then (radii), aim beside the body (radii: right, up; the body stands on the other side and is passed there),
// azimuth, elevation, roll on arrival and leaving, exposure, lens
export const STOPS = [
  { id: 'web',      R: 190 * MPC,   L: 0,          at: [0, 10.4],      D: [5.6, 4.2],   aim: [0, 0],        az: [-10, 0],   el: [16, 14],  roll: [0, 0],    exp: 1.0,  lens: 1 },
  { id: 'hoag',     R: 60000 * LY,  L: 6.0e8 * LY, at: [15.0, 18.1],  D: [7.4, 1.02],   aim: [.42, .13],   az: [6, 12],   el: [17, 18],  roll: [-4, -12],  exp: .95,  lens: .64 },
  { id: 'sombrero', R: 47000 * LY,  L: 2.9e7 * LY, at: [22.4, 25.8],  D: [5.6, 1.12],   aim: [-.27, .085],  az: [16, 20], el: [14, 13],  roll: [7, 3],    exp: .95,  lens: .84 },
  { id: 'omega',    R: 86 * LY,     L: 1.7e4 * LY, at: [32.0, 36.2],  D: [4.2, .36],   aim: [.05, .03],    az: [21, 27], el: [19, 14.6],  roll: [5, -3],    exp: .95,  lens: .82 },
  { id: 'crab',     R: 5.5 * LY,    L: 6500 * LY,  at: [39.4, 43.2],  D: [4.6, 1.15],   aim: [.46, -.14],  az: [42, 50], el: [12, 9],   roll: [-6, -10], exp: .95,  lens: 1 },
  { id: 'helix',    R: 1.44 * LY,   L: 650 * LY,   at: [46.4, 50.4],  D: [5.0, .56],   aim: [.07, -.05],      az: [62, 68], el: [8, 6],    roll: [0, 12],   exp: .95,  lens: 1 },
  { id: 'trappist', R: 9.3e6,       L: 40.7 * LY,  at: [53.8, 58.4],  D: [2.9, 1.7],   aim: [.10, .05],    az: [82, 92], el: [9, 6],    roll: [5, 2],    exp: .60,  lens: .90 },
  { id: 'voyager',  R: .0065,       L: 2.59e10,    at: [61.4, 66.9],  D: [7.4, 1.25],  aim: [.13, .07],    az: [72, 150],  el: [1, 11.5],  roll: [-12, 4],  exp: .74,  lens: 1.2, from: [143, 8] },     // from: where it stands, seen from Earth. Its dish looks back along that line
  { id: 'pluto',    R: 1188.3,      L: 5.9e9,      at: [70.7, 73.7],  D: [5.2, 1.95],   aim: [-.74, .06],   az: [150, 158], el: [10, 8],   roll: [6, -4],   exp: .42,  lens: 1.25 },
  { id: 'uranus',   R: 25362,       L: 2.9e9,      at: [75.7, 78.3],  D: [6.4, 2.45],   aim: [.55, .0],     az: [166, 174], el: [14, 11],  roll: [0, 6],    exp: .42,  lens: 1.25 },
  { id: 'mars',     R: 3389.5,      L: 1.1e8,      at: [80.7, 83.2],  D: [4.6, 2.08],  aim: [.66, -.04],   az: [182, 192], el: [9, 4],    roll: [-8, 0],   exp: .40,  lens: 1.387 },
];
for (const s of STOPS) s.pos = V.mul(dir(...(s.from || [s.az[1], s.el[1]])), s.L);
export const stop = id => STOPS.find(s => s.id === id);
export const MOON = { in: 87.0, rise: 92.2, out: 97.5 }, SUNWARD = dir(262, 6);                                     // the Moon passage; where the Sun stands for Earth and Moon
const KEYS = STOPS.flatMap((s, i) => [0, 1].map(k => ({ s, i, k, d: s.at[k] })));
const X = KEYS.map(k => k.d), ch = f => spline(X, KEYS.map(f)), AZ = ch(k => k.s.az[k.k]), EL = ch(k => k.s.el[k.k]), RO = ch(k => k.s.roll[k.k]), EX = ch(k => Math.log(k.s.exp)), LE = ch(k => k.s.lens);
const right = az => dir(az - 90, 0).map(v => -v), upOf = (az, el) => V.cross(right(az), dir(az, el).map(v => -v));
const aimAt = (s, k) => { const r = V.norm(V.cross(V.mul(dir(s.az[k], s.el[k]), -1), [0, 1, 0])), u = V.cross(r, V.mul(dir(s.az[k], s.el[k]), -1)); return V.add(V.mul(r, s.aim[0] * s.R), V.mul(u, s.aim[1] * s.R)); };
const herm = (u, m0, m1) => { const v = 1 - u; return u * u * (3 - 2 * u) + m0 * u * v * v - m1 * u * u * v; };
const rate = s => Math.log(s.D[0] / s.D[1]) / (s.at[1] - s.at[0]);                                                // how fast the camera closes in while it is with a body, per second
// Between two bodies: away from the first, exponentially, on the scale of the first; down to the second, exponentially, on the scale of the second; and never standing still
// How such a flight is flown: the pace, in powers of e a second, grows from r0 with the time constant a, holds, and falls to r1 with the time constant b. Worlds slide out of the picture
// instead of vanishing, the emptiness is short, and the next one is seen coming. The pace in between is whatever brings the camera there in time
const runs = new Map(), RUN = 900;
function run(S, r0, r1, T, a, b, u) {
  const key = S * 1e3 + T + a; let q = runs.get(key); if (!q) {
    q = new Float64Array(RUN + 1); const go = (top, k) => { let sum = 0; for (let i = 0; i < RUN; i++) { const t = (i + .5) / RUN * T; q[i] = sum; sum += T / RUN / (1 / (r0 * Math.exp(t / a / k)) + 1 / top + 1 / (r1 * Math.exp((T - t) / b / k))); } return q[RUN] = sum; };
    let k = 1; while (go(1e4, k) < S * 1.15) k *= .92; let lo = .01, hi = 1e4; for (let i = 0; i < 44; i++) { const m = Math.sqrt(lo * hi); if (go(m, k) < S) lo = m; else hi = m; } const e = q[RUN]; for (let i = 0; i <= RUN; i++) q[i] /= e; runs.set(key, q); }
  const x = clamp(u) * RUN, i = Math.min(RUN - 1, Math.floor(x)); return lerp(q[i], q[i + 1], x - i);
}
export function flight(P0, F0, D0, r0, P1, F1, D1, r1, T, u, leap) {
  const L = Math.max(V.len(V.sub(P1, P0)), 1e-9), a = Math.log(1 + .5 * L / D0), b = Math.log(1 + .5 * L / D1), S = a + b, s = leap ? run(S, r0, r1, T, ...leap, u) : herm(u, r0 * T / S, r1 * T / S), m = a / S;
  const x = s < m ? D0 * (Math.exp(S * s) - 1) : L - D1 * (Math.exp(S * (1 - s)) - 1), w = clamp(x / L);
  const gone = D0 + x, left = D1 + (L - x), A = V.mul(V.sub(P1, P0), w), B = V.mul(V.sub(P0, P1), (L - x) / L); return { P: w < .5 ? V.add(P0, A) : V.add(P1, B), A, B, D: 1 / (1 / gone + 1 / left), w: s, gone, left, x };
}
// A straight line to the next world would go through the edge of this one. The path swings out so that it passes at `r` radii from the centre
const swing = (s, off, P0, P1, x, r = 1.32) => { const u = V.norm(V.sub(P1, P0)), t = -V.dot(off, u), m = V.mad(off, u, t), l = V.len(m), need = r * s.R - l; return need <= 0 || t <= 0 ? [0, 0, 0] : V.mul(m, need / l * smooth(0, t * .92, x)); };
const SOLID = new Set(['pluto', 'uranus', 'mars']);
const ENDS = STOPS.map(s => [0, 1].map(k => { const a = aimAt(s, k), D = s.D[k] * s.R, O = V.mad(a, dir(s.az[k], s.el[k]), D * s.lens); return { F: V.add(s.pos, a), a, O, D, P: V.add(s.pos, O) }; }));      // O: the camera seen from the body itself, exact even where the body is a spacecraft a light-day away
// camera at `d`: { P position, D the scale of what is in view, az, el, roll, exp, lens, id, u, x }  id: the body being visited or the last one left, x: seconds since its arrival
export function descend(d) {
  let i = 0; while (i < STOPS.length - 1 && d >= STOPS[i + 1].at[0]) i++; const s = STOPS[i], n = STOPS[i + 1];
  const c = { az: AZ(d) * DEG, el: EL(d) * DEG, roll: RO(d) * DEG, exp: Math.exp(EX(d)), lens: LE(d), sx: 0, sy: 0, look: 0, fall: 1, d, id: s.id, x: d - s.at[0] };
  if (d <= s.at[1]) { const u = (d - s.at[0]) / (s.at[1] - s.at[0]), D = s.D[0] * (s.D[1] / s.D[0]) ** u * s.R; const w = dir(c.az / DEG, c.el / DEG); c.at = s.id; c.off = V.mad(V.mix(ENDS[i][0].a, ENDS[i][1].a, u), w, D * c.lens); c.pos = V.add(s.pos, c.off); c.D = D; return c; }
  if (n) { const A = ENDS[i][1], B = ENDS[i + 1][0], T = n.at[0] - s.at[1], u = (d - s.at[1]) / T, f = flight(A.P, A.F, A.D, i ? rate(s) : .10, B.P, B.F, B.D, rate(n), T, u, i && [i < 3 ? .24 : SOLID.has(s.id) ? .52 : .34, SOLID.has(s.id) ? .36 : .42]), l = V.len(V.sub(B.P, A.P)); c.D = f.D * (1 + A.D / (B.D + l)) ** (1 - f.w) * (1 + B.D / (A.D + l)) ** f.w; const g = f.w < .5 && SOLID.has(s.id) ? swing(s, A.O, A.P, B.P, f.x) : [0, 0, 0]; c.pos = V.add(f.P, g); [c.at, c.off] = f.w < .5 ? [s.id, V.add(V.add(A.O, f.A), g)] : [n.id, V.add(B.O, f.B)]; c.gone = f.gone; c.left = f.left; return c; }
  return moonward(c, d);
}
// The Moon: one long swoop. In from exactly behind it, so that it crosses the face of the Earth and then hides it; over its far side, ever lower and slower, until Earth comes up ahead; then across.
// Angles are measured in the plane of that flight. a: how far round the Moon we are; 0 is where Earth stands on the true horizon, further back it is hidden
const moonPos = V.mul(dir(203, 3), MOON_L), toE = V.norm(V.mul(moonPos, -1)), side = V.norm(V.cross(toE, [-.031, .997, .070])), upM = V.cross(side, toE);           // the plane is tilted so that the land below Earth lies in a low Sun
export const MOON_POS = moonPos, MOON_AXES = [toE, side, upM];
const mars = STOPS[STOPS.length - 1], LEFT = ENDS[STOPS.length - 1][1], FROM = V.sub(LEFT.P, moonPos), FAR = V.len(FROM), DM = V.mul(FROM, 1 / FAR), BACK = V.mul(toE, -1);
const HT = [87.0, 88.2, 89.5, 90.9, 92.4, 94.2, 97.5], HV = [1150, 470, 215, 122, 84, 69, 54].map(Math.log), height = spline(HT, HV, [-.86, null, null, null, null, null, -.06]);
const round = spline([85.9, 87.0, 88.2, 89.5, 90.9, 92.4, 94.2, 97.5], [-Math.PI / 2, -1.27, -.93, -.62, -.445, -.339, -.2645, -.157], [0, null, null, null, null, null, null, .030]);
const tilt = spline([84.8, 86.2, 87.0, 88.2, 89.5, 90.9, 92.2, 93.6, 97.5], [Math.PI / 2, 1.50, 1.17, .80, .575, .425, .316, .254, .184]);                           // how far the camera looks down
const zoom = d => Math.exp(lerp(Math.log(lerp(1.4, 1.0, smooth(83.8, 86.6, d))), Math.log(2.3), smooth(88.6, 93.4, d)));
const spot = d => { const a = round(d), n = V.add(V.mul(toE, Math.sin(a)), V.mul(upM, Math.cos(a))), t = V.add(V.mul(toE, Math.cos(a)), V.mul(upM, -Math.sin(a))); return { a, n: d < 86 ? V.norm(V.mix(DM, n, smooth(84.9, 86, d))) : n, t }; };
const facing = (q, p, yaw) => { const f = V.add(V.mul(q.t, Math.cos(p)), V.mul(q.n, -Math.sin(p))), up = V.add(V.mul(q.n, Math.cos(p)), V.mul(q.t, Math.sin(p))), r = V.cross(f, up); return { fwd: V.norm(V.mad(f, r, yaw)), up }; };
// a camera that keeps the direction e at a chosen place in the picture (x right, y up, as tangents), and the place where a given camera sees it
const keep = (e, up, x, y) => { const r = V.norm(V.cross(e, up)), u = V.cross(r, e); return V.norm(V.mad(V.mad(e, r, -x), u, -y)); };
const seen = (e, up, fwd) => { let x = 0, y = 0; for (let i = 0; i < 24; i++) { const g = keep(e, up, x, y), r = V.norm(V.cross(e, up)), u = V.cross(r, e), dl = V.sub(g, fwd); x += V.dot(dl, r); y += V.dot(dl, u); } return [x, y]; };
const YAW = -.050, D0 = 101, PX = 120, SLOW = 2.4;                                         // SLOW: how much more time the last stretch to Earth gets than the first away from the Moon
let gate = null;
function crossing(d) {
  if (!gate) { const g = spot(MOON.out), l = facing(g, tilt(MOON.out), YAW), o = V.mad(moonPos, g.n, MOON_R + Math.exp(height(MOON.out))), F = finale(D0), r0 = V.len(o), r1 = V.len(F.P); gate = { o, r0, r1, n0: V.mul(o, 1 / r0), n1: V.mul(F.P, 1 / r1), up: l.up, a: seen(V.norm(V.mul(o, -1)), l.up, l.fwd), F, b: seen(V.norm(V.mul(F.P, -1)), F.up, F.fwd) }; }
  const G = gate, L = G.r0 - G.r1, T = D0 - MOON.out, u = (d - MOON.out) / T, way = x => Math.log(1 + x / PX) + SLOW * Math.log(G.r0 / (G.r0 - x)), Y = way(L), y = Y * herm(u, .42 * T / Y, .02 * T / Y);
  let a = 0, b = L; for (let i = 0; i < 60; i++) { const m = i < 40 && b - a > 1 ? Math.sqrt((a + 1) * (b + 1)) - 1 : (a + b) / 2; if (way(m) < y) a = m; else b = m; }
  const x = (a + b) / 2, r = G.r0 - x, q = Math.log(G.r0 / r) / Math.log(G.r0 / G.r1), k = q * q * (3 - 2 * q), n = V.norm(V.mix(G.n0, G.n1, k)), up = V.norm(V.mix(G.up, G.F.up, k));
  return { P: q < .2 ? V.add(V.mad(G.o, G.n0, -x), V.mul(V.sub(n, G.n0), r)) : V.mul(n, r), up, fwd: keep(V.mul(n, -1), up, lerp(G.a[0], G.b[0], k), lerp(G.a[1], G.b[1], k)), D: 1 / (1 / (x + Math.exp(height(MOON.out))) + 1 / r), k };
}
function moonward(c, d) {
  let P, fwd, up, D, h, lens = zoom(d);
  if (d < MOON.out) { const q = spot(d);
    if (d < MOON.in) { // straight for the Moon on the scale of Mars, then on that of the height above ground
      const T = MOON.in - mars.at[1], u = (d - mars.at[1]) / T, h1 = Math.exp(height(MOON.in)), end = V.mad(moonPos, DM, MOON_R + h1), f = flight(LEFT.P, LEFT.P, LEFT.D, rate(mars), end, end, h1, .86, T, u, [.60, .40]);
      if (f.w < .5) P = V.add(V.add(f.P, swing(mars, LEFT.O, LEFT.P, end, f.x)), V.mul(V.sub(q.n, DM), V.len(V.sub(f.P, moonPos)))); else P = V.mad(moonPos, q.n, MOON_R + f.left); D = f.D * (1 + LEFT.D / FAR) ** (1 - f.w);
    } else { h = D = Math.exp(height(d)); P = V.mad(moonPos, q.n, MOON_R + h); }
    const v = V.mul(dir(c.az / DEG, c.el / DEG), -1), g = facing({ n: q.n, t: V.norm(V.mad(q.t, q.n, -V.dot(q.t, q.n))) }, tilt(d), YAW * smooth(88, 92, d)), k = smooth(mars.at[1], 85.4, d); fwd = V.norm(V.mix(v, g.fwd, k)); up = V.norm(V.mix([0, 1, 0], g.up, k * smooth(84.4, 87, d)));
  } else if (d < D0) { let k; ({ P, up, fwd, D, k } = crossing(d)); lens = Math.exp(Math.log(2.3) * (1 - k)); }
  else { ({ P, D, fwd, up } = finale(d)); lens = lerp(1, .82, lift(d)); }
  if (d > D0) c.night = smooth(103, 110, d);
  return { ...c, pos: P, pose: { fwd, up }, D, at: null, id: d < MOON.in ? 'mars' : d < MOON.out ? 'moon' : 'earth', x: d - (d < MOON.in ? mars.at[0] : d < MOON.out ? MOON.in : MOON.out), lens, exp: Math.exp(lerp(Math.log(lerp(lerp(mars.exp, .46, smooth(mars.at[1], MOON.in, d)), .34, smooth(MOON.rise, 95, d))), Math.log(.90), smooth(104.5, 111.5, d))), roll: 0 };
}
// Earth at last. A look at the whole of it, then round to the side that sleeps, down to the height of a space station, over the lights of the cities,
// until the Sun comes up: the picture the film began with. Places on the globe are given by latitude and by the angle from the Sun's meridian; negative is before dawn
const PZ = V.norm(V.add([0, 1, 0], [Math.sin(60 * DEG) * .36, 0, Math.cos(60 * DEG) * .36])), PX_ = V.norm(V.mad(SUNWARD, PZ, -V.dot(SUNWARD, PZ))), PY = V.cross(PZ, PX_);
const geo = (lat, dl) => V.add(V.mul(PZ, Math.sin(lat * DEG)), V.add(V.mul(PX_, Math.cos(lat * DEG) * Math.cos(dl * DEG)), V.mul(PY, Math.cos(lat * DEG) * Math.sin(dl * DEG))));
export const LOOK = -49;                                                              // degrees away from the sunrise: first the stars the film has been to, then the Sun
const LAND = 113.2, LAT = 41.5, slip = spline([110, 111.5, 113.2, 116, 119], [-108.2, -110.4, -110.8, -107.4, -104.6], [-2.0, null, null, null, .95]);          // where the camera hangs once it is low
const local = (n, turn) => { const s = V.norm(V.mad(SUNWARD, n, -V.dot(SUNWARD, n))), q = V.cross(n, s), h = V.add(V.mul(s, Math.cos(turn)), V.mul(q, Math.sin(turn))); return [h, V.cross(n, h), n]; };
const inn = (M, v) => M.map(a => V.dot(a, v)), outw = (M, v) => V.add(V.add(V.mul(M[0], v[0]), V.mul(M[1], v[1])), V.mul(M[2], v[2]));
const twist = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a); return V.add(V.add(V.mul(v, c), V.mul(V.cross(k, v), s)), V.mul(k, V.dot(k, v) * (1 - c))); };
const lift = d => smooth(108.0, 112.6, d) * (1 - smooth(114.4, 118.2, d));               // for the stars the camera looks up, through a wider lens
const raise = (f, u, a) => ({ fwd: V.add(V.mul(f, Math.cos(a)), V.mul(u, Math.sin(a))), up: V.add(V.mul(u, Math.cos(a)), V.mul(f, -Math.sin(a))) });
let last = null;
function landing(d) {
  if (!last) { const F = finale0(D0 + 1.2), n = V.norm(F.P), M = local(n, 0), f0 = inn(M, F.fwd), u0 = inn(M, V.norm(V.mad(F.up, F.fwd, -V.dot(F.up, F.fwd)))), p = 67.0 * DEG, f1 = [Math.sin(p), 0, -Math.cos(p)], u1 = [Math.cos(p), 0, Math.sin(p)];
    const A = [f0, u0, V.cross(f0, u0)], B = [f1, u1, V.cross(f1, u1)], R = (i, j) => A[0][j] * B[0][i] + A[1][j] * B[1][i] + A[2][j] * B[2][i], ang = Math.acos(clamp((R(0, 0) + R(1, 1) + R(2, 2) - 1) / 2, -1, 1)), k = V.norm([R(2, 1) - R(1, 2), R(0, 2) - R(2, 0), R(1, 0) - R(0, 1)]); last = { f0, u0, k, ang }; }
  const F = finale0(d), w = smooth(D0 + 1.2, LAND - 1.2, d), g = smooth(D0 + 2.2, LAND - .4, d), low = geo(LAT, slip(Math.max(d, 110))), n0 = V.norm(F.P), c = Math.acos(clamp(V.dot(n0, low), -1, 1)), n = V.norm(V.add(V.mul(n0, Math.sin((1 - w) * c)), V.mul(low, Math.sin(w * c))));
  const h = Math.exp(lerp(Math.log(V.len(F.P) / EARTH_R - 1), Math.log(.072), smooth(D0 + 1.2, LAND, d))), M = local(n, (-8 * g + LOOK * smooth(D0 + 1.6, 109.6, d) * (1 - smooth(113.2, 117.6, d))) * DEG), v = q => outw(M, twist(q, last.k, last.ang * g)); return { P: V.mul(n, EARTH_R * (1 + h)), D: EARTH_R * (1 + h), ...raise(V.norm(v(last.f0)), V.norm(v(last.u0)), 10.4 * DEG * lift(d)) };
}
const finale = d => d <= D0 + 1.2 ? finale0(d) : landing(d);
function finale0(d) { const x = d - D0, az = 224 - 1.1 * x, el = 9 - .25 * x, D = EARTH_R * (4.05 - .035 * x), b = dir(az, el), f = V.mul(b, -1), r = V.norm(V.cross(f, [0, 1, 0])), u = V.cross(r, f), aim = V.mul(r, -.62 * EARTH_R); return { P: V.add(aim, V.mul(b, D)), D, fwd: f, up: u }; }
