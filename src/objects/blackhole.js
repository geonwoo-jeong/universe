// Schwarzschild black hole with a relativistic thin disc.
// Null geodesics obey u'' + u = 3/2 u^2 (rs = 1). Instead of integrating them per pixel,
// the orbit u(phi) for every impact parameter is tabulated once on the GPU, so each pixel
// finds its direct, secondary and photon-ring disc crossings with a handful of lookups
// (in the spirit of Bruneton 2020). Doppler beaming and gravitational redshift are exact.
import { gl, Program, tex2D, quad, blend } from '../gl.js';
import { COMMON, RECT_VS, RAY, NOISE } from '../glsl.js';
import { SKY_GLSL } from './sky.js';

const NB = 256, NP = 512, PHI_MAX = 3 * Math.PI, BC = Math.sqrt(27) / 2;
// impact-parameter mapping concentrates samples around the critical curve b = 3 sqrt(3)/2
const S = 0.055;
const x2b = x => { const y = (x - 0.5) * 2, a = Math.abs(y); return y < 0 ? BC * (1 - Math.pow(a, 2.4)) : BC + (Math.pow(a, 2.4) * 40); };
export function bakeGeodesics() {
  const N = 4096, dphi = PHI_MAX / N, data = new Float32Array(NB * NP * 4);
  for (let i = 0; i < NB; i++) {
    const x = Math.min(Math.max(i / (NB - 1), 0), 1); let b = x2b(x); if (Math.abs(b - BC) < 1e-5) b = BC + 1e-5; b = Math.max(b, 0.02);
    // start at infinity: u = 0, du/dphi = 1/b
    let u = 0, v = 1 / b, k = 0, total = -1, peri = -1; const step = N / (NP - 1);
    for (let n = 0; n <= N; n++) {
      if (n >= k * step - 0.5 && k < NP) { const o = (k * NB + i) * 4; data[o] = total >= 0 ? -1 : Math.min(u, 2); data[o + 1] = v; k++; }
      if (total < 0) {
        const f = u => 1.5 * u * u - u;
        const k1 = v, l1 = f(u), k2 = v + dphi / 2 * l1, l2 = f(u + dphi / 2 * k1), k3 = v + dphi / 2 * l2, l3 = f(u + dphi / 2 * k2), k4 = v + dphi * l3, l4 = f(u + dphi * k3);
        const pu = u; u += dphi / 6 * (k1 + 2 * k2 + 2 * k3 + k4); v += dphi / 6 * (l1 + 2 * l2 + 2 * l3 + l4);
        if (v < 0 && peri < 0) peri = n * dphi;
        if (u > 2) { u = 2; v = 0; }
        if (u < 0 && pu >= 0) { total = (n + pu / (pu - u)) * dphi; }
      }
    }
    for (let j = 0; j < NP; j++) { const o = (j * NB + i) * 4; data[o + 2] = total; data[o + 3] = peri; }
  }
  return tex2D(NB, NP, 'rgba32f', data, { filter: 'linear' });
}
const FS = COMMON + RAY + NOISE + SKY_GLSL + `out vec4 o;
uniform sampler2D uGeo;uniform vec3 uN;uniform float uNr,uEmb,uPit,uGap,uTime,uRin,uRout,uT,uI,uSkyK,uJet,uThick,uSat,uTurb,uFade,uCloud,uFar,uDet,uPow,uTp;uniform vec3 uAz;uniform vec4 uStr;uniform mat3 uRot;
uniform vec4 uMate,uWave,uRim;uniform vec3 uWake,uRing;      // a second hole beside this one: place, shadow; the wave that leaves when they are one: front, front of the light that comes back, crest, light behind; light of a nearby star
float lit(float r){return uWave.x<=0.?1.:max(mix(uWave.w,1.,smoothstep(uWave.y+1.2,uWave.y-1.8,r)),smoothstep(uWave.x-1.6,uWave.x+.1,r));}
const float BC=2.598076;
float b2x(float b){return b<BC?.5-.5*pow(sat(1.-b/BC),1./2.4):.5+.5*pow(sat((b-BC)/40.),1./2.4);}
vec4 geo(float x,float ph){return textureLod(uGeo,vec2(x*(255./256.)+.5/256.,ph/(3.*PI)*(511./512.)+.5/512.),0.);}
vec3 hue(float T){vec3 c=blackbody(T);c/=max(c.r,max(c.g,c.b));return pow(c,vec3(mix(mix(uSat,min(uSat,1.15),smoothstep(5000.,8200.,T)),.38,smoothstep(9000.,17000.,T))));}   // the hottest gas overwhelms any film: it burns to white
// disc emission in the rotating gas frame: sheared, Keplerian-advected turbulence
vec4 disc(vec3 p,vec3 kd,float r){
 vec3 e1=normalize(cross(uN,vec3(.31,.2,.93))),e2=cross(uN,e1);float a=atan(dot(p,e2),dot(p,e1));
 float om=sqrt(.5/(r*r*r));                             // Keplerian angular rate, rs = 1
 float x=(r-uRin)/(uRout-uRin);if(x<0.||x>1.)return vec4(0.);
 float dens=0.,hot=0.;float P=60.;
 for(int i=0;i<2;i++){float f=fract(uTime/P+float(i)*.5),w=1.-abs(2.*f-1.);float th=a-om*uTurb*(f-.5)*P;
  float lr=log(r);vec3 q=vec3(cos(th),sin(th),0.);
  float tq=th+lr*uPit;vec3 qs=vec3(cos(tq),sin(tq),0.);float sp=th*2.+lr*9.;                                  // trailing spiral shear
  float wp=mix(1.35-uDet,.30,step(.3,uGap));float n1=nzl(vec3(q.xy*.32,lr*1.15+float(i)*.37),1.15).r,n2=nzl(vec3(q.xy*.55+.2,lr*3.6+n1*.12),3.6).a,n0=nzl(vec3(q.xy*.21+.6,lr*.62),.62).a,n4=nzl(vec3(qs.xy*uAz.x,lr*7.5+n1*1.1*wp),9.5).r,n5=nzl(vec3(qs.xy*uAz.y+n2*.12,lr*15.+(n2*2.2+n1*1.4)*wp),18.).b,n6=nzl(vec3(qs.xy*uAz.z+.4+n4*.10,lr*31.+(n4*2.4+n2*2.)*wp),36.).a;
  float arms=.5+.5*sin(sp+n1*7.);
  float d=n1*.55+n2*.62+(n4-.5)*mix(.40,.62,step(.3,uGap))+(n0-.5)*(1.35-.95*uDet)*(1.-1.9*max(uGap-.16,0.))+arms*.14-.18+((n5-.47)*.62+(n6-.5)*mix(.42,.20,step(.3,uGap)))*uDet*mix(1.,.15+1.9*smoothstep(.36,.62,n2),step(.3,uGap))*mix(mix(.40,1.15,step(.3,uGap)),1.,smoothstep(.04,.42,x));if(uNr>0.){float n7=nzl(vec3(qs.xy*uAz.z*.15+.7,lr*60.+(n4*.9+n2*1.5)*wp),68.).b,n8=nzl(vec3(qs.xy*uAz.z*.21+.2,lr*134.+(n4*1.2+n2*2.0)*wp),146.).b;d+=((n7-.42)*.80*smoothstep(.28,.60,n1)+(n8-.42)*.34*smoothstep(.66,.38,n4))*uNr*smoothstep(.05,.30,x);}                                                 // close by, the shear shows finer and finer threads
  dens+=d*w;hot+=(n2*.6+n4*.45+(n5-.47)*uDet*.5)*w;}
 float edge=smoothstep(0.,.05,x)*pow(1.-x,1.35);
 float tau=smoothstep(.12,.92,dens)*edge*2.6+edge*.18,op=tau+smoothstep(0.,.30,edge)*.55;tau=mix(tau,op,uEmb);
 // Novikov-Thorne-like temperature profile, peak normalised to 1
 float T=pow(uRin/r,.75)*pow(max(1.-sqrt(uRin*.92/r),0.),.25)*2.05;
 // relativistic shift: g = sqrt(1-1.5/r) / (1 - om * L.k)
 vec3 vd=normalize(cross(uN,p));float beta=min(om*r/sqrt(1.-1./r),.92);
 float g=sqrt(max(1.-1.5/r,.02))/(1.+beta*dot(vd,kd));
 float gl=0.;if(uWake.z>.01){ // what the small hole does to the disc it ploughs through: a dark furrow behind it, and two bright bow waves that the shear winds up, one trailing outward, one leading inward
  float q=uWake.x-a;q-=6.2831853*floor(q/6.2831853);float l=log(r/uWake.y),b1=l-.30*q,b2=l+.30*(6.2831853-q),wb=(dens-.5)*.05;
  gl=uWake.z*(exp(-sq((b1+wb)/(.020+.012*q)))*exp(-q*.60)+.8*exp(-sq((b2+wb)/(.020+.012*(6.2831853-q))))*exp(-(6.2831853-q)*.60));float fur=uWake.z*exp(-sq((l+wb*2.)/(.060+.012*q)))*exp(-q*.42);dens*=1.-.80*fur;op*=1.-.35*fur;dens+=gl*.45;}
 float sf=smoothstep(.3,.42,uGap)*smoothstep(.30,.75,x);dens=mix(dens,.56+(dens-.56)*.60,sf);   // the cool outer gas of the great disc is thick and softly lit
 float Ts=uT*pow(T,uTp)*(.80+.40*hot)*g*mix(.84,1.,smoothstep(.05,.62,dens));                              // gaps in the glowing gas show cooler layers, never grey
 float I=pow(T,uPow)*pow(g,3.2)*(uGap+(1.9-uGap)*sq(dens)*hot*2.);
 if(uWave.x>0.){float w=lit(r),cr=exp(-sq((r-uWave.x)/.55))*uWave.z,c2=exp(-sq((r-uWave.y)/.9))*(1.-uWave.w)*.9*smoothstep(uRout,uRout*.4,r);I*=w*(1.+c2)+cr;Ts*=mix(.72,1.,w)*(1.+.5*cr);op*=mix(.30,1.,w);}
 return vec4(hue(Ts)*I*(1.+1.5*gl)*uI*(1.-exp(-tau*1.6)),exp(-op*2.6));}
// a star unspooled: its gas in the plane of the disc, wound inward turn after turn. uStr: where it comes in, how far its head and its tail have come (radians), brightness
vec3 thread(vec3 p,vec3 kd,float r){
 vec3 e1=normalize(cross(uN,vec3(.31,.2,.93))),e2=cross(uN,e1);float a=atan(dot(p,e2),dot(p,e1))-uStr.x;a=a-6.2831853*floor(a/6.2831853);
 float om=sqrt(.5/(r*r*r)),beta=min(om*r/sqrt(1.-1./r),.92),g=sqrt(max(1.-1.5/r,.02))/(1.+beta*dot(normalize(cross(uN,p)),kd));vec3 c=vec3(0.);
 for(int n=0;n<3;n++){float q=a+6.2831853*float(n),rs=2.75+9.05*exp(-.155*q),on=smoothstep(uStr.y,uStr.y-1.6,q)*smoothstep(uStr.z-.2,uStr.z+2.,q);if(on<=0.)continue;
  float w=(.12+.050*q*exp(-.13*q))*smoothstep(-.6,2.,uStr.y-q+1.)+.03,l=q*1.9-uTime*.55;float wb=nzl(vec3(l*.10,.31,.7),1.).r-.5,x=(r-rs)/w+wb*2.6;if(abs(x)>3.4)continue;
  vec4 m=nzl(vec3(l*.13,x*.13+wb*.5,.2),1.),k=nzl(vec3(l*.34,x*.42+m.r*.35,.6),3.);float f1=pow(sat(1.-abs(m.a*.6+k.r*.4-.5)*6.5),2.5),f2=pow(sat(k.b*1.25-.18),2.2);
  float e=exp(-x*x*.75)*(.10+1.25*f1*(.4+k.b)+.95*f2)+exp(-x*x*5.)*.55*smoothstep(uStr.y-5.,uStr.y,q);
  float T=(2900.+230.*q)*(.80+.5*k.a)*mix(1.,g,.75);c+=hue(T)*e*on*pow(g,3.)*(1.1+.16*q);}
 return c*uStr.w;}
void main(){
 vec3 rd=ray();float rc=length(uCam);vec3 er=uCam/rc;float sm=9.;
 if(uMate.w>0.){vec3 w=uMate.xyz-uCam;float tc=dot(w,rd);vec3 dv=uCam+rd*tc-uMate.xyz;float dl=length(dv);sm=dl-uMate.w;rd=normalize(rd-dv/(dl*dl+.02)*uMate.w*2.1*smoothstep(7.,1.5,dl)*smoothstep(.36,.12,uRing.z)/tc);}      // it bends the light of the disc behind it
 float ca=-dot(er,rd);vec3 pl=rd+er*ca;float sa=length(pl);vec3 et=pl/max(sa,1e-6);   // plane basis: er (radial), et (tangential)
 float bimp=rc*sa/sqrt(1.-1./rc);
 if(uRing.x!=0.)bimp*=1.+uRing.x*cos(2.*(atan(dot(et,uUp)/length(uUp),dot(et,uRight)/length(uRight))-uRing.y))*exp(-max(bimp-BC,0.)*.45);       // the newborn hole still trembles
 if(uRing.z>0.){float a=bimp-BC,s1=sm+1.3*(1.-smoothstep(.02,.24,uRing.z)),h=max(uRing.z-abs(a-s1),0.)/uRing.z;bimp=max(BC+min(a,s1)-h*h*uRing.z*.25*smoothstep(.05,.45,uRing.z),.03);}     // two shadows about to touch reach for each other
 vec3 col=vec3(0.);float T=1.;
 float xb=b2x(bimp);vec4 g0=geo(xb,0.);float uc=1./rc;
 // phase of the camera on the incoming orbit (far camera: straight line plus first-order bending)
 float phc=asin(clamp(bimp*uc,0.,1.));phc+=.5*uc*(1./max(bimp,.4))*bimp*bimp*uc*.0;
 // refine with two secant steps on the table
 for(int i=0;i<3;i++){vec4 g=geo(xb,phc);phc-=clamp((g.r-uc)/max(g.g,.02),-.06,.06);}
 phc=max(phc,0.);
 bool cap=bimp<BC||g0.b<0.;float tot=g0.b;
 // orbit angle psi measured from er toward et: position(psi) = er cos + et sin, travelling inward
 float nr=dot(uN,er),nt=dot(uN,et);float ps0=atan(-nr,nt);if(ps0<0.)ps0+=PI;         // first plane crossing in (0,pi)
 float pxl=uPix*rc;
 for(int k=0;k<2;k++){float ps=ps0+float(k)*PI,ph=phc+ps;if(ph>=3.*PI||(!cap&&ph>=tot))break;
  vec4 g=geo(xb,ph);float u=g.r;if(u<=0.||u>1.)break;float r=1./u,cv=1.,dr=0.;
  if(k>0){dr=abs(1./max(geo(b2x(bimp+pxl),ph).r,1e-3)-r);cv=sat((r-uRin)/max(dr,1e-4)+.5)*sat((uRout-r)/max(dr,1e-4)+.5);r=clamp(r,uRin*1.002,uRout*.998);}      // the second image is thinner than a pixel in places: weigh it by how much of the pixel it covers
  if(cv>0.&&r>uRin&&r<uRout){vec3 p=er*cos(ps)+et*sin(ps);vec3 tg=-er*sin(ps)+et*cos(ps);
   // photon direction at the hit: dr/dphi = -r^2 u'
   vec3 kd=normalize(p*(-r*g.g)+tg);{float cn=abs(dot(kd,uN));vec3 kp=kd-uN*dot(kd,uN);gW=pxl/r*(k>0?18.:1.)*mix(1.,1./max(cn,.10),sq(dot(kp,p))/max(dot(kp,kp),1e-4));if(k>0)gW=max(gW,dr/r);}vec4 d=disc(p*r,kd,r);d=vec4(d.rgb*cv,mix(1.,d.a,cv));
   if(uThick>0.)d.a=mix(d.a,1.,.25);
   if(uStr.w>.002){float fz=k>0?smoothstep(.15,.9,dr):0.;d.rgb+=(fz<1.?thread(p,kd,r)*(1.-fz):vec3(0.))*cv+vec3(1.,.60,.30)*uStr.w*.14*fz*cv;}     // where one pixel spans many turns, their mean
   col+=(k>0?T*T*T*T*smoothstep(.10,.045,pxl):T)*d.rgb;T*=d.a;}}
 // third and higher crossings pile up on the critical curve: add them as an analytic line,
 // energy-normalised to the pixel so the photon ring never aliases
 {float w=max(pxl*.85,.012);float az=dot(normalize(cross(uN,er)),et);col+=T*T*T*T*T*hue(uT*1.25)*uI*max(lit(uRin),.10)*exp(-sq((bimp-BC*1.0025)/w))*min(.016/w,1.)*(1.1-.8*az);}
 if(uRim.w>0.)col+=vec3(1.,.16,.045)*uRim.w*(.05+.95*pow(sat(.5+.5*dot(et,uRim.xyz)),3.))*(exp(-sq((bimp-BC*1.004)/max(pxl*.8,.010)))+.10*exp(-max(bimp-BC,0.)*5.)*step(BC,bimp));      // a star nearby: its light runs round the hole and comes back as a hair-thin ring
 if(!cap){ // escaping light: deflected view of the real sky
  float df=tot-phc-PI+asin(clamp(bimp*uc,0.,1.))*0.;float ang=tot-phc;             // asymptotic polar angle from er
  vec3 dir=er*cos(ang)+et*sin(ang);dir=normalize(mix(dir,rd,smoothstep(.30,.92,length(uCam-dot(uCam,rd)*rd)/uB)));        // the bending fades out before the drawn region ends, so no edge shows
  float dev=1.-dot(dir,rd);float mg=clamp(log2(1.+dev*30.)*.0,0.,4.);
  vec3 sk=skyTex(dir,mg)*uSkyK;
  // catalogue-like point stars carried through the lens
  vec3 c=dir*70.,ci=floor(c);float st=hash13(ci);vec3 cf=fract(c)-.5-(hash33(ci+3.7)-.5)*.6;float s=step(.985,st)*exp(-dot(cf,cf)*90.)*sq((st-.985)/.015+.2);
  sk+=mix(vec3(1.,.8,.6),vec3(.7,.85,1.),hash13(ci+9.1))*s*uSkyK*9.*smoothstep(.001,.02,dev)*smoothstep(.16,.04,dev)*T;                 // where the lens would stretch a star into a scratch it is left out
  col+=T*sk*(1.-uFar);}
 // jets: thin relativistic beams along the spin axis, beamed toward the approaching side
 if(uJet>0.){
  float dn=dot(rd,uN);vec3 w0=uCam;float bq=dot(w0,rd),dq=dot(w0,uN);float den=1.-dn*dn;float s=(dq-dn*bq)/max(den,1e-4),t=dn*s-bq;   // closest points of ray and axis
  vec3 cp=w0+rd*t;vec3 dv=cp-uN*s;float d=length(dv);float hs=abs(s);
  if(t>0.){float wj=.26+pow(hs,.56)*.215;                 // parabolic collimation, as VLBI measures in M87
   float z=log(1.+hs)*.55-uTime*.012,tw=z*2.2;vec2 cs=vec2(dot(dv,er),dot(dv,cross(uN,er)))/wj;cs=mat2(cos(tw),sin(tw),-sin(tw),cos(tw))*cs;   // helical field lines
   gW=.02;float kn=nzl(vec3(z*.62,.3,sign(s)*.2),.62).a,s1=nzl(vec3(cs*.17,z*.16),.5).b,s2=nzl(vec3(cs*.40+.3,z*.38),1.).r;float dw=d/wj;
   float prof=exp(-sq(dw/.42))*.85+exp(-sq((dw-.60)/.36))*.30;
   float beam=pow(1./(1.-.88*dot(er,uN*sign(s))),2.4)*.30;
   float J=prof*(.35+1.1*s1*s1+.35*s2)*(.85+1.1*smoothstep(.42,.80,kn))*lit(uWave.x>0.?min(hs,uRout*.98):hs)*exp(-hs/62.)*smoothstep(.9,3.2,hs)*smoothstep(uB*.80,uB*.30,hs)*beam*2.1/(1.+hs*.03)/max(sqrt(den),.35)*(s>0.?1.:.10);
   col+=mix(vec3(.34,.56,1.),vec3(.80,.90,1.),exp(-dw*dw*5.))*J*uJet*mix(T,1.,step(0.,s*dot(er,uN))*.72)*(cap&&hs<4.?0.:1.);}}
 // broad glow of scattered light near the disc
 float rr=length(uCam-dot(uCam,rd)*rd);
 col+=hue(uT*.8)*uI*uCloud*lit(uRin+2.)*(.012*exp(-rr*.10)+.05*exp(-rr*.45))*smoothstep(2.2,4.2,rr);
 float ed=smoothstep(1.,.90,rr/uRect2());
 if(sm<0.)col=vec3(0.);
 o=vec4(col*ed*uFade,mix(1.,mix(1.-ed,cap?1.-ed:T,uFar),uFade));}`.replace('uRect2()', 'uB').replace('uniform sampler2D uGeo;', 'uniform sampler2D uGeo;uniform float uB;');

