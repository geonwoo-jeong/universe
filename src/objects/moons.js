// Small worlds: Jupiter's moons, and the planet of Proxima. Procedural surfaces after what the probes and the models show.
import { Program, quad, blend } from '../gl.js';
import { COMMON, RECT_VS, RAY, NOISE } from '../glsl.js';
import { V, DEG, spline } from '../math.js';
import { bodies, dirVec, SUN } from '../journey.js';
const FS = COMMON + RAY + NOISE + `out vec4 o;uniform vec3 uSun,uSunC;uniform mat3 uRot;uniform float uTime,uE,uAir;uniform int uKind;uniform vec4 uShadow,uJet[2];uniform vec3 uAirC;
void main(){vec3 rd=ray();float b=dot(uCam,rd);vec3 pc=uCam-b*rd;float q=dot(pc,pc),q1=sqrt(q),pw=uPix*max(-b,.02),cov=b<0.?sat((1.-q1)/pw+.5):0.;vec3 col=vec3(0.);
 if(cov>0.){vec3 N=normalize(uCam+rd*(-b-sqrt(max(1.-q,0.)))),p=uRot*N;float mu=max(dot(N,-rd),.02);gW=pw/max(mu,.2);
  vec4 a=nzl(p*.8+.2,.8),c=nzl(p*2.6+a.rga*.3,2.6),d=nzl(p*8.3+c.rga*.4,8.3),e=nzl(p*27.+d.rga*.5,27.);vec3 al;float h=c.b*.5+d.b*.3+e.b*.2,glow=0.;
  if(uKind==0){ // Io: sulphur plains and frost, black lava lakes with a fresh edge of fire, red rings of fallout, dark poles
   al=mix(vec3(.60,.36,.075),vec3(.74,.60,.23),smoothstep(.36,.62,a.r*.55+d.a*.30+e.a*.15));al=mix(al,vec3(.76,.71,.56),smoothstep(.52,.66,a.a*.55+c.a*.30+d.r*.15)*.85);al=mix(al,vec3(.40,.17,.045),smoothstep(.47,.66,c.r*.50+a.b*.20+d.r*.15+e.b*.15)*.75);al=mix(al,vec3(.26,.13,.055),smoothstep(.60,.95,abs(p.z)+(c.a-.5)*.5+(d.a-.5)*.3)*.85);
   for(int i=0;i<22;i++){vec3 g=hash33(vec3(float(i)*3.7+1.,float(i)*1.3,7.))*2.-1.;g.z*=.75;g=normalize(g);float r=length(p-g)+(d.a-.5)*.10+(e.r-.5)*.05,R=.022+.085*pow(hash11(float(i)*7.3),3.),k=smoothstep(R,R*.72,r);if(i<3)al=mix(al,vec3(.50,.10,.03),exp(-sq((r-.30)/.075))*(.25+.75*d.b));al=mix(al,vec3(.70,.34,.08),smoothstep(R*2.6,R,r)*.55);al=mix(al,vec3(.030,.022,.020),k*.95);glow=max(glow,k*smoothstep(R*.42,R*.72,r)*smoothstep(.50,.72,e.b)*step(9.,float(i)));}}
  else if(uKind==1){ // Europa: a shell of ice, cracked again and again by the tides; what wells up in the cracks is brown
   al=mix(vec3(.60,.60,.585),vec3(.50,.37,.25),smoothstep(.44,.66,a.a*.60+d.r*.40)*.70);al=mix(al,vec3(.33,.20,.12),smoothstep(.50,.68,c.a*.55+e.r*.45)*smoothstep(.42,.60,a.r)*.75);float cr=0.;
   for(int i=0;i<20;i++){float fi=float(i);vec3 g=normalize(hash33(vec3(fi*2.9+4.,fi*.71+2.,fi*5.3))*2.-1.);float off=(hash11(fi*3.1+.4)-.5)*.9,x=abs(dot(p,g)-off+(c.r-.5)*.085+(d.a-.5)*.022),wd=mix(.0065,.021,sq(hash11(fi*9.7))),on=smoothstep(.36,.50,nzl(p*.9+fi*.37,.9).a),aa=min(1.,wd/max(gW,1e-4));x/=max(wd,gW);cr=max(cr,(exp(-x*x)-.45*exp(-x*x*9.)*step(gW,wd*.35))*on*aa*(.55+.45*hash11(fi*1.7)));}
   float fine=smoothstep(.58,.80,d.b)*.40+smoothstep(.60,.82,e.b)*.30*smoothstep(.012,.003,gW);al=mix(al,vec3(.20,.080,.040),sat(cr*.95+fine));}
  else if(uKind==2){al=mix(vec3(.30,.27,.24),vec3(.58,.55,.50),smoothstep(.42,.60,a.r*.5+c.a*.5));al*=.75+.6*d.b;al=mix(al,vec3(.9),smoothstep(.16,.08,d.g)*.6);}  // Ganymede
  else{ // a world that never turns: an ocean kept open under its red sun, ice everywhere else
   float ss=dot(N,uSun);float sh=smoothstep(.45,.75,ss+(c.r-.5)*.5);al=mix(vec3(.62,.66,.72)*(.7+.6*d.b),vec3(.045,.10,.12),sh);float cl=smoothstep(.46,.72,nzl(p*1.7+vec3(uTime*.006,0.,0.)+a.rga*.5,1.7).b*.5+d.a*.5+.10*ss);al=mix(al,vec3(.9),cl*.85);}
  vec3 dh=vec3(nzl((p+vec3(.004,0.,0.))*8.3,8.3).b-nzl(p*8.3,8.3).b,nzl((p+vec3(0.,.004,0.))*8.3,8.3).b-nzl(p*8.3,8.3).b,nzl((p+vec3(0.,0.,.004))*8.3,8.3).b-nzl(p*8.3,8.3).b);vec3 B=normalize(N-transpose(uRot)*dh*(uKind==3?2.:uKind==1?2.:uKind==0?1.5:7.)*smoothstep(.01,.002,gW));
  float m0=dot(N,uSun),l=max(mix(m0,dot(B,uSun),.8),0.)*smoothstep(-.02,.06,m0);if(uKind<3)l=mix(l,l/(l+mu)*1.35,uKind<2?.5:1.);
  if(uShadow.w>0.){vec3 w=uShadow.xyz;float a0=dot(w,uSun);if(a0>0.)l*=smoothstep(.97,1.03,length(w-uSun*a0)/uShadow.w);}
  col=al*uSunC*l*uE/PI+al*uSunC*uE*.0025+vec3(1.,.34,.06)*glow*2.2;
  if(uAir>0.)col+=uAirC*uSunC*pow(1.-mu,3.)*smoothstep(-.25,.4,m0)*uE*.16*uAir;col*=cov;}
 if(uAir>0.&&b<0.){float h=(q1-1.)/.02;col+=uAirC*uSunC*exp(-max(h,0.)*1.1)*smoothstep(-.3,.35,dot(normalize(pc),uSun))*uE*.10*uAir*(1.-cov);}
 if(uKind==0&&b<0.&&q1<1.42){ // two volcanoes caught on the limb: umbrellas of gas and dust, three hundred kilometres high
  vec3 dl=normalize(pc);for(int i=0;i<2;i++){vec4 g=uJet[i];if(g.w<=0.)continue;float x=dot(pc,normalize(cross(g.xyz,rd))),y=dot(pc,g.xyz)-1.+x*x*.5,H=g.w,W=H*1.05;if(y<-.03||dot(pc,g.xyz)<0.)continue;
   float u=x/W,top=1.-u*u,en=y/H,fan=atan(x,y+.06*H),rays=nzl(vec3(fan*.55+float(i)*.37,length(vec2(x,y))/H*.16-uTime*.05,.3+float(i)*.4),2.).b,n=nzl(vec3(x,y,0.)/H*.5+vec3(0.,-uTime*.07,float(i)),2.).r;
   float dome=exp(-sq((en-top)/(.15+.12*abs(u))))*smoothstep(1.32,1.02,abs(u))+.42*smoothstep(top+.05,top-.45,en)*smoothstep(1.15,.7,abs(u)),stem=exp(-sq(x/(.10*H+.22*max(y,0.))))*exp(-max(en,0.)*1.1);
   float lit=.10+.90*smoothstep(-.35,.30,dot(normalize(pc),uSun)+en*.10);col+=((dome*(.25+1.3*rays*rays)*(.5+n)+stem*.7)*mix(vec3(.62,.74,1.),vec3(1.,.80,.55),smoothstep(.5,0.,en)*.6)*lit*uE*.16+vec3(1.,.30,.05)*stem*exp(-max(en,0.)*7.)*.8)*smoothstep(-.02,.02,y)*(1.-cov);}}
 o=vec4(col,1.-cov);}`;
