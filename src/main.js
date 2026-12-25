import { gl, initGL, caps, Program, loadImage, loadArray, blend, target, bindTarget, quad, free, grab, lazy, line, keep } from './gl.js';
import { V, DEG, clamp, smooth, lerp, spline, rotX, rotY, rotZ, mmul, mvec, mT } from './math.js';
import { Pipeline, Governor } from './pipeline.js';
import { bakeNoise, bakeCells } from './noise.js';
import { FULL_VS } from './glsl.js';
import { cameraAt, bodies, DURATION, OUTWARD, layout, SUN, SUN_AZ, dirVec, LY, MPC, SG, GAL_ROWS, GAL_LB, M31_ROWS, M87_DIR, SUN_IN_DISC, LOCAL, toFilm, FIRST, ALONE, KNOT, BELL, meet, TOUCHED, SOL, solPath, AU } from './journey.js';
import { tags } from './tags.js';
import { skyLast, LAST_TURN } from './lastsky.js';
import { Homeward } from './homeward.js';
import { Planetary } from './objects/planetary.js';
import { Galaxy, GALAXIES, StarStream } from './objects/galaxy.js';
import { Field, Flows } from './objects/field.js';
import { Cosmos } from './objects/cosmos.js';
import { Cluster } from './objects/cluster.js';
import { UI } from './ui.js';
import { missing, put, tr } from './words.js';
import { Light } from './light.js';
import { LEVELS, NAMES, QUALITY, Chooser, chip, pixels, saved, test, thin, slim, fell, died, stands } from './detail.js';
import { Score } from './audio.js';
import { HOME_STOPS, STATIONS } from './script.js';
import { Giant } from './objects/giants.js';
import { Moon } from './objects/moon.js';
import { Star, STARS } from './objects/star.js';
import { Nebula } from './objects/nebula.js';
import { BlackHole, HOLES } from './objects/blackhole.js';
import { Sky } from './objects/sky.js';
import { Earth } from './objects/earth.js';
import { FX } from './objects/fx.js';
import { Moons } from './objects/moons.js';
import { Show } from './show.js';
import { Pulsar, Echo } from './objects/pulsar.js';
import { Wonders } from './objects/wonders.js';
import { KPC, FALL } from './encounter.js';
import { Merger } from './objects/merger.js';
import { Jelly } from './objects/jelly.js';
import { Dawn, CLEAR, GONE, SPARK } from './objects/dawn.js';

const Q = new URLSearchParams(location.search); window.awake = true;                    // for the watch in index.html
const canvas = document.getElementById('gl');
const FOV = 38 * DEG;
const state = { t: +(Q.get('t') || 0), sim: 60, playing: false, rate: 0, target: null, v: 0, yaw: 0, pitch: 0, yawT: 0, pitchT: 0, held: false, fade: 0, cut: null, drag: false, since: 9 };
let q, tier, pipe, gov, noise, cells, sky, earth, moon, star, hole, nebula, galaxy, stream, field, flows, cosmos, cluster, show, merger, dawn, homeward, planetary; const tex = {}, giants = {};

function size() {
  const [w, h] = pixels(q); pipe.resize(w, h, q.half); if (gov) gov.min = q.least;
}

// planet-fixed (x: lon 0, z: north) -> world, with pole direction and the longitude facing `az`
function planetRot(pole, lon, az) {
  const Z = V.norm(pole), want = V.norm(V.mad(dirVec(az, 0), Z, -V.dot(dirVec(az, 0), Z))), Yw = V.cross(Z, want);
  const c = Math.cos(lon), s = Math.sin(lon);                       // want = X cos + Y sin
  const X = V.mad(V.mul(want, c), Yw, -s), Y = V.mad(V.mul(want, s), Yw, c);
  return [...X, ...Y, ...Z];
}
const SKY = mT(mmul(rotY(2.35), mmul(rotZ(0.62), rotX(-1.05))));      // artistic orientation of the celestial sphere, up to the Orion Nebula
// From there on the sky is turned the way it really lies: the band overhead is the very disc the camera rises out of.
// The change happens while the nebula fills the view. J2000 galactic axes, equatorial components:
const EQ_GAL = [[-.0548755604, -.8734370902, -.4838350155], [.4941094279, -.4448296300, .7469822445], [-.8676661490, -.1980763734, .4559837762]];
const SKY_TRUE = [0, 1, 2].flatMap(i => [0, 1, 2].map(r => EQ_GAL[0][r] * GAL_LB[0][i] + EQ_GAL[1][r] * GAL_LB[1][i] + EQ_GAL[2][r] * GAL_LB[2][i])), SKY_TURN = 326.4;

function makeFrame(cam, rw, rh, time) {
  const asp = rw / rh, tY = Math.tan(FOV / 2) * Math.max(1, 1.2 / asp) / cam.lens, tX = tY * asp;
  let az = cam.az + state.yaw, el = clamp(cam.el + state.pitch, -1.5, 1.5);
  const dir = dirVec(az, el), pos = cam.pos || V.mad(cam.F, dir, cam.D * cam.lens);
  let fwd = V.mul(dir, -1), right = V.norm(V.cross(fwd, [0, 1, 0])), up = V.cross(right, fwd);
  if (cam.pose) { fwd = cam.pose.fwd; right = V.norm(V.cross(fwd, cam.pose.up)); up = V.cross(right, fwd); if (state.yaw || state.pitch) { const a = state.yaw, b = state.pitch; fwd = V.norm(V.add(V.mul(fwd, Math.cos(a)), V.mul(right, -Math.sin(a)))); right = V.norm(V.cross(fwd, up)); fwd = V.norm(V.add(V.mul(fwd, Math.cos(b)), V.mul(up, -Math.sin(b)))); up = V.cross(right, fwd); } }
  const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll);
  [up, right] = [V.mad(V.mul(up, cr), right, sr), V.mad(V.mul(right, cr), up, -sr)];
  if (cam.turn) { const a = Math.cos(cam.turn), b = Math.sin(cam.turn); [fwd, right] = [V.mad(V.mul(fwd, a), right, -b), V.mad(V.mul(right, a), fwd, b)]; }
  const cl = Math.cos(cam.look), sl = Math.sin(cam.look);
  [fwd, up] = [V.mad(V.mul(fwd, cl), up, sl), V.mad(V.mul(up, cl), fwd, -sl)];
  const f = { cam, pos, fwd, right, up, tX, tY, rw, rh, time, q, noise, cells, sun: SUN, px: Math.max(rh / 900, 0.6), pix: 2 * tY / rh, skyRot: SKY }; f.skyRot = cam.home && cam.d > LAST_TURN ? skyLast() : cam.t < SKY_TURN ? SKY : SKY_TRUE; f.skyInv = mT(f.skyRot);
  const shift = [cam.sx * Math.min(1, asp / 1.6), cam.sy];
  f.rayU = { uRight: V.mul(right, tX), uUp: V.mul(up, tY), uFwd: fwd, uShift: shift, uPix: f.pix };
  // conservative NDC rectangle of a sphere (centre relative to camera, in radii)
  f.rect = (rel, B) => {
    const z = V.dot(rel, fwd), x = V.dot(rel, right), y = V.dot(rel, up);
    const r = [-1, -1, 1, 1];
    if (V.dot(rel, rel) <= B * B * 1.0001) return r;
    if (z < -B) return null;
    [[x, tX, 0], [y, tY, 1]].forEach(([c, tn, i]) => {
      const d = Math.hypot(c, z); if (d <= B) return;
      const th = Math.atan2(c, z), a = Math.asin(B / d);
      if (th - a > -Math.PI / 2 + .01) r[i] = clamp(Math.tan(Math.min(th - a, 1.56)) / tn + shift[i], -1, 1);
      if (th + a < Math.PI / 2 - .01) r[i + 2] = clamp(Math.tan(Math.max(th + a, -1.56)) / tn + shift[i], -1, 1);
    });
    return r[2] - r[0] < 1e-4 || r[3] - r[1] < 1e-4 ? null : r;
  };
  f.obj = (id, extra) => {
    const b = bodies[id], c = V.mul(V.sub(pos, b.pos), 1 / b.R);
    return { cam: c, rel: V.mul(c, -1), dist: V.len(c), R: b.R, ...extra };
  };
  f.project = p => { const d = V.sub(p, pos), z = V.dot(d, fwd); return z <= 0 ? null : [(V.dot(d, right) / z / tX + shift[0]) * .5 + .5, .5 - (V.dot(d, up) / z / tY + shift[1]) * .5]; };
  return f;
}

