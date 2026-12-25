// Voyager 1, built part by part to its real measurements (metres). In the frame of the craft +Z is the line of sight of the dish,
// which points home, and from out here home and the Sun are the same point: so the key light always falls along Z, and shadows and
// ambient light can be worked out once, on the GPU, when the film starts.
import { gl, caps, Program, target, bindTarget, quad, vao, blend, tex2D, mip } from '../gl.js';
import { COMMON, FULL_VS, NOISE } from '../glsl.js';
import { SKY_GLSL } from './sky.js';
import { V, mvec, mT, smooth, clamp, lerp } from '../math.js';

// ---- a multisampled copy of the scene, for things with thin parts or edges against the sky: take the picture so far, draw into it, hand it back
const COPY = `in vec2 vUv;out vec4 o;uniform sampler2D uTex;void main(){o=texelFetch(uTex,ivec2(gl_FragCoord.xy),0);}`;
export const MS = {
  W: 0, H: 0, fbo: null, rb: null, zb: null,
  init() { this.p ??= new Program('ms-copy', FULL_VS, COPY); },
  begin(pipe) {
    if (this.W !== pipe.W || this.H !== pipe.H) {
      if (this.fbo) { gl.deleteFramebuffer(this.fbo); gl.deleteRenderbuffer(this.rb); gl.deleteRenderbuffer(this.zb); }
      const fmt = caps.cbf ? gl.R11F_G11F_B10F : gl.RGBA16F, s = gl.getInternalformatParameter(gl.RENDERBUFFER, fmt, gl.SAMPLES), n = Math.min(4, s && s.length ? s[0] : 0), rb = f => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, f, pipe.W, pipe.H); return r; };
      this.W = pipe.W; this.H = pipe.H; this.rb = rb(fmt); this.zb = rb(gl.DEPTH_COMPONENT24); this.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.rb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.zb);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, pipe.rw, pipe.rh); blend.off(); this.p.use({ uTex: pipe.scene }); quad();
    gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
  },
  end(pipe) {
    gl.depthMask(true); gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, pipe.scene.fbo);
    gl.blitFramebuffer(0, 0, pipe.rw, pipe.rh, 0, 0, pipe.rw, pipe.rh, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); pipe.bindScene();
  },
};

