// Thin WebGL2 layer: context, programs with reflected uniforms, textures, targets.
export let gl = null;
export const caps = {};

export function initGL(canvas) {
  gl = canvas.getContext('webgl2', {
    alpha: false, antialias: false, depth: false, stencil: false,
    powerPreference: 'high-performance', preserveDrawingBuffer: false,
  });
  if (!gl) throw new Error('WebGL2 is not available in this browser.');
  caps.cbf = !!gl.getExtension('EXT_color_buffer_float');
  caps.cbhf = !!gl.getExtension('EXT_color_buffer_half_float');
  if (!caps.cbf && !caps.cbhf) throw new Error('This GPU cannot render to floating-point targets.');
  gl.getExtension('OES_texture_float_linear');
  gl.getExtension('EXT_float_blend');
  caps.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  caps.maxAniso = caps.aniso ? gl.getParameter(caps.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 1;
  caps.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  caps.parallel = gl.getExtension('KHR_parallel_shader_compile');
  caps.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  caps.renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.disable(gl.DITHER);
  return gl;
}

const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler3D;precision highp sampler2D;\n';

export class Program {
  constructor(name, vs, fs, defines = {}) {
    this.name = name;
    const d = Object.entries(defines).map(([k, v]) => `#define ${k} ${v}\n`).join('');
    this.src = [HEAD + d + vs, HEAD + d + fs];
    const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    this.vs = mk(gl.VERTEX_SHADER, this.src[0]);
    this.fs = mk(gl.FRAGMENT_SHADER, this.src[1]);
    this.p = gl.createProgram();
    gl.attachShader(this.p, this.vs); gl.attachShader(this.p, this.fs);
    gl.linkProgram(this.p);
    this.u = null;
    Program.all.push(this);
  }
  get done() { return !caps.parallel || gl.getProgramParameter(this.p, caps.parallel.COMPLETION_STATUS_KHR); }
  finish() {
    if (this.u) return;
    if (!gl.getProgramParameter(this.p, gl.LINK_STATUS)) {
      let msg = `[${this.name}] ` + gl.getProgramInfoLog(this.p);
      for (const [s, i] of [[this.vs, 0], [this.fs, 1]]) {
        const log = gl.getShaderInfoLog(s);
        if (log && !gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
          const lines = this.src[i].split('\n');
          msg += '\n' + log.split('\n').slice(0, 6).map(l => {
            const m = l.match(/ERROR: \d+:(\d+)/);
            return m ? l + '\n    > ' + lines[m[1] - 1] : l;
          }).join('\n');
        }
      }
      throw new Error(msg);
    }
    this.u = {}; let unit = 0;
    const n = gl.getProgramParameter(this.p, gl.ACTIVE_UNIFORMS);
    gl.useProgram(this.p);
    for (let i = 0; i < n; i++) {
      const a = gl.getActiveUniform(this.p, i), nm = a.name.replace(/\[0\]$/, '');
      const loc = gl.getUniformLocation(this.p, a.name);
      const e = { loc, type: a.type, unit: -1 };
      if (a.type === gl.SAMPLER_2D || a.type === gl.SAMPLER_3D || a.type === gl.SAMPLER_2D_ARRAY) { e.unit = unit++; gl.uniform1i(loc, e.unit); }
      this.u[nm] = e;
    }
  }
  use(vals) {
    this.finish();
    if (Program.cur !== this) { gl.useProgram(this.p); Program.cur = this; }
    if (vals) this.set(vals);
    return this;
  }
  set(vals) {
    for (const k in vals) {
      const e = this.u[k]; if (!e) continue;
      const v = vals[k];
      switch (e.type) {
        case gl.FLOAT: v.length !== undefined ? gl.uniform1fv(e.loc, v) : gl.uniform1f(e.loc, v); break;
        case gl.INT: case gl.BOOL: gl.uniform1i(e.loc, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(e.loc, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(e.loc, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(e.loc, v); break;
        case gl.FLOAT_MAT3: gl.uniformMatrix3fv(e.loc, false, v); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(e.loc, false, v); break;
        default:
          gl.activeTexture(gl.TEXTURE0 + e.unit);
          gl.bindTexture(e.type === gl.SAMPLER_3D ? gl.TEXTURE_3D : e.type === gl.SAMPLER_2D_ARRAY ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, v && v.tex ? v.tex : v);
      }
    }
    return this;
  }
}
Program.all = []; Program.cur = null;

const FMT = {
  rgba16f: () => [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT],
  rg16f: () => [gl.RG16F, gl.RG, gl.HALF_FLOAT],
  r11g11b10f: () => caps.cbf ? [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT] : [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT],
  rgba32f: () => [gl.RGBA32F, gl.RGBA, gl.FLOAT],
  rgba8: () => [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE],
  srgb8: () => [gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE],
  rgb8: () => [gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE],
  r8: () => [gl.R8, gl.RED, gl.UNSIGNED_BYTE],
};

function params(target, { filter = 'linear', wrap = 'clamp', mips = false, aniso = 0, wrapT } = {}) {
  const f = filter === 'linear' ? gl.LINEAR : gl.NEAREST;
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : f);
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, f);
  const w = m => ({ clamp: gl.CLAMP_TO_EDGE, repeat: gl.REPEAT, mirror: gl.MIRRORED_REPEAT }[m]);
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, w(wrap));
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, w(wrapT || wrap));
  if (target === gl.TEXTURE_3D) gl.texParameteri(target, gl.TEXTURE_WRAP_R, w(wrap));
  if (aniso && caps.aniso) gl.texParameterf(target, caps.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(aniso, caps.maxAniso));
}