const POLE = V.norm(V.add([0, 1, 0], V.mul(dirVec(SUN_AZ, 0), 0.36)));
const tilt = (x, z) => V.norm([x, 1, z]);
const M31_SAT = [[[.12, -.34, -.20], .10, 60, 1.1, .20], [[-.40, .44, .26], .20, 13, .10, .050]];                 // M31 radii: place, size, core, halo, light
const MOON = V.norm([-.045, .17, -.98]);                                                // true distance, 60 Earth radii
const POLES = { neptune: tilt(.42, .22), saturn: tilt(-.05, .36), jupiter: tilt(-.05, .02), proxima: tilt(.2, .1), sun: tilt(.12, .02), sirius: tilt(-.3, .2), rigel: tilt(.25, .2), betelgeuse: tilt(-.2, .35), vycma: tilt(.3, -.1) };
function drawScene(f) {
  const ti = f.time;
  const D = f.cam.D, lg = (a, b) => smooth(Math.log(a), Math.log(b), Math.log(D)), ks = Math.pow(f.cam.exp, -.75);
  const obs = V.mul(V.sub(f.pos, bodies.orion.pos), 1 / MPC);                          // camera relative to the Milky Way, Mpc
  // coming home, height above the disc decides: far above it the galaxy lies below like a country, inside it only its band is left, across the whole sky
  const high = f.cam.home ? smooth(Math.log(320), Math.log(2600), Math.log(Math.abs(V.dot(V.sub(f.pos, bodies.milkyway.pos), GAL_ROWS.slice(6, 9))) / LY + 1)) : 0; f.high = high;
  const pano = f.cam.home ? (1 - high) * (1 - lg(3e5 * LY, 2e6 * LY)) : 1 - lg(300 * LY, 3200 * LY), rT = bodies.ton618.R; f.glare = 1 - .62 * lg(6 * rT, 14 * rT) * (1 - lg(130 * rT, 330 * rT));      // the quasar is so bright that a normal lens would veil its shadow
  const inside = 1 + 1.9 * lg(30 * LY, 260 * LY);                                       // leaving Orion the lens opens up: the band of the Milky Way is the only thing in sight
  const veil = smooth(0, .7, Math.abs(f.cam.t - SKY_TURN)) * (f.cam.home ? smooth(1.0, 3.6, Math.abs(f.cam.d - LAST_TURN)) : 1);      // the sky goes dark behind the nebula while it changes orientation
  const hush = f.cam.sol ? 1 - .30 * smooth(161, 166, f.cam.sol) * (1 - smooth(SOL.leave, SOL.to - 1, f.cam.sol)) : 1, night = show && !f.cam.home ? show.night(f.t) : 1; if (pano * veil > 0) sky.draw(f, .115 * ks * pano * inside * veil * hush * night, .52 * ks * pano * night * veil * (.4 + .6 * hush) * (f.cam.home ? 1 + 1.5 * smooth(110, 112.8, f.cam.d) * (1 - smooth(116.2, 118.4, f.cam.d)) : 1));
  drawCosmos(f, D, obs, lg); if (f.cam.home) { if (homeward) homeward.draw(f, lg); return; } if (f.cam.hollow > 0 && D < 2 * MPC) { lonely(f, D, lg); return; }
  if (show) show.stage(f); const near = [];
  for (const id in bodies) { const b = bodies[id]; if (!b.here || (D > 3000 * LY && b.i < bodies.orion.i)) continue; let d = V.len(V.sub(f.pos, b.pos)); if (id === 'm87bh' && show?.duo && f.t > 293 && !f.cam.home) { d = V.len(V.sub(f.pos, bodies.ton618.pos))  * .9995; } near.push([d, id]); }       // the smaller hole ploughs along the near face of the great disc
  if (tex.moon && D < 4e8) near.push([V.len(V.sub(f.pos, V.add(bodies.earth.pos, V.mul(MOON, 384400)))), 'moon']);
  if (show) show.among(f, (d, fn) => near.push([d, fn]));
  if (f.cam.sol && planetary) { const c = V.mul(V.sub(f.pos, bodies.sun.pos), 1 / AU), l = V.len(c); if (f.cam.sol < SOL.leave + 3) planetary.draw(f, f.cam.sol, c, (d, fn) => near.push([Math.min(d, 1e6) * AU, fn])); solarStars(f, l); }
  if (merged(f) > 0 && !f.cam.hollow) near.push([V.len(V.sub(f.pos, bodies.andromeda.pos)), () => merger.draw(f, pipe)]);
  near.sort((a, b) => b[0] - a[0]);
  // the Sun as seen from Earth: 0.53 degrees wide, reddened and cut by the limb
  const e = bodies.earth, rc = V.sub(f.pos, e.pos), tb = V.dot(rc, SUN);
  const far = smooth(134, 126, f.t);
  if (far > 0) {
    let T = [1, 1, 1];
    if (tb < 0) { const h = V.len(V.mad(rc, SUN, -tb)) - 6371; if (h < 120) { const k = 72 * Math.exp(-Math.max(h, -40) / 8), g = smooth(-14, 8, h); T = [.046, .108, .265].map(o => Math.exp(-o * k * .55) * g); } }
    star.glare(f, SUN, { col: [T[0], T[1] * .94, T[2] * .86], k: 34 * far, size: .62, spike: .55, core: 5200, halo: .11 });
  }
  for (const [d, id] of near) {
    if (typeof id === 'function') { id(); continue; } const pole = POLES[id];
    if (id === 'moon') moon.draw(f, V.add(bodies.earth.pos, V.mul(MOON, 384400)), 1737.4, tex.moon);
    else if (id === 'earth') { if (!tex.earth) continue;
      const o = f.obj('earth', { rot: mT(planetRot(POLE, 15 * DEG, -108 * DEG + ti * .0006 + (show ? show.earthTurn(f.t) : 0))), E: 10 }); o.night = 0.25 + 0.75 * smooth(5, 1.5, o.dist) + 1.6 * smooth(5, 9, o.dist);    // seen from Neptune's side, city lights keep the dark hemisphere from reading as a hole
      if (o.dist < 900) earth.draw(f, o, tex.earth);
    } else if (giants[id]) {
      const o = f.obj(id, { E: 10, rot: mT(planetRot(pole, 0, ti * .0045 + (id === 'jupiter' ? f.t * .42 : id === 'saturn' ? f.t * .12 : 0))), rate: 2.6, moons: id === 'jupiter' && show ? show.jupiterShadows(f.t) : null });
      o.fill = ['proxima', 'sun'].flatMap(s => { const b = bodies[s], d = V.sub(b.pos, bodies[id].pos), l = V.len(d) || 1; return [...V.mul(d, 1 / l), b.here ? 5 * (b.fade ?? 1) * Math.min(1, (b.R / l) ** 2) : 0]; });
      o.shine = id === 'neptune' ? 1 + 11 * smooth(72, 86, f.t) : 1;                     // Saturn's light on Neptune's night side, so it leaves as a globe and not as a hole
      if (o.dist < 900) giants[id].draw(f, o, tex[id], tex.ring);
    } else if (STARS[id]) {
      const o = f.obj(id, { rot: mT(planetRot(pole, 0, ti * .002)) });
      if (id === 'proxima') { const c = ti % 8, n = Math.floor(ti / 8); o.flare = Math.exp(-c * .36) * smooth(0, .8, c) * smooth(8, 7, c) * (1.1 + .7 * (n * .618 % 1)); o.flareN = n % 16; }
      if (id === 'sun' && !f.cam.home) { const a = f.t - 150.4; o.flare = smooth(0, .8, a) * Math.exp(-Math.max(0, a - 3) * .30); o.flareN = Math.max(0, a) ** .85 * .30; }
      o.fade = (1 - smooth(256.8, 259.2, f.t)) * (bodies[id].fade ?? 1);                                       // the stars are lost in the glare before the disc fills the view
      if (show) show.tune(f, id, o); if (f.cam.sol && id === 'sun') o.fade *= 1 - smooth(.10, .35, o.dist * o.R / AU);
      if (o.fade > 0) star.draw(f, o, STARS[id]);
    } else if (id === 'orion') {
      const o = f.obj(id, { rot: mT(mmul(rotY(-.12), rotX(-.10))), I: 1, pts: smooth(Math.log(bodies.ton618.R * 70), Math.log(bodies.ton618.R * 300), Math.log(D)) * (1 - smooth(14, 70, D / bodies.orion.R)), fade: smooth(Math.log(bodies.orion.R * .100), Math.log(bodies.orion.R * 2.4), Math.log(D)) * (1 - smooth(60, 260, D / bodies.orion.R)) });
      if (o.fade + o.pts > 0) nebula.draw(f, o, tex);
      const rel = V.mul(V.sub(f.pos, bodies.orion.pos), 1 / LY); stream.draw(f, rel, D / LY, lg(4 * LY, 26 * LY) * (1 - lg(4e4 * LY, 1.4e5 * LY)) * (.5 + 1.2 * lg(45 * LY, 220 * LY)));
    } else if (GALAXIES[id]) {
      const o = f.obj(id, { id, rot: mT(turnedRows(id, f)), fade: (id === 'milkyway' ? lg(24 * LY, 3200 * LY) ** 1.2 : 1) * (1 - merged(f)) }); if (o.fade < .003) continue;
      if (id === 'milkyway' && D < 3e5 * LY) { const h = mvec(o.rot, V.mul(V.sub(bodies.orion.pos, bodies.milkyway.pos), 1 / bodies.milkyway.R)); o.host = [h[0], h[1], 130 * LY / bodies.milkyway.R, Math.max(1e-4, 1 - lg(5.5e4 * LY, 1.2e5 * LY))];     // from high above the disc both ways of drawing it agree, so that is where one hands over to the other
        if (id === 'milkyway') o.flat = 1 - lg(1500 * LY, 4200 * LY);; }
      if (o.dist < 3000) galaxy.draw(f, o, GALAXIES[id]);
      if (id === 'andromeda' && o.dist < 200) for (const [p, r, core, halo, k0] of M31_SAT) { const k = k0 * o.fade; // M32, compact and bright; M110, large and faint
        const d = V.add(o.rel, mvec(M31_ROWS, p)); star.glare(f, d, { col: [1, .84, .62], k: k * smooth(200, 60, o.dist), size: r / V.dot(d, f.fwd) / f.tY, core, halo });
      }
    } else if (HOLES[id]) {
      const o = f.obj(id, { axis: V.norm(id === 'm87bh' ? [.13, .98, .13] : [-.26, .86, .42]), fade: (1 - (id === 'ton618' ? lg(330 * rT, 720 * rT) : lg(420 * rT, 1500 * rT))) * (id === 'm87bh' ? smooth(251, 253.5, f.t) : smooth(283, 285.5, f.t)) });
      o.emb = id === 'm87bh' ? 1 - smooth(261, 270, f.t) : 1 - smooth(291, 300, f.t);   // from close by, the near edge glows through a deeper column of gas
      if (show) show.tune(f, id, o);
      if (o.fade > 0 && o.dist < 6000) hole.draw(f, o, HOLES[id], tex.sky, .115 * ks * night);
    }
  }
  // From afar no lens can hold a quasar: its disc drowns in its own light, and what is left is a star, the brightest in the nebula.
  const q = lg(190 * rT, 760 * rT) * (1 - lg(900 * rT, 2000 * rT));
  if (q > 0 && bodies.ton618.here) star.glare(f, V.sub(bodies.ton618.pos, f.pos), { col: [.80, .89, 1], k: 5.2 * q * Math.min(1, 420 * rT / D), size: .80 * Math.min(1, 420 * rT / D) ** .45, spike: 1.5, even: 1, core: 1100, halo: .36, hole: 4.2 * rT / D / f.tY / .80 });
}

