// The moving things between the bodies: magnetic field lines and streams of solar wind, matter flying past the lens,
// long rivers of gas, and expanding blast clouds. All of them are functions of the film's clock, so they also run backwards.
import { gl, Program, quad, blend, squares } from '../gl.js';
import { COMMON, RECT_VS, FULL_VS, RAY, NOISE } from '../glsl.js';
import { V, smooth, clamp, lerp } from '../math.js';
const OCC = `uniform vec4 uOcc[2];
// what lies behind one of these spheres (centre relative to the camera, radius) is hidden by it
float occ(vec3 p){float v=1.,d=length(p);vec3 r=p/d;for(int i=0;i<2;i++){vec4 s=uOcc[i];if(s.w<=0.)continue;float b=dot(s.xyz,r),q=length(s.xyz-r*b)/s.w;if(b>0.&&d>b-sqrt(max(1.-q*q,0.))*s.w)v*=smoothstep(.992,1.008,q);}return v;}
`;
const LENS = `uniform vec3 uRight,uUp,uFwd;uniform vec2 uShift;uniform float uPix,uTime;
`;
export const PRJ = OCC + LENS + `vec4 prj(vec3 p){float z=dot(p,uFwd);return vec4(dot(p,uRight)/dot(uRight,uRight)+uShift.x*z,dot(p,uUp)/dot(uUp,uUp)+uShift.y*z,0.,z);}
`;
const NOOCC = [0, 0, 0, 0, 0, 0, 0, 0];
const occ = o => { if (!o || !o.length) return NOOCC; const a = o.flat(); while (a.length < 8) a.push(0); return a.slice(0, 8); };

// ---- lines of force -----------------------------------------------------------------------------------------
// uBody: radius at which the lines enter the body, how much taller it must be made to be a sphere again (flattened planets), size of
// the lights where they land; with the last one set and uSpots true the same places are drawn as patches of glow lying on the ground.
const LVS = COMMON + PRJ + `uniform int uMode,uSeg;uniform bool uSpots;uniform vec3 uCam,uSun,uBody;uniform mat3 uAx;uniform float uW,uSeed,uK;uniform vec4 uA,uB;out vec4 v;out vec3 vP,vR;out float vK;
float near(float u){float m=u*2.-1.;return .5+m*(.10+.40*m*m);}      // most of the corners where the line bends
vec3 P(float u,vec3 h){
 if(uMode==0){ // dipole, squeezed on the day side and drawn into a tail by the wind (uB.x)
  float L=mix(uA.x,uA.y,h.x*h.x*.7+h.x*.3),ph=uB.y+(h.y-.5)*uA.w+uA.z,s0=asin(sqrt(min(uBody.x/L,1.))),th=mix(s0,PI-s0,u),r=L*sq(sin(th));vec3 p=uAx*(r*vec3(sin(th)*cos(ph),sin(th)*sin(ph),cos(th)));
  if(uB.x>0.){float x=dot(p,uSun),l=max(length(p)-1.,0.);p+=uSun*x*mix(.16*uB.x*l,-.10*uB.x*l/(1.+.10*uB.x*l),smoothstep(-.55,.55,x/length(p)));}
  if(uB.z>0.){float a=uB.z*(length(p)-1.);vec3 z=uAx[2];p=p*cos(a)+cross(z,p)*sin(a)+z*dot(z,p)*(1.-cos(a));}   // twisted field of a magnetar
  return p;}
 if(uMode==1){ // wind parting around an obstacle of radius uA.x: streamlines of potential flow as far as its widest place, and from there on along a tail that does not close.
  // Seen from inside, a round obstacle would turn them mostly along the line of sight, and they would look straight: so they are laid out in sheets behind the planet, and all of them part upward and downward
  float b=uA.x*mix(.02,uA.y,h.x),x=mix(uA.z,-uA.w,near(u)),y=max(x,0.),z=max(-x,0.),q=b*b+uA.x*uA.x*exp(-y*y/(uA.x*uA.x));for(int i=0;i<9;i++)q=b*b+q*uA.x*uA.x*uA.x/pow(q+y*y,1.5);q+=uA.x*.30*z*z/(z+uA.x);
  vec3 e1=normalize(cross(uSun,vec3(.1,1.,.2))),e2=cross(uSun,e1);float w=mix(1.5,7.,fract(h.y*2.));return uSun*x+e1*(dot(e1,uFwd)<0.?-w:w)+e2*((h.y<.5?-1.:1.)*sqrt(q)+.13*w);}
 // loops over an active region: circles through two spots of opposite polarity, leaning to every side. uB.xyz where, uB.w how wide, uA.x half-span, uA.y height/span, uA.z shear
 float k=floor(h.z*2.999)-1.,fz=fract(h.z*2.999),ta=uA.z+k*.75,sp=uA.x*(.62-.22*k*k+.12*k),a=sp*(.9+.2*fz),H=a*uA.y*(.22+1.15*h.y*h.y),R=(a*a+H*H)/(2.*H),f0=atan(a,R-H),f=mix(-f0,f0,u),x=R*sin(f),y=R*(cos(f)-1.)+H,le=(h.x-.5)*1.5,j=6.2831853*fract(h.x*17.);
 vec3 c=normalize(uB.xyz),e1=normalize(cross(c,vec3(.23,1.,.11))),e2=cross(c,e1);c=normalize(c+(e1*k+e2*(.3-.6*k*k))*uB.w*1.3);vec3 d=normalize(e2*cos(ta)+e1*sin(ta));d=normalize(d-c*dot(d,c));vec3 n=cross(c,d);
 vec2 sc=vec2(cos(j),sin(j))*uB.w*.16*fract(h.y*31.)*(u<.5?1.:-.7);sc*=smoothstep(.5,.0,min(u,1.-u))*1.;return normalize(c+d*(x+sc.x)+n*(y*sin(le)+sc.y))*(.998+y*cos(le));}
void main(){int id=uSpots?gl_InstanceID>>1:gl_InstanceID;vec3 h=hash33(vec3(float(id)*1.37+uSeed,uSeed*3.1+.7,float(id)*.113+2.3));vP=vec3(1.);vec3 St=uAx[2]*uBody.y;
 if(uMode==2)vP.z=.62+.38*sin(uTime*(.25+.5*h.x)+h.y*40.);
 if(uSpots){float u=float(gl_InstanceID&1);vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vec3 p=P(u,h),m=normalize(p),t=normalize(cross(m,vec3(.31,.2,.93))),r=p+m*.004+(t*c.x+cross(m,t)*c.y)*uBody.z*(.5+h.z)-uCam;v=vec4(c,h.z,h.y);vP.x=-1.;vec3 rc=r+m*.008;vR=rc+St*dot(rc,uAx[2]);vK=uK*vP.z;gl_Position=prj(r);return;}
 float u=float(gl_VertexID>>1)/float(uSeg),s=float(gl_VertexID&1)*2.-1.;if(uMode==0)u+=sin(u*6.2831853)*.055;
 vec3 a=P(u,h),r=a-uCam;float e=.0025;vec3 T=P(u+e,h)-P(u-e,h);float d=length(r),W=uW*(.5+h.z)*(uMode==2?.6+.9*sin(PI*u):1.);vec3 n=normalize(cross(T,r)+1e-9);float w=clamp(W,uPix*d*1.1,uPix*d*(uMode==2?16.:4.5));
 v=vec4(uMode==1?near(u):u,s,h.z,h.y);vP.x=w/(uPix*d);vP.y=h.x;vR=r+St*dot(r,uAx[2]);vK=uK*min(1.,W/w)*(uMode==2?.30+1.3*h.x*h.x:.35+1.1*h.z*h.x)*(uMode==0&&uB.w>0.?smoothstep(.25*uB.w,uB.w,d):1.);gl_Position=prj(r+n*s*w);}`          // a line that would whip across the lens fades before it gets there (uB.w);
const LFS = COMMON + OCC + `in vec4 v;in vec3 vP,vR;in float vK;out vec4 o;uniform vec3 uC0,uC1;uniform vec4 uP;uniform float uTime;uniform int uMode; // uP: pulses per line, speed, contrast, fade at the ends
void main(){
 if(vP.x<0.){float r=dot(v.xy,v.xy);if(r>1.)discard;o=vec4((uC0*exp(-r*3.)*.55+uC1*exp(-r*16.)*1.3)*(1.-r)*vK*(.7+.5*sin(uTime*(1.+2.*v.z)+v.w*30.))*occ(vR),1.);return;}
 float x=v.x*uP.x-uTime*uP.y*(.6+.8*v.z)+v.w*17.,p=pow(.5+.5*cos(6.2831853*x),6.),f=smoothstep(0.,max(uP.w,1e-4),v.x)*smoothstep(0.,max(uP.w,1e-4),1.-v.x);
 if(uMode==2){ // a bundle of strands that drift apart and close up again; hot gas glows at the feet, cooled gas rains down from the top
  float e=0.,px=1./vP.x,en=min(v.x,1.-v.x);for(int k=0;k<4;k++){float g=float(k),q=hash11(v.w*91.+g*7.3),at=.70*sin(v.w*40.+g*2.4+v.x*(1.6+g*.9))+.12*sin(v.x*17.+g*5.+uTime*.6),s=max(.05+.17*q*q,px*.75);e+=exp(-sq((v.y-at)/s))*min(1.,(.05+.17*q*q)/s)*(.25+.9*q)*(.55+.45*sin(v.x*(5.+9.*q)+g*3.+v.w*50.-uTime*(.5+q)));}
  float glow=e*(.40+1.9*exp(-en*13.))*smoothstep(0.,.018,en),t=fract(uTime*(.16+.12*v.z)+v.w*7.),on=step(.42,fract(v.w*23.)),b=.5+(fract(v.w*57.)>.5?.5:-.5)*t*t,back=(v.x-b)*(b>.5?-1.:1.),tail=.015+.14*t,ln=back>0.?exp(-back/tail)*.6:exp(-sq(back/.008))*.6,rain=on*ln*(exp(-sq((v.y-.3*sin(v.w*60.))/max(.10,px)))+.5*exp(-sq((v.y+.4*sin(v.w*90.))/max(.07,px))))*smoothstep(0.,.25,t)*smoothstep(1.,.9,t);
  o=vec4((mix(uC0,uC1,sat(e*.75+exp(-en*9.)*.5))*glow+mix(uC0,uC1,.55)*rain*2.4)*vK*vP.z*(1.-smoothstep(.85,1.,abs(v.y)))*occ(vR),1.);return;}
 float e=exp(-v.y*v.y*4.5)-.011;o=vec4(mix(uC0,uC1,sat(p*.8+.25*v.z))*(1.-uP.z+uP.z*p*2.6)*max(e,0.)*f*vK*occ(vR),1.);}`;

