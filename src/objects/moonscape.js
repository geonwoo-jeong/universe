// The Moon from any distance, down to a few dozen kilometres. Large relief is worked out once on the GPU when the film starts, in a map laid along the flight path
// (its equator is the camera's great circle): height, and beside it the height the shadow reaches, so that shadow edges stay sharp however close we come.
// Near the camera that map becomes real ground, a mesh that is fine where the picture is fine and runs on beyond the horizon. Craters below 25 km are placed per pixel.
import { gl, Program, Brush, target, free, bindTarget, quad, vao, blend, mip, tex2D } from '../gl.js';
import { COMMON, RECT_VS, FULL_VS, RAY, NOISE } from '../glsl.js';
import { V, clamp, smooth } from '../math.js';
import { MS } from './voyager.js';
import { smallMap } from './atlas.js';
import { MOON_AXES } from '../descent.js';

// All directions are given along three axes: x towards Earth, y across the flight, z up at the point where Earth stands on the horizon. a: angle along the flight, b: across it
const MAP = `
const float RK=1737.4,A0=-3.,A1=.75,QB=4.,LB=2.53731;                                   // km ; what the map covers
vec2 abOf(vec3 n){return vec2(atan(n.x,n.z),asin(clamp(n.y,-1.,1.)));}
vec2 toUv(vec2 ab){return vec2((ab.x-A0)/(A1-A0),asinh(ab.y*QB)/LB*.5+.5);}
vec2 toAb(vec2 uv){return vec2(mix(A0,A1,uv.x),sinh((uv.y*2.-1.)*LB)/QB);}
vec3 dirOf(vec2 ab){float c=cos(ab.y);return vec3(sin(ab.x)*c,sin(ab.y),cos(ab.x)*c);}
`;
// Craters of one size class on a grid of cells `Cs` km wide; each cell holds at most one. Many small, few large: the number falls with the square of the size. Bowl, sharp raised rim, and
// with age everything softens. d: what is left of the class at this footprint. Returns height; adds slope, shadow and brightness
const SMALL = `
vec2 bowl(float x,float D,float age){                                                    // height in km and its slope over x
 float big=smoothstep(7.,24.,D),dep=min(.170*D,1.7*pow(D*.1,.34))*mix(1.,.42,age),rim=.040*D*mix(1.,.45,big)*mix(1.,.42,age),n=2.+1.1*big;vec2 f,o;
 if(x<1.)f=vec2(-dep+(dep+rim)*pow(x,n),(dep+rim)*n*pow(max(x,1e-3),n-1.));else{float t=max(1.-(x-1.)/.58,0.);f=vec2(rim*t*t,-2.*rim*t/.58);}
 float u=min(x/1.16,1.),q=1.-u*u,e=exp(-sq((x-1.04)/.26))*sq(sat((1.58-x)*4.));o=vec2(-dep*q*q+rim*e,dep*4.*q*u/1.16-rim*e*2.*(x-1.04)/.0676);return mix(f,o,smoothstep(.12,.62,age));}
float craters(vec2 q,float cb,float Cs,float seed,float keep,vec2 s2,float te,float fp,inout vec2 g,inout float sh,inout float al){
 float ca=cos(seed*2.4),sa=sin(seed*2.4);mat2 M=mat2(ca,sa,-sa,ca);vec2 p=M*q/Cs+seed*17.31,b=floor(p);vec3 r=hash33(vec3(b,seed*3.7));float w=fract(r.x*71.3+r.y*37.9);if(fract(w*13.7+r.z*5.1)>.92)return 0.;
 float R1=.312/sqrt(1.+7.*r.z);vec2 d=((p-b-.5-(r.xy-.5)*(1.-3.16*R1))*M)*Cs;d.x*=cb;float Rc=R1*Cs,x=length(d)/Rc;if(x>1.58)return 0.;                   // a crater never leaves its own cell, so one look is enough
 float D=2.*Rc,age=sqrt(w)*.98;vec2 f=bowl(x,D,age);g+=d/max(x*Rc*Rc,1e-6)*f.y*keep;
 if(x<1.){vec2 dn=d/Rc;float ds=dot(dn,s2),L=(-ds+sqrt(max(ds*ds+1.-x*x,0.)))*Rc,rim=bowl(1.,D,age).x,dz=rim-f.x,wd=max(.012*D,fp*te*.8+fp*.15);sh=min(sh,mix(1.,smoothstep(-wd,wd,te*L-dz+wd*.6),keep*smoothstep(1.,.93,x)));}
 float fr=smoothstep(.34,.0,age);al+=fr*keep*(x<1.?.30:.42*exp(-(x-1.)*3.6)*smoothstep(1.58,1.3,x));return f.x*keep;}
`;
const BAKE = COMMON + NOISE + MAP + `in vec2 vUv;out vec4 o;
float N3(vec3 P,int c){return textureLod(uNoise,P,0.)[c];}
void great(vec3 n,float Cs,float seed,float dens,inout float h){                         // the large ones: flat floors, terraced walls, a mountain in the middle
 vec3 P=n*RK/Cs+seed*7.71,b=floor(P);
 for(int i=0;i<27;i++){vec3 c=b+vec3(i%3,(i/3)%3,i/9)-1.,r=hash33(c+seed*13.17),q=hash33(c.zxy+seed*5.31+91.7);if(q.y>dens)continue;vec3 e=(c+.5+(r-.5)*.9-seed*7.71)*Cs;float l=length(e);if(abs(l-RK)>.5*Cs)continue;
  vec3 k=e/l,v=n-k;float Rc=.345*Cs/sqrt(1.+3.*q.x),D=2.*Rc,x=length(v)*RK/Rc;if(x>2.2)continue;float age=pow(q.z,.6);
  vec3 u=v*RK/Rc;float w=N3(u*.23+r*3.,0)-.5,w2=N3(u*.61+q*3.,3)-.5,w3=N3(u*1.7+r*2.,2)-.47;x*=1.+(.42*w+.22*w2)*smoothstep(.15,.7,x);
  float dep=1.04*pow(D,.30)*mix(1.,.42,age),rim=.236*pow(D,.40)*mix(1.05,.38,age),xf=mix(.52,.70,smoothstep(30.,140.,D))*mix(1.,.86,age),f;
  if(x<1.){float s=sat((x-xf)/(1.-xf)+w3*.22*(1.-age)),st=s*3.2+w2*1.6,t=(floor(st)+smoothstep(.0,.62,fract(st)))/3.2;s=mix(s*s*(3.-2.*s),sat(t),.62*(1.-age));f=-dep+(dep+rim)*s;
   float pk=smoothstep(28.,46.,D)*(1.-.5*age);f+=dep*.46*pk*(D<165.?exp(-sq(x/.135)):.55*exp(-sq((x-.42)/.09)))*sat(.75+3.*w2+2.*w3);f+=dep*.10*(w3+w2)*(1.-s);}
  else{float t=max(1.-(x-1.)/1.15,0.);f=rim*t*t*t*(1.+1.5*w3+.8*w2);}
  float in1=smoothstep(1.12,.80,x);h=mix(h,h*mix(.18,.55,age),in1)+f;}}
void main(){vec2 ab=toAb(vUv);vec3 n=dirOf(ab),P=n*RK;
 float h=5.2*(N3(P/1500.+.13,0)-.5)+3.4*(N3(P/560.+.37,3)-.5)+1.5*(N3(P/210.+.71,2)-.47)+.75*(N3(P/92.+.21,0)-.5);
 great(n,900.,5.,.40,h);great(n,480.,1.,.62,h);great(n,242.,2.,.72,h);great(n,121.,3.,.80,h);great(n,62.,4.,.85,h);
 h+=.55*(N3(P/38.+.5,3)-.5)+.22*(N3(P/17.+.1,2)-.47);o=vec4(h,0.,0.,1.);}`;
