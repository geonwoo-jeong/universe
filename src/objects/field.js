// Galaxies by the ten-thousand. Each instance is a cut-out of a real galaxy from Hubble imagery;
// the nearby universe uses measured 2MRS positions, luminosities and morphological types.
import { gl, Program, blend, tex3D, quad, vao, fourfold, squares } from '../gl.js';
import { smooth } from '../math.js';
import { COMMON, RECT_VS, RAY } from '../glsl.js';
const VS = COMMON + `
layout(location=0) in vec3 aP;layout(location=1) in vec4 aA;                       // aA: luminosity, type, random, random
uniform vec3 uRight,uUp,uFwd,uRel;uniform vec2 uShift,uRes;uniform float uPx,uK,uPix,uSize,uSky,uMin,uFar;uniform vec4 uSwarm;uniform float uBox,uCap,uNear;out vec2 vP;out vec3 vC;flat out vec2 vT;flat out float vM,vW;
uniform vec4 uHor;uniform float uGrow;                                             // the cosmic horizon closing in: centre and radius in Mpc
vec3 grow(vec3 p){return uGrow>0.?uHor.xyz+(p-uHor.xyz)*(1.+uGrow):p;}
vec4 hor(vec3 p,float h){if(uGrow<=0.)return vec4(1.);float x=length(p-uHor.xyz)/uHor.w+(h-.5)*.34;float red=smoothstep(.42,.92,x);return vec4(mix(vec3(1.),vec3(1.25,.20,.05),red)*mix(1.,.8,red),1.)*smoothstep(1.06,.86,x);}
void main(){vec2 q=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.;
 vec3 P=aP;float edge=1.;if(uBox>0.){vec3 g=fract(aP+uSwarm.xyz)-.5;edge=smoothstep(.5,.36,max(max(abs(g.x),abs(g.y)),abs(g.z)));P=g*uBox+uRel;}else if(uSwarm.w!=0.){vec3 v=P-uSwarm.xyz;float r=length(v);if(r<2.8&&r>.012){vec3 ax=normalize(hash33(vec3(aA.z*91.,aA.w*77.,aA.x*53.))-.5+1e-3);ax=normalize(cross(v,ax));float an=uSwarm.w*(.75+.5*aA.z)/(r+.22)*smoothstep(2.8,1.5,r),ca=cos(an),sa=sin(an);P=uSwarm.xyz+v*ca+cross(ax,v)*sa;}}   // the members of the Virgo Cluster fall round its centre like bees
 vec4 hz=uSky>.5?vec4(1.):hor(P,aA.z);if(uSky<.5)P=grow(P);
 vec3 d=uSky>.5?P:P-uRel;float z=dot(d,uFwd);float dist=length(d);
 float L=pow(10.,(aA.x*4.5+8.)-10.8);                                              // L / L*
 float R=uSky>.5?aA.x:uSize*pow(L,.40);                                            // half-width of the cut-out, Mpc
 float px=R/max(z,1e-6)/uPix;float p0=px/uPx;if(uNear>0.)edge*=smoothstep(1.,.30,p0/uNear);px/=sqrt(1.+sq(p0/uCap));float r=max(px,uMin*uPx*(uSky>.5?1.:mix(.74,1.75,smoothstep(.05,2.2,L))));   // unresolved: the luminous ones still look larger, as in any photograph
 float a=aA.w*6.2832;vec2 e=mat2(cos(a),sin(a),-sin(a),cos(a))*q;
 vec2 c=vec2(dot(d,uRight)/dot(uRight,uRight),dot(d,uUp)/dot(uUp,uUp))/z+uShift;
 bool cull=hz.a<=0.||z<R*.5||abs(c.x)>1.+2.*r/uRes.x||abs(c.y)>1.+2.*r/uRes.y;
 gl_Position=cull?vec4(9,9,9,1):vec4(c+e*r*2./uRes,0,1);vP=q;
 float ty=aA.y*15.-5.;float h=aA.z;float id=ty<-.5?19.+floor(h*27.):(h<.62?floor(h/.62*18.99):48.+floor((h-.62)/.38*15.99));if(id==47.||id==41.||id==50.)id=22.;if(id==54.)id=51.;if(id==57.)id=23.;
 if(aA.x>.50)id=ty<-.5?(h<.4?22.:h<.75?23.:26.):floor(fract(h*7.31)*18.99);                       // luminous galaxies are seen large: only the sharpest cut-outs
 vT=vec2(mod(id,8.),floor(id/8.));vW=id>18.5&&id<33.5?.75:0.;
 vec3 tint=ty<-.5?vec3(1.,.80,.58):mix(vec3(.72,.84,1.),vec3(1.,.90,.78),h);
 float shr=sq(px/r);vM=smoothstep(uMin*uPx*1.05,uMin*uPx*2.2,px);
 float far=uFar>0.?smoothstep(uFar,uFar*.55,dist):1.;
 vC=mix(tint*max(shr,.0)*3.2*min(L,3.),vec3(1.),vM)*uK*far*smoothstep(1500.,500.,p0)*edge;if(uSky>.5)vC=vec3(uK)*mix(.35,1.3,h);vC*=hz.rgb;}`;