// the Sun as it shrinks to a star, and the brightest star in the sky, which grows into the next stop
function solarStars(f, l) {
  const T = f.cam.sol, S = V.sub(bodies.sun.pos, f.pos), k = smooth(.05, .5, l); star.glare(f, S, { col: [1, .90, .74], k: 9 * k * lerp(1, .30, smooth(20, 1500, l)) * (1 - smooth(SOL.leave + 2, SOL.leave + 5, T)), size: lerp(.40, .11, smooth(Math.log(.4), Math.log(300), Math.log(l))), core: 2600, halo: .20, spike: .8 });
  if (T > SOL.leave - 1.5 && T < SOL.to) { const at = x => { const c = cameraAt(x); return V.mul(V.sub(c.pos || f.pos, bodies.sun.pos), 1 / LY); }, p = at(T), v = V.sub(at(Math.min(T + .02, SOL.to - .001)), p); cameraAt(T); show.fx.rush(f, p, v, 1 - smooth(SOL.to - 2.2, SOL.to - 1, T)); }
  if (SOL.dir) { const n = bodies.sirius.here ? V.len(V.sub(f.pos, bodies.sirius.pos)) / bodies.sirius.R : 1e9; const w = T > 184.8 && n < 1e8 ? show.twin(f) : null; star.glare(f, w ? V.add(w.A, w.off) : SOL.dir, { col: [.72, .84, 1], k: smooth(174, 181, T) * lerp(2.4, 9, smooth(SOL.leave, 187, T)) * smooth(30, 320, n), size: lerp(.10, .22, smooth(SOL.leave, 187.5, T)), core: 2600, halo: .5, spike: 1 }); }
}
// one old galaxy with nothing around it, five trillion years from now
const LONE_ROWS = (() => { const n = V.norm([-.391, .739, -.549]), x = V.norm(V.cross([.2, .1, 1], n)), y = V.cross(n, x); return [...x, ...V.mul(y, -1), ...n]; })();
function lonely(f, D, lg) {
  const c = V.mul(V.sub(f.pos, V.add(bodies.web.pos, ALONE.pos)), 1 / ALONE.R);
  if (V.len(c) < 3000) show?.wonders.ember(f, { cam: c, rel: V.mul(c, -1), rot: mT(LONE_ROWS) }, smooth(551.2, 554.6, f.cam.T), clamp((f.cam.T - 555.6) / 7));
}
function drawCosmos(f, D, obs, lg) {
  const M = D / MPC; if (D < 5000 * LY) return;
  const win = (a, b, c, d) => smooth(a, b, f.t) * (1 - smooth(c, d, f.t));
  field.draw(f, field.sky, [0, 0, 0], { k: (f.cam.flight ? 0 : 1) * (.8 - .15 * lg(2e5 * LY, 9e5 * LY)) * lg(6000 * LY, 9e4 * LY) * (1 - lg(60 * MPC, 260 * MPC)), sky: 1 });
  const big = 1 + .8 * win(386, 392, 420, 428) + 1.7 * win(451, 458, 470, 482);   // in the two emptiest stretches galaxies are drawn larger than life
  const alone = f.cam.hollow || 0, fl = f.cam.flight, on = fl ? 1 - smooth(521.5, 524.5, f.cam.T) : 1, real = on * lg(3e4 * LY, 4e5 * LY) * (1 - lg(230 * MPC, 430 * MPC));
  const nb = f.cam.home ? null : meet(f.cam.T), xu = f.cam.T - 571, lit = f.cam.home ? 1 : (.40 * smooth(-2.6, -1.0, xu) + .60 * smooth(-.10, .06, xu)) * (1 + .75 * smooth(-.06, .06, xu) * Math.exp(-Math.max(xu, 0) * 1.5));      // the whole of it lights up on the blow
  if (M > 2000) { // the whole horizon: R = 14.25 Gpc comoving
    const o = f.obj('universe'); if (nb) show?.wonders.neighbour(f, o.cam, nb, cosmos.lv[1].tex); if (nb && f.cam.T > TOUCHED) { const x = f.cam.T - TOUCHED; star.glare(f, V.mad(V.sub(bodies.universe.pos, f.pos), V.norm(nb.bub.slice(0, 3)), nb.seat * bodies.universe.R), { col: [1, .74, .50], k: 6 * smooth(0, .10, x) * Math.exp(-x * 2.6), size: 1.3, core: 160, halo: 1, spike: .25 }); } cosmos.cmb(f, o, tex.cmb, CMB_ROT, lg(3000 * MPC, 22000 * MPC) * (1 - .96 * smooth(.15, .66, f.cam.dark || 0)) * (f.cam.dark > .955 ? 0 : 1) * (f.cam.home ? 1 : .30 + .70 * lit), nb || {});
    if (f.cam.dark > .9 && !f.cam.home) star.glare(f, V.sub(bodies.universe.pos, f.pos), { col: [1, .90, .78], k: 5 * Math.exp(-(((f.cam.dark - .955) * 60) ** 2)), size: .10, core: 1600, halo: .8 });              // the last black hole we could call ours
  }
  // Laniakea is not held together. Space outruns its gravity, and the distance beyond which nothing can ever be reached closes in: the outermost galaxies redden and go out first
  const back = f.cam.home, he = back ? 0 : smooth(478, 490, f.t), hor = [...bodies.laniakea.pos.map((v, i) => v / MPC), 250 * (26 / 250) ** he], grow = !back && f.t > 478 ? .001 + .55 * he * he : 0, light = back ? smooth(SPARK + .8, SPARK + 4.0, f.cam.first) : smooth(486.5, 498, f.t),
    young = back ? 1 - smooth(SPARK + .4, SPARK + 6.9, f.cam.first) : 0;                                                          // the web gathers itself out of almost nothing
  const glow = GLOW(Math.log(M)), hz = lg(2000 * MPC, 14000 * MPC), out = fl && f.cam.T > 562, wb = (fl && !out ? 0 : 1) * (out ? lg(820 * MPC, 1900 * MPC) : lg(1350 * MPC, 2700 * MPC)) * (1 - hz), wa = (fl && !out ? 0 : out ? lg(34 * MPC, 250 * MPC) ** 1.4 : lg(130 * MPC, 260 * MPC)) * (1 - (out ? lg(900 * MPC, 2100 * MPC) : lg(1500 * MPC, 3100 * MPC))) * (back ? 1 - smooth(10.45, 11.35, f.cam.d) : 1);      // the large run resolves nothing finer than 6 Mpc, so it waits until that is a few pixels
  if (q.webk < 1 && (hz > 0 || wa > 0 || wb > 0)) f.soft = fn => { pipe.beginLayer(.5); fn(); pipe.endLayer(); };
  cosmos.horizon(f, { cam: obs, axis: AX_H, R: 14250, k: 1.35 * hz * glow * lit * (1 - smooth(.50, .85, f.cam.dark || 0)), big: lg(2200 * MPC, 17000 * MPC), ...(nb ? { die: nb.die * .58, bub: nb.bub, front: nb.front } : {}) });
  const bell = back ? [.999, .9 * smooth(SPARK + .8, SPARK + 2.2, f.cam.first) * (1 - smooth(9.2, 11.4, f.cam.first))] : [smooth(499, 511, f.t) * .999, win(498, 501, 509, 512.5)];
  cosmos.web(f, 1, { soon: out, cam: obs, axis: AX_B, D: M, k: wb * glow * light * (out ? 1 - .35 * during(f.cam.T, 567.95, 568.3, 568.9, 569.6) : 1), soft: out ? .6 * during(f.cam.T, 567.4, 568, 568.9, 569.6) : 0, points: 0, bell, young });
  const lan = V.sub(bodies.laniakea.pos, f.pos), lz = V.dot(lan, f.fwd), gate = [(V.dot(lan, f.right) - 35 * MPC) / lz / f.tX + f.rayU.uShift[0], V.dot(lan, f.up) / lz / f.tY + f.rayU.uShift[1], 112 * MPC / Math.max(lz, 1) / f.tY, .06 + .94 * lg(330 * MPC, 860 * MPC)];
  const lone = V.mul(V.sub(V.add(bodies.web.pos, ALONE.pos), f.pos), 1 / MPC);
  if (alone > 0 && !(D < 2 * MPC)) star.glare(f, lone, { col: [1, .88, .72], k: 1.5 * alone * smooth(Math.log(260), Math.log(40), Math.log(M)), size: .030, core: 1500, halo: .8 });
  // home stays marked: from afar Laniakea is one amber point in the web, by which the pull-back can be measured
  star.glare(f, lan, { col: [1, .70, .42], k: 2.6 * (back ? 0 : 1) * (1 - alone) * lg(620 * MPC, 1500 * MPC) * (1 - lg(5200 * MPC, 15000 * MPC)), size: .115 * Math.min(1, 1300 * MPC / D) ** .55, core: 420, halo: .75 });
  cosmos.web(f, 0, { soon: out, cam: obs, axis: back ? AX_D : out ? AX_B : AX_A, D: M, k: wa * glow * light * (out ? 1 - .5 * during(f.cam.T, 567.95, 568.25, 568.6, 569.1) : 1), soft: out ? 1.5 * during(f.cam.T, 567.4, 568, 568.7, 569.4) : 0, young, points: 1.1 * (1 - young) ** 2 * (1 - lg(420 * MPC, 900 * MPC)), gate: out ? [0, 0, 1, 1] : gate, hole: out ? 0 : 190 * (1 - lg(230 * MPC, 440 * MPC)), bell });
  if (fl) { const T = f.cam.T, x = T - BELL, u = clamp(x / 5.4), R = 149 * (1 - (1 - u) ** 2.3); cosmos.knot(f, pipe, { rel: fl.rel, B: KNOT.B, ctr: V.mul(KNOT.home, 1 - smooth(526, 532, T)), k: fl.k * lerp(.58, 1, smooth(120, 480, V.len(fl.rel))) * (1 - .35 * during(T, 545.4, 546.6, 547.8, 549.2)), seen: lerp(420, 300, smooth(530, 541, T)), lay: x > 0 ? lerp(900, 75, smooth(.5, 5, x)) : 0, ref: lerp(130, 300, smooth(0, 6, x)), loom: V.len(fl.rel), wave: [Math.max(R, 1), x > 0 ? smooth(0, .12, x) * (1.0 * Math.exp(-x * 1.9) + .50 + .35 * smooth(1.8, 4.2, x)) * (1 - smooth(545, 548.5, T)) : 0, 5 + 6 * (1 - u) ** 2, Math.exp(-Math.max(x, 0) * .55)], hollow: [...KNOT.hole, 26] }); }
  if (fl && fl.k > 0) star.glare(f, V.mul(fl.rel, -MPC), { col: [1, .74, .44], k: 2.4 * fl.k * smooth(528, 534.5, f.cam.T) * (1 - smooth(538, 544, f.cam.T)) * (1 + 9 * Math.exp(-(((f.cam.T - 536.06) / .16) ** 2))), size: .26, core: 420, halo: .8 });       // the heart of the knot: ten thousand galaxies in one spot
  if (fl && f.cam.T > 561.5) { const T = f.cam.T, q = cameraAt(T + .02).pos; cameraAt(T); if (q) field.rush(f, V.mul(f.pos, 1 / LY), V.mul(V.sub(q, f.pos), 1 / LY), 2.2 * smooth(562, 564.0, T) * (1 - smooth(567.2, 568.6, T)) * (1 + 2.4 * smooth(565.2, 566.8, T)), 460, 90, Math.exp(-2.6 * smooth(564.6, 567.6, T))); }      // out again: every speck a galaxy, then every galaxy a speck
  if (fl && f.cam.T > 530) return;
  const vir = V.sub(obs, V.mul(M87_DIR, 16.5)); cluster.draw(f, vir, { star: lg(1e5 * LY, 2.5e5 * LY) * (1 - lg(12 * MPC, 40 * MPC)), gas: (.022 * smooth(424, 429, f.t) + .078 * lg(.14 * MPC, .6 * MPC)) * (1 - lg(5 * MPC, 30 * MPC)) + .10 * smooth(.8, 11, V.len(vir)) * win(411, 419, 429, 431) });
  star.glare(f, V.mul(vir, -1), { col: [1, .84, .62], k: .9 * win(412, 418, 426.5, 429.5), size: .060, core: 700, halo: .8 });   // the cluster's hot gas marks where the flight from Andromeda is heading
  flows.draw(f, obs, [...SG.X, ...SG.Y, ...SG.Z], lg(2.6 * MPC, 26 * MPC) * (1 - lg(520 * MPC, 860 * MPC)) * (back ? 0 : 1) * (fl ? 1 - smooth(526, 529.5, f.cam.T) : 1), M, lg(300 * MPC, 640 * MPC) * (back ? 0 : light), hor, grow);
  const mist = real * lg(19 * MPC, 75 * MPC) * (1 - lg(120 * MPC, 300 * MPC)); if (mist > 0) { pipe.beginLayer(.4); field.mist(f, obs, M, .58 * mist, hor, grow); pipe.endLayer(); }   // the light of galaxies too faint to list, gathered along the same walls
  if (real > 0) field.draw(f, field.real, obs, { k: real / Math.pow(big, 1.3) * (1 - .45 * win(384, 390, 414, 421)) * (1 - .45 * win(389, 394, 415, 421)) * (.9 + 1.5 * lg(1.5 * MPC, 14 * MPC) + .5 * lg(6 * MPC, 40 * MPC) + 1.4 * lg(60 * MPC, 160 * MPC)), min: 1.15 + .35 * lg(6 * MPC, 30 * MPC) * (1 - lg(90 * MPC, 200 * MPC)), size: .030 * big, frac: q.field, swarm: [...V.mul(M87_DIR, 16.5), f.t > 408 && f.t < 474 ? (f.t - 431) * .085 : 0], hor, grow });
}
const AX_A = dirVec(80 * DEG, 14 * DEG), AX_D = dirVec(-5 * DEG, 15 * DEG), AX_B = dirVec(105 * DEG, 17 * DEG), AX_H = AX_B;
// Three generations of the web hand over to one another. This exposure curve, measured from the finished picture, keeps the light steady while they do.
const GLOW_AT = [[5.464,0.458],[5.545,0.443],[5.615,0.416],[5.675,0.381],[5.727,0.34],[5.774,0.289],[5.817,0.262],[5.858,0.253],[5.9,0.257],[5.943,0.272],[5.991,0.29],[6.045,0.313],[6.107,0.341],[6.178,0.368],[6.244,0.386],[6.3,0.394],[6.349,0.398],[6.395,0.403],[6.441,0.411],[6.489,0.429],[6.544,0.468],[6.609,0.544],[6.687,0.685],[6.817,1.028],[6.848,1.121],[6.882,1.238],[6.921,1.379],[6.981,1.604],[7.01,1.709],[7.044,1.835],[7.082,1.978],[7.125,2.121],[7.173,2.291],[7.227,2.466],[7.287,2.555],[7.354,2.611],[7.428,2.597],[7.509,2.416],[7.595,2.352],[7.683,2.444],[7.772,2.727],[7.863,3.25],[7.955,3.61],[8.048,3.022],[8.142,2.16],[8.237,1.582],[8.333,1.335],[8.429,1.298],[8.525,1.36],[8.621,1.324],[8.717,1.093],[8.813,0.827],[8.909,0.645],[9.003,0.559],[9.097,0.531],[9.19,0.524],[9.282,0.524],[9.373,0.542],[9.462,0.566],[9.549,0.613],[9.635,0.671],[9.718,0.745],[9.8,0.838],[9.879,0.94],[9.955,1.035],[10.029,1.074],[10.1,0.956],[10.167,0.813],[10.232,0.735],[10.293,0.705],[10.351,0.732],[10.405,0.783],[10.455,0.823],[10.5,0.837],[10.542,0.82],[10.579,0.781],[10.632,0.77],[10.687,0.77],[10.729,0.77],[10.777,0.77],[10.829,0.77],[10.884,0.77],[10.94,0.77],[10.996,0.77]], GLOW = spline(GLOW_AT.map(g => g[0]), GLOW_AT.map(g => g[1]));
const CMB_ROT = [0, 1, 2].flatMap(i => GAL_LB.map(v => v[i]));                          // world -> galactic rows