// ---- matter close to the lens ---------------------------------------------------------------------------------
// uKind 0 tumbling ice boulders lit by the Sun, 2 sparks and embers, 3 grains of ice between the blocks of Saturn's rings (uH: height of the ring plane, nearest and farthest they are drawn); falling diamonds (1) have a shader of their own
const MVS = COMMON + PRJ + `uniform mat3 uAx;uniform vec3 uOff,uVel,uBox,uH;uniform float uSize,uK;uniform int uKind;out vec2 q;out vec4 v;out float vL;
void main(){float id=float(gl_VertexID>>2);vec3 h=hash33(vec3(id*.713+.2,id*.137+1.9,id*.031+7.)),g=hash33(vec3(id*.217+4.,id*.519,3.3));
 vec3 p=(fract(h+uOff)-.5)*uBox;bool ice=uKind==3;if(uKind==0||ice)p.y=uH.x+(h.y-.5)*uBox.y*(ice?.30+.70*g.z:1.);vec3 r=uAx*p,vel=uAx*uVel;float sz=uSize*(uKind==0?min(.30*pow(g.x+.002,-.62),9.):ice?min(.42*pow(g.x+.004,-.52),5.):.5+g.x);
 vec3 e=abs(p)/uBox*2.;float f=smoothstep(1.,.75,max(e.x,e.z))*(uKind==0||ice?1.:smoothstep(1.,.75,e.y));
 vec4 A=prj(r),B=prj(r+vel);float z=min(A.w,B.w);if(ice)f*=smoothstep(uH.y,uH.y*1.6+.12,z)*smoothstep(uH.z,uH.z*.625,z)*min(1.,.5+z*.5);if(z<sz*1.02||f<=0.){gl_Position=vec4(9.,9.,9.,1.);return;}
 float ty=length(uUp),tx=length(uRight);vec2 a=A.xy/A.w*vec2(tx/ty,1.),b=B.xy/B.w*vec2(tx/ty,1.),d=b-a;if(uKind==0)d*=.0;float l=length(d);vec2 t=l>1e-6?d/l:vec2(1.,0.),n=vec2(-t.y,t.x);
 float px=uPix/ty*1.3,rs=uKind==2?min(sz/z/ty,px*2.4):sz/z/ty,w=max(rs,px);vec2 c=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.;vec2 s=(uKind==0?a:mix(a,b,c.x*.5+.5))+t*c.x*w+n*c.y*w;
 q=vec2(c.x*(1.+.5*l/w),c.y);v=vec4(ice?vec3(g.xy,p.y-uH.x):g,.5*l/w);vL=f*uK*min(1.,rs*rs/(w*w)*1.6)*(ice?1.:smoothstep(0.,.35,z/(sz*3.)-.34))/(1.+.8*l/w);gl_Position=vec4(s*vec2(ty/tx,1.),0.,1.);}`;
const MFS = COMMON + NOISE + `in vec2 q;in vec4 v;in float vL;out vec4 o;uniform vec3 uRight,uUp,uFwd,uSun,uCol;uniform float uTime;uniform int uKind;
void main(){vec2 p=vec2(sign(q.x)*max(abs(q.x)-v.w,0.),q.y);float r=length(p);
 if(uKind==0){float an=v.x*20.+uTime*(v.y-.5)*.9;p=mat2(cos(an),sin(an),-sin(an),cos(an))*p*vec2(1.,1.+.5*v.y);r=length(p);vec2 dp=p/max(r,1e-3);
  float R=.74+(textureLod(uNoise,vec3(dp*.16,v.x*3.),1.).r-.5)*.85+(textureLod(uNoise,vec3(dp*.42,v.y*3.),1.).a-.5)*.30,a=smoothstep(R,R-.07,r);if(a<=0.)discard;
  float hz=sqrt(max(1.-r*r/(R*R),0.));vec2 e=vec2(.030,0.);vec3 s1=vec3(p*.20,hz*.20+v.x*5.),s2=vec3(p*.62,hz*.5+v.y*5.);float n0=textureLod(uNoise,s1,1.5).r,nx=textureLod(uNoise,s1+e.xyy,1.5).r-n0,ny=textureLod(uNoise,s1+e.yxy,1.5).r-n0,m0=textureLod(uNoise,s2,1.).b,mx=textureLod(uNoise,s2+e.xyy*.7,1.).b-m0,my=textureLod(uNoise,s2+e.yxy*.7,1.).b-m0;
  vec3 N=normalize(vec3(p/R-vec2(nx,ny)*4.2-vec2(mx,my)*1.0,hz+.10));N.xy=mat2(cos(an),-sin(an),sin(an),cos(an))*N.xy;vec3 R0=normalize(uRight),U0=normalize(uUp),W=normalize(R0*N.x+U0*N.y-uFwd*N.z);float l=max(dot(W,uSun),0.),bk=pow(max(dot(uFwd,uSun),0.),3.);
  o=vec4(uCol*(l*1.25+.035+.30*bk*(1.-hz))*(.72+.55*m0)*a*vL,a*min(vL*1.6,1.));return;}
 if(r>1.)discard;float e=sq(1.-r);
 if(uKind==3){float a=(exp(-r*r*3.2)-.041)*min(vL*1.5,1.);o=vec4(uCol*mix(vec3(.94,.97,1.),vec3(1.,.98,.94),v.y)*(1.05+.75*v.x*v.x)*mix(.62,1.,smoothstep(-.8,.45,v.z))*(.95+.5*pow(max(dot(uFwd,uSun),0.),3.))*a,a);return;}
 o=vec4(uCol*mix(vec3(1.,.55,.25),vec3(1.,.9,.75),v.y)*(exp(-r*r*9.)+.12*e)*vL,0.);}`;

// ---- the ice of Saturn's rings --------------------------------------------------------------------------------
// Every block is a solid, packed together out of grains and frost and traced ray by ray: rounded lumps with an edge that ends softly, nearly white, for it is water. The Sun
// shines a little way into it and through its thin parts, and its dark side takes the glow of the planet and of all the ice around it. They are drawn from far to near and never faded:
// one that comes or goes does so by its size, far away. Near ones are smeared by their own motion: every pixel sees them at another moment of the exposure (uMove), and the soft layer they are drawn in averages the moments.
const IVS = COMMON + PRJ + `layout(location=0) in vec4 aP;layout(location=1) in vec4 aS;layout(location=2) in float aW;uniform vec3 uSun,uGlow,uMove;uniform vec4 uPl;out vec4 iD;flat out vec4 iC,iS,iG,iM;flat out vec4 vF[8];          // 13 of the 15 rows every device has to offer: the odd numbers ride in the fourth places
void main(){vec3 c=aP.xyz;float R=aP.w,D=length(c),px=uPix*D/length(uUp),Q=max(R,px*.8),s=min(Q/D,.9),k=sqrt(1.-s*s);vec3 w=c/D,X=normalize(cross(w,abs(w.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.))),Y=cross(X,w);vec2 e=(vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.)*(Q*k+px*1.5+length(uMove)*.5);
 vec3 d=c*k*k+X*e.x+Y*e.y;vec3 a=normalize(hash33(vec3(aS.x*91.,3.1,7.7))-.5);float g=aS.y,co=cos(g),si=sin(g);mat3 M=mat3(co)+(1.-co)*mat3(a*a.x,a*a.y,a*a.z)+si*mat3(0.,a.z,-a.y,-a.z,0.,a.x,a.y,-a.x,0.);
 iD=vec4(M*d/Q,min(1.,R*R/(Q*Q))*aW);iC=vec4(M*-c/Q,aS.x*37.);iS=vec4(M*uSun,px/Q);iG=vec4(M*uGlow,1.-exp(-D*.075));iM=vec4(M*uMove/Q,mix(.70,1.,smoothstep(-.8,.35,dot(c,uPl.xyz)-uPl.w)));vec3 ax=vec3(1.,.70+.28*aS.z,.62+.34*aS.w);
 for(int i=0;i<8;i++){vec3 h=hash33(vec3(aS.x*53.+float(i)*1.7,float(i)*3.3,aS.z*9.));float z=1.-(float(i)*2.+1.)/8.,f=float(i)*2.39996+aS.w*6.;vec3 n=normalize(vec3(sqrt(1.-z*z)*vec2(cos(f),sin(f)),z)+(h-.5)*.85);vF[i]=vec4(n,length(n*ax)*(.60+.30*h.x));}
 gl_Position=prj(d);}`;
const IFS = COMMON + NOISE + `in vec4 iD;flat in vec4 iC,iS,iG,iM;flat in vec4 vF[8];out vec4 o;uniform vec3 uCol;
#define vD iD.xyz
#define vC iC.xyz
#define vS iS.xyz
#define vG iG.xyz
#define vM iM.xyz
#define vI vec3(iC.w,iS.w,iD.w)
#define vE vec2(iG.w,iM.w)
float smx(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return max(a,b)+h*h*k*.25;}
#define EACH(X) X(0) X(1) X(2) X(3) X(4) X(5) X(6) X(7)
#define FACE(i) d=smx(d,dot(p,vF[i].xyz)-vF[i].w,.26);
float body(vec3 p){float d=length(p)-.93;EACH(FACE)return d;}      // written out: Direct3D cannot pick an input by a running number, and compiles all of it twice before it gives in
float rough(vec3 p){return body(p)+(nzl(p*.30+vI.x,.30).r-.5)*.34;}
float map(vec3 p){vec4 b=nzl(p*.95+vI.x*1.7,.95);return rough(p)+(b.r-.5)*.13-(b.g-.5)*.10;}       // lumps, and on them smaller lumps
float fine(vec3 p){vec4 a=nzl(p*2.7+vI.x,2.7);return map(p)+(gW>.05?0.:(a.r-.5)*.050-(a.g-.5)*.030);}
void main(){vec3 rd=normalize(vD),ro=vC+vM*(ign(gl_FragCoord.xy)-.5);float px=vI.y;gW=px;float b=dot(ro,rd),q=dot(ro,ro)-1.,h=b*b-q;float t=-b-sqrt(max(h,0.)),near=9.,tn=t,te=-b+sqrt(max(h,0.))+px;bool hit=false;
 #define CUT(i) {float dn=dot(rd,vF[i].xyz),x=(vF[i].w+.21+px-dot(ro,vF[i].xyz))/dn;if(dn<0.)t=max(t,x);else te=min(te,x);}
 EACH(CUT)if(t>te)discard;tn=t;int n=px>.05?7:px>.015?11:15;       // the flat faces, a little outward, are met by calculation; from there it feels its way
 for(int i=0;i<n;i++){float d=rough(ro+rd*t);if(d<.11)d=map(ro+rd*t);if(d<near){near=d;tn=t;}if(d<max(px*.5,.007)){hit=true;break;}t+=max(d,px*.5);if(t>te)break;}
 vec3 p=ro+rd*tn;vec4 g=nzl(p*7.3+vI.x,7.3),c=nzl(p*1.9+vI.x*.3,1.9);float cov=hit?1.:1.-smoothstep(px*.5,px*1.3+.050*g.r,near);if(cov<=.004)discard;       // frost: the edge ends in single grains
 vec2 e=vec2(1.,-1.)*max(px*.8,.012);float f0=fine(p);vec3 N=normalize(vec3(fine(p+vec3(e.x,0.,0.)),fine(p+vec3(0.,e.x,0.)),fine(p+vec3(0.,0.,e.x)))-f0+1e-6);
 float nl=dot(N,vS),nv=max(dot(N,-rd),0.),sh=1.;if(nl>-.1&&px<.12)for(int i=0;i<3;i++){float u=.10+.17*float(i),d=rough(p+N*.03+vS*u);sh=min(sh,.55+.5*d/(.05+u*.16));}sh=smoothstep(0.,1.,sat(sh));
 float ao=px<.12?clamp(.45+rough(p+N*.20)*2.9,.30,1.):.85,thin=smoothstep(-.62,.02,rough(p+vS*.42)),wrap=sq(sat((nl+.34)/1.34));      // thin: how little ice the light has to cross from behind
 vec3 al=mix(vec3(.86,.90,.95),vec3(.97,.98,1.),smoothstep(.30,.62,c.r*.7+c.b*.3))*(.93+.14*(g.r-.5)+.10*(g.b-.5));
 float gw=sat(.45+.55*dot(N,vG)),sp=smoothstep(.70,.80,g.a)*pow(max(dot(N,normalize(vS-rd)),0.),5.)*smoothstep(.03,.008,px);          // now and then a grain catches the Sun
 vec3 L=uCol*vE.y*(al*wrap*mix(.30,1.,sh)*1.48+vec3(.62,.80,1.)*(thin*(.16+.30*sat(.4-nl)*sh))+sp*sh*1.2)+al*ao*(vec3(.255,.275,.315)+vec3(1.,.74,.48)*.36*gw*gw);
 L=mix(L,uCol*vec3(.44,.44,.45)*vE.y,vE.x);float k=cov*vI.z*(hit?mix(.62,1.,smoothstep(0.,.40,nv)):.62);o=vec4(L*k,k);}`;
