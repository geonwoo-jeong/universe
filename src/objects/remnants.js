// Two dead stars on the way home. The Crab: a star that burst in the year 1054, a cage of torn filaments round a pulsar's cold blue light.
// The Helix: a star like the Sun that let go of its outer layers gently. Both are drawn twice over: a marched volume for the glow, and
// tens of thousands of small stretched wisps of gas, each with its own place in space, for the detail the camera flies through.
import { gl, Program, tex3D, quad, blend, vao, fourfold, squares } from '../gl.js';
import { COMMON, RECT_VS, FULL_VS, RAY, NOISE } from '../glsl.js';
import { PRJ } from './fx.js';
import { V, clamp, smooth, lerp } from '../math.js';
import { stop } from '../descent.js';

const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647, gauss = R => (R() + R() + R() + R() - 2) * .87, ss = smooth, mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

// ---- wisps: soft ellipsoids of gas, exactly projected. Where one points at the eye it is short and bright, as a real thread is.
// aP place, half width / aT half length along the thread, kind (0 gas, 1 cometary knot) / aC light, rank for thinning out
const WVS = COMMON + PRJ + `layout(location=0) in vec4 aP;layout(location=1) in vec4 aT;layout(location=2) in vec4 aC;layout(location=3) in vec2 aX;
uniform vec3 uCam;uniform float uK,uFrac,uGrow,uWide,uDens;uniform vec2 uClose;out vec2 q;out vec4 vC;out vec3 vP;flat out vec4 vI;
void main(){vec3 p=aP.xyz*uGrow,r=p-uCam;float d=length(r),z=dot(r,uFwd);vec2 c=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.;float w=aP.w*uWide,on=smoothstep(uFrac,uFrac*.86,aC.w);
 if(on<=0.||z<w*.5||d<w*2.){gl_Position=vec4(9.,9.,9.,1.);return;}
 vec3 n=r/d,tp=aT.xyz-n*dot(aT.xyz,n);float L=length(aT.xyz),lp=length(tp),px=uPix*d;vec3 D=lp>1e-7?tp/lp:normalize(cross(n,vec3(.3,1.,.2))),S=cross(n,D);
 float W=max(w,px*1.25),H0=sqrt(lp*lp+w*w),H=max(H0,W);vec3 e=D*(c.x*H)+S*(c.y*W);q=c;vP=p+e;
 float k=min(L/H0,3.2)*(w/W)*(H0/H)*on*smoothstep(.30,.10,w/d)*mix(1.,uClose.x,smoothstep(1.2,5.,w/px))*smoothstep(uClose.y,uClose.y*3.6,d);                                              // light is conserved however small it gets; what is about to touch the lens dissolves
 if(k*max(aC.r,max(aC.g,aC.b))<.004*sat(w/px)){gl_Position=vec4(9.,9.,9.,1.);return;}
 vC=vec4(aC.rgb*k*uK,aX.x*k*uDens);vI=vec4(W/px,H/W,aX.y,aT.w);gl_Position=prj(r+e);}`;
const WFS = COMMON + NOISE + `in vec2 q;in vec4 vC;in vec3 vP;flat in vec4 vI;out vec4 o;uniform float uTime,uPix,uFine;uniform vec3 uCam;
void main(){float e=1.-dot(q,q);vec3 c=vC.rgb;
 if(vI.w>.5){ // a knot: the head shines where the star strikes it, the tail is its shadow with a glowing skin
  float A=vI.y,X=(q.x+1.)*A-1.,u=sat(X/(2.*A-2.+1e-3)),Y=q.y+(vI.z-.5)*.7*u*u,sm=1.5/vI.x,bow=X+.42-1.15*Y*Y,ar=abs(Y);
  float hd=exp(-sq(bow/(.13+sm*.55)))*smoothstep(.92,.30,ar)*1.5+exp(-X*X*5.-Y*Y*6.)*(.16+.5*sat(sm)),wd=.42+.30*u;
  float tl=(exp(-sq((ar-wd)/(.12+.16*u+sm*.4)))*.50+exp(-sq(Y/wd)*1.2)*.26)*smoothstep(-.35,.5,bow)*pow(1.-u,1.7)*(.75+.35*sin(u*7.-uTime*2.2+vI.z*40.));
  float lim=smoothstep(1.,.80,abs(Y))*smoothstep(1.,.85,-X);o=vec4(c*hd*lim*mix(vec3(1.),vec3(1.05,1.15,1.05),.5)+c*mix(vec3(1.,.62,.42),vec3(.95,.34,.22),u)*tl*lim*.62,vC.a*(hd*.6+tl*.25)*lim);return;}
 if(e<=0.)discard;e*=e;
 if(vI.x>1.3){gW=uPix*length(vP-uCam);vec4 a=nzl(vP*uFine+vI.z*.02,uFine);e*=mix(1.,3.2*pow(sat(a.b*1.1-.12),2.5),smoothstep(1.3,3.,vI.x));}
 o=vec4(c*e,vC.a*e);}`;