const SHADOW = COMMON + MAP + `in vec2 vUv;out vec4 o;uniform sampler2D uH;uniform vec3 uSun;
void main(){vec2 ab=toAb(vUv);vec3 n=dirOf(ab);float h=textureLod(uH,vUv,0.).r,c=dot(n,uSun),m=-20.,t=.9/RK,s2=.5*(1.-c*c);
 if(c>-.2)for(int i=0;i<60;i++){float dt=t*.105;vec2 u=toUv(abOf(normalize(n+uSun*t)));m=max(m,textureLod(uH,u,max(log2(dt*RK/1.3),0.)).r-(t*c+t*t*s2)*RK);t+=dt;}else m=30.;
 o=vec4(h,clamp(m,-20.,30.),0.,1.);}`;
// what the ground looks like at n, seen along V: the same for the globe far away and for the land below
const GROUND = COMMON + NOISE + MAP + SMALL + `uniform sampler2D uH,uMap;uniform vec3 uSun,uMX,uMY,uMZ;uniform float uE,uDetail,uTx;                                // uTx: size of a texel of the relief, km
vec3 ground(vec3 n,vec3 V,float fp){                                                     // fp: width of a pixel on the ground, km
 vec2 ab=abOf(n),uv=toUv(ab);float cb=max(cos(ab.y),.05),near=smoothstep(.35,.62,cb);vec3 ta=vec3(cos(ab.x),0.,-sin(ab.x)),tb=cross(n,ta);
 // slope of the map: differences one texel apart, or one pixel where pixels are larger
 vec2 px=vec2(1./4096.,1./2048.)*uTx/1.35;float kx=RK*(A1-A0)*cb,ky=RK*LB*2.*sqrt(1.+sq(ab.y*QB))/QB;float lod=max(log2(fp/uTx),0.);vec2 st=px*exp2(lod)*vec2(1.,1.);
 vec2 hh=textureLod(uH,uv,lod).rg;vec2 g=vec2(textureLod(uH,uv+vec2(st.x,0.),lod).r-textureLod(uH,uv-vec2(st.x,0.),lod).r,textureLod(uH,uv+vec2(0.,st.y),lod).r-textureLod(uH,uv-vec2(0.,st.y),lod).r)/(2.*st*vec2(kx,ky));
 float c0=dot(n,uSun),te=max(c0,.004)/sqrt(max(1.-c0*c0,1e-4));vec2 s2=normalize(vec2(dot(uSun,ta),dot(uSun,tb))+1e-6);
 float sh=1.,al=0.,h=0.;vec2 q=ab*RK,gs=vec2(0.);float Cs=36.;
 for(int i=0;i<9;i++){float keep=smoothstep(.30,.10,fp/Cs)*near;if(keep<=0.||float(i)>=uDetail)break;float e=i<3?.85:1.;h+=craters(q,cb,Cs,float(i)+1.,keep*e,s2,te,fp,gs,sh,al);Cs*=.5;}
 // rolling, trodden ground between them
 vec3 P=n*RK;gW=fp;vec4 n1=nzl(P/27.,1./27.),n2=nzl(P.yzx/6.1+.3,1./6.1),n3=nzl(P.zxy/1.37+.6,1./1.37),n4=nzl(P/.33+.2,1./.33);
 gs+=(vec2(n1.r,n1.a)-.5)*.34+(vec2(n2.r,n2.a)-.5)*.40+(vec2(n3.r,n3.a)-.5)*.46+(vec2(n4.r,n4.a)-.5)*.42;
 vec2 G=g+gs;vec3 N=normalize(n-ta*G.x-tb*G.y);
 float w=.030+fp*.16*max(te,.10),d=hh.x+max(h,0.)-hh.y,li=smoothstep(-w,w,d+w*.35);li*=sh;
 vec3 wn=n.x*uMX+n.y*uMY+n.z*uMZ;
 float lon=atan(wn.x,wn.z)/(2.*PI)+.5,lat=acos(clamp(wn.y,-1.,1.))/PI,ml=max(log2(fp/2.67),mix(3.6,0.,smoothstep(1.2,6.,fp)));vec3 a=textureLod(uMap,vec2(lon,lat),ml).rgb;
 float m0=dot(N,uSun),mv=max(dot(N,V),.045),k=max(m0,0.)/(max(m0,0.)+mv)*li;             // the Moon has no limb darkening: dust throws light back
 float ph=dot(V,uSun);k*=.80+.55*sat(ph)*sat(ph);
 a*=(1.+al*1.15)*(1.+(n1.a-.5)*.42+(n2.r-.5)*.30+(n3.a-.5)*.22);a=mix(vec3(dot(a,vec3(.3,.5,.2))),a,mix(.35,.75,smoothstep(.4,3.,fp)));
 return a*uE*(k*vec3(1.,.985,.955)+.0010+.0045*sat(c0+.1)*(1.-li));}
`;
const FAR = GROUND + RAY + `out vec4 o;
void main(){vec3 rd=ray();float b=dot(uCam,rd);vec3 pc=uCam-b*rd;float q=dot(pc,pc),q1=sqrt(q),pw=uPix*max(-b,.02),cov=b<0.?sat((1.-q1)/pw+.5):0.;if(cov<=0.)discard;
 float t=-b-sqrt(max(1.-q,0.));vec3 n=normalize(uCam+rd*t);o=vec4(ground(n,-rd,uPix*t*RK/pow(max(dot(n,-rd),.05),.6))*cov,1.-cov);}`;