// the finest grains of all are a haze: a flat sheet of it round the camera, summed up along the line of sight. uPl: its normal, and how high it lies above the eye
const IHS = COMMON + RAY + NOISE + `out vec4 o;uniform vec4 uPl;uniform vec3 uSun,uCol,uOff;uniform float uK;
float er(float x){return tanh(x*(1.13+.10*x*x));}
void main(){vec3 rd=ray();float dy=dot(rd,uPl.xyz),y=-uPl.w/.50,L=11.,a=dy*L/.50,od=abs(a)<.02?exp(-y*y)*L:.443*(er(y+a)-er(y))/dy;gW=.02;
 float n=nzl(rd*.42+uOff*.035,.42).r*.6+nzl(rd*1.1+uOff*.08,1.1).g*.4,k=1.-exp(-od*uK*smoothstep(.15,.85,n));o=vec4(uCol*(.50+.35*pow(max(dot(rd,uSun),0.),3.))*mix(.62,1.,smoothstep(-.7,.7,y+dy*4.))*k,1.-k);}`;

// ---- falling diamonds -----------------------------------------------------------------------------------------
// Each is a real solid: the eight faces of an octahedron, the shape diamond grows in, with its six corners cut off, all a little uneven. The view ray is bent
// on its way in, bounces off the inside where it must, and comes out split into its colours. What it brings back is the bright deck above, the black below and
// a few hard lights: that contrast, and not a colour of its own, is what a diamond looks like. Far ones sink into the haze.
const CVS = COMMON + PRJ + `uniform mat3 uAx;uniform vec3 uOff,uVel,uBox;uniform float uSize,uK;out vec2 q;out vec4 v;out vec4 vB;out vec2 vT;
void main(){float id=float(gl_VertexID>>2);vec3 h=hash33(vec3(id*.713+.2,id*.137+1.9,id*.031+7.)),g=hash33(vec3(id*.217+4.,id*.519,3.3));
 vec3 p=(fract(h+uOff*vec3(1.,.75+.5*g.x,1.))-.5)*uBox,r=uAx*p,vel=uAx*uVel*(.75+.5*g.x);float sz=uSize*(.35+.5*g.x+1.5*pow(g.y,9.));vec3 e=abs(p)/uBox*2.;float f=smoothstep(1.,.75,max(e.x,e.z))*smoothstep(1.,.75,e.y);
 vec4 A=prj(r),B=prj(r+vel);float z=min(A.w,B.w);sz*=smoothstep(uBox.x*.10,uBox.x*.17,z)*f*smoothstep(g.z*.7,g.z*.7+.3,uK);if(z<uBox.x*.10||sz<uSize*.02){gl_Position=vec4(9.,9.,9.,1.);return;}                      // none comes so near that it would fill the lens
 float ty=length(uUp),tx=length(uRight);vec2 a=A.xy/A.w*vec2(tx/ty,1.),b=B.xy/B.w*vec2(tx/ty,1.),d=b-a;float l=length(d);vec2 t=l>1e-6?d/l:vec2(0.,1.),n=vec2(-t.y,t.x);
 float rs=sz/z/ty,px=uPix/ty,w=max(rs*1.04,px*1.8);vec2 c=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.;vec2 s=mix(a,b,c.x*.5+.5)+t*c.x*w+n*c.y*w;
 q=vec2(c.x*(w+.5*l),c.y*w)/rs;v=vec4(g,.5*l/rs);vB=vec4(exp(-z*.13),px/rs,min(1.,rs/px*3.),h.x);vT=t;gl_Position=vec4(s*vec2(ty/tx,1.),0.,1.);}`;
const CFS = COMMON + `in vec2 q;in vec4 v;in vec4 vB;in vec2 vT;out vec4 o;uniform vec3 uLit;uniform float uTime;
float lb(vec3 d,vec3 l,float p){return pow(max(dot(d,l),0.),p);}
float env(vec3 d,int k){float u=d.y;float cl=.5+.5*sin(d.x*7.+d.z*5.+1.)*sin(d.z*8.-d.x*3.),c=mix(vec3(.004,.016,.060)[k],mix(vec3(.16,.42,.95)[k],vec3(1.25,1.45,1.70)[k],cl*cl),smoothstep(.02,.30,u+.22*(cl-.5)));     // the deck of cloud above, and the bright gap under it
 return c+pow(abs(sin(d.x*8.+1.)*sin(d.y*8.+2.)*sin(d.z*8.+.5)),16.)*30.+lb(d,uLit,900.)*60.+lb(d,vec3(-.62,.35,.70),500.)*44.+lb(d,vec3(.80,-.10,.59),320.)*34.+lb(d,vec3(.10,-.75,.65),160.)*16.+lb(d,vec3(-.70,-.55,-.45),200.)*18.+lb(d,vec3(-.30,.72,-.62),300.)*30.+lb(d,vec3(.55,.62,-.56),600.)*40.;}
const int NF=14;vec4 F[14];vec3 ax;float c,s;vec3 turn(vec3 a,float g){return a*c+cross(ax,a)*g+ax*dot(ax,a)*(1.-c);}
vec4 gem(vec2 P,float px){ // colour, and whether the ray hits at all
 vec3 ro=turn(vec3(P,-3.),s),rd=turn(vec3(0.,0.,1.),s);float tn=-9.,tf=9.;int k0=0;for(int i=0;i<NF;i++){float dn=dot(rd,F[i].xyz),t=(F[i].w-dot(ro,F[i].xyz))/dn;if(dn<0.){if(t>tn){tn=t;k0=i;}}else tf=min(tf,t);}
 if(tf<=tn)return vec4(0.);vec3 N=F[k0].xyz,p=ro+rd*tn,I=vec3(0.),d=refract(rd,N,.4132);float w=1.,ed=9.;for(int i=0;i<NF;i++)if(i!=k0)ed=min(ed,F[i].w-dot(p,F[i].xyz));
 for(int j=0;j<5;j++){float t2=9.;int k=0;for(int i=0;i<NF;i++){float dn=dot(d,F[i].xyz);if(dn>1e-4){float t=(F[i].w-dot(p,F[i].xyz))/dn;if(t>1e-3&&t<t2){t2=t;k=i;}}}p+=d*t2;vec3 M=-F[k].xyz,e=refract(d,M,2.42);bool out1=dot(e,e)>.1;
  if(out1||j==4){float fr=out1?1.-.17-.83*pow(1.-abs(dot(e,M)),5.):1.;for(int m=0;m<3;m++){vec3 g=refract(d,M,2.28+.13*float(m));I[m]+=w*fr*env(turn(dot(g,g)>.1?g:e+d*1e-3,-s),m);}w*=1.-fr;if(w<.12||j==4)break;}
  d=reflect(d,F[k].xyz);}
 vec3 R=turn(reflect(rd,N),-s);float fr=.17+.83*pow(1.-abs(dot(rd,N)),5.);vec3 f=mix(I,vec3(env(R,0),env(R,1),env(R,2)),fr);return vec4(f+vec3(.6,.8,1.)*.55*smoothstep(max(.016,px*.9),0.,ed),1.);}
void main(){float x=q.x-v.w,ra=length(vec2(x,q.y)),L=2.*v.w,px=vB.y;float seed=v.x*91.+v.z*37.,sp=uTime*(1.0+3.*v.y)+v.x*40.,fl=pow(.5+.5*sin(uTime*(2.2+3.*v.z)+v.x*60.),14.);
 vec3 hue=mix(vec3(.62,.84,1.),.6+.4*cos(6.28*(v.z+vec3(0.,.33,.67))),.30),col=vec3(0.);float al=0.,fine=smoothstep(.55,.28,px);
 if(x<.2&&x>-L){float a=sq(1.+min(x,0.)/max(L,1e-3))*smoothstep(.2,-.1,x)*min(1.,L*1.2);col+=hue*exp(-sq(q.y/max(.16,px*.8)))*min(1.,.2/px)*a*(.05+1.1*fl);}   // a flash is drawn out along the fall
 if(ra<1.04+px){if(fine>0.){ // large enough to show its faces: trace it, with several rays to a pixel, so that every edge is clean
  ax=normalize(hash33(vec3(seed,3.1,7.7))-.5);c=cos(sp);s=sin(sp);for(int i=0;i<NF;i++){vec3 h=hash33(vec3(seed+float(i)*1.7,float(i)*3.3,seed*.3));vec3 n0=i<8?vec3(float(i&1),float((i>>1)&1),float(i>>2))*2.-1.:vec3(i/2==4,i/2==5,i/2==6)*(float(i&1)*2.-1.)*1.7;F[i]=vec4(normalize(n0+(h-.5)*.30),i<8?.50+.13*h.x:.74+.22*h.y);}
  vec4 g=vec4(0.);const int NS=6;for(int k=0;k<NS;k++){vec2 Q=vec2(x,q.y)+(vec2((float(k)+.5)/6.,fract(float(k)*.618+.3))-.5)*1.15*px;vec4 G=gem((vT*Q.x+vec2(-vT.y,vT.x)*Q.y),px);g+=vec4(min(G.rgb,14.),1.)*G.a;}
  g*=fine/float(NS);col=col*(1.-g.a)+g.rgb;al=g.a;}
  float fk=(1.-fine)*exp(-ra*ra*3.);col+=hue*fk*(1.1+18.*fl)*min(1.,sq(.8/px));al=max(al,fk*.35*min(1.,.8/px));}   // too small to show its faces: a fleck
 if(al<=0.&&col.b<.0005)discard;
 o=vec4(mix(al*vec3(.014,.085,.27),col,vB.x),al)*vB.z;}`;

