// The stage of the way home: one new world after another, each drawn only while the camera is near it. The path is in descent.js.
// A world is a class with draw(f, o, s): f the frame, o where the camera is ({cam, rel, dist} in radii of the body, R in km),
// s = { x: seconds since the camera arrived, d: seconds since the turning point, sun: direction to its light, k: 0..1 }.
import { V, clamp, smooth, lerp, mvec, mT, DEG } from './math.js';
import { loadImage } from './gl.js';
import { bodies, GAL_ROWS, LY, AU } from './journey.js';
import { DeepSky } from './objects/deepsky.js';
import { Crab, Helix } from './objects/remnants.js';
import { Worlds } from './objects/worlds.js';
import { Voyager } from './objects/voyager.js';
import { Moonscape } from './objects/moonscape.js';
import { mapScale } from './objects/atlas.js';
import { ORION, starAt } from './lastsky.js';
import { HOME_STOPS } from './script.js';
import { STOPS, stop, descend, MOON, MOON_POS, MOON_R, EARTH_R, SUNWARD, HOMEWARD } from './descent.js';
const win = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t)), frame = (z, x = [1, 0, 0]) => { const Z = V.norm(z), X = V.norm(V.mad(x, Z, -V.dot(x, Z))); return [...X, ...V.cross(Z, X), ...Z]; };
export const WORLDS = {};                                                             // id -> object with draw(); filled in init()
export class Homeward {
  constructor(m) { Object.assign(this, m); }
  async init(pace) {
    const v = WORLDS.voyager = new Voyager(this.star, this.pipe); v.sky = this.tex.sky; await v.init(pace);
    const ds = new DeepSky(this.star); await ds.init(pace); Object.assign(WORLDS, { hoag: ds.hoag, sombrero: ds.sombrero, omega: ds.omega });
    WORLDS.crab = new Crab(this.star, this.pipe); await WORLDS.crab.init(pace); WORLDS.helix = new Helix(this.star, this.pipe); await WORLDS.helix.init(pace);
    this.scape = new Moonscape(this.pipe, this.tex.moon); await this.scape.init(pace); this.small = new Worlds(this).all; this.load(pace);
  }
  // small maps of the small worlds, from files: there from the start, however slow the graphics card
  load(pace) { const all = { ...this.small, moon: this.scape }; this.first = Promise.all(Object.entries(all).map(async ([id, w]) => { try { await w.load?.(pace); WORLDS[id] = w; } catch (e) { console.warn(`No small map of ${id}: ${e.message}`); } })); }
  // and the sharp ones, painted behind the film: nobody needs them for another eleven minutes
  async later(pace, now = () => 0) {
    // each on its own: what fails costs one world, not all of them, and is tried once more after a pause
    const paint = async id => { if (id === 'west') { this.tex.earth.west = await loadImage(`assets/${this.q.slim ? 'small/' : ''}earth_night_west.jpg`, 'r8', { mips: true, aniso: 8 }, pace); return; }          // the lights of eastern America, 500 m a pixel, for the last picture
      this.veil(pace, id, now);
      if (id === 'moon') await this.scape.bake(this.noise, SUNWARD, this.scaleNow().moon, pace); else await this.small[id].init?.(pace); WORLDS[id] = id === 'moon' ? this.scape : this.small[id]; };
    const next = ids => HOME_STOPS.find(s => ids.includes(s.id) && s.to > now())?.id ?? ids[0];          // whichever comes into view first: someone may have skipped ahead
    const run = async ids => { const bad = []; ids = [...ids]; while (ids.length) { const id = next(ids); ids.splice(ids.indexOf(id), 1); try { await paint(id); } catch (e) { bad.push(id); if (!WORLDS[id]) this.lost.add(id); console.warn(`Without ${id} for now: ${e.message}`); } pace.shown = null; await pace(); } return bad; };
    await this.first; const bad = await run(this.q.slim ? ['west'] : [...Object.keys(this.small), 'moon', 'west']); if (!this.q.slim) this.baked = this.scaleNow(); if (bad.length) setTimeout(() => run(bad), 25000);
  }
  // a new map never replaces the old one before the viewer's eyes
  veil(pace, id, now) { pace.shown = () => pace.on?.() && this.near(id, now()); }
  // is a world in the picture at t, or about to be? and does one that comes into view within so many seconds of t have no map at all? One that failed is not waited for
  lost = new Set();
  near(id, t, reach = 2) { return HOME_STOPS.some(s => s.id === id && t > s.from - reach && t < s.to + (id === 'moon' ? 9 : 1)); }
  lacks(t, reach) { return HOME_STOPS.some(s => (this.small[s.id] || s.id === 'moon') && !WORLDS[s.id] && !this.lost.has(s.id) && this.near(s.id, t, reach)); }
  // someone has chosen more detail since: draw the maps again, larger; the old ones stay in use until the new are done
  scaleNow() { return { map: mapScale(this.pipe), moon: this.q.tex === '8k' ? 4096 : 2048 }; }
  async finer(pace, now = () => 0) {
    const n = this.scaleNow(), b = this.baked; if (!b) return; if (n.map > b.map) { b.map = n.map; for (const [id, w] of Object.entries(this.small)) { this.veil(pace, id, now); await w.init?.(pace); } }
    if (n.moon > b.moon) { b.moon = n.moon; this.veil(pace, 'moon', now); await this.scape.bake(this.noise, SUNWARD, n.moon, pace); }
  }
  at(f, id) { const s = stop(id), off = f.cam.at === id ? f.cam.off : V.sub(f.pos, s.pos), cam = V.mul(off, 1 / s.R); return { id, cam, rel: V.mul(cam, -1), dist: V.len(cam), R: s.R }; }
  sunOf(id) { if (id === 'voyager') return V.norm(V.mul(stop(id).pos, -1)); const s = stop(id), l = { pluto: [179 + 110 * smooth(70.6, 73.9, this.now ?? 0), -4 + 16 * smooth(70.6, 73.9, this.now ?? 0)], uranus: [92, 14], mars: [97, 11], trappist: [0, 0] }[id]; if (!l) return SUNWARD; const a = (s.az[1] + l[0]) * DEG, e = l[1] * DEG; return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]; }
  draw(f, lg) {
    const d = this.now = f.cam.d, D = f.cam.D, near = [], put = (z, fn) => near.push([z, fn]); this.show.firstStars(f, (z, fn) => put(z, fn));
    // matter streaming past while the camera races from one world to the next: galaxies outside, stars inside our own
    const w = descend(Math.min(d + .02, HOMEWARD)).pos, v = V.sub(w, f.pos), out = smooth(9.6, 11, d) * (f.cam.gone < f.cam.left ? lg(1.6e5 * LY, 2.5e6 * LY) : lg(1.2e6 * LY, 2.4e7 * LY)); if (out > 0) this.field.rush(f, V.mul(f.pos, 1 / LY), V.mul(v, 1 / LY), 1.5 * out); if (d > 36.3) this.show.fx.rush(f, V.mul(f.pos, 1 / LY), V.mul(v, 1 / LY), .9 * smooth(36.3, 37.3, d) * (1 - lg(400 * LY, 6000 * LY)) * (1 - smooth(60, 61.5, d)), 640, .01);
    // the two great spirals, seen from outside on the way in
    if (d < 47 && D < 3e8 * LY) for (const id of ['andromeda', 'milkyway']) { const b = bodies[id], cam = V.mul(V.sub(f.pos, b.pos), 1 / b.R), o = { id, cam, rel: V.mul(cam, -1), dist: V.len(cam), R: b.R, rot: mT(this.rows(id, f)), fade: (id === 'milkyway' ? f.high : 1) * lerp(1, .065, smooth(30.2, 33.0, d) * (1 - smooth(36.1, 38.6, d))) };             // the galaxy steps back while the cluster is the hero
      if (o.dist < 3000 && o.fade > .003) put(o.dist * b.R, () => this.galaxy.draw(f, o, this.looks[id])); }
    for (let i = 1; i < STOPS.length; i++) { const s = STOPS[i], a = STOPS[i - 1].at[1], b = i < STOPS.length - 1 ? STOPS[i + 1].at[0] : MOON.in; if (d < a || d > b) continue; const o = this.at(f, s.id); if (1 / o.dist / f.pix < .12) continue;
      put(o.dist * s.R, () => { const w = WORLDS[s.id], q = { x: d - s.at[0], d, sun: this.sunOf(s.id), k: 1 }, S = f.sun; f.sun = q.sun; if (w) w.draw(f, o, q); f.sun = S; }); }
    // the white dwarf in the eye of the Helix is a dying ember; the next light on the way is a red one that has hardly begun to burn
    if (d > 50.0 && d < 54.6) { const s = stop('helix'), t = stop('trappist'), k = smooth(50.3, 53.9, d), a = V.norm(V.sub(s.pos, f.pos)), g = V.dot(a, f.fwd) > .5 ? 1 : 0, w = win(d, 50.3, 51.3, 52.9, 53.75), e = V.norm(V.mix(V.norm(V.add(f.fwd, V.add(V.mul(f.right, -.21 * f.tX), V.mul(f.up, .045 * f.tY)))), V.norm(V.sub(t.pos, f.pos)), smooth(50.8, 53.0, d))); if (this.ember !== 0 && w > 0) this.star.glare(f, e, { col: [1, lerp(.95, .42, k), lerp(1.1, .12, k)], k: lerp(3.2, 6, k) * w, size: lerp(.07, .20, k), core: 1500, halo: .35, spike: .3 }); }
    // our own Sun, from a star among stars to the one we are heading for; then something in the dark that catches its light
    if (d > 58.4 && d < 61.6) this.star.glare(f, V.norm(V.mul(f.pos, -1)), { col: [1, .95, .86], k: 20 * win(d, 58.5, 60.0, 60.8, 61.6), size: lerp(.10, .42, smooth(58.6, 60.2, d)), core: 9000, halo: .10, spike: 1.2 });
    if (d > 59 && d < 63) { const o = this.at(f, 'voyager'), x = Math.log(3.7 / (o.dist * o.R * 1000 * f.pix)), g = smooth(-9, -1.5, x) * (1 - smooth(1.2, 3.2, x)); if (g > 0) this.star.glare(f, V.norm(o.rel), { col: [1, .93, .80], k: 5 * g, size: .11, core: 1600, halo: .25, spike: .8 }); }
    // Earth and Moon as seen from Mars: a blue star and a grey one
    if (d > 84.2 && d < 87) { const w = win(d, 83.9, 84.4, 86.1, 86.8); if (w > 0) { this.star.glare(f, V.norm(V.mul(f.pos, -1)), { col: [.42, .66, 1], k: 7 * w, size: .16, core: 1500, halo: .32, spike: .7 }); this.star.glare(f, V.norm(V.sub(MOON_POS, f.pos)), { col: [.9, .86, .8], k: 1.6 * w, size: .06, core: 1500, halo: .3, spike: .2 }); } }
    if (d > 58.5 && d < 87.4) { const c = Math.log(V.len(f.pos)), v = smooth(60, 61.4, d) * (1 - smooth(69.4, 70.8, d)), at = d < 73.6 ? V.norm(V.mix(this.sunOf('voyager'), this.sunOf('pluto'), smooth(69.3, 70.7, d))) : this.sunOf(d < 79.6 ? 'uranus' : 'mars');      // v: from Voyager the Sun is a star among stars, only brighter
      const sun = () => this.star.glare(f, at, { col: [1, .95, .86], k: 26 * win(d, 60.5, 62.5, 85, 87) * (d < 67.3 ? WORLDS.voyager.clear(this.at(f, 'voyager'), at, d) : 1), size: lerp(lerp(.16, .62, smooth(23.6, 18.5, c)), .46, v), core: lerp(4200, 11000, v), halo: lerp(.3, .075, v), spike: lerp(.8, 1.5, v) }); if (d < 67.3) put(0, sun); else sun();
      // and beside it, where Voyager looked back in 1990: one speck. In truth it is lost in the glare; here it is set apart and made just bright enough to find
      const w = win(d, 67.3, 68.2, 70.2, 71.0); if (w > 0) { const s = this.sunOf('voyager'), r = V.norm(V.cross(s, [0, 1, 0])), u = V.cross(r, s), e = V.norm(V.mad(V.mad(s, r, -.035), u, -.085)); f.dot = V.mad(f.pos, e, 1e9); this.star.glare(f, e, { col: [.40, .64, 1], k: 7 * w, size: .06, core: 1400, halo: .26, spike: 0 }); } }
    // between the planets: ice of the Kuiper belt, then the asteroids. In truth they are far emptier than this
    for (const [a, b, id, col, seed] of [[74.0, 76.0, 'uranus', [1.05, 1.18, 1.36], 0], [78.7, 81.2, 'mars', [.92, .74, .58], 5]]) { const w = win(d, a, a + .7, b - .9, b); if (w > 0) put(1, () => { const S = f.sun, A = [...f.right, ...f.up, ...f.fwd]; f.sun = this.sunOf(id);
      for (const [n, box, size, v] of [[1500, 26, .055, 7], [420, 11, .075, 9]]) this.show.fx.motes(f, { kind: 0, n, ax: A, off: [seed + d * .35, seed * .7 - d * .2, -d * v / box], vel: [0, 0, -.012 * v], box: [box, box, box], size, k: w, col }); f.sun = S; }); }
    if (d > 85) this.scape.dim(f, 1 - .88 * win(d, 85.8, 88, 97.8, 99.4));                 // next to sunlit ground the stars go out
    if (d > 83.8) { // the Moon and the Earth, at their true sizes and their true distance
      const S = f.sun; f.sun = SUNWARD; const tb = V.dot(f.pos, SUNWARD); let T = [1, 1, 1]; if (d > 100 && tb < 0) { const h = V.len(V.mad(f.pos, SUNWARD, -tb)) - EARTH_R; if (h < 120) { const k = 72 * Math.exp(-Math.max(h, -40) / 8), g = smooth(-14, 8, h); T = [.046, .108, .265].map(o => Math.exp(-o * k * .55) * g); } }      // reddened and cut by the limb
      this.star.glare(f, SUNWARD, { col: [T[0], T[1] * .94, T[2] * .86], k: 34, size: .62, spike: .55, core: 5200, halo: .11 });
      const m = V.sub(f.pos, MOON_POS), mc = V.mul(m, 1 / MOON_R), e = V.mul(f.pos, 1 / EARTH_R);
      put(V.len(m), () => { const was = f.sun; f.sun = SUNWARD; (WORLDS.moon || { draw: (f, o) => this.moon.draw(f, MOON_POS, MOON_R, this.tex.moon) }).draw(f, { cam: mc, rel: V.mul(mc, -1), dist: V.len(mc), R: MOON_R }, { x: d - MOON.in, d, sun: SUNWARD, k: 1 }); f.sun = was; });
      put(V.len(f.pos), () => { const was = f.sun; f.sun = SUNWARD; if (V.len(e) < 900) this.earth.draw(f, { cam: e, rel: V.mul(e, -1), dist: V.len(e), R: EARTH_R, E: lerp(lerp(16, 8.8, smooth(98.5, 100.8, d)), 10, f.cam.night || 0), night: 1, west: d > 104 && this.tex.earth.west, rot: mT(this.planetRot(this.POLE, (33 - .8 * (d < 110 ? d - 100 : 12 - 2 * Math.exp(-(d - 110) / 2)) - 47 * smooth(101.5, 114, d)) * DEG, 224 * DEG)) }, this.tex.earth); f.sun = was; }); f.sun = S;
    }
    if (d > 110.4) { const w = smooth(110.6, 113, d) * lerp(1, .22, smooth(116.0, 118.3, d)); for (const [id, [, , m, col]] of Object.entries(ORION)) put(1e12, () => { const b = 10 ** (-.4 * (m - 1.2) * .62); this.star.glare(f, starAt(id), { col, k: 5.2 * b * w, size: .034 * b ** .45, core: 1500, halo: .20, spike: id === 'sirius' ? .5 : 0 }); }); }      // where the film has been, seen from home
    near.sort((a, b) => b[0] - a[0]); for (const [, fn] of near) fn();
  }
  post(f) { return {}; }
}