const FS = `in vec2 vP;in vec3 vC;flat in vec2 vT;flat in float vM,vW;out vec4 o;uniform sampler2D uAtlas;
float sq0(float r){return smoothstep(.02,.35,r);}
void main(){float r=dot(vP,vP);if(r>1.)discard;vec2 uv=(vT+vP*.485+.5)/8.;vec3 a=texture(uAtlas,uv).rgb;a*=a*1.35;a=mix(a,dot(a,vec3(.3,.55,.15))*vec3(1.20,.95,.74),vW);if(vW>0.)a=max(a-.022*sq0(r),0.);
 o=vec4(vC*mix(vec3(max(exp(-r*4.)-.018,0.)),a,vM),1.);}`;
const VFS = COMMON + RAY + `out vec4 o;uniform mediump sampler3D uVol;uniform float uH,uD,uK,uGrow;uniform vec4 uHor;uniform int uN;
void main(){vec3 rd=ray(),c=vec3(0.);vec3 iv=1./(rd+vec3(1e-6)),a=(-uH-uCam)*iv,b=(uH-uCam)*iv,lo=min(a,b),hi=max(a,b);
 float t0=max(max(max(lo.x,lo.y),lo.z),uD*.06),t1=min(min(min(hi.x,hi.y),hi.z),uD*3.2);if(t1<=t0){o=vec4(0);return;}
 float n=float(uN),dt=(t1-t0)/n,t=t0+dt*ign(gl_FragCoord.xy);
 for(int i=0;i<uN;i++,t+=dt){vec3 p=uCam+rd*t;float hx=0.;if(uGrow>0.){p=uHor.xyz+(p-uHor.xyz)/(1.+uGrow);hx=length(p-uHor.xyz)/uHor.w;}float d=texture(uVol,p/uH*.5+.5).r;d*=d;float r=length(p);
  c+=mix(mix(vec3(.16,.20,.52),vec3(1.,.66,.40),smoothstep(.10,.75,d)),vec3(.95,.10,.02),smoothstep(.40,.85,hx))*smoothstep(1.08,.85,hx)*d*smoothstep(.05,.32,d)*smoothstep(uH,uH*.7,r)*exp(-t/uD*.9)*smoothstep(.12,.85,t/uD);}
 o=vec4(c*dt/uD*uK,0.);}`;
