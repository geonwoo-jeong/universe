// Uranus lies on its side: the rings stand like a target around the pole that faces us. Pale methane air, a bright polar hood, thin fast clouds, a dark spot.
import { Program, quad, blend } from '../gl.js';
import { V, clamp, smooth, lerp, mmul, mT, mvec, rotZ, DEG } from '../math.js';
import { COMMON, RECT_VS, RAY, NOISE } from '../glsl.js';
import { stop } from '../descent.js';
import { orient, tiltUp, viewDir, dodge, leave } from './atlas.js';
const FS = COMMON + RAY + NOISE + `out vec4 o;uniform mat3 uM;uniform vec3 uSun;uniform float uTime,uE;uniform vec4 uMoon[5];uniform vec3 uTone[5];
const float K=1./.9771;                                                                                       // everything in the frame of the planet (z: its axis), in equatorial radii
vec3 toS(vec3 v){return vec3(v.xy,v.z*K);}
// ---- rings: radius, half-width, how dense, how bright. True radii; widths drawn at least a pixel wide, with the light they really have
float line(float r,float r0,float hw,float w){float a=max(hw,w*.62);return exp(-sq((r-r0)/a))*min(hw/a*1.25,1.);}
vec2 rings(vec2 q,float w){float r=length(q);if(r<1.5||r>2.06)return vec2(0.);float an=atan(q.y,q.x),d=0.;vec2 s=vec2(0.);
 #define R(r0,hw,op,br) {float l=line(r,r0,hw,w)*op;s+=vec2(l,l*br)*(1.-s.x);}
 R(1.6370,.0014,.40,.8) R(1.6525,.0014,.45,.8) R(1.6657,.0012,.38,.8) R(1.7496+.0008*cos(an),.0030,.62,.95) R(1.7865+.0006*cos(an-1.),.0032,.58,.95) R(1.8458,.0014,.50,.8) R(1.8500,.0075,.16,.7) R(1.8634,.0020,.72,1.) R(1.8897,.0026,.62,.95) R(1.8870,.0060,.14,.7)
 float e=cos(an-uTime*.02-.8);R(2.0012-.0079*e,.0062-.0032*e,.96,1.35)                                         // epsilon: eccentric, five times as wide at its far end
 // a breath of dust between them
 float f=smoothstep(1.52,1.60,r)*smoothstep(2.03,1.96,r);gW=w;float u=nzl(vec3(r*9.,.31,.7),9.).r*.6+nzl(vec3(r*31.,.77,.2),31.).a*.5;s+=vec2(.045,.045)*f*smoothstep(.40,.75,u)*(1.-s.x);return s;}
// ---- the air. lon drifts with the wind of its latitude: against the spin at the equator, with it near the poles
float wind(float sl){return -.35+1.6*smoothstep(.15,.85,abs(sl));}
vec3 air(vec3 n,float mu,out float hi){float t=uTime,sl=n.z,la=asin(clamp(sl,-1.,1.)),co=PI*.5-la,w=(wind(sl)*.014+.045)*t,cs=cos(w),sn=sin(w);vec3 p=vec3(cs*n.x+sn*n.y,cs*n.y-sn*n.x,n.z);
 // belts drawn out by the wind, their borders frayed; co instead of z keeps them round the pole as well
 vec4 a=nzl(vec3(p.xy*1.1,co*1.7+.2),1.7),b=nzl(vec3(p.xy*2.3,co*8.)+a.rga*.10+vec3(0.,0.,t*.002),8.),c=nzl(vec3(p.xy*5.,co*27.)+b.rga*.16,27.),d=nzl(vec3(p.xy*13.,co*70.)+c.rga*.25,70.);float l=la+(a.r-.5)*.07+(b.a-.5)*.028;
 float z=.50+.17*sin(l*7.3+.5)+.17*sin(l*13.1+2.)+.12*sin(l*24.7+.7)+.09*sin(l*47.+1.9);z+=(b.r-.5)*.50+(c.a-.5)*.50+(d.r-.5)*.30;
 vec3 col=mix(vec3(.100,.300,.395),vec3(.200,.465,.530),smoothstep(.10,.94,z));
 // the polar hood: haze gathers over the pole that has had forty years of sun, with a bright collar and a clear eye
 float cl=PI*.5-l,hood=smoothstep(.84,.44,cl),eye=smoothstep(.17,.05,cl);col=mix(col,mix(vec3(.270,.505,.555),vec3(.400,.630,.645),smoothstep(.2,.8,z)),hood*(.88-.45*eye));col+=vec3(.050,.066,.062)*exp(-sq((cl-.73)/.045));
 col*=1.-.17*exp(-sq((cl-.27)/.038))-.14*exp(-sq((cl-.47)/.030))+.09*exp(-sq((cl-.36)/.03))-.10*exp(-sq((cl-.61)/.022));
 col=mix(col,vec3(.140,.350,.450),smoothstep(-.35,-1.0,l)*.6);hi=0.;
 // the dark spot, with the bright cloud that rides over its edge
 {float d0=.56,w1=(wind(sin(d0))*.014+.045)*t+1.05;vec3 s=vec3(cos(d0)*cos(w1),cos(d0)*sin(w1),sin(d0)),e=normalize(vec3(-s.y,s.x,0.)),m=cross(s,e),q=n-s;if(dot(n,s)>.5){vec2 g=vec2(dot(q,e)/.150,dot(q,m)/.066);g.y+=(a.a-.5)*.5;float r=length(g)+(b.a-.5)*.5;col*=mix(vec3(1.),vec3(.42,.55,.68),smoothstep(1.20,.35,r));
   hi=exp(-sq((length(g*vec2(.84,1.))-1.30+(b.r-.5)*.5)/.17))*smoothstep(.0,.9,-g.y)*smoothstep(.36,.66,c.a*.7+d.r*.3);}}
 // methane ice: a few bright streaks at the latitudes where the air rises, sheared by the wind
 float v=nzl(vec3(p.xy*2.1,co*15.)+a.rga*.22,15.).b,f=nzl(vec3(p.xy*8.,co*50.)+b.rga*.35-vec3(t*.012,0.,0.),50.).b,on=nzl(vec3(p.xy*1.0,co*2.)+.63,2.).a;
 float lat=exp(-sq((la-.70)/.05))*.75+exp(-sq((la-.42)/.045))*.55+.30*exp(-sq((la-.10)/.04));hi=max(hi,smoothstep(.40,.86,v*.62+f*.50)*smoothstep(.48,.64,on)*lat);
 return col;}
void main(){vec3 rd=uM*ray(),ro=uM*uCam,sun=uM*uSun,so=toS(ro),sd=toS(rd);float a=dot(sd,sd),b=dot(so,sd)/a;vec3 pc=so-b*sd;float q=dot(pc,pc),q1=sqrt(q),bb=-dot(ro,rd),pw=uPix*max(-b,.02);float cov=b<0.?sat((1.-q1)/pw+.5):0.;vec3 col=vec3(0.);float A=0.,tG=1e6;
 const vec3 HZ=vec3(.40,.78,.92);
 if(cov>0.){tG=-b-sqrt(max(1.-q,0.)/a);vec3 P=ro+rd*tG,n=normalize(toS(toS(P)));float mu=max(dot(n,-rd),.02),ms=dot(n,sun);gW=pw/max(mu,.22);float hi,h2;vec3 pn=normalize(toS(P)),c=air(pn,mu,hi);
  // ring shadows: thin dark lines curved over the globe
  float sh=1.;{float t=-P.z/sun.z;if(t>0.){vec3 s=P+sun*t;sh=1.-.62*rings(s.xy,.004).x;}}
  float m0=max(ms,0.),day=smoothstep(-.10,.16,ms),lam=pow(m0,.92)*pow(mu,.22)*1.08;vec3 term=mix(vec3(.55,.78,1.),vec3(1.),smoothstep(0.,.45,ms));
  col=c*lam*term*sh;
  if(hi>.003){float up=0.;air(normalize(pn+sun*.016),mu,up);col=mix(col,vec3(.70,.86,.90)*lam*sh*clamp(1.+.55*(hi-up),.7,1.4),sat(hi*.42));}
  // haze: a clear layer over the clouds that brightens toward the limb, and carries light past the terminator
  float tv=1.-exp(-.070/(mu+.05));col=mix(col,HZ*(.55*m0+.10*day),tv*.62);col+=HZ*.018*smoothstep(-.32,.05,ms)*(1.-m0);
  col+=c*vec3(.5,.75,1.)*.0035*(.4+.6*mu);col*=uE/PI*cov;A=cov;}
 {float h=(q1-1.)/.011;if(b<0.&&h>-1.){float g=(exp(-max(h,0.)*1.5)+.22*exp(-max(h,0.)*.42))*smoothstep(-.30,.35,dot(normalize(pc),sun));col+=HZ*g*uE*.050*(1.-cov);}}
 // the moons, small and grey
 for(int i=0;i<5;i++){vec4 m=uMoon[i];if(m.w<=0.)continue;vec3 oc=ro-m.xyz;float mb=dot(oc,rd);if(mb>0.)continue;float md=length(oc-mb*rd)/m.w,mp=uPix*-mb/m.w;if(md>1.+mp)continue;float mc=sat((1.-md)/mp+.5);if(A>.5&&-mb>tG)continue;
  vec3 n=(oc+rd*(-mb-m.w*sqrt(max(1.-md*md,0.))))/m.w;gW=mp/max(sqrt(max(1.-md*md,.04)),.2);float k=float(i)*.27;vec4 s1=nzl(n*.6+k,.6),s2=nzl(n*1.9+k,1.9),s3=nzl(n*5.3+k,5.3);float e=max(gW,.02);vec3 g=vec3(nzl((n+vec3(e,0,0))*1.9+k,1.9).g-s2.g,nzl((n+vec3(0,e,0))*1.9+k,1.9).g-s2.g,nzl((n+vec3(0,0,e))*1.9+k,1.9).g-s2.g)/e;vec3 B=normalize(n+g*.10);
  float l=max(dot(B,sun),0.)*smoothstep(-.03,.08,dot(n,sun));vec3 al=uTone[i]*(.72+.5*s1.r+.35*(s3.b-.47)-.35*smoothstep(.72,.9,s2.g)+.55*smoothstep(.80,.95,s3.g));col=col*(1.-mc)+al*(l+.004)*uE/PI*mc;A=max(A,mc);}
 // the rings themselves: as dark as coal, so only their thinness makes them beautiful
 {float t=-ro.z/rd.z;if(t>0.){vec3 P=ro+rd*t;float w=uPix*t/max(abs(rd.z),.10);vec2 s=rings(P.xy,w);if(s.x>.001){float bs=dot(P,sun);vec3 c=toS(P)-toS(sun)*(dot(toS(P),toS(sun))/dot(toS(sun),toS(sun)));float lit=bs<0.?smoothstep(.985,1.012,length(c)):1.;float side=sign(ro.z)*sign(sun.z),fw=pow(sat(dot(rd,sun)),5.);
    vec3 rc=vec3(.80,.90,.96)*s.y*uE*(side>0.?.088:.040)*(1.+2.*fw)*(.03+.97*lit);bool front=t<tG||cov<=0.;if(front){col=col*(1.-s.x*.72)+rc;A=A+(1.-A)*s.x*.5;}else{col+=rc*(1.-A);A+=(1.-A)*s.x*.5;}}}}
 o=vec4(col,1.-A);}`;