// ---- the model
const M = { white: 0, black: 1, gold: 2, metal: 3, rtg: 4, record: 5, glass: 6, louver: 7, back: 8, grey: 9 }, TAU = 2 * Math.PI, F = 1.24, ZV = .50, RD = 1.83;          // focal length, vertex and radius of the dish
const pol = (r, a, z) => [r * Math.cos(a), r * Math.sin(a), z], D36 = TAU / 10, zd = r => ZV + r * r / (4 * F);
const frameOf = a => { const z = V.norm(a), x = V.norm(V.cross(Math.abs(z[2]) < .9 ? [0, 0, 1] : [1, 0, 0], z)); return [x, V.cross(z, x), z]; };
export const REC = { a: D36 * 4, r: .1524, c: [.925 * Math.cos(D36 * 4), .925 * Math.sin(D36 * 4), .0] };
class Mesh {
  constructor() { this.v = []; this.i = []; this.w = []; this.n = 0; }
  // a curved patch fn(u, v) with normals taken from the surface itself
  patch(nu, nv, fn, m, side = 1) {
    const e = 2e-3, b = this.n;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, w = clamp(v, .006, .994), n = V.norm(V.mul(V.cross(V.sub(fn(u + e, w), fn(u - e, w)), V.sub(fn(u, w + e), fn(u, w - e))), side)); this.v.push(...fn(u, v), ...n, m); this.n++;
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b + j * (nu + 1) + i; this.i.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); }
  }
  box(c, X, Y, Z, m, seg = 1, puff = 0) {
    for (const [n, s, t] of [[X, Y, Z], [Y, Z, X], [Z, X, Y]]) for (const k of [1, -1]) { const N = V.mul(V.norm(n), k * puff); this.patch(seg, seg, (u, v) => { const a = 2 * u - 1, b = 2 * v - 1, q = (1 - a ** 4) * (1 - b ** 4); return V.add(V.mad(V.mad(V.mad(c, n, k), s, a), t, b), V.mul(N, q)); }, m, k); }
  }
  tube(A, B, r0, r1, m, seg = 20, caps = 3, capM = m) {
    const [x, y] = frameOf(V.sub(B, A)), ring = (P, r, u) => V.mad(V.mad(P, x, r * Math.cos(u * TAU)), y, r * Math.sin(u * TAU));
    this.patch(seg, 1, (u, v) => ring(V.mix(A, B, v), lerp(r0, r1, v), u), m, 1); if (caps & 1) this.patch(seg, 1, (u, v) => ring(A, r0 * v, u), capM, 1); if (caps & 2) this.patch(seg, 1, (u, v) => ring(B, r1 * v, u), capM, -1);
  }
  ball(c, r, m, seg = 24, sq = 1) { this.patch(seg, seg / 2, (u, v) => { const t = v * Math.PI, a = u * TAU; return [c[0] + r * Math.sin(t) * Math.cos(a), c[1] + r * Math.sin(t) * Math.sin(a), c[2] - r * sq * Math.cos(t)]; }, m, 1); }
  wire(A, B, r, m = M.metal) { this.w.push(...A, ...B, r, m); }
  // a boom of three rails with cross members, tapering from s0 to s1, turning by `tw` along the way
  truss(A, B, s0, s1, bays, r, rb, m, tw = 0) {
    const [x, y] = frameOf(V.sub(B, A)), P = (k, j) => { const u = j / bays, s = lerp(s0, s1, u) * .577, a = k * TAU / 3 + tw * u; return V.mad(V.mad(V.mix(A, B, u), x, s * Math.cos(a)), y, s * Math.sin(a)); };
    for (let j = 0; j < bays; j++) for (let k = 0; k < 3; k++) { this.wire(P(k, j), P(k, j + 1), r, m); this.wire(P(k, j + 1), P((k + 1) % 3, j + 1), rb, m); this.wire(P(k + (j & 1), j), P(k + 1 - (j & 1), j + 1), rb * .8, m); }
  }
}
function build() {
  const g = new Mesh();
  // high-gain antenna: 3.66 m, white, with its ring of stiffeners, feed horn, sub-reflector and tripod
  g.patch(120, 16, (u, v) => { const r = lerp(.10, RD, v); return pol(r, u * TAU, zd(r)); }, M.white, -1);
  g.patch(120, 16, (u, v) => { const r = lerp(.10, RD, v); return pol(r, u * TAU, zd(r) - .030 - .012 * Math.exp(-(((r - 1.02) / .05) ** 2))); }, M.back, 1);
  for (let i = 0; i < 120; i++) g.wire(pol(RD, i / 120 * TAU, zd(RD) - .015), pol(RD, (i + 1) / 120 * TAU, zd(RD) - .015), .021, M.white);
  g.tube([0, 0, ZV - .06], [0, 0, .98], .150, .115, M.grey, 24); g.tube([0, 0, .98], [0, 0, 1.06], .115, .165, M.metal, 24, 2, M.glass);
  g.patch(40, 6, (u, v) => { const r = .262 * v; return pol(r, u * TAU, 1.585 + .085 * v * v); }, M.white, 1); g.tube([0, 0, 1.67], [0, 0, 1.75], .262, .235, M.white, 40, 0); g.tube([0, 0, 1.75], [0, 0, 1.93], .150, .120, M.grey, 24); g.tube([0, 0, 1.93], [0, 0, 1.99], .055, .045, M.metal, 14); g.patch(40, 2, (u, v) => pol(.235 * v, u * TAU, 1.75), M.white, -1);
  for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + .52, top = s => pol(.245, a + s * .10, 1.70); g.wire(top(-1), pol(1.24, a - .10, zd(1.24)), .0170, M.white); g.wire(top(1), pol(1.24, a + .10, zd(1.24)), .0170, M.white); for (const s of [.35, .68]) g.wire(V.mix(top(-1), pol(1.24, a - .10, zd(1.24)), s), V.mix(top(1), pol(1.24, a + .10, zd(1.24)), s), .008, M.white); }
  for (let i = 0; i < 10; i++) { const a = i * D36 + D36 / 2, z = zd(1.02) - .05; g.wire(pol(.90, a, .235), pol(1.02, a - D36 / 2, z), .013); g.wire(pol(.90, a, .235), pol(1.02, a + D36 / 2, z), .013); for (let k = 0; k < 4; k++) g.wire(pol(1.02, a + D36 * k / 4, z), pol(1.02, a + D36 * (k + 1) / 4, z), .016); }
  // the ten-sided bus: one bay of electronics on each side, under blankets, louvres or bare plate
  const bays = [M.black, M.louver, M.black, M.gold, M.black, M.black, M.gold, M.louver, M.black, M.gold], ap = .885, hw = ap * Math.tan(D36 / 2), H = .235;
  for (let i = 0; i < 10; i++) {
    const a = i * D36, n = pol(1, a, 0), t = [-n[1], n[0], 0], p = bays[i] === M.louver ? 0 : .030;
    g.patch(8, 6, (u, v) => { const s = 2 * u - 1, w = 2 * v - 1, q = (1 - s ** 6) * (1 - w ** 6); return V.add(V.mad(V.mul(n, ap - .012 + p * q), t, s * hw * .965), [0, 0, w * H * .94]); }, bays[i], 1);
    g.patch(1, 1, (u, v) => V.add(V.mad(V.mul(n, ap - .014), t, (2 * u - 1) * hw), [0, 0, (2 * v - 1) * H]), M.metal, 1);
    for (const s of [-1, 1]) g.patch(4, 5, (u, v) => { const q = (1 - (2 * u - 1) ** 4) * (1 - (2 * v - 1) ** 4), r = lerp(s > 0 ? .05 : .345, ap, v); return V.add(V.mad(V.mul(n, r), t, (2 * u - 1) * r * Math.tan(D36 / 2)), [0, 0, s * (H + .025 * q)]); }, M.black, -s);
    const b = a + D36 / 2, R = ap / Math.cos(D36 / 2); g.wire(pol(R, b, -H), pol(R, b, H), .011); for (const s of [-1, 1]) g.wire(pol(R, b - D36, s * H), pol(R, b, s * H), .011);
  }
  // the propellant tank in the middle, the truss that once held the rocket stage, thrusters
  g.ball([0, 0, -.17], .37, M.gold, 48, .95); for (let i = 0; i < 40; i++) g.wire(pol(.375, i / 40 * TAU, -.262), pol(.375, (i + 1) / 40 * TAU, -.262), .012); for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + .31, f = pol(.66, a, -.92); g.wire(pol(.88, a - .47, -H), f, .019); g.wire(pol(.88, a + .47, -H), f, .019); g.wire(f, pol(.66, a + TAU / 4, -.92), .015); g.tube(V.add(f, [0, 0, .05]), V.add(f, [0, 0, -.05]), .034, .034, M.metal, 10); const q = pol(.80, a + .78, -.34); g.box(q, [.05, 0, 0], [0, .05, 0], [0, 0, .04], M.grey); for (const s of [-1, 1]) g.tube(q, V.add(q, V.add(V.mul(pol(1, a + .78 + s * 1.2, 0), .12), [0, 0, -.03])), .012, .026, M.metal, 10, 0); }
  // the Golden Record under its gilded cover, on the flank of the bus
  { const n = pol(1, REC.a, 0), c = REC.c; g.tube(V.mad(c, n, -.030), V.mad(c, n, -.004), .1535, .1535, M.metal, 64, 1); g.patch(64, 6, (u, v) => { const a = u * TAU, r = REC.r * v; return V.add(V.mad(V.mad(c, [-n[1], n[0], 0], r * Math.cos(a)), [0, 0, 1], r * Math.sin(a)), V.mul(n, .002 * (1 - v * v))); }, M.record, -1); g.patch(64, 2, (u, v) => { const a = u * TAU, r = lerp(REC.r, .1575, v); return V.add(V.mad(V.mad(c, [-n[1], n[0], 0], r * Math.cos(a)), [0, 0, 1], r * Math.sin(a)), V.mul(n, -.004 * v)); }, M.gold, -1);
    for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + .785, q = V.add(V.mad(c, [-n[1], n[0], 0], .166 * Math.cos(a)), [0, 0, .166 * Math.sin(a)]); g.tube(V.mad(q, n, -.05), V.mad(q, n, .004), .010, .010, M.metal, 8, 2); } }
  // star trackers
  for (const s of [-1, 1]) { const n = pol(1, D36, 0), t = [-n[1], n[0], 0], c = V.add(V.mad(V.mul(n, .99), t, s * .13), [0, 0, .13]); g.box(c, V.mul(n, .10), V.mul(t, .055), [0, 0, .06], M.black, 3, .008); g.tube(c, V.mad(c, V.norm(V.add(n, [0, 0, -.35])), .26), .042, .060, M.black, 14, 2, M.glass); }
  // science boom: cosmic ray telescopes, charged-particle and plasma detectors, and at its end the scan platform with the cameras
  { const A = [.88, 0, -.02], B = [3.06, 0, -.27], at = x => V.mix(A, B, (x - .88) / 2.18); g.truss(A, B, .30, .20, 9, .0115, .0070, M.metal);
    const c = V.add(at(1.50), [0, 0, .24]); g.box(c, [.15, 0, 0], [0, .12, 0], [0, 0, .11], M.black, 4, .012); g.tube(V.add(c, [-.06, .05, .08]), V.add(c, [-.10, .17, .22]), .040, .046, M.metal, 14, 2, M.glass); g.tube(V.add(c, [.07, -.02, .08]), V.add(c, [.13, -.14, .24]), .034, .040, M.metal, 14, 2, M.glass); g.tube(V.add(c, [.02, .06, 0]), V.add(c, [.02, .24, .02]), .036, .036, M.metal, 14, 2, M.glass);
    const l = V.add(at(2.02), [0, .02, -.26]); g.tube(V.add(l, [0, 0, .12]), V.add(l, [0, 0, -.06]), .075, .075, M.grey, 18); g.box(V.add(l, [0, 0, -.13]), [.13, 0, 0], [0, .10, 0], [0, 0, .07], M.white, 2, .004); g.tube(V.add(l, [.08, 0, -.13]), V.add(l, [.24, .05, -.15]), .038, .050, M.metal, 14, 2, M.glass);
    const p = V.add(at(2.50), [0, 0, .22]); g.box(p, [.12, 0, 0], [0, .12, 0], [0, 0, .09], M.white, 2, .006); for (const k of [0, 1, 2]) { const a = k * TAU / 3; const q = V.add(p, pol(.07, a, .09)); g.tube(q, V.add(q, pol(.035, a, .09)), .055, .070, M.gold, 16, 2, M.metal); } g.tube(V.add(p, [.12, 0, 0]), V.add(p, [.24, 0, .03]), .055, .070, M.gold, 16, 2, M.metal);
    const s = [3.20, 0, -.29]; g.tube(V.add(s, [0, 0, .30]), V.add(s, [0, 0, -.30]), .085, .085, M.metal, 20); g.tube(V.add(s, [0, 0, .06]), V.add(s, [0, 0, -.06]), .115, .115, M.grey, 20); g.box(V.add(s, [-.10, 0, 0]), [.06, 0, 0], [0, .11, 0], [0, 0, .10], M.metal);
    const d = V.norm([.30, -.88, .36]), [x, y] = frameOf(d), o = V.add(s, [.36, .02, -.06]), q = (a, b, c) => V.mad(V.mad(V.mad(o, x, a), y, b), d, c);     // d: where the cameras look
    g.box(q(0, 0, -.02), V.mul(x, .27), V.mul(y, .15), V.mul(d, .17), M.black, 6, .020); g.box(q(-.02, .20, -.06), V.mul(x, .20), V.mul(y, .07), V.mul(d, .20), M.gold, 5, .014);
    g.tube(q(.13, -.25, -.42), q(.13, -.25, .44), .118, .118, M.black, 28, 1); g.tube(q(.13, -.25, .44), q(.13, -.25, .60), .128, .132, M.white, 28, 0); g.patch(28, 1, (u, v) => { const a = u * TAU, r = .118 * v; return V.mad(V.mad(q(.13, -.25, .47), x, r * Math.cos(a)), y, r * Math.sin(a)); }, M.glass, -1); g.tube(q(.13, -.25, .16), q(.13, -.25, .20), .126, .126, M.metal, 28, 0);
    g.tube(q(-.15, -.24, -.24), q(-.15, -.24, .24), .095, .095, M.black, 24, 1); g.tube(q(-.15, -.24, .24), q(-.15, -.24, .37), .104, .110, M.white, 24, 0); g.patch(24, 1, (u, v) => { const a = u * TAU, r = .095 * v; return V.mad(V.mad(q(-.15, -.24, .26), x, r * Math.cos(a)), y, r * Math.sin(a)); }, M.glass, -1);
    g.tube(q(.46, .04, -.10), q(.46, .04, .16), .262, .270, M.white, 36, 1, M.black); g.patch(36, 6, (u, v) => { const a = u * TAU, r = .262 * v; return V.mad(V.mad(q(.46, .04, .04 + .11 * v * v), x, r * Math.cos(a)), y, r * Math.sin(a)); }, M.gold, -1); g.tube(q(.46, .04, .05), q(.46, .04, .24), .040, .052, M.metal, 16); for (let k = 0; k < 3; k++) { const a = k * TAU / 3; g.wire(q(.46, .04, .22), q(.46 + .26 * Math.cos(a), .04 + .26 * Math.sin(a), .15), .006); } g.box(q(.44, .02, -.20), V.mul(x, .15), V.mul(y, .15), V.mul(d, .10), M.black, 4, .012);
    g.box(q(-.37, -.02, .02), V.mul(x, .065), V.mul(y, .070), V.mul(d, .27), M.metal, 2, .002); g.tube(q(-.36, .16, -.12), q(-.36, .16, .18), .055, .060, M.grey, 18, 3, M.glass); }
  // the white plate the cameras were calibrated on
  { const c = [1.28, -.62, -.62], x = V.norm([.55, .83, 0]), y = V.norm(V.cross(V.norm([-.55, .35, .30]), x)); g.box(c, V.mul(x, .40), V.mul(y, .27), V.mul(V.cross(x, y), .012), M.grey, 1); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.wire(V.mad(V.mad(c, x, a * .30), y, b * .2), pol(.86, -.30 + a * .16, -.20 + b * .03), .010); }
  // three radioisotope generators in a row: they are why it still speaks
  { const A = [-.88, 0, -.02], n = V.norm([-1, 0, -.13]), B = V.mad(A, n, 1.02), [x, y] = frameOf(n), rad = (a, r) => V.add(V.mul(x, r * Math.cos(a)), V.mul(y, r * Math.sin(a))); g.truss(A, B, .30, .24, 4, .0125, .0080, M.metal); g.tube(V.mad(B, n, -.03), V.mad(B, n, .05), .17, .17, M.metal, 24);
    for (let k = 0; k < 3; k++) { const c = V.mad(B, n, .07 + k * .60), e = V.mad(c, n, .52); g.tube(V.mad(c, n, .03), V.mad(e, n, -.03), .150, .150, M.rtg, 30, 0); g.tube(c, V.mad(c, n, .035), .176, .176, M.rtg, 30); g.tube(V.mad(e, n, -.035), e, .176, .176, M.rtg, 30); g.tube(e, V.mad(e, n, .08), .085, .070, M.metal, 18);
      for (let j = 0; j < 6; j++) { const a = j * TAU / 6 + .26, r = rad(a, 1), t = V.cross(n, r); g.box(V.add(V.mad(c, n, .26), V.mul(r, .180)), V.mul(n, .235), V.mul(r, .035), V.mul(t, .0045), M.rtg); } for (let j = 1; j < 5; j++) { const q = V.mad(c, n, .035 + j * .09); g.tube(V.mad(q, n, -.004), V.mad(q, n, .004), .156, .156, M.rtg, 30, 0); }
      for (const a of [1.3, 3.4, 5.5]) g.wire(V.add(c, rad(a, .215)), V.add(V.mad(c, n, .60), rad(a, .215)), .0075); } }
  // the magnetometer boom, thirteen metres of glass fibre that unrolled itself from a can
  { const n = V.norm([Math.cos(D36 * 2), Math.sin(D36 * 2), -.05]), P = r => V.mad([0, 0, -.02], n, r); g.tube(P(.88), P(1.52), .130, .130, M.metal, 24); g.tube(P(1.52), P(1.57), .142, .142, M.grey, 24); g.tube(P(.92), P(.97), .142, .142, M.grey, 24, 0); for (const s of [-1, 1]) g.wire(V.add(pol(.90, D36 * 2 + s * .30, .20 * s), [0, 0, 0]), P(1.42), .010);
    g.truss(P(1.55), P(13.0), .205, .205, 52, .0055, .0036, M.white, 5.2); for (const [r, s] of [[7.1, 1], [13.05, 1.1]]) { g.box(P(r), V.mul(n, .10 * s), V.mul(frameOf(n)[0], .075 * s), V.mul(frameOf(n)[1], .075 * s), M.white, 3, .010); g.tube(P(r - .16), P(r - .09), .11, .11, M.metal, 18); } }
  // two ten-metre whips that listen to the plasma between the stars
  { const b = [0, -.98, -.06]; g.box(b, [.13, 0, 0], [0, .09, 0], [0, 0, .08], M.metal, 1); for (const s of [-1, 1]) { const n = V.norm([s * .73, -.68, -.10]), a = V.mad(b, n, .10); g.tube(b, V.mad(b, n, .30), .035, .022, M.metal, 14); for (let k = 0; k < 8; k++) g.wire(V.mad(a, n, k * 1.25), V.mad(a, n, (k + 1) * 1.25), .0068, M.metal); } }
  return g;
}