const LVS = COMMON + MAP + SMALL + `layout(location=0) in float aT;layout(location=1) in float aT1;uniform sampler2D uH;uniform vec3 uN,uE1,uE2,uR,uU,uF;uniform vec2 uT,uSh,uNF,uPhi;uniform float uAlt,uCols,uStep;out vec3 vN,vP;
void main(){float th=(gl_VertexID&1)==0?aT:aT1,f=mix(uPhi.x,uPhi.y,float(gl_VertexID>>1)/uCols),s=sin(th),c=cos(th);vec3 T=cos(f)*uE1+sin(f)*uE2,n=c*uN+s*T;vec2 ab=abOf(n),uv=toUv(ab);
 float dk=max((aT1-aT),s*(uPhi.y-uPhi.x)/uCols)*RK,h=textureLod(uH,uv,max(log2(dk/1.5),0.)).r;float cb=max(cos(ab.y),.05),near=smoothstep(.35,.62,cb);vec2 g=vec2(0.);float x0=1.,x1=0.,Cs=36.;
 for(int i=0;i<3;i++){float keep=smoothstep(.30,.10,dk*.8/Cs)*near;if(keep>0.)h+=craters(ab*RK,cb,Cs,float(i)+1.,keep*.85,vec2(1.,0.),1.,1.,g,x0,x1);Cs*=.5;}
 h/=RK;vec3 e=uN*(h*c-uAlt-2.*sq(sin(th*.5)))+T*((1.+h)*s);vN=n;vP=e;float z=dot(e,uF);gl_Position=vec4(dot(e,uR)/uT.x+uSh.x*z,dot(e,uU)/uT.y+uSh.y*z,((uNF.y+uNF.x)*z-2.*uNF.x*uNF.y)/(uNF.y-uNF.x),z);}`;