export function tex2D(w, h, fmt, data = null, opt = {}) {
  const t = { tex: gl.createTexture(), w, h };
  const [i, f, ty] = FMT[fmt]();
  gl.bindTexture(gl.TEXTURE_2D, t.tex);
  const lv = opt.mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
  gl.texStorage2D(gl.TEXTURE_2D, lv, i, w, h);
  if (data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, f, ty, data);
  params(gl.TEXTURE_2D, opt);
  if (opt.mips && data) gl.generateMipmap(gl.TEXTURE_2D);
  return t;
}
export function tex3D(w, h, d, fmt, data = null, opt = {}) {
  const t = { tex: gl.createTexture(), w, h, d };
  const [i, f, ty] = FMT[fmt]();
  gl.bindTexture(gl.TEXTURE_3D, t.tex);
  const lv = opt.mips ? Math.floor(Math.log2(Math.max(w, h, d))) + 1 : 1;
  gl.texStorage3D(gl.TEXTURE_3D, lv, i, w, h, d);
  if (data) gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, w, h, d, f, ty, data);
  params(gl.TEXTURE_3D, opt);
  if (opt.mips && data) gl.generateMipmap(gl.TEXTURE_3D);
  return t;
}
export function mip(t) {
  const k = t.d ? gl.TEXTURE_3D : gl.TEXTURE_2D;
  gl.bindTexture(k, t.tex); gl.generateMipmap(k);
}