// the cover of the record, as engraved: how to play it, what its pictures look like, where the Sun lies among fourteen pulsars, and the hydrogen atom
function engrave() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, S, S); x.strokeStyle = '#fff'; x.lineWidth = 3.2; const L = (...p) => { x.beginPath(); x.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.stroke(); }, O = (a, b, r) => { x.beginPath(); x.arc(a, b, r, 0, 7); x.stroke(); };
  O(256, 256, 250); O(256, 256, 244); O(158, 142, 58); O(158, 142, 52); O(158, 142, 20); O(158, 142, 4); L(100, 92, 128, 92, 128, 116); L(128, 104, 112, 126); for (let i = 0; i < 24; i++) { const a = i * TAU / 24, r = i % 3 ? 66 : 74; L(158 + 62 * Math.cos(a), 142 + 62 * Math.sin(a), 158 + r * Math.cos(a), 142 + r * Math.sin(a)); }
  L(88, 232, 228, 232); L(88, 240, 228, 240); L(150, 222, 166, 222, 166, 250, 150, 250, 150, 222); for (let i = 0; i < 16; i++) { L(92 + i * 9, 262, 92 + i * 9, i % 3 ? 270 : 262 + 2); if (i % 3 === 0) L(89 + i * 9, 266, 95 + i * 9, 266); }
  { const p = [296, 92]; for (let i = 0; i < 9; i++) { p.push(296 + i * 16, 92, 296 + i * 16, 70 + 9 * (i % 3), 304 + i * 16, 70 + 9 * (i % 3), 304 + i * 16, 92); } L(...p); } x.strokeRect(302, 116, 116, 84); for (let i = 1; i < 12; i++) L(302 + i * 9.7, 116, 302 + i * 9.7, 200); x.strokeRect(302, 214, 116, 84); O(360, 256, 32);
  const P = [148, 366], rays = [[3.10, 96], [2.72, 74], [2.38, 88], [2.05, 60], [1.70, 72], [1.28, 90], [.92, 62], [.55, 96], [.20, 70], [-.42, 104], [-.86, 66], [-1.35, 84], [-1.92, 62], [-2.55, 92]]; for (const [a, r] of rays) { const u = Math.cos(a), v = Math.sin(a) * .82; L(...P, P[0] + u * r, P[1] + v * r); for (let k = 0; k < 6; k++) { const q = r * (.62 + k * .065), h = (k * 7 + r) % 3 ? 5 : 2.4; L(P[0] + u * q - v * h, P[1] + v * q + u * h, P[0] + u * q + v * h, P[1] + v * q - u * h); } } L(...P, 330, 366);
  O(330, 420, 22); O(398, 420, 22); L(352, 420, 376, 420); L(330, 398, 330, 390); L(398, 398, 398, 390); O(330, 420, 3); O(398, 420, 3);
  const t = tex2D(S, S, 'rgba8', new Uint8Array(x.getImageData(0, 0, S, S).data.buffer), { mips: true, aniso: 8 }); return t;
}

