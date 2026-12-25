// The cosmic web from two N-body runs (378 and 1512 Mpc boxes, 16.7 million particles each). The
// particles are projected into slabs; the camera flies through an endless periodic stack of them.
// Beyond a few gigaparsecs the stack becomes the light-cone inside the last-scattering surface.
import { gl, Program, quad, blend, vao, tex3D, mip, piece } from '../gl.js';
import { V, clamp, smooth, lerp, mT } from '../math.js';
import { COMMON, RECT_VS, RAY, NOISE } from '../glsl.js';
const NP = 12, GOLD = [0.61803, 0.75488];
const PLANES = COMMON + RAY + NOISE + `out vec4 o;uniform mediump sampler2DArray uTex,uTexB;uniform float uMod,uMeanB;uniform vec4 uPl[${NP}];uniform vec4 uPo[${NP}];uniform vec3 uN,uU,uV;uniform vec2 uC;uniform float uBox,uK,uGrow,uMean,uTone,uSoft,uBig,uLoose;uniform vec4 uGate;uniform int uCount;uniform vec2 uBell;uniform vec4 uVoid;
#ifdef HORIZON
uniform vec3 uRel;uniform float uR,uDie;uniform vec4 uBub;uniform vec2 uFront;
#endif
// the web is left open around Laniakea by a region fixed in space, so it enters the frame only as fast as the camera pulls back
float gate(){if(uGate.w>=1.)return 1.;vec2 g=(vNdc-uGate.xy)*vec2(length(uRight)/length(uUp)*.80,1.)/uGate.z;float s=nzl(vec3(g*.9+.3,.3),0.).r*.65+nzl(vec3(g*2.7,.6),0.).r*.35;return mix(uGate.w,1.,smoothstep(.72,1.42,length(g)+(s-.5)*1.1));}
// one tile laid at random offsets and angles that change from patch to patch: no grid shows however often it repeats
float loose(mediump sampler2DArray T,float mean,vec2 u,float l,vec2 x,vec2 y,float k){float q=nzl(vec3(u*k,l*.13+.4),0.).r*9.+nzl(vec3(u*k*.31,.7),0.).r*7.,i=floor(q),f=q-i;vec2 a=fract(sin(vec2(3.,7.)*i+l)*17.3),b=fract(sin(vec2(3.,7.)*(i+1.)+l)*17.3);float ta=i*2.4+.7,tb=ta+2.4;mat2 A=mat2(cos(ta),sin(ta),-sin(ta),cos(ta)),B=mat2(cos(tb),sin(tb),-sin(tb),cos(tb));
 f=smoothstep(.25,.75,f);float va=f<1.?textureGrad(T,vec3(A*u+a,l),A*x,A*y).r:0.,vb=f>0.?textureGrad(T,vec3(B*u+b,l),B*x,B*y).r:0.;return mean+(mix(va,vb,f)-mean)/sqrt(f*f+(1.-f)*(1.-f));}      // keeps its contrast where two tiles overlap
// the sound of the newborn universe: waves ran out from every dense place for 380,000 years, 150 Mpc in today's measure, and stopped. Galaxies still prefer that distance
float bell(vec2 p){vec2 g=p/430.,i=floor(g-.5);float s=0.;for(int k=0;k<4;k++){vec2 c=i+vec2(k&1,k>>1);vec3 h=hash33(vec3(c,3.7));vec2 q=(c+.5+(h.xy-.5)*.5)*430.-p;float r=length(q),u=sat(uBell.x*1.5-h.z*.5),R=147.*(1.-(1.-u)*(1.-u)),w=6.+9.*(1.-u);s+=(exp(-sq((r-R)/w))*(.55+.9*(1.-u))+.35*exp(-sq(r/22.))*smoothstep(.0,.1,u)+.16*smoothstep(R,R*.55,r)*(1.-u))*smoothstep(0.,.06,u);}return s;}
void main(){vec3 rd=ray();float dn=dot(rd,uN);vec2 du=vec2(dot(rd,uU),dot(rd,uV))/(uBox*dn);float ob=1./max(abs(dn),.2);vec3 c=vec3(0.);float shore=1.,dry=0.;
#ifndef HORIZON
 if(uVoid.w>0.){float n=dot(uVoid.xyz,uN);vec2 dc=vec2(dot(uVoid.xyz,uU),dot(uVoid.xyz,uV))/(uBox*n),q=du-dc;float r=length(q),R=uVoid.w/(abs(n)*uBox)*(1.+.75*(nzl(vec3(normalize(q)*.17,.37),0.).r-.5)),s=sqrt(max(r*r-R*R*.30,r*r*.25))/r;du=dc+q*s;dry=smoothstep(R*1.55,R*.72,r);shore=smoothstep(R*.66,R*1.0,r)*(1.+1.3*exp(-sq((r-R*1.45)/(R*.40))));}                // everything has drained outward into the walls
#endif
 vec2 gx=dFdx(du)*exp2(uSoft),gy=dFdy(du)*exp2(uSoft);
#ifdef HORIZON
 float b=dot(uRel,rd),q=dot(uRel,uRel)-b*b;
#endif
 for(int i=0;i<uCount;i++){vec4 P=uPl[i];vec2 uv=uC+du*P.x+uPo[i].xy;float v=textureGrad(uTex,vec3(uv,P.y),gx*P.x,gy*P.x).r;float w=P.z*step(0.,P.x*dn);
  if(uLoose>0.){float far=smoothstep(.34,.50,length(uv-uPo[i].xy));if(far>0.)v=mix(v,loose(uTex,uMean,uv,P.y,gx*P.x,gy*P.x,.27),far);}
#ifndef HORIZON
  if(uMod>0.){vec2 ub=(uv-uPo[i].xy)*.25,bx=gx*P.x*.25,by=gy*P.x*.25;float fb=smoothstep(.34,.50,length(ub)),B=fb<1.?textureGrad(uTexB,vec3(ub,0.),bx,by).r:0.;if(fb>0.)B=mix(B,loose(uTexB,uMeanB,ub,0.,bx,by,.27),fb);v+=(B-uMeanB)*uMod*.85-.02*uMod;}   // the fine run is laid out along the walls of the large one, which later takes over
#endif
  float g=uGrow;
#ifdef HORIZON
  float t=P.x/dn;float r=sqrt(max(q+sq(t+b),0.))/uR;w*=smoothstep(1.,.965,r);
  if(P.w>.5){v=loose(uTex,uMean,uv,P.y,gx*P.x,gy*P.x,.31);
   if(uBig<.75){vec2 u3=(uv-uPo[i].xy)*1.9,x3=gx*P.x*1.9,y3=gy*P.x*1.9;float s3=smoothstep(.34,.50,length(u3)),f0=s3<1.?textureGrad(uTex,vec3(u3,0.),x3,y3).r:0.;
    if(s3>0.)f0=mix(f0,loose(uTex,uMean,u3,0.,x3,y3,.27),s3);v=mix(f0,v,smoothstep(.10,.75,uBig));}}                 // at first the very slab, at the very scale, that the nearer web was showing
                     // r = comoving distance / horizon = look-back
  float vb=1.;if(P.w>.5){float B=textureLod(uTex,vec3(uv*.23+.21,mod(P.y+2.,8.)),1.).r,B2=textureLod(uTex,vec3(mat2(.6,.8,-.8,.6)*uv*.087+.47,mod(P.y+6.,8.)),1.5).r;vb=(mix(.05,.85,smoothstep(uMean-.08,uMean+.15,B))+2.3*smoothstep(uMean+.08,uMean+.34,B))*mix(.42,1.50,smoothstep(uMean-.07,uMean+.17,B2));vb=mix(1.,vb,sqrt(uBig));}   // structure on four times the scale, exaggerated: the eye needs walls and voids to read depth
  g*=mix(1.18,.42,smoothstep(0.,.95,r));float push=9.;if(uBub.w>0.){push=length((uRel+rd*t)/uR-uBub.xyz)-uBub.w;w*=smoothstep(0.,.02,push);}
#endif
  float l=uMean+(v-uMean)*g;
#ifdef HORIZON
  l=uMean+(l-uMean)*1.16-.040-(uDie>0.?uDie*(.75+.5*nzl(vec3(uv*3.1,.2),0.).r):0.);
#endif
                                                             // structure grows in log-density
  float m=textureLod(uTex,vec3(uv,P.y),5.2).r;float hot=smoothstep(uMean,uMean+.25,m);
  float lo=.80;
#ifdef HORIZON
  lo=mix(.74,.88,smoothstep(.35,1.,r));
#endif
  float x=max(l-uMean*lo-dry*.42,0.)/(1.-uMean*lo);float x2=x*x;
  vec3 e=vec3(.030,.12,.42)*x*1.0+mix(vec3(.10,.24,.80),vec3(.86,.30,.12),hot)*x2*2.4+vec3(1.,.66,.36)*x2*x2*x*6.5;
#ifdef HORIZON
  vec3 far=mix(vec3(.34,.50,1.),vec3(.95,.34,.12),smoothstep(.45,.88,r));float y=dot(e,vec3(.3,.5,.2));e=mix(e,far*y*1.9,smoothstep(.12,.62,r));
  e*=mix(1.05,.95,smoothstep(.0,.9,r))*mix(1.,.10,smoothstep(.70,.95,r))*vb;if(uFront.y>0.){float a=(push-uFront.x)/.085;e+=(vec3(1.,.72,.42)*exp(-a*a*.35)*.13+vec3(1.,.34,.16)*smoothstep(1.,-3.,a)*exp(min(a,0.)*.16)*.22)*uFront.y*(x*2.6+.05);}
  e=mix(e,dot(e,vec3(.4,.4,.2))*vec3(1.5,.42,.12),smoothstep(0.,.34,uDie));
#endif
#ifndef HORIZON
  float M=textureLod(uTex,vec3(uv+vec2(.13,.41),mod(P.y+3.,8.)),6.).r;                             // second, larger-scale field: walls and great voids
  e*=mix(.20,1.95,smoothstep(uMean-.08,uMean+.15,m))*mix(.26,2.05,smoothstep(uMean-.07,uMean+.14,M));
  e*=mix(1.12,.40,smoothstep(.12,.95,length(du*P.x)*uBox/max(abs(P.x)*2.2,1.)))*mix(vec3(1.),vec3(.62,.74,1.05),smoothstep(.95,1.6,P.w));   // light falls off to the sides; far slabs sink into blue
#endif

#ifndef HORIZON
  if(uBell.y>0.&&P.z>.10){float s=bell((uC+du*P.x)*uBox);e=e*mix(1.,.34+3.6*s,uBell.y)+vec3(.24,.46,1.)*s*uBell.y*(.050+.70*x);}
#endif
  c+=e*w;}
 o=vec4(c*uK*uTone*min(ob,2.)*gate()*shore,1.);}`;