class Wisps {
  constructor() { this.p = new Program('wisps', WVS, WFS); }
  // list: [x,y,z,w, tx,ty,tz,kind, r,g,b,rank, dens,seed] sorted from far to near along `eye` (the direction the camera is in)
  build(list, eye) { const K = 14, make = list => { const n = list.length, k = list.map(s => s[0] * eye[0] + s[1] * eye[1] + s[2] * eye[2]), ix = [...k.keys()].sort((a, b) => k[a] - k[b]), a = new Float32Array(n * K); ix.forEach((i, j) => a.set(list[i], j * K));
      let half = 0; while (half < n && k[ix[half]] < 0) half++; const F = gl.FLOAT, S = K * 4, buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, fourfold(a, K), gl.STATIC_DRAW);
      const v = vao([{ buf, attrs: [[0, 4, F, false, S, 0], [1, 4, F, false, S, 16], [2, 4, F, false, S, 32], [3, 2, F, false, S, 48]] }]);
      return { back: { v, at: 0, n: half }, front: { v, at: half, n: n - half } }; };
    return { all: make(list), few: make(list.filter(s => s[11] < .42)) }; }
  draw(f, part, u) { blend.over(); this.p.use({ uTime: f.time, uPix: f.pix, uNoise: f.noise, uShift: f.rayU.uShift, ...u }); squares(part.v, part.n, part.at); gl.bindVertexArray(null); }
}
// gradient noise on the processor, to lay the threads out with
function noise(seed) {
  const P = new Uint8Array(512), G = [1,1,0,-1,1,0,1,-1,0,-1,-1,0,1,0,1,-1,0,1,1,0,-1,-1,0,-1,0,1,1,0,-1,1,0,1,-1,0,-1,-1,1,1,0,-1,1,0,0,-1,1,0,-1,-1]; let h = seed * 7919 + 13; const R = () => (h = (h * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 256; i++) P[i] = i; for (let i = 255; i > 0; i--) { const j = R() * (i + 1) | 0; [P[i], P[j]] = [P[j], P[i]]; } P.copyWithin(256, 0, 256);
  const g = (i, x, y, z) => { i = (i & 15) * 3; return G[i] * x + G[i + 1] * y + G[i + 2] * z; };
  return (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); x -= X; y -= Y; z -= Z; const u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10), w = z * z * z * (z * (z * 6 - 15) + 10), a = P[X & 255] + (Y & 255), A = P[a & 255] + (Z & 255), B = P[(a + 1) & 255] + (Z & 255), b = P[(X + 1) & 255] + (Y & 255), C = P[b & 255] + (Z & 255), E = P[(b + 1) & 255] + (Z & 255), l = (s, t, k) => s + (t - s) * k;
    return l(l(l(g(P[A], x, y, z), g(P[C], x - 1, y, z), u), l(g(P[B], x, y - 1, z), g(P[E], x - 1, y - 1, z), u), v), l(l(g(P[A + 1], x, y, z - 1), g(P[C + 1], x - 1, y, z - 1), u), l(g(P[B + 1], x, y - 1, z - 1), g(P[E + 1], x - 1, y - 1, z - 1), u), v), w); };
}
// axes of the view a stop was composed for: right, up, towards the camera
const viewOf = (id, k = .5) => { const s = stop(id), D = Math.PI / 180, a = lerp(...s.az, k) * D, e = lerp(...s.el, k) * D, w = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], r = V.norm(V.cross(V.mul(w, -1), [0, 1, 0])); return { r, u: V.cross(r, V.mul(w, -1)), w }; };
const along = (v, x, y, z) => V.norm(V.add(V.add(V.mul(v.r, x), V.mul(v.u, y)), V.mul(v.w, z)));
class Remnant {
  axes(Z, X) { this.Z = Z; this.X = V.norm(V.mad(X, Z, -V.dot(X, Z))); this.Y = V.cross(this.Z, this.X); }
  loc(v) { return [V.dot(this.X, v), V.dot(this.Y, v), V.dot(this.Z, v)]; }
  cam(f, o) { return { uRight: this.loc(f.rayU.uRight), uUp: this.loc(f.rayU.uUp), uFwd: this.loc(f.fwd), uShift: f.rayU.uShift, uPix: f.pix, uCam: this.loc(o.cam), uNoise: f.noise }; }
}

