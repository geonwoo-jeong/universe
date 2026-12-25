// What happens on the way: one kind of spectacle per stop, never the same twice. Everything here is a function of the
// journey's clock (f.t), so when the film flies home it all runs backwards; only small textures use the wall clock.
import { V, clamp, smooth, lerp, mvec, mT, DEG, spline } from './math.js';
import { Comet } from './objects/comet.js';
import { passing, shadows } from './objects/moons.js';
import { bodies, SUN, dirVec, NS_R, GAL_ROWS, LY, MPC, cameraAt, FIRST, AU, meet, TOUCHED } from './journey.js';
import { SPARK } from './objects/dawn.js';
import { WHITE_DWARF } from './objects/star.js';
const WHEEL = spline([184, 185, 186, 187, 188, 189, 190.6], [-1.9, -.95, 0, .95, 1.75, 2.2, 2.45]);                      // how often the two stars of Sirius have circled each other: fifty years a turn
const win = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t)), TAU = Math.PI * 2;
const frame = (z, x = [1, 0, 0]) => { const Z = V.norm(z), X = V.norm(V.mad(x, Z, -V.dot(x, Z))); return [...X, ...V.cross(Z, X), ...Z]; };
const spin = (z, a) => { const F = frame(z), c = Math.cos(a), s = Math.sin(a), X = F.slice(0, 3), Y = F.slice(3, 6); return [...V.add(V.mul(X, c), V.mul(Y, s)), ...V.add(V.mul(Y, c), V.mul(X, -s)), ...F.slice(6)]; };
export const MERGE = 308.5, TOUCH = 308.1, HOLD = MERGE - TOUCH - .02, DARK = 6.4;                                                          // the two black holes
const TURNS = 2 * Math.PI * 3 + 3.6;                                                // of the smaller hole, until the two touch
const SPARKS = [329.44, 331, 332.56, 334.12, 335.69, 337.25, 338.42, 339.59, 341.16, 342.33, 343.89, 345.84];            // stars are born on the score's twelve notes (journey seconds)
export const BOOM = 227.3;                                                           // Betelgeuse
const HITS = [[BOOM + .02, .030, .9], [151.5, .0016, 2.2], [MERGE, .010, .7], [108.43, .0032, .30], [110.13, .0011, .22], [110.73, .0011, .22], [501, .0060, .45], [536, .0040, .5], [544, .0075, .75]];
const HK = [[245, 2750, 1330, 27], [247, 2320, 1090, 23.5], [249, 1900, 905, 20.6], [251, 1640, 795, 18.6], [253, 1535, 742, 17.6], [255, 1475, 708, 16.8], [257, 1410, 676, 15.8], [259, 1335, 648, 14.7], [261, 1262, 622, 13.8], [263, 1212, 602, 13.2], [266, 1180, 580, 13.6]], HX = spline(HK.map(k => k[0]), HK.map(k => k[1])), HY = spline(HK.map(k => k[0]), HK.map(k => k[2])), HD = spline(HK.map(k => k[0]), HK.map(k => Math.log(k[3])));      // M87* behind the star: when, where on the picture (pixels of 1920 x 1080), how far away
const HEAD = spline([256, 257.5, 261, 265, 269, 274], [3.5, 5.2, 8.0, 11.2, 15.0, 19.4]);                 // how far the fire has run along the spiral, radians
const Q0 = 5.2, A0 = -.73;                                                            // where on its spiral the river reaches the disc, and which way the spiral is turned
export class Show {
  constructor(m) { Object.assign(this, m); this.fx.pipe = this.pipe; this.comet = new Comet(m.star, m.poles.jupiter); }                                    // fx, moons, pipe, star, poles
  // ---- how fast each world turns under the film's clock, radians
  earthTurn(t) { const a = clamp((t - 23) / 33); return TAU * 5 * (a * a * a * (1 - .5 * a) * 2); }
  // ---- everything that is drawn among the bodies: [distance, what to do]
  among(f, add) {
    const t = f.t, { fx } = this, at = id => V.len(V.sub(f.pos, bodies[id].pos));
    // Earth: the wind from the Sun splits around the magnetic field
    const mg = f.cam.home ? win(t, 41.2, 45, 47, 53) : win(t, 31, 37, 47, 53); if (mg > 0) { const o = f.obj('earth'), d = at('earth'), ax = frame(V.norm([.18, .97, -.12]));
      add(d * .999, () => { fx.lines(f, o, { n: 130, ax, A: [1.7, 9.5, 0, TAU], B: [1, 0, 0, 0], k: .85 * mg, w: .011, c0: [.10, .42, 1], c1: [.45, 1, .85], pulse: [2, .22, .72, .10] });
        fx.lines(f, o, { mode: 1, n: 130, A: [2.7, 1.5, 26, 26], k: .58 * mg, w: .018, c0: [1, .55, .20], c1: [1, .90, .62], pulse: [9, 1.5, .90, .10], seed: 5 }); }); }
    // Neptune: carbon crushed into diamond falls through the deep
    const wet = win(t, 57.6, 58.6, 62.2, 63.0); if (t > 53.5 && t < 67) add(0, () => { const z = V.norm(V.sub(f.pos, bodies.neptune.pos)), A = [...f.right, ...z, ...V.cross(f.right, z)];
      fx.deep(f, f.obj('neptune'), this.poles.neptune, 1 / .983, this.gate ??= [56.42, 63.42].flatMap(T => { const c = cameraAt(T), p = this.poles.neptune, d = V.sub(V.mad(c.F, dirVec(c.az, c.el), c.D * c.lens), bodies.neptune.pos); cameraAt(f.cam.T ?? t); return V.norm(V.mad(d, p, (1 / .983 - 1) * V.dot(d, p))); }));
      for (const [n, box, size, v] of [[5200, 11, .0120, .26], [1100, 5.5, .0135, .44], [90, 2.8, .020, .8]]) fx.motes(f, { kind: 1, n, ax: A, off: [t * .02, -t * v, t * .04], vel: [0, -.020 * box * v, 0], box: [box, box, box], size, k: wet }); });
    // Saturn: down through the ring plane, between blocks and grains of ice
    if (t > 80 && t < 94) { const s = bodies.saturn, n = V.norm(this.poles.saturn), hgt = V.dot(V.sub(f.pos, s.pos), n) / s.R, near = Math.exp(-((hgt / .085) ** 2)); if (near > .002) add(0, () => {
      const e1 = V.norm(V.cross([0, 0, 1], n)), A = [...e1, ...n, ...V.cross(e1, n)];
      this.way ??= (() => { const w = []; for (let T = 85; T < 92; T += .1) { const c = cameraAt(T); w.push([T, -13 * V.dot(V.sub(c.pos || V.mad(c.F, dirVec(c.az, c.el), c.D * c.lens), s.pos), n) / s.R]); } cameraAt(f.cam.T ?? t); return w; })();      // the camera's own way through the plane, so that nothing lies in it
      fx.ice(f, { ax: A, way: this.way, k: Math.min(1, near * 1.6), glow: V.norm(V.sub(s.pos, f.pos)) }); }); }
    if (t > 118 && t < 260) this.stars(f, add);
    if (t > 239) this.dark(f, add);
    this.comet.among(f, add, this.pipe);
    if (t > 93 && t < 131) this.jupiter(f, add, win(t, 106, 109, 116, 120));
  }
  stage(f) { // bodies that move while the film passes them
    const t = f.t, b = bodies; this.home = !!f.cam.home;
    if (t > 285 && t < 312 && !this.home) { // M87* falls round the greater hole, faster and faster, as two black holes must that lose their energy to waves in space
      const T = b.ton618, M = b.m87bh, rel = V.sub(M.pos, T.pos), n = V.norm([-.26, .86, .42]), L = V.len(rel), e1 = V.norm(V.mad(rel, n, -V.dot(rel, n))), e2 = V.cross(n, e1), h0 = V.dot(rel, n), x = this.orbit(t), r0 = Math.sqrt(L * L - h0 * h0);
      M.pos = V.add(T.pos, V.add(V.add(V.mul(e1, Math.cos(x.a) * r0 * x.r), V.mul(e2, Math.sin(x.a) * r0 * x.r)), V.mul(n, h0 * x.h + .16 * T.R * (1 - x.h)))); const m = V.mul(V.sub(M.pos, T.pos), 1 / T.R), c = V.norm(V.sub(f.pos, T.pos)), z = V.dot(m, c), o = V.mad(m, c, -z), q = V.len(o); let im = m; if (z < 0) { im = V.mad(V.mul(o, (q / 2 + Math.sqrt(q * q / 4 - 2 * z * (1 - x.h))) / q), c, z); M.pos = V.mad(T.pos, im, T.R); }      // behind the great hole its image is lifted over the edge of the shadow
      const g1 = V.norm(V.cross(n, [.31, .2, .93])); this.duo = { m: im, on: 1 - x.h, a: Math.atan2(V.dot(m, V.cross(n, g1)), V.dot(m, g1)), r: r0 * x.r / T.R }; }      // from below it rises into the great disc, and from there on it ploughs through it
    if (!this.home && t > 148 && t < 164) for (const id of ['earth', 'neptune', 'saturn', 'jupiter', 'proxima']) b[id].here = 0;                          // left out of the picture for good before the Sun throws its gas that way
    this.fall = !this.home && t > 245 && t < 290 ? this.unspool(f, t) : null;
  }
  // It closes in quickly while the great disc still fills the view, then goes round where it can be seen, by Kepler's law: the closer, the faster
  orbit(t) {
    const T0 = 291, N = 600, dt = (TOUCH - T0) / N; if (!this.path) { const p = [0], w = r => .30 + .42 * r ** -1.5; for (let i = 0, a = 0; i < N; i++) { a += dt * smooth(T0, T0 + 3.5, T0 + i * dt) * w(this.near(T0 + (i + .5) * dt)); p.push(a); } const k = TURNS / p[N]; this.path = p.map(a => a * k); }      // as many turns as it takes to touch where we can see it
    const x = clamp((t - T0) / dt, 0, N), i = Math.min(N - 1, Math.floor(x)); return { h: 1 - smooth(T0, T0 + 5.5, t), r: this.near(t), a: lerp(this.path[i], this.path[i + 1], x - i) };
  }
  near(t) { const T0 = 291, x = clamp((TOUCH - t) / (TOUCH - T0)); return .166 - .012 * smooth(TOUCH, MERGE, t) + .834 * (.56 * x ** .44 + .44 * smooth(.52, 1, x) ** 1.5); }
  // Where the camera would stand and look if nobody turned it: (x, y) on the picture, -1 to 1, and how far away -> a place in the world
  eye(f) { const c = f.cam, d = dirVec(c.az, c.el), p = V.mad(c.F, d, c.D * c.lens), w = V.mul(d, -1), r = V.norm(V.cross(w, [0, 1, 0])), u = V.cross(r, w), a = Math.cos(c.roll), b = Math.sin(c.roll), k = Math.tan(19 * DEG) / c.lens, U = V.mad(V.mul(u, a), r, b), Q = V.mad(V.mul(r, a), u, -b);
    return { p, r: Q, u: U, w, k, at: (x, y, z) => V.add(V.mad(p, w, z), V.add(V.mul(Q, (x - c.sx) * k * 16 / 9 * z), V.mul(U, (y - c.sy) * k * z))) }; }
  // VY Canis Majoris is pulled apart. What does it comes up from behind it: a black disc many times its size, drawn where the camera can see it until the flight arrives there.
  // From the star's tip a river of its gas runs off into the distance, falls onto the disc round the hole and is wound up there
  unspool(f, t) {
    const H = bodies.m87bh, S = bodies.vycma, E = this.eye(f); if (t < 266) { H.here = 1; H.pos = V.mix(E.at(HX(t) / 960 - 1, 1 - HY(t) / 540, Math.exp(HD(t)) * H.R), H.pos, smooth(261.5, 265.8, t)); }
    const n = V.norm([.13, .98, .13]), e1 = V.norm(V.cross(n, [.31, .2, .93])), e2 = V.cross(n, e1), to = p => V.mul(V.sub(p, H.pos), 1 / H.R), ds = V.dot(V.sub(S.pos, E.p), E.w), slip = smooth(250.5, 261, t), Sp = V.add(S.pos, V.add(V.mul(E.r, -.46 * slip * ds * E.k * 16 / 9), V.mul(E.u, .34 * slip * ds * E.k))), star = to(Sp);
    const k = 1 - .55 * smooth(251, 260.5, t), R = S.R * k, pull = smooth(248.4, 254, t), away = V.norm(V.sub(V.mul(star, -1), V.mul(E.w, -V.dot(star, E.w)))), d = V.norm(V.mad(away, E.w, .08));                       // the point it is drawn out into, mostly across the picture
    const on = q => { const r = 2.75 + 9.05 * Math.exp(-.155 * q); return V.add(V.mul(e1, Math.cos(A0 + q) * r), V.mul(e2, Math.sin(A0 + q) * r)); };
    // The river keeps close to the star's distance all the way, or we would look down it as down a pipe; only its course on the picture is that of gas falling from the star onto the disc
    const at = p => { const v = V.sub(V.add(H.pos, V.mul(p, H.R)), E.p), z = V.dot(v, E.w); return [V.dot(v, E.r) / z, V.dot(v, E.u) / z, z / H.R]; }, tip = V.mad(star, d, ((1 + .35 * pull) * (1 + pull) - .1 * pull) * R / H.R), a = at(V.mad(tip, d, -.30 * R / H.R)), a2 = at(V.mad(tip, d, R / H.R)), b = at(on(Q0)), b2 = at(on(Q0 + .06)), l = Math.hypot(b[0] - a[0], b[1] - a[1]), dir = (p, q) => { const x = q[0] - p[0], y = q[1] - p[1], n = Math.hypot(x, y) || 1; return [x / n, y / n]; }, da = dir(a, a2), db = dir(b, b2);
    const river = s => { const c = 1 - s, z = a[2] * (1 + 1.2 * s), h = i => c * c * c * a[i] + 3 * c * c * s * (a[i] + da[i] * l * .42) + 3 * c * s * s * (b[i] - db[i] * l * .30) + s * s * s * b[i], q = s <= 1 ? [h(0), h(1)] : at(on(Q0 + (s - 1) * 2)); return [...V.mul(V.add(V.add(E.w, V.mul(E.r, q[0])), V.mul(E.u, q[1])), z), z * lerp(.19 * R / H.R / a[2], .029, smooth(-.1, 1, s))]; };      // relative to the camera, and how wide
    return { H, S: Sp, R, lit: V.mul(away, -1), d, pull, star, river, a0: A0, run: smooth(249.9, 259.6, t), gone: smooth(259, 265, t), head: HEAD(t), tail: 4.4 + 10.8 * smooth(263, 290, t) ** 1.6 };
  }
  disc(t) { const a = this.home ? 0 : -TAU * smooth(361, 382.4, t), c = Math.cos(a), s = Math.sin(a), X = GAL_ROWS.slice(0, 3), Y = GAL_ROWS.slice(3, 6); return a && a > -TAU ? [...V.add(V.mul(X, c), V.mul(Y, s)), ...V.add(V.mul(Y, c), V.mul(X, -s)), ...GAL_ROWS.slice(6)] : GAL_ROWS; }      // one turn of the galaxy, its arms trailing
  sunAt(t) { const c = bodies.milkyway.pos, d = V.sub(bodies.orion.pos, c), M = this.disc(t); return M === GAL_ROWS ? bodies.orion.pos : V.add(c, mvec(M, mvec(mT(GAL_ROWS), d))); }
  tune(f, id, o) {
    const t = f.t;
    if (id === 'vycma' && !this.home) o.drain = smooth(245.5, 256.5, t);
    if (id === 'vycma' && this.fall) { const { S: p, R, d, pull } = this.fall; o.cam = V.mul(V.sub(f.pos, p), 1 / R); o.rel = V.mul(o.cam, -1); o.dist = V.len(o.cam); o.R = R; o.tide = [...d, 1 + .35 * pull]; o.gain = 1 + .5 * smooth(251, 258, t); o.fade *= 1 - smooth(259.5, 262, t); }
    if (t > 230.6 && bodies[id].i < bodies.betelgeuse.i) o.fade = (o.fade ?? 1) * (1 - smooth(230.6, 232.4, t));                              // Rigel and the rest are far behind by now
    if (id === 'ton618' && !this.home) { const y = t - MERGE, d = this.duo; o.lag = HOLD * clamp((t - TOUCH) / HOLD);                                 // they touch, and for a third of a second nothing moves
      if (d && y < .22) { o.mate = [...V.mul(d.m, 1 - smooth(-.02, .22, y)), .415 * smooth(.2, .9, d.on)]; o.wake = [d.a, d.r, d.on * smooth(294.5, 298, t) * smooth(.04, 0, y)]; o.ring = [0, 0, 1.7 * smooth(TOUCH - .35, MERGE + .05, t) ** 1.3]; }
      if (y >= 0 && y < 13.5) { o.wave = [1.5 + 25 * y, 1.2 + 24 * clamp((y - DARK) / 5.4) ** 1.25, 1.5 * Math.exp(-y * 1.1), .004]; o.ring = [-.30 * smooth(0, .20, y) * Math.cos(y * 15) * Math.exp(-y * 2.2), this.kiss(f) + y * 5, o.ring?.[2] || 0]; }          // the wave leaves and takes the light with it; then, ring by ring from the inside, the disc catches fire again
    }
    if (id === 'sirius' && f.cam.sol > 184.8) { const w = this.twin(f); o.rel = V.add(o.rel, V.mul(w.off, AU / o.R)); }                             // it does not stand still either
    if (id === 'm87bh') { if (!this.home && t > 294) o.axis = V.norm(V.mix(o.axis, [-.26, .86, .42], smooth(294, 299.5, t))); const w = this.home ? 1 : smooth(264, 283, t); o.gain = lerp(.018 * (this.home ? 1 : .12 + .88 * smooth(251, 258, t)), 1, w * w); o.jet = this.home ? 1 : smooth(272, 286, t) * (1 - smooth(299, 304, t)); if (!this.home && t > 304) { o.fade *= 1 - smooth(TOUCH - 1.0, TOUCH - .2, t); o.gain *= 1 - .8 * smooth(304, TOUCH - .3, t); } if (t < 256) o.fade = smooth(245.5, 247.5, t); if (!this.home && t < 262) o.rim = [...(this.fall ? this.fall.lit : [0, 1, 0]), 1.1 * smooth(246, 250, t) * (1 - smooth(256, 262, t))]; if (this.fall && t < 290) o.thread = [this.fall.a0, this.fall.head, this.fall.tail, 1.55 * win(t, 256, 257.5, 279, 289)]; }                             // a sleeping giant, until it is fed
    if (id === 'betelgeuse' && !this.home) { // its last seconds: a shudder, a fading, and then light
      if (t > BOOM + .06) o.fade = 0; else { const x = smooth(BOOM - 3.2, BOOM, t); o.gain = 1 + .35 * smooth(BOOM - 9, BOOM - 3, t) * Math.sin(t * 3.1) * (1 - x) - .80 * smooth(BOOM - 1.5, BOOM - .5, t); }
      if (f.cam.star > .02) o.fade = 0; }
    if (f.cam.star > .25) o.fade = 0;
  }
  night(t) { const y = t - MERGE; return this.home || y > 11 ? 1 : y < 0 ? 1 + 1.3 * win(t, 245, 249, 257, 264) : 1 + 2.4 * smooth(.3, 1.2, y) * (1 - smooth(DARK + .4, DARK + 3.6, y)); }                  // with the great light gone, the stars come out
  // ---- small shocks felt by the camera: [when, how hard, how long]
  shake(f) {
    let a = 0; const t = f.t; for (const [w, k, d] of HITS) if (t > w && t < w + d * 5) a += k * Math.exp(-(t - w) / d); a += .0011 * win(t, 85.6, 86.8, 88, 89.6); { const y = f.cam.T - TOUCHED; if (y > 0 && y < 4) a += .0075 * Math.exp(-y / .75); } if (f.cam.star) a += .0016 * smooth(.1, .6, f.cam.star) * (1 - smooth(.8, 1, f.cam.star));
    if (a < 1e-5) return; const T = f.time * 23, n = k => (Math.sin(T * 1.13 + k) + Math.sin(T * 1.79 + k * 2.3) * .7 + Math.sin(T * 2.93 + k * 4.1) * .5) * a, w = V.add(V.mul(f.right, n(1)), V.mul(f.up, n(5)));
    f.fwd = V.norm(V.add(f.fwd, w)); f.right = V.norm(V.cross(f.fwd, f.up)); f.up = V.cross(f.right, f.fwd); f.rayU.uRight = V.mul(f.right, f.tX); f.rayU.uUp = V.mul(f.up, f.tY); f.rayU.uFwd = f.fwd;
  }
  kiss(f) { const d = this.duo; return d ? Math.atan2(V.dot(d.m, f.up), V.dot(d.m, f.right)) : 0; }                                       // the direction in which the two shadows met, on the picture
  spot(f, p) { const n = f.project(p); return n ? [n[0], 1 - n[1]] : null; }                       // where a place is on the picture, for effects that act on the picture
  post(f) {
    const t = f.t, out = {}, B = t - BOOM; if (this.home) return out; if (B > 0 && B < 9 && !(f.cam.star > .3)) { const y = Math.max(0, B - .30), k = 34 * Math.exp(-y * 14) + 1.6 * Math.exp(-y * 4.2), w = 1 - smooth(.30, .52, B), c = this.spot(f, bodies.betelgeuse.pos); out.flash = [k * lerp(.50, 1, w), k * lerp(.76, 1, w), k, ...(c || [.5, .5]), 8 * smooth(.30, .95, B)];      // a third of a second of nothing but white, then a blue-white glare round the star that leaves the sky black
      if (c && B < 3.2) out.shock = [...c, .10 + B * .62, .050 * Math.exp(-B * .9)]; }
    if (t > 296 && t < 321) { const c = this.spot(f, bodies.ton618.pos), x = this.orbit(t), y = t - MERGE; if (c && y < 0) out.gw = [...c, .0010 * smooth(296, 300, t) * (1 / Math.max(x.r, .16)) ** 1.25, 2 * x.a];        // all the way in, the pair stirs up small waves
      if (c && y >= 0 && y < 4) { const D = V.len(V.sub(f.pos, bodies.ton618.pos)) / bodies.ton618.R; out.rip = [...c, (1.5 + 25 * y) / (2 * D * f.tY), .15 * smooth(0, .10, y) * Math.exp(-y * .35) * smooth(4, 2, y)]; out.ripB = [2 * this.kiss(f), Math.max(.115 + .05 * y, .185 - .06 * y), .05 * Math.cos(y * 11) * Math.exp(-y * 1.7) * smooth(0, .15, y) * smooth(4, 2, y)]; }     // and then the one that counts
      if (y > 0 && y < 11) out.exposure = f.cam.exp * lerp(1, 2.6, smooth(.35, 1.1, y) * (1 - smooth(DARK + .2, DARK + 3.4, y))); }                                                   // eyes get used to the dark
    { const T = f.cam.T, x = T - 536, y = T - TOUCHED; if (x > 0 && x < 3 && f.cam.flight) { const c = this.spot(f, V.mad(f.pos, f.cam.flight.rel, -MPC)); if (c) out.shock = [...c, .05 + x * .55, .026 * Math.exp(-x * 1.3)]; }      // the bell rings
      if (y > 0 && y < 3.5) { const U = bodies.universe, c = this.spot(f, V.mad(U.pos, V.norm(meet(T).bub.slice(0, 3)), U.R)); if (c) out.shock = [...c, .04 + y * .42, .024 * Math.exp(-y * 1.1)]; } }                                                   // and two universes touch
    return out;
  }
  // Sirius B round Sirius A, in units of the distance from the Earth to the Sun. off: how far A itself is pulled aside, for B is half as heavy
  twin(f) { const A = V.mul(V.sub(bodies.sirius.pos, f.pos), 1 / AU), d = V.len(A), L = V.mul(A, 1 / d), R = V.norm(V.cross(L, [0, 1, 0])), U = V.cross(R, L), P = V.norm(V.add(V.mul(R, .80), V.mul(U, .35))), Q = V.norm(V.add(V.add(V.mul(U, .55), V.mul(R, -.25)), V.mul(L, -.80))), q = V.norm(V.mad(Q, P, -V.dot(P, Q)));
    const M = WHEEL(f.cam.T) * TAU + 2.2, e = .59; let E = M; for (let i = 0; i < 8; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); const r = V.add(V.mul(P, 19.8 * (Math.cos(E) - e)), V.mul(q, 19.8 * Math.sqrt(1 - e * e) * Math.sin(E))); return { A, P, Q: q, M, r, off: V.mul(r, -.33 * smooth(20, 90, d)), d }; }
  // the first stars: about a hundred million years after the fog cleared, in the densest places, each clearing a bubble in the dark gas around it
  firstStars(f, add) {
    const a = f.cam.first - SPARK, g = smooth(8.2, 5.2, a); if (a < 0 || g <= 0) return; this.sparks ??= (() => { const c = cameraAt(FIRST + 6), F = V.mul(dirVec(c.az, c.el), -1), R = V.norm(V.cross(F, [0, 1, 0])), U = V.cross(R, F), D = c.D * c.lens, P = V.mad(c.F, F, -D);
      return Array.from({ length: 150 }, (_, i) => { const h = k => { const x = Math.sin(i * 57.31 + k * 191.7) * 43758.5453; return x - Math.floor(x); }, z = D * (.55 + .75 * h(1)); return { p: V.add(P, V.add(V.mul(F, z), V.add(V.mul(R, (h(2) - .5) * 1.25 * z), V.mul(U, (h(3) - .5) * .72 * z)))), t: 4.6 * (i / 150) ** .55 + .3 * h(4), s: .28 + h(5) ** 5 * 1.7, c: h(6) }; }); })();
    for (const s of this.sparks) { const y = a - s.t; if (y < 0) continue; const k = g * s.s * smooth(0, .10, y) * (3.4 * Math.exp(-y * 1.5) + .42), d = V.sub(s.p, f.pos), col = s.c > .25 ? [.50, .70, 1] : [.78, .60, 1];
      add(1e30, () => { this.star.glare(f, d, { col, k, size: .055 + .10 * s.s * Math.exp(-y * 1.1), core: 1700, halo: .7, spike: .7 * s.s }); this.star.glare(f, d, { col: [.16, .30, 1], k: .10 * g * s.s * smooth(0, 1.2, y) * Math.exp(-y * .5), size: .10 + .20 * (1 - Math.exp(-y * .7)), core: 7, halo: 1.5 }); }); }
  }
  dark(f, add) {
    const t = f.t, { fx } = this, b = bodies, dist = p => V.len(V.sub(f.pos, p)), T = b.ton618, M = b.m87bh; if (this.home) return this.firstStars(f, add);
    // a star like the Sun passes in front of it, drawn to scale: 1/1420 as wide, less than a pixel. Only its light gives it away
    if (t > 238.5 && t < 251 && !this.home) { const E = this.eye(f), S = b.vycma, c = V.sub(S.pos, E.p), D = V.len(c), h = Math.acos(Math.min(.98, S.R / D)), u = (t - 240.6) / 7.6, a = lerp(-1.04, 1.04, u) * h, e = .30 - .34 * u, z = V.norm(c), x = V.norm(V.sub(E.r, V.mul(z, V.dot(E.r, z)))), p = V.mad(V.mad(V.mad(S.pos, x, 1.05 * S.R * Math.sin(a) * Math.cos(e)), E.u, 1.05 * S.R * Math.sin(e)), z, -1.05 * S.R * Math.cos(a) * Math.cos(e)), k = win(t, 239.8, 240.8, 248.4, 250), on = 1 - smooth(.86, 1, Math.abs(a / h)); add(dist(p), () => {
      this.star.glare(f, V.sub(p, f.pos), { col: [1, .26, .07], k: .55 * k * on, size: .16, core: 9, halo: .2, spike: 0 }); this.star.glare(f, V.sub(p, f.pos), { col: [1, .88, .66], k: 7 * k, size: .060, core: 1300, halo: .42, spike: .9 }); }); }
    if (t > 249.9 && t < 266 && this.fall) { const { river, H, run, gone, star } = this.fall, r = H.R, k = win(t, 249.9, 251.2, 262.5, 266), sd = V.len(V.sub(star, V.mul(V.sub(f.pos, H.pos), 1 / r))); add(sd * r * .995, () => {
      const kn = [], n = 32, a = gone ** 1.2 * 1.2, end = .10 + 1.32 * run ** 1.2, slim = lerp(.40, 1, smooth(.1, .7, end)); for (let i = 0; i < n; i++) { const s = a + (end - a) * (i / (n - 1)) ** 1.35, tip = smooth(end, a + (end - a) * .55, s), p = river(s); kn.push([p[0], p[1], p[2], p[3] * slim * (.25 + .75 * tip) * lerp(.62, 1, smooth(0, .22, s)), (.80 + .40 * smooth(0, .4, s)) * smooth(-.012, .085, s) * tip * smooth(1.40, 1.0, s) * (gone > 0 ? smooth(a - .001, a + .42, s) : 1), .52 + .30 * smooth(.05, .9, s), .9]); }
      fx.stream(f, kn, { flow: 1.7, twist: .25, rag: 1.05, abs: 1.3, hot: [1.9, .46, .065], cold: [.80, .080, .010], long: .40, root: 1.0 / (end - a), rootHot: [1.7, .15, .022], rootCold: [.95, .060, .010], k: 1.6 * k, seg: 90 }); }); }
    // the first minutes of a solar system, seen in ten seconds
    if (t > 331.5 && t < 359 && !this.home) { const u = t - 331.5, d = (1.75 + .085 * u + 4.4 * (1 - smooth(0, 4.2, u)) ** 1.5) * Math.exp(6.6 * smooth(8.7, 14.2, u) ** 1.5), x = lerp(2.6, .06, smooth(-.6, 4.8, u)), y = lerp(-.45, .04, smooth(0, 6, u)), cam = V.mul(V.add(V.mul(f.fwd, d), V.add(V.mul(f.right, x * d * f.tX), V.mul(f.up, y * d * f.tY))), -1), age = .10 + .90 * smooth(.5, 11, u), tip = smooth(0, 13, u), ax = V.norm(V.add(V.mul(f.up, lerp(.46, .90, tip)), V.add(V.mul(f.right, lerp(.42, .16, tip)), V.mul(f.fwd, lerp(-.80, -.30, tip)))));
      add(1, () => { if (t < 345.1) this.wonders.newborn(f, cam, { uAxis: ax, uK: win(t, 331.6, 333, 344.2, 345), uAge: age, uJet: smooth(.42, .85, age), uTurn: t * .8, uVeil: 1 - smooth(9.9, 13.8, u) }, this.pipe); const s = age > .40 ? 9 * smooth(.40, .425, age) * Math.exp(-(age - .40) * 26) : 0; if (s > .02) this.star.glare(f, V.mul(cam, -1), { col: [1, .86, .66], k: s, size: .9, core: 300, halo: .6, spike: 1.2 }); const far = smooth(11.8, 13.2, u) * (1 - smooth(18, 28, u)); if (far > 0) this.star.glare(f, V.mul(cam, -1), { col: [1, .88, .70], k: 2.4 * far, size: .11, core: 1500, halo: .6, spike: .8 }); }); }      // the whole of it is one more star in the cloud
    // and all around it, one after another, stars catch fire
    if (t > 329 && t < 362 && !this.home) { const O = b.orion, h = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); }, g = win(t, 329, 330, 350, 360); for (let i = 0; i < 22; i++) { const loud = i < 12, ti = loud ? SPARKS[i] : 330.2 + (i - 12) * 1.62 + h(i, 1) * .5, y = t - ti; if (y < 0) continue; const p = V.add(O.pos, V.mul([(h(i, 2) - .5) * 1.05, (h(i, 3) - .5) * .9, h(i, 4) * .42 - .04], O.R)), k = g * ((loud ? 4 : 1.7) * Math.exp(-y * 1.9) + .34) * smooth(0, .12, y); add(dist(p), () => this.star.glare(f, V.sub(p, f.pos), { col: h(i, 5) > .4 ? [.66, .80, 1] : [1, .78, .52], k, size: .10 + .22 * Math.exp(-y * 1.6), core: 1500, halo: .6, spike: .8 })); } }
    // while it turns, massive stars go off all over it: two or three a century, here thousands of years apart
    if (t > 352 && t < 386 && !this.home) { const M = b.milkyway, R = this.disc(t); for (let i = 0; i < 70; i++) { const h = k => { const x = Math.sin(i * 91.7 + k * 271.3) * 43758.5453; return x - Math.floor(x); }, y = t - (353 + i * .46); if (y < 0 || y > 1.3) continue; const r = .16 + .70 * Math.sqrt(h(1)), a = TAU * h(2), p = V.add(M.pos, V.mul(mvec(R, [Math.cos(a) * r, Math.sin(a) * r, 0]), M.R)); add(dist(p) * .98, () => this.star.glare(f, V.sub(p, f.pos), { col: h(3) > .5 ? [.78, .88, 1] : [1, .84, .66], k: 1.5 * smooth(0, .05, y) * Math.exp(-y * 3.6) * win(t, 353, 358, 382, 386), size: .045 + .05 * h(4), core: 1500, halo: .5, spike: .7 })); } }
    // ghosts over the Milky Way
    if (t > 366 && t < 390 && !this.home) add(dist(b.milkyway.pos) * .99, () => this.wonders.bubbles(f, f.obj('milkyway', { rot: mT(GAL_ROWS) }), .48 * win(t, 368.5, 373, 383.5, 388.5), smooth(367, 381, t) ** .8, this.pipe));
    // the Virgo Cluster as a lens a million light-years wide
    if (t > 434 && t < 458 && !this.home) { const c = V.sub(b.cluster.pos, f.pos), z = V.dot(c, f.fwd); if (z > 0) add(1e29, () => this.wonders.lensed(f, [V.dot(c, f.right) / z / f.tX + f.rayU.uShift[0], V.dot(c, f.up) / z / f.tY + f.rayU.uShift[1]], { uK: 1.0 * win(t, 436, 440.5, 449, 455), uE: .46 * smooth(435, 441, t) * (1 - .55 * smooth(445, 456, t)), uCore: .06, uShear: [.10, .05], uDrift: [(t - 443) * .030, (t - 443) * -.016] })); }
    // a galaxy falls into the Virgo Cluster beside us, its gas torn out into tentacles
    if (t > 421 && t < 439) add(1, () => this.jelly.draw(f, this.pipe, this.galaxy));
    // beyond everything: perhaps we are one of many
    if (f.cam.T > 595 && !this.home) for (let i = 0; i < 9; i++) { const h = k => { const x = Math.sin(i * 73.1 + k * 191.3) * 43758.5453; return x - Math.floor(x); }, y = f.cam.T - (595.7 + 3.1 * ((i + .5 * h(1)) / 9) ** .8), k = Math.exp(-(((y - .05) / .07) ** 2)) + .35 * smooth(0, .1, y) * Math.exp(-Math.max(y, 0) * 5); if (k < .004) continue; const U = b.universe, p = V.mad(U.pos, i % 3 ? V.mul(V.norm([h(2) - .5, h(3) - .5, h(4) - .5]), .75 * h(5) ** .5) : V.add(V.mul(V.norm(meet(f.cam.T).bub.slice(0, 3)), 2.1), [h(2) * 1.6 - .8, h(3) * 2 - 1, h(4) - .5]), U.R); add(1e30, () => this.star.glare(f, V.sub(p, f.pos), { col: [1, .90, .78], k: 5 * k, size: .055 + .05 * h(6), core: 1600, halo: .7 })); }       // and then the black holes evaporate, one after another: each ends in a flash
  }
  stars(f, add) {
    const t = f.t, { fx } = this, b = bodies, B = t - BOOM, bt = b.betelgeuse, dist = p => V.len(V.sub(f.pos, p));
    // Proxima b: a world with one face always to its star, losing its air to the flares
    if (t > 119 && t < 139 && !this.home) { const P = b.proxima, u = (t - 119) / 20, a = lerp(-1.0, 1.25, u) + f.cam.az, r = 3.6, p = V.mad(P.pos, [Math.sin(a) * r, .34 - .5 * u, Math.cos(a) * r], P.R), R = 6900, out = V.norm(V.sub(p, P.pos)), side = V.norm(V.cross([0, 1, 0], out)), k = win(t, 119.5, 121.5, 136, 138.5);
      add(dist(p), () => { const cam = V.mul(V.sub(f.pos, p), 1 / R), rel = V.mul(cam, -1), g = 1 + 1.4 * this.flare(f.time);
        this.moons.draw(f, { cam, rel, rot: mT(frame([0, 1, 0], out)) }, { kind: 3, E: 7 * (.7 + .5 * g), sun: V.mul(out, -1), sunC: [1, .50, .26], air: 1, airC: [.55, .60, .75] });
        fx.tail(f, this.pipe, cam, { x: out, y: side, k: k * g * 1.25, gust: .4 + .6 * this.flare(f.time) }); }); }
    // the Sun is felt before it is seen: its light floods in from the side, and its wind blows past
    if (t > 136.5 && t < 147) { const d = V.norm(V.sub(b.sun.pos, f.pos)), a = Math.min(Math.atan(f.tX * 1.10), Math.abs(Math.atan2(V.dot(d, f.right), V.dot(d, f.fwd)))) * Math.sign(V.dot(d, f.right) || 1), k = smooth(137, 141.6, t) ** 1.6 * (1 - smooth(141.3, 143.8, t)), g = V.add(V.add(V.mul(f.fwd, Math.cos(a)), V.mul(f.right, Math.sin(a))), V.mul(f.up, Math.max(-.25, Math.min(.25, V.dot(d, f.up))) - .06));
      add(0, () => { this.star.glare(f, g, { col: [1, .66, .34], k: 11 * k, size: 3.4, core: 60, halo: 1, spike: 0 }); this.star.glare(f, g, { col: [1, .86, .64], k: 9 * k, size: 1.7, core: 90, halo: 1, spike: 2.4 }); });
      const w = win(t, 137.2, 139.4, 142.4, 145), out = V.mul(d, -1); if (w > 0) add(0, () => { const u = V.norm(V.add(out, V.mul(f.up, .10 * Math.sin(t * 1.7)))); fx.rush(f, V.mul(u, -t * 5.2), V.mul(u, .115), 2.6 * w, 1500, 0, [1.5, .86, .42]); }); }
    // the Sun: arches of plasma on the lines of force, and one that lets go
    if (t > 136 && t < 167 && !(f.cam.sol > 163.6)) { const S = b.sun, o = f.obj('sun'), k = win(t, 138, 142, 160, 166); add(dist(S.pos) * .999, () => {
      const L = (az, el) => dirVec(az * DEG, el * DEG);
      for (const [c, n, sp, h, sh, kk, sd] of [[L(-34, 14), 260, .23, 1.05, .5, 1, 11], [L(18, -20), 150, .17, 1.2, 2.2, .8, 23], [L(-78, -12), 170, .19, 1.05, 1.2, .4, 57], [L(48, 26), 130, .18, 1.3, .2, .8, 41]]) fx.lines(f, o, { mode: 2, n, seg: 72, A: [sp, h, sh, 0], B: [...c, .22], k: .85 * k * kk, w: .0065, c0: [1, .24, .03], c1: [1, .60, .20], seed: sd, spot: .022, spotK: .22 });
      const age = t - 151.4, g = .20 * smooth(143, 147.5, t) + .06 * smooth(149.4, 151.5, t) + .50 * (1 - Math.exp(-Math.max(0, age) / 1.5)) + 1.15 * smooth(153.5, 168, t) ** 1.3, c = L(-61, 3), e = V.norm(V.mad([.25, 1, .2], c, -V.dot([.25, 1, .2], c)));
      // the Earth, at its true size and its true brightness, under the arch
      const p = this.grain = V.mad(S.pos, c, S.R * (1 + .60 * g)), far = V.sub(p, f.pos), r = 6371 / V.len(far) / f.tY; if (g > .5) this.star.glare(f, far, { col: [.58, .78, 1], k: 5 * smooth(155.4, 156.6, t) * k, size: r * 5, core: 55, halo: .06, spike: 0 });
      if (g > .02) this.star.eruption(f, o, { c, e, height: g, half: .09 + .34 * g, lean: [-.12, 0], k: k * (1 - smooth(160.5, 163.4, f.cam.T)), age: Math.max(age, 0), bubble: [.35 + 1.55 * (1 - Math.exp(-Math.max(0, age) / 5)) * (1 + .06 * Math.max(0, age)), 1.1 * smooth(.3, 1.6, age) * (1 - smooth(158, 162.5, f.cam.T))] }); }); }
    // Sirius from a few hundred times the distance of the Earth from the Sun: one point becomes two, and they swing round each other
    if (f.cam.T > 184.8 && f.cam.T < 190.6 && !this.home) { const w = this.twin(f), T = f.cam.T, k = win(T, 184.8, 186, 189.4, 190.6); add(dist(b.sirius.pos) * .999, () => { const S = this.star, foc = V.add(w.A, w.off);
      for (const [width, q] of [[2.2, .75], [13, .16]]) S.trace(f, { focus: foc, P: w.P, Q: w.Q, a: 19.8, e: .59, M: w.M, span: 4.6, width: width * f.px, col: V.mul([.30, .55, 1], q * k) }); S.glare(f, V.add(foc, w.r), { col: [.66, .84, 1], k: 5 * k, size: .085, core: 3000, halo: .45, spike: .5 }); }); }
    // Sirius B, and Earth beside it for scale: the same size, and right before the lens. The focus goes to them, Sirius A becomes a wall of light far behind;
    // then the dead star shows its weight, and swings the Earth around itself; then they fall away until they stand beside Sirius A as they truly are, two grains of dust
    if (t > 172 && t < 185.5 && !this.home) { const A = V.sub(b.sirius.pos, f.pos), za = V.dot(A, f.fwd), da = V.len(A), ax = V.dot(A, f.right) / za / f.tX, ay = V.dot(A, f.up) / za / f.tY, ra = b.sirius.R / da / f.tY, out = smooth(179.7, 184.1, t) ** 1.3, come = 1 - (1 - clamp((t - 172) / 2.8)) ** 3, near = win(t, 172.4, 174.4, 180.2, 182.4), k = 1 - smooth(184.6, 185.4, t);
      const d = Math.exp(lerp(Math.log(lerp(4.2e4, 1.02e5, come) * (1 + .055 * (t - 174))), Math.log(da * .97), out)), at = (x, y, u, v) => { x += -3.1 * (1 - come) + .012 * (t - 177); y += -.5 * (1 - come); return V.add(f.pos, V.add(V.mul(f.fwd, d), V.add(V.mul(f.right, lerp(x, ax + u * ra / (f.tX / f.tY), out) * d * f.tX), V.mul(f.up, lerp(y, ay + v * ra, out) * d * f.tY)))); };
      const w = at(-.50, .05, -1.22, .30), s = Math.max(0, t - 174.3), th = .62 + .30 * (t - 174) + 2 * Math.PI / 2.5 * (s - (1 - Math.exp(-1.5 * s)) / 1.5), R = 3.0 * 5850, X = V.norm(V.mad(f.right, f.up, .30)), Y = V.norm(V.mad(V.mad(V.mul(f.fwd, -.95), f.up, lerp(-.30, -.05, smooth(174, 179, t))), f.right, .14)), front = Math.sin(th) > 0;
      const e = V.add(w, V.add(V.mul(X, Math.cos(th) * R), V.mul(Y, Math.sin(th) * R))); this.pair = { w, e, k }; add(d, () => { this.star.defocus(f, .020 * win(t, 172.4, 174.4, 179.6, 180.8), lerp(1, .52, near));
        const cam = V.mul(V.sub(f.pos, w), 1 / 5850), c = V.mul(V.sub(f.pos, e), 1 / 6371), S = f.sun, px = 1 / V.len(cam) / f.tY, g = clamp(px / .10), rw = 1 / V.len(cam), re = 1 / V.len(c), apart = V.len(V.sub(V.norm(V.sub(w, f.pos)), V.norm(V.sub(e, f.pos)))), seen = front ? .10 + .90 * smooth(re - rw, re + rw, apart) : 1;                    // Earth is a little wider than this star: when it passes in front, the light goes out
        const home = () => { f.sun = V.norm(V.mad(V.norm(V.sub(w, e)), f.fwd, -.10)); this.earth.draw(f, { cam: c, rel: V.mul(c, -1), dist: V.len(c), rot: mT(spin([.1, 1, .25], t * .22 + 2.4)), E: 26 * k, night: .9 }, this.tex.earth); f.sun = S; }; if (!front) home();
        this.star.draw(f, { cam, rel: V.mul(cam, -1), dist: V.len(cam), rot: mT(spin([.2, 1, .1], t * .6)), fade: k * smooth(172, 173, t) }, WHITE_DWARF); this.star.glare(f, V.sub(w, f.pos), { col: [.42, .66, 1], k: 1.5 * k * g * seen, size: Math.min(1.9, 9 * px), core: 1e8, halo: .9, spike: 3.2, even: 1, hole: .07 }); if (front) home(); }); }
    // Rigel: a flash runs outward through the dust around it
    if (t > 192 && t < 214 && !this.home) add(dist(b.rigel.pos) * .998, () => this.echo.draw(f, this.pipe, f.obj('rigel'), { k: 1.05 * win(t, 193.4, 193.8, 207, 213), front: 1.0 + (t - 193.5) * 1.05, wide: .34, rmax: 22, hot: [.42, .70, 1.6], aft: [.80, .22, .10] }));
    // Betelgeuse: a companion ploughs through its atmosphere and leaves a wake
    if (t > 209 && B < 0) { const n = V.norm([.16, 1, .30]), F = frame(n), a0 = 1.0 + (t - 219) * .46, r = 1.34, k = win(t, 210, 213, BOOM - 1.6, BOOM - .4), P = (a, q) => V.add(V.mul(F.slice(0, 3), Math.cos(a) * q), V.mul(F.slice(3, 6), Math.sin(a) * q)); add(dist(bt.pos) * .997, () => { const o = f.obj('betelgeuse'), kn = []; for (let i = 0; i < 32; i++) { const s = i / 31, q = P(a0 - s * 3.3, r + s * .32); kn.push([...V.sub(q, o.cam), .016 + .20 * s ** .75, 1.5 * (1 - s) ** 1.15, .30 + .75 * (1 - s) ** 3, 1]); }
      fx.stream(f, kn, { hide: [[...o.rel, .985]], flow: .45, twist: .2, rag: 1, abs: 1, hot: [1.9, .60, .11], cold: [.90, .10, .014], k: 1.4 * k }); const h = V.sub(kn[0].slice(0, 3), [0, 0, 0]), oc = V.dot(V.norm(h), V.norm(o.rel)), hid = V.len(h) > o.dist && Math.acos(clamp(oc, -1, 1)) < 1 / o.dist; if (!hid) this.star.glare(f, h, { col: [.85, .92, 1], k: 2.2 * k, size: .11, core: 2600, halo: .8, spike: .6 }); }); }
    // and the end of it
    if (B > 0 && t < 247 && !this.home) { const x = B, near = 1 - .62 * smooth(230.2, 232.6, t), R = 1 + .42 * x + .62 * x * x, o = f.obj('betelgeuse'), cam = V.mul(o.cam, 1 / R), hot = Math.exp(-x * .55), k = win(t, BOOM, BOOM + .1, 233.6, 239.5);
      add(V.len(cam) < 1 ? 1e30 : dist(bt.pos) - bt.R * R, () => fx.blast(f, this.pipe, cam, { k: k * near * (1 - .40 * smooth(.6, .95, f.cam.star || 0)) * (.62 - .22 * smooth(.55, .95, hot)), age: smooth(.10, .75, hot), fold: lerp(.48, 1, smooth(.30, .045, hot)), seed: .37, blue: smooth(1.35, .50, x), ripe: .1 + .9 * smooth(.8, 4.2, x), calm: win(x, .35, .8, 2.4, 4.2) })); }
    // what is left at the centre
    if (f.cam.star > .02) { const T = f.cam.T, sp = (T - .03) * 5.4, ax = V.norm([.20, .96, .18]), S = spin(ax, sp), mag = V.norm(mvec(S, [.60, 0, .80])), pos = bt.pos, cam = V.mul(V.sub(f.pos, pos), 1 / NS_R), o = { cam, rel: V.mul(cam, -1), dist: V.len(cam), rot: mT(S) }, k = smooth(.12, .5, f.cam.star);
      add(NS_R, () => { this.pulsar.back(f, this.star, o); this.star.glare(f, V.sub(pos, f.pos), { col: [.70, .82, 1], k: 4 * smooth(.02, .2, f.cam.star) * smooth(5.4, 2.4, Math.log10(V.len(cam)) + 1.2), size: .5, core: 3000, halo: .4, spike: 1 });
        this.pulsar.draw(f, this.pipe, o, { axis: ax, mag, spin: sp, k, beam: 1 }); const M = frame(mag, S.slice(0, 3)); fx.lines(f, o, { n: 90, ax: M, A: [1.35, 9, 0, TAU], B: [0, 0, .16, 0], k: .45 * k, w: .009, c0: [.24, .30, 1], c1: [.70, .92, 1], pulse: [3, 3.4, .70, .02], seg: 70, seed: 9 }); }); }
  }
  flare(ti) { const c = ti % 8, n = Math.floor(ti / 8); return Math.exp(-c * .36) * smooth(0, .8, c) * smooth(8, 7, c) * (1.1 + .7 * (n * .618 % 1)); }
  moonsOf(t) { // Io, Europa and Ganymede keep a 4 : 2 : 1 beat
    const a = (t - 104) / 11 * TAU, n = V.norm(this.poles.jupiter), F = frame(n), p = (r, w, ph) => V.add(V.mul(F.slice(0, 3), Math.cos(a * w + ph) * r), V.mul(F.slice(3, 6), Math.sin(a * w + ph) * r));
    return [[p(5.9, 1, 2.6), .0255, 0], [p(7.6, .5, 4.4), .0218, 1], [p(10.2, .25, 5.4), .0368, 2]];
  }
  jupiter(f, add, k) {
    const J = bodies.jupiter, { fx, moons } = this, ms = this.moonsOf(f.t);
    for (const m of passing(f)) add(V.len(V.sub(f.pos, m.pos)), () => { const cam = V.mul(V.sub(f.pos, m.pos), 1 / m.R); moons.draw(f, { cam, rel: V.mul(cam, -1), rot: m.rot }, { kind: m.kind, E: 10, jets: m.jets }); });      // Europa and Io, close by
    for (const [p, r, kind] of ms) { if (kind < 2 && f.t < 105) continue; const pos = V.mad(J.pos, p, J.R), R = r * J.R, d = V.len(V.sub(f.pos, pos)); if (r * J.R / d / f.pix < .4) continue;
      add(d, () => { const cam = V.mul(V.sub(f.pos, pos), 1 / R); moons.draw(f, { cam, rel: V.mul(cam, -1), rot: mT(spin(this.poles.jupiter, f.t * .1 + kind)) }, { kind, E: 10, shadow: [...V.mul(p, -1 / r), 1 / r] }); }); }
    // the current Io drives into Jupiter, and the aurora where it lands
    if (k > 0) add(V.len(V.sub(f.pos, J.pos)) * .9995, () => { const o = f.obj('jupiter'), io = ms[0][0], F = frame(this.poles.jupiter), ph = Math.atan2(V.dot(io, F.slice(3, 6)), V.dot(io, F.slice(0, 3)));
      fx.lines(f, o, { n: 26, ax: F, A: [5.75, 6.05, 0, .10], B: [0, ph, 0, 4.6], k: 1.1 * k, w: .012, c0: [.35, .30, 1], c1: [.85, .80, 1], pulse: [5, 1.7, .55, 0], foot: .944, flat: .065, spot: .10, spotK: 1.1 });
      fx.lines(f, o, { n: 60, ax: F, A: [5.6, 6.3, 0, 2.2], B: [0, ph - 1.05, 0, 4.6], k: .16 * k, w: .010, c0: [.30, .22, .9], c1: [.55, .40, 1], pulse: [4, .6, .7, 0], foot: .944, flat: .065, spot: .06, spotK: .8, seed: 3 }); });
  }
  jupiterShadows(t) { return shadows(t, this.poles.jupiter); }
}