// One dropped connection must not end the journey: ask again, a little later each time.
// Never response.blob(): Chrome keeps large ones on disk and fails outright when the disk is nearly full.
// A download has stalled when for twenty seconds nothing at all has arrived, neither here nor in any other: on a slow line many wait their turn
// line: how much has come in since the first byte, and how much of it was of the kind that may wait (lazy)
let pulse = 0; const STALL = 20000; export const lazy = new Set(), line = { t0: 0, got: 0, lazy: 0, busy: 0, queue: [] };
// maps that are read a second time, to scatter stars after them, are kept: a server need not allow the browser to store anything
export const keep = new Map();
export async function grab(url, as, n = 0) {
  if (lazy.has(url)) { // two at a time: a browser opens only six lines to one server, and the music must always find one free
    if (line.busy >= 2) await new Promise(r => line.queue.push(r)); else line.busy++;
    try { return await load(url, as, n); } finally { const r = line.queue.shift(); if (r) r(); else line.busy--; }
  }
  if (keep.has(url) && as === 'blob') { let p = keep.get(url); if (!p) keep.set(url, p = load(url, as)); try { return await p; } catch (e) { keep.set(url, null); throw e; } } return load(url, as, n);
}
async function load(url, as, n = 0) {
  const stop = new AbortController(), t0 = performance.now(); let dead = false; const watch = setInterval(() => { if (performance.now() - Math.max(t0, pulse) > STALL) { dead = true; stop.abort(); } }, 1000);
  try {
    const r = await fetch(url, { signal: stop.signal, priority: lazy.has(url) ? 'low' : 'auto', ...(n && { cache: 'reload' }) }); if (!r.ok) throw Object.assign(new Error('Missing ' + url), { gone: r.status === 404 });
    const rd = r.body.getReader(), parts = []; let size = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; pulse = performance.now(); parts.push(value); size += value.length; line.t0 ||= pulse; line.got += value.length; if (lazy.has(url)) line.lazy += value.length; }
    const all = new Uint8Array(size); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } return as === 'blob' ? new Blob([all], { type: r.headers.get('content-type') || '' }) : all.buffer;
  } catch (e) { if (dead) e = new Error('Stalled ' + url); if (n > 3 || e.gone) throw e; clearInterval(watch); await new Promise(r => setTimeout(r, 300 * 3 ** n)); return load(url, as, n + (dead ? 2 : 1)); }
  finally { clearInterval(watch); }
}
// A piece of a decoded picture, ready to upload with put(). Firefox (seen in 162) uploads a piece cut out of a bitmap from the top of the whole picture,
// whatever its place: where a test of two pixels finds that, the whole bitmap is handed over and the graphics library told what to skip.
const RAW = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }; let cuts = null;
const canCut = () => cuts ??= (async () => {
  const all = await createImageBitmap(new ImageData(new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]), 1, 2), RAW), b = await createImageBitmap(all, 0, 1, 1, 1, RAW), t = target(1, 1, 'rgba8'), px = new Uint8Array(4);
  gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null); free(t); all.close(); b.close(); return px[0] > 128;
})().catch(() => false);
export async function piece(bmp, x, y, w, h) {
  const cut = !(x || y || w < bmp.width || h < bmp.height) ? bmp : await canCut() ? await createImageBitmap(bmp, x, y, w, h, RAW) : null;
  return { put(fn) { if (cut) return fn(cut); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y); fn(bmp); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); }, close() { if (cut && cut !== bmp) cut.close(); } };
}
// Decode off the main thread, then upload in strips so no single frame stalls.
export async function loadImage(url, fmt, opt = {}, pace) {
  const blob = await grab(url, 'blob');
  const bmp = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'none' });
  const t = tex2D(bmp.width, bmp.height, fmt, null, opt);
  const [, f, ty] = FMT[fmt]();
  const strip = 512;
  for (let y = 0; y < bmp.height; y += strip) {
    const h = Math.min(strip, bmp.height - y);
    const part = await piece(bmp, 0, y, bmp.width, h);
    if (pace) await pace();
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    part.put(b => gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, bmp.width, h, f, ty, b)); part.close();
  }
  bmp.close();
  if (opt.mips) { if (pace) await pace(); mip(t); }
  return t;
}

// single-channel layers of one size, streamed in one at a time
export async function loadArray(urls, size, pace) {
  const t = { tex: gl.createTexture(), w: size, h: size, layers: urls.length }, K = gl.TEXTURE_2D_ARRAY;
  gl.bindTexture(K, t.tex); gl.texStorage3D(K, Math.log2(size) + 1, gl.R8, size, size, urls.length); params(K, { mips: true, wrap: 'repeat', aniso: 4 });
  await Promise.all(urls.map(async (u, i) => {
    const b = await createImageBitmap(await grab(u, 'blob'), { resizeWidth: size, resizeHeight: size, resizeQuality: 'high', colorSpaceConversion: 'none' });
    if (pace) await pace(); gl.bindTexture(K, t.tex); gl.texSubImage3D(K, 0, 0, 0, i, size, size, 1, gl.RED, gl.UNSIGNED_BYTE, b); b.close();
  }));
  if (pace) await pace(); gl.bindTexture(K, t.tex); gl.generateMipmap(K); return t;
}