// ==== the Crab ====================================================================================================
const SH = [.74, .70, 1.0];                                                          // the ejecta are an egg, longest along local z
// The pulsar's wind blows bubbles into the wreck, and the gas between them is swept into the seams: the threads are the edges where three bubbles
// of a warped foam meet. The same foam is worked out here (to lay single threads along its seams) and on the card (for the gas around them).
const waves = (seed, sets) => { const R = rng(seed); return sets.flatMap(([n, len, amp]) => Array.from({ length: n }, () => { const z = 2 * R() - 1, a = 6.2832 * R(), s = Math.sqrt(1 - z * z), k = 6.2832 / (len * (.75 + .5 * R())), b = 2 * R() - 1, c = 6.2832 * R(), t = Math.sqrt(1 - b * b), m = amp * 1.5 / Math.sqrt(n); return [k * s * Math.cos(a), k * s * Math.sin(a), k * z, 6.2832 * R(), m * t * Math.cos(c), m * t * Math.sin(c), m * b]; })); };
const WARP = waves(811, [[6, .95, .075], [8, .40, .038], [9, .17, .014]]), LIT = waves(97, [[6, 1.05, .30], [7, .42, .20]]), HUE = waves(1203, [[6, 1.2, .30], [6, .45, .16]]), F1 = v => v.toFixed(4);
const sum3 = (W, q) => { let x = 0, y = 0, z = 0; for (const w of W) { const s = Math.sin(w[0] * q[0] + w[1] * q[1] + w[2] * q[2] + w[3]); x += w[4] * s; y += w[5] * s; z += w[6] * s; } return [x, y, z]; };
const gls = (n, W) => `vec3 ${n}(vec3 q){vec3 r=vec3(0.);` + W.map(w => `r+=vec3(${w.slice(4).map(F1)})*sin(dot(vec3(${w.slice(0, 3).map(F1)}),q)+${F1(w[3])});`).join('') + 'return r;}\n';
const FFS = COMMON + gls('warp', WARP) + gls('lit', LIT) + gls('hue', HUE) + `in vec2 vUv;out vec4 o;uniform float uZ;
float hs(ivec3 c,int n){uint h=uint(c.x+71)*73856093u^uint(c.y+71)*19349663u^uint(c.z+71)*83492791u^uint(n)*2654435761u;h=(h^(h>>15))*2246822519u;h=(h^(h>>13))*3266489917u;return float(h^(h>>16))/4294967296.;}
float seam(vec3 w,float a,int o){ivec3 I=ivec3(floor(w/a));vec3 f=vec3(9.);for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)for(int k=-1;k<2;k++){ivec3 c=I+ivec3(i,j,k);vec3 s=(vec3(c)+.08+.84*vec3(hs(c,o*5+1),hs(c,o*5+2),hs(c,o*5+3)))*a-w;float d=length(s);if(d<f.x)f=vec3(d,f.xy);else if(d<f.y)f=vec3(f.x,d,f.y);else if(d<f.z)f.z=d;}return f.z-f.x;}
void main(){vec3 q=(vec3(vUv,uZ)-.5)*2.5,w=q+warp(q);o=vec4(seam(w,.50,0)*4.,seam(w+warp(q*1.7+3.)*.5,.27,1)*6.,.5+lit(q).x,.5+hue(q).x);}`;
const CFS = COMMON + RAY + NOISE + `out vec4 o;uniform sampler3D uFoam;uniform vec3 uS,uJet;uniform float uK,uT;uniform int uSteps;uniform vec2 uGas;
void main(){vec3 rd=ray(),ro=uCam,a=ro/uS,d=rd/uS;float A=dot(d,d),B=dot(a,d)/A,C=dot(a,a)-1.42,q=B*B-C/A;o=vec4(0.,0.,0.,1.);if(q<=0.)return;q=sqrt(q);float t=max(-B-q,0.),t1=-B+q;if(t1<=t)return;
 float N=float(uSteps),j=ign(gl_FragCoord.xy)-.5,dt=.03,fb=0.,tm=max(-dot(ro,rd),.1);vec3 c=vec3(0.),T=vec3(1.),J=normalize(uJet);
 // electrons circling in the magnetic field: smooth, cold light, brushed into fibres
 for(int k=0;k<3;k++){float z=max(tm+(float(k)-1.)*.26,.02);vec3 p=ro+rd*z;gW=uPix*z*2.;float h=dot(p,J);fb+=nzl((p-J*h)*1.35+J*h*2.6+.3+float(k)*.21-normalize(p)*uT*.012,2.).b*.3333;}fb=.30+2.5*fb*fb;
 for(int i=0;i<uSteps;i++){if(t>t1||T.g<.10)break;vec3 p=ro+rd*t,s=p/uS;float r2=dot(s,s),r=sqrt(r2),core=exp(-r2*5.5);dt=.075;
  vec3 em=mix(vec3(.08,.19,.95),vec3(.44,.70,1.),sat(core*1.1+(fb-.9)*.25))*(core*1.15+.30*smoothstep(1.,.25,r))*fb*.40;
  if(r>.44){vec4 f=textureLod(uFoam,s*.4+.5,0.);float e1=f.r*.25,e2=f.g*.1667;dt=clamp(min(e1,e2*1.4)*.50,.012+.004*min(t,2.),.10)*(.80+1.2*float(i)/N);
   if(min(e1-.080,e2-.046)<dt*.25+.02*smoothstep(1.9,.9,t)){float ji=j*smoothstep(1.9,.9,t)*dt;if(ji!=0.){p+=rd*ji;s=p/uS;r=max(length(s),1e-3);f=textureLod(uFoam,s*.4+.5,0.);e1=f.r*.25;e2=f.g*.1667;}gW=max(uPix*t*2.8,.0015+.016*smoothstep(1.6,.35,t));vec3 u=s/r*(4.4+.5*r)+vec3(1.1,1.9,.7)*r;vec4 l=nzl(u+f.a*.3,5.3);float n=(.565-l.b)*.125,g1=.042+dt*.42,g2=.020+dt*.26;       // the gas is combed towards the middle, the way it hangs
    if(min((e1+n)/g1,(e2+n*.55)/g2)<1.15){float vb=t<2.?mix(nzl(u*3.7+p*5.+l.rga*.40,22.).b,.5,smoothstep(1.3,2.,t)):.5;n+=(.5-vb)*.060;
     float sk=smoothstep(.50,.76,r+(l.r-.5)*.34)*smoothstep(1.15,.93,r+(l.a-.5)*.40),li=smoothstep(.36,.72,f.b);
     float x1=sat(1.-(e1+n)/g1),x2=sat(1.-(e2+n*.55+(l.a-.5)*.03)/g2),fz=l.b*.55+vb*.45,fi=.02+3.6*fz*fz*fz,k1=x1*x1*fi*1.5,k2=x2*x2*.85*fi,nr=smoothstep(.10,.95,t),sv=.22+1.05*smoothstep(.40,.68,l.b*.35+l.a*.25+vb*.40),rho=(k1+k2)*li*sk*nr,hu=f.a+(l.r-.5)*.40;
     float ox=smoothstep(.550,.590,hu+(l.g-.5)*.22);vec3 hot=mix(mix(mix(vec3(1.,.13,.022),vec3(1.,.29,.050),smoothstep(.34,.52,hu)),vec3(1.,.56,.17),smoothstep(.30,.80,k1+k2)*smoothstep(.30,.50,hu)*.8),mix(vec3(.03,.33,.43),vec3(.17,.68,.66),sat(k1+k2)),ox);
     em+=(hot*rho*sv*(1.-.62*ox)+vec3(.04,.34,.40)*(x1*.030+x2*.022)*(1.-.6*ox)*(.2+1.6*vb)*li*sk*nr)*uGas.x;c+=T*em*dt;T*=exp(-rho*dt*uGas.y*(1.-.30*ox)*vec3(.7,1.,1.3));t+=dt;continue;}}}   // ionised skins of oxygen over cores of hydrogen, sulphur in the knots
  c+=T*em*dt;t+=dt;}
 o=vec4(c*uK,dot(T,vec3(.333)));}`;
