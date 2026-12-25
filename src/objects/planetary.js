// The Solar System from outside, with the years running: planets on their measured orbits, rubble, comets, dust, and the bubble the Sun's wind blows into the gas between the stars.
// Distances are true. Planets are drawn 500 times their size, and where each one stands is chosen for the picture. Units: astronomical units, Sun at the origin.
import { gl, Program, quad, blend } from '../gl.js';
import { COMMON, RECT_VS, RAY, NOISE } from '../glsl.js';
import { V, clamp, smooth, lerp, mT, DEG } from '../math.js';
import { PRJ } from './fx.js';
const AUKM = 1.495979e8, TAU = Math.PI * 2, BIG = 500;
// name, a, e, inclination, node, perihelion, radius km, year, colour, film second at which it passes the camera, on which side (degrees from the camera's own azimuth)
const PLANETS = [
  ['mercury', .3871, .2056, 7.0, 48, 77, 2440, .2408, [.80, .70, .60], 164.3, 26], ['venus', .7233, .0068, 3.39, 77, 131, 6052, .6152, [1, .86, .62], 165.6, -24], ['earth', 1, .0167, 0, 0, 103, 6371, 1, [.42, .66, 1], 166.5, 18], ['mars', 1.5237, .0934, 1.85, 50, 336, 3390, 1.8808, [1, .48, .24], 167.8, -22],
  ['jupiter', 5.2028, .0484, 1.30, 100, 14, 71492, 11.862, [1, .80, .58], 170.6, -17], ['saturn', 9.537, .0539, 2.49, 114, 93, 60268, 29.457, [1, .86, .58], 172.3, 16], ['uranus', 19.19, .0473, .77, 74, 171, 25559, 84.02, [.60, .92, 1], 174.2, -20], ['neptune', 30.07, .0086, 1.77, 132, 45, 24764, 164.8, [.32, .52, 1], 175.6, 22],
  ['pluto', 39.48, .2488, 17.16, 110, 224, 1188, 248, [.95, .82, .70], 177.0, -52],
];
// period years, perihelion AU, film second of perihelion; from where on the picture it comes (degrees), how far its orbit is tipped away from the eye, which way round, how high the eye stands over the plane then.
// The years run so fast here that a comet would be through in a third of a second: these two keep a clock of their own, six times slower
const COMETS = [[210, 1.0, 170.7, 158, 38, 1, 21], [420, 2.7, 173.8, 28, 34, -1, 31]], SLOW = .17;
const KEP = `vec2 kep(float M,float e){float E=M+e*sin(M);for(int i=0;i<4;i++)E-=(E-e*sin(E)-M)/(1.-e*cos(E));return vec2(cos(E)-e,sqrt(1.-e*e)*sin(E));}`;
const OVS = COMMON + PRJ + KEP + `uniform mat3 uOrb;uniform vec3 uCam;uniform vec4 uE;uniform float uW;out vec3 v;
void main(){float u=float(gl_VertexID>>1)/319.,s=float(gl_VertexID&1)*2.-1.,x=u*mix(u,1.,.35)*6.2831853;vec2 a=kep(uE.z-x,uE.y)*uE.x,b=kep(uE.z-x-.004,uE.y)*uE.x;vec3 r=uOrb*vec3(a,0.)-uCam,q=uOrb*vec3(b,0.)-uCam;float d=length(r);vec3 n=normalize(cross(q-r,r)+1e-12);
 float w=uPix*d*uW;v=vec3(x/uE.w,s,smoothstep(.05,.5,d/uE.x));gl_Position=prj(r+n*s*w);}`;