const PTS = COMMON + `layout(location=0) in vec3 aP;layout(location=1) in vec2 aD;
uniform vec3 uRight,uUp,uFwd,uC,uN,uU,uV;uniform vec2 uShift;uniform float uPx,uK,uBox,uRef,uHole,uRep,uFar;uniform vec4 uGate,uVoid;uniform vec3 uObs;out vec3 vC;
void main(){float z0=aP.z-uC.z;z0-=floor(z0-uFar+1.);                                       // wrap along the slab axis: keep (far-1, far]
 float rep=uRep+floor(uC.z+z0+1e-6);vec2 of=fract(rep*vec2(${GOLD}));vec2 xy=fract(aP.xy-uC.xy+of+.5)-.5;
 vec3 d=(uU*xy.x+uV*xy.y+uN*z0)*uBox;if(uVoid.w>0.){vec3 q=d-uVoid.xyz;float r=length(q),R=uVoid.w*(.82+.36*hash13(floor(normalize(q+.01)*2.2)+3.));d=uVoid.xyz+q/max(r,.01)*pow(pow(r,5.)+pow(R,5.),.2);}float z=dot(d,uFwd);vec2 n=vec2(dot(d,uRight)/dot(uRight,uRight),dot(d,uUp)/dot(uUp,uUp))/z+uShift;
 bool cull=z<uRef*.02||abs(n.x)>1.03||abs(n.y)>1.03;gl_Position=cull?vec4(9,9,9,1):vec4(n,0,1);
 float w=smoothstep(uBox*.98,uBox*.55,z);if(uHole>0.)w*=smoothstep(uHole*.45,uHole,length(d-uObs));
 float L=(.010+.55*pow(aD.y,9.)+.12*aD.x*aD.x)*uK*w*min(sq(uRef/z),7.)*smoothstep(uRef*.02,uRef*.25,z);
 float s=(1.05+min(sqrt(L)*1.3,4.))*uPx;gl_PointSize=s*2.;vC=mix(vec3(.62,.74,1.),vec3(1.,.82,.60),smoothstep(.05,.45,aD.x))*min(L*1.6,5.)*mix(uGate.w,1.,smoothstep(.72,1.42,length((n-uGate.xy)*vec2(length(uRight)/length(uUp)*.80,1.))/uGate.z));}`;
