// A jellyfish galaxy on its way into the Virgo Cluster. It ploughs through the hot gas between the galaxies at more than a thousand kilometres a second; the
// headwind strips the cold gas out of its disc and draws it into tentacles in which new stars are born (after ESO 137-001, JO201 and JO204).
// Lengths in radii of its disc. Own frame: x down the wind (along the tail), the disc's normal in the x-y plane. Everything follows from the journey's clock.
import { gl, Program, quad, blend, vao, tex2D, tex3D, target, mip, free } from '../gl.js';
import { COMMON, RECT_VS, FULL_VS, RAY, NOISE } from '../glsl.js';
import { V, DEG, clamp, smooth, lerp, mT, mvec } from '../math.js';
import { dirVec } from '../journey.js';
import { GALAXIES } from './galaxy.js';
const W = 1.6, X0 = 1.3, LEN = 11.2, MAP = 1.06, TILT = 57 * DEG;                       // half-width of the tail's volume, where it starts and how long it is; the disc's map; angle between wind and disc normal
const NS = 64;                                                                     // strands
const f1 = x => x.toFixed(4), SPACE = `const float W=${f1(W)},X0=${f1(X0)},LEN=${f1(LEN)};
`;
// the tail hangs where the galaxy came from, and it sways: every cross-section is only moved sideways, so the inverse is exact
const SHIFT = SPACE + `uniform vec2 uBend;uniform float uT;
vec2 shift(float x){float s=max(x,0.);return uBend*s*s/(1.+.10*s)+.13*s/(s+2.5)*vec2(sin(x*.85-uT*.75)+.4*sin(x*2.1-uT*1.2+2.),cos(x*.70-uT*.62+1.3)+.4*sin(x*1.8-uT*1.1));}
`;
// ---- the volume, slice by slice down the wind. uS: centre, width, light of every strand here; uV: its share of young stars, of dust, how far from the disc
const BAKE = COMMON + NOISE + SPACE + `in vec2 vUv;out vec4 o;uniform float uX;uniform int uN;uniform vec4 uS[${NS}],uV[${NS}];
void main(){vec2 p=(vUv-.5)*2.*W;vec3 q=vec3(p,uX);float far=smoothstep(0.,6.,uX);
 vec4 a=textureLod(uNoise,vec3(p*.23,uX*.13)+.17,0.),b=textureLod(uNoise,vec3(p*.62,uX*.34)+a.rga*.25,0.),c=textureLod(uNoise,vec3(p*1.5,uX*.8)+b.rga*.3,0.);
 vec2 w=(a.ra-.5)*(.24+.75*far)+(b.ra-.5)*(.13+.30*far)+(c.ra-.5)*(.05+.10*far);float h=0.,s=0.,d=0.;
 for(int i=0;i<uN;i++){vec4 S=uS[i],K=uV[i];vec2 v=p+w*min(K.z*1.4,1.)-S.xy;float r=dot(v,v)/(S.z*S.z);h+=S.w*exp(-r);s+=S.w*K.x*exp(-r*3.2);d+=S.w*K.y*exp(-r*1.7);}
 float ed=smoothstep(W,W*.82,max(abs(p.x),abs(p.y)));o=vec4(sqrt(1.-exp(-vec3(h,s,d)*ed)),smoothstep(.40,.60,textureLod(uNoise,vec3(p*.42,uX*.21)+.63,0.).a));}`;
