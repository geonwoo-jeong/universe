// How bright is the picture behind the words? Every twelfth frame the finished picture is drawn once more, thumbnail size, and
// fetched without waiting for the graphics chip. A soft dark cloud behind each block of words then takes away just as much light
// as its lines need to stay readable. Over a dark picture there is no cloud at all.
import { gl, target, free, bindTarget, quad, blend } from './gl.js';
import { clamp } from './math.js';
const DOTS = 192 * 108, LIN = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }), enc = v => v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055;
export class Light {
  constructor() { this.n = 0; this.raw = null; this.fresh = this.dead = false; }
  // before a frame is drawn: the browser answers only after every command given so far, and now there are none waiting. After the drawing the same call can cost a whole frame
  fetch() {
    this.fresh = false; if (this.dead || !this.sync) return;
    try {
      if (gl.getSyncParameter(this.sync, gl.SYNC_STATUS) !== gl.SIGNALED) { if (++this.wait > 300) throw new Error('no answer'); return; }
      gl.deleteSync(this.sync); this.sync = null; const n = this.w * this.h * 4; if (this.raw?.length !== n) this.raw = new Uint8Array(n);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.raw); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); this.fresh = true;
    } catch (e) { this.lost(e); }
  }
  lost(e) { this.dead = true; console.warn('Brightness of the picture unknown: ' + e.message); }
  // right after a frame: the last program still holds everything that frame was made of, so only the target has to change
  take(pipe, often) {
    if (this.dead || this.sync) return;
    try {
      if (++this.n < (often ? 2 : 12)) return; this.n = 0;
      const w = Math.round(Math.sqrt(DOTS * pipe.W / pipe.H)), h = Math.round(DOTS / w);
      if (w !== this.w || h !== this.h) { free(this.t); this.t = target(this.w = w, this.h = h, 'rgba8'); this.raw = null; this.buf ??= gl.createBuffer(); this.n = 99; return; }      // a new texture takes the place of the picture on its unit: next frame, then
      bindTarget(this.t); blend.off(); pipe.comp.use(); quad();
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, w * h * 4, gl.STREAM_READ); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);      // unbound at once: every other reader wants its pixels in memory
      this.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); this.wait = 0;
    } catch (e) { this.lost(e); }
  }
  // the share of light to take away, so that in the box (CSS pixels) no more than a twentieth is brighter than lim (0 to 1, as on screen), and no spot the size of a few letters much brighter
  need(b, lim) {
    if (this.dead) return .4; if (!this.raw || !b) return 0;
    const { raw, w, h } = this, x0 = clamp(Math.floor(b.left / innerWidth * w), 0, w - 3), x1 = clamp(Math.ceil(b.right / innerWidth * w), x0 + 3, w), y0 = clamp(Math.floor(h - b.bottom / innerHeight * h), 0, h - 3), y1 = clamp(Math.ceil(h - b.top / innerHeight * h), y0 + 3, h), W = x1 - x0, L = this.l?.length >= W * (y1 - y0) ? this.l : this.l = new Float32Array(W * (y1 - y0));
    for (let y = y0, i = 0; y < y1; y++) for (let x = x0, q = (y * w + x0) * 4; x < x1; x++, q += 4) L[i++] = .2126 * LIN[raw[q]] + .7152 * LIN[raw[q + 1]] + .0722 * LIN[raw[q + 2]];
    let top = 0; for (let y = 1; y < y1 - y0 - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x, v = L[i - W - 1] + L[i - W] + L[i - W + 1] + L[i - 1] + L[i] + L[i + 1] + L[i + W - 1] + L[i + W] + L[i + W + 1]; if (v > top) top = v; }
    const n = W * (y1 - y0); return clamp((1 - lim / Math.max(enc(Math.max(top / 9 * .75, L.slice(0, n).sort()[Math.floor(n * .95)])), 1e-3)) / .88, 0, .86);                     // at the ends of a line the cloud has 88 percent of its strength
  }
}