// ---- rivers of gas ----------------------------------------------------------------------------------------------
// A bent tube along up to 32 knots (position relative to the camera, radius) with brightness, heat, clumping and running length each.
// The far wall of the tube is drawn, and from there every pixel marches through the gas in the tube's own coordinates: x, y across and
// s along, all in tube radii. The turbulence is folded in those three dimensions, so knots, lanes and torn edges are real volumes.
const TUBE = `const int KN=32;uniform vec4 uKnot[32],uTone[32];uniform vec3 uNrm[32];uniform int uN;
vec4 cr(vec4 a,vec4 b,vec4 c,vec4 d,float t){return b+.5*t*(c-a+t*(2.*a-5.*b+4.*c-d+t*(3.*(b-c)+d-a)));}
vec4 dr(vec4 a,vec4 b,vec4 c,vec4 d,float t){return .5*(c-a+t*(2.*(2.*a-5.*b+4.*c-d)+t*3.*(3.*(b-c)+d-a)));}
void axis(float u,out vec4 C,out vec3 dC,out vec3 N,out vec4 tone){float x=clamp(u,0.,1.)*float(uN-1);int i=min(int(x),uN-2);float t=x-float(i);vec4 a=uKnot[max(i-1,0)],b=uKnot[i],c=uKnot[i+1],d=uKnot[min(i+2,uN-1)];
 C=cr(a,b,c,d,t);dC=dr(a,b,c,d,t).xyz*float(uN-1);N=mix(uNrm[i],uNrm[i+1],t);tone=mix(uTone[i],uTone[i+1],t);}`;
const RM = '1.55';                                                                    // the gas may tear off as far out as this many radii
const TVS = COMMON + PRJ + TUBE + `uniform int uSeg,uSides;uniform float uFlip;out vec3 vA;out float vU;
void main(){float j=float(gl_InstanceID+(gl_VertexID&1)),u=j/float(uSeg);if(uFlip>.5)u=1.-u;float ph=6.2831853*float(gl_VertexID>>1)/float(uSides);vec4 C,tn;vec3 T,N;axis(u,C,T,N,tn);T=normalize(T+1e-12);N=normalize(N-T*dot(N,T));vec3 B=cross(T,N);
 float R=max(C.w,uPix*length(C.xyz)*.8)*${RM}/cos(PI/float(uSides));vA=C.xyz+(N*cos(ph)+B*sin(ph))*R;vU=u;gl_Position=prj(vA);}`;
const TFS = COMMON + OCC + LENS + NOISE + TUBE + `in vec3 vA;in float vU;out vec4 o;uniform float uFlow,uTwist,uRag,uAbs,uSeed,uFib,uFoot;uniform int uSteps;uniform vec3 uHot,uCold,uRootH,uRootC;uniform float uRoot,uLong;
void main(){float te=length(vA),u=vU;vec3 rd=vA/te;vec4 C,tn;vec3 T,N;axis(u,C,T,N,tn);float L=length(T);T/=L;
 float w=max(C.w,uPix*te*.8),dim=min(1.,C.w/w);vec3 rp=rd-T*dot(rd,T);float s2=max(dot(rp,rp),1e-3),ch=clamp(2.*dot(vA-C.xyz,rp)/s2,0.,5.*w),t0=max(te-ch,0.);
 vec2 hT=vec2(1e30),hC=vec2(1.);for(int i=0;i<2;i++){vec4 s=uOcc[i];if(s.w<=0.)continue;float b=dot(s.xyz,rd),q=length(s.xyz-rd*b)/s.w;if(b>0.){hT[i]=b-sqrt(max(1.-q*q,0.))*s.w;hC[i]=smoothstep(.992,1.008,q);if(hC[i]<=0.&&hT[i]<t0){o=vec4(0.,0.,0.,1.);return;}}}
 float n=clamp(ceil(float(uSteps)*ch/(3.1*w)),3.,float(uSteps)*1.7),dt=(te-t0)/n,j=uFib>0.?.5:.28+.44*ign(gl_FragCoord.xy),Tr=1.;vec3 S=vec3(0.);gW=uPix*uFoot*te/w;u-=dot(rd,T)*(te-t0)/L;
 for(int i=0;i<2;i++){axis(clamp(u,0.,1.),C,T,N,tn);L=max(length(T),1e-9);u=clamp(u+dot(rd*t0-C.xyz,T)/(L*L),0.,1.);}
 u+=dot(rd,T)*dt*j/L;
 for(int i=0;i<int(n);i++){float t=t0+dt*(float(i)+j);axis(u,C,T,N,tn);L=max(length(T),1e-9);T/=L;w=max(C.w,uPix*t*.8);vec3 q=(rd*t-C.xyz)/w;float al=dot(q,T),off=abs(al);u=clamp(u+(al*w+dot(rd,T)*dt)/L,0.,1.);
  if(tn.x<=.002||off>.7)continue;q-=T*al;float r=length(q);float env=sat(tn.x*1.6);if(r>${RM}||1.05*env-r*.74+uRag<-.10)continue;N=normalize(N-T*dot(N,T));vec2 xy=vec2(dot(q,N),dot(q,cross(T,N)));
  float s=tn.w+al,an=s*uTwist,ca=cos(an),sa=sin(an);xy=mat2(ca,sa,-sa,ca)*xy;
  if(uFib>0.){ // a prominence: fine threads along the lines of force, with blobs of cooled gas falling to both feet
   vec4 a=nzl(vec3(xy*.12,s*.13)+uSeed,.13);vec2 z=xy+(a.rg-.5)*1.6;vec4 b=nzl(vec3(z*.55,s*.05-uTime*uFlow*.03+uSeed),.55),c=nzl(vec3(z*1.6+(b.ra-.5)*.2,s*.12-uTime*uFlow*.08),1.6);
   float env=sat(tn.x*1.6),th=smoothstep(.42,.80,b.g*.45+c.g*.55),body=smoothstep(1.25,.1,r+(a.a-.5)*1.8*tn.z)*env,gap=smoothstep(.34,.60,a.b*.4+b.r*.6);
   float sg=body*(th*1.3+.08)*(.15+1.2*gap)*uAbs*dt/w*2.6,ab=1.-exp(-sg*(t>hT.x?hC.x:1.)*(t>hT.y?hC.y:1.)),h=sat(tn.y*(.05+.55*th*gap));S+=Tr*ab*mix(uCold,uHot,h)*(.30+2.*h)*tn.x*dim;Tr*=1.-ab*.7*min(tn.x*1.5,1.)*dim;if(Tr<.03)break;continue;}
  vec3 g=vec3(xy,s*uLong-uTime*uFlow-r*r*.30)+uSeed*7.3;vec4 a=nzl(g*.14,.14);g+=(a.rga-.5)*1.35;float d=1.05*env-.10-r*mix(1.12,.74,sat((a.b-.40)*3.))+(a.a-.5)*1.3*tn.z*uRag;if(d<-.30-.38*uRag)continue;
  vec4 b=nzl(g*.35+.31,.35);d+=((b.r-.5)*1.25+(b.g-.52)*.5)*uRag;if(d<=-.45)continue;vec4 c=nzl(g*1.05+(b.rga-.5)*.26,1.05);d+=((c.g-.52)*.45+(c.r-.5)*.8)*uRag;if(d<=-.30)continue;vec4 f=nzl(g*3.1+(c.rga-.5)*.22,3.1);d+=((f.g-.50)*.25+(f.a-.5)*.42)*uRag;
  vec3 ld=vec3(-xy/max(r,.2),-.7)*.33;float bl=nzl((g+ld)*.35+.31,.35).r,lit=(b.r-bl)*4.2+(b.r-.5)*.6+(c.a-.5)*1.2+(f.b-.45)*.6;
  float core=exp(-r*r*3.2),dens=smoothstep(0.,.85,d),mist=smoothstep(-.30,.50,d)*.20*smoothstep(1.5,.7,r),lane=smoothstep(.42,.66,b.b*.45+c.b*.38+f.b*.17)*smoothstep(.0,.40,r),h=sat(.02+tn.y*(.12+.95*core)+lit*.30+.16*(d-.5));
  float hC0=(t>hT.x?hC.x:1.)*(t>hT.y?hC.y:1.)*uAbs*dt/w,sg=dens*(.7+1.6*max(d,0.))*(1.+1.2*lane)*hC0,ab=1.-exp(-sg);
  float rt=uRoot>0.?1.-smoothstep(0.,uRoot,u):0.;vec3 e=mix(mix(uCold,uRootC,rt),mix(uHot,uRootH,rt),smoothstep(.10,.85,h))*(.12+.36*h+2.6*h*h*h*h)*(1.-.70*lane)*(.75+.9*sat(lit+.3));S+=Tr*(ab*e+mist*hC0*uCold*.8)*tn.x*dim;Tr*=1.-ab*min(tn.x*1.5,1.)*dim;if(Tr<.03)break;}
 o=vec4(S,Tr);}`;

