// Earth: NASA Blue/Black Marble surface under a physically based atmosphere.
// Rayleigh + Mie + ozone single scattering is ray-marched against a transmittance
// LUT, with an isotropic multiple-scattering LUT (after Hillaire 2020).
import { gl, Program, target, bindTarget, quad, blend } from '../gl.js';
import { COMMON, RECT_VS, FULL_VS, RAY, NOISE } from '../glsl.js';

const ATM = `
const float RG=6371.,RT=6471.,HATM=1132.7;               // km ; sqrt(RT^2-RG^2)
const vec3 bR=vec3(5.802e-3,13.558e-3,33.1e-3);const float bMs=3.996e-3,bMa=.444e-3;const vec3 bO=vec3(.650e-3,1.881e-3,.085e-3);
void medium(float h,out vec3 sR,out float sM,out vec3 ext){
 float r=exp(-h/8.),m=exp(-h/1.2),oz=max(0.,1.-abs(h-25.)/15.);
 sR=bR*r;sM=bMs*m;ext=sR+(bMs+bMa)*m+bO*oz;}
vec2 tUv(float r,float mu){float rho=sqrt(max(r*r-RG*RG,0.)),d=max(-r*mu+sqrt(max(r*r*(mu*mu-1.)+RT*RT,0.)),0.);
 float a=RT-r,b=rho+HATM;return vec2((d-a)/(b-a),rho/HATM);}
`;
const TRANS = COMMON + ATM + `in vec2 vUv;out vec4 o;void main(){
 float rho=vUv.y*HATM,r=sqrt(rho*rho+RG*RG),a=RT-r,b=rho+HATM,d=a+vUv.x*(b-a);
 float mu=d<1e-3?1.:clamp((HATM*HATM-rho*rho-d*d)/(2.*r*d),-1.,1.);
 vec3 od=vec3(0.);const int N=64;for(int i=0;i<N;i++){float t=(float(i)+.5)/float(N)*d;float h=sqrt(r*r+t*t+2.*r*mu*t)-RG;vec3 sR,e;float sM;medium(max(h,0.),sR,sM,e);od+=e;}
 o=vec4(exp(-od*d/float(N)),1.);}`;
const SUNT = `uniform sampler2D uT,uMS;
vec3 sunT(float r,float mu){float mh=-sqrt(max(1.-sq(RG/r),0.));return textureLod(uT,tUv(r,mu),0.).rgb*smoothstep(-.006,.006,mu-mh);}
`;
const MULTI = COMMON + ATM + SUNT + `in vec2 vUv;out vec4 o;void main(){
 float mus=vUv.x*2.-1.,r=RG+.05+vUv.y*(RT-RG-.1);vec3 S=vec3(sqrt(1.-mus*mus),0,mus),L=vec3(0.),F=vec3(0.);
 for(int k=0;k<64;k++){float ct=1.-2.*(float(k)+.5)/64.,ph=2.39996*float(k),st=sqrt(1.-ct*ct);vec3 d=vec3(st*cos(ph),st*sin(ph),ct);
  float b=r*ct,disc=b*b-r*r+RG*RG,t=-b+sqrt(b*b-r*r+RT*RT);bool gr=ct<0.&&disc>0.;if(gr)t=-b-sqrt(disc);
  vec3 T=vec3(1.);const int N=16;float dt=t/float(N);
  for(int i=0;i<N;i++){vec3 p=vec3(0,0,r)+d*(float(i)+.5)*dt;float pr=length(p);vec3 sR,e;float sM;medium(max(pr-RG,0.),sR,sM,e);
   vec3 s=sR+sM,Ts=exp(-e*dt),I=(1.-Ts)/e;L+=T*s*sunT(pr,dot(p,S)/pr)*I/(4.*PI);F+=T*s*I;T*=Ts;}
  if(gr){vec3 p=vec3(0,0,r)+d*t;float m=dot(p,S)/RG;L+=T*.25/PI*max(m,0.)*sunT(RG+.01,m);}}
 L/=64.;F/=64.;o=vec4(L/(1.-F),1.);}`;

