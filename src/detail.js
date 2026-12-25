// Picture detail. "Light" is the floor, tuned until a weak built-in graphics chip holds 60 frames per second with it;
// every level above adds pixels, stars, finer gas and larger maps, for stronger hardware.
// A probe of a third of a second picks the level, and the film can begin at once. Whoever wants to know more presses "Test this computer": the page then draws
// its own heaviest moments, times them, and says what each level would do. Nothing waits for that, and Begin ends it.
import { gl, caps, target, free } from './gl.js';
import { clamp } from './math.js';
import { changed, put, tr } from './words.js';
export const LEVELS = ['low', 'med', 'high', 'ultra'];
export const NAMES = { low: 'Light', med: 'Standard', high: 'High', ultra: 'Ultra' };
// max: most pixels in a frame ; least: how small a frame may get before anything else gives way ; ss: at least so many pixels per screen point ; half: size of the layer gas and glow are drawn in
export const QUALITY = {
  low: { field: .5, layer: .4, sheets: 5, lines: .55, webk: .62, neb: 10, gpts: .35, web: .35, planes: 7, slab: 1024, stars: 0.35, atm: 9, tex: '4k', max: 1280 * 720, least: .42, ss: 1, half: .5 },
  med: { field: .8, layer: .5, sheets: 7, lines: 1, webk: 1, neb: 16, gpts: .6, web: .6, planes: 9, slab: 1024, stars: 0.6, atm: 12, tex: '4k', max: 1920 * 1080, least: .36, ss: 1, half: .5 },
  high: { field: 1, layer: .5, sheets: 7, lines: 1, webk: 1, neb: 24, gpts: 1, web: 1, planes: 11, slab: 2048, stars: 1, atm: 16, tex: '8k', max: 2560 * 1440, least: .36, ss: 1, half: .5 },
  ultra: { field: 1, layer: .7, sheets: 7, lines: 1, webk: 1, neb: 34, gpts: 1, web: 1, planes: 12, slab: 2048, stars: 1, atm: 22, tex: '8k', max: 3840 * 2160, least: .25, ss: 1.4, half: .72 },
};
const box = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window: ask again next time */ } } };
// Phones and tablets close a page that fills their memory, and they do it without a word: the page simply starts again. There, and wherever a start has died half-way, the film
// loads its largest maps at half the width (assets/small), keeps the small maps of the last worlds, and does not run the test, which draws up to sixty frames in one go.
const WEEK = 7 * 864e5, tab = { get: k => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch { /* private window */ } } };
let steady = false; export const stands = () => { steady = true; tab.set('starting'); };                                          // a minute after the title nothing more is loaded at once
export const died = () => { if (!steady) { box.set('slim', Date.now()); box.set('detail', null); tab.set('slim', 1); } };          // the level chosen by hand may have been the reason
if (tab.get('starting')) died();                                                                                                 // still there: the last start in this tab never ended properly
export const fell = !!tab.get('slim') || Date.now() - (box.get('slim') || 0) < WEEK, slim = fell || /iPhone|iPad|iPod|Android/.test(navigator.userAgent) || navigator.maxTouchPoints > 1 && matchMedia('(pointer: coarse)').matches;
tab.set('starting', 1); addEventListener('pagehide', () => tab.set('starting')); addEventListener('pageshow', e => { if (e.persisted && !steady) tab.set('starting', 1); });
if (slim) for (const k of Object.values(QUALITY)) Object.assign(k, { tex: '4k', slab: 1024, slim: true });
const ADDS = { low: 'Made for built-in graphics.', med: 'More stars and finer gas.', high: 'Every star, the full maps.', ultra: 'Up to 4K, finest gas, smoothest edges.' };
// when even the smallest frame of a level is too slow, the film thins gas and stars, a step at a time, and lets the frame become a little smaller still
export const thin = q => { q.sheets = Math.max(3, q.sheets - 2); q.planes = Math.max(5, q.planes - 1); q.neb = Math.max(8, q.neb - 2); q.atm = Math.max(6, q.atm - 1); q.layer = Math.max(.3, q.layer * .92); q.gpts *= .8; q.web *= .8; q.stars *= .85; q.least = Math.min(q.least, Math.max(.33, q.least * .92)); };
const VERSION = 4;
export const pixels = (k, w = innerWidth, h = innerHeight) => { const d = Math.min(Math.max(Math.min(devicePixelRatio || 1, 2), k.ss), Math.sqrt(k.max / (w * h))); return [w * d, h * d, d]; };
export const chip = () => { const r = caps.renderer.replace(/, or similar$/, ''), m = r.match(/^ANGLE \((.*)\)$/), s = (m ? m[1].split(',')[1] ?? m[1] : r).replace(/ANGLE Metal Renderer: /, '').replace(/ ?(Direct3D|OpenGL|Vulkan|\(0x).*$/, '').trim(); return s || r; };

const key = () => [VERSION, caps.renderer, innerWidth, innerHeight, devicePixelRatio].join('|');
export const saved = { choice: () => { const c = box.get('detail'); return LEVELS.includes(c) ? c : null; }, choose: c => box.set('detail', c), test: () => { const r = box.get('detail-test'); return r?.key === key() ? r : null; }, keep: r => box.set('detail-test', { ...r, key: key() }) };

// the heaviest moments of the film: two galaxies colliding, light bent round a black hole, a spiral galaxy, new stars in their gas
const SCENES = [447, 290, 390, 372], ROOM = 13.8, FRAME = 16.7;
// draw(t, time, scale, out) renders one frame of the film into a picture nobody sees; the title stands still meanwhile
export async function test({ pipe, q, draw, progress, may, stop, whole = true }) {
  const S = whole ? SCENES : SCENES.slice(1);                                                          // the collision, never the dearest of them, may still be on its way
  const px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), was = { ...q }, [W, H, half] = [pipe.W, pipe.H, pipe.hk], result = {}; let out = null, over = false, n = 0;
  const rest = async () => { await new Promise(r => setTimeout(r)); while (document.hidden && !stop?.()) await new Promise(r => document.addEventListener('visibilitychange', r, { once: true })); if (stop?.()) throw null; };                              // lets the page breathe between two bursts, but not the chip: at rest it lowers its clock, and then every number is too bad
  const run = (t, s, k) => { const a = performance.now(); for (let i = 0; i < k; i++) draw(t, 1 + ++n * .016, s, { out, outW: pipe.W, outH: pipe.H }); sync(); return (performance.now() - a) / k; };
  const time = async (t, s) => { run(t, s, 1); let ms = run(t, s, 1); await rest(); if (ms < 120) ms = run(t, s, clamp(Math.ceil(70 / ms), 1, 60)); await rest(); return ms; };                                // milliseconds of one finished frame
  try {
    for (const [i, lv] of LEVELS.entries()) {
      if (over) { result[lv] = { fps: 0 }; continue; }
      const k = QUALITY[lv], cost = []; Object.assign(q, k); pipe.fit(...pixels(k).slice(0, 2), k.half); free(out); out = target(pipe.W, pipe.H, 'rgba8');
      if (!i) { const a = performance.now(); while (performance.now() - a < 700) { run(390, 1, 1); run(390, 1, 3); await rest(); } }                     // wakes the chip
      for (const [j, t] of S.entries()) {
        const full = await time(t, 1); let s = 1, ms = full;
        if (full > ROOM) {                                                                  // too slow at full size: which size would do?
          const s1 = clamp(Math.sqrt(ROOM / full), k.least, .95), m1 = ms = await time(t, s1); s = s1;
          if (m1 <= ROOM) { s = Math.sqrt(s1 * s1 + (1 - s1 * s1) * (ROOM - m1) / Math.max(.01, full - m1)); ms = ROOM; } else if (s1 > k.least) { s = Math.max(k.least, s1 * Math.sqrt(ROOM / m1)); ms = await time(t, s); }
        }
        if (!i) for (let g = 0; g < 4 && ms > FRAME; g++) { thin(q); s = Math.min(s, Math.max(q.least, s * Math.sqrt(ROOM / ms))); ms = await time(t, s); }                       // the lightest level has nothing below it: it does what the film would do
        cost.push({ full: +full.toFixed(1), s, fps: Math.round(Math.min(60, 1000 / Math.max(FRAME, ms))) }); Object.assign(q, k); progress((i + (j + 1) / S.length) / LEVELS.length);
        if (i && cost[j].fps < 45) { over = true; break; }                                              // whatever is heavier still need not be tried
      }
      const s = Math.min(...cost.map(c => c.s)), low = Math.min(pipe.W, pipe.H); result[lv] = { fps: Math.min(...cost.map(c => c.fps)), lines: Math.round(low * s / 10) * 10, of: Math.round(low / 10) * 10, sharp: +s.toFixed(2), all: cost.map(c => c.full) };
    }
  } finally { free(out); Object.assign(q, was); pipe.fit(W, H, half); }
  // more detail is worth a slightly softer picture, not a blurred one
  let best = 'low'; for (const lv of LEVELS.slice(1)) { const r = result[lv]; if (!may(lv) || r.fps < 59 || r.sharp < .5 || r.lines < .9 * result[best].lines) break; best = lv; }
  return { levels: result, best };
}