const SH = 4.25;                                                                                          // half width of the shadow map: it covers all but the long antennas, m
const VIEW = `uniform vec3 uCam,uR,uU,uF;uniform vec2 uT,uSh,uNF;vec4 clip(vec3 p){vec3 e=p-uCam;float z=dot(e,uF);return vec4(dot(e,uR)/uT.x+uSh.x*z,dot(e,uU)/uT.y+uSh.y*z,((uNF.y+uNF.x)*z-2.*uNF.x*uNF.y)/(uNF.y-uNF.x),z);}
`;
const ATT = `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in float aM;
`;
const WATT = `layout(location=0) in vec3 aA;layout(location=1) in vec3 aB;layout(location=2) in vec2 aW;
`;
const DVS = ATT + `uniform vec3 uX,uY,uZ;uniform float uS;out float vZ;void main(){vZ=dot(aP,uZ);gl_Position=vec4(dot(aP,uX)/uS,dot(aP,uY)/uS,0.,1.);}`;
const DVW = WATT + `uniform float uS;out float vZ;void main(){vec2 d=aB.xy-aA.xy;d=length(d)>1e-4?normalize(d):vec2(1.,0.);vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);vec3 p=mix(aA,aB,q.y);p.xy+=vec2(-d.y,d.x)*(q.x*2.-1.)*max(aW.x,.004);vZ=p.z;gl_Position=vec4(p.xy/uS,0.,1.);}`;
const DFS = `in float vZ;out vec4 o;void main(){o=vec4(vZ);}`;
const AFS = COMMON + `in vec2 vUv;out vec4 o;uniform sampler2D uPos,uNrm,uDep;uniform vec3 uX,uY,uZ;uniform float uS,uN;                  // light from one direction, seen by every vertex at once
void main(){ivec2 i=ivec2(gl_FragCoord.xy);vec3 p=texelFetch(uPos,i,0).xyz,n=texelFetch(uNrm,i,0).xyz;p+=n*.012;float c=dot(n,uZ);if(c<=0.)discard;vec2 u=vec2(dot(p,uX),dot(p,uY))/uS*.5+.5;float z=dot(p,uZ),v=0.;
 for(int k=0;k<4;k++)v+=.25*step(textureLod(uDep,u+(vec2(k&1,k>>1)-.5)*.012,0.).r,z+.035);if(any(greaterThan(abs(u-.5),vec2(.49))))v=1.;o=vec4(c*v*4./uN*vec3(1.,max(dot(uZ,normalize(vec3(-.55,.62,-.56))),0.)*2.,max(-uZ.z,0.)*1.5),0.);}`;