// Threads of a prominence, wound loosely round the same axis: each ribbon is a bundle of four strands, fed with falling blobs of gas.
const SVS = COMMON + PRJ + TUBE + `uniform int uSeg;uniform float uTwist,uSeed;out vec4 v,vH;out vec2 vP;
vec3 at(float u,vec3 h,out vec4 C,out vec4 tn){vec3 T,N;axis(u,C,T,N,tn);T=normalize(T+1e-12);N=normalize(N-T*dot(N,T));float r=1.25*pow(h.x,.62)*(.74+.26*sin(u*(4.+6.*h.y)+h.z*30.)+.16*sin(u*(13.+9.*h.z)+h.x*50.+uTime*.35)),a=6.2831853*h.y+tn.w*uTwist+.32*sin(u*(4.+3.*h.x)+h.z*40.)+uTime*.05;return C.xyz+(N*cos(a)+cross(T,N)*sin(a))*C.w*r;}
void main(){vec3 h=hash33(vec3(float(gl_InstanceID)*1.37+uSeed+3.,uSeed*3.1+.7,float(gl_InstanceID)*.113+2.3));float u=float(gl_VertexID>>1)/float(uSeg),s=float(gl_VertexID&1)*2.-1.;vec4 C,tn,q0,q1;vec3 a=at(u,h,C,tn),T=at(min(u+.004,1.),h,q0,q1)-at(max(u-.004,0.),h,q0,q1),n=normalize(cross(T,a)+1e-12);float d=length(a),W=C.w*(.07+.20*h.z*h.z),w=clamp(W,uPix*d*1.2,uPix*d*26.);
 v=vec4(u,s,h.z,h.y);vH=vec4(tn.y,h.x,exp(-2.*h.x),0.);vP=vec2(w/(uPix*d),tn.x*min(1.,W/w)*occ(a));gl_Position=prj(a+n*s*w);}`;
const SFS = COMMON + `in vec4 v,vH;in vec2 vP;out vec4 o;uniform vec3 uHot,uCold;uniform float uTime,uFlow;
void main(){float e=0.,px=1./vP.x;for(int k=0;k<4;k++){float g=float(k),q=hash11(v.w*91.+g*7.3),c=.68*sin(v.w*40.+g*2.4+v.x*(3.+g*1.7))+.14*sin(v.x*31.+g*5.+uTime*.5),w0=.05+.20*q*q,m=.5+.5*sin(v.x*(6.+17.*q)+g*3.+v.w*50.-uTime*uFlow*(.4+q));e+=exp(-sq((v.y-c)/max(w0,px*.8)))*min(1.,w0/px)*(.1+q*q)*(.04+1.5*m*m*m);}
 float R=0.;for(int k=0;k<2;k++){float g=float(k),t=fract(uTime*uFlow*(.16+.14*v.z)+v.w*7.+g*.47),b=.5+(fract(v.w*57.+g*.5)>.5?.5:-.5)*t*t,x=(v.x-b)*(b>.5?-1.:1.),tl=.012+.10*t;R+=(x>0.?exp(-x/tl):exp(-sq(x/.007)))*exp(-sq((v.y-.5*sin(v.w*60.+g*4.))/max(.16,px)))*smoothstep(0.,.2,t)*smoothstep(1.,.85,t)*step(.35,fract(v.w*23.+g*.3));}
 float h=sat(vH.x*(.25+.55*e*vH.z)+.5*R);o=vec4(mix(uCold,uHot,h)*(e*(.20+.9*h)*vH.z*(.4+1.6*vH.y*vH.y)+R*1.8)*vP.y*.30*(1.-smoothstep(.85,1.,abs(v.y))),0.);}`;

// ---- blast clouds --------------------------------------------------------------------------------------------------
// Ejecta in units of the shock radius. Fingers of heavy gas reach outward through the shell, as they do in real remnants.
const BFS = COMMON + RAY + NOISE + `out vec4 o;uniform float uTime,uI,uAge,uSeed,uFold,uBlue,uRipe,uCalm;uniform int uSteps;uniform mat3 uRot;
// at first the wreck is opaque: billows of cooling gas with the furnace showing between them. It has no edge: towards the limb it breaks up into the fingers of ejecta that shoot out of it.
// uBlue: the first second, when all of it is hotter than any star and shines blue-white
vec3 glowing(float u){return mix(vec3(1.62,.86,.26),vec3(.70,.92,1.30),sat(u*2.-1.))*(1.+.9*u);}      // on its way down in temperature it passes through white and yellow, never through pink
vec4 fire(vec3 ro,vec3 rd,float b,float c){float b1=sat(uBlue*2.);vec3 white=glowing(uBlue);
 float bq=sqrt(max(c-b*b,0.)),q=b*b-c+1.;vec3 pc=uRot*(ro-b*rd);vec3 col=vec3(0.);float al=0.,px=uPix*max(-b,.02);
 float t=q>0.?-b-sqrt(q):-b;vec3 d=uRot*(ro+rd*t);gW=px;
 vec3 e=pc/max(bq,1e-4);vec4 f0=nzl(e*.9+uSeed,.9),f1=nzl(e*3.7+(f0.rga-.5)*.4+vec3(0.,0.,bq*.10),3.7),f2=nzl(e*11.+(f1.rga-.5)*.3+vec3(bq*.12,0.,0.),11.);float ln=.05+.62*pow(sat(f1.b*.7+f2.b*.5-.28),2.)*(.4+1.3*f0.a),x=(bq-.93)/ln;
 if(bq<1.10){vec4 w,g1,g2,g3;float H=0.,R=1.;for(int k=0;k<2;k++){float qq=b*b-c+R*R;t=qq>0.?-b-sqrt(qq):-b;d=normalize(uRot*(ro+rd*t));w=nzl(d*.62+uSeed,.62);g1=nzl(d*1.45+(w.rga-.5)*.55+uSeed*2.,1.45);H=(1.-g1.b)*.55+(w.a-.5)*.55;R=mix(R,.94+.11*H,k==1?.5:1.);}
  float mu=sqrt(max(b*b-c+R*R,0.))/R;gW=px/max(mu,.10);                                          // seen at a slant the same pixel covers more of it: without this the rim is a row of steps
  g2=nzl(d*4.1+(g1.rga-.5)*.55+uTime*.006,4.1);g3=nzl(d*10.7+(g2.rga-.5)*.7,10.7);float cr=pow(sat(g1.b*.62+g2.b*.42+g3.b*.20-.34-.45*(w.a-.5)),2.6)*3.0+.10*g2.a*g3.a,cov=smoothstep(-.05,1.,(R-bq)/.15+(f1.b*.55+f2.b*.75-.62)*1.5);
  cr=mix(.36+.30*cr,cr,uRipe);float heat=cr*(.62+.68*mu)+.035,wh=.34+1.45*heat*(1.-.30*heat),u=sat(uBlue+(1.-exp(-heat*1.6)-.52)*1.7*uBlue*(1.-uBlue));col=mix(vec3(1.35,.17,.018)*heat+vec3(1.5,.62,.16)*heat*heat*.9+vec3(1.3,1.1,.9)*pow(heat,4.)*.8,glowing(u)*wh*wh*1.7,sat(u*2.));
  col=mix(vec3(1.5,.46,.10)*(.10+1.1*f2.b*f2.b),col,smoothstep(.02,.42,mu+b1))*cov;al=cov;}                                  // the rim takes the light of the plumes
 col+=(1.-al)*(b<0.?1.:0.)*(mix(vec3(1.5,.42,.08),white*1.15,b1)*exp(-x*x*1.4)*mix(.55+.8*f2.b*f2.b,.3+2.2*f2.b*f2.b,uRipe)*smoothstep(-1.6,-.2,x)+mix(vec3(1.,.40,.14),white*.85,b1)*mix(.3,.10,uRipe)*exp(-max(bq-1.,0.)*mix(3.,5.,uRipe)))*smoothstep(2.05,1.5,bq);return vec4(col,al);}
// Later it is a shell of shock fronts: thin crumpled sheets of glowing gas, the level surfaces of a smooth field. The field is read at a few places along the ray, a cubic joins them, and
// the light of the sheet in between is known exactly. So where a sheet is seen edge-on it draws a hair-thin bright line, sharp on one side and soft on the other, without any noise.
// Oxygen glows first, just behind the shock, hydrogen farther in: the two lines run side by side, teal outside and red inside.
vec4 cub(vec4 f){const vec4 u=vec4(.25,.5,.75,1.);return f.y+.5*u*(f.z-f.x+u*(2.*f.x-5.*f.y+4.*f.z-f.w+u*(3.*(f.y-f.z)+f.w-f.x)));}
vec4 lay(vec4 a,vec4 b){vec4 A=inversesqrt(1.+a*a),B=inversesqrt(1.+b*b),d=b-a;return mix(A*A*A,(b*B-a*A)/(d+step(abs(d),vec4(.002))),step(.002,abs(d)));}
void main(){vec3 rd=ray(),ro=uCam;float b=dot(ro,rd),c=dot(ro,ro);vec3 L=vec3(0.),T=vec3(1.);float sw=c>1.02?smoothstep(.12,.50,uAge):0.;
 float q=b*b-c+1.21;if(sw<.995&&q>0.){q=sqrt(q);float t0=max(-b-q,0.),t1=-b+q,g=b*b-c+.36,g0,g1;g=sqrt(max(g,0.));g0=max(-b-g,t0);g1=max(-b+g,t0);
  float len=t1-t0-(g1-g0),n=float(uSteps),dt=len/(n-1.);vec4 A,B,K,M;                                                                                // the last four readings: two fronts, their brightness, the colour
  if(len>0.){gW=0.;vec4 W[4];for(int i=0;i<4;i++)W[i]=nzl(uRot*(ro+rd*(i<2?(i<1?t0:g0):i<3?g1:t1))*.31*uFold+uSeed,.31);float lf=g0-t0,young=mix(.36,1.8,smoothstep(.64,1.,uFold))*mix(.15,1.,smoothstep(.066,.036,dt));
   for(int i=0;i<uSteps;i++){float s=float(i)*dt,z=s-lf,t=z>0.?g1+z:t0+s;vec3 p=uRot*(ro+rd*t);float r=length(p);
   vec4 w=z>0.?mix(W[2],W[3],z/(t1-g1)):mix(W[0],W[1],s/max(lf,1e-5));p*=uFold;vec3 v=p*vec3(.86,.62,.74)+(w.rga-.5)*.80+uSeed*2.3+vec3(0.,uTime*.0006,0.);vec4 a=nzl(v,.55),h=nzl(p*vec3(3.4,2.5,2.9)+a.rga*.9,2.1);
   float env=smoothstep(.62,.72,r)*smoothstep(1.08,.98,r)*smoothstep(.04,.50,t);
   A=vec4(A.yzw,(r-.92)*1.0+(a.r-.5)*1.25+(h.r-.5)*.42);B=vec4(B.yzw,(r-.78)*1.0+(a.a-.5)*1.25+(h.a-.5)*.46);K=vec4(K.yzw,env*smoothstep(.41,.68,w.b*.62+a.b*.38)*mix(.16,1.15,smoothstep(.35,.56,w.r+.25*(a.g-.5)))*(.25+2.6*h.b*h.b));M=vec4(M.yzw,w.a+.5*(h.g-.5));
   if(i<3)continue;vec4 fa=cub(A),fb=cub(B),pa=vec4(A.y,fa.xyz),pb=vec4(B.y,fb.xyz),k=mix(vec4(K.y),vec4(K.z),vec4(.125,.375,.625,.875))*dt*.25*young;float mm=smoothstep(.35,.65,mix(M.y,M.z,.5));
   vec4 ea=(fa-pa)*4./dt,eb=(fb-pb)*4./dt,ka=k*(.10+3./(1.+ea*ea*.5)),kb=k*(.10+3./(1.+eb*eb*.5));
   float wd=uPix*t*7.;vec3 iw=1./(vec3(.0072,.011,.0085)+wd);                                   // never thinner than the picture can hold
   float o3=dot(lay((pa-.030)*iw.x,(fa-.030)*iw.x),ka),ha=dot(lay(pa*iw.y,fa*iw.y),ka),back=dot(lay((pa+.10)/.09,(fa+.10)/.09),k),o4=dot(lay((pb-.024)*iw.z,(fb-.024)*iw.z),kb),hb=dot(lay(pb*iw.y,fb*iw.y),kb);
   L+=vec3(.06,.55,.60)*o3*mix(1.6,.4,mm)*70.+vec3(1.,.10,.045)*ha*mix(.4,1.5,mm)*48.+vec3(.42,.035,.030)*back*2.6+vec3(1.,.36,.08)*hb*34.+vec3(.12,.40,.75)*o4*16.;}}
  }
  L+=vec3(.020,.030,.085)*(1.-uAge)*(.3+1.4*nzl(uRot*rd*.42+uSeed+.4,.42).b);                                                     // X-rays of the gas in between, a hundred million degrees hot
 if(sw>0.){vec4 f=fire(ro,rd,b,c);L=mix(L,f.rgb*1.7,sw);T=mix(T,vec3(1.-f.a),sw);}
 L*=uI;L*=mix(1.,2.6/(1.+1.6*dot(L,vec3(.21,.72,.07))),uCalm);o=vec4(L,dot(T,vec3(.333)));}`;

