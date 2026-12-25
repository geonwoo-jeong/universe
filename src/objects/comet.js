// Shoemaker-Levy 9, July 1994. Jupiter tore the comet into some twenty pieces, and two years later they came back and struck
// one after another, just behind the limb on the night side. The planet's spin then carried each black scar round into the light.
// Everything here is a function of the journey's clock. Lengths are in Jupiter radii, places relative to Jupiter's centre.
import { gl, Program, quad, blend } from '../gl.js';
import { COMMON, RECT_VS, RAY, NOISE } from '../glsl.js';
import { V, DEG, clamp, smooth, lerp, mvec } from '../math.js';
import { cameraAt, bodies, dirVec, SUN } from '../journey.js';
import { PRJ } from './fx.js';
// ---- when each piece strikes (journey seconds, here the same as film seconds) and how heavy it is
export const HITS = [[104.70, .55], [105.10, .22], [105.55, .62], [105.95, .26], [106.40, .66], [106.85, .30], [108.40, 1], [109.35, .70], [109.70, .20], [110.10, .84], [110.70, .88],
  [110.95, .18], [111.15, .22], [111.40, .28], [111.60, .24], [111.95, .70], [112.45, .60], [112.80, .26], [113.00, .20], [113.20, .24], [113.60, .64]];
const N = HITS.length, SPIN = .42, FLAT = .9351, LAT = -43 * DEG, FIRST = HITS[0][0], LAST = HITS[N - 1][0];
const hash = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
let F = null, S = null;                                                             // the planet's axes, and where and how each piece comes in
// Each piece strikes where the limb is at that moment, a few degrees behind it. That needs the camera at those moments, so it is worked out once, before the film runs.
function plan(pole) {
  const Z = V.norm(pole), X = V.norm(V.mad([0, 0, 1], Z, -Z[2])), Y = V.cross(Z, X); F = [X, Y, Z];
  S = HITS.map(([t, m], i) => {
    const c = cameraAt(t), J = bodies.jupiter, cam = V.mul(V.sub(V.mad(c.F, dirVec(c.az, c.el), c.D * c.lens), J.pos), 1 / J.R), s = V.mad(cam, Z, (1 / FLAT - 1) * V.dot(cam, Z)), a = V.dot(s, X), b = V.dot(s, Y), l = LAT + (hash(i, 1) - .5) * 3.4 * DEG;
    const edge = Math.atan2(b, a) - Math.acos(clamp((1 - Math.sin(l) * V.dot(s, Z)) / (Math.cos(l) * Math.hypot(a, b)), -1, 1)), phi = edge - (3.5 + 4.5 * m) * DEG, C = dirVec(lerp(c.az, -22 * DEG, .6), -.12), R = V.norm(V.cross(V.mul(C, -1), [0, 1, 0])), U = V.cross(R, V.mul(C, -1));
    return { t, m, i, l, phi, C, R, U, size: .018 + .108 * m, seed: hash(i, 2), life: .85 + 1.05 * m, high: .045 + .160 * m };
  });
}
// where a piece struck, carried along by the spin: a point of the unit sphere before the planet is flattened, and the place itself
const mark = (s, t) => { const a = s.phi + SPIN * (t - s.t), c = Math.cos(s.l); return V.add(V.add(V.mul(F[0], c * Math.cos(a)), V.mul(F[1], c * Math.sin(a))), V.mul(F[2], Math.sin(s.l))); };
const flat = q => V.mad(q, F[2], (FLAT - 1) * V.dot(q, F[2])), upAt = q => V.norm(V.mad(q, F[2], (1 / FLAT - 1) * V.dot(q, F[2])));
// the last hours of a piece: s seconds before it strikes
const fall = (s, x) => V.add(flat(mark(s, s.t)), V.add(V.add(V.mul(s.R, -.085 * x + .012 * x * x), V.mul(s.U, .15 * x + .020 * x * x)), V.mul(s.C, .46 * x + .014 * x * x)));
// ---- for the planet's own shader: scars [place, reach], [age, weight, seed], and the light of the fireballs on the clouds
const NONE = { uScar: new Array(N * 4).fill(0), uAge: new Array(N * 4).fill(0), uHit: new Array(12).fill(0), uMarks: 0 };
export function wounds(f) {
  const t = f.t; if (!S || f.cam.home || t < FIRST || t > 132) return NONE; const scar = [], age = [], hit = [];
  for (const s of S) { const a = t - s.t; if (a < 0) { scar.push(0, 0, 0, 0); age.push(0, 0, 0, 0); continue; } const q = mark(s, t); scar.push(...q, s.size); age.push(a, s.m, s.seed, 0); const k = blaze(s, a); if (k > .01) hit.push([...q, k]); }
  hit.sort((a, b) => b[3] - a[3]); while (hit.length < 3) hit.push([0, 0, 0, 0]); return { uScar: scar, uAge: age, uHit: hit.slice(0, 3).flat(), uMarks: 1 };
}
const blaze = (s, a) => s.m * (5 * Math.exp(-a * 8) + 1.5 * Math.exp(-a * 2.2)) * smooth(0, .03, a);