// the pulsar's wind: rings of light run outwards in the plane of its equator at half the speed of light, two thin jets leave along the axis
const PFS = COMMON + RAY + NOISE + `out vec4 o;uniform vec3 uJet;uniform float uK,uT;
void main(){vec3 rd=ray(),ro=uCam,c=vec3(0.),e1=normalize(cross(uJet,vec3(.31,.2,.93))),e2=cross(uJet,e1);float b=dot(ro,rd),dn=dot(rd,uJet),hn=dot(ro,uJet);vec3 to=normalize(ro);vec2 tc=vec2(dot(to,e1),dot(to,e2));
 for(int j=0;j<3;j++){float h=(float(j)-1.),t=(h*.010-hn)/(abs(dn)<1e-3?1e-3:dn);if(t<=0.)continue;vec3 P=ro+rd*t;vec2 u=vec2(dot(P,e1),dot(P,e2));float r=length(u);if(r>.46||r<1e-4)continue;vec2 di=u/r;float px=uPix*t/max(abs(dn),.2);gW=px;
  float beam=pow(1.+.50*dot(di,tc),2.4),fib=nzl(vec3(di*1.3,r*3.-uT*.5),3.).b;
  for(int k=0;k<7;k++){float y=uT/3.0+float(k)/7.,a=fract(y),id=floor(y)*7.+float(k),R=.030+.35*pow(a,.86);vec4 n=nzl(vec3(di*.34,id*.37),.4);R*=1.+.16*(n.r-.5)+.012*h;float w=.0026+.0075*a+px*.7,x=(r-R)/w;
   float pr=x>0.?exp(-x*x*1.8):exp(x*.42)*.72+exp(-x*x)*.28;c+=mix(vec3(.80,.92,1.),vec3(.35,.60,1.),a)*pr*smoothstep(0.,.07,a)*pow(1.-a,1.5)*(.10+1.9*sq(n.a))*beam*(.45+.9*fib)*(.0026/w*.6+.4)*(j==1?.55:.25);}
  c+=vec3(.42,.66,1.)*exp(-sq((r-.105)/.05))*.055*beam*(.5+fib);}
 float den=max(1.-dn*dn,1e-3),s=(hn-dn*b)/den,t=dn*s-b;if(t>0.){vec3 dv=ro+rd*t-uJet*s;float as=abs(s),l=as/.55;dv-=(e1*sin(as*9.-uT*.7)+e2*cos(as*7.+uT*.5))*as*as*.16;float d=length(dv),w=.0045+.030*as;gW=uPix*t;float n=nzl(vec3(d/w*.16,as*2.6-uT*.55,sign(s)*.3),2.6).b,kn=nzl(vec3(as*1.4-uT*.42,.3,sign(s)*.2),1.4).a;
  c+=vec3(.50,.70,1.)*(exp(-sq(d/w)*1.6)*(.10+1.5*n*n)+exp(-d*d/(w*w*9.))*.10)*(.3+1.5*kn)*smoothstep(.012,.05,as)*pow(sat(1.-l),1.3)*(s>0.?.50:.26)/max(sqrt(den),.4);}
 float q2=dot(ro+b*-rd,ro+b*-rd);if(b<0.)c+=vec3(.60,.78,1.)*.00026/(q2+.0007);
 o=vec4(c*uK,0.);}`;