// A half-resolution layer without noise in it need not be blurred: a cubic puts it on the picture and keeps thin lines thin.
const CRFS = `in vec2 vUv;out vec4 o;uniform sampler2D uTex;uniform vec4 uS;vec4 t(vec2 u){return texture(uTex,clamp(u*uS.zw,uS.zw*.5,(uS.xy-.5)*uS.zw));}
void main(){vec2 x=vUv*uS.xy,c=floor(x-.5)+.5,f=x-c,a=f*(-.5+f*(1.-.5*f)),b=1.+f*f*(-2.5+1.5*f),d=f*(.5+f*(2.-1.5*f)),e=f*f*(-.5+.5*f),m=b+d;vec2 p=c-1.,q=c+d/m,r=c+2.;
 vec4 s=(t(vec2(p.x,q.y))*a.x+t(q)*m.x+t(vec2(r.x,q.y))*e.x)*m.y+t(vec2(q.x,p.y))*m.x*a.y+t(vec2(q.x,r.y))*m.x*e.y;o=max(s/((a.x+m.x+e.x)*m.y+m.x*(a.y+e.y)),0.);}`;

// ---- air torn off a planet: a volume in the planet's own frame (x away from the star, y the way the orbit trails), so it holds from every side, even looking up the tail
const GFS = COMMON + RAY + NOISE + `out vec4 o;uniform vec3 uX,uY,uZ;uniform float uTime,uK,uGust;uniform int uSteps;
void main(){vec3 w0=ray(),rd=vec3(dot(w0,uX),dot(w0,uY),dot(w0,uZ)),ro=vec3(dot(uCam,uX),dot(uCam,uY),dot(uCam,uZ)),c=ro-vec3(8.,-3.,0.);o=vec4(0.,0.,0.,1.);
 float b=dot(c,rd),q=b*b-dot(c,c)+132.;if(q<=0.)return;q=sqrt(q);float t=max(-b-q,.05),t1=-b+q;if(t1<=t)return;float pb=dot(ro,rd),pq=pb*pb-dot(ro,ro)+1.;if(pq>0.&&pb<0.)t1=min(t1,-pb-sqrt(pq));
 float j=ign(gl_FragCoord.xy),T=1.,fine=30./float(uSteps);bool in0=false;vec3 S=vec3(0.);
 for(int i=0;i<uSteps*2;i++){if(t>t1||T<.04)break;vec3 p=ro+rd*t;float X=p.x,xa=max(X+1.1,0.),u=xa/18.1,w=1.12+.21*max(X,0.);vec2 a=vec2(p.y+.0278*xa*xa,p.z);float r=length(a),off=max(r-1.42*w,-2.0-X);
  if(off>.01||u>1.){if(in0&&u>1.)break;t+=max(off*.75,.22);in0=false;continue;}
  float dt=w*.30*fine;if(!in0){in0=true;t+=dt*(j-.5);p=ro+rd*t;X=p.x;}
  gW=uPix*t*2./w;vec3 g=vec3(a/w*.95,2.4*log(1.+.19*max(X,-1.8))-uTime*.34);vec4 n1=nzl(g*vec3(.42,.42,.30)+.31,.42);g.xy+=(n1.rg-.5)*1.1;g.z+=(n1.a-.5)*.5;vec4 n2=nzl(g*vec3(1.25,1.25,.62),1.25);vec4 n3=nzl(g*vec3(3.6,3.6,1.3)+(n2.rga-.5)*.30,3.6);
  float d=1.02-r/w*.98+(n1.r-.5)*1.25+(n2.r-.5)*.95+(n3.a-.5)*.55,env=smoothstep(-1.9,-.3,X)*pow(max(1.-u,0.),1.15)*smoothstep(.0,3.5,t)*(1.-.90*exp(-r*r*.75)*smoothstep(11.,2.,X)*smoothstep(-.6,.6,X)),fil=smoothstep(.40,.72,n2.b*.55+n3.b*.45);
  float de=smoothstep(.10,1.15,d)*env*(.35+1.35*fil),sh=exp(-sq((X+1.75-.30*r*r)/.16))*exp(-r*r*1.7)*uGust;    // where the wind of the star piles up against the planet
  float ab=1.-exp(-(de*.80+sh*.5)*dt/w*2.1),h=sat(.10+de*.95+(1.-u)*.22-r/w*.28);S+=T*ab*(mix(vec3(.13,.09,.62),vec3(.50,.82,1.5),h)*(.30+1.5*h*h)+vec3(.6,.7,1.)*sh);T*=1.-ab*.62;t+=dt;}
 o=vec4(S*uK,T);}`;