// ---- the pieces and their tails of dust
const CVS = COMMON + PRJ + `uniform vec4 uP[21],uQ[21];uniform vec3 uT;out vec2 q;out vec4 v,vR; // place, size of the head | light, length of the tail, seed, how much of the head is left (negative once it is behind the planet)
void main(){vec4 P=uP[gl_InstanceID],Q=uQ[gl_InstanceID];if(Q.x<=0.){gl_Position=vec4(9.,9.,9.,1.);return;}vec3 r=P.xyz;float d=length(r);vec3 w=r/d,t=uT-w*dot(uT,w);float fs=length(t);t/=max(fs,1e-3);vec3 n=cross(w,t);
 float h=max(P.w,uPix*d*1.6),W=h*7.,L=Q.y*fs;vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1);float x=mix(-W,L+W,c.x),y=(c.y*2.-1.)*(W+.16*L);q=vec2(x,y)/h;v=vec4(Q.x*sq(P.w/h),L/h,Q.z,(W+.16*L)/h);vR=vec4(r+t*x+n*y,Q.w);gl_Position=prj(vR.xyz);}`;
const CFS = COMMON + NOISE + `in vec2 q;in vec4 v,vR;out vec4 o;uniform float uTime;uniform vec3 uEye,uPole; // the eye as seen from Jupiter, which is made round for the test
void main(){float open=1.;if(vR.w<0.){vec3 rd=normalize(vR.xyz);rd=normalize(rd+uPole*.0694*dot(rd,uPole));float b=dot(uEye,rd);open=smoothstep(.992,1.004,length(uEye-b*rd));if(open<=0.)discard;}
float X=q.x,l=v.y,bend=(v.z-.42)*.9,Y=q.y+bend*sq(max(X,0.))/l*.32,r=length(vec2(X,Y));gW=.02;                 // each tail is swept back a little differently
 vec4 a=nzl(vec3(X*.022-uTime*.05,Y*.10+v.z*7.,v.z*3.),1.);
 float core=(abs(vR.w)-1.)*5.*exp(-r*r*16.)+(abs(vR.w)-1.)*(.62/pow(1.+r*r*3.2,1.35)+.045/(1.+r*r*.5));
 float bx=max(X+1.15,0.),wd=1.02*sqrt(bx)+.060*bx+.04,y=(Y+(a.r-.5)*.16*bx)/wd,st=nzl(vec3(X*.012-uTime*.03,y*.30+v.z*5.,v.z*9.+.3),2.).b*.70+nzl(vec3(X*.034-uTime*.05,y*.95+v.z*2.,v.z*4.),4.).a*.55;
 float tail=exp(-y*y*1.35)*(.42+.95*st*st)*exp(-bx/l*3.0)/(1.+bx*.22)*smoothstep(0.,2.6,bx)*(.52+.36*smoothstep(.25,.8,a.a));
 float e=smoothstep(v.w,v.w*.55,abs(q.y))*smoothstep(7.,4.,-X)*smoothstep(l+7.,l*.6,X);
 vec3 c=vec3(1.,.96,.90)*core+mix(vec3(.94,.92,.88),vec3(.60,.72,.95),smoothstep(0.,l*.5,X))*tail;o=vec4(c*e*v.x*open,1.);}`;