const during = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t));
const firstView = () => { const c = cameraAt(FIRST + .01), F = V.mul(dirVec(c.az, c.el), -1), R = V.norm(V.cross(F, [0, 1, 0])), U = V.cross(R, F); return [...R, ...U, ...F]; };
export function render(t, time, scale, out) {
  const cam = cameraAt(t);
  pipe.begin(scale);
  const f = makeFrame(cam, pipe.rw, pipe.rh, time); f.t = cam.t;
  if (show && !cam.home && !app.calm) show.shake(f); const a = cam.home ? cam.first : 9e9; if (a > CLEAR - .5) drawScene(f); if (dawn && a >= 0 && a < GONE) dawn.draw(f, a, tex.cmb, CMB_ROT, dawn.base ??= firstView());       // inside the fog there is nothing else to see
  pipe.end({ exposure: cam.exp * (1 - .15 * during(cam.T, 434.0, 435.2, 435.9, 437.6)), bloom: 0.075 * (f.glare ?? 1), time, fade: state.fade * (1 - smooth(.978, .999, cam.dark || 0)), ...(cam.home ? homeward?.post(f) : show ? show.post(f) : null), ...out }); return f;
}

// Benchmark: blended, noise-heavy full-target passes, the same mix the film is made of. The best of a
// few rounds counts, so a GPU still waking from idle is not mistaken for a slow one.
const PROBE = `uniform sampler3D uNoise;in vec2 vUv;out vec4 o;uniform float uZ;
void main(){vec3 p=vec3(vUv*3.,uZ);vec4 a=vec4(0.);for(int i=0;i<20;i++){vec4 n=texture(uNoise,p);a+=n*exp(-n.g*2.);p=p*1.13+n.rgb*.21+.07;}o=a*.002;}`;
function measure() {
  noise = bakeNoise(128);
  const T = target(512, 512, 'rgba16f'), P = new Program('probe', FULL_VS, PROBE); let best = 1e9;
  const run = n => { bindTarget(T); blend.add(); P.use({ uNoise: noise }); const a = performance.now(); for (let i = 0; i < n; i++) { P.set({ uZ: i * .037 }); quad(); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.HALF_FLOAT, new Uint16Array(4)); return performance.now() - a; };
  run(2); for (let i = 0, t0 = performance.now(); i < 6 && performance.now() - t0 < 350; i++) best = Math.min(best, run(24));
  free(T); Program.cur = null; return best;
}
const PROBE_REF = 7;                                                  // ms on an Apple M1 Pro, where every scene takes under 3 ms
const may = k => { const small = Math.min(screen.width, screen.height) < 700, mem = navigator.deviceMemory || 8; return k === 'low' || mem > 2 && (k === 'med' || !small && mem >= 8 && caps.maxTex >= 8192); };      // what memory and screen allow, however fast the chip
function pickTier(ms) {
  const forced = Q.get('q') || (saved.choice() || (fell ? 'low' : !slim && saved.test()?.best)); if (QUALITY[forced]) return forced;
  const k = ms < PROBE_REF * 2.3 ? 'high' : ms < PROBE_REF * 4.4 ? 'med' : 'low';          // careful: these are the levels the test itself would recommend at such a time
  return may(k) ? k : may('med') ? 'med' : 'low';
}