const NOJET = [0, 0, 0, 0, 0, 0, 0, 0];
// ---- On the way in the camera crosses the paths of two moons: [film second, x, y on the picture, distance in Jupiter radii]. Later they are only points on their orbits.
const lane = K => { const t = K.map(k => k[0]), s = [1, 2, 3].map(i => spline(t, K.map(k => k[i]))); return x => x < t[0] || x > t[t.length - 1] ? null : s.map(g => g(x)); };
const PASS = [ // kind, radius, course, turn
  { kind: 1, r: .0218, at: lane([[96.9, -1.45, .06, .44], [97.8, -.84, .15, .37], [99.1, -.14, .27, .315], [100.3, .38, .36, .295], [101.2, .82, .41, .285], [102.2, 1.50, .45, .28]]), pole: [.10, 1, .30], from: 2.1, rate: .16 },
  { kind: 0, r: .0255, at: lane([[99.9, -1.5, -.10, .31], [100.8, -.86, .02, .27], [102, -.10, .16, .245], [103, .50, .25, .25], [104.4, 1.55, .36, .27]]), pole: [-.16, 1, -.10], from: .6, rate: .22, jets: 1 }];
export function passing(f) {
  if (f.cam.home) return []; const c = f.cam, dir = dirVec(c.az, c.el), eye = V.mad(c.F, dir, c.D * c.lens), fwd = V.mul(dir, -1), right = V.norm(V.cross(fwd, [0, 1, 0])), up = V.cross(right, fwd), RJ = bodies.jupiter.R;
  return PASS.flatMap(m => { const p = m.at(f.t); if (!p) return []; const [x, y, z] = p, pos = V.add(eye, V.mul(V.add(V.mul(fwd, z), V.add(V.mul(right, (x - f.rayU.uShift[0]) * f.tX * z), V.mul(up, (y - f.rayU.uShift[1]) * f.tY * z))), RJ)), Z = V.norm(m.pole), a = m.from + m.rate * (f.t - 100), X = V.norm(V.cross([0, 0, 1], Z)), Y = V.cross(Z, X), c = Math.cos(a), s = Math.sin(a), A = V.add(V.mul(X, c), V.mul(Y, s)), B = V.cross(Z, A);
    const jet = (u, v, h) => [...V.norm(V.add(V.mul(right, u), V.mul(up, v))), h]; return [{ pos, R: m.r * RJ, kind: m.kind, rot: [A[0], B[0], Z[0], A[1], B[1], Z[1], A[2], B[2], Z[2]], jets: m.jets ? [...jet(-.80, .60, .20), ...jet(-.93, -.38, .11)] : NOJET }]; });
}
// The shadows of Io and Europa cross the clouds from the edge of night to the far limb: [first second, seconds, latitude, radius]
const SHADE = [[101.4, 4.6, 9, .0255], [105.6, 6.2, 17, .0218], [111.6, 5.0, 6, .0255]];
export function shadows(t, pole) {
  if (t < 90 || t > 131) return null; const Z = V.norm(pole), X = V.norm(V.mad([0, 0, 1], Z, -Z[2])), Y = V.cross(Z, X), out = [];
  for (const [a, n, lat, r] of SHADE) { const u = (t - a) / n; if (u < 0 || u > 1) continue; const az = (-34 + 176 * u) * DEG, l = lat * DEG, q = V.add(V.mul(V.add(V.mul(X, Math.cos(az)), V.mul(Y, Math.sin(az))), Math.cos(l)), V.mul(Z, Math.sin(l) * .935)); out.push(...V.mad(q, SUN, 5), r); }
  while (out.length < 12) out.push(0); return out.slice(0, 12);
}
export class Moons {
  constructor() { this.p = new Program('small-world', RECT_VS, FS); }
  draw(f, o, { kind, E = 10, sun = f.sun, sunC = [1, 1, 1], shadow = [0, 0, 0, 0], jets = NOJET, air = 0, airC = [.5, .7, 1] }) {
    const r = f.rect(o.rel, kind === 0 ? 1.42 : 1.08); if (!r) return; blend.trans();
    this.p.use({ ...f.rayU, uRect: r, uCam: o.cam, uNoise: f.noise, uRot: o.rot, uTime: f.time, uSun: sun, uSunC: sunC, uKind: kind, uE: E, uShadow: shadow, uJet: jets, uAir: air, uAirC: airC }); quad();
  }
}
