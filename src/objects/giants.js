// Gas and ice giants. Spacecraft maps are advected by zonal winds and curl noise with
// two-phase flow mapping, so the atmospheres shear and churn without ever drifting apart.
import { Program, quad, blend } from '../gl.js';
import { COMMON, RECT_VS, RAY, NOISE } from '../glsl.js';
import { wounds } from './comet.js';
const FS = COMMON + RAY + NOISE + `out vec4 o;
uniform sampler2D uMap,uRing;uniform mat3 uRot;uniform vec3 uSun,uHaze,uTint;uniform float uTime,uE,uK,uFlow,uDetail,uSpinT;uniform vec4 uFill[2],uMoon[3];uniform float uShine,uRate;
vec3 toS(vec3 v){vec3 z=vec3(uRot[0].z,uRot[1].z,uRot[2].z);return v+z*(uK-1.)*dot(v,z);}
vec2 wd(vec2 d){d.x-=floor(d.x+.5);return d;}
vec3 mapS(vec2 uv,vec2 dx,vec2 dy){return textureGrad(uMap,uv,dx,dy).rgb;}
#ifdef JUPITER
uniform vec4 uScar[21],uAge[21],uHit[3];uniform float uMarks; // where a comet struck: place and reach, age and weight and seed | the fireballs that light the clouds now
vec3 ember(float h){return vec3(1.,.17,.03)*h+vec3(1.,.50,.14)*h*h*2.+vec3(1.,.85,.62)*h*h*h*h*4.;}
// what an impact leaves in the clouds: a black heart, a ring running outward, and a ragged crescent where the debris came down
vec4 scars(vec3 n,vec3 z){float clear=1.;vec3 glow=vec3(0.);
 for(int i=0;i<21;i++){vec4 s=uScar[i];if(s.w<=0.)continue;vec3 d=n-s.xyz;float rr=dot(d,d)/(s.w*s.w);if(rr>5.)continue;vec4 g=uAge[i];float a=g.x;
  vec3 e=normalize(cross(z,s.xyz)),m=cross(s.xyz,e);vec2 p=vec2(dot(d,e),dot(d,m))/s.w;p.x+=p.y*.055*a;float big=smoothstep(.36,.55,g.y);
  vec4 w=nzl(n*7.+g.z*5.,7.),v=nzl(n*23.+w.rga*.3,23.);p+=(w.ra-.5)*(.20+.06*a)+(v.ra-.5)*.13;float r=length(p);vec2 u=p/max(r,1e-3);
  float ray=nzl(vec3(u*1.7,g.z*9.+r*.16),7.).b,on=smoothstep(0.,.22,a);
  float heart=smoothstep(mix(.95,.60,big),.20,r+(v.b-.5)*.32)*on;
  float ro=.70*(1.-exp(-a*1.7)),ring=exp(-sq((r-ro)/.12))*.45*big*on*sat(1.9*w.b-.45*w.g);
  float veil=smoothstep(1.10,.20,r)*(.56+.9*(w.r-.5))*on;
  float ca=dot(u,vec2(-.52,-.85)),arc=smoothstep(-.05,.70,ca+(w.r-.5)*.8),band=smoothstep(.78,1.16,r+(v.r-.5)*.22)*smoothstep(2.05,1.15,r+(ray-.5)*.60+(v.b-.5)*.40);
  float moon=arc*band*(.72+.62*ray)*big*smoothstep(.45,1.5,a);
  clear*=(1.-.97*heart)*(1.-ring)*(1.-sat(veil))*(1.-.93*sat(moon));
  float hc=heart*exp(-a*.95)*1.15*(.35+1.2*v.b),rain=arc*band*big*(.15+1.5*ray*v.b)*exp(-sq((a-1.15)/.55))*.75;glow+=ember(hc+ring*exp(-a*1.6)*.9)*2.6+ember(rain)*1.5;}
 return vec4(glow,1.-clear);}
#endif
float jets(float lat){
#if defined(JUPITER)
 return sin(lat*21.+.6)*exp(-lat*lat*1.2)+.9*exp(-sq(lat/.13));
#elif defined(SATURN)
 return 1.6*exp(-sq(lat/.35))+.35*sin(lat*16.);
#else
 return 1.2-2.4*exp(-sq(lat/.6));
#endif
}
#ifdef SATURN
const float RI=1.1821,RO=2.3419;                       // map extent in equatorial radii (fit to the C, B, A and Cassini edges)
vec4 ringTex(float r,float w){float u=(r-RI)/(RO-RI);if(u<0.||u>1.)return vec4(0.);float lod=log2(max(w/(RO-RI)*4096.,1.));
 vec4 c=textureLod(uRing,vec2(u,.5),lod);float d=smoothstep(.012,.0,w);
 float ow=gW;gW=w;float g=(nzl(vec3(r*23.,.31,.7),23.).r-.5)*.5+(nzl(vec3(r*91.,.77,.2),91.).a-.5)*.45;float cr=1.-smoothstep(1.500,1.535,r),cd=smoothstep(1.930,1.952,r)*smoothstep(2.032,2.012,r);
 c.rgb=dot(c.rgb,vec3(.35,.55,.10))*mix(mix(vec3(1.075,.990,.915),vec3(1.035,.988,.950),smoothstep(1.95,2.03,r)),vec3(1.10,1.,.86),max(cr,cd*.8));      // where there is little ice the map has no colour of its own, only noise: green and violet. So it gives the brightness, and the hue follows the radius
 c.a=sat(c.a*(1.+g*d*.75)*(1.-.25*cr));c.rgb*=1.+g*d*.28;gW=ow;return c;}
#endif
void main(){
 vec3 rd=ray(),ro=uCam;vec3 z=vec3(uRot[0].z,uRot[1].z,uRot[2].z);
 vec3 so=toS(ro),sd=toS(rd);float a=dot(sd,sd),b=dot(so,sd)/a;vec3 pc=so-b*sd;float q=dot(pc,pc),q1=sqrt(q);
 float cov=b<0.?sat((1.-q1)/(uPix*max(-b,.02))+.5):0.;
 float tG=-b-sqrt(max(1.-q,0.)/a);vec3 ps=so+sd*tG,pn=normalize(ps);vec3 N=normalize(toS(pn)),P=ro+rd*tG;
 vec3 np=uRot*pn;float lat=asin(clamp(np.z,-1.,1.));
 vec2 uv=vec2(atan(np.y,np.x)/(2.*PI)+.5+uSpinT,acos(clamp(np.z,-1.,1.))/PI);
 vec2 dx=wd(dFdx(uv)),dy=wd(dFdy(uv));float lm=max(length(dx),length(dy));if(lm>.03){dx*=.03/lm;dy*=.03/lm;}
 vec3 col=vec3(0.);float alpha=0.;
 float mus=dot(N,uSun),mu=max(dot(N,-rd),0.);
 gW=uPix*max(-b,.02)/max(mu,.2);
 if(cov>0.){
  // two-phase advection
  vec3 q3=np*vec3(1.,1.,2.6);float e=.012;
  float s0=nzl(q3*2.3,6.).r,s1=nzl(q3*2.3+vec3(0,0,e*6.),6.).r;float t0=nzl(q3*6.1,15.9).a,t1=nzl(q3*6.1+vec3(0,0,e*3.),15.9).a;vec3 ea=normalize(vec3(-np.y,np.x,1e-4));
  float s2=nzl(q3*2.3+ea*e*6.,6.).r,t2=nzl(q3*6.1+ea*e*3.,15.9).a;
  vec2 vel=vec2(jets(lat)*1.1+(s1-s0)*9.+(t1-t0)*7.,((s2-s0)*9.+(t2-t0)*7.)*.55)*uFlow;
  float cl=max(cos(lat),.12);vel.x/=cl;
#ifdef JUPITER
  vec2 g=vec2(wd(uv-vec2(.3745,0.)).x,uv.y-.6085)/vec2(.034,.041);float gr=dot(g,g);
#endif
  float ph=uTime*.045*uRate;vec3 c=vec3(0.);
  for(int i=0;i<2;i++){float f=fract(ph+float(i)*.5),w=1.-abs(2.*f-1.);vec2 off=vel*(f-.5);
#ifdef JUPITER
   if(gr<1.6){float an=(f-.5)*2.6*smoothstep(1.6,.25,gr);float ca=cos(an),sa=sin(an);vec2 gg=mat2(ca,sa,-sa,ca)*g;off=mix(off,(gg-g)*vec2(.034,.041),smoothstep(1.6,1.,gr));}
#endif
   c+=mapS(uv-off,dx,dy)*w;}
  vec3 dt=np*vec3(5.,5.,19.);vec4 d1=nzl(dt+vec3(vel.xy*3.,0.),19.),d2=nzl(dt*3.7+d1.rga*.25,70.);
  float det=((d1.r-.5)*.6+(d2.a-.5)*.8)*uDetail*smoothstep(.02,.004,lm);
  c*=1.+det;
#ifdef SATURN
  c=pow(c,vec3(1.55))*1.30;
#endif
  c=pow(c,vec3(1.08))*uTint;
#ifdef NEPTUNE
  {float l=dot(c,vec3(.2,.6,.2));c=mix(vec3(l),c,.38)*vec3(1.01,2.02,1.64);         // pale greenish blue, only a touch bluer than Uranus: the deep blue of 1989 was stretched contrast (Irwin 2024)
   vec3 cp=np*vec3(1.4,1.4,7.)+vec3(uTime*.0011,0,0);float ci=smoothstep(.66,.98,nzl(cp*1.1+d1.r*.10,7.7).b+.22*(nzl(cp*4.1,28.7).r-.5))*smoothstep(.42,.62,nzl(np*vec3(.8,.8,2.)+.3,2.).r);
   float bands=exp(-sq((abs(lat+.05)-.50)/.13))+.6*exp(-sq((lat-.95)/.1))+.25*exp(-sq(lat/.1));c+=vec3(.55,.62,.68)*ci*bands*.55;}
#endif
#ifdef JUPITER
  vec4 wd4=vec4(0.);if(uMarks>0.&&lat<-.42&&lat>-1.12){wd4=scars(pn,z);c*=mix(vec3(1.),vec3(.030,.020,.016),wd4.a);}
#endif
#ifdef SATURN
  {float hx=atan(np.y,np.x),pl=(PI*.5-lat);float hr=.215/cos(mod(hx+uTime*2e-4,PI/3.)-PI/6.)*.95;
   if(lat>0.)c*=mix(vec3(1.),mix(vec3(.80,.74,.62),vec3(.62,.66,.62),smoothstep(hr,.02,pl)),smoothstep(hr+.05,hr-.004,pl))*(1.-.22*exp(-sq((pl-hr)/.008))-.35*exp(-sq(pl/.035)));}
#endif
  // relief: brighter zones are higher clouds; tilt the normal by the albedo gradient near the terminator
  vec2 tx=vec2(1.5/2048.,1.5/1024.);float l0=dot(c,vec3(.33));
  float lx=dot(mapS(uv+vec2(tx.x,0),dx,dy)-mapS(uv-vec2(tx.x,0),dx,dy),vec3(.33)),ly=dot(mapS(uv+vec2(0,tx.y),dx,dy)-mapS(uv-vec2(0,tx.y),dx,dy),vec3(.33));
  vec3 T1=transpose(uRot)*ea,T2=cross(N,T1);float nb=dot(normalize(N-(T1*(lx+det*.05)-T2*ly)*uDetail*2.2),uSun);
  float m0=max(mix(mus,nb,.75),0.);
  float lam=pow(m0,.92)*pow(max(mu,.03),.10)*smoothstep(-.03,.10,mus);
  float sh=1.;
#ifdef SATURN
  {float dn=dot(uSun,z),tr=-dot(P,z)/dn;if(tr>0.){float rr=length(P+uSun*tr);sh=1.-.88*ringTex(rr,.006).a;}}
#endif
  vec3 term=mix(vec3(1.,.55,.32),vec3(1.),smoothstep(0.,.30,mus));
#ifdef JUPITER
  for(int i=0;i<3;i++){vec4 m=uMoon[i];if(m.w<=0.)continue;vec3 w=m.xyz-P;float a0=dot(w,uSun);if(a0>0.)sh*=mix(.03,1.,smoothstep(m.w*.80,m.w*1.22,length(w-uSun*a0)));}      // the moons' shadows race over the clouds
#endif
  col=c*lam*term*sh*uE/PI;
  // light from the neighbouring stars once they arrive, and a trace of starlight so the night side stays a globe
  for(int i=0;i<2;i++){float nf=dot(N,uFill[i].xyz);col+=c*vec3(1.,.44,.16)*uFill[i].w*smoothstep(-.12,1.,nf)*sat(nf+.12);}
  col+=c*vec3(.7,.85,1.)*uE*.0030*(smoothstep(.15,-.3,mus)+(uShine-1.)*smoothstep(.5,-.1,mus))*(.4+.6*mu);
  // limb haze and crescent forward scatter
  float fr=pow(1.-mu,4.);col+=uHaze*fr*smoothstep(-.18,.35,mus)*uE*.10*sh;
#ifdef SATURN
  col+=c*uE*.0035*smoothstep(.2,-.4,mus);              // ring-shine on the night side
#endif
#ifdef JUPITER
  {float nt=smoothstep(.02,-.2,mus);vec2 ce=floor(uv*vec2(70.,35.));float fl=hash12(ce+floor(uTime*2.3)*7.7);vec2 cf=fract(uv*vec2(70.,35.))-.5;
   col+=nt*vec3(.6,.75,1.)*step(.993,fl)*exp(-dot(cf,cf)*30.)*sq(sat(1.-fract(uTime*2.3)*2.))*.5;
   float ml=acos(clamp(abs(dot(np,normalize(vec3(.12,.12,1.)))),0.,1.));float au=exp(-sq((ml-.27)/.018))*(.4+1.4*sq(nzl(vec3(np.xy*3.,uTime*.02),3.).r)*2.);
   col+=vec3(.42,.30,1.)*au*.055*(.25+nt);}
  if(uMarks>0.){col+=wd4.rgb;for(int i=0;i<3;i++){vec4 h=uHit[i];if(h.w<=0.)continue;vec3 w=h.xyz*1.08-pn;float d2=dot(w,w);col+=c*mix(vec3(1.,.42,.14),vec3(1.,.80,.60),sat(h.w*.28))*h.w*(.80/(1.+max(d2-.0064,0.)*380.)+.95*exp(-d2*6.)*smoothstep(-.42,.25,dot(normalize(w),pn)))*1.9;}}
#endif
  col*=cov;alpha=cov;}
 // thin scattering shell outside the limb
 {float h=(q1-1.)/.0075;if(b<0.&&h>-1.){vec3 np2=normalize(pc);float g=exp(-max(h,0.)*1.3)*smoothstep(-.25,.35,dot(np2,uSun));col+=uHaze*g*uE*.055*(1.-cov);
#ifdef JUPITER
  if(uMarks>0.)for(int i=0;i<3;i++){vec4 k=uHit[i];if(k.w<=0.)continue;vec3 w=np2-k.xyz;col+=vec3(1.,.55,.24)*k.w*exp(-max(h,0.)*.75)*exp(-dot(w,w)*26.)*.55*(1.-cov);}
#endif
 }}
#ifdef SATURN
 float dz=dot(rd,z),tr=-dot(ro,z)/dz;
 if(tr>0.){vec3 pr=ro+rd*tr;float r=length(pr);float w=uPix*tr/max(abs(dz),.03);vec4 rt=ringTex(r,w);float hz=dot(ro,z);rt.a*=mix(1.,smoothstep(.02,.42,tr),exp(-sq(hz/.075)));      // for an eye close above it the sheet is no sheet any more, but single blocks with room between them (fx.ice): so it opens before the eye goes through
  if(rt.a>.001){bool front=tr<tG||cov<=0.;
   float bs=dot(pr,uSun);vec3 spc=toS(pr)-toS(uSun)*(dot(toS(pr),toS(uSun))/dot(toS(uSun),toS(uSun)));
   float shd=bs<0.?smoothstep(.985,1.012,length(spc)):1.;
   float side=smoothstep(-.012,.012,hz*sign(dot(uSun,z))),s0=abs(dot(uSun,z)),tau=-log(1.-min(rt.a,.985));
   float cph=dot(rd,uSun);
   float refl=rt.a*(.75+.35*pow(sat(-cph),6.)),tran=(tau*exp(-tau*1.9)*2.1+.030*rt.a)*(1.+2.2*pow(sat(cph),5.));       // from the side the Sun does not reach only light that has found its way through is seen: thin rings glow, the thick one is nearly black
   float lum=dot(rt.rgb,vec3(.35,.55,.10));vec3 rc=mix(rt.rgb/max(lum,1e-3)*.37*tran,pow(rt.rgb,vec3(1.35))*refl,side)*1.9*shd*uE/PI*(.30+.70*sqrt(s0));
   float spark=1.+.10*(hash12(floor(gl_FragCoord.xy))-.5)*smoothstep(.01,.001,w);
   rc*=spark;rc+=pow(rt.rgb,vec3(1.35))*rt.a*uE*.004*(1.-shd);
   float al=rt.a;if(front){col=col*(1.-al)+rc;alpha=alpha*(1.-al)+al;}else{col+=rc*(1.-alpha);alpha+=(1.-alpha)*al;}}
 }
#endif
 o=vec4(col,1.-alpha);}`;