const app = {
  state, sunAt: () => show ? show.sunAt(app.frame.t) : bodies.orion.pos, started: false, score: new Score(), frame: null,
  spanK: () => { const asp = innerWidth / innerHeight; return 2 * Math.tan(FOV / 2) * Math.max(1, 1.2 / asp) * asp; },
  project: p => { const n = app.frame.project(p); return n && n[0] > -.1 && n[0] < 1.1 && n[1] > -.1 && n[1] < 1.1 ? [n[0] * innerWidth, n[1] * innerHeight] : null; },
  pixels: (km, f, at) => km / (at ? V.len(V.sub(f.pos, at)) : f.cam.D * f.cam.lens) / f.tY * innerHeight / 2,
  tags: f => tags(f, app, show),
  quiet: Q.has('mute'), after: 0, began: null, dark: { x: null, done: false },          // after: seconds since the last picture; began: when this sitting started, if it did at the beginning; dark: seconds into the hold
  go(t) { state.target = clamp(t, 0, DURATION); state.playing = true; },
  scrub(t) { state.drag = true; state.target = clamp(t, 0, DURATION); }, drop() { if (state.drag) state.drag = 'last'; state.playing = true; },
  nudge(d) { const s = state, a = s.target ?? s.t; s.target = clamp(Math.abs(a - s.t) > FLY ? a + d : clamp(a + d, s.t - FLY, s.t + FLY), 0, DURATION); },              // by hand one always flies
  restart() { Object.assign(state, { t: 0, target: null, fade: 0, playing: true, v: 0, cut: null, drag: false }); app.after = 0; app.began = Date.now(); },
  start() { app.began = state.t < .5 ? Date.now() : null; app.started = true; document.body.classList.remove('title'); state.playing = true; if (!app.quiet) app.score.start(); },
  stats: () => tr('Running at {0} frames per second, {1} × {2}, {3} detail, on {4}.', Math.round(1000 / gov.dt), pipe.rw, pipe.rh, tr(NAMES[tier]), chip()),
};