const LIGHT = `uniform sampler2D uShad;uniform vec3 uKey,uFillA,uFillB;uniform float uPix;uniform mat3 uRot;uniform vec3 uPole,uCore;uniform float uBand;
vec3 band(vec3 d,float w){float c=dot(d,uCore)*.5+.5;return mix(vec3(.62,.76,1.),vec3(1.,.86,.70),c*c)*exp(-sq(dot(d,uPole)/(.16+w)))*(.25+c*c*c)*uBand;}      // the band of the Milky Way, the only thing that lights the dark side
float lit(vec3 p){vec2 u=p.xy/${SH.toFixed(2)}*.5+.5;if(any(greaterThan(abs(u-.5),vec2(.497))))return 1.;u=u*2048.-.5;ivec2 i=ivec2(floor(u));vec2 f=fract(u);vec4 s;for(int k=0;k<4;k++)s[k]=step(texelFetch(uShad,i+ivec2(k&1,k>>1),0).r,p.z+.022);return mix(mix(s.x,s.y,f.x),mix(s.z,s.w,f.x),f.y);}
float ggx(float nh,float nl,float nv,float a){float a2=a*a,d=nh*nh*(a2-1.)+1.,k=a*.5;return a2/(PI*d*d)*.25/((nl*(1.-k)+k)*(nv*(1.-k)+k));}
vec3 bounce(vec3 p,vec3 n){vec3 a=vec3(3.4,-.1,-.3)-p,b=vec3(-2.9,0.,-.25)-p;float A=dot(a,a)+.35,B=dot(b,b)+.35;return uKey*(vec3(.034,.030,.024)*max(dot(n,a)/sqrt(A)+.15,0.)/A+vec3(.016)*max(dot(n,b)/sqrt(B)+.15,0.)/B);}   // sunlight thrown back by the scan platform and the generators into the shadow of the dish
vec3 shade(vec3 p,vec3 N,vec3 V,vec3 al,vec3 F0,float ro,vec4 ao,float sh){
 float nv=max(dot(N,V),.03),nl=max(N.z,0.);vec3 H=normalize(V+vec3(0.,0.,1.)),c=vec3(0.);float nh=max(dot(N,H),0.),vh=max(dot(V,H),0.),a=ro*ro;vec3 F9=max(vec3(sq(1.-ro)),F0),Fr=F0+(F9-F0)*pow(1.-vh,5.);
 if(nl>0.)c+=uKey*sh*nl*(al/PI+Fr*min(ggx(nh,nl,nv,a),60.));
 vec3 R=reflect(-V,N),Fe=F0+(F9-F0)*pow(1.-nv,5.);c+=al*(uFillA*ao.x+band(N,.5)*ao.x*.35+uFillB*ao.y+bounce(p,N));
 vec3 e=skyTex(uRot*R,3.+ro*5.)*1.2+band(R,ro*.5)+uFillA*.45+uFillB*pow(max(dot(R,normalize(vec3(-.55,.62,-.56))),0.),3.)*1.4+bounce(p,R)*1.2;c+=Fe*e*min(ao.x*1.3+.05,1.);return c;}
`;
const VS = ATT + VIEW + `uniform sampler2D uAO;out vec3 vP,vN;out vec4 vA;flat out int vM;void main(){vP=aP;vN=aN;vM=int(aM+.5);vA=texelFetch(uAO,ivec2(gl_VertexID&127,gl_VertexID>>7),0);gl_Position=clip(aP);}`;
const FS = COMMON + NOISE + SKY_GLSL + LIGHT + `in vec3 vP,vN;in vec4 vA;flat in int vM;out vec4 o;uniform vec3 uCam,uRecC,uRecT;uniform sampler2D uRec;uniform sampler3D uCells;
vec4 cl(vec3 p,float f){return textureLod(uCells,p*f,log2(max(gW*f*96.,1.)));}
vec3 creased(vec3 p,vec3 N,float f,float k){                                       // crumpled foil: flat facets that meet in sharp folds
 vec3 T=normalize(cross(N,abs(N.z)<.8?vec3(0.,0.,1.):vec3(1.,0.,0.))),B=cross(N,T);vec3 w=(nzl(p*f*.7,f*.7).rga-.5)*.10;vec4 a=cl(p+w/f,f),b=cl(p.yzx+w.yzx/f+.31,f*1.37),c=cl(p.zxy+.17,f*3.1),d=cl(p+w/f+.53,f*2.7);
 vec2 t=vec2(a.b-.5,b.b-.5)+.55*vec2(c.b-.5,d.b-.5);float g=nzl(p*f*2.3,f*2.3).b-.47;return normalize(N+(T*(t.x+g*.35)+B*(t.y-g*.28))*k);}
void main(){
 vec3 V=uCam-vP;float d=length(V);V/=d;vec3 N=normalize(vN);if(dot(N,V)<0.)N=-N;gW=uPix*d*1.2;float sh=lit(vP+N*.012);vec3 al=vec3(.5),F0=vec3(.04);float ro=.6,far=sat(gW*28.);vec3 p=vP;
 vec4 n0=nzl(p*.9+.3,.9),n1=nzl(p*5.3,5.3),n2=nzl(p*23.,23.);float wear=(n1.r-.5)*.5+(n2.a-.5)*.4;
 if(vM==0){al=vec3(.74,.72,.67)*(1.-.10*smoothstep(.45,.75,n0.r+wear*.5)+.05*wear);float r=length(p.xy),a=atan(p.y,p.x);if(r>.27&&r<1.85&&p.z>.5&&p.z<1.25){float w=gW*.7+.0025,s=abs(fract(a*12./6.28318)-.5)*6.28318/12.*r;al*=1.-.22*smoothstep(w,0.,abs(s-.0))-.16*smoothstep(w,0.,abs(r-1.02));}ro=.52;}
 else if(vM==8){float r=length(p.xy),a=atan(p.y,p.x),w=gW*.8+.006,s=(.5-abs(fract(a*24./6.28318)-.5))*6.28318/24.*r;al=vec3(.36,.355,.34)*(1.+wear*.25);al*=1.-.30*smoothstep(w,0.,s)*step(.45,r);al*=1.-.25*smoothstep(w,0.,abs(r-1.42));ro=.60;}
 else if(vM==1){N=creased(p,N,3.3,.34);al=vec3(.022,.021,.021)*(1.+wear);F0=vec3(.075,.072,.068);ro=mix(.30,.46,far);float a=atan(p.y,p.x),r=length(p.xy);}
 else if(vM==2){N=creased(p,N,4.1,.42);al=vec3(.10,.050,.012);F0=vec3(.92,.58,.20)*(1.+wear*.3);ro=mix(.24,.44,far);}
 else if(vM==3){al=vec3(.10);F0=vec3(.62,.61,.59)*(1.+wear*.35);ro=.40+.12*n2.r;}
 else if(vM==4){al=vec3(.060,.058,.057)*(1.+wear*.8);F0=vec3(.10);ro=.48;}
 else if(vM==5){vec3 q=p-uRecC;vec2 u=vec2(dot(q,uRecT),q.z)/.1524;float m=texture(uRec,vec2(u.x,-u.y)*.5+.5).r;N=normalize(N+(n1.rga-.5)*.05);al=vec3(.11,.060,.018)*(1.-.6*m);F0=vec3(1.,.74,.32)*(1.-.72*m);ro=.20+.30*m+.10*n2.r;}
 else if(vM==6){al=vec3(.004);F0=vec3(.05,.055,.075);ro=.08;}
 else if(vM==7){float w=gW*.8/.052,s=abs(fract(p.z/.052)-.5);float g=smoothstep(.5-.10-w,.5-.10+w,s);al=vec3(.16)*(1.-.8*g);F0=vec3(.66,.67,.70)*(1.-.85*g);ro=.30;N=normalize(N+vec3(0.,0.,(fract(p.z/.052)-.5)*.35*(1.-sat(w*2.))));}
 else{al=vec3(.34,.33,.31)*(1.+wear*.25);ro=.55;}
 o=vec4(shade(vP,N,V,al,F0,ro,vA,sh),1.);}`;