export class Crab extends Remnant {
  constructor(star, pipe) { super(); this.star = star; this.pipe = pipe; this.w = new Wisps(); this.v = new Program('crab-volume', RECT_VS, CFS); this.r = new Program('crab-pulsar', RECT_VS, PFS); this.b = new Program('crab-foam', FULL_VS, FFS);
    const v = viewOf('crab'); this.axes(along(v, .80, .52, .22), v.w); this.jet = this.loc(along(v, .62, .46, .58)); }
  async init(pace) {
    const N = [1, 2, 3, 4].map(noise), R = rng(4211), out = [], red = [1, .17, .040], ora = [1, .36, .085], gold = [1, .70, .24], teal = [.10, .66, .62], blue = [.18, .50, .95]; let t0 = performance.now(); const breathe = async () => { if (performance.now() - t0 > 6) { await pace(); t0 = performance.now(); } };
    const foam = (a, o) => { const H = (i, j, k, n) => { let h = Math.imul(i + 71, 73856093) ^ Math.imul(j + 71, 19349663) ^ Math.imul(k + 71, 83492791) ^ Math.imul(n, 2654435761); h = Math.imul(h ^ h >>> 15, 2246822519); h = Math.imul(h ^ h >>> 13, 3266489917); return ((h ^ h >>> 16) >>> 0) / 4294967296; }, memo = new Map(), site = (i, j, k) => { const id = (i + 40) * 6561 + (j + 40) * 81 + k + 40; let s = memo.get(id); if (!s) memo.set(id, s = [(i + .08 + .84 * H(i, j, k, o * 5 + 1)) * a, (j + .08 + .84 * H(i, j, k, o * 5 + 2)) * a, (k + .08 + .84 * H(i, j, k, o * 5 + 3)) * a]); return s; };
      const wp = q => { const w = V.add(q, sum3(WARP, q)); return o ? V.mad(w, sum3(WARP, V.add(V.mul(q, 1.7), [3, 3, 3])), .5) : w; };
      return (q, its) => { let A, B, C, w, n1, n2, res = 1; for (let it = 0; it < its; it++) { w = wp(q); const I = Math.floor(w[0] / a), J = Math.floor(w[1] / a), K = Math.floor(w[2] / a); let da = 9, db = 9, dc = 9; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const s = site(I + i, J + j, K + k), d = (s[0] - w[0]) ** 2 + (s[1] - w[1]) ** 2 + (s[2] - w[2]) ** 2; if (d < da) { dc = db; C = B; db = da; B = A; da = d; A = s; } else if (d < db) { dc = db; C = B; db = d; B = s; } else if (d < dc) { dc = d; C = s; } }
          n1 = V.sub(B, A); n2 = V.sub(C, A); const g1 = (db - da) * -.5, g2 = (dc - da) * -.5, a11 = V.dot(n1, n1), a12 = V.dot(n1, n2), a22 = V.dot(n2, n2), D = a11 * a22 - a12 * a12 + 1e-9, x = (g1 * a22 - g2 * a12) / D, y = (g2 * a11 - g1 * a12) / D, dl = V.add(V.mul(n1, -x), V.mul(n2, -y)), l = V.len(dl); res = l; q = V.mad(q, dl, Math.min(1, .5 * a / (l + 1e-6))); }
        const T = V.norm(V.cross(n1, n2)), e = .01, dw = V.sub(V.mul(V.sub(wp(V.mad(q, T, e)), wp(q)), 1 / e), T); return [q, V.norm(V.sub(T, dw)), res]; }; };
    const lit = q => ss(-.14, .22, sum3(LIT, q)[0]), hue = (q, x) => { const a = sum3(HUE, q)[0] + x * .22; let c = mix3(red, ora, ss(-.20, .04, a)); c = mix3(c, gold, .5 * ss(-.08, .06, a) * R()); return mix3(c, teal, .9 * ss(.035, .095, a + .16 * N[1](q[0] * 6, q[1] * 6, q[2] * 6))); };
    const put = (q, T, W, L, c, k, dens) => out.push([q[0] * SH[0], q[1] * SH[1], q[2] * SH[2], W, T[0] * L * SH[0], T[1] * L * SH[1], T[2] * L * SH[2], 0, c[0] * k, c[1] * k, c[2] * k, R(), dens, R()]);
    const on = () => { const z = 2 * R() - 1, a = 6.2832 * R(), s = Math.sqrt(1 - z * z); return [s * Math.cos(a), s * Math.sin(a), z]; };
    // follow one seam from a random place on it, both ways, until it runs into a knot of the foam
    const seam = (F, r0, r1, st, max) => { const e = F(V.mul(on(), lerp(r0, r1, R() ** .7)), 5); if (e[2] > .004) return []; const side = sg => { let q = e[0], T = V.mul(e[1], sg), a = []; for (let i = 0; i < max; i++) { const n = F(V.mad(q, T, st), 2); if (n[2] > .012) break; let t = n[1]; const d = V.dot(t, T); if (d < 0) t = V.mul(t, -1); if (Math.abs(d) < .35 || V.len(V.sub(n[0], q)) < st * .45 || V.len(n[0]) > 1.12 || V.len(n[0]) < r0 * .86) break; q = n[0]; T = t; a.push([q, T]); } return a; }; return [...side(-1).reverse().map(([q, T]) => [q, V.mul(T, -1)]), [e[0], e[1]], ...side(1)]; };
    const strands = async (count, F, r0, r1, st, max, fn) => { for (let i = 0; i < count; i++) { const p = seam(F, r0, r1, st, max); let l = 0; for (let j = 1; j < p.length; j++) l += V.len(V.sub(p[j][0], p[j - 1][0])); if (p.length > 7 && V.len(V.sub(p[p.length - 1][0], p[0][0])) > .74 * l) fn(p); await breathe(); } };
    // a strand wanders within its rope, frays, thins out and lights up again
    const strand = (p, st, off, W, k, tint, tone, drop) => { const x = R() * 50, y = R() * 50, a0 = R() * .35, a1 = 1 - R() * .35, n = p.length, c0 = V.mul(on(), off * (.3 + R())), ph = p.map(([q], i) => { const f = 3.4, g = 11, tw = .75 + .5 * N[3](q[0] * 5, q[1] * 5 + 3, q[2] * 5) + .5 * N[2](q[0] * 9 + x, q[1] * 9, q[2] * 9); return V.add(q, [0, 1, 2].map(j => c0[j] * tw + .030 * N[j](q[0] * f + j * 9, q[1] * f, q[2] * f) + off * .22 * N[j](q[0] * g + y, q[1] * g + x + j * 9, q[2] * g))); });
      for (let i = 1; i < n - 1; i++) { const u = i / (n - 1), q = ph[i], e = ss(a0 - .12, a0 + .10, u) * ss(a1 + .12, a1 - .10, u); if (e <= 0) continue; const d = V.sub(ph[i + 1], ph[i - 1]), l = V.len(d); if (l > .034) continue; const b = N[1](q[0] * 6 + x, q[1] * 6, q[2] * 6), c = N[2](q[0] * 21, q[1] * 21 + y, q[2] * 21), kk = k * e * lit(q) * (.02 + 1.3 * ss(-.15, .40, b)) * (.15 + 1.4 * ss(-.2, .40, c)); if (kk < .012) continue; put(q, V.mul(d, 1 / l), W * (.6 + .9 * ss(-.35, .4, c)), Math.max(st, l * .5) * 1.7, tone || hue(q, tint), kk, clamp(kk * .6, 0, .5));
        if (drop && R() < drop * lit(q)) { let g = q, dir = V.norm(V.add(V.mul(V.norm(q), -1), V.mul(d, gauss(R) * .4 / l))); const len = 8 + 26 * R() ** 2 | 0, kf = kk * (.5 + .6 * R()), h = hue(q, tint + .3), z = R() * 9; for (let j = 0; j < len; j++) { const u = j / len; put(g, dir, W * (.55 + .8 * u * u), .013, mix3(h, gold, .4 * u * u), kf * (.75 - .5 * u + 1.0 * u ** 5) * (u > .94 ? .6 : 1), .3 * kf); const w = 8; dir = V.norm(V.add(dir, V.mul([N[0](g[0] * w + z, g[1] * w, g[2] * w), N[1](g[0] * w, g[1] * w + z, g[2] * w), N[2](g[0] * w, g[1] * w, g[2] * w + z)], .16))); g = V.mad(g, dir, .0078); } } } };
    await strands(420, foam(.50, 0), .66, 1.04, .0105, 60, p => { const m = 3 + 5 * R() | 0; for (let j = 0; j < m; j++) strand(p, .0105, .008 + .024 * R(), .0009 + .0012 * R() ** 2, .18 + .26 * R(), gauss(R) * .5, null, .05); });
    await strands(620, foam(.27, 1), .60, 1.05, .0105, 40, p => { strand(p, .0105, .006 + .008 * R(), .0008 + .0008 * R(), (.08 + .13 * R()), gauss(R), R() < .16 ? mix3(teal, blue, R() * .7) : null, .02); });
    this.n = out.length; const c = this.loc(viewOf('crab').w); this.parts = this.w.build(out, c); await pace();
    const M = 128, t = tex3D(M, M, M, 'rgba8', null, {}), fb = gl.createFramebuffer(); for (let z = 0; z < M; z += 16) { blend.off(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, M, M); this.b.use(); for (let i = z; i < z + 16; i++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t.tex, 0, i); this.b.set({ uZ: (i + .5) / M }); quad(); } await pace(); } gl.deleteFramebuffer(fb); this.foam = t;
  }
  draw(f, o, s) {
    const R = 1 / (o.dist * f.pix), x = s.x, t = s.d, come = smooth(2.5, 7, R), near = come * (1 - smooth(43.42, 44.12, t)); if (!this.parts) return;                  // R: how many pixels the radius covers
    if (come < 1) this.star.glare(f, o.rel, { col: [.80, .82, 1], k: .9 * (1 - come) * Math.min(1, R * .8), size: .012, core: 900, halo: .3 }); if (near <= 0) return;
    const c = this.cam(f, o), frac = clamp(R / 260, .05, 1) * f.q.gpts, w = { ...c, uFrac: frac * 1.17, uGrow: 1 + .010 * x, uWide: (1 / frac) ** .30, uK: 1.05 * near * (1 / frac) ** .45, uDens: 1 * near, uFine: 26, uClose: [.12, .55] };
    const P = frac * 1.17 < .42 ? this.parts.few : this.parts.all; this.w.draw(f, P.back, w);
    const p = f.rect(o.rel, .56); if (p) { blend.add(); this.r.use({ ...c, uRect: p, uJet: this.jet, uK: 1.0 * near, uT: t }); quad(); }
    const r = f.rect(o.rel, 1.16); if (r) { this.pipe.beginLayer(f.q.layer * lerp(.66, .86, smooth(1.5, 2.6, o.dist))); blend.off(); this.v.use({ ...c, uRect: r, uFoam: this.foam, uS: SH, uJet: this.jet, uK: near, uT: t, uGas: [13, 17], uSteps: Math.round(1.2 * f.q.neb * clamp(R / 160, .5, 1)) }); quad(); this.pipe.endLayer(); }
    const fl = 1 + .16 * Math.sin(t * 41) * Math.sin(t * 17.3); this.star.glare(f, o.rel, { col: [.78, .88, 1], k: 7 * near * fl * smooth(.05, .3, o.dist), size: .035 + .05 * smooth(40, 500, R), core: 2600, halo: .5, spike: .5 });
    this.w.draw(f, P.front, w);
  }
}