const Z4 = [0, 0, 0, 0];
export class BlackHole {
  constructor() { this.p = new Program('blackhole', RECT_VS, FS); }
  bake() { this.geo = bakeGeodesics(); }
  draw(f, o, s, sky, skyK) {
    const B = Math.max(s.rout * 1.5, Math.min(s.bound, s.bound * 110 / o.dist)), r = f.rect(o.rel, B); if (!r) return;
    blend.trans();
    this.p.use({
      ...f.rayU, uRect: r, uCam: o.cam, uNoise: f.noise, uGeo: this.geo, uSky: sky, uSkyRot: f.skyRot, uSkyK: skyK, uN: o.axis, uB: B,
      uTime: f.time - (o.lag || 0), uMate: o.mate || Z4, uWave: o.wave || Z4, uRim: o.rim || Z4, uWake: o.wake || Z4.slice(1), uRing: o.ring || Z4.slice(1), uRin: s.rin, uRout: s.rout, uT: s.T, uI: s.I * (o.gain ?? 1), uJet: s.jet * (o.jet ?? 1), uThick: s.thick || 0, uSat: s.sat, uTurb: s.turb, uStr: o.thread || [0, 0, 0, 0], uFade: o.fade ?? 1, uCloud: s.cloud ?? 1, uDet: s.det * (1 - .35 * (o.emb || 0)) * (.45 + .55 * Math.min(1, Math.max(0, (o.dist - 8) / 9))), uTp: s.tp, uGap: s.gap, uPit: s.pitch || 0, uEmb: o.emb || 0, uNr: s.gap < .3 ? Math.min(1, Math.max(0, (20 - o.dist) / 7)) : 0, uAz: s.az, uPow: s.pow, uFar: Math.min(1, Math.max(0, (o.dist - 28) / 34)),
    }); quad();
  }
}
export const HOLES = {
  m87bh: { rin: 2.6, rout: 13, T: 4500, I: 3.0, jet: .75, sat: 1.7, turb: 9, bound: 60, cloud: 1.0, thick: 1, det: .56, pow: 2.6, tp: 1.0, gap: .13, pitch: .8, az: [1.1, 2.4, 4.8] },
  ton618: { rin: 3.0, rout: 22, T: 13500, I: 5.0, jet: 1.0, sat: 3.1, turb: 9, bound: 120, cloud: .5, det: .40, pow: 1.85, tp: 1.42, gap: .60, pitch: 2.0, az: [2.1, 4.3, 8.6] },
};