const NOMOON = new Array(12).fill(0);
export class Giant {
  constructor(kind) { this.kind = kind; this.p = new Program(kind, RECT_VS, FS, { [kind.toUpperCase()]: 1 }); }
  draw(f, o, tex, ring) {
    const r = f.rect(o.rel, this.kind === 'saturn' ? 2.36 : 1.05); if (!r || o.dist < .9995) return;                 // under its clouds: fx.deep draws what is there
    const P = {
      jupiter: { uK: 1 / 0.9351, uFlow: 0.0028, uDetail: 0.55, uHaze: [0.62, 0.66, 0.78], uTint: [1.06, 1.0, 0.95] },
      saturn: { uK: 1 / 0.902, uFlow: 0.0032, uDetail: 0.22, uHaze: [0.95, 0.85, 0.62], uTint: [1.02, 0.97, 0.88] },
      neptune: { uK: 1 / 0.983, uFlow: 0.0060, uDetail: 0.16, uHaze: [0.40, 0.80, 0.98], uTint: [1, 1, 1] },
    }[this.kind];
    blend.trans();
    this.p.use({ ...f.rayU, uRect: r, uCam: o.cam, uNoise: f.noise, uMap: tex, uRing: ring || null, uRot: o.rot, uSun: f.sun, uTime: f.time, uE: o.E, uSpinT: o.spin || 0, uFill: o.fill, uShine: o.shine ?? 1, uRate: o.rate || 1, uMoon: o.moons || NOMOON, ...P, ...(this.kind === 'jupiter' ? wounds(f) : null) }); quad();
  }
}