// rails, struts and whips: round bars drawn as strips that know how much of a pixel they cover, so even a hair-thin one never crawls
const WVS = WATT + VIEW + `uniform float uPx;out vec3 vP,vS,vD;out vec3 vC;flat out int vM;void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);vec3 p=mix(aA,aB,q.y),T=normalize(aB-aA),E=uCam-p;float z=max(dot(-E,uF),.05),w=z*uPx;
 vec3 S=normalize(cross(T,E));float r=aW.x,R=r+w*1.5;vC=vec3((q.x*2.-1.)*R/w,r/w,0.);p+=S*(q.x*2.-1.)*R;vP=p;vS=S;vD=normalize(cross(S,T));if(dot(vD,E)<0.)vD=-vD;vM=int(aW.y+.5);gl_Position=clip(p);}`;
const WFS = COMMON + NOISE + SKY_GLSL + LIGHT + `in vec3 vP,vS,vD,vC;flat in int vM;out vec4 o;uniform vec3 uCam;
float tent(float u){return u<0.?.5*sq(max(1.+u,0.)):1.-.5*sq(max(1.-u,0.));}
void main(){float x=vC.x,r=vC.y,cov=tent(x+r)-tent(x-r);if(cov<=.001)discard;vec3 V=normalize(uCam-vP),c=vec3(0.),al=vM==0?vec3(.55,.53,.48):vec3(.12),F0=vM==0?vec3(.05):vec3(.60,.59,.57);float sh=lit(vP),a=clamp((x-.6)/r,-1.,.9),b=clamp((x+.6)/r,-.9,1.);
 for(int i=0;i<4;i++){float t=mix(a,b,(float(i)+.5)*.25);vec3 N=normalize(vS*t+vD*sqrt(max(1.-t*t,0.)));c+=.25*shade(vP,N,V,al,F0,.42,vec4(.62,.5,.3,1.),sh);}
 o=vec4(c*cov,cov);}`;

