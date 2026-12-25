// A neutron star: 24 km across, heavier than the Sun. Its own gravity bends light round it, so more than half of the
// surface is in view at once (Beloborodov 2002). Two beams sweep the sky like a lighthouse.
import { Program, quad, blend } from '../gl.js';
import { COMMON, RECT_VS, RAY, NOISE } from '../glsl.js';
import { smooth, lerp } from '../math.js';
const FS = COMMON + RAY + NOISE + `out vec4 o;uniform vec3 uAxis,uMag;uniform mat3 uRot;uniform float uTime,uK,uSpin,uBeam,uSoft,uDim;uniform sampler2D uBack;uniform vec4 uS;const float U=.34; // Schwarzschild radius / radius
// What lies behind it, thrown out of focus by Pulsar.back(), bent round the star: the light that grazes the limb is turned by some fifty degrees. Outside a ring the sky is pushed away, inside it stands on its head.
vec3 behind(vec3 rd,vec3 pc,float q){float m=.5*U/q,al=(4.*m+11.8*m*m+42.7*m*m*m)*smoothstep(11.,3.2,q);vec3 d=normalize(rd-pc/q*tan(min(al,1.2)));float z=max(dot(d,uFwd),.12);
 vec2 n=vec2(dot(d,uRight)/dot(uRight,uRight),dot(d,uUp)/dot(uUp,uUp))/z+uShift,u=n*.5+.5;u=1.-abs(1.-mod(u,2.));return texture(uBack,clamp(u*uS.xy,uS.zw*.5,uS.xy-uS.zw*.5)).rgb;}
void main(){vec3 rd=ray();float rc=length(uCam),b=dot(uCam,rd);vec3 pc=uCam-b*rd,er=uCam/rc;float q1=length(pc),V=1./sqrt(1.-U),pw=uPix*rc,cov=b<0.?sat((V-q1)/pw+.5):0.;vec3 c=vec3(0.);
 // a million degrees and polished by gravity to a few millimetres: a blue-white glow without a feature, except where the field funnels the wind back onto it.
 // Those two spots are neither alike nor opposite each other: a small round one and a thin crescent, as NICER mapped them on PSR J0030+0451. The equator of the field lets least heat out.
 if(cov>0.){float sa=min(q1/V,.9999),mu=sqrt(1.-sa*sa),cp=1.-(1.-mu)/(1.-U);vec3 N=er*cp+pc/max(q1,1e-4)*sqrt(max(1.-cp*cp,0.));float pn=pw/max(mu,.12);
  float x=dot(N,uMag),heat=sqrt(sqrt(4.*x*x/(1.+3.*x*x)+.02)),limb=.22+.78*pow(mu,.8);
  vec3 e1=normalize(cross(uAxis,uMag)),e2=cross(uMag,e1),B2=normalize(-uMag+.30*e1-.16*e2),C2=normalize(-uMag+.02*e1-.02*e2);
  float d1=length(N-uMag),d2=length(N-B2),d3=length(N-C2),sp=smoothstep(.115+pn,.085-pn,d1)+smoothstep(.40+pn,.365-pn,d2)*smoothstep(.335-pn,.375+pn,d3)*.9,gl=exp(-d1*d1/.045)+.7*exp(-sq((d2-.36)/.13))*smoothstep(.20,.42,d3);
  float hh=mix(.42,1.,pow(heat,3.));c=(mix(vec3(.5,.85,3.1),vec3(4.9,6.3,9.8),hh*limb)*hh*limb+vec3(1.4,1.9,4.2)*gl*(.35+.65*limb)+vec3(22.,26.,36.)*sp*(.45+.55*limb))*cov;}
 // a skin of plasma torn along by the field, thin and never still
 float h=max(q1-V,0.),beam=0.;vec3 pr=uRot*pc,rim=vec3(0.);
 if(h<3.){gW=pw;vec4 n=nzl(pr*.42+vec3(uTime*.05,0.,-uTime*.07),.42),n2=nzl(pr*1.25+(n.rga-.5)*.8-vec3(0.,uTime*.16,0.),1.25);float tb=pow(sat(n.b*.75+n2.b*.65-.30),1.6);
  rim=vec3(.34,.55,1.)*(exp(-h*2.0)*(.16+1.05*tb)*.62+exp(-h*13.)*.55+exp(-h*.75)*.055)*mix(1.,.22,cov);}
 for(int i=0;i<2;i++){vec3 a=uMag*(float(i)*2.-1.);float dn=dot(rd,a),dq=dot(uCam,a),den=max(1.-dn*dn,1e-3),s=(dq-dn*b)/den,t=dn*s-b;if(s<.9||t<0.)continue;vec3 dv=uCam+rd*t-a*s;float d=length(dv),wd=.075+.125*s;vec3 e1=normalize(cross(a,vec3(.2,1.,.3)));float an=atan(dot(dv,cross(a,e1)),dot(dv,e1));gW=uPix*t*1.5;
  float st=nzl(vec3(cos(an)*.25,sin(an)*.25+d/wd*.12,s*.030-uTime*1.4),1.).b,s2=nzl(vec3(cos(an)*.6+d/wd*.2,sin(an)*.6,s*.10-uTime*3.1),1.).a,occl=(q1<V&&t>-b)?1.-cov:1.;beam+=(exp(-sq(d/wd)*2.2)*(.10+1.5*st*st+.7*s2*st)+exp(-sq(d/(wd*.22))*2.)*.55*(.4+1.2*s2))*exp(-s*.030)*smoothstep(.95,1.9,s)*occl/max(sqrt(den),.30)/(1.+s*.055);}
 c+=vec3(.42,.62,1.)*beam*1.35*uBeam;c+=rim;{float g=h/.42;c+=vec3(.62,.80,1.25)*(.62/(1.+g*g)+.5*exp(-h*7.))*smoothstep(7.,1.5,h)*mix(1.,.5,cov);}                 // it blinds: the glare spills over the edge
 // the wind carries the turning field away as a spiral sheet
 float dz=dot(rd,uAxis),tz=-dot(uCam,uAxis)/dz;if(tz>0.){vec3 p=uCam+rd*tz;float r=length(p);vec3 e1=normalize(cross(uAxis,vec3(.31,.2,.93))),e2=cross(uAxis,e1);float ph=atan(dot(p,e2),dot(p,e1)),x=ph-uSpin+r*.62,ft=uPix*tz/max(abs(dz),.03);gW=ft*.12;
  float tx=nzl(vec3(cos(ph)*.36,sin(ph)*.36,r*.085-uTime*.30),1.).b,t2=nzl(vec3(cos(ph)*.9,sin(ph)*.9,r*.21-uTime*.62),2.4).b,wv=smoothstep(3.2,.8,ft*.62),ar=mix(.30,pow(.5+.5*cos(x),7.)+.6*pow(.5+.5*cos(x+PI),7.),wv);
  c+=mix(vec3(.55,.34,1.),vec3(.35,.72,1.),.5+.5*cos(x)*wv)*ar*(.10+1.7*tx*tx*(.4+1.3*t2))*smoothstep(2.2,5.,r)*exp(-r*.045)*.46*smoothstep(.0,.10,abs(dz))*((q1<V&&tz>-b)?1.-cov:1.)*uBeam;}
 float hit=max(abs(dot(er,uMag)),0.);c+=vec3(.72,.84,1.)*(pow(hit,90.)*1.6+pow(hit,900.)*5.)*exp(-q1*.16)*uBeam;                         // a beam crosses the lens
 float se=uSoft*step(b,0.)*smoothstep(11.,10.,q1);o=vec4(c*uK+(se>0.?behind(rd,pc,q1)*(1.-cov)*se*uDim:vec3(0.)),mix(1.,1.-cov,min(uK*4.,1.))*(1.-se));}`;