// ---- into an ice giant: the camera's true height over a round planet, decks of cloud with gaps of clear air between them, and air that thickens downward.
// Everything is measured in planet radii from the cloud tops: uH is the height of the eye. The blue of the sky is the light the air scatters along each
// line of sight, so it comes up from the horizon by itself as the eye falls, and the limb leaves the picture because the world has become flat.
const DFS = COMMON + RAY + NOISE + `out vec4 o;uniform vec3 uUpW,uSun,uPole,uGate[2];uniform float uTime,uH;uniform int uSteps;
const int ND=4;const vec4 DK[4]=vec4[4](vec4(0.,-.0070,.455,1.),vec4(-.0115,-.0165,.47,1.2),vec4(-.0210,-.0262,.45,1.5),vec4(-.0378,-.0500,.36,1.25));     // top, base, how much stays clear, grain
const float HA=.0125;vec3 ro;float r0,b0;
float alt(float t){float q=uH*(2.+uH)+2.*b0*t+t*t;return q/(sqrt(1.+q)+1.);}
vec2 shell(float H){float C=(uH-H)*(2.+uH+H),d=b0*b0-C;if(d<0.)return vec2(-1.);d=sqrt(d);float q=-(b0+(b0<0.?-d:d));vec2 r=vec2(q,abs(q)<1e-9?0.:C/q);return r.x<r.y?r:r.yx;}                  // where the ray cuts the sphere at height H
float ch(float mu){const float c=11.2;return mu>=0.?c/((c-1.)*mu+1.):2.*c*exp(min(80.*(1.-sqrt(max(1.-mu*mu,1e-6))),9.))-c/(1.-(c-1.)*mu);}      // how much more air a slanting line of sight meets
vec3 down(float y){return exp(min(y,0.)*vec3(100.,56.,30.));}                                      // sunlight on its way down: methane takes the red first
float day(vec3 n){return smoothstep(mix(-.32,-.06,smoothstep(.03,.18,uH)),.40,dot(n,uSun));}
vec3 sky(float od,vec3 n,out float tr){vec3 q=vec3(10.,46.,92.)*od*smoothstep(.27,.08,uH),a=1.-exp(-q);tr=exp(-dot(q,vec3(.25,.45,.30)));return a*mix(vec3(.15,.50,.98),vec3(.33,.72,1.04),a.r)*day(n)*.95;}
vec3 airc(float y,vec3 rd,vec3 n){float s=max(dot(rd,uSun),0.);return exp(min(y,0.)*vec3(170.,74.,44.))*day(n)*(vec3(.40,.75,.97)*.95+vec3(.62,.58,.46)*(s*s*s*.45+pow(s,24.)*.6));}
float fog(float y){return mix(30.,13.,smoothstep(0.,-.022,y));}
float gate(vec3 n){vec3 a=n-uGate[0],b=n-uGate[1];return .36*(exp(-dot(a,a)*9000.)+exp(-dot(b,b)*9000.));}      // where the camera goes in and comes out stands a tower of cloud
vec3 grain(vec3 p){return p+uPole*dot(p,uPole)*1.5;}
void main(){vec3 rd=ray();float mu=dot(rd,uUpW);r0=1.+uH;b0=r0*mu;ro=uUpW*r0;float j=ign(gl_FragCoord.xy),T=1.,t=0.,w=1.,tr;vec3 S=vec3(0.),sl=normalize(uSun+uUpW*.22);
 float lk=floor(uTime*1.1),ln=step(.45,hash11(lk*1.7+3.))*exp(-fract(uTime*1.1)*6.)*(.6+.4*sin(uTime*70.))*smoothstep(-.016,-.028,uH);vec3 ld=normalize(uFwd+uRight*(hash11(lk+.3)-.5)*1.7-uUpW*(.10+.22*hash11(lk+5.)));       // lightning in the lowest deck
 int i0=0;for(int i=0;i<ND;i++)if(uH<DK[i].y)i0=i+1;bool in0=i0<ND&&uH<DK[i0].x,dn=mu<0.&&i0<ND;if(dn){vec2 r=shell(in0?DK[i0].y:DK[i0].x);dn=r.x>0.;}       // the first deck that is not above the eye; does this ray reach it?
 if(uH>0.){ // clear air above the clouds
  vec2 r=shell(0.);float te=dn?r.x:0.;vec3 n=normalize(ro+rd*(dn?te*.6:mu<0.?-b0:.02));S=sky(dn?te*HA/max(uH,1e-5)*(1.-exp(-uH/HA)):HA*exp(-uH/HA)*ch(mu),n,tr);T=tr;t=te;w=dn?smoothstep(.36,.08,te):1.;}
 if(uH<=0.||dn){vec3 Sg=vec3(0.);float Tg=1.,miss=0.,Tn=1.;for(int k=0;k<ND;k++){int i=dn?i0+k:(in0?i0:i0-1)-k;if(i<0||i>=ND||(uH>.002&&k>1))break;vec4 D=DK[i];vec2 a=shell(D.x),b=shell(D.y);float ta,tb;
   if(dn){ta=uH<=D.x?0.:a.x;if(uH>D.x&&a.x<0.){miss=1.;break;}tb=b.x>0.?b.x:a.y;}else{ta=uH>=D.y?0.:b.y;tb=a.y;}ta=max(ta,t);
   {float ds=ta-t,ym=alt(t+min(ds,.03)*.5),e=exp(-ds*fog(ym));Sg+=Tg*(1.-e)*airc(ym,rd,normalize(ro+rd*(t+min(ds,.05)*.7)));Tg*=e;}
   float len=min(tb-ta,.026),nf=float(uH>.012?uSteps*5/8:uSteps);bool near=ta<.004;for(int m=0;m<int(nf);m++){float x=(float(m)+j)/nf,x1=(float(m)+1.)/nf,x0=float(m)/nf,ds;if(near){ds=(x1*x1-x0*x0)*len;x*=x;}else ds=len/nf;float ts=ta+x*len;
     vec3 p=ro+rd*ts,n=normalize(p);float y=alt(ts),u=sat((y-D.y)/(D.x-D.y)),F=16.*D.w;gW=max(uPix*ts*max(1.5,.9/max(abs(dot(rd,n)),.02)),ds*.55);vec3 g=grain(n*(1.+y*2.2))*F+float(i)*.37+vec3(uTime*.0012*float(i+1),0.,0.);
     vec4 q1=nzl(g,F);vec3 g2=g*4.6+q1.rga*.5;vec4 q2=nzl(g2,F*4.6);float th=D.z+.24*u*u+.14*sq(1.-min(u*3.5,1.)),v=q1.r*.60+q1.g*.26+(q2.g-.5)*.26+(q2.a-.5)*.14+(i==0?gate(n):0.),sf=min(ds*F*1.5,.34)*smoothstep(.003,.010,ts),de=smoothstep(th-sf*.35,th+.10+sf*.65,v)*smoothstep(0.,.22,u)*smoothstep(1.,.86,u);           // sf: long steps see soft clouds, or the pattern of the steps shows
     if(ts<.016&&de>.004){vec4 q3=nzl(g2*4.3,F*20.);de*=sat(mix(1.,.25+1.5*q3.g,smoothstep(.016,.006,ts)*(1.-.6*de)));}
     if(de<.004)continue;float ab=1.-exp(-de*1150.*min(1.,.04+ts*ts*9000.)*ds);
     vec4 c1=nzl(g+grain(sl)*.055,F),c2=nzl(g2+grain(sl)*.10,F*4.6);float oc=smoothstep(th-.03,th+.13,c1.r*.60+c1.g*.26+(c2.g-.5)*.26),lit=exp(-oc*2.6)*(.25+.75*u);           // a second look toward the Sun: what stands in its way
     vec3 c=down(y)*day(n)*(vec3(2.50,2.20,1.85)*lit+vec3(.070,.22,.43)*(.30+.70*u));c+=ln*vec3(.40,.58,1.)*(exp((dot(rd,ld)-1.)*26.)*.55+exp((dot(rd,ld)-1.)*420.)*1.6)*(.3+de)*(i==3?1.:.35);float ho=exp(-ts*fog(uH));c=mix(airc(y,rd,n),c,ho);
     Sg+=Tg*ab*c;Tg*=1.-ab;Tn*=1.-ab*smoothstep(.024,.009,ts);if(Tg<.02)break;}
   if(Tg<.02)break;{float re=tb-ta-len;if(re>0.){float e=exp(-re*46.),y=alt(ta+len+min(re,.03)*.5);Sg+=Tg*(1.-e)*airc(y,rd,normalize(ro+rd*(ta+len+min(re,.05)*.7)));Tg*=e;}}       // the part of the deck too far off to look at closely is haze, or the horizon would be a hard line
   t=max(tb,t);if(Tg<.02)break;}
  vec3 n=normalize(ro+rd*min(t,.2));if(dn)Sg+=Tg*(miss>0.?airc(alt(t+.015),rd,n):airc(alt(min(t,.05)),rd,n)*.5);else{vec2 e=shell(0.);Sg+=Tg*sky(HA*ch(sat(dot(normalize(ro+rd*e.y),rd))),n,tr);{float hz=Tn*exp(-max(mu+.01,0.)*30.)*smoothstep(0.,-.004,uH);Sg=mix(Sg,airc(uH,rd,n),hz);}S+=Sg;o=vec4(S,Tg*smoothstep(-.004,0.,uH)*tr);return;}
  {float mh=min(-.01,-sqrt(2.*max(uH-(in0?DK[i0].y:DK[i0].x),0.))),hz=Tn*exp(min(mu-mh,0.)*30.)*smoothstep(0.,-.004,uH);           // full haze exactly where the deck below ends, or its edge would be a ruled line
Sg=mix(Sg,airc(uH,rd,n),hz);}S+=T*Sg*w;T*=1.-w;
  if(uH>-.004){float m=-sqrt(max(uH*(2.+uH),0.))/(1.+uH),hz=exp(min(mu-m,0.)*mix(13.,34.,smoothstep(0.,.05,uH)))*smoothstep(-.004,0.,uH)*smoothstep(.27,.08,uH);vec3 h=sky(HA*exp(-max(uH,0.)/HA)*ch(m),normalize(ro-rd*b0),tr);S=mix(S,h,hz);T=mix(T,tr,hz);}}     // toward the horizon all of it sinks into the same bright haze
 o=vec4(S,T);}`;