export class Voyager {
  constructor(star, pipe) {
    Object.assign(this, { star, pipe }); MS.init();
    this.p = new Program('voyager', VS, FS); this.pw = new Program('voyager-bars', WVS, WFS); this.pd = new Program('voyager-depth', DVS, DFS); this.pdw = new Program('voyager-depth-bars', DVW, DFS); this.pa = new Program('voyager-ambient', FULL_VS, AFS);
  }
  async init(pace) {
    const g = build(); await pace(); const v = this.data = new Float32Array(g.v); this.count = g.i.length; this.verts = g.n; this.vao = vao([{ data: v, attrs: [[0, 3, gl.FLOAT, false, 28, 0], [1, 3, gl.FLOAT, false, 28, 12], [2, 1, gl.FLOAT, false, 28, 24]] }]);
    gl.bindVertexArray(this.vao); const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(g.i), gl.STATIC_DRAW); gl.bindVertexArray(null);
    this.wires = new Float32Array(g.w); this.nw = g.w.length / 8; this.mid = Array.from({ length: this.nw }, (_, i) => V.mul(V.add(g.w.slice(i * 8, i * 8 + 3), g.w.slice(i * 8 + 3, i * 8 + 6)), .5)); this.sorted = new Float32Array(this.wires); this.order = this.mid.map((_, i) => i);
    this.wb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.wb); gl.bufferData(gl.ARRAY_BUFFER, this.sorted, gl.DYNAMIC_DRAW); this.wvao = vao([{ buf: this.wb, attrs: [[0, 3, gl.FLOAT, false, 32, 0, 1], [1, 3, gl.FLOAT, false, 32, 12, 1], [2, 2, gl.FLOAT, false, 32, 24, 1]] }]);
    this.rec = engrave(); this.ready = false;
  }
  // shadow of the Sun, once and for good; then the light of the sky, from 56 directions, for every corner of the model
  bake() {
    const W = 128, H = Math.ceil(this.verts / W), P = new Float32Array(W * H * 4), N = new Float32Array(W * H * 4); for (let i = 0; i < this.verts; i++) for (let k = 0; k < 3; k++) { P[i * 4 + k] = this.data[i * 7 + k]; N[i * 4 + k] = this.data[i * 7 + 3 + k]; }
    const tp = tex2D(W, H, 'rgba32f', P, { filter: 'nearest' }), tn = tex2D(W, H, 'rgba32f', N, { filter: 'nearest' }), dep = target(384, 384, 'rg16f', { filter: 'nearest' }); this.ao = target(W, H, 'rgba16f', { filter: 'nearest' }); this.shad = target(2048, 2048, 'rg16f', { filter: 'nearest' });
    const clear = (t, z) => { bindTarget(t); gl.clearColor(z, z, z, z); gl.clear(gl.COLOR_BUFFER_BIT); }, solid = (x, y, z) => { gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); this.pd.use({ uX: x, uY: y, uZ: z, uS: SH }); gl.bindVertexArray(this.vao); gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0); };
    clear(this.shad, -99); solid([1, 0, 0], [0, 1, 0], [0, 0, 1]); this.pdw.use({ uS: SH }); gl.bindVertexArray(this.wvao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.nw); gl.blendEquation(gl.FUNC_ADD);
    clear(this.ao, 0); const n = 56; for (let i = 0; i < n; i++) { const z = 1 - 2 * (i + .5) / n, a = i * 2.39996, s = Math.sqrt(1 - z * z), w = [s * Math.cos(a), s * Math.sin(a), z], [x, y] = frameOf(w); clear(dep, -99); solid(x, y, w); gl.blendEquation(gl.FUNC_ADD); bindTarget(this.ao); blend.add(); this.pa.use({ uPos: tp, uNrm: tn, uDep: dep, uX: x, uY: y, uZ: w, uS: SH, uN: n }); quad(); }
    for (const t of [tp, tn, dep]) { if (t.fbo) gl.deleteFramebuffer(t.fbo); gl.deleteTexture(t.tex); } gl.clearColor(0, 0, 0, 1); this.ready = true; this.data = null;
  }
  // the frame of the craft in the world: Z to the Sun, turning about it so slowly that you have to look twice
  rows(sun, x) { const Z = V.norm(sun), a = this.roll0 + x * .0085, X0 = V.norm(V.cross([0, 1, 0], Z)), Y0 = V.cross(Z, X0), X = V.add(V.mul(X0, Math.cos(a)), V.mul(Y0, Math.sin(a))); return [...X, ...V.cross(Z, X), ...Z]; }
  roll0 = -1.86;
  draw(f, o, s) {
    const { pipe } = this, K = o.R * 1000, px = 1.83 / (o.dist * K) / f.pix; if (px < .5) return; if (!this.ready) { this.bake(); pipe.bindScene(); }
    const rows = this.rows(s.sun, s.x), I = mT(rows), loc = v => mvec(I, v), cam = V.mul(loc(o.cam), K), r = loc(f.right), u = loc(f.up), w = loc(f.fwd), gal = i => [0, 1, 2].map(k => f.skyRot[k * 3 + i]), dist = o.dist * K, fade = smooth(.5, 5, px), eye = fade * lerp(1.75, 1, smooth(64.2, 66.4, s.d));      // eye: before the Sun comes into the picture the dark side can be seen better
    const near = Math.max(.12, dist - 15), far = dist + 15, k = this.key * fade, U = { uCam: cam, uR: r, uU: u, uF: w, uT: [f.tX, f.tY], uSh: f.rayU.uShift, uNF: [near, far], uPix: f.pix, uNoise: f.noise, uCells: f.cells, uSky: this.sky, uSkyRot: f.skyRot, uRot: rows, uShad: this.shad, uAO: this.ao, uPole: loc(gal(2)), uCore: loc(gal(0)), uBand: this.band * eye, uKey: V.mul([1, .915, .80], k), uFillA: V.mul([.62, .78, 1], this.fill * eye), uFillB: V.mul([.80, .90, 1], this.fill * 1.6 * eye), uRec: this.rec, uRecC: REC.c, uRecT: [-Math.sin(REC.a), Math.cos(REC.a), 0] };
    MS.begin(pipe); blend.off(); this.p.use(U); gl.bindVertexArray(this.vao); gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0);
    const z = this.mid.map(m => V.dot(V.sub(m, cam), w)); this.order.sort((a, b) => z[b] - z[a]); this.order.forEach((j, i) => this.sorted.set(this.wires.subarray(j * 8, j * 8 + 8), i * 8)); gl.bindBuffer(gl.ARRAY_BUFFER, this.wb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.sorted);
    blend.over(); gl.depthMask(false); this.pw.use({ ...U, uPx: f.pix }); gl.bindVertexArray(this.wvao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.nw); MS.end(pipe);
    // the Sun in the lens: its veil lies over the craft too, as soon as it clears the rim of the dish
    this.star.glare(f, s.sun, { col: [1, .93, .82], k: 1.2 * this.clear(o, s.sun, s.d) * fade * smooth(61, 63, s.d) * smooth(67.2, 66.95, s.d), size: 1.3, core: 9000, halo: .26 });
  }
  // how much of the Sun gets past the dish to a camera at o.cam. A flash as it comes out from behind the rim. It goes in faster than it comes out, and on that side the tilted dish ends nearer: the edge is wider there, or it would go out like a lamp
  clear(o, sun, d) { const K = o.R * 1000, z = V.dot(o.cam, sun), r = V.len(V.mad(o.cam, sun, -z)) * K; return z * K > .9 ? 1 : smooth(d < 65.8 ? 1.66 : 1.80, d < 65.8 ? 1.95 : 1.93, r) * (1 + .9 * Math.exp(-(((r - 1.98) / .11) ** 2))); }
  key = 3.1; fill = .050; band = .75;
}