export class Field {
  constructor() { this.p = new Program('field', VS, FS); }
  // the catalogue as a density field: counts on a grid, corrected for the galaxies too faint to be listed far away, then smoothed
  density(P, a, b) {
    const N = 96, H = 150, g = new Float32Array(N ** 3), S = new Float32Array(32), at = i => Math.hypot(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
    for (let i = a; i < b; i++) { const r = at(i) / 8 | 0; if (r < 32) S[r]++; }
    const w = S.map((c, j) => (3 * j * j + 3 * j + 1) / Math.max(c, 1)); for (let j = 0; j < 32; j++) w[j] = Math.min(w[j], w[3] * 60);
    for (let i = a; i < b; i++) {
      const r = at(i); if (r > H) continue; const k = r / 8 - .5, j = Math.max(0, Math.min(30, k | 0)), wt = w[j] + (w[j + 1] - w[j]) * Math.max(0, Math.min(1, k - j)), q = [0, 1, 2].map(c => (P[i * 3 + c] / H * .5 + .5) * N - .5), o = q.map(Math.floor);
      for (let c = 0; c < 8; c++) { const e = [c & 1, c >> 1 & 1, c >> 2], v = o.map((x, m) => x + e[m]); if (v.some(x => x < 0 || x >= N)) continue; g[(v[2] * N + v[1]) * N + v[0]] += wt * e.reduce((s, x, m) => s * (x ? q[m] - o[m] : 1 - q[m] + o[m]), 1); }
    }
    let s = g, d = new Float32Array(N ** 3); const K = [.40, .24, .06];
    for (const st of [1, N, N * N]) for (let n = 0; n < 2; n++) { for (let i = 0; i < s.length; i++) d[i] = s[i] * K[0] + ((s[i - st] || 0) + (s[i + st] || 0)) * K[1] + ((s[i - 2 * st] || 0) + (s[i + 2 * st] || 0)) * K[2]; [s, d] = [d, s]; }
    const top = Float32Array.from(s).sort()[s.length * .995 | 0], u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = Math.min(255, Math.sqrt(s[i] / top) * 255);
    this.vol = tex3D(N, N, N, 'r8', u, {}); this.volH = H; this.v = new Program('mist', RECT_VS, VFS);
  }
  mist(f, rel, D, k, hor = [0, 0, 0, 1], grow = 0) {
    blend.add(); this.v.use({ ...f.rayU, uRect: [-1, -1, 1, 1], uCam: rel, uVol: this.vol, uH: this.volH, uD: D, uK: k, uHor: hor, uGrow: grow, uN: f.q.neb + 6 }); quad();
  }
  // The camera sees a small part of the sky, the catalogue covers all of it: galaxies that lie together are drawn together, and a group outside the picture is left out before the graphics card hears of it.
  // steps: the shares of the list the levels draw; within each the groups are the cells of an octree with at most `most` members. The picture is the same to the last galaxy
  groups(pos, attr, n, steps, most) {
    let H = 0; for (let i = 0; i < n * 3; i++) H = Math.max(H, Math.abs(pos[i])); H *= 1.0001; const order = new Uint32Array(n), cells = [], key = new Float64Array(n), q = i => Math.floor((pos[i] / H * .5 + .5) * 1024); let from = 0;
    const spread = v => { v = (v | v << 16) & 0x30000ff; v = (v | v << 8) & 0x300f00f; v = (v | v << 4) & 0x30c30c3; return (v | v << 2) & 0x9249249; };
    for (const s of steps) { const to = Math.floor(n * s), k = key.subarray(from, to); for (let i = from; i < to; i++) k[i - from] = (spread(q(i * 3)) + spread(q(i * 3 + 1)) * 2 + spread(q(i * 3 + 2)) * 4) * 131072 + i; k.sort();      // along a curve that visits near places one after the other; the last 17 bits are the galaxy
      for (let i = from; i < to; i++) order[i] = k[i - from] % 131072;
      const split = (a, b, bit) => { if (a >= b) return; if (b - a > most && bit >= 0) { const unit = 131072 * 8 ** bit; let u = a; for (let v = a + 1; v <= b; v++) if (v === b || Math.floor(key[v] / unit) !== Math.floor(key[u] / unit)) { split(u, v, bit - 1); u = v; } return; }
        const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; let L = 0, r = 0; for (let j = a; j < b; j++) { const i = order[j]; L = Math.max(L, attr[i * 4]); for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], pos[i * 3 + c]); hi[c] = Math.max(hi[c], pos[i * 3 + c]); } }
        const C = lo.map((x, c) => (x + hi[c]) / 2); for (let j = a; j < b; j++) { const i = order[j] * 3; r = Math.max(r, Math.hypot(pos[i] - C[0], pos[i + 1] - C[1], pos[i + 2] - C[2])); } cells.push({ at: a, n: b - a, C, r, L: L / 255 }); };
      split(from, to, 9); from = to; }
    return { order, cells };
  }
  // which groups the camera can see: a sphere round each against the four edges of the picture, widened by the largest galaxy in it. What has gone behind the cosmic horizon is black (hor() in the shader) and stays out too
  *seen(f, set, m, { rel, size, sky, min, swarm, hor, grow }) {
    const { uRight: X, uUp: Y, uShift: S } = f.rayU, F = f.fwd, edges = []; for (const [A, s, res] of [[X, S[0], f.rw], [Y, S[1], f.rh]]) { const l = A[0] ** 2 + A[1] ** 2 + A[2] ** 2, w = 1 + 4 * min * f.px / res; for (const g of [1, -1]) { const N = F.map((x, i) => (w - g * s) * x - g * A[i] / l); edges.push([...N, Math.hypot(...N), 1 / Math.sqrt(l)]); } }
    for (const c of set.cells) { if (c.at >= m) return; let [x, y, z] = c.C, r = c.r; if (!sky) { if (swarm[3] && Math.hypot(x - swarm[0], y - swarm[1], z - swarm[2]) < r + 2.8) r += 5.6; if (grow > 0) { if (Math.hypot(x - hor[0], y - hor[1], z - hor[2]) - r > 1.24 * hor[3]) continue; const g = 1 + grow; x = hor[0] + (x - hor[0]) * g; y = hor[1] + (y - hor[1]) * g; z = hor[2] + (z - hor[2]) * g; r *= g; } x -= rel[0]; y -= rel[1]; z -= rel[2]; }
      const R = sky ? c.L : size * 10 ** ((c.L * 4.5 - 2.8) * .4); let on = true; for (const e of edges) if (x * e[0] + y * e[1] + z * e[2] + r * e[3] + R * e[4] < 0) { on = false; break; } if (on) yield c; }
  }
  inst(pos, attr, n, steps, most) {
    let cells = null; if (steps) { const g = this.groups(pos, attr, n, steps, most), p = new Float32Array(n * 3), t = new Uint8Array(n * 4); cells = g.cells; g.order.forEach((i, j) => { for (let c = 0; c < 3; c++) p[j * 3 + c] = pos[i * 3 + c]; for (let c = 0; c < 4; c++) t[j * 4 + c] = attr[i * 4 + c]; }); pos = p; attr = t; }
    const a = new Float32Array(n * 4), b = new Uint32Array(a.buffer), c = new Uint32Array(attr.buffer, attr.byteOffset, n); for (let i = 0; i < n; i++) { a[i * 4] = pos[i * 3]; a[i * 4 + 1] = pos[i * 3 + 1]; a[i * 4 + 2] = pos[i * 3 + 2]; b[i * 4 + 3] = c[i]; }
    return { vao: vao([{ data: fourfold(a, 4), attrs: [[0, 3, gl.FLOAT, false, 16, 0], [1, 4, gl.UNSIGNED_BYTE, true, 16, 12]] }]), n, cells };
  }
  // 2MRS records -> world axes (Mpc from the Milky Way), plus Virgo's unlisted dwarfs
  init(buf, S, virgo, pole, local) {
    const n = buf.byteLength / 16, dv = new DataView(buf), EX = 60000, P = new Float32Array((n + EX) * 3), A = new Uint8Array((n + EX) * 4);
    let k = 5; const R = () => (k = (k * 16807) % 2147483647) / 2147483647, gs = () => Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(6.2832 * R());
    const w = (x, y, z) => [0, 1, 2].map(j => S.X[j] * x + S.Y[j] * y + S.Z[j] * z); let m = 0;
    for (let i = 0; i < 900; i++) { const s = i % 5 === 0 ? .9 : .42; P.set([virgo[0] + gs() * s, virgo[1] + gs() * s, virgo[2] + gs() * s], m * 3); A.set([(.10 + .42 * Math.pow(R(), 1.7)) * 255, (R() < .72 ? .12 : .62) * 255, R() * 255, R() * 255], m * 4); m++; }
    for (const { pos, r, kind } of local) { // the size in the shader follows from the luminosity byte, so invert it
      const h = R(); P.set(pos, m * 3); A.set([Math.max(0, (2.8 + 2.5 * Math.log10(r / .030)) / 4.5) * 255, (kind ? .62 : .12) * 255, (kind === 2 ? .082 : kind ? (h < .5 ? .703 : .727) : .13) * 255, R() * 255], m * 4); m++;
    }
    const v0 = m;
    for (let i = 0; i < n; i++) {
      const o = i * 16, x = dv.getFloat32(o, true), y = dv.getFloat32(o + 4, true), z = dv.getFloat32(o + 8, true);
      if (Math.hypot(x, y, z) < 1.2) continue;                                          // the Local Group is modelled explicitly
      const q = w(x, y, z), qd = Math.hypot(...q), vd = Math.hypot(...virgo); if ((q[0] * virgo[0] + q[1] * virgo[1] + q[2] * virgo[2]) / qd / vd > .999998 && Math.abs(qd - vd) < 6) continue;   // M87 has its own renderer
      P.set(q, m * 3); A.set([dv.getUint8(o + 12), dv.getUint8(o + 13), R() * 255, R() * 255], m * 4); m++;
    }
    // the Milky Way's dust hides a band of sky from the survey: continue the pattern across it by reflecting the galaxies along its edges
    for (let i = v0, e = m; i < e; i++) {
      const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], r = Math.hypot(...p), h = (p[0] * pole[0] + p[1] * pole[1] + p[2] * pole[2]) / r, b = Math.asin(h) * 57.2958, a = Math.abs(b), E = 6; if (r < 3 || a < E || a > 2 * E) continue;
      const d = Math.sin((2 * E - a) / 57.2958) * Math.sign(b) * r - h * r; P.set(p.map((v, j) => v + pole[j] * d), m * 3); A.set([A[i * 4], A[i * 4 + 1], R() * 255, R() * 255], m * 4); m++;
    }
    this.nReal = m;
    // the survey misses faint galaxies: scatter dwarf companions round every catalogued one so groups read as groups
    for (let i = v0, nr = m; i < nr && m < n + EX - 1000; i++) {
      const L = Math.pow(10, A[i * 4] / 255 * 4.5 + 8 - 10.8), r = Math.hypot(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); if (r > 130 || L < .1) continue;
      const c = Math.min(9, Math.floor((1.2 + 2.6 * Math.pow(L, .7)) * (r < 40 ? 1.8 : 1) + R()));
      for (let j = 0; j < c; j++) { const s = .16 + .75 * R() * R(); P.set([P[i * 3] + gs() * s, P[i * 3 + 1] + gs() * s, P[i * 3 + 2] + gs() * s], m * 3); A.set([Math.max(.12, A[i * 4] / 255 - .16 - .30 * R()) * 255, (R() < .45 ? .12 : .62) * 255, R() * 255, R() * 255], m * 4); m++; }
    }
    this.real = this.inst(P.subarray(0, m * 3), A.subarray(0, m * 4), m, [.5, .8, 1], 1024); this.density(P, v0, this.nReal);
    const N = 15000, SP = new Float32Array(N * 3), SA = new Uint8Array(N * 4);
    for (let i = 0; i < N; i++) { const c = 2 * R() - 1, h = 6.2832 * R(), s = Math.sqrt(1 - c * c); SP.set([s * Math.cos(h), c, s * Math.sin(h)], i * 3); SA.set([Math.min(255, (.0009 + .00036 * Math.pow(R() + .010, -.72)) * 255 * 12), R() * 255, R() * 255, R() * 255], i * 4); }
    this.sky = this.inst(SP, SA, N, [1], 512);
  }
  // the feeling of speed between the galaxies: the same few hundred on many scales at once, of which only those show that take seconds to pass (compare fx.rush). p: place, v: way, grain: how large they still look covered in one exposure
  rush(f, p, v, k, n = 460, near = 0, grain = 1) {
    if (!this.crowd) { let q = 11; const R = () => (q = (q * 16807) % 2147483647) / 2147483647, P = new Float32Array(1500), A = new Uint8Array(2000); for (let i = 0; i < 500; i++) { P.set([R(), R(), R()], i * 3); A.set([(.30 + .34 * R() ** 2) * 255, (R() < .28 ? .12 : .62) * 255, R() * 255, R() * 255], i * 4); } this.crowd = this.inst(P, A, 500); }
    const l = Math.log(Math.max(Math.hypot(...v), 1e-30)) / Math.LN2 / 2; for (let j = Math.ceil(l + .8); j <= Math.floor(l + 5.6); j++) { const x = j - l, B = 4 ** j, w = smooth(.8, 2.4, x) * (1 - smooth(3.6, 5.6, x)); if (w * k < .004) continue;
      this.draw(f, this.crowd, [0, 0, 0], { k: k * w, size: .016 * B * grain, min: 1.1, frac: n / 500 * f.q.field, swarm: [...p.map((c, i) => -((c / B) % 1) + (((j * .377 * (i + 1)) % 1) + 1) % 1 + 2), 0], box: B, cap: 150, near: near * Math.max(grain, .1) }); }
  }
  draw(f, set, rel, { k, size = .028, sky = 0, min = 1.25, far = 0, frac = 1, swarm = [0, 0, 0, 0], hor = [0, 0, 0, 1], grow = 0, box = 0, cap = 78, near = 0 }) {
    if (k <= 0) return; blend.add();
    this.p.use({ ...f.rayU, uFwd: f.fwd, uRel: rel, uRes: [f.rw, f.rh], uPx: f.px, uK: k, uPix: sky ? f.pix * 12 : f.pix, uSize: size, uSky: sky, uMin: min, uFar: far, uSwarm: swarm, uBox: box, uCap: cap, uNear: near, uHor: hor, uGrow: grow, uAtlas: this.atlas });
    const m = Math.floor(set.n * frac); if (!set.cells) return squares(set.vao, m);
    const on = [...this.seen(f, set, m, { rel, size, sky, min, swarm, hor, grow })]; let sum = 0; for (const c of on) sum += c.n; if (sum > m * .7) return squares(set.vao, m);          // nearly all in sight: one draw is cheaper than many
    for (const c of on) squares(set.vao, Math.min(c.n, m - c.at), c.at);
  }
}
// Peculiar-velocity streamlines (linear theory on the 2MRS density field), drawn as flowing ribbons.
const LVS = COMMON + `layout(location=0) in vec4 aA;layout(location=1) in vec4 aB;uniform mat3 uSG;uniform vec3 uRight,uUp,uFwd,uRel;uniform vec2 uShift,uRes;uniform float uPx,uK,uTime,uD,uKnot;out vec4 vC;out float vX;
uniform vec4 uHor;uniform float uGrow;                                             // the cosmic horizon closing in: centre and radius in Mpc
vec3 grow(vec3 p){return uGrow>0.?uHor.xyz+(p-uHor.xyz)*(1.+uGrow):p;}
vec4 hor(vec3 p,float h){if(uGrow<=0.)return vec4(1.);float x=length(p-uHor.xyz)/uHor.w+(h-.5)*.34;float red=smoothstep(.42,.92,x);return vec4(mix(vec3(1.),vec3(1.25,.20,.05),red)*mix(1.,.8,red),1.)*smoothstep(1.06,.86,x);}
vec4 pj(vec3 p){vec3 d=grow(uSG*p)-uRel;float z=dot(d,uFwd);return vec4(vec2(dot(d,uRight)/dot(uRight,uRight),dot(d,uUp)/dot(uUp,uUp))/max(z,.01)+uShift,z,length(d));}
void main(){float M=71.;float i=float(gl_VertexID>>2);float seg=mod(i,72.),ln=floor(i/72.);vec4 a=pj(aA.xyz*327.67),b=pj(aB.xyz*327.67);
 bool bad=seg>70.5||a.z<1.||b.z<1.;vec2 dir=(b.xy-a.xy)*uRes;float L=length(dir);dir=L>1e-4?dir/L:vec2(1,0);vec2 n=vec2(-dir.y,dir.x);
 float e=float(gl_VertexID&1)*2.-1.,u=float((gl_VertexID>>1)&1);vec4 p=mix(a,b,u);float s=(seg+u)/M;float w=1.6*uPx;
 gl_Position=bad?vec4(9,9,9,1):vec4(p.xy+n*e*w*2./uRes,0,1);vX=e;
 float h=hash11(ln*1.37+.5);float ph=fract(s*1.15-uTime*.085*(.7+.6*h)+h);float pulse=pow(ph,7.)*smoothstep(1.,.90,ph)*1.7;
 float in1=aA.w*32767.;vec3 c=mix(vec3(.10,.30,.72),mix(vec3(1.,.36,.10),vec3(1.,.70,.40),s),in1);c=mix(c,vec3(1.,.66,.52)*dot(c,vec3(.3,.5,.2))*1.35,uKnot*.8);   // seen from afar it takes on the light of the web around it

 float fade=smoothstep(0.,.18,s)*smoothstep(1.005,mix(.80,.93,in1),s);fade*=smoothstep(.30,1.05,p.w/uD);float torn=1.;vec4 hz=vec4(1.);if(uGrow>0.){vec3 q=uSG*mix(aA.xyz,aB.xyz,u)*327.67;hz=hor(q,h);float g=s*(5.+4.*h)+h*31.,k=fract(g);torn=mix(1.,smoothstep(0.,.10,abs(k-.5)-.5*smoothstep(.05,1.1,uGrow+.35*hash11(floor(g)+ln)*uGrow)),step(.02,uGrow));}
 vC=vec4(c*hz.rgb*torn*(mix(.034,.040,in1)*(.35+s)+pulse*mix(.10,.62,in1))*fade*uK,1.);}`;