// ---- the plume. Every parcel of it was thrown up at the moment of impact and has been in free flight since, so its place now tells the speed it left with:
// the pattern is looked up in speeds, and rising, arching over and raining back follow by themselves. Lengths in units of the greatest height.
const PFS = COMMON + RAY + NOISE + `out vec4 o;uniform vec3 uSite,uUpN,uAim,uPole;uniform float uH,uX,uSeed,uHeat,uKf;uniform vec4 uBall;uniform int uSteps;
vec3 toS(vec3 p){return p+uPole*(uKf-1.)*dot(p,uPole);}
vec3 ramp(float h){return vec3(1.,.20,.035)*h*.9+vec3(1.,.55,.16)*h*h*2.2+vec3(1.,.86,.66)*h*h*h*h*5.;}
void main(){vec3 rd=ray();vec3 c0=uCam-uBall.xyz;float b=dot(c0,rd),q=b*b-dot(c0,c0)+uBall.w*uBall.w;if(q<=0.)discard;q=sqrt(q);float t0=max(-b-q,0.),t1=-b+q;
 vec3 so=toS(uCam),sd=toS(rd);float A=dot(sd,sd),B=dot(so,sd)/A,D=B*B-(dot(so,so)-1.)/A;if(D>0.&&B<0.)t1=min(t1,-B-sqrt(D));
 float h0=dot(uCam-uSite,uUpN)/uH,hd=dot(rd,uUpN)/uH,ta=(-.05-h0)/hd,tb=(4.*uX*(1.17-uX)-h0)/hd;t0=max(t0,min(ta,tb));t1=min(t1,max(ta,tb));if(t1<=t0)discard;       // only between the clouds and the highest thing thrown up so far
 float ds=(t1-t0)/float(uSteps),T=1.;vec3 L=vec3(0.);float th=.052/(uX*uX+.012);
 for(int i=0;i<uSteps;i++){float t=t0+(float(i)+(ign(gl_FragCoord.xy)-.5)*.8+.5)*ds;vec3 p=(uCam+rd*t-uSite)/uH;float h=dot(p,uUpN);vec3 v=p/(4.*uX)+uUpN*uX;float sp=length(v);if(sp>1.16)continue;vec3 d=v/max(sp,1e-3);gW=uPix*t/uH/(4.*uX);
  float ct=dot(d,uAim);if(ct<.40)continue;vec4 a=nzl(d*.72+uSeed,.72),m=nzl(v*1.5+a.rga*.35+uSeed*3.,1.5);
  float cone=smoothstep(.42,.90,ct+(m.r-.5)*.45),reach=(.52+.62*a.r+.30*(m.b-.5))*mix(.62,1.,cone),s=sp/reach;if(s>1.30)continue;vec4 n=nzl(v*4.1+m.rga*.45+uSeed*5.,4.1);float bil=m.g*.50+n.g*.42+n.b*.22;
  float body=cone*smoothstep(1.02,.62,s+(n.g-.5)*.55)*pow(sat(bil*1.7-.52),1.6),deep=sat(1.15-s)*sat(1.45-bil*1.15);              // billows of soot, and the furnace in the clefts between them
  float ray=pow(sat(nzl(d*2.7+uSeed*2.+sp*.12,3.).b*1.05+(n.a-.5)*.4),5.)*smoothstep(1.16,.80,s)*smoothstep(.30,.75,s)*smoothstep(.40,.62,ct);      // threads of molten rock flung ahead, arching over and falling
  float ground=exp(-max(h,0.)*5.5),heat=uHeat*(.03+1.05*deep*deep*exp(-max(h,0.)*2.6)+.62*ground),k=body*th*ds/uH*46.,al=1.-exp(-k);
  L+=T*(al*ramp(heat)+ramp(uHeat*(.22+.35*n.b+.35*ground))*ray*th*ds/uH*5.);T*=1.-al;if(T<.04)break;}
 o=vec4(L*1.55,T);}`;