const PFS = `in vec3 vC;out vec4 o;void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);o=vec4(vC*max(exp(-r*4.2)-.015,0.),1.);}`;
const CMB = COMMON + RAY + `out vec4 o;uniform sampler2D uMap;uniform mat3 uGal;uniform float uK;
vec3 pal(float t){vec3 c=mix(vec3(.01,.04,.24),vec3(.05,.26,.70),smoothstep(.14,.40,t));c=mix(c,vec3(.93,.82,.60),smoothstep(.40,.55,t));c=mix(c,vec3(1.,.42,.07),smoothstep(.55,.72,t));return mix(c,vec3(.55,.03,.015),smoothstep(.74,.93,t));}
uniform vec4 uBub,uHit;uniform sampler3D uNoise;vec3 smp(vec3 n,float fp){vec3 g=uGal*n;vec2 uv=vec2(fract(atan(g.y,g.x)/(2.*PI)),acos(clamp(g.z,-1.,1.))/PI);float t=textureLod(uMap,uv,log2(max(fp*float(textureSize(uMap,0).y)/PI,1.))).r,lw=log2(max(fp*13.*128.*.55,1.));   // fp: pixel footprint on the unit sphere
 t+=(textureLod(uNoise,g*13.,lw).r-.5)*.34+(textureLod(uNoise,g*27.+.4,lw+1.).a-.5)*.20;return pal(t);}                 // degree-scale grain finer than WMAP resolves, added statistically
vec3 wall(vec3 pc,vec3 rd,float q1,float sg,float mu,float pw,float fp){vec3 s=vec3(0.);if(mu>.25)s=5.*smp(normalize(pc+rd*sg*mu),fp);        // at the very limb one pixel spans many cells of the map: several samples across it. Farther in, one is as good and takes half the time
 else for(int k=0;k<5;k++){float x=min(q1+(float(k)-2.)*.24*pw,.99995);s+=smp(normalize(pc*(x/max(q1,1e-4))+rd*sg*sqrt(1.-x*x)),fp*.7);}return s*.2;}
float kept(vec3 p,float w){return uBub.w>0.?smoothstep(-w,w,length(p-uBub.xyz)-uBub.w):1.;}                          // the neighbour has pushed this part of the shell in
float rings(vec3 p){if(uHit.x<=0.)return 1.;float a=acos(clamp(dot(p,normalize(uBub.xyz)),-1.,1.)),d=uHit.y-a;return 1.+uHit.x*(3.4*exp(-sq(d/.075))+smoothstep(0.,.25,d)*exp(-max(d,0.)*1.1)*(.9*cos(d*17.)+.35*cos(d*41.)));}   // what cosmologists look for in the sky: circles left by a collision
void main(){vec3 rd=ray();float b=dot(uCam,rd);vec3 pc=uCam-b*rd;float q=dot(pc,pc),q1=sqrt(q);float pw=uPix*max(-b,.1);
 float cov=sat((1.-q1)/pw+.5);float mu=sqrt(max(1.-q,0.));bool inside=dot(uCam,uCam)<1.;
 float gr=uPix/sqrt(max(mu,.10));vec3 c=vec3(0.);
 if(cov>0.){vec3 pf=pc+rd*mu;float kf=kept(pf,pw),rf=rings(pf);if(kf>0.)c=wall(pc,rd,q1,1.,mu,pw,gr*(-b+mu))*(.007+.78*pow(1.-mu,4.1)+.022*max(rf-1.,0.))*max(rf,0.)*kf*cov;}                // far wall
 float wn=1.40*pow(1.-mu,4.5)-.002;if(!inside&&b<0.&&cov>0.){vec3 pn=pc-rd*mu;float rn=rings(pn),kn=kept(pn,pw)*cov*max(rn,0.)*(max(wn,0.)+max(.018*(rn-1.),0.));if(kn>.0004)c+=wall(pc,rd,q1,-1.,mu,pw,gr*max(-b-mu,.02))*kn;}   // near wall, seen only toward the limb
 float g=max(q1-1.,0.);c+=vec3(1.,.46,.17)*(exp(-g*34.)*.20+exp(-g*7.)*.030)*(1.-cov)*kept(pc/max(q1,1.),.10);
 float y=dot(c,vec3(.35,.45,.2));c=mix(c,y*vec3(1.6,.20,.03),smoothstep(0.,.45,uHit.w))*sq(1.-uHit.w);o=vec4(c*uK,1.);}`;