// Up to FLY seconds of film the camera flies to where it is asked to go. A longer way, and every pull along the bar, leads through black, so that no
// scene flashes past: out in .35 s, back in .7 s, and never two such dips within .9 s of each other.
// In the last dark the film stands still for seven seconds of real time: first the last words stay, then there is nothing at all, then the light comes.
// On a slow line the late scenes may not be here yet: then the film waits for them in black.
const FLY = 15, HOLD = { at: OUTWARD + .30, len: 7 }, NEED = toFilm(386), FREE = 616, wants = t => !app.whole && t >= NEED && t < FREE;          // NEED to FREE: the scenes whose files may still be on their way. The way home does without them
function advance(dt) {
  const s = state, sec = dt / 1000, on = s.playing && app.started, k = app.dark; s.sim += sec; s.since += sec; s.rate += ((on ? 1 : 0) - s.rate) * Math.min(1, sec * 3);
  if (typeof s.cut === 'number') { s.cut += sec; s.fade = smooth(0, .7, s.cut); if (s.cut >= .7) { s.cut = null; s.fade = 1; } }
  const d = s.target == null ? 0 : s.target - s.t, far = Math.abs(d) > (s.drag ? .3 : FLY); if (far && s.cut !== 'out' && s.since > .9) { s.cut = 'out'; s.since = 0; }
  if (k.x != null && (s.t !== HOLD.at || s.target != null)) { k.x = null; k.done = true; app.score.free(); }                       // someone travels on, or back: the dark is over
  if (s.cut === 'out') {
    s.fade = Math.max(0, s.fade - sec / .35); const to = s.target ?? s.t, w = !s.fade && (wants(to) || to > OUTWARD && homeward.lacks(to, 45)); if (w !== app.waiting) { app.waiting = w; document.getElementById('late').hidden = !w; } if (w) { const e = document.getElementById('late'), v = wants(to) ? ` ${Math.round(100 * Math.min(1, line.lazy / LATER))}%` : ''; if (e.shown !== v) { e.shown = v; e.textContent = tr(e.dataset.t) + v; } } if (!s.fade && !w) { s.t = s.target ?? s.t; s.cut = 0; s.v = 0; s.rate = on ? 1 : 0; if (s.drag !== true) { s.target = null; s.drag = false; } }
  } else if (s.drag && !far) { if (s.drag === 'last') { s.drag = false; s.target = null; s.rate = 1; } }
  else if (s.target != null && !far) {                                    // travel: critically damped, never faster than the eye can follow
    const want = Math.sign(d) * Math.min(Math.abs(d) * 1.5, 34) + Math.sign(d) * .4; s.v += (want - s.v) * Math.min(1, sec * 2.6);
    const step = s.v * sec; if (Math.abs(d) < .06 || (Math.sign(step) === Math.sign(d) && Math.abs(step) >= Math.abs(d))) { s.t = s.target; s.target = null; s.v = 0; s.rate = 0; } else s.t = clamp(s.t + step, 0, DURATION);
  } else if (s.target == null) {
    s.v = 0; const to = Math.min(DURATION, s.t + (s.rate + (s.rate > .9 ? app.score.pull() : 0)) * sec);
    if (k.x == null && !k.done && on && !app.bench && s.t < HOLD.at && to >= HOLD.at) { k.x = 0; s.t = HOLD.at; app.score.hold(); }
    if (k.x == null) s.t = to; else if (on && (k.x += sec) >= HOLD.len && app.score.go()) { k.x = null; k.done = true; s.rate = 1; }
  }
  if (s.t > OUTWARD && s.cut !== 'out' && s.cut == null && homeward?.lacks(s.t, 6)) { s.cut = 'out'; s.target ??= s.t; s.since = 0; }
  if (wants(s.t) && s.cut !== 'out') { s.cut = 'out'; s.target = Math.max(s.target ?? 0, s.t); s.t = NEED - .01; s.since = 0; }
  if (s.t < HOLD.at - 12) k.done = false; app.after = s.t < DURATION - .05 ? 0 : app.after + (on && s.target == null ? sec : 0); awake(on && app.after < 6);
  if (!s.held && s.rate > .5) { const k = Math.exp(-sec * .22); s.yawT *= k; s.pitchT *= k; }
  const e = 1 - Math.exp(-sec * 7); s.yaw += (s.yawT - s.yaw) * e; s.pitch += (s.pitchT - s.pitch) * e;
  if (s.cut == null) { s.fade += (1 - s.fade) * Math.min(1, sec * 1.1); if (s.fade > .996) s.fade = 1; }
}
// Twelve minutes without a touch: the screen must not go to sleep. The browser drops the request when the page is hidden, so it is made again on return
let lock = null, wanted = false;
const ask = async () => { try { const l = await navigator.wakeLock.request('screen'); if (wanted) lock = l; else l.release(); } catch { /* not supported, or the battery is low */ } };
function awake(on) { if (on === wanted) return; wanted = on; if (on) ask(); else { lock?.release().catch(() => {}); lock = null; } }
document.addEventListener('visibilitychange', () => { if (!document.hidden && wanted) ask(); });
// less movement, if the system asks for it (src/show.js reads this)
{ const m = matchMedia('(prefers-reduced-motion: reduce)'); app.calm = m.matches; m.onchange = () => { app.calm = m.matches; }; }