// the whole orbit as a fine line, and a little more light where the planet has just been. Not a tail: those belong to the comets
const OFS = COMMON + `in vec3 v;out vec4 o;uniform vec3 uC;uniform float uK;void main(){float e=exp(-v.y*v.y*4.)-.018;o=vec4(uC*uK*max(e,0.)*(.13+.42*exp(-v.x*2.4))*v.z,1.);}`;
// a comet's two tails, as ribbons turned to the eye: gas torn straight away from the Sun by its wind, in rays (1), and dust pushed out by light alone, slower, so that it lags behind in a wide curve (0)
const CVS = COMMON + PRJ + `uniform vec3 uP,uO,uV;uniform float uL;out vec3 v;flat out int vI;
vec3 way(float s,int i){return uP+uL*(i==1?uO*s-uV*.035*s*s:uO*s*.66-uV*.46*pow(s,1.55));}
void main(){int i=gl_InstanceID;float s=pow(float(gl_VertexID>>1)/71.,1.5),y=float(gl_VertexID&1)*2.-1.;vec3 p=way(s,i),q=way(s+.01,i),n=normalize(cross(q-p,p)+1e-12);n*=sign(dot(n,uV)+1e-9);float w=max(uL*(i==1?.007+.062*s:.008+.200*pow(s,.90)),uPix*length(p)*2.);v=vec3(s,y,uL*(i==1?.007+.062*s:.008+.200*pow(s,.90))/w);vI=i;gl_Position=prj(p+n*y*w);}`;
const CFS = COMMON + NOISE + `in vec3 v;flat in int vI;out vec4 o;uniform float uK,uTime,uSeed;void main(){float s=v.x,y=v.y;gW=max(fwidth(y)*1.5,.002);vec3 c;
 if(vI==1){float a=nzl(vec3(y*.9,s*.35-uTime*.30,uSeed),1.).r,b=nzl(vec3(y*2.3+(a-.5)*.5,s*.55-uTime*.55,uSeed+3.),2.3).b,g=nzl(vec3(y*6.1+(a-.5)*.9,s*.7-uTime*.8,uSeed+5.),6.).a;c=vec3(.24,.48,1.)*exp(-y*y*4.)*smoothstep(1.,.8,abs(y))*(.02+2.7*b*b*b*(.5+a)+3.4*pow(g,4.)+.45*exp(-s*9.))*(1.15*exp(-s*2.2)+.6*exp(-s*30.))*sq(smoothstep(1.,.10,s));}
 else{float a=nzl(vec3(y*.9,s*.25-uTime*.05,uSeed+7.),1.).r;c=vec3(1.,.80,.54)*(y>.42?exp(-sq((y-.42)/.24)):exp(-sq((y-.42)/.62)))*smoothstep(1.,.78,abs(y))*(.45+.9*a*(.4+1.2*nzl(vec3(y*4.3,s*.4,uSeed+9.),4.3).b))*(1.3*exp(-s*2.4)+1.2*exp(-s*22.))*sq(smoothstep(1.,.08,s));}
 o=vec4(c*uK*v.z,1.);}`;
const BVS = COMMON + PRJ + KEP + `uniform mat3 uEcl;uniform vec3 uCam;uniform float uYr,uJup,uK,uPx;uniform int uSort;out vec3 vC;
void main(){float id=float(gl_VertexID);vec3 h=hash33(vec3(id*.731+.2,id*.137+1.9,id*.0131+7.)),g=hash33(vec3(id*.217+4.,id*.519,3.3));float a,e,inc,M;
 if(uSort==0){a=2.06+1.26*pow(h.x,.8);a+=.045*(smoothstep(.06,0.,abs(a-2.50))*sign(a-2.50)+smoothstep(.05,0.,abs(a-2.825))*sign(a-2.825)+smoothstep(.04,0.,abs(a-2.958))*sign(a-2.958));e=.17*h.y;inc=.24*g.x*g.x+.02;M=6.2831853*(h.z+uYr/pow(a,1.5));
  if(h.y>.86){a=5.2+.22*(g.y-.5);e=.06*g.z;inc=.30*g.x;M=uJup+(h.z>.42?1.:-1.)*1.047+(g.y+g.z-1.)*.55;}}                               // the last seventh rides with Jupiter, sixty degrees ahead and behind
 else{a=h.x<.22?39.4+.4*g.y:h.x<.86?42.+5.6*g.y:48.+pow(g.y,2.)*60.;e=h.x<.86?.12*h.y:.25+.35*h.y;inc=(h.x<.6?.07:.42)*g.x;M=6.2831853*(h.z+uYr/pow(a,1.5));}
 vec2 p=kep(M,e)*a;float w=g.z*6.2831853,O=g.y*39.;p=mat2(cos(w),sin(w),-sin(w),cos(w))*p;vec3 q=vec3(p.x,p.y*cos(inc),p.y*sin(inc));q.xy=mat2(cos(O),sin(O),-sin(O),cos(O))*q.xy;vec3 r=uEcl*q-uCam;float d=length(r);
 float mag=pow(g.x+.02,-.55),s=(1.25+.35*mag)*uPx;vC=mix(vec3(1.,.80,.60),vec3(.72,.82,1.),uSort==0?h.y*.5:h.z)*uK*(.25+.30*mag)*smoothstep(.02,.12,d/a);gl_Position=prj(r);if(gl_Position.w<=0.)gl_Position=vec4(9.,9.,9.,1.);gl_PointSize=s*2.2;}`;