// ---- the same run once more, in three dimensions and with one great knot at its centre: the camera flies along a filament into it.
// Two pictures of the same matter: a volume (log density, 192 cells a side) for the threads, and halo points for the beads on them.
const KV = COMMON + RAY + NOISE + `out vec4 o;uniform mediump sampler3D uVol,uFine;uniform mat3 uM;uniform vec3 uRel,uSkin,uPal;uniform float uK,uSeen,uLay,uLoom;uniform vec4 uWave,uVoid;uniform int uN;
float den(vec3 p,float l){return textureLod(uVol,uM*p+.5,l).r;}                       // uRel: the camera from the knot, Mpc. rho / mean = 10^(3.4 v - 1)
// blurred copies of a log density lose their peaks, and with them the light: at level 3 nothing would be left. Measured on this volume, a contrast higher by so much per level gives it back.
// The picture is set for the 48 steps of the High level (sh: the scale it reads there); fewer steps, read from blurrier copies, are brought to the same light
float full(float v,float l,float h){return .236+(v-.236)*(1.+l*(.19-l*(.02-.035*l)))/(1.+h*(.19-h*(.02-.035*h)));}
float den2(vec3 p,float s,float sh){vec3 b=uM*p;float l=clamp(log2(s*.5),0.,3.),lf=clamp(log2(s*1.6),0.,3.),v=full(textureLod(uVol,b+.5,l).r,l,clamp(log2(sh*.5),0.,3.));vec3 q=(b*378.139+vec3(33.6,28.8,132.))/vec3(67.2,86.4,172.8),e=min(q,1.-q);float w=smoothstep(0.,.10,min(e.x,min(e.y,e.z*2.)))*smoothstep(5.,2.5,s);return w>0.?mix(v,full(textureLod(uFine,q,lf).r,lf,clamp(log2(sh*1.6),0.,3.)),w):v;}      // along the thread a second volume, three times finer
float open(vec3 p){vec3 q=p-uVoid.xyz;float r=length(q);return smoothstep(uVoid.w*.62,uVoid.w*1.25,r*(1.+.5*(nzl(q/max(r,.1)*.21+.3,0.).r-.5)));}
void main(){vec3 rd=ray();float b=dot(uRel,rd),q=dot(uRel,uRel)-b*b,h=uSeen*uSeen-q;o=vec4(0.,0.,0.,1.);if(h<=0.)return;h=sqrt(h);float t0=max(-b-h,.6),t1=-b+h;if(uLay>0.){float a=dot(rd,uSkin),m=-dot(uRel,uSkin)/a,s=2.2/sqrt(uLay)/a;t0=max(t0,m-s);t1=min(t1,m+s);}if(t1<=t0)return;
 float n=float(uN),j=ign(gl_FragCoord.xy),L=t1-t0,near=smoothstep(260.,60.,t0+L*.2);vec3 c=vec3(0.);
 for(int i=0;i<uN;i++){float x=(float(i)+j)/n,g=mix(x,x*x*x*.55+x*x*.45,near),dg=mix(1.,x*x*1.65+x*.9,near)*L/n,t=t0+L*g;vec3 p=uRel+rd*t;float r=length(p),v=den2(p,max(dg*.42,t*uPix*2.),max(dg*n*.00875,t*uPix*2.));
  float fp=t*uPix*2.,fib=1.;if(fp<1.6&&v>.335){float X=(float(i)+.5)/n,tc=t0+L*mix(X,X*X*X*.55+X*X*.45,near);vec3 pc=uRel+rd*tc;gW=max(fp,.35);vec4 a=nzl(pc*.026+.6,.026);vec3 q=pc+(a.rga-.5)*13.;float s=1.-abs(2.*a.g-1.),u=1.-abs(2.*nzl(q*.083,.083).g-1.),k=smoothstep(1.6,.25,fp)*smoothstep(.335,.46,v),r=s*s*s*.6+u*u*.4;fib=mix(1.,.42+2.5*r*r,k);v-=((1.-r)*.13-.045)*k;}float y=max(v-.38,0.)*1.65;if(y<=0.)continue;float w=smoothstep(uSeen,uSeen*.45,r)*exp(-sq(dot(p,uSkin))*uLay)*smoothstep(.10,.45,t/uLoom);if(uVoid.w>0.)w*=open(p)*(1.+1.5*exp(-sq((length(p-uVoid.xyz)-uVoid.w*1.35)/(uVoid.w*.35))));
  float y2=y*y;vec3 e=vec3(.06,.17,.52)*y*sqrt(y)*sq(1.-min(y,1.))*1.7+vec3(1.,.25,.055)*y2*y*2.6*uPal.x+vec3(1.,.62,.26)*y2*y2*y*9.;if(uWave.y>0.)e+=(vec3(.42,.70,1.)*y+vec3(.9,.95,1.)*y2*2.)*exp(-sq((r-uWave.x)/(uWave.z*1.25)))*uWave.y*2.4;
  e*=mix(vec3(1.),vec3(.50,.66,1.15),smoothstep(60.,420.,t));c+=e*w*dg*fib*(1.+1.6*exp(-r*r*.0022));}
 c*=.10;
 // the sound: a shell that runs out from the knot and stops. Seen from outside only its rim adds up to a ring
 if(uWave.y>0.){float R=uWave.x,W=uWave.z,k=R*R-q;float s=sqrt(max(k,0.)),mu=sqrt(max(k/(R*R),0.)+2.2*W/R),rim=k>0.?1.:exp(-sq((sqrt(q)-R)/W));
  for(int i=0;i<2;i++){float t=-b+(i==0?-s:s);if(t<=.5)continue;vec3 p=uRel+rd*t,d=p/R;float v=den(p,.6)*.5+den(p*(1.-W*.5/R),.6)*.5,y=max(v-.27,0.)*1.4;gW=.004;float m=nzl(d*1.35+.2,1.4).r*.6+nzl(d*4.1,4.).a*.4;
   c+=mix(vec3(.10,.30,.95),vec3(.80,.93,1.),sat(y*1.7+uWave.w))*rim*min(1./mu,2.6)*smoothstep(1.,.25,mu)*(.012+1.1*y*y+.5*uWave.w*m*m)*(.35+1.3*m)*uWave.y*smoothstep(.5,W*2.+4.,t);}}
 o=vec4(c*uK,1.);}`;