export class FX {
  constructor() { this.l = new Program('field-lines', LVS, LFS); this.m = new Program('motes', MVS, MFS); this.c = new Program('crystals', CVS, CFS); this.i = new Program('ring-ice', IVS, IFS); this.ih = new Program('ring-haze', RECT_VS, IHS); this.t = new Program('gas-stream', TVS, TFS); this.s = new Program('threads', SVS, SFS); this.b = new Program('blast', RECT_VS, BFS); this.cr = new Program('sharp-layer', FULL_VS, CRFS); this.g = new Program('torn-air', RECT_VS, GFS); this.d = new Program('deep-atmosphere', RECT_VS, DFS); this.va = gl.createVertexArray(); this.vm = gl.createVertexArray(); }
  // o: the planet from f.obj, pole: its axis, flat: how much taller it must be made to be a sphere
  deep(f, o, pole, flat, gate) {
    const st = v => V.mad(v, pole, (flat - 1) * V.dot(v, pole)), c = st(o.cam), r = V.len(c), h = r - 1; if (h > .30) return h; const q = f.q;
    this.pipe.beginLayer(q.layer); blend.off(); this.d.use({ ...f.rayU, uRight: st(f.rayU.uRight), uUp: st(f.rayU.uUp), uFwd: st(f.fwd), uRect: [-1, -1, 1, 1], uNoise: f.noise, uUpW: V.mul(c, 1 / r), uPole: pole, uSun: f.sun, uTime: f.time, uH: h, uGate: gate, uSteps: q.neb > 20 ? 8 : q.neb > 12 ? 6 : 4 }); quad(); this.pipe.endLayer(); return h;
  }
  // o: object from f.obj (camera in body radii), ax: 3x3 frame with the axis third, foot: radius of the ground they rise from, flat: flattening, spot: size of the glow where they land
  lines(f, o, { mode = 0, n, seg = 112, ax = [1, 0, 0, 0, 1, 0, 0, 0, 1], A, B = [0, 0, 0, 0], k, w = .006, c0, c1, pulse = [3, .5, .6, .12], hide, seed = 1, time, foot = 1, flat = 0, spot = 0, spotK = 1 }) {
    if (k <= .002) return; blend.add(); n = Math.max(3, Math.round(n * (.4 + .6 * f.q.stars))); gl.bindVertexArray(this.va); const y = 1 / (1 - flat) - 1, d = y * (o.rel[0] * ax[6] + o.rel[1] * ax[7] + o.rel[2] * ax[8]);
    this.l.use({ ...f.rayU, uFwd: f.fwd, uTime: time ?? f.time, uMode: mode, uSeg: seg, uSpots: false, uBody: [foot, y, spot], uCam: o.cam, uSun: f.sun, uAx: ax, uW: w, uSeed: seed, uK: k, uA: A, uB: B, uC0: c0, uC1: c1, uP: pulse, uOcc: hide === false ? NOOCC : occ([[o.rel[0] + ax[6] * d, o.rel[1] + ax[7] * d, o.rel[2] + ax[8] * d, 1]].concat(hide || [])) }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, seg * 2 + 2, n);
    if (spot) { this.l.set({ uSpots: true, uK: k * spotK }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n * 2); }
  }
  // the feeling of speed: points on many scales at once, of which only those show that take a few seconds to pass. p: place, v: way covered in one exposure, same unit
  rush(f, p, v, k, n = 640, least = 0, col = [.78, .98, 1.45]) {
    const l = Math.log(Math.max(V.len(v), 1e-30)) / Math.LN2 / 2; for (let j = Math.ceil(l + .6); j <= Math.floor(l + 5.4); j++) { const x = j - l, B = 4 ** j, w = smooth(.6, 2.2, x) * (1 - smooth(3.4, 5.4, x)) * (B < least ? 0 : 1); if (w * k < .004) continue;
      this.motes(f, { kind: 2, n: Math.round(n * f.q.stars), off: p.map((q, i) => -((q / B) % 1) + ((j * .377 * (i + 1)) % 1 + 1) % 1 + 2), vel: v, box: [B, B, B], size: .00042 * B, k: 3.4 * k * w, col }); }
  }
  motes(f, { kind, n, ax = [1, 0, 0, 0, 1, 0, 0, 0, 1], off, vel, box, h, size, k, col = [1, 1, 1] }) {
    if (k <= .002) return; kind === 2 ? blend.add() : blend.over(); const d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], up = [ax[3], ax[4], ax[5]], s = [up[0] + f.sun[0] * .7, up[1] + f.sun[1] * .7, up[2] + f.sun[2] * .7], l = Math.hypot(...s);
    (kind === 1 ? this.c : this.m).use({ ...f.rayU, uFwd: f.fwd, uTime: f.time, uNoise: f.noise, uSun: f.sun, uAx: ax, uOff: off.map(x => x - Math.floor(x)), uVel: vel, uBox: box, uH: h || [0, 0, 0], uLit: [d(s, f.right) / l, d(s, f.up) / l, d(s, f.fwd) / l], uSize: size, uK: k, uKind: kind, uCol: col, uOcc: NOOCC }); squares(this.vm, Math.round(n * (.35 + .65 * f.q.stars)));
  }
  // ax: the plane of the rings and its normal, way: [when, how high the plane lies above the eye] during the crossing, all in lengths of about one large block; glow: towards the planet.
  // One medium drifts by at one speed. Its blocks were laid out so that no two touch, and none lies where the camera will come through
  ice(f, { ax, way, k, glow, col = [1.62, 1.60, 1.56] }) {
    if (k <= .002 || !this.pipe) return; const B = [22, 1.7, 22], U = [1.15, .63], T0 = way[0][0], dT = way[1][0] - T0, high = t => { const x = clamp((t - T0) / dT, 0, way.length - 1.001), i = x | 0; return lerp(way[i][1], way[i + 1][1], x - i); }, wrap = (x, b) => x - b * Math.round(x / b);
    this.lumps ??= (() => { let s = 4711; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, out = [], R = Array.from({ length: 640 }, () => Math.min(.026 * (r() + .003) ** -.56, .44)).sort((a, b) => b - a);
      for (const q of R) for (let n = 0; n < 40; n++) { const p = [r() * B[0], (r() - .5) * B[1], r() * B[2]], off = (a, x) => Math.hypot(wrap(p[0] - a[0], B[0]), p[1] - a[1], wrap(p[2] - a[2], B[2])) - x; if (way.some(([t, h]) => off([-U[0] * t, -h, -U[1] * t], 3.3 * q + .20) < 0) || out.some(o => off(o, 1.1 * (o[3] + q) + .04) < 0)) continue; out.push([...p, q, r(), r(), r(), r(), r()]); break; } return out; })();
    const h = high(f.t), vy = (high(f.t + .05) - high(f.t - .05)) / .1, W = (x, y, z) => [ax[0] * x + ax[3] * y + ax[6] * z, ax[1] * x + ax[4] * y + ax[7] * z, ax[2] * x + ax[5] * y + ax[8] * z], ty = Math.hypot(...f.rayU.uUp), sx = Math.hypot(...f.rayU.uRight) + Math.abs(f.rayU.uShift[0]), sy = ty + Math.abs(f.rayU.uShift[1]), out = [];
    for (const b of this.lumps) { const x = wrap(b[0] + U[0] * f.t, B[0]), z = wrap(b[2] + U[1] * f.t, B[2]), r = b[3] * (1 - smooth(.72, 1, Math.max(Math.abs(x) / B[0], Math.abs(z) / B[2]) * 2)) * smooth(b[4] * .75, b[4] * .75 + .25, k); if (r < .002) continue; const p = W(x, h + b[1], z), w = V.dot(p, f.fwd); if (w < .05 || Math.abs(V.dot(p, f.right)) > w * sx + r * 1.6 || Math.abs(V.dot(p, f.up)) > w * sy + r * 1.6) continue;
      out.push([V.len(p), ...p, r, b[5], b[6] * 6.28 + f.t * (b[7] - .5) * .5, b[7], b[8]]); }
    out.sort((a, b) => b[0] - a[0]); const pl = [...W(0, 1, 0), h], snow = (n, box, size, near, far) => this.motes(f, { kind: 3, n: n * (.20 + .80 * f.q.stars) / (.35 + .65 * f.q.stars), ax, off: [U[0] * f.t / box, 0, U[1] * f.t / box], vel: [U[0] / 70, vy / 70, U[1] / 70], box: [box, B[1], box], h: [h, near, far], size, k, col });
    blend.trans(); this.ih.use({ ...f.rayU, uRect: [-1, -1, 1, 1], uNoise: f.noise, uSun: f.sun, uPl: pl, uCol: col, uOff: W(-U[0] * f.t, -h, -U[1] * f.t), uK: .042 * k }); quad();
    snow(30000, 18, .0075, 1.6, 99);
    if (out.length) { // blocks nearer than about three lengths are drawn in the soft layer, smeared by their motion; in between both ways overlap
      const put = (v, soft) => { const D = new Float32Array(v.length * 9); v.forEach((b, i) => { D.set(b.slice(1), i * 9); D[i * 9 + 8] = soft ? smooth(3.3, 2.7, b[0]) : 1; }); if (!this.iv) { this.iv = gl.createVertexArray(); this.ib = gl.createBuffer(); gl.bindVertexArray(this.iv); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); for (const [i, n] of [[0, 4], [1, 4], [2, 1]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, i * 16); gl.vertexAttribDivisor(i, 1); } }
        gl.bindVertexArray(this.iv); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.bufferData(gl.ARRAY_BUFFER, D, gl.STREAM_DRAW); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); this.i.use({ ...f.rayU, uPix: f.pix * (soft ? f.rh / this.pipe.lh : 1), uFwd: f.fwd, uNoise: f.noise, uSun: f.sun, uGlow: glow, uCol: col, uPl: pl, uMove: soft ? W(U[0] / 70, vy / 70, U[1] / 70) : [0, 0, 0] }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, v.length); gl.bindVertexArray(null); };
      const far = out.filter(b => b[0] > 2.7), near = out.filter(b => b[0] < 3.3); if (far.length) put(far, false); if (near.length) { this.pipe.beginLayer(f.q.layer); put(near, true); this.pipe.endLayer(); } }
    snow(6500, 6, .0066, .26, 2.6);
  }
  // knots: [x, y, z, radius, brightness, heat, clumping], relative to the camera in one common unit
  stream(f, knots, { hide, flow = 1, twist = .3, rag = 1, abs = 1, hot, cold, long = .74, root = 0, rootHot = hot, rootCold = cold, seed = 0, k = 1, seg = 48, time, fib = 0, mid = 0, layer = fib ? .36 : .5 }) {
    const n = Math.min(32, knots.length); if (k <= .002 || n < 2) return; const a = [], b = [], N = [], at = i => knots[Math.max(0, Math.min(n - 1, i))], sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]], dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    let run = [0], v = [.36, .80, .48]; for (let i = 1; i < n; i++) run.push(run[i - 1] + Math.hypot(...sub(at(i), at(i - 1))) * 2 / (at(i)[3] + at(i - 1)[3])); const s0 = run[n - 1] * mid;
    for (let i = 0; i < 32; i++) { const p = at(i), T = sub(at(Math.min(i, n - 1) + 1), at(Math.min(i, n - 1) - 1)), q = dot(v, T) / (dot(T, T) || 1), m = [v[0] - T[0] * q, v[1] - T[1] * q, v[2] - T[2] * q], l = Math.hypot(...m) || 1; v = [m[0] / l, m[1] / l, m[2] / l]; N.push(...v); a.push(p[0], p[1], p[2], p[3]); b.push((p[4] ?? 1) * k, p[5] ?? .5, p[6] ?? .5, run[Math.min(i, n - 1)] - s0); }
    let sides = 12; const far = Math.hypot(...at(n - 1).slice(0, 3)) > Math.hypot(...at(0).slice(0, 3)), soft = layer && this.pipe;           // the end that is farther away is drawn first
    if (soft) this.pipe.beginLayer(layer); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.SRC_ALPHA, gl.ZERO, gl.SRC_ALPHA); gl.bindVertexArray(this.va); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(far ? gl.CW : gl.CCW);
    this.t.use({ ...f.rayU, uFwd: f.fwd, uTime: time ?? f.time, uNoise: f.noise, uKnot: a, uTone: b, uNrm: N, uN: n, uSeg: seg, uSides: sides, uFlip: far ? 1 : 0, uFlow: flow, uTwist: twist, uRag: rag, uAbs: abs, uSeed: seed, uFib: fib, uFoot: soft ? 1 / layer : 1, uSteps: Math.round(f.q.neb * (soft ? .68 : .5)), uHot: hot, uCold: cold, uRoot: root, uLong: long, uRootH: rootHot, uRootC: rootCold, uOcc: occ(hide) });
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, sides * 2 + 2, seg); gl.frontFace(gl.CCW); gl.disable(gl.CULL_FACE); if (soft) this.pipe.endLayer();
    if (fib) { blend.add(); gl.bindVertexArray(this.va); this.s.use({ ...f.rayU, uFwd: f.fwd, uTime: time ?? f.time, uKnot: a, uTone: b, uNrm: N, uN: n, uSeg: 120, uFlow: flow, uTwist: twist, uSeed: seed, uHot: hot, uCold: cold, uOcc: occ(hide) }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 242, Math.round(fib * (.25 + .75 * f.q.stars))); }
  }
  // cam: camera relative to the planet, in planet radii; x: away from the star, y: the way the planet moves
  tail(f, pipe, cam, { x, y, k, gust = 0 }) {
    if (k <= .002) return; const z = V.cross(x, y), m = V.add(V.mul(x, 8), V.mul(y, -3)), r = f.rect(V.sub(m, cam), 11.5); if (!r) return;
    pipe.beginLayer(f.q.layer); blend.off(); this.g.use({ ...f.rayU, uRect: r, uCam: cam, uNoise: f.noise, uTime: f.time, uX: x, uY: y, uZ: z, uK: k, uGust: gust, uSteps: Math.round(f.q.neb * 1.1) }); quad(); pipe.endLayer();
  }
  // cam: camera relative to the centre in units of the shock radius; ripe: how far the billows have formed (at first the fireball is nearly even, and it must not flicker while it rushes past); fold: how finely the shell has crumpled so far; blue: the heat of the first second
  blast(f, pipe, cam, { k, age = 1, fold = 1, seed = 0, blue = 0, ripe = 1, calm = 0, rot = [1, 0, 0, 0, 1, 0, 0, 0, 1], layer = Math.min(.5, f.q.layer * 1.1) }) {
    if (k <= .002) return; const r = f.rect(cam.map(x => -x), age > .1 ? 2.1 : 1.21); if (!r) return;                    // with the neutron star before the lens it is far out of focus: there a coarser picture does
    pipe.beginLayer(f.cam.star > .999 ? layer * .62 : layer); blend.off(); this.b.use({ ...f.rayU, uRect: r, uCam: cam, uNoise: f.noise, uTime: f.time, uI: k, uAge: age, uFold: fold, uSeed: seed, uBlue: blue, uRipe: ripe, uCalm: calm, uSteps: Math.max(14, Math.round(32 * Math.sqrt(f.q.neb / 24))), uRot: rot }); quad(); pipe.bindScene(); blend.trans(); const h = pipe.half; this.cr.use({ uTex: h, uS: [pipe.lw, pipe.lh, 1 / h.w, 1 / h.h] }); quad();
  }
}