export class Pulsar {
  constructor() { this.p = new Program('neutron-star', RECT_VS, FS); }
  // The nebula is light-years behind it: while the star is near, all of that goes out of focus and two stops darker
  back(f, star, o) { const x = this.near = smooth(60, 22, o.dist); this.dim = lerp(1, .25, x); star.defocus(f, .015 * x, this.dim); }
  draw(f, pipe, o, { axis, mag, spin, k, beam }) { const A = pipe.levels[0], w = Math.max(1, (pipe.rw + 1) >> 1), h = Math.max(1, (pipe.rh + 1) >> 1); blend.trans(); this.p.use({ ...f.rayU, uBack: A, uS: [w / A.w, h / A.h, 1 / A.w, 1 / A.h], uSoft: smooth(0, .3, this.near), uDim: this.dim, uRect: [-1, -1, 1, 1], uCam: o.cam, uNoise: f.noise, uAxis: axis, uMag: mag, uRot: o.rot, uTime: f.time, uK: k, uSpin: spin, uBeam: beam }); quad(); }
}
// A light echo: one flash travels outward through dust that was always there, and shows it slice by slice.
const EFS = COMMON + RAY + NOISE + `out vec4 o;uniform float uTime,uK,uFront,uWide,uRmax;uniform int uSteps;uniform vec3 uHot,uAft;
float web(float n,float k){return pow(sat(1.-abs(n-.5)*k),2.6);}
void main(){vec3 rd=ray(),ro=uCam;float b=dot(ro,rd),c=dot(ro,ro);vec3 pc=ro-b*rd,L=vec3(0.);float ts=b<0.&&dot(pc,pc)<1.?-b-sqrt(1.-dot(pc,pc)):1e9,n=float(uSteps),T=1.;
 for(int s=0;s<2;s++)for(int i=0;i<uSteps;i++){float k=s==0?float(i):n-1.-float(i),R=uFront-k*uWide;if(R<1.04||R>uRmax)continue;float q=b*b-c+R*R;if(q<=0.)continue;q=sqrt(q);float t=s==0?-b-q:-b+q;if(t<=0.||t>ts)continue;
  vec3 p=ro+rd*t;float cs=abs(dot(p/R,rd)),path=min(1./max(cs,.04),6.)*smoothstep(.0,.55,cs);gW=uPix*t*.16*1.2;vec3 v=p*.115;vec4 w=nzl(v*.5+.3,.5),a=nzl(v+(w.rga-.5)*.5,1.),e=nzl(v*2.7+a.rga*.5,2.7),g=nzl(v*7.7+e.rga*.5,7.7);
  float d=(web(a.r*.7+e.a*.3,6.)*(.2+1.6*e.b)+web(a.a*.6+e.r*.4,7.)*(.15+1.4*g.b)*.8+web(e.r*.6+g.r*.4,7.)*.45+.9*pow(smoothstep(.45,.85,e.b*.55+g.b*.45),2.))*smoothstep(.46,.66,w.a*.6+a.r*.4)*1.5;
  float f=(k<.5?.8:exp(-k*.62))*smoothstep(.0,.8,abs(R-sqrt(c)));L+=T*mix(uHot,uAft,smoothstep(0.,2.6,k))*d*f*path/(1.+R*R*.028);T*=exp(-d*f*.10*path);}
 o=vec4(L*uK*.55,mix(1.,T,min(uK,1.)));}`;
export class Echo {
  constructor() { this.p = new Program('light-echo', RECT_VS, EFS); }
  draw(f, pipe, o, { k, front, wide, rmax, hot, aft }) { if (k <= .002) return; const r = f.rect(o.rel, rmax); if (!r) return; pipe.beginLayer(f.q.layer); blend.off(); this.p.use({ ...f.rayU, uRect: r, uCam: o.cam, uNoise: f.noise, uTime: f.time, uK: k, uFront: front, uWide: wide, uRmax: rmax, uSteps: f.q.neb > 12 ? 6 : 4, uHot: hot, uAft: aft }); quad(); pipe.endLayer(); }
}