const KP = COMMON + `layout(location=0) in vec3 aP;layout(location=1) in vec2 aD;uniform mat3 uM,uB;uniform vec3 uRight,uUp,uFwd,uRel,uCtr,uSkin;uniform vec2 uShift;uniform float uPx,uK,uRef,uSeen,uLay,uBig;uniform vec4 uWave,uVoid;out vec3 vC;
void main(){vec3 c=uM*uCtr,x=aP-.5;x=fract(x-c+.5)-.5;float e=smoothstep(.5,.34,max(max(abs(x.x),abs(x.y)),abs(x.z)));vec3 p=uB*(x+c),d=p-uRel;float z=dot(d,uFwd),l=length(d),r=length(p);
 vec2 n=vec2(dot(d,uRight)/dot(uRight,uRight),dot(d,uUp)/dot(uUp,uUp))/z+uShift;bool cull=z<.4||e<=0.||abs(n.x)>1.05||abs(n.y)>1.05;gl_Position=cull?vec4(9,9,9,1):vec4(n,0,1);
 e*=smoothstep(uSeen,uSeen*.45,r)*exp(-sq(dot(p,uSkin))*uLay)*smoothstep(.4,5.,l);if(uVoid.w>0.)e*=smoothstep(uVoid.w*.70,uVoid.w*1.35,length(p-uVoid.xyz));
 float s=uWave.y>0.?exp(-sq((r-uWave.x)/(uWave.z*1.3))):0.,D=aD.x*aD.x,L=(.008+.03*aD.x+1.3*pow(aD.y,40.)*(.3+aD.x)+.10*pow(aD.y,6.)*D)*min(sq(uRef/l),9.)*e*(1.+uWave.y*s*9.);
 float w=(1.+min(sqrt(L)*1.5,uBig))*uPx;gl_PointSize=w*2.;vC=mix(mix(vec3(.66,.78,1.),vec3(1.,.72,.42),smoothstep(.12,.55,aD.x+.25*(aD.y-.5))),vec3(.66,.88,1.),s*min(uWave.y,1.)*.8)*min(L*1.7,4.)*uK;}`;