// ==== the Helix ===================================================================================================
// Units of the main ring's outer radius; local z is the axis one looks down. Two hoops, each tipped its own way, round a cavity of oxygen;
// everything is combed outwards by the light of the white dwarf in the middle.
const NA = V.norm([.17, .05, 1]), NB = V.norm([-.16, .19, 1]), CB = [.035, -.02, 0];
const HFS = COMMON + RAY + NOISE + `out vec4 o;uniform float uK,uT;uniform int uSteps;
const vec3 NA=vec3(${NA.map(F1)}),NB=vec3(${NB.map(F1)}),CB=vec3(${CB.map(F1)});
void main(){vec3 rd=ray(),ro=uCam;o=vec4(0.,0.,0.,1.);float iz=1./(abs(rd.z)<1e-3?1e-3:rd.z),za=(-.30-ro.z)*iz,zb=(.30-ro.z)*iz,b=dot(ro,rd),q=b*b-dot(ro,ro)+1.85*1.85;if(q<=0.)return;q=sqrt(q);float t0=max(max(min(za,zb),-b-q),0.),t1=min(max(za,zb),-b+q);if(t1<=t0)return;
 float N=float(uSteps),dt=(t1-t0)/N,j=ign(gl_FragCoord.xy);vec3 c=vec3(0.);float T=1.;
 for(int i=0;i<uSteps;i++){float t=t0+(float(i)+j)*dt;vec3 p=ro+rd*t;float r=length(p.xy);if(r>1.70)continue;vec2 di=p.xy/max(r,1e-3);float nr=smoothstep(.02,.30,t),hA=dot(p,NA),hB=dot(p-CB,NB);
  float s2=2.*di.x*di.y,c2=di.x*di.x-di.y*di.y,s3=s2*di.x+c2*di.y,c3=c2*di.x-s2*di.y,h1=.031*s2+.032*c2-.015*s3+.026*c3,h2=-.043*s2+.026*c2+.028*s3+.012*c3;                      // the hoops are not round
  float a0=length(p-NA*hA)-h1,b0=length(p-CB-NB*hB)-h2,zA=exp(-sq(hA/.085)),zB=exp(-sq(hB/.080)),hz=exp(-sq(p.z/.13)),en=zA*smoothstep(.24,.12,abs(a0-.62)-.10)+zB*smoothstep(.24,.12,abs(b0-.90)-.08)+hz*(smoothstep(.72,.95,r)+smoothstep(.62,.45,r));if(en<.02)continue;
  gW=uPix*t*1.5;vec4 l=nzl(p*vec3(1.05,1.05,1.5)-vec3(di*uT*.004,0.),1.2),m=nzl(vec3(di*2.3+p.xy*1.9,p.z*4.+r*.9-uT*.012)+l.rga*.22,4.2);
  float w=(l.r-.5)*.34+(m.a-.5)*.14,rA=a0+w,rB=b0+w;
  float A=exp(-sq((rA-.60)/(rA<.60?.070:.13)))*zA,B=exp(-sq((rB-.90)/(rB<.90?.10:.11)))*zB*(.62+.31*di.y+.21*di.x);
  float fz=m.b*.80+l.b*.20,fil=.05+4.2*pow(sat(fz),4.)*smoothstep(.34,.56,l.a*.5+m.r*.5),ar=.84*s2-.54*c2,rho=(A*1.2+B*.85)*fil+hz*smoothstep(.80,1.05,r)*smoothstep(1.62,1.02,r+w*1.2+.10*ar)*(.012+pow(sat(fz*1.12),6.)*1.5)*(.35+1.3*l.a)+hz*exp(-sq((r+w*.6-1.36)/.055))*smoothstep(.2,.9,-.59*di.y+.81*di.x)*fil*.22;      // two hoops, a torn skirt, and an arc thrown off long before
  float re=r+(l.a-.5)*.24+(m.r-.5)*.08;vec3 col=mix(vec3(1.,.54,.17),vec3(1.,.33,.065),smoothstep(.44,.62,re));col=mix(col,vec3(1.,.15,.040),smoothstep(.60,.84,re));col=mix(col,vec3(.62,.045,.030),smoothstep(.90,1.35,re));
  float ca=exp(-pow(r/.50,4.))*exp(-sq(p.z/.17))*(.24+2.6*r*r)*(.35+.85*l.a+.9*(m.b-.45)),lim=exp(-sq((rA-.47)/.070))*exp(-sq(p.z/.15));                                 // the eye: oxygen, clear as water, denser towards its rim
  c+=T*nr*(col*rho*2.7+mix(vec3(.05,.34,.66),vec3(.07,.60,.62),smoothstep(.10,.46,r))*(ca*1.75+lim*.62*(.1+1.6*fz*fz)))*dt;T*=exp(-(rho*1.5+hz*smoothstep(.66,.38,r)*5.)*nr*dt);}   // the eye veils what lies behind it, so that the band of the Milky Way does not grey it
 o=vec4(c*uK,T);}`;