const FS = COMMON + RAY + NOISE + ATM + SUNT + `out vec4 o;
uniform sampler2D uDay,uAux,uElev,uPDay,uPNight,uPElev;uniform mat3 uRot;uniform vec3 uSun;uniform vec3 uReg;uniform float uTime,uPatch,uE,uNight,uAurora,uTexW;uniform int uSteps;
#define E uE
vec2 ll(vec3 n){return vec2(atan(n.y,n.x)/(2.*PI)+.5,acos(clamp(n.z,-1.,1.))/PI);}
vec2 wd(vec2 d){d.x-=floor(d.x+.5);return d;}
float hgt(sampler2D t,vec2 uv,vec2 dx,vec2 dy){return sq(textureGrad(t,uv,dx,dy).r)*6.4;}   // km
float cl(vec2 uv,vec2 dx,vec2 dy){return textureGrad(uAux,uv,dx,dy).g;}
float phR(float c){return 3./(16.*PI)*(1.+c*c);}
float phM(float c){const float g=.78;return 3./(8.*PI)*(1.-g*g)*(1.+c*c)/((2.+g*g)*pow(1.+g*g-2.*g*c,1.5));}
vec3 aurora(vec3 ro,vec3 rd,float tMax,float jit){
 float b=dot(ro,rd);vec3 pc=ro-b*rd;float q=dot(pc,pc);const float R1=1.050,R0=1.0155;
 if(q>R1*R1)return vec3(0.);float hw=sqrt(R1*R1-q),t0=max(-b-hw,0.),t1=min(-b+hw,tMax);if(t1<=t0)return vec3(0.);
 const vec3 mp=vec3(.0480,-.1543,.9868);
 float ca=dot(uRot*normalize(ro+rd*t0),mp),cb=dot(uRot*normalize(ro+rd*t1),mp),cm=dot(uRot*normalize(ro+rd*.5*(t0+t1)),mp);
 if(max(max(abs(ca),abs(cb)),abs(cm))<.86)return vec3(0.);
 vec3 acc=vec3(0.);const int N=18;float dt=(t1-t0)/float(N);
 for(int i=0;i<N;i++){float t=t0+(float(i)+jit)*dt;vec3 p=ro+rd*t;gW=uPix*t;float r=length(p);if(r<R0)continue;vec3 w=p/r,n=uRot*w;
  float sgn=n.z>0.?1.:-1.,c=dot(n,mp)*sgn;if(c<.84||c>.975)continue;
  float night=smoothstep(.15,-.25,dot(w,uSun));if(night<=0.)continue;
  vec3 e1=normalize(cross(vec3(0,1,0),mp)),e2=cross(mp,e1);float az=atan(dot(n,e2),dot(n,e1)),col=acos(c);
  vec2 cs=vec2(cos(az),sin(az));
  float wv=(nzl(vec3(cs*.62+sgn,uTime*.0035),1.7).r-.5)*.17+(nzl(vec3(cs*2.1,uTime*.009),5.7).r-.5)*.05;
  float x=col-.375-wv;float h=(r-R0)/(R1-R0);
  float ray=.35+1.3*sq(nzl(vec3(cs*9.,uTime*.02),24.).a)*2.;
  float cur=exp(-sq(x/.0075))+.55*exp(-sq((x+.03)/.010))*step(.5,nzl(vec3(cs*.4+.3,.2),1.1).a)+.16*exp(-sq(x/.035));
  vec3 g=vec3(.10,1.,.36)*exp(-sq((h-.10)/.16))*1.3+vec3(.95,.12,.16)*exp(-h*2.2)*smoothstep(.15,.6,h)*.5+vec3(.45,.18,1.)*exp(-sq(h/.05))*.35;
  acc+=g*cur*ray*night*dt;}
 return acc*uAurora;}
void main(){
 vec3 rd=ray(),ro=uCam;float jit=ign(gl_FragCoord.xy);
 float b=dot(ro,rd);vec3 pc=ro-b*rd;float q=dot(pc,pc),q1=sqrt(q);const float Ra=RT/RG;
 float vis=1.;vec3 col=vec3(0.);float pixR=uPix*max(-b,.02);
 float cov=sat((1.-q1)/pixR+.5)*step(b,0.);             // analytic edge coverage
 vec3 surf=vec3(0.);float tG=-b-sqrt(max(1.-q,0.));bool hit=cov>0.;
 vec3 N=normalize(ro+rd*tG);
 vec3 np=uRot*N;vec2 uv=ll(np),dx=wd(dFdx(uv)),dy=wd(dFdy(uv));
 float mus=dot(N,uSun);
 float lim=max(length(dx),length(dy));if(lim>.02){dx*=.02/lim;dy*=.02/lim;}
 if(hit){gW=uPix*tG/max(dot(N,-rd),.08);
  float drift=uTime*4e-6-.185;                           // turns the cloud deck so an Atlantic front, not a cloudless summer day, crosses the Mediterranean
  // cloud deck sits ~9 km up: intersect its own shell so it parallaxes over the ground
  const float Rc=1.0014;float tc=-b-sqrt(max(Rc*Rc-q,0.));vec3 Nc=normalize(ro+rd*tc);vec2 uc=ll(uRot*Nc)+vec2(drift,0.);
  vec3 ea=normalize(cross(vec3(0,0,1),np)+vec3(1e-5,0,0)),no=cross(np,ea);vec3 sl=uRot*uSun;
  float clat=max(sqrt(1.-np.z*np.z),.06);vec2 sd=vec2(dot(sl,ea)/clat/(2.*PI),-dot(sl,no)/PI);
  vec3 alb=textureGrad(uDay,uv,dx,dy).rgb;vec3 aux=textureGrad(uAux,uv,dx,dy).rgb;
  vec2 lon=vec2((uv.x-.5)*360.,90.-uv.y*180.);
  vec2 pu=vec2((lon.x-uReg.x)/36.,(uReg.y-lon.y)/36.);vec2 pe=min(pu,1.-pu);float pw=smoothstep(0.,.06,min(pe.x,pe.y))*uPatch;
  vec2 pdx=dx*vec2(10.,5.),pdy=dy*vec2(10.,5.);
  float lit=aux.r;
  vec2 tx=vec2(1./4096.,1./2048.);
  float h0=0.,hx=0.,hy=0.;
  if(mus>-.12){h0=hgt(uElev,uv,dx,dy);hx=(hgt(uElev,uv+vec2(tx.x,0.),dx,dy)-h0)/(9.78*clat);hy=(hgt(uElev,uv-vec2(0.,tx.y),dx,dy)-h0)/9.78;}
  if(pw>0.){alb=mix(alb,textureGrad(uPDay,pu,pdx,pdy).rgb,pw*uReg.z);lit=mix(lit,textureGrad(uPNight,pu,pdx,pdy).r*1.15,pw);
   if(mus>-.12&&uReg.z>0.){vec2 pt=vec2(1./2048.,0.);float g0=hgt(uPElev,pu,pdx,pdy);hx=mix(hx,(hgt(uPElev,pu+pt.xy,pdx,pdy)-g0)/(1.957*clat)*.6,pw);hy=mix(hy,(hgt(uPElev,pu-pt.yx,pdx,pdy)-g0)/1.957*.6,pw);}}
  vec3 nB=normalize(N+transpose(uRot)*(-ea*hx-no*hy)*5.5);
  float water=aux.b*(1.-smoothstep(.25,.5,min(alb.r,alb.b)*1.4));
  // clouds: satellite composite sharpened by tiling worley erosion
  float c0=cl(uc,dx,dy);vec3 pn=uRot*Nc;vec4 n1=nzl(pn*7.,7.),n2=nzl(pn*23.+n1.r*.12,23.),n3=nzl(pn*83.+n2.rgb*.5,83.),n4=nzl(pn*251.+n3.rgb*.7,251.);
  float er=(n1.g*.55+n2.g*.45)-.5+(n3.b-.47)*.62+(n3.r-.5)*.30+(n4.b-.47)*.60+(n4.r-.5)*.25;float c=sat(c0*1.12-.035+er*.62*smoothstep(.02,.3,c0)*(1.1-c0));c=smoothstep(.03,.95,c);
  float mc=max(mus,0.);
  float cs=cl(uv+vec2(drift,0.)+sd*.0013/max(mus,.09),dx*1.6,dy*1.6);cs=smoothstep(.05,.9,cs);
  float cd=cl(uc+sd*.0011/max(mus,.12),dx*1.3,dy*1.3);
  vec3 Ts=sunT(RG+.2,mus)*E,Tc=sunT(RG+9.,mus)*E;
  vec3 amb=textureLod(uMS,vec2(mus*.5+.5,.02),0.).rgb*E*4.*PI*.30;
  // land / ocean
  vec3 deep=alb*vec3(.62,.80,.86)*.62;
  alb=mix(pow(alb,vec3(1.06))*1.02,deep,water);
  float nl=max(dot(mix(nB,N,water),uSun),0.)*smoothstep(-.02,.06,mus);
  vec3 g=alb/PI*(Ts*nl*(1.-cs*.78)+amb*PI);
  if(water>.01&&mus>-.05){vec3 H=normalize(uSun-rd);float nh=dot(N,H),nv=max(dot(N,-rd),.02);
   float rgh=.085+.13*nzl(pn*3.1+vec3(0,0,uTime*2e-4),3.1).r;float a2=sq(sq(rgh)*.8+.0078);float ab=a2*7.;float D=.30*a2/(PI*sq(nh*nh*(a2-1.)+1.))+.70*ab/(PI*sq(nh*nh*(ab-1.)+1.));   // the core glitter and the wide skirt of steeper waves
   float F=.02+.98*pow(1.-max(dot(H,-rd),0.),5.);float gl=D*F*.25/max(nv,.12);gl*=.115;gl/=1.+gl*.05;gl*=(.18+1.7*sq(nzl(pn*17.+n1.r*.3,17.).r*1.25))*(.10+3.4*pow(nzl(pn*vec3(95.,95.,140.)+n2.rgb*.6+vec3(0,0,uTime*.01),120.).a,2.4));g+=water*mix(Ts,vec3(dot(Ts,vec3(.35,.45,.20))),.45)*gl*.80*smoothstep(.0,.30,mus)*(1.-cs*.85);}   // wind roughens the sea in patches
  // clouds shaded by their own optical depth toward the sun
  float shade=exp(-max(cd-c0*.55,0.)*1.9)*(1.-.28*(c0-er*.5))*(1.+.35*smoothstep(.75,.15,mus));
  vec3 cc=.86/PI*(Tc*(mc*.86+.10*smoothstep(-.1,.2,mus))*shade+amb*PI*1.3);
  float ca=c*.97;surf=mix(g,cc,ca);
  // night: cities, moonlit deck, lightning
  float nt=smoothstep(.02,-.14,mus);
  if(nt>0.){
   float nk=smoothstep(4.5e-4,1.0e-4,gW),st=nzl(np*430.,430.).b,s3=nzl(np*1150.+.3,1150.).b;                    // streets: a fine web inside each lit area
   float av=textureGrad(uAux,uv,dx*9.+vec2(.0009,0),dy*9.+vec2(0,.0012)).r,x=max(lit-.8*av,0.),h=sq(sq(lit*lit)),li=(x*(x*4.6+.36)+lit*lit*.14+.5*h)*mix(1.,mix(.46,.20,pw),smoothstep(.10,.60,av))+.42*h*h*av;    // av: the land around. What stands out from it shines; so the Nile delta is a thousand villages and not one white field
   vec3 city=mix(vec3(1.,.47,.15),vec3(1.,.80,.56),smoothstep(.06,1.3,li))*li*mix(1.,.30+mix(5.,3.,pw)*pow(st*.62+s3*.46,5.),nk)*(1.-ca*.88);
   city+=vec3(1.,.55,.22)*sq(av)*(.10+ca*.9);
   vec3 moon=vec3(.55,.70,1.)*(alb*.35*(1.-ca)+ca*(.55+.45*shade)*.62)*.020;
   vec2 cell=floor(vec2(uv.x*220.,uv.y*110.));float fl=hash12(cell+floor(uTime*1.7)*13.7),z=step(.9965,fl)*smoothstep(.55,.9,c0);
   vec2 cf=fract(vec2(uv.x*220.,uv.y*110.))-.5;float bolt=z*exp(-dot(cf,cf)*11.)*pow(sat(1.-fract(uTime*1.7)*2.2),2.)*(.5+.5*step(.4,fract(uTime*11.)));
   surf+=nt*uNight*(city*1.1+moon+vec3(.75,.82,1.)*bolt*.9*n1.g*2.);}
 }
 // atmosphere
 vec3 L=vec3(0.),T=vec3(1.);float cth=dot(rd,uSun),pr=phR(cth),pm=phM(cth);
 if(q<Ra*Ra){float hw=sqrt(Ra*Ra-q),t0=max(-b-hw,0.),t1=-b+hw;
  if(t1>0.){bool gnd=q<1.&&b<0.;if(gnd)t1=tG;int NS=uSteps;float fn=float(NS);float tm=clamp(-b,t0,t1);
   vec3 roK=ro*RG;float pv=t0;
   for(int i=0;i<NS;i++){float s1=(float(i)+1.)/fn,te;
    if(gnd)te=t0+(t1-t0)*(1.-sq(1.-s1));
    else{float z=s1*2.-1.;te=z<0.?tm-(tm-t0)*pow(-z,1.7):tm+(t1-tm)*pow(z,1.7);}
    float dt=(te-pv)*RG,t=.5*(te+pv);pv=te;
    vec3 p=ro+rd*t;float r=length(p),ms=dot(p,uSun)/r;r=max(r*RG,RG+.02);float h=r-RG;
    vec3 sR,e;float sM;medium(h,sR,sM,e);vec3 Ts=exp(-e*dt);
    vec3 S=(sR*pr+sM*pm)*sunT(r,ms)+(sR+sM)*textureLod(uMS,vec2(ms*.5+.5,h/100.),0.).rgb;
    L+=T*S*(1.-Ts)/max(e,vec3(1e-7));T*=Ts;}
   L*=E;}}
 // airglow: O(1) path length through a thin emitting shell at 92-100 km
 {const float a=6463./RG,c=6469./RG;float pl=sqrt(max(c*c-q,0.))-sqrt(max(a*a-q,0.));if(q<1.&&b<0.)pl*=.5;
  vec3 pt=normalize(pc);float n=smoothstep(.12,-.22,dot(pt,uSun));if(b<0.||q>1.)L+=vec3(.30,.62,.22)*pl*n*.9*uNight*step(b,.05);
  float pl2=sqrt(max(sq(6640./RG)-q,0.))-sqrt(max(sq(6560./RG)-q,0.));if(b<0.)L+=vec3(.55,.12,.08)*pl2*n*.05*uNight;}
 if(uAurora>0.&&uNight>0.)L+=aurora(ro,rd,hit?tG:1e3,jit)*uNight;
 float limbT=mix(1.,0.,cov);
 vec3 outc=surf*cov*T+L;float Tr=limbT*dot(T,vec3(.333));
 o=vec4(outc,Tr);}`;