export class Cosmos {
  constructor() { this.p = new Program('web-slabs', RECT_VS, PLANES); this.h = new Program('web-horizon', RECT_VS, PLANES, { HORIZON: 1 }); this.s = new Program('web-points', PTS, PFS); this.c = new Program('cmb', RECT_VS, CMB); this.kv = new Program('knot-volume', RECT_VS, KV); this.kp = new Program('knot-points', KP, PFS); }
  init(lv) { this.lv = lv.map(l => ({ ...l, n: l.pts.byteLength / 8, vao: vao([{ data: l.pts, attrs: [[0, 3, gl.UNSIGNED_SHORT, true, 8, 0], [1, 2, gl.UNSIGNED_BYTE, true, 8, 6]] }]) })); }
  // 192 slices in one picture, 14 to a row
  async volume(blob, pace) {
    const N = 192, T = 14, all = await createImageBitmap(await blob, { colorSpaceConversion: 'none' }), t = this.vol = tex3D(N, N, N, 'r8', null, { mips: true, wrap: 'repeat' });
    for (let z = 0; z < N; z += 8) { const b = await Promise.all([0, 1, 2, 3, 4, 5, 6, 7].map(i => piece(all, (z + i) % T * N, Math.floor((z + i) / T) * N, N, N))); await pace?.(); gl.bindTexture(gl.TEXTURE_3D, t.tex); b.forEach((m, i) => { m.put(b => gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, z + i, N, N, 1, gl.RED, gl.UNSIGNED_BYTE, b)); m.close(); }); }
    all.close(); await pace?.(); mip(t);
  }
  async thread(blob, pace) {
    const W = 112, H = 144, N = 288, T = 16, all = await createImageBitmap(await blob, { colorSpaceConversion: 'none' }), t = this.fine = tex3D(W, H, N, 'r8', null, { mips: true });
    for (let z = 0; z < N; z += 8) { const b = await Promise.all([0, 1, 2, 3, 4, 5, 6, 7].map(i => piece(all, (z + i) % T * W, Math.floor((z + i) / T) * H, W, H))); await pace?.(); gl.bindTexture(gl.TEXTURE_3D, t.tex); b.forEach((m, i) => { m.put(b => gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, z + i, W, H, 1, gl.RED, gl.UNSIGNED_BYTE, b)); m.close(); }); }
    all.close(); await pace?.(); mip(t);
  }
  beads(buf) { this.kn = buf.byteLength / 8; this.ka = vao([{ data: buf, attrs: [[0, 3, gl.UNSIGNED_SHORT, true, 8, 0], [1, 2, gl.UNSIGNED_BYTE, true, 8, 6]] }]); }
  // rel: camera from the knot in Mpc, B: box -> world (columns, Mpc), ctr: what the points are gathered round, wave: [radius, light, width, heat], hollow: [centre, radius]
  knot(f, pipe, { rel, B, ctr, k, seen, lay = 0, ref, wave = [1, 0, 8, 0], hollow = [0, 0, 0, 0], loom = 1, big = 2.2 }) {
    if (k <= .002 || !this.vol || !this.fine) return; const L = this.lv[0].box, M = mT(B).map(v => v / L), W = B.map(v => v * L), u = { ...f.rayU, uM: M, uB: W, uRel: rel, uSkin: f.fwd, uSeen: seen, uLay: lay ? 1 / (lay * lay) : 0, uWave: wave, uVoid: hollow, uK: k, uLoom: loom, uPal: [1, 1, 1] };
    pipe.beginLayer(f.q.layer); blend.off(); this.kv.use({ ...u, uRect: [-1, -1, 1, 1], uCam: [0, 0, 0], uVol: this.vol, uFine: this.fine, uNoise: f.noise, uN: f.q.neb * 2 }); quad(); pipe.endLayer();
    blend.add(); this.kp.use({ ...u, uFwd: f.fwd, uCtr: ctr, uPx: f.px, uRef: ref, uBig: big }); gl.bindVertexArray(this.ka); const g = 110000, n = this.kn - g; gl.drawArrays(gl.POINTS, 0, Math.floor(g * f.q.web)); gl.drawArrays(gl.POINTS, g, Math.floor(n * f.q.web));
  }
  frame(cam, n) { // slab axis n (unit, toward the camera), in-plane axes, camera coordinates in double precision
    const a = V.norm(V.cross([0, 1, 0], n)), b = V.cross(n, a), u = V.add(V.mul(a, .819), V.mul(b, .574)), v = V.add(V.mul(b, .819), V.mul(a, -.574));      // turned by 35 degrees: walls parallel to the frame would look built
    return { n, u, v, c: [V.dot(cam, u), V.dot(cam, v), V.dot(cam, n)] };
  }
  web(f, i, { cam, axis, D, k, soft = 0, hole = 0, points = 1, gate = [0, 0, 1, 1], bell = [0, 0], young = 0, hollow = [0, 0, 1, 0], soon = 0 }) {
    if (k <= 0) return; const L = this.lv[i], box = L.box, F = this.frame(cam, axis), dz = box / 8, pl = [], po = [], fr = v => v - Math.floor(v);
    const count = Math.min(NP, f.q.planes), far = D * 2.6, k0 = Math.floor(F.c[2] / dz - .5), mid = Math.max(count * .5, 1.02 * D / dz), j0 = Math.max(0, Math.ceil(mid - count * .5)), one = soon ? smooth(Math.log(i ? 480 : 190), Math.log(i ? 900 : 560), Math.log(D)) : smooth(Math.log(i ? 900 : 600), Math.log(i ? 1500 : 1300), Math.log(D));      // the slabs around the subject; from afar a single one, which the horizon web then takes over unchanged
    const out = soon ? smooth(Math.log(150), Math.log(600), Math.log(D)) : smooth(Math.log(600), Math.log(2000), Math.log(D));      // soon: when the camera leaves in a hurry, one slab must carry the picture early, or its scale would jump
    for (let n = 0; n <= count; n++) { const j = n < count ? j0 + n : k0; if (n === count && (k0 >= j0 && k0 < j0 + count || pl.length >= NP * 4)) break;      // the slab around home carries the picture from afar: it is always among them, or the web would blink
      const kk = k0 - j, h = (kk + .5) * dz - F.c[2], d = -h, rep = Math.floor(kk / 8), u = d / D; let w = smooth(.12, .55, u) * (.85 * Math.exp(-(((u - 1.02) / .24) ** 2)) + .20 * Math.exp(-(((u - 1.15) / .75) ** 2))) * (1 - smooth(far * .6, far, d)) * (1 - smooth(.72, 1, Math.max(0, d / dz - mid) / (count * .5 - .5))) * (mid > count * .5 ? 1 - smooth(.72, 1, Math.max(0, mid - d / dz) / (count * .5 - .5)) : 1);
      w = kk === 0 ? lerp(w, 1.25, one) : i ? w * (1 - one) : w * Math.exp(-4.5 * out) * (1 - smooth(.8, 1, out));                   // the eye judges ratios, so the other layers must fade by ratios
      w *= 1 - smooth(i ? 1.12 : 1.2, i ? 1.85 : 2.2, box / 2048 / (d * 6.4e-4)); if (w < .003) continue;                    // a slab so close that its texels show stays out
      pl.push(h, ((kk % 8) + 8) % 8, w, u); po.push(fr(rep * GOLD[0]) * -1, fr(rep * GOLD[1]) * -1, 0, 0);
    }
    if (!pl.length) return;
    const base = { ...f.rayU, uN: F.n, uU: F.u, uV: F.v, uBox: box, uK: k };
    blend.add(); this.p.use({ ...base, uRect: [-1, -1, 1, 1], uCam: [0, 0, 0], uTex: L.tex, uPl: pl, uPo: po, uC: [F.c[0] / box, F.c[1] / box], uLoose: 1, uBell: bell, uTexB: this.lv[1].tex, uMeanB: this.lv[1].mean, uMod: i ? 0 : smooth(Math.log(620), Math.log(1500), Math.log(D)), uNoise: f.noise, uGrow: 1.12 * (1 - .62 * young), uMean: L.mean, uTone: .58 * Math.min(1.3, Math.sqrt(dz / D * 5)), uCount: pl.length / 4, uSoft: soft + 5.5 * young, uGate: gate, uVoid: hollow }); f.soft ? f.soft(quad) : quad();
    if (points > 0) {
      this.s.use({ ...base, uFwd: f.fwd, uC: F.c.map(v => fr(v / box)), uRep: Math.floor(F.c[2] / box), uFar: .02, uObs: V.mul(cam, -1), uPx: f.px, uK: k * points, uRef: D * .75, uHole: hole, uGate: gate, uVoid: hollow });
      gl.bindVertexArray(L.vao); gl.drawArrays(gl.POINTS, 0, Math.floor(L.n * f.q.web));
    }
  }
  // slices through the whole light-cone; R = comoving radius of the horizon
  horizon(f, { cam, axis, R, k, big, die = 0, bub = [0, 0, 0, 0], front = [0, 0] }) {
    if (k <= 0) return; const L = this.lv[1], box = L.box * 1.9, F = this.frame(cam, axis), pl = [], po = [], cnt = 9, fr = v => v - Math.floor(v);
    for (let j = 0; j < cnt; j++) { const z = j === 4 ? L.box / 16 : (j - (cnt - 1) / 2) / cnt * 1.75 * R, h = z - F.c[2], d = -h, w = (j === 4 ? 1.75 : .075 * big * big) * smooth(0, R * .35, d) * (1 - smooth(.45, .9, box / 2048 / (Math.max(d, 1) * 6.4e-4))); if (w <= 0) continue; pl.push(h, (j * 3) % 8, w, j === 4 ? 1 : 0); po.push(fr(j * GOLD[0]), fr(j * GOLD[1]), 0, 0); }
    if (!pl.length) return; blend.add(); this.h.use({ ...f.rayU, uRect: f.rect(f.obj('universe').rel, 1.02) || [-1, -1, 1, 1], uCam: [0, 0, 0], uRel: cam, uR: R, uN: F.n, uU: F.u, uV: F.v, uBox: box, uK: k, uTex: L.tex, uVoid: [0, 0, 1, 0], uPl: pl, uPo: po, uC: [F.c[0] / box, F.c[1] / box], uGrow: 1.35, uMean: L.mean, uTone: 1, uCount: pl.length / 4, uSoft: -.25, uGate: [0, 0, 1, 1], uLoose: 0, uBig: big, uNoise: f.noise, uDie: die, uBub: bub, uFront: front }); f.soft ? f.soft(quad) : quad();
  }
  cmb(f, o, tex, gal, k, hit = {}) {
    const r = f.rect(o.rel, 1.5); if (!r || k <= 0) return; blend.add();
    this.c.use({ ...f.rayU, uRect: r, uCam: o.cam, uMap: tex, uNoise: f.noise, uGal: gal, uK: k, uBub: hit.bub || [0, 0, 0, 0], uHit: hit.ring || [0, 0, 0, 0] }); quad();
  }
}