const BFS = `in vec3 vC;out vec4 o;void main(){vec2 p=(gl_PointCoord-.5)*2.2;o=vec4(vC*max(exp(-dot(p,p)*3.4)-.02,0.),1.);}`;
// sunlight on dust: a thin lens of it along the plane, brightest where the light comes toward us
const DFS = COMMON + RAY + NOISE + `out vec4 o;uniform vec3 uN;uniform float uK,uD,uYr;uniform int uSteps;
void main(){vec3 rd=ray();float dz=dot(rd,uN),oz=dot(uCam,uN),b=dot(uCam,rd);vec3 c=vec3(0.);float R=uD*1.4,q=dot(uCam,uCam)-R*R,h=b*b-q;if(h>0.){h=sqrt(h);float a=max(-b-h,0.),e=max(-b+h,0.),j=ign(gl_FragCoord.xy);
  for(int i=0;i<uSteps;i++){float x=(float(i)+j)/float(uSteps),s=x*2.-1.,t=clamp(-b,a,e)+(s<0.?-(clamp(-b,a,e)-a):(e-clamp(-b,a,e)))*s*s,dt=max(abs(s)*2.*(s<0.?clamp(-b,a,e)-a:e-clamp(-b,a,e)),uD*.002)*2./float(uSteps);vec3 p=uCam+rd*t;float r=length(p),z=abs(dot(p,uN)),rr=max(r,uD*.012);
   float n=.75+.5*nzl(p/uD*.9+.3,1.).r;c+=mix(vec3(1.,.70,.42),vec3(1.,.90,.74),exp(-r/uD*9.))*pow(rr/uD,-1.35)*exp(-z/(.055*r+uD*.004))*n*(.45+.9*pow(max(dot(normalize(p),rd)*-.5+.5,0.),3.))*dt/uD;}}
 o=vec4(c*uK*.030,0.);}`;      // alpha 0: a layer is laid over the picture by its transparency, and this one only adds light
// the heliosphere: a wind-blown bubble, blunt toward the oncoming gas and drawn out behind
const HFS = COMMON + RAY + NOISE + `out vec4 o;uniform mat3 uAx;uniform float uK,uTime;uniform int uSteps; // uAx[0] toward the nose
void main(){vec3 rd=ray(),C=uAx*vec3(-190.,0.,0.);vec3 ro=uCam-C;float B=430.,b=dot(ro,rd),h=b*b-dot(ro,ro)+B*B;if(h<=0.)discard;h=sqrt(h);float t0=max(-b-h,0.),t1=-b+h;if(t1<=0.)discard;float dt=(t1-t0)/float(uSteps),j=ign(gl_FragCoord.xy);vec3 c=vec3(0.);
 for(int i=0;i<uSteps;i++){float t=t0+(float(i)+j)*dt;vec3 p=(uCam+rd*t)*uAx;float r=length(p),x=p.x,y=length(p.yz);float P=y*y/480.-120.+x;           // the parabola of a wind parting around a blunt nose
  float wide=sqrt(1.+y*y/57600.),e=P/wide,tail=smoothstep(-560.,-120.,x)*smoothstep(330.,170.,y);vec3 fl=vec3(e*.022,p.yz*.0085)+vec3(uTime*.012,0.,0.)+vec3(x*.0012,0.,0.);gW=dt*.0016;vec4 n=nzl(fl,1.),m=nzl(fl*3.1+n.r*.5,3.1);float fil=.05+3.6*pow(m.b*.62+n.b*.48,5.);
  float hp=exp(-sq(e/(7.+dt*.35)))*fil,bow=exp(-sq((e-34.)/(16.+dt*.3)))*smoothstep(-120.,60.,x)*.35*(.5+n.r),sheath=smoothstep(3.,-20.,e)*(.10+.25*m.a*n.a),ts=exp(-sq((r-88.)/(5.+dt*.35)))*.55*(.4+m.a);
  c+=(vec3(.34,.36,1.)*hp*1.25+vec3(.08,.30,.80)*bow*.45+vec3(.30,.14,.62)*sheath*.10+vec3(.80,.36,.42)*ts*.10)*tail*dt;}
 o=vec4(c*uK*.0030,0.);}`;