export class Earth {
  constructor() {
    this.p = new Program('earth', RECT_VS, FS);
    this.pt = new Program('atm-transmittance', FULL_VS, TRANS);
    this.pm = new Program('atm-multiscatter', FULL_VS, MULTI);
  }
  bake() {
    this.T = target(256, 64, 'rgba16f'); this.MS = target(32, 32, 'rgba16f'); blend.off();
    bindTarget(this.T); this.pt.use(); quad();
    bindTarget(this.MS); this.pm.use({ uT: this.T }); quad();
  }
  draw(f, o, tex) {
    const r = f.rect(o.rel, 1.053); if (!r) return;
    blend.trans();
    this.p.use({
      ...f.rayU, uRect: r, uCam: o.cam, uNoise: f.noise, uT: this.T, uMS: this.MS,
      uDay: tex.day, uAux: tex.aux, uElev: tex.elev, uPDay: tex.pday, uPNight: o.west ? tex.west : tex.pnight, uReg: o.west ? [-90, 54, 0] : [8, 54, 1], uPElev: tex.pelev,
      uRot: o.rot, uSun: f.sun, uTime: f.time, uPatch: o.dist < 6 ? 1 : 0, uE: o.E, uNight: o.night, uAurora: o.dist < 40 ? 1.6 : 0,
      uSteps: o.dist > 12 ? 8 : f.q.atm,
    }); quad();
  }
}