export class Helix extends Remnant {
  constructor(star, pipe) { super(); this.star = star; this.pipe = pipe; this.w = new Wisps(); this.v = new Program('helix-volume', RECT_VS, HFS); const v = viewOf('helix', .8); this.axes(along(v, .30, .20, 1), v.r); }
  async init(pace) {
    const N = [11, 12, 13].map(noise), R = rng(31337), out = [], G = () => gauss(R), tone = r => { let c = mix3([1, .74, .42], [1, .42, .12], ss(.44, .62, r)); c = mix3(c, [1, .17, .05], ss(.60, .84, r)); return mix3(c, [.70, .06, .035], ss(.90, 1.3, r)); };
    const tilt = (n, x, y) => -(n[0] * x + n[1] * y) / n[2], clump = (a, r, z, f) => N[0](Math.cos(a) * f, Math.sin(a) * f, z * 3 + r * f * .8) + .6 * N[1](Math.cos(a) * f * 2.7, Math.sin(a) * f * 2.7, z * 7 + r * f * 1.6), h1 = a => .045 * Math.sin(2 * a + .8) + .030 * Math.sin(3 * a + 2.1) + .018 * Math.sin(5 * a + .3), h2 = a => .050 * Math.sin(2 * a + 2.6) + .030 * Math.sin(3 * a + .4);
    const put = (p, W, L, kind, c, k, dens, wob = .06) => { const d = V.norm(V.add(V.norm(p), [G() * wob, G() * wob, G() * wob])); out.push([...p, W, ...V.mul(d, L), kind, c[0] * k, c[1] * k, c[2] * k, R(), dens, R()]); };
    let t0 = performance.now(); const breathe = async () => { if (performance.now() - t0 > 6) { await pace(); t0 = performance.now(); } };
    // cometary knots: clots of cool gas as wide as our solar system, thousands of them, at the inner edge of the ring
    for (let i = 0, n = 0; n < 7600 && i < 90000; i++) { if (i % 256 === 0) await breathe(); const u = R(), a = 6.2832 * R(), r = (u < .09 ? .20 + .26 * R() ** .6 : u < .66 ? .475 + .20 * R() ** 1.4 + G() * .022 : .60 + .38 * R()) + h1(a) * (u < .09 ? .5 : 1), x = r * Math.cos(a), y = r * Math.sin(a), z = tilt(NA, x, y) * ss(.3, .55, r) + G() * (u < .09 ? .17 : .085); if (R() > .06 + 1.4 * ss(-.14, .46, clump(a, r, z, 3.1))) continue; n++;
      const big = R() ** 5, W = .0021 + .0016 * R() + .0052 * big, L = (.012 + .040 * R() ** 1.5 + .036 * big) * (.8 + .5 * ss(.4, .8, r)), q = V.mad([x, y, z], V.norm([x, y, z]), L - W); put(q, W, L, 1, mix3(tone(r + .04 + G() * .05), [1, .72, .52], .22), (.14 + .72 * R() ** 2.4 + .5 * big) * (u < .09 ? .6 : 1) * (1 - .55 * ss(.62, .95, r)), .35, .035); }
    // the ring itself, combed into threads, and the streamers beyond it
    for (let i = 0, n = 0; n < 13000 && i < 90000; i++) { if (i % 256 === 0) await breathe(); const o = R() < .45, a = 6.2832 * R(), r = o ? .90 + G() * .09 + h2(a) : .60 + Math.abs(G()) * .13 - .03 + h1(a), M = o ? NB : NA, x = r * Math.cos(a) + (o ? CB[0] : 0), y = r * Math.sin(a) + (o ? CB[1] : 0), z = tilt(M, x, y) + G() * .06, k = ss(-.10, .50, clump(a, r, z, 3.6)); if (R() > k) continue; n++; put([x, y, z], .0011 + .0018 * R(), .010 + .034 * R() ** 1.5, 0, tone(r + G() * .05), (.06 + .30 * R() ** 2) * k, .06, .16); }
    for (let i = 0, n = 0; n < 3600 && i < 60000; i++) { if (i % 256 === 0) await breathe(); const a = 6.2832 * R(), k = ss(0, .5, clump(a, .5, 0, 4.4)); if (R() > k) continue; n++; const r = .92 + .58 * R() ** 1.5, x = r * Math.cos(a), y = r * Math.sin(a); put([x, y, tilt(NB, x, y) * .5 + G() * .08], .0012 + .0022 * R(), .03 + .05 * R(), 0, tone(r), (.05 + .13 * R()) * k * (1 - ss(1.0, 1.5, r)), 0, .05); }
    this.n = out.length; this.parts = this.w.build(out, this.loc(viewOf('helix').w)); await pace();
  }
  draw(f, o, s) {
    const R = 1 / (o.dist * f.pix), x = s.x, t = s.d, come = smooth(2.5, 7, R), near = come * (1 - smooth(49.6, 50.95, t)); if (!this.parts) return;                  // near: it thins out as we fly through, instead of being torn away
    if (come < 1) this.star.glare(f, o.rel, { col: [1, .72, .55], k: .8 * (1 - come) * Math.min(1, R * .8), size: .012, core: 900, halo: .3 }); if (near <= 0) return;
    const c = this.cam(f, o), frac = clamp(R / 240, .05, 1) * f.q.gpts, w = { ...c, uFrac: frac * 1.17, uGrow: 1 + .008 * x, uWide: (1 / frac) ** .25, uK: 1.0 * near * (1 / frac) ** .5, uDens: near, uFine: 9, uClose: [1, .03] }, P = frac * 1.17 < .42 ? this.parts.few : this.parts.all;
    this.w.draw(f, P.back, w);
    const r = f.rect(o.rel, 1.86); if (r) { this.pipe.beginLayer(f.q.layer * .86); blend.off(); this.v.use({ ...c, uRect: r, uK: near, uT: t, uSteps: Math.round((4 + f.q.neb * .5) * clamp(R / 160, .6, 1)) }); quad(); this.pipe.endLayer(); }
    this.star.glare(f, o.rel, { col: [.72, .86, 1], k: 6 * near * smooth(.03, .12, o.dist), size: .028 + .045 * smooth(60, 900, R), core: 2600, halo: .45, spike: .5 });
    this.w.draw(f, P.front, w);
  }
}