// ---- the tail: glowing hydrogen, streaks of young stars, dust still close to the disc, and the thin hot veil around it all
const TAIL = COMMON + RAY + NOISE + SHIFT + `out vec4 o;uniform sampler3D uVol;uniform mat3 uRot;uniform vec4 uLo,uHi;uniform int uSteps;uniform float uK,uTex,uD;
vec3 tc(vec3 p){p.yz-=shift(p.x);return vec3(p.yz/(2.*W)+.5,(p.x+X0)/LEN);}
void main(){vec3 rd=uRot*ray(),ro=uRot*uCam;vec3 iv=1./(rd+vec3(1e-6)),a=(uLo.xyz-ro)*iv,b=(uHi.xyz-ro)*iv,lo=min(a,b),hi=max(a,b);float t0=max(max(lo.x,lo.y),max(lo.z,0.)),t1=min(min(hi.x,hi.y),hi.z);o=vec4(0.,0.,0.,1.);if(t1<=t0)return;
 float A=1e9,B=-1.,ds=(t1-t0)/9.,lc=clamp(log2(ds/uTex)-.3,2.,5.);for(int i=0;i<9;i++){float t=t0+(float(i)+.5)*ds;vec4 v=textureLod(uVol,tc(ro+rd*t),lc);if(v.r>.05){A=min(A,t-ds*.75);B=max(B,t+ds*.75);}}
 if(B<0.)return;A=max(A,t0);B=min(B,t1);float n=float(uSteps),dt=(B-A)/n,t=A+dt*(.40+.20*ign(gl_FragCoord.xy)),lv=clamp(log2(dt/uTex)-.9,0.,4.);vec3 T=vec3(1.),L=vec3(0.);
 for(int i=0;i<uSteps;i++,t+=dt){vec3 p=ro+rd*t,c=tc(p);vec4 v=textureLod(uVol,c,lv+1.5);float veil=v.r;if(veil<.04)continue;if(veil<.15){L+=T*vec3(.30,.09,.24)*veil*dt*.03;continue;}
  // fine structure is looked up with its depth compressed: filaments then lie across the line of sight, and few steps draw them sharp
  vec3 pf=ro+rd*(uD+(t-uD)*.34),q=vec3(pf.yz-shift(pf.x),pf.x*.38-uT*.060);gW=max(uPix*t*1.5,.0015);vec4 n2=nzl(q*1.45+.31,1.45),n3=nzl(q*4.4+(n2.rga-.5)*.62,4.4);float out1=smoothstep(.3,5.,p.x);
  v=textureLod(uVol,c+vec3((n2.ar-.5)*(.13+.17*out1)+(n3.ra-.5)*.06,0.)/(2.*W),lv);v.rgb*=v.rgb;
  float fil=n2.b*.54+n3.b*.46,cl=n2.a*.62+n3.r*.38,th=smoothstep(.34,.80,fil);
  float h=max(v.r*1.35-(1.-th)*mix(.58,.66,out1),0.);h*=h*(.05+6.*pow(sat(cl*1.20),4.8));float s=v.g*(.05+3.2*pow(th,3.)*cl),nr=smoothstep(.02,.60,t);
  float dd=v.b*smoothstep(.40,.72,n2.b*.5+n3.b*.5+.15*v.b);
  vec3 em=mix(vec3(.92,.085,.17),vec3(1.18,.44,.52),sat(h*2.2));em=mix(em,em*vec3(.58,.80,1.75),v.a*.50)*h*mix(2.6,2.5,out1)+vec3(.26,.52,1.30)*s*1.9+mix(vec3(.34,.13,.34),vec3(.15,.16,.46),out1)*veil*(.015+.22*cl*cl*cl);
  L+=T*em*dt*nr;T*=exp(-(vec3(.55,.80,1.10)*dd*7.+h*.55+s*.2)*dt*nr);}
 o=vec4(L*uK,mix(1.,dot(T,vec3(.333)),min(uK,1.)));}`;