// small lit globe for the planets that have no close-up of their own here
const GFS = COMMON + RAY + NOISE + `out vec4 o;uniform vec3 uSun,uC;uniform float uE,uBand;void main(){vec3 rd=ray();float b=dot(uCam,rd);vec3 pc=uCam-b*rd;float q=dot(pc,pc),q1=sqrt(q),pw=uPix*max(-b,.02),cov=b<0.?sat((1.-q1)/pw+.5):0.;if(cov<=0.)discard;vec3 N=normalize(uCam+rd*(-b-sqrt(max(1.-q,0.))));gW=pw;
 vec4 n=nzl(vec3(N.x*mix(1.,.25,uBand),N.y*1.2,N.z*mix(1.,.25,uBand))*1.3+uC,1.3);float l=max(dot(N,uSun),0.);o=vec4(uC*(.55+.9*mix(n.b*.7+n.a*.3,n.r,uBand))*(l+.004)*uE*cov,1.-cov);}`;
export class Planetary {
  constructor(m) { Object.assign(this, m); this.o = new Program('orbits', OVS, OFS); this.c = new Program('comet-tails', CVS, CFS); this.b = new Program('rubble', BVS, BFS); this.d = new Program('zodiac', RECT_VS, DFS); this.h = new Program('heliosphere', RECT_VS, HFS); this.g = new Program('globe', RECT_VS, GFS); }
  // ecliptic frame, and where the camera stands over it: set once from the path. path(T) -> camera azimuth in the plane (radians), distance (AU)
  init(n, path) {
    const x = V.norm(V.cross([.3, .1, 1], n)); this.n = n; this.E = [...x, ...V.cross(n, x), ...n]; const X = x, Y = V.cross(n, x);
    const N = 1200, T0 = 157, dT = 30 / N; this.T0 = T0; this.dT = dT; this.yr = new Float64Array(N + 1); for (let i = 0; i < N; i++) this.yr[i + 1] = this.yr[i] + dT * .072 * clamp(path(T0 + (i + .5) * dT)[1], .5, 90) ** 1.5;
    const orb = (i, O, w) => { i *= DEG; O *= DEG; w *= DEG; const c = Math.cos, s = Math.sin, P = [c(O) * c(w) - s(O) * s(w) * c(i), s(O) * c(w) + c(O) * s(w) * c(i), s(w) * s(i)], Q = [-c(O) * s(w) - s(O) * c(w) * c(i), -s(O) * s(w) + c(O) * c(w) * c(i), c(w) * s(i)], W = V.cross(P, Q), up = v => V.add(V.add(V.mul(X, v[0]), V.mul(Y, v[1])), V.mul(n, v[2])); return [...up(P), ...up(Q), ...up(W)]; };
    this.P = PLANETS.map(([id, a, e, i, O, w, R, yr, col, T, side]) => { const m = orb(i, O, w - O), azc = path(T)[0], want = V.add(V.mul(X, Math.cos(azc + side * DEG)), V.mul(Y, Math.sin(azc + side * DEG))), nu = Math.atan2(V.dot(want, m.slice(3, 6)), V.dot(want, m.slice(0, 3))), E = 2 * Math.atan(Math.sqrt((1 - e) / (1 + e)) * Math.tan(nu / 2)); return { id, a, e, m, R, yr, col, M: E - e * Math.sin(E) - TAU * this.years(T) / yr }; });
    this.C = COMETS.map(([yr, q, T, from, tip, turn, el]) => { const a = yr ** (2 / 3), azc = path(T)[0], eye = V.add(V.mul(V.add(V.mul(X, Math.cos(azc)), V.mul(Y, Math.sin(azc))), Math.cos(el * DEG)), V.mul(n, Math.sin(el * DEG))), R = V.norm(V.cross(n, eye)), U = V.cross(eye, R), A = V.add(V.mul(R, Math.cos(from * DEG)), V.mul(U, Math.sin(from * DEG))), S = V.cross(eye, A);
      const P = V.mul(V.norm(V.mad(V.mul(A, Math.cos(.30)), eye, -Math.sin(.30))), -1), Q0 = V.add(V.mul(S, Math.cos(tip * DEG) * turn), V.mul(eye, Math.sin(tip * DEG))), Q = V.norm(V.mad(Q0, P, -V.dot(Q0, P))); return { yr, a, q, e: 1 - q / a, m: [...P, ...Q, ...V.cross(P, Q)], T }; });
  }
  years(T) { const x = clamp((T - this.T0) / this.dT, 0, this.yr.length - 1.001), i = x | 0; return lerp(this.yr[i], this.yr[i + 1], x - i); }
  place(b, M) { let E = M % TAU; if (E > Math.PI) E -= TAU; if (E < -Math.PI) E += TAU; M = E; E = b.e > .8 ? Math.sign(M) * Math.min(Math.PI, Math.cbrt(6 * Math.abs(M))) : M; for (let i = 0; i < 12; i++) E -= (E - b.e * Math.sin(E) - M) / (1 - b.e * Math.cos(E)); return V.add(V.mul(b.m.slice(0, 3), (Math.cos(E) - b.e) * b.a), V.mul(b.m.slice(3, 6), Math.sqrt(1 - b.e * b.e) * Math.sin(E) * b.a)); }
  // cam: camera relative to the Sun in AU, D: its distance
  draw(f, T, cam, add) {
    const D = V.len(cam), Y = this.years(T), dY = Y - this.years(T - .42), px = f.px, common = { ...f.rayU, uTime: f.time, uOcc: [0, 0, 0, 0, 0, 0, 0, 0] }, seen = smooth(.03, .16, D), far = 1 - smooth(260, 900, D);
    const dk = 2.6 * smooth(.05, .5, D) * (1 - smooth(60, 200, D)), hk = smooth(48, 130, D) * (1 - smooth(1500, 9000, D));
    if (dk > .002 || hk > .002) add(1e9, () => { blend.add(); this.pipe.beginLayer(f.q.layer); if (dk > .002) { this.d.use({ ...f.rayU, uRect: [-1, -1, 1, 1], uCam: cam, uNoise: f.noise, uN: this.n, uD: Math.min(D, 45), uK: dk, uYr: Y, uSteps: f.q.neb }); quad(); }
      if (hk > .002) { const nose = this.nose, z = V.norm(V.mad(this.n, nose, -V.dot(this.n, nose))); this.h.use({ ...f.rayU, uRect: [-1, -1, 1, 1], uCam: cam, uNoise: f.noise, uAx: [...nose, ...V.cross(z, nose), ...z], uK: hk, uTime: T, uSteps: Math.round(f.q.neb * 1.5) }); quad(); } this.pipe.endLayer(); });
    if (far > 0) add(1e8, () => { blend.add(); this.b.use({ ...common, uEcl: this.E, uCam: cam, uYr: Y, uPx: px }); const J = this.P[4], jup = J.M + TAU * Y / J.yr + 14 * DEG; gl.bindVertexArray(null);
      const k0 = .85 * smooth(.8, 2.4, D) * (1 - smooth(16, 48, D)), k1 = .60 * smooth(12, 40, D) * (1 - smooth(190, 520, D)); if (k0 > 0) { this.b.set({ uSort: 0, uK: k0, uJup: jup }); gl.drawArrays(gl.POINTS, 0, Math.round(5200 * f.q.stars)); } if (k1 > 0) { this.b.set({ uSort: 1, uK: k1 }); gl.drawArrays(gl.POINTS, 0, Math.round(6500 * f.q.stars)); }
      for (const b of this.P) { const arc = clamp(TAU * dY / b.yr, .02, TAU), M = b.M + TAU * Y / b.yr, k = 1.7 * seen * far * smooth(.004, .05, b.a / D) * (b.id === 'pluto' ? .5 : 1); if (k > .002) { this.o.use({ ...common, uOrb: b.m, uCam: cam, uE: [b.a, b.e, M, arc], uW: 1.25 * px, uC: V.mix(b.col, [1, .9, .75], .25), uK: k }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 640); } } });
    if (far > 0) for (const b of this.P) { const p = this.place(b, b.M + TAU * Y / b.yr), rel = V.sub(p, cam), d = V.len(rel), R = b.R * (1 + (BIG - 1) * smooth(.12, .62, D)) / AUKM, r = R / d / f.pix, sun = V.mul(p, -1 / V.len(p)); if (V.dot(rel, f.fwd) < 0) continue; const fast = 1 - smooth(.5, 1.6, dY / b.yr);
      add(d, () => { if (r > 1.2) { const c = V.mul(rel, -1 / R), o = { cam: c, rel: V.mul(c, -1), dist: V.len(c), R: b.R, E: 7 }, S = f.sun; f.sun = sun; this.globe(f, b, o, T, sun); f.sun = S; }
        this.star.glare(f, rel, { col: b.col, k: seen * far * (.55 * smooth(9, 3, r) + 1.5 * smooth(3, .8, r)) * smooth(.012, .06, b.a / D) * fast, size: .020 + .010 * Math.min(2, r * .2), core: 1500, halo: .5 }); }); }
    // comets: ice boiling off near the Sun. The tails grow as it falls in, always point away from the Sun, so that it leaves tail first, and fade again. Their length goes with the picture: true ones reach a few astronomical units
    if (D > 1.5 && D < 200) for (const [i, c] of this.C.entries()) { const M = TAU * (Y - this.years(c.T)) * SLOW / c.yr, p = this.place(c, M), r = V.len(p), act = smooth(.66, .12, r / D) * smooth(-2.6, -1.6, T - c.T) * smooth(3.4, 2.2, T - c.T); if (act < .01) continue; const p1 = this.place(c, M + 1e-5), rel = V.sub(p, cam), d = V.len(rel); if (d < .3) continue;
      add(d * .999, () => { blend.add(); gl.bindVertexArray(null); this.c.use({ ...common, uNoise: f.noise, uP: rel, uO: V.mul(p, 1 / r), uV: V.norm(V.sub(p1, p)), uL: .38 * D * act, uK: 1.5 * act, uSeed: i * 3.7 }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 144, 2);
        this.star.glare(f, rel, { col: [.70, 1, .86], k: 2.1 * act, size: .030 + .045 * act, core: 1500, halo: .9 }); }); }
  }
  globe(f, b, o, T, sun) {
    const g = this.giants[b.id], spin = a => { const Z = V.norm(V.add(this.n, [.18, 0, .12])), x = V.norm(V.cross([.2, .1, 1], Z)), y = V.cross(Z, x), c = Math.cos(a), s = Math.sin(a); return mT([...V.add(V.mul(x, c), V.mul(y, s)), ...V.add(V.mul(y, c), V.mul(x, -s)), ...Z]); }, r = 1 / o.dist / f.pix;
    if (b.id === 'earth' && this.tex.earth) return this.earth.draw(f, { ...o, E: 9, night: .3, rot: spin(T * 1.4) }, this.tex.earth);
    if (g && this.tex[b.id]) { return g.draw(f, { ...o, E: 8, rate: 2.6, rot: spin(T * 1.1), moons: null, fill: [0, 0, 0, 0, 0, 0, 0, 0], shine: 1 }, this.tex[b.id], this.tex.ring); }
    const q = f.rect(o.rel, 1.05); if (!q) return; blend.trans(); this.g.use({ ...f.rayU, uRect: q, uCam: o.cam, uNoise: f.noise, uSun: sun, uC: b.col, uE: 1.7, uBand: b.id === 'uranus' || b.id === 'venus' ? 1 : 0 }); quad();
  }
}