const SMALL = /^(milkyway|earth_(day_4k|aux_4k|elev|patch_\w+)|jupiter|moon|orion_color|mw_\w+|m31_\w+|web_[ab]\d)\.jpg$/;          // the files that also exist at half the width
const LATER = 27.3e6;          // bytes
async function boot() {
  initGL(canvas);
  const ms = measure(); tier = pickTier(ms); q = { ...QUALITY[tier] }; cells = bakeCells(96);
  gov = new Governor(q.least, 1);
  const guess = () => clamp(Math.sqrt(13 / (({ low: 1.9, med: 2.6, high: 2.9, ultra: 6 })[tier] * ms / PROBE_REF)), Math.max(gov.min, app.speed?.levels[tier]?.sharp || 0), 1); gov.scale = guess();        // first guess, so the opening does not stutter while it learns
  pipe = new Pipeline(canvas); size(); addEventListener('resize', () => app.testing || size()); Program.cur = null;
  gov.onStarve = () => { thin(q); gov.min = q.least; };
  const queue = [], pace = () => document.hidden ? null : new Promise(r => queue.push(r));
  // is it the chip that is slow, or only the screen? Two pictures of this moment, timed to their end
  const cost = () => { const px = new Uint8Array(4), end = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); let ms = 1e9; end(); for (let i = 0; i < 2; i++) { const a = performance.now(); render(state.t, state.sim, gov.scale); end(); ms = Math.min(ms, performance.now() - a); } return ms; };
  const slow = [], busy = () => app.started && state.playing && !(state.t >= 599.2 && state.t < OUTWARD + .4) && !app.waiting, calm = () => document.hidden ? null : new Promise(r => slow.push(r)); let n4 = 0;       // work that may go on behind the title and, thinly, behind the film; at full force only in the black before the first light
  calm.ms = () => busy() ? state.t > OUTWARD ? 5 : 3 : app.waiting ? 30 : 14; calm.hurry = () => !!app.waiting; calm.on = () => state.playing && !app.waiting;                        // how long one slice of it may take the graphics card
  let done = 0; const TOTAL = 49, have = { tex: q.tex, slab: q.slab };
  const tick = p => p.then(v => { done++; if (!app.open) bar(done / TOTAL); return v; }), $ = id => document.getElementById(id);
  let top = 0; const bar = v => { top = Math.max(top, v); $('bar').style.transform = `scaleX(${Math.min(1, top).toFixed(3)})`; };
  const A = n => (slim && SMALL.test(n) ? 'assets/small/' : 'assets/') + n, eq = { mips: true, aniso: 8, wrap: 'repeat', wrapT: 'clamp' }, cl = { mips: true, aniso: 8 };
  const bin = n => tick(grab(A(n), 'arrayBuffer')), img = (n, f, o, p) => tick(loadImage(A(n), f, o, p));
  const slabs = k => [...'01234567'].map(i => A(`web_${k}${i}.jpg`));
  // more than half of all the data belongs to scenes after the seventh minute: the colliding galaxies and the cosmic web. On a fast line it is waited for; on a slow one the film begins without it, and it comes in behind
  const easy = Object.assign(() => app.open ? calm() : pace(), { slice: () => !app.open || app.waiting ? 30 : state.t > 300 ? 10 : 6 }); for (const n of ['merger.bin', 'web_a.bin', 'web_b.bin', 'web_knot.bin', 'web_knot.jpg', 'web_thread.jpg']) lazy.add(A(n)); for (const k of 'ab') for (const u of slabs(k)) lazy.add(u); for (const n of ['mw_disc', 'mw_dust', 'm31_disc', 'm31_dust']) keep.set(A(n + '.jpg'), null);
  const later = async mrg => {
    const [wa, wb, wpa, wpb, mbin] = await Promise.all([tick(loadArray(slabs('a'), have.slab, easy)), tick(loadArray(slabs('b'), have.slab, easy)), bin('web_a.bin'), bin('web_b.bin'), bin('merger.bin'), bin('web_knot.bin').then(b => cosmos.beads(b)), tick(cosmos.volume(grab(A('web_knot.jpg'), 'blob'), easy)), tick(cosmos.thread(grab(A('web_thread.jpg'), 'blob'), easy))]);
    cosmos.init([{ tex: wa, pts: wpa, box: 378, mean: .22 }, { tex: wb, pts: wpb, box: 1512, mean: .27 }]); await easy();
    await mrg.init(mbin, [{ rows: GAL_ROWS, R: 50000 * LY / KPC, look: GALAXIES.milkyway, url: A('mw_disc.jpg'), dust: A('mw_dust.jpg') }, { rows: M31_ROWS, R: 76000 * LY / KPC, look: GALAXIES.andromeda, url: A('m31_disc.jpg'), dust: A('m31_dust.jpg') }], easy); merger = mrg; keep.clear(); if (window.U) window.U.merger = mrg;
  };

  // stage one: the opening shot, on screen while the title is up
  earth = new Earth(); star = new Star(pipe); moon = new Moon();
  const [mw, stars, day, aux, elev, pday, pnight, pelev] = await Promise.all([
    img('milkyway.jpg', 'rgba8', { ...eq, aniso: 0 }), bin('stars_sky.bin'), img(`earth_day_${q.tex}.jpg`, 'srgb8', eq), img(`earth_aux_${q.tex}.jpg`, 'rgb8', eq), img('earth_elev.jpg', 'r8', eq),
    img('earth_patch_day.jpg', 'srgb8', cl), img('earth_patch_night.jpg', 'r8', cl), img('earth_patch_elev.jpg', 'r8', cl)]);
  tex.sky = mw; tex.earth = { day, aux, elev, pday, pnight, pelev }; sky = new Sky(mw, stars); earth.bake(); Program.cur = null;
  const ui = app.ui = new UI(app); let last = performance.now(), warm = null, div = 1, n = 0, prev = last, late = 0; const gaps = [], light = app.light = new Light();
  requestAnimationFrame(function loop(now) {
    requestAnimationFrame(loop);
    // on 90-240 Hz displays run at full rate while it is comfortable, otherwise at an even division near 60
    // the refresh interval is the shortest common gap, never the typical one: a struggling PC must not pass for a 30 Hz screen. Only a steady stretch counts, as a mean over eight:
    // after a long frame Safari sends the next a millisecond later. A little longer than thought is a wrong guess put right; much longer is a slow PC
    const g = now - prev; prev = now; gaps.push(g);
    if (gaps.length >= 90) {
      const up = (a, b) => a - b, v = clamp(gaps.slice(7).map((_, i) => gaps.slice(i, i + 8).reduce((a, b) => a + b) / 8).sort(up)[8], 2.7, 16.9), mid = [...gaps].sort(up)[45], even = gaps.filter(x => Math.abs(x - mid) < mid * .15).length > 75, had = app.speed?.levels[tier]; gaps.length = 0;
      if (v > mid * .94 && (!app.vs || v < app.vs * .9 || v > app.vs * 1.04 && v < app.vs * 1.35)) { app.vs = v; if (LEVELS.indexOf(tier) < 2) div = Math.max(1, Math.floor(16.67 / v + .2)); }
      // exactly half speed, although the test held 60 at this very size, or the picture is as small as it gets and still takes the chip no time: the browser saves power, or the screen has 30 Hz. A smaller picture would gain nothing, so the full one comes back
      if (mid < 25) app.half = 1; else if (app.half !== 2 && even && mid > 31 && mid < 36 && (had ? had.fps >= 60 && gov.scale <= Math.max(gov.min, had.sharp) * 1.05 : app.ready && !app.testing && gov.scale <= gov.min * 1.05 && app.asked !== tier && (app.asked = tier, cost() < 12))) { app.half = 2; Object.assign(q, QUALITY[tier]); gov.min = q.least; gov.ceil = gov.max; gov.hold = gov.miss = gov.starve = 0; gov.scale = Math.min(1, (had?.sharp ?? .6) * 1.35); }
    }
    if (app.vs && app.vs < 12.5 && div === 1 && app.started) { late += g > app.vs * 1.6 ? 1 : -.06; late = Math.max(0, late); if (late > 12 || gov.scale < .75 && gov.hold > 0) div = Math.max(1, Math.floor(16.67 / app.vs + .2)); }
    gov.target = (app.vs || 16.7) * div * (app.half || 1);
    if (++n % div) return;
    const raw = now - last, dt = Math.min(raw, 60); last = now; queue.shift()?.(); if (slow.length && (!busy() || state.t > OUTWARD || ++n4 % (gov.gpu && gov.gpu < gov.target * .75 ? 1 : 4) === 0)) slow.shift()();          // every fourth frame, or every one while the chip has time to spare
    if (warm) { warm(); return; }
    if (app.testing) return;
    if (state.hold) { state.fade = 1; state.yaw = state.pitch = 0; light.fetch(); app.frame = render(state.t, state.sim, state.hold); light.take(pipe, true); ui.update(.2, app.frame); ui.idle = 0; return; }
    advance(dt); if (app.started || app.ready && !app.baking) gov.tick(raw); light.fetch(); gov.beginGPU(); const a = app.frame, f = app.frame = render(app.ready ? state.t : 0, state.sim, gov.scale); gov.endGPU();      // while the rest is still loading there is only the Earth to show
    light.take(pipe); ui.update(dt / 1000, f); const c = state.cut;                                    // after a cut the first frames may be slow: the music waits for them
    if (a && dt > 0) app.score.update(state.t, app.started && state.playing && state.target == null && !state.drag && state.rate > .9 && !(c >= 0 && c != null && c < .2), c != null ? 0 : Math.abs(Math.log(f.cam.D / a.cam.D)) / dt * 1000, c != null && !state.drag);
  });
  for (const e of ['pointerup', 'keydown']) addEventListener(e, () => { if (app.started && !app.quiet && !app.bench) app.score.start(); });      // a page opened in mid-film has had no Begin click: the first touch brings the sound
  document.addEventListener('visibilitychange', () => { app.score.suspend(document.hidden); if (document.hidden) for (const l of [queue, slow]) while (l.length) l.shift()(); last = performance.now(); });

  // stage two: everything else, uploaded a strip per frame
  dawn = new Dawn(); const mrg = new Merger(); hole = new BlackHole(); nebula = new Nebula(); galaxy = new Galaxy(); stream = new StarStream(); field = new Field(); flows = new Flows(); cosmos = new Cosmos(); cluster = new Cluster(galaxy.s); for (const g of ['neptune', 'saturn', 'jupiter']) giants[g] = new Giant(g);
  const two = Promise.all([
    img('jupiter.jpg', 'srgb8', eq, pace), img('saturn.jpg', 'srgb8', eq, pace), img('neptune.jpg', 'srgb8', eq, pace), img('saturn_ring.png', 'rgba8', { mips: true }, pace),
    img('moon.jpg', 'srgb8', eq, pace),
    img('orion_color.jpg', 'srgb8', cl, pace), img('orion_depth.jpg', 'r8', {}, pace), bin('orion_stars.bin'),
    img('mw_disc.jpg', 'rgb8', cl, pace), img('mw_dust.jpg', 'r8', cl, pace), img('m31_disc.jpg', 'rgb8', cl, pace), img('m31_dust.jpg', 'r8', cl, pace),
    img('galaxy_atlas.jpg', 'rgb8', { mips: true }, pace), bin('galaxies_2mrs.bin'), bin('flows.bin'), img('cmb.jpg', 'r8', eq, pace)]);
  let whole = two.then(() => later(mrg)); whole.catch(() => {}); const [jup, sat, nep, ring, lun, ori, oriZ, oriS, mwD, mwU, m31D, m31U, atlas, gals, flw, cmb] = await two;
  Object.assign(tex, { moon: lun, orion: ori, orionZ: oriZ, cmb, jupiter: jup, saturn: sat, neptune: nep, ring });
  Object.assign(GALAXIES.milkyway, { disc: mwD, dust: mwU }); Object.assign(GALAXIES.andromeda, { disc: m31D, dust: m31U }); field.atlas = atlas;
  nebula.init(oriS); await pace(); stream.init(26000, GAL_ROWS.slice(6)); await pace(); field.init(gals, SG, V.mul(M87_DIR, 16.5), GAL_ROWS.slice(6), LOCAL); await pace(); flows.init(flw);
  cluster.init(); await pace();
  await Promise.all([galaxy.stars('milkyway', A('mw_disc.jpg'), 42000, 1.3552, .010), galaxy.stars('andromeda', A('m31_disc.jpg'), 30000, 1, .010)]);
  show = new Show({ fx: new FX(), moons: new Moons(), pulsar: new Pulsar(), echo: new Echo(), wonders: new Wonders(), jelly: new Jelly(), galaxy, pipe, star, earth, tex, poles: POLES }); planetary = new Planetary({ pipe, star, earth, giants, tex, fx: show.fx, nose: V.norm(V.mad(dirVec(-62 * DEG, -4 * DEG), SOL.n, -V.dot(dirVec(-62 * DEG, -4 * DEG), SOL.n) * .8)) }); planetary.init(SOL.n, solPath); homeward = new Homeward({ q, field, show, star, earth, galaxy, stream, pipe, tex, moons: show.moons, planetRot, POLE, rows: turnedRows, looks: GALAXIES, moon, noise }); await homeward.init(pace);
  while (!Program.all.every(p => p.done)) await pace();
  { let a = performance.now(); for (const p of Program.all) { p.finish(); if (performance.now() - a > 9) { await pace(); a = performance.now(); } } } hole.bake(); Program.cur = null; await pace(); await app.score.prepare(pace);
  // draw every station once into a thumbnail so no pipeline is compiled mid-flight
  const LATE = ['trappist', 'pluto', 'uranus', 'mars', 'moon'], thumb = target(64, 36, 'rgba8'), list = [...STATIONS.map(s => s.from + 4), ...[395, 356, 462, 524].map(toFilm), 40, 60, 87, 106, 110, 166, 172, 180, 187, 248, 250, 258, 282, 372, 408, 436, 447, 460, 476, 540, 558, 566.6, 585, 603, 607, 611, 613, 615, ...HOME_STOPS.filter(s => !LATE.includes(s.id)).map(s => s.from + 2), 631.5, 638.5, 703, 714.6], finals = [...HOME_STOPS.filter(s => LATE.includes(s.id)).map(s => s.from + 2), 684.9, 687.7, 688.4, 693, 697];
  const small = t => { const h = state.fade; render(t, 1, .12, { out: thumb, outW: 64, outH: 36 }); state.fade = h; };
  const wait = [list.filter(wants), list.filter(t => !wants(t))]; list.splice(0, 99, ...wait[1]); const start = performance.now(), slow4 = () => (LATER - line.lazy) / (line.got / (performance.now() - line.t0)) > 5000 && line.lazy < LATER * .98;      // more than five seconds to go?
  for (let i = 0; i < list.length;) { await new Promise(r => { warm = () => { const a = performance.now(); let n = 0; do small(list[i++]); while (++n < 3 && i < list.length && performance.now() - a < 8); warm = null; r(); }; if (document.hidden) warm(); }); bar((29 + 14 * i / list.length) / TOTAL); }
  app.open = !Q.has('t') && !Q.get('bench') && !(+Q.get('at') > NEED - 20) && slow4();
  const complete = async () => { // a lost connection is asked again and again: there are minutes to spare
    for (let n = 0; ; n++) try { await whole; break; } catch (e) { if (!app.open && n > 1) throw e; console.warn('later: ' + e.message); await new Promise(r => setTimeout(r, 6000)); whole = later(mrg); }
    for (const [i, t] of wait[0].entries()) { if (app.open) { for (let k = 0; k < 8 && !app.waiting; k++) await new Promise(r => setTimeout(r, 50)); await calm(); small(t); } else { await new Promise(r => { warm = () => { small(t); warm = null; r(); }; if (document.hidden) warm(); }); bar((43 + 6 * i / wait[0].length) / TOTAL); } }
    app.whole = true;
  };
  const all = complete(); if (!app.open) await all; else all.catch(e => console.error(e.message));
  // the last worlds: behind the title; if someone begins at once, a sliver every fourth frame, and their first pictures in the black before the first light
  let brush; const painted = new Promise(r => { brush = r; }), rest = async () => { app.baking = true; try { await homeward.later(calm, () => state.target ?? state.t); } finally { brush(); } for (const t of finals) { while (busy() && state.t < OUTWARD) await new Promise(r => setTimeout(r, 150)); if (busy()) await new Promise(r => setTimeout(r, 1200)); await calm(); small(t); } app.baking = false; };
  window.U = { missing,
    render, state, caps, DURATION, pipe, gov, cameraAt, app, tier, ms, q, merger, homeward,
    async shot(t, time = 100, scale = 1) { state.playing = false; state.t = t; state.sim = time; state.hold = scale; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); },
    bench(t, n = 40, scale = 1) { const px = new Uint8Array(4); const fin = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); render(t, 1, scale); fin(); const a = performance.now(); for (let i = 0; i < n; i++) render(t, 1 + i * .016, scale); fin(); return (performance.now() - a) / n; },
  };
  // another level, at any time: what is drawn changes with the next frame, larger maps are fetched behind it and swapped in when they are whole
  let job = null;
  const finer = async () => {
    if (q.tex === '8k' && have.tex !== '8k') { have.tex = '8k'; const [d, x] = [await loadImage(A('earth_day_8k.jpg'), 'srgb8', eq, calm), await loadImage(A('earth_aux_8k.jpg'), 'rgb8', eq, calm)], old = [tex.earth.day, tex.earth.aux]; tex.earth.day = d; tex.earth.aux = x; old.forEach(free); }
    await all; if (q.slab > have.slab) { have.slab = q.slab; for (const [i, k] of ['a', 'b'].entries()) { const t = await loadArray(slabs(k), q.slab, calm), old = cosmos.lv[i].tex; cosmos.lv[i].tex = t; free(old); } }
    await painted; if (state.t < OUTWARD) { const b = app.baking; app.baking = true; try { await homeward.finer(calm, () => state.target ?? state.t); } finally { app.baking = b; } }          // only this waits for the first maps to be done. The Earth and the web do not: whoever begins at once would see them coarse for ten minutes
  };
  const apply = lv => { if (!QUALITY[lv]) return; tier = app.tier = window.U.tier = lv; Object.assign(q, QUALITY[lv]); size(); Program.cur = null; div = 1; gov.ceil = gov.max; gov.gpu = gov.miss = gov.hold = 0; gov.cool = 30; gov.scale = guess(); job = (job || Promise.resolve()).then(finer).catch(e => console.error(e.message)); };
  // the test: only when asked for. The film can begin, or another level be picked, in the middle of it: then it ends within a tenth of a second or so
  let ended = Promise.resolve(); const tryOut = async () => {
    if (app.started) return; if (app.testing) { app.quit = true; return; }
    app.testing = true; app.quit = false; let over, r = null; ended = new Promise(f => { over = f; }); const fade = state.fade; chooser.busy(0); await pace();
    try { r = await test({ pipe, q, may, whole: app.whole, draw: render, stop: () => app.quit, progress: v => chooser.busy(v) }); } catch (e) { if (e) console.warn('speed test: ' + e.message); }
    Program.cur = null; state.fade = fade; app.testing = false; size(); last = performance.now(); if (r) { app.speed = r; saved.keep(r); if (!saved.choice() && r.best !== tier) apply(r.best); } chooser.show(tier, app.speed, !!saved.choice()); over(); };
  const pick = lv => { saved.choose(lv); if (app.testing) { app.quit = true; ended.then(() => { apply(lv); chooser.show(lv, app.speed, true); }); return; } apply(lv); chooser.show(lv, app.speed, true); };
  // the long one, ?bench in the address: it plays a few seconds of every stop
  const full = async () => {
    app.quit = true; put($('fulltest'), 'Loading the sky'); const [{ bench }] = await Promise.all([import('./bench.js'), ended, all, late0]); put($('fulltest'), 'Full speed test, 4 minutes'); if (app.started) return; app.started = app.bench = true; const c = document.body.classList; c.remove('title'); c.add('hide');
    bench({ state, gov, pipe, tier, leave() { app.started = app.bench = false; Object.assign(state, { t: 0, target: null, fade: 0, cut: 0, v: 0, rate: 0, playing: false }); apply(tier); c.remove('hide'); c.add('title'); } }); };
  const chooser = app.chooser = new Chooser($('detail'), { pick, test: tryOut, full, able: !slim }); if (Q.has('bench')) $('fulltest').hidden = false;
  app.tier = tier; app.speed = slim ? null : saved.test();
  const late0 = rest(); Promise.all([late0, all]).then(() => free(thumb), () => {});                  // both draw into it
  chooser.show(tier, app.speed, !!saved.choice());
  if (Q.has('t')) await late0;
  // ?at=300 is a link to a moment: the title page over the picture of that second. (?t=300 is for tests: a still picture, no title)
  const at = Q.has('t') ? 0 : clamp(+Q.get('at') || 0, 0, DURATION - 1); if (at > OUTWARD + 40) await late0; if (at) { state.t = at; state.fade = 0; }
  app.ready = true; bar(1); const b = $('begin'); b.disabled = false; put($('beginText'), at ? 'Begin here' : 'Begin'); $('trouble').hidden = true; b.onclick = () => { app.quit = true; app.start(); canvas.focus?.(); };
  $('over').hidden = !at; $('over').onclick = () => { state.t = state.fade = 0; app.start(); };
  if (Q.has('t')) { app.started = true; document.body.classList.remove('title'); if (Q.get('ui') !== '1') document.body.classList.add('hide'); state.playing = Q.has('play'); }
  if (Q.get('bench') === 'now') full();
  document.body.dataset.ready = '1'; setTimeout(stands, 60000); setTimeout(() => sessionStorage.removeItem('lost'), 120000);
}
// from the moment they start to fall, both spirals turn as well (src/encounter.js)
const merged = f => merger && !f.cam.home ? merger.share(f.t) : 0;                    // flying home, through the past, the two have not met yet
function turnedRows(id, f) {
  const t = f.t, mw = id === 'milkyway', m = mw ? show && t < FALL ? show.disc(t) : GAL_ROWS : M31_ROWS, a = merger && !f.cam.home ? -merger.spin(t, mw ? 0 : 1) : 0; if (!a) return m;
  const c = Math.cos(a), s = Math.sin(a), X = m.slice(0, 3), Y = m.slice(3, 6); return [...V.add(V.mul(X, c), V.mul(Y, s)), ...V.add(V.mul(Y, c), V.mul(X, -s)), ...m.slice(6)];
}
// A driver reset (common on weak or overheated GPUs) wipes everything on the card: start again at the same second, one level lighter.
canvas.addEventListener('webglcontextlost', e => {
  e.preventDefault(); died(); const n = +sessionStorage.getItem('lost') || 0; if (n > 2) { put(document.getElementById('beginText'), 'The graphics driver keeps resetting. Close other programs and reload.'); document.body.classList.add('title'); return; }
  sessionStorage.setItem('lost', n + 1); const u = new URLSearchParams(location.search); u.set('q', LEVELS[Math.max(0, LEVELS.indexOf(tier) - 1)]); if (app.started) { u.set('t', state.t.toFixed(1)); u.set('ui', '1'); if (state.playing) u.set('play', ''); } location.search = u;
});
boot().catch(e => {
  document.body.dataset.error = e.message; console.error(e.message);
  if (/WebGL2|floating-point/.test(e.message)) put(document.getElementById('beginText'), 'This needs a browser with WebGL 2'); else stuck();                  // stuck() is in index.html: it must work even if this file never arrives
});