// ---- its disc: a real spiral, mirrored, wound differently, its gas pushed in from the windward side (+x) and drawn out to lee
const DISC = COMMON + NOISE + `in vec2 vUv;out vec4 o;uniform sampler2D uA,uB,uC,uD;uniform int uPass;vec3 sq0(vec3 x){return x*x;}
void main(){vec2 p=vec2(vUv.x-.5,.5-vUv.y)*2.*${f1(MAP)};float r=length(p),th=atan(p.y,p.x),ld=.5+.5*cos(th);
 vec4 w0=textureLod(uNoise,vec3(p*.40,.21),0.),w1=textureLod(uNoise,vec3(p*1.3+(w0.ra-.5)*.3,.57),0.),w2=textureLod(uNoise,vec3(p*4.1+(w1.ra-.5)*.3,.83),0.),w3=textureLod(uNoise,vec3(p*11.+(w2.ra-.5)*.3,.37),0.);
 vec2 pw=p+(w0.ra-.5)*.16*smoothstep(.1,.5,r)+(w1.ra-.5)*.04;pw.x+=.10*smoothstep(.2,.9,r)*(1.-ld);r=length(pw);th=atan(pw.y,pw.x);ld=.5+.5*cos(th);
 float edge=mix(1.05,.70,pow(ld,1.4)),q=r/edge,tt=-th+1.1-.55*log(max(q,.05)),R=.80*q;vec2 u=.5+.5*R*vec2(cos(tt),sin(tt)),u3=.5+.5*r*.92*vec2(cos(tt),sin(tt));
 float in1=smoothstep(.34,.14,R),gas=smoothstep(1.12,.86,q+(w2.a-.5)*.14);vec3 a=textureLod(uA,u,0.).rgb,b=textureLod(uC,u3,0.).rgb;
 float da=textureLod(uB,u,0.).r,db=textureLod(uD,u3,0.).r;
 float ridge=0.;{float x=(q-.93+(w1.r-.5)*.07+(w2.r-.5)*.07+(w3.r-.5)*.04)/(q>.93?.060:.12);ridge=exp(-x*x)*smoothstep(.42,.86,ld);}
 // threads of dust torn out of the arms, all lying the way of the wind
 vec4 t1=textureLod(uNoise,vec3(p.x*.55+(w1.r-.5)*.25,p.y*2.3+(w1.a-.5)*.35,.44),0.),t2=textureLod(uNoise,vec3(p.x*1.5+(w2.r-.5)*.2,p.y*5.7+(w2.a-.5)*.3,.12),0.);float th1=smoothstep(.46,.80,t1.b*.6+t2.b*.4)*smoothstep(.15,.45,r)*smoothstep(1.02,.75,q);
 if(uPass==0){float la=dot(a,vec3(.3,.5,.2));vec3 c=mix(mix(vec3(la),a,.95)*(.66+.85*la),b*(.34+.60*exp(-r*5.5)),in1)*gas;
  float old=.40*exp(-r*.55)*smoothstep(mix(1.02,.84,ld),.50,length(p));c=sqrt(c*c+sq0(vec3(.98,.80,.62)*old*(.8+.4*w2.r)));
  float kn=pow(sat(w2.g*.55+w3.r*.6+.05),4.),st=smoothstep(.62,.80,w3.g*.6+w2.a*.45);c+=ridge*(vec3(.42,.60,.92)*(.30+1.0*kn)+mix(vec3(1.,.42,.55),vec3(.80,.90,1.),smoothstep(.4,.6,w2.r))*st*.75);
  c*=1.-.25*th1;o=vec4(min(c,1.),1.);}
 else{float d=mix(da*1.15,db*.8,in1)*gas;d=max(d,th1*.34*(.35+.65*(1.-ld)));d=max(d,ridge*.30*smoothstep(.5,.75,w2.b))*smoothstep(1.15,1.,q);o=vec4(min(d,1.),0.,0.,1.);}}`;
// ---- nebulae round newborn stars, strung along the strands
const PROJ = `uniform vec3 uRight,uUp,uFwd,uCam;uniform vec2 uShift;uniform float uPix,uPx;vec4 prj(vec3 d){float z=dot(d,uFwd);return vec4(dot(d,uRight)/dot(uRight,uRight)+uShift.x*z,dot(d,uUp)/dot(uUp,uUp)+uShift.y*z,0.,z);}
`;
const KVS = COMMON + PROJ + SHIFT + `layout(location=0) in vec4 aP;layout(location=1) in vec4 aC;layout(location=2) in vec4 aV;uniform float uK;out vec2 q;out vec4 v;out vec3 vS;
void main(){vec3 p=aP.xyz+aV.xyz*uT;p.yz+=shift(p.x);vec3 d=p-uCam;float z=dot(d,uFwd),s=aP.w,m=max(s,uPix*z*1.6*uPx);vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;q=k*1.6;v=vec4(aC.rgb,uK*aV.w*sq(s/m)*smoothstep(.10,.9,z/(s*6.)));vS=fract(vec3(aC.a*7.31,aC.a*3.17,aC.a*13.7))*4.;
 vec3 X=normalize(uRight),Y=normalize(uUp);gl_Position=z<s*.6||v.w<.003?vec4(9.,9.,9.,1.):prj(d+(X*k.x+Y*k.y)*m*1.6);}`;