const LFS = GROUND + `in vec3 vN,vP;out vec4 o;uniform float uPix;void main(){vec3 n=normalize(vN);float d=length(vP);vec3 V=-vP/d;o=vec4(ground(n,V,uPix*d*RK/pow(max(dot(n,V),.05),.6)),1.);}`;
const DIM = `out vec4 o;uniform float uK;void main(){o=vec4(0.,0.,0.,uK);}`;

export class Moonscape {
  constructor(pipe, map) {
    Object.assign(this, { pipe, map }); MS.init();
    this.pb = new Program('moon-relief', FULL_VS, BAKE); this.ps = new Program('moon-shadow', FULL_VS, SHADOW); this.pf = new Program('moon-far', RECT_VS, FAR); this.pl = new Program('moon-land', LVS, LFS); this.pd = new Program('dim', FULL_VS, DIM);
  }
  async init(pace) {
    this.rows = new Float32Array(1025); this.rb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.rb); gl.bufferData(gl.ARRAY_BUFFER, this.rows, gl.DYNAMIC_DRAW);
    this.va = vao([{ buf: this.rb, attrs: [[0, 1, gl.FLOAT, false, 4, 0, 1], [1, 1, gl.FLOAT, false, 4, 4, 1]] }]);
  }
  // done in bands, so that no single frame of the title waits for it
  async bake(noise, sun, size, pace) {
    const w = size, h = size / 2, A = target(w, h, 'rg16f', { mips: true }), B = target(w, h, 'rg16f', { mips: true }), S = this.loc(sun), px = new Float32Array(4);
    const band = async (t, p, u) => { const part = (x, y, a, b) => { gl.enable(gl.SCISSOR_TEST); bindTarget(t); gl.scissor(x, y, a, b); blend.off(); Program.cur = null; p.use(u); quad(); gl.disable(gl.SCISSOR_TEST); }; const took = s => { part(w / 2, h / 2, s, s); const a = performance.now(); gl.readPixels(w / 2, h / 2, 1, 1, gl.RGBA, gl.FLOAT, px); return performance.now() - a; }; let cost = 1e9;
      took(8); await pace(); for (let i = 0; i < 2; i++) { const idle = took(8); cost = Math.min(cost, Math.max(took(64) - idle, .1) * w * h / 4096 * .7); await pace(); } const brush = new Brush(cost);          // how long it will take, from a small piece, less what asking costs
      for (let y = 0, s; y < h; y += s) { s = Math.min(h - y, Math.ceil(h * brush.share(pace.ms?.() ?? 14, pace.hurry?.() ? 1 : 1 / 16))); brush.stroke(s / h, () => part(0, y, w, s)); await pace(); } brush.end(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); mip(t); Program.cur = null; await pace(); };
    await band(A, this.pb, { uNoise: noise }); await band(B, this.ps, { uH: A, uSun: S }); free(A); while (pace.shown?.()) await pace(); free(this.H); this.H = B;
  }
  async load(pace) { const H = await smallMap('moon', pace); if (this.H) free(H); else this.H = H; }
  loc(v) { return MOON_AXES.map(a => V.dot(v, a)); }
  dim(f, k) { if (k >= .999) return; blend.trans(); this.pd.use({ uK: k }); quad(); }
  draw(f, o, s) {
    if (!this.H) return; const px = 1 / o.dist / f.pix; if (px < .3) return; const A = MOON_AXES, cam = this.loc(o.cam), k = this.E * Math.min(1, (px - .3) * 2), U = { uNoise: f.noise, uH: this.H, uMap: this.map, uSun: this.loc(s.sun), uMX: this.ax(0), uMY: this.ax(1), uMZ: this.ax(2), uTx: 1.35 * 4096 / this.H.w, uE: k, uDetail: f.q.neb > 20 ? 9 : f.q.neb > 12 ? 8 : 6, uPix: f.pix };
    const loc = v => this.loc(v), R = loc(f.right), Up = loc(f.up), F = loc(f.fwd);
    if (px < 160) { const r = f.rect(o.rel, 1.02); if (!r) return; blend.trans(); this.pf.use({ ...U, uRect: r, uCam: cam, uRight: V.mul(R, f.tX), uUp: V.mul(Up, f.tY), uFwd: F, uShift: f.rayU.uShift }); quad(); return; }
    // which part of the ground is in the picture: angle from the point below the camera (th), direction seen from there (phi)
    const N = V.norm(cam), alt = o.dist - 1, E1 = V.norm(V.mad(Math.abs(V.dot(F, N)) < .98 ? F : Up, N, -V.dot(Math.abs(V.dot(F, N)) < .98 ? F : Up, N))), E2 = V.cross(N, E1), hor = Math.asin(Math.min(1, 1 / (1 + alt))), sh = f.rayU.uShift; let p0 = 9, f0 = 9, f1 = -9, any = false;
    for (let i = 0; i <= 12; i++) for (let j = 0; j <= 8; j++) { const x = i / 6 - 1, y = j / 4 - 1, v = V.norm(V.add(F, V.add(V.mul(R, (x - sh[0]) * f.tX), V.mul(Up, (y - sh[1]) * f.tY)))), p = Math.acos(clamp(-V.dot(v, N), -1, 1)); if (p > hor + .12) continue; any = true; p0 = Math.min(p0, p); const a = Math.atan2(V.dot(v, E2), V.dot(v, E1)); f0 = Math.min(f0, a); f1 = Math.max(f1, a); }
    if (!any) return; const all = p0 < .30 || f1 - f0 > 2.6; if (all) { f0 = -Math.PI; f1 = Math.PI; p0 = 0; } else { f0 -= .03 + .02 * (f1 - f0); f1 += .03 + .02 * (f1 - f0); p0 = Math.max(0, p0 - .05); }
    const HI = f.q.neb > 20 ? [480, 480] : f.q.neb > 12 ? [384, 352] : [256, 224], thOf = p => Math.asin(clamp((1 + alt) * Math.sin(p), 0, 1)) - p, t0 = all ? 0 : thOf(Math.min(p0, hor)) * .86, t1 = Math.min(Math.acos(1 / (1 + alt)) + .105, 1.75);
    const M = 400, acc = new Float64Array(M + 1), psi = t => Math.atan2(Math.sin(t), 1 + alt - Math.cos(t)), pp = 2.4 * f.pix, cap = 1737.4 / 1.25; for (let i = 0; i < M; i++) { const a = t0 + (t1 - t0) * i / M, b = t0 + (t1 - t0) * (i + 1) / M; acc[i + 1] = acc[i] + Math.max(Math.abs(psi(b) - psi(a)) / pp, (b - a) * cap); }
    const n = HI[1], tot = acc[M]; for (let i = 0, j = 0; i <= n; i++) { const w = tot * i / n; while (j < M - 1 && acc[j + 1] < w) j++; this.rows[i] = t0 + (t1 - t0) * (j + clamp((w - acc[j]) / (acc[j + 1] - acc[j] || 1))) / M; }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.rb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.rows, 0, n + 1);
    const near = Math.max(alt * .35, .001), far = Math.sqrt((1 + alt) ** 2 - 1) + .5;
    MS.begin(this.pipe); this.pl.use({ ...U, uN: N, uE1: E1, uE2: E2, uR: R, uU: Up, uF: F, uT: [f.tX, f.tY], uSh: sh, uNF: [near, far], uPhi: [f0, f1], uAlt: alt, uCols: HI[0] }); gl.bindVertexArray(this.va); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2 * (HI[0] + 1), n); MS.end(this.pipe);
  }
  // our three axes as seen from the real map, whose zero meridian faces Earth
  ax(i) { this.mx ??= (() => { const Z = V.norm([MOON_AXES[0][0], 0, MOON_AXES[0][2]]), X = V.cross([0, 1, 0], Z); return MOON_AXES.map(a => [V.dot(a, X), a[1], V.dot(a, Z)]); })(); return this.mx[i]; }
  E = 2.5;
}