// the choice itself: on the title page, and later behind the button "Detail"
export class Chooser {
  constructor(el, { pick, test, full, able }) {
    this.el = el; this.list = el.querySelector('div'); this.note = el.querySelector('p'); [this.again, this.full] = el.querySelectorAll('button'); this.able = able; this.full.onclick = full;
    this.list.onchange = e => pick(e.target.value); this.again.onclick = test; changed(() => { if (this.last) this.show(...this.last); });
  }
  busy(v) { this.last = null; put(this.again, 'Stop the test'); this.note.textContent = `${tr('Measuring your graphics chip')} ${Math.round(100 * v)}%`; }
  show(level, res, chosen) {
    this.last = [level, res, chosen]; this.el.disabled = false; const L = res?.levels;
    for (const e of this.list.children) { const l = e.firstChild.value, r = L?.[l]; e.firstChild.checked = l === level; e.classList.toggle('no', !!r && r.fps < 50); e.children[2].textContent = !r ? '' : r.fps ? tr('{0} fps at {1}p', r.fps, r.lines) : tr('Too heavy'); e.children[3].textContent = res && l === res.best ? tr('Recommended') : ''; }
    const r = L?.[level], how = !r ? '' : r.fps >= 59 ? (r.lines >= r.of ? tr('Holds 60 frames per second at {0}p, even in the heaviest moments.', r.of) : tr('Holds 60 frames per second: {0}p where it can, {1}p in the heaviest moments.', r.of, r.lines)) : r.fps ? tr('About {0} frames per second in the heaviest moments, more elsewhere.', r.fps) : tr('Too heavy to hold a smooth picture.');
    this.note.textContent = [tr(ADDS[level]), how, r && tr('Measured on {0}.', chip())].filter(Boolean).join(tr(' '));
    put(this.again, res ? 'Test again' : 'Test this computer'); this.again.hidden = !this.able; if (res) this.full.hidden = !this.able;
  }
}