export class Comet {
  constructor(star, pole) { this.star = star; this.c = new Program('comet', CVS, CFS); this.p = new Program('plume', RECT_VS, PFS); this.va = gl.createVertexArray(); plan(pole); }
  // called with everything else that is drawn among the bodies
  among(f, add, pipe) {
    const t = f.t, J = bodies.jupiter, cam = V.mul(V.sub(f.pos, J.pos), 1 / J.R), d = V.len(cam) * J.R; if (t < 98 || t > LAST + 2.5 || f.cam.home) return;
    const round = p => V.mad(p, F[2], (1 / FLAT - 1) * V.dot(p, F[2])), eye = round(cam), hidden = p => { const r = V.sub(round(p), eye), l = V.len(r); return l * l > -V.dot(eye, r); };       // farther than the limb
    add(d * .9990, () => this.train(f, cam, eye, hidden));
    const up = S.filter(s => t > s.t && t < s.t + s.life), dry = !up.length && t < FIRST;
    if (up.length || dry) add(d * .9985, () => { pipe.beginLayer(f.q.neb > 12 ? .6 : .42); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.SRC_ALPHA, gl.ZERO, gl.SRC_ALPHA); if (dry) this.plume(f, cam, S[0], .4, true); else for (const s of up) this.plume(f, cam, s, t - s.t); pipe.endLayer(); });      // the first time off the picture, so that nothing is compiled in mid-flight
    for (const s of S) { const a = t - s.t; if (a > -.12 && a < .9) add(d * .5, () => { const q = mark(s, t), h = V.mad(flat(q), upAt(q), .006 + s.high * .30 * smooth(0, .35, a)), k = a < 0 ? .4 * smooth(-.12, 0, a) : 1.3 * Math.exp(-a * 11) + .10 * Math.exp(-a * 4); this.star.glare(f, V.sub(h, cam), { col: [1, .82, .60], k: 1.9 * k * (.15 + s.m ** 1.3), size: .26 + 1.05 * s.m, core: 9000, halo: 1, spike: 0 }); }); }
  }
  train(f, cam, eye, hidden) {
    const t = f.t, P = [], Q = []; let any = false;
    for (const s of S) {                                                              // the head is gone at the moment of impact; the dust behind it hangs there a little longer
      const x = s.t - t, late = clamp(-x / .8), p = fall(s, Math.max(x, 0)), r = V.sub(p, cam), n = V.len(r), k = smooth(98.5, 101.5, t) * smooth(.10, .34, n) * (1 + 1.6 * Math.exp(-Math.abs(x) * 9)) * (1 - late) ** 2; any ||= k > 0;
      P.push(...r, .0065 + .0145 * s.m); Q.push(k * (.45 + .85 * s.m) * 5.2, .20 + .42 * s.m, s.seed, (1 + (x > 0 ? 1 : Math.exp(x * 22))) * (hidden(p) ? -1 : 1));
    }
    if (!any) return; blend.add(); gl.bindVertexArray(this.va); this.c.use({ ...f.rayU, uFwd: f.fwd, uTime: f.time, uNoise: f.noise, uP: P, uQ: Q, uT: V.mul(SUN, -1), uEye: eye, uPole: F[2] }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, N);
  }
  plume(f, cam, s, a, dry) {
    const x = a / s.life, q = mark(s, f.t), site = flat(q), up = upAt(q), back = V.norm(V.sub(fall(s, .4), fall(s, 0))), H = s.high, R = H * Math.min(1.95, .07 + 3.3 * x), mid = V.mad(site, up, H * Math.min(.5, 1.7 * x * (1 - .5 * x))), r = dry ? [2, 2, 2.01, 2.01] : f.rect(V.sub(mid, cam), R); if (!r) return;
    this.p.use({ ...f.rayU, uRect: r, uCam: cam, uNoise: f.noise, uSite: site, uUpN: up, uAim: V.norm(V.mad(up, back, .45)), uPole: F[2], uKf: 1 / FLAT, uH: H, uX: Math.max(x, .02), uSeed: s.seed, uHeat: (2.05 * Math.exp(-x * 2.4) + 1.4 * Math.exp(-x * 16)) * smooth(1, .75, x), uBall: [...mid, R], uSteps: Math.max(9, Math.round(clamp(R / V.dot(V.sub(mid, cam), f.fwd) / f.pix * .22, 14, 32) * Math.sqrt(f.q.neb / 24))) }); quad();
  }
}