export function target(w, h, fmt, opt = {}) {
  const t = tex2D(w, h, fmt, null, opt);
  t.fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
  return t;
}
export function free(t) { if (!t) return; if (t.fbo) gl.deleteFramebuffer(t.fbo); if (t.tex) gl.deleteTexture(t.tex); }
export function bindTarget(t, w, h) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null);
  gl.viewport(0, 0, w ?? t.w, h ?? t.h);
}

let quadVAO;
export function quad() {             // unit quad 0..1 through gl_VertexID, no buffers
  if (!quadVAO) quadVAO = gl.createVertexArray();
  gl.bindVertexArray(quadVAO); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
export function vao(buffers) {       // [{data|buf, attrs:[[loc,size,type,norm,stride,off,div,int]]}]
  const v = gl.createVertexArray(); gl.bindVertexArray(v);
  for (const b of buffers) {
    const buf = b.buf || gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    if (b.data) gl.bufferData(gl.ARRAY_BUFFER, b.data, gl.STATIC_DRAW);
    for (const [loc, size, type, norm, stride, off, div] of b.attrs) {
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, type, norm, stride, off);
      if (div) gl.vertexAttribDivisor(loc, div);
    }
  }
  gl.bindVertexArray(null); return v;
}
// Paints a large map in slices behind the film. cost: what the whole map takes, in milliseconds: first a guess from a small piece, which can be six times too high, then what the slices took. That may only lower it: on a Mac the timer counts the work around a slice as well, and slices that shrink for it look dearer and dearer
export class Brush {
  constructor(guess) { this.cost = Math.max(guess * .5, 1); this.low = this.cost * .15; this.q = []; }
  // the share of the map that takes about so many milliseconds
  share(ms, most) { while (this.q.length && gl.getQueryParameter(this.q[0][0], gl.QUERY_RESULT_AVAILABLE)) { const [q, s] = this.q.shift(), t = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); if (t > .02 && t / s < this.cost) this.cost = Math.max(this.low, this.cost + (t / s - this.cost) * .3); } return Math.min(most, ms / this.cost); }
  stroke(share, draw) { const q = caps.timer && this.q.length < 4 && gl.createQuery(); if (q) gl.beginQuery(caps.timer.TIME_ELAPSED_EXT, q); draw(); if (q) { gl.endQuery(caps.timer.TIME_ELAPSED_EXT); this.q.push([q, share]); } }
  end() { for (const [q] of this.q) gl.deleteQuery(q); this.q.length = 0; }
}
// Small squares by the thousand. As instances of four corners each they are slow through Direct3D, whatever the shader does (66,000 took 40 ms), so they are drawn as one mesh:
// in the shader gl_VertexID & 1 and (gl_VertexID >> 1) & 1 are the corner, gl_VertexID >> 2 the number of the square. fourfold(): a list with a record per square, w 32-bit words long, written out for its corners
let corners = null, room = 0;
export const fourfold = (data, w) => { const a = new Uint32Array(data.buffer, data.byteOffset, data.byteLength >> 2), n = a.length / w, o = new Uint32Array(a.length * 4); for (let i = 0, k = 0; i < n; i++) for (let c = 0; c < 4; c++) for (let j = 0; j < w; j++) o[k++] = a[i * w + j]; return o; };
export function squares(vao, n, first = 0) {
  gl.bindVertexArray(vao); corners ??= gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, corners);
  if (first + n > room) { room = Math.ceil((first + n) * 1.25); const I = new Uint32Array(room * 6); for (let k = 0, j = 0; j < I.length; k += 4) { I[j++] = k; I[j++] = k + 1; I[j++] = k + 2; I[j++] = k + 1; I[j++] = k + 3; I[j++] = k + 2; } gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW); }
  if (n > 0) gl.drawElements(gl.TRIANGLES, 6 * n, gl.UNSIGNED_INT, first * 24);
}
export const blend = {
  off() { gl.disable(gl.BLEND); },
  add() { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); },
  over() { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); },   // premultiplied
  trans() { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.SRC_ALPHA); },            // alpha = transmittance
};