// The cloud: every line of the words, widely blurred, so that it follows their ragged shape and has no edge or corner anywhere; the darker it has to be, the wider the blur. Two canvases: a new shape fades in over the old one
const phi = x => { const t = 1 / (1 + .2316419 * Math.abs(x)), p = 1 - .39894228 * Math.exp(-x * x / 2) * t * (.31938153 + t * (-.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return x < 0 ? 1 - p : p; };
export const around = l => l.length ? { left: Math.min(...l.map(r => r.left)), top: Math.min(...l.map(r => r.top)), right: Math.max(...l.map(r => r.right)), bottom: Math.max(...l.map(r => r.bottom)) } : null;
export class Cloud {
  constructor(host, lim) { this.lim = lim; this.a = this.want = 0; this.k = 1; this.c = [0, 1].map(() => { const e = document.createElement('canvas'); e.o = 0; host.append(e); return e; }); }
  aim(l, light, more = []) { // l: the lines of words now on screen, as rectangles; more: others in the same cloud, to be measured each by itself
    if (!l?.length) { this.want = 0; return; }
    const n = Math.max(...l.concat(more).map(r => light.need(r, this.lim))); if (n > this.want || n < this.want - .025) this.want = n;                       // does not breathe with every speck
    const b = around(l), o = this.b, near = (p, q, a, z) => p - q <= a && q - p <= z, deep = this.want > (this.deep ? .4 : .52); if (!o || deep !== this.deep || l.length !== this.n || !near(b.left, o.left, 60, 3) || !near(o.right, b.right, 60, 3) || !near(b.top, o.top, 8, 3) || !near(o.bottom, b.bottom, 8, 3)) { this.b = b; this.n = l.length; this.deep = deep; this.shape(l); }
  }
  shape(l) {
    const u = clamp(innerWidth / 1920, .5, 1.5) * (this.deep ? 1.55 : 1), sx = 46 * u, sy = 25 * u, ex = 44 * u, ey = 28 * u, mx = ex + 2.7 * sx, my = ey + 2.7 * sy, b = this.b, q = 5, x0 = b.left - mx, y0 = b.top - my, w = Math.ceil((b.right - b.left + 2 * mx) / q), h = Math.ceil((b.bottom - b.top + 2 * my) / q), c = this.c[0], out = new Float32Array(w * h).fill(1);
    this.c.reverse(); this.k = this.a < .02 ? 1 : 0; const run = (n, o, a, z, s) => Float32Array.from({ length: n }, (_, i) => { const p = o + (i + .5) * q, e = Math.min(1, (i + .5) / 6, (n - i - .5) / 6); return e * (phi((p - a) / s) - phi((p - z) / s)); });
    for (const r of l) { const X = run(w, x0, r.left - ex, r.right + ex, sx), Y = run(h, y0, r.top - ey, r.bottom + ey, sy); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++) out[i++] *= 1 - X[x] * Y[y]; }
    c.width = w; c.height = h; const g = c.getContext('2d'), d = g.createImageData(w, h); for (let i = 0; i < out.length; i++) d.data[i * 4 + 3] = 255 * (1 - out[i]) + .5; g.putImageData(d, 0, 0);
    c.style.cssText = `left:${x0}px;top:${y0}px;width:${w * q}px;height:${h * q}px;opacity:${c.o = 0}`;
  }
  step(dt) { // about half a second to come, a little longer to go
    this.a += (this.want - this.a) * (1 - Math.exp(-dt / (this.want > this.a ? .16 : .32))); if (this.a < .004 && !this.want) this.a = 0; this.k = Math.min(1, this.k + dt / .6);
    const s = this.k * this.k * (3 - 2 * this.k); for (const [i, e] of this.c.entries()) { const o = this.a * (i ? s : 1 - s); if (Math.abs(o - e.o) > .003 || !o !== !e.o) e.style.opacity = e.o = o; }
  }
}