const KFS = NOISE + `in vec2 q;in vec4 v;in vec3 vS;out vec4 o;
void main(){float r=dot(q,q);if(r>2.56)discard;vec4 a=textureLod(uNoise,vec3(q*.10,0.)+vS,0.),b=textureLod(uNoise,vec3(q*.27+(a.ra-.5)*.3,.3)+vS.yzx,0.);vec2 w=q+(a.ra-.5)*1.5+(b.ra-.5)*.5;float d=dot(w,w),e=smoothstep(2.56,.6,r),n=smoothstep(.30,.80,a.b*.45+b.b*.55);
 o=vec4((v.rgb*(exp(-d*1.7)*(.10+1.1*n)+.35*exp(-d*7.))+mix(v.rgb,vec3(1.,.92,1.),.75)*exp(-d*30.)*1.1)*v.w*e,1.);}`;
// ---- single star clusters
const SVS = COMMON + PROJ + SHIFT + `layout(location=0) in vec4 aP;layout(location=1) in vec4 aC;layout(location=2) in vec4 aV;uniform float uK,uRef;out vec3 vC;
void main(){vec3 p=aP.xyz+aV.xyz*uT;p.yz+=shift(p.x);vec3 d=p-uCam;gl_Position=prj(d);float z=gl_Position.w,L=min(aP.w*uK*sq(uRef/max(z,.05)),5.),s=(1.25+min(sqrt(L)*.75,6.))*uPx;if(z<.04)gl_Position=vec4(9.,9.,9.,1.);gl_PointSize=s*2.;vC=aC.rgb*L*smoothstep(.04,.5,z);}`;
const SFS = `in vec3 vC;out vec4 o;void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);o=vec4(vC*max(exp(-r*4.5)-.011,0.),1.);}`;
// ---- natural cubic through the keys: no corner anywhere, not even in the acceleration
function cubic(x, y) {
  const n = x.length, a = new Array(n).fill(0), c = new Array(n).fill(0), m = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) { const h0 = x[i] - x[i - 1], h1 = x[i + 1] - x[i], p = 2 * (h0 + h1) - h0 * a[i - 1]; a[i] = h1 / p; c[i] = (6 * ((y[i + 1] - y[i]) / h1 - (y[i] - y[i - 1]) / h0) - h0 * c[i - 1]) / p; }
  for (let i = n - 2; i > 0; i--) m[i] = c[i] - a[i] * m[i + 1];
  return t => { t = clamp(t, x[0], x[n - 1]); let i = 0; while (i < n - 2 && t > x[i + 1]) i++; const h = x[i + 1] - x[i], u = (x[i + 1] - t) / h, v = 1 - u; return u * y[i] + v * y[i + 1] + ((u ** 3 - u) * m[i] + (v ** 3 - v) * m[i + 1]) * h * h / 6; };
}
// journey second; where on the picture (-1..1); distance; heading: 0 to the right, 90 away from us; up; how the disc is rolled about the wind
const KEYS = [
  [421.0, -.74, -.02, 100,  -26,   4, 20],
  [422.0, -.66, -.10,  52,  -25,   4, 20],
  [423.5, -.52, -.14,  21,  -23,   4, 19],
  [425.0, -.35, -.13, 9.6,  -18,   5, 17],
  [426.5, -.18, -.09, 4.7,   -9,   7, 13],
  [427.7, -.05, -.08, 2.7,    4,   9, 10],
  [428.6,  .06, -.06, 2.2,   22,  10,  8],
  [429.6,  .12, -.02, 2.7,   50,  10,  8],
  [430.5,  .12,  .02, 4.4,   68,   9,  9],
  [432.0,  .05,  .07,  11,   73,   7, 12],
  [434.0, -.04,  .10,  25,   68,   5, 16],
  [436.5, -.08,  .11,  46,   62,   3, 18],
  [439.0, -.08,  .11,  75,   58,   2, 20],
];
const PATH = (() => { const x = KEYS.map(k => k[0]); return [1, 2, 3, 4, 5, 6].map(j => cubic(x, KEYS.map(k => j === 3 ? Math.log(k[j]) : k[j]))); })();
export const JELLY = [421.2, 438.6];
export class Jelly {
  constructor() {
    this.b = new Program('jelly-bake', FULL_VS, BAKE); this.m = new Program('jelly-disc-map', FULL_VS, DISC); this.t = new Program('jelly-tail', RECT_VS, TAIL); this.k = new Program('jelly-knots', KVS, KFS); this.s = new Program('jelly-stars', SVS, SFS);
    let k = 4217; const R = () => (k = (k * 16807) % 2147483647) / 2147483647, S = this.strands = [], sn = Math.sin(TILT), cs = Math.cos(TILT), tan = sn / cs;
    for (let i = 0; i < NS; i++) {
      const c = i < 11 ? 0 : i < 24 ? 1 : 2, th = c === 0 ? (i / 11 + R() * .05) * 2 * Math.PI : c === 1 ? (i * .618 + R() * .12) * 2 * Math.PI : R() * 6.2832, r = c === 0 ? (i % 3 === 1 ? .30 + .15 * R() : .74 + .14 * R()) : c === 1 ? .25 + .60 * Math.sqrt(R()) : .25 + .62 * Math.sqrt(R()), lead = .5 + .5 * Math.cos(th), rr = r * lerp(1.02, .74, lead), y = rr * Math.cos(th) * cs, z = rr * Math.sin(th);
      S.push({ c, y, z, x: -rr * Math.cos(th) * sn, L: [5.6 + 4.2 * R(), 2.4 + 3.2 * R(), .6 + 1.5 * R()][c], w: [.052 + .028 * R(), .034 + .018 * R(), .028 + .012 * R()][c], g: [.036, .030, .03][c], b: [1.1, .8, .6][c] * (.6 + .6 * R()), blue: R() < .55 ? .35 + .9 * R() : .1, dust: c === 0 ? .6 : 1.2 * R(), a: [.20, .16, .05][c] * (.6 + .8 * R()), k1: .55 + .7 * R(), k2: 1.7 + 1.4 * R(), p: [R() * 6.28, R() * 6.28, R() * 6.28, R() * 6.28], sp: .055 * (R() - .35) });
    }
    this.R = R;
  }
  // where strand s is, x down the wind
  at(s, x) { const d = Math.max(x - s.x, 0), g = d * d / (d * d + 3), f = 1 + s.sp * d; return [s.y * f + s.a * g * (Math.sin(s.k1 * d + s.p[0]) + .45 * Math.sin(s.k2 * d + s.p[1])), s.z * f + s.a * g * (Math.sin(s.k1 * d + s.p[2]) + .45 * Math.sin(s.k2 * d + s.p[3]))]; }
  bake(f) {
    const hi = f.q.neb > 12, n = hi ? 104 : 72, m = hi ? 280 : 192, S = this.strands, R = this.R; this.texel = 2 * W / n; this.vol = tex3D(n, n, m, 'rgba8', null, { mips: true });
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, n, n); blend.off(); this.b.use({ uNoise: f.noise });
    for (let z = 0; z < m; z++) {
      const x = (z + .5) / m * LEN - X0, a = [], b = []; for (const s of S) { const d = x - s.x; if (d < -.12 || d > s.L) continue; const [cy, cz] = this.at(s, x), e = d / s.L; const q = Math.max(d, 0), wo = (a, b) => .5 + .5 * Math.sin(q * a + s.p[2] * 3 + b) * Math.sin(q * a * .618 + s.p[1] * 2 + b); a.push(cy, cz, Math.max(this.texel * .9, s.w * (1 + s.g * 9 * Math.sqrt(q)) * (.65 + .8 * wo(2.3, 1))), s.b * (.25 + 1.5 * wo(3.1, 0) ** 1.5) * smooth(-.10, .10, d) * (1 - e) ** .55 * lerp(1, .55, smooth(0, 6, d))); b.push(s.blue * Math.exp(-Math.max(d, 0) * .28), s.dust * Math.exp(-Math.max(d, 0) * 1.1), Math.max(d, 0), 0); }
      const c = a.length / 4; while (a.length < NS * 4) { a.push(0); b.push(0); }
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.vol.tex, 0, z); this.b.set({ uX: x, uN: c, uS: a, uV: b }); quad();
    }
    mip(this.vol); gl.deleteFramebuffer(fb);
    const G = GALAXIES.milkyway, A = GALAXIES.andromeda, D = hi ? 2048 : 1024, map = (fmt, d, p) => { const t = target(d, d, fmt, { mips: true, aniso: 4 }); gl.viewport(0, 0, d, d); this.m.use({ uNoise: f.noise, uA: G.disc, uB: G.dust, uC: A.disc, uD: A.dust, uPass: p }); quad(); return t; };
    const disc = map('rgba8', D, 0), sm = map('rgba8', 512, 0), px = new Uint8Array(512 * 512 * 4); gl.readPixels(0, 0, 512, 512, gl.RGBA, gl.UNSIGNED_BYTE, px); free(sm); mip(disc); const dust = map('rgba8', D / 2, 1); mip(dust);
    this.look = { map: MAP, I: 1.62, dustK: 3.2, bul: .95, core: .55, coreR: [.05, .30], wind: -4.0, spur: .12, nuc: 1.7, box: 0, bulR: [.105, .100, .085], bulC: [1, .73, .45], bar: [1, 0], hz: .0095, pts: 1.9, disc, dust };
    { const N = 34000, a = new Float32Array(N * 4), c = new Uint8Array(N * 4); let i = 0; for (let g = 0; i < N && g < N * 60; g++) { const x = R() * 512, y = R() * 512, o = ((y | 0) * 512 + (x | 0)) * 4, r = px[o] / 255, gg = px[o + 1] / 255, b = px[o + 2] / 255, l = r * .3 + gg * .5 + b * .2; if (R() > l * l * 2.4) continue; const m = Math.max(r, gg, b, .01), z = -Math.log(1 - R() * .98) * .012 * (R() < .5 ? -1 : 1);
        a.set([(x / 256 - 1) * MAP, -(y / 256 - 1) * MAP, z, .10 * Math.pow(R() + .004, -.62)], i * 4); c.set([(r / m) ** 1.5 * 255, (gg / m) ** 1.5 * 255, (b / m) ** 1.5 * 255, R() * 255], i * 4); i++; }
      this.set = { n: i, vao: vao([{ data: a, attrs: [[0, 4, gl.FLOAT, false, 16, 0]] }, { data: c, attrs: [[1, 4, gl.UNSIGNED_BYTE, true, 4, 0]] }]) }; }
    this.seed();
  }
  seed() { // knots and clusters: born in groups, mostly where the gas is dense and not too far from the disc
    const R = this.R, S = this.strands, gs = () => Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(6.2832 * R()), kp = [], kc = [], kv = [], sp = [], sc = [], sv = [], flow = .10;
    const knot = (p, s, col, l, v) => { kp.push(...p, s); kc.push(...col.map(x => Math.min(255, x * 200)), R() * 255); kv.push(...v, l); }, star = (p, l, col, v) => { sp.push(...p, l); sc.push(...col.map(x => Math.min(255, x * 255)), 0); sv.push(...v, 0); };
    const PINK = [1.2, .34, .50], BLUE = [.42, .64, 1.27];
    S.forEach(s => {
      const wide = d => s.w * (1 + s.g * 9 * Math.sqrt(d)), G = [16, 6, 1][s.c]; for (let g = 0, d = .10 + .3 * R(); g < G && d < s.L * .92; g++, d += s.L / G * (.35 + 1.1 * R())) { // each bead a chain of clusters drawn out down the wind
        const x = s.x + d, c = this.at(s, x), e = this.at(s, x + .1), ty = (e[0] - c[0]) * 10, tz = (e[1] - c[1]) * 10, v = [flow, ty * flow, tz * flow], w = wide(d), fade = Math.exp(-d * .15) * (.35 + R()), l = .05 + .22 * R() ** 1.6, oy = gs() * w * .35, oz = gs() * w * .35, on = u => [x + u, c[0] + oy + ty * u + gs() * .010, c[1] + oz + tz * u + gs() * .010];
        const n = 1 + (R() * 3.4 | 0); for (let i = 0; i < n; i++) knot(on(gs() * l * .45), .007 + .030 * R() ** 2.6, R() > .35 ? PINK : BLUE, (.16 + .7 * R() ** 2) * fade, v);
        const m = 14 + (R() * 26 | 0); for (let i = 0; i < m; i++) star(on(gs() * l * .55), .016 * (R() + .02) ** -.75 * fade, R() < .85 ? [.55 + .2 * R(), .78, 1] : [1, .72, .84], v);
      }
      const M = [260, 110, 30][s.c]; for (let g = 0; g < M; g++) { const d = s.L * R() ** 1.3, x = s.x + d, c = this.at(s, x), w = wide(d); star([x, c[0] + gs() * w * .45, c[1] + gs() * w * .45], .0060 * (R() + .01) ** -.70 * Math.exp(-d * .2), [.55 + .3 * R(), .75, 1], [flow, 0, 0]); }
    });
    // the windward rim: gas pressed together, stars by the thousand
    const sn = Math.sin(TILT), cs = Math.cos(TILT); for (let i = 0; i < 230; i++) { const th = (gs() * .62), ld = .5 + .5 * Math.cos(th), r = (.70 + (1.05 - .70) * (1 - ld ** 1.4)) * (.90 - .10 * R() ** 2 * 2) + gs() * .012, q = r * Math.cos(th), p = [-q * sn + gs() * .008, q * cs + gs() * .008, r * Math.sin(th)], hot = R(); knot(p, .006 + .020 * R() ** 2.6, hot > .45 ? PINK : BLUE, .10 + .5 * R() ** 2, [0, 0, 0]); for (let j = 0; j < 5; j++) star(p.map(q => q + gs() * .014), .016 * (R() + .03) ** -.7, R() < .8 ? [.62, .80, 1] : [1, .84, .92], [0, 0, 0]); }
    const mix = (...L) => { const n = L[0].length / 4; for (let i = n - 1; i > 0; i--) { const j = R() * (i + 1) | 0; for (const a of L) for (let k = 0; k < 4; k++) { const x = a[i * 4 + k]; a[i * 4 + k] = a[j * 4 + k]; a[j * 4 + k] = x; } } }; mix(kp, kc, kv); mix(sp, sc, sv);
    const put = (p, c, v, div) => ({ n: p.length / 4, vao: vao([{ data: new Float32Array(p), attrs: [[0, 4, gl.FLOAT, false, 16, 0, div]] }, { data: new Uint8Array(c), attrs: [[1, 4, gl.UNSIGNED_BYTE, true, 4, 0, div]] }, { data: new Float32Array(v), attrs: [[2, 4, gl.FLOAT, false, 16, 0, div]] }]) });
    this.knots = put(kp, kc, kv, 1); this.stars = put(sp, sc, sv, 0);
  }
  // place and attitude in the world. The path is laid out as the film's own camera sees it, so looking around with the mouse does not drag the galaxy along
  pose(f) {
    const c = f.cam, w = V.mul(dirVec(c.az, c.el), -1); let F = w, X = V.norm(V.cross(F, [0, 1, 0])), U = V.cross(X, F); const cl = Math.cos(c.look), sl = Math.sin(c.look), cr = Math.cos(c.roll), sr = Math.sin(c.roll);
    [U, X] = [V.mad(V.mul(U, cr), X, sr), V.mad(V.mul(X, cr), U, -sr)]; [F, U] = [V.mad(V.mul(F, cl), U, sl), V.mad(V.mul(U, cl), F, -sl)];
    const out = v => V.add(V.add(V.mul(X, v[0]), V.mul(U, v[1])), V.mul(F, v[2])), head = t => { const a = PATH[3](t) * DEG, e = PATH[4](t) * DEG; return [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]; };
    const t = f.t, z = Math.exp(PATH[2](t)), s = f.rayU.uShift, rel = out([(PATH[0](t) - s[0]) * z * f.tX, (PATH[1](t) - s[1]) * z * f.tY, z]), h = head(t), dh = V.mul(V.sub(head(t + .05), head(t - .05)), 10), ro = PATH[5](t) * DEG;
    const x = V.mul(h, -1), y0 = V.norm(V.mad([0, 1, 0], x, -x[1])), z0 = V.cross(x, y0), y = V.add(V.mul(y0, Math.cos(ro)), V.mul(z0, Math.sin(ro))), zz = V.cross(x, y);
    return { rel, z, x: out(x), y: out(y), zz: out(zz), bend: [V.dot(dh, y), V.dot(dh, zz)].map(v => v * .055) };
  }
  // the pixels the disc can cover: its rim, a little above and below the plane
  box(f, c, X, Y, Z) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < 64; i++) { const a = (i >> 1) / 16 * Math.PI, d = V.add(V.add(V.add(c, V.mul(X, Math.cos(a) * MAP * 1.03)), V.mul(Y, Math.sin(a) * MAP * 1.03)), V.mul(Z, i & 1 ? .11 : -.11)), z = V.dot(d, f.fwd); if (z < .15) return [0, 0, f.rw, f.rh]; const x = V.dot(d, f.right) / z / f.tX + f.rayU.uShift[0], y = V.dot(d, f.up) / z / f.tY + f.rayU.uShift[1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const px = (v, n) => clamp(Math.round((v * .5 + .5) * n), 0, n), a = px(x0, f.rw) - 2, b = px(y0, f.rh) - 2, w = px(x1, f.rw) + 2 - a, h = px(y1, f.rh) + 2 - b; return w > 4 && h > 4 && x1 > -1 && x0 < 1 && y1 > -1 && y0 < 1 ? [Math.max(a, 0), Math.max(b, 0), w, h] : null;
  }
  draw(f, pipe, galaxy) {
    const t = f.t, k = smooth(JELLY[0], JELLY[0] + 1.6, t) * (1 - smooth(JELLY[1] - 2.4, JELLY[1], t)); if (k <= .002) return;
    if (!this.vol) { this.bake(f); pipe.bindScene(); }
    const P = this.pose(f), M = [...P.x, ...P.y, ...P.zz], rot = mT(M), cam = V.mul(P.rel, -1), sn = Math.sin(TILT), cs = Math.cos(TILT), n = V.add(V.mul(P.x, cs), V.mul(P.y, sn)), e1 = V.add(V.mul(P.x, -sn), V.mul(P.y, cs)), D = V.len(P.rel), T = t - 428;
    const lee = V.dot(cam, n) > 0, px = 1 / D / f.pix;                                      // the tail lies wholly on the lee side of the disc: seen from there it covers it, otherwise the disc covers the tail
    const disc = () => { galaxy.sets.jelly ??= this.set; const b = this.box(f, P.rel, e1, V.cross(n, e1), n); if (!b) return; gl.enable(gl.SCISSOR_TEST); gl.scissor(...b); galaxy.draw({ ...f, q: { ...f.q, sheets: 3 } }, { id: 'jelly', cam, rel: P.rel, dist: D, rot: mT([...e1, ...V.cross(n, e1), ...n]), fade: k }, { ...this.look, dustK: lerp(1.1, 3.2, smooth(.02, .24, Math.abs(V.dot(cam, n)) / D)) }); gl.disable(gl.SCISSOR_TEST); };
    const tail = () => {
      const sh = [0, 2, 4, 6, 8, LEN - X0].map(s => P.bend.map(b => b * s * s / (1 + .1 * s))), lim = (j, g) => g(...sh.map(v => v[j])), lo = [-1, lim(0, Math.min) - 1.12, lim(1, Math.min) - 1.36, 0], hi = [LEN - X0 - .2, lim(0, Math.max) + 1.12, lim(1, Math.max) + 1.36, 0];
      const c = [0, 1, 2].map(i => (lo[i] + hi[i]) / 2), B = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2, r = f.rect(V.add(P.rel, mvec(M, c)), B); if (!r) return;
      pipe.beginLayer(f.q.layer * .84); blend.off(); this.t.use({ ...f.rayU, uRect: r, uCam: cam, uRot: rot, uNoise: f.noise, uVol: this.vol, uLo: lo, uHi: hi, uBend: P.bend, uT: T, uSteps: Math.round(2 + f.q.neb * .55), uK: k, uTex: this.texel, uD: D }); quad(); pipe.endLayer();
    };
    if (lee) { disc(); tail(); } else { tail(); disc(); }
    const Q = v => mvec(rot, v), U = { uRight: Q(f.rayU.uRight), uUp: Q(f.rayU.uUp), uFwd: Q(f.fwd), uShift: f.rayU.uShift, uPix: f.pix, uPx: f.px, uCam: Q(cam), uBend: P.bend, uT: T, uNoise: f.noise }, g = f.q.gpts, few = .35 + .65 * g;
    blend.add(); this.k.use({ ...U, uK: k * .85 }); gl.bindVertexArray(this.knots.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.floor(this.knots.n * few));
    this.s.use({ ...U, uK: k * Math.min(1, px / 200), uRef: 3.2 }); gl.bindVertexArray(this.stars.vao); gl.drawArrays(gl.POINTS, 0, Math.floor(this.stars.n * few));
  }
}