const LFS = `in vec4 vC;in float vX;out vec4 o;void main(){o=vec4(vC.rgb*exp(-vX*vX*3.)*1.4,1.);}`;
export class Flows {
  constructor() { this.p = new Program('flows', LVS, LFS); }
  init(buf) {
    const src = new Int16Array(buf), d = new Int16Array(src.length), W = 72 * 4, nl = src.length / W; this.n = d.length / 4;
    for (let i = 0; i < nl; i++) d.set(src.subarray(i * W, i * W + W), ((i * 1117) % nl) * W);
    // linear theory is computed on a coarse grid, which leaves kinks where streams meet: let each line settle into a smooth arc, ends fixed
    for (let i = 0, a = new Float32Array(72), b = new Float32Array(72); i < nl; i++) for (let c = 0; c < 3; c++) {
      const o = i * W + c; for (let j = 0; j < 72; j++) a[j] = d[o + j * 4];
      for (let n = 0; n < 24; n++) { b[0] = a[0]; b[71] = a[71]; for (let j = 1; j < 71; j++) b[j] = .25 * a[j - 1] + .5 * a[j] + .25 * a[j + 1]; [a, b] = [b, a]; }
      for (let j = 0; j < 72; j++) d[o + j * 4] = Math.round(a[j]);
    }
    const e = new Int16Array(d.length * 2), last = d.length - 4; for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 4; c++) { e[i * 2 + c] = d[i + c]; e[i * 2 + 4 + c] = i < last ? d[i + 4 + c] : 0; }      // each piece: where it begins and ends
    this.vao = vao([{ data: fourfold(e, 4), attrs: [[0, 4, gl.SHORT, true, 16, 0], [1, 4, gl.SHORT, true, 16, 8]] }]);
  }
  draw(f, rel, SG, k, D, knot = 0, hor = [0, 0, 0, 1], grow = 0) {
    if (k <= 0) return; blend.add();
    this.p.use({ ...f.rayU, uFwd: f.fwd, uRel: rel, uRes: [f.rw, f.rh], uPx: f.px, uK: k, uTime: f.time, uSG: SG, uD: D, uKnot: knot, uHor: hor, uGrow: grow });
    squares(this.vao, 72 * Math.floor(this.n / 72 * f.q.lines));
  }
}