// Miranda, Ariel, Umbriel, Titania, Oberon: orbit and radius in planet radii, days, albedo
const MOONS = [[5.08, .0093, 1.413, -.42, .1, [.30, .30, .31]], [7.47, .0229, 2.520, .34, 0, [.40, .39, .38]], [10.41, .0231, 4.144, -.20, 0, [.17, .17, .18]], [17.07, .0312, 8.706, .16, 0, [.28, .265, .25]], [22.83, .0301, 13.46, -.36, 0, [.25, .225, .21]]];
export class Uranus {
  constructor(m) { this.p = new Program('uranus', RECT_VS, FS); }
  draw(f, o, s) {
    const x = s.x, k = 25362 / 25559, cam = V.mul(dodge(leave('uranus', o.cam, s.d), f.fwd, 2.25, 3.0), k), S = stop('uranus');
    // the axis almost in the plane of the picture's horizon, 98 degrees from upright, its sunlit pole turned part of the way to us
    const az = S.az[1] + 70, pole = V.norm(viewDir(az, 15)), e = V.norm(V.cross([0, 1, 0], pole)), rot = [...e, ...V.cross(pole, e), ...pole];
    const mo = MOONS.flatMap(([a, r, T, ph, inc]) => { const th = ph + x * .5 / T; return [a * Math.cos(th), a * Math.sin(th), a * Math.sin(inc) * Math.sin(th), r * 1.7]; });
    const R = Math.max(2.06, 1.0), big = V.len(cam) < 200 ? 23.5 : R, r = f.rect(V.mul(cam, -1), Math.min(big, V.len(cam) * .98)); if (!r) return;
    blend.trans(); this.p.use({ ...f.rayU, uRect: r, uCam: cam, uNoise: f.noise, uM: mT(rot), uSun: s.sun, uTime: 10 + x * 4, uE: 9, uMoon: mo, uTone: MOONS.flatMap(m => m[5]) }); quad();
  }
}
