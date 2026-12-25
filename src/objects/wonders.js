// Four things nobody has seen with their own eyes: a solar system being born, the bubbles over the Milky Way's centre,
// a cluster of galaxies bending light, and (a conjecture) our universe as one of many.
import { gl, Program, quad, blend, squares } from '../gl.js';
import { COMMON, RECT_VS, RAY, NOISE } from '../glsl.js';
import { PRJ } from './fx.js';
import { V } from '../math.js';
// ---- a protoplanetary disc in units of its outer radius, marched through as a flared volume. uAge 0 cloud, .4 the star lights up, 1 planets have cleared their lanes
const NFS = COMMON + RAY + NOISE + `out vec4 o;uniform vec3 uAxis;uniform float uTime,uK,uAge,uJet,uTurn,uVeil;uniform int uSteps;
float lanes(float r){float l=0.;for(int k=0;k<5;k++){float fk=float(k),R=.15+fk*.135+fk*fk*.014,x=(r-R)/(.017+.0100*fk);l=max(l,exp(-x*x)*(1.-.13*fk));}return l*smoothstep(.55,.95,uAge);}
float ang(float k){return 2.1*k*k+k+uTurn*.55*pow(.15+k*.135+k*k*.014,-1.5)*.09;}
void main(){vec3 rd=ray(),ro=uCam;float b=dot(ro,rd);vec3 pc=ro-b*rd;float q1=length(pc);vec3 e1=normalize(cross(uAxis,vec3(.31,.2,.93))),e2=cross(uAxis,e1);
 vec3 O=vec3(dot(ro,e1),dot(ro,e2),dot(ro,uAxis)),D=vec3(dot(rd,e1),dot(rd,e2),dot(rd,uAxis));float dz=D.z,hz=O.z,sg=sign(hz),on=smoothstep(.36,.47,uAge);vec3 c=vec3(0.),TT=vec3(1.);
 float Z=.30,za=(-Z-O.z)/(abs(dz)<1e-3?1e-3:dz),zb=(Z-O.z)/(abs(dz)<1e-3?1e-3:dz),bb=dot(O,D),cc=dot(O,O)-1.45*1.45,dd=bb*bb-cc;
 if(dd>0.){dd=sqrt(dd);float t0=max(max(min(za,zb),-bb-dd),0.),t1=min(max(za,zb),-bb+dd);
  for(int i=0;i<3&&t1>t0;i++){float rm=min(max(length((O+D*t0).xy),length((O+D*t1).xy)),1.3),zl=3.*(.010+.082*pow(rm,1.28)),iz=1./(abs(dz)<1e-3?1e-3:dz),ta=(-zl-O.z)*iz,tb1=(zl-O.z)*iz;t0=max(t0,min(ta,tb1));t1=min(t1,max(ta,tb1));}   // the flared disc is thin near the star: march only where there is gas
  if(t1>t0){float dt=(t1-t0)/float(uSteps),j=ign(gl_FragCoord.xy);
  for(int i=0;i<uSteps;i++){float t=t0+(float(i)+j)*dt;vec3 p=O+D*t;float r=length(p.xy);if(r<.012||r>1.30)continue;float h=.010+.082*pow(r,1.28),zz=p.z/h;if(abs(zz)>3.)continue;
   float lr=log(r+.03),th=atan(p.y,p.x),om=pow(r+.06,-1.5)*.10,n=0.,m=0.;gW=max(uPix*t,dt*.025);
   for(int k=0;k<2;k++){float f=fract(uTime/14.+float(k)*.5),w=1.-abs(2.*f-1.),a=th-om*(f-.5)*14.;vec2 q=vec2(cos(a),sin(a)),z=vec2(cos(a+lr*1.3),sin(a+lr*1.3));vec4 x=nzl(vec3(q*.30,lr*.75+float(k)*.4+p.z*.6),1.2),y=nzl(vec3(z*.62,lr*2.7+x.r*.55+p.z*2.2),3.6),v=nzl(vec3(z*1.5+.3,lr*7.+y.a*.8),9.);n+=w*(x.r*.40+y.a*.42+v.r*.28);m+=w*(y.b*.6+v.b*.4);}
   n=smoothstep(.30,.74,n);float arm=.5+.5*sin(2.*th+lr*7.5-uTurn*1.5+n*.9);n+=(arm*arm-.30)*.75*(1.-smoothstep(.50,.88,uAge));float la=lanes(r),wall=max(lanes(r-.022)-la,0.),rag=(n-.5)*.16;
   float S=pow(r+.09,-.55)*smoothstep(1.06,.60,r+rag)*smoothstep(.016,.06,r)*(1.-.955*la),V=exp(-.5*zz*zz),rho=S*V*(.12+1.55*max(n,0.))*(.25+1.6*m*m);
   float ts=5.5*exp(-.5*zz*zz*1.15)*smoothstep(.02,.22,r)*(.6+.8*n)*(1.-.75*la),li=on*(exp(-ts)*1.0+.030+1.5*wall*V)/(r*r+.010)*.115;                 // starlight skims the upper layers; the midplane lies in their shadow
   vec3 sc=mix(vec3(1.,.40,.155),vec3(1.,.82,.58),exp(-r*4.6))*li+vec3(1.,.20,.045)*(.0065+.0055*on)/(r*r+.020)*(1.-.35*on)+vec3(.34,.20,.30)*.010;
   float kp=17.;c+=TT*sc*rho*kp*dt;TT*=exp(-rho*kp*dt*vec3(.72,1.,1.30));}}}
 float T=dot(TT,vec3(.3333));
 // planets, each in the lane it has swept
 if(uAge>.6)for(int k=0;k<5;k++){float fk=float(k),R=.15+fk*.135+fk*fk*.014,A=ang(fk);vec3 P=vec3(cos(A)*R,sin(A)*R,0.)-O;float t=dot(P,D),q=length(P-D*t),s=.0026+.0012*fk+uPix*t*.8;c+=vec3(1.,.80,.60)*smoothstep(.62,.9,uAge)*(exp(-q*q/(s*s))*1.7+exp(-q*q/(s*s*30.))*.16)*(.3+.7*T);}
 // the star, and the light it scatters
 float tb=exp(-q1*q1*16000.)*on*(b<0.?1.:0.);c+=vec3(1.,.84,.62)*(tb*34.+on*.0010/(q1*q1+.0006)+on*.045*exp(-q1*5.))*mix(T,1.,.45);
 // jets: knots thrown out every few years, ploughing into the cloud
 if(uJet>0.){float dq=hz,den=max(1.-dz*dz,1e-3),s=(dq-dz*b)/den,t=dz*s-b;if(t>0.){vec3 dv=ro+rd*t-uAxis*s;float d=length(dv),h=abs(s),len=3.0*uJet,wd=.008+.020*h;vec3 v=vec3(d/wd*.10,h*.9-uTime*.16,sign(s)*.3);gW=uPix*t;float n=nzl(v,2.).b,n2=nzl(v*vec3(2.,2.7,1.)+.4,5.).a,kn=pow(.5+.5*sin(h*11.-uTime*3.6+n*3.),4.);
   float J=(exp(-sq(d/wd)*2.2)*(.22+1.9*kn)+exp(-sq(d/wd/2.8)*1.6)*.16*n)*(.25+1.6*n*n2*2.)*smoothstep(.015,.07,h)*smoothstep(len,len*.7,h)/max(sqrt(den),.35)/(1.+h*.9);float bow=exp(-sq((h-len+.12+d*1.1)/.15))*exp(-sq(d/.13))*pow(n,1.5)*1.6*smoothstep(3.0,2.2,len*.7);
   c+=(mix(vec3(.45,.62,1.),vec3(1.,.36,.40),smoothstep(.15,1.6,h))*J*1.15+vec3(1.,.34,.28)*bow*.5)*((s*sg<0.)?mix(T,1.,smoothstep(.9,1.3,h)):1.);}}
 // the dark cloud it is forming in: a globule of dust that drifts in front of the nebula and swallows the camera. Two layers at different depths, so their edges slide over each other.
 // What light gets through its thin edges is red; the side turned to the nebula's hot stars (uRight points away from them) carries a faint bright rim, where it is being burnt off.
 gW=max(uPix*max(-b,.5),.002)*2.;vec3 pn=pc*.42+uAxis*.3,pf=(ro+rd*max(-b-.9,0.))*.42;vec4 w1=nzl(pn*.62,.5),w2=nzl(pn*1.7+w1.r*.5,1.5),w3=nzl(pn*5.1+w2.rga*.55,5.),v1=nzl(pf*1.0+.37,1.),v2=nzl(pf*3.4+v1.rga*.6+.6,3.4);
 float qv=length(ro+rd*max(-b,0.)),sd=2.30-qv+(w1.r-.5)*2.4+(w2.r-.5)*1.1+(w3.r-.5)*.42,sf=1.75-qv+(v1.r-.5)*3.4+(v2.r-.5)*1.3,edge=smoothstep(4.2,3.3,q1);
 float t1=smoothstep(-.45,1.15,sd),t2=smoothstep(-.6,1.5,sf),tau=(t1*t1*3.1*(.55+.9*w3.b)+t2*t2*1.5*(.5+v2.b))*edge*uVeil,veil=1.-exp(-tau),face=sat(.35-.85*dot(pc,normalize(uRight))/max(q1,.2));
 vec3 burn=vec3(1.,.36,.24)*exp(-sq((sd-.42-(w3.b-.5)*.5)/.20))*(.12+1.3*w3.b*w3.b)*(.05+.95*face)*.17+vec3(1.,.27,.10)*tau*exp(-tau*1.6)*.055;
 vec3 dust=vec3(.30,.135,.08)*(.12+1.1*sat((w2.a-w1.r)*1.5+(w3.r-.5)*1.5+.10))*(.3+.7*face)*.11*smoothstep(.3,1.,sd)*exp(-max(sd-1.,0.)*1.2);
 c+=vec3(1.,.42,.20)*on*.020*(.3+1.4*w2.a)/(q1*q1+.35)*T*smoothstep(2.9,.9,q1);
 o=vec4(c*uK*edge+(burn+dust)*uVeil*edge*mix(1.,T,uK),mix(1.,T,min(uK,1.))*(1.-veil));}`;
// ---- two lobes of hot gas, blown from the galaxy's centre: an hourglass, open and faint at the waist, brightest where one looks along its thin wall (eROSITA's outer pair, Fermi's inner pair).
// Marched through as soft gas. Units of the galaxy's radius, uRot to its own axes
const UFS = COMMON + RAY + NOISE + `out vec4 o;uniform mat3 uRot;uniform float uTime,uK,uGrow;uniform int uSteps;
float wall(float r,float h,vec2 S){float y=h/S.y,m=sqrt(r*r/(S.x*S.x*pow(y+.012,1.15))+pow(y,2.6));return m>1.?exp(-sq((m-1.)/(.055+.13*y))):exp(-sq((1.-m)/.115))*.93+.07*exp(-(1.-m)*2.);}
void main(){o=vec4(0.,0.,0.,1.);vec3 rd=uRot*ray(),ro=uRot*uCam;vec2 S=vec2(.47,.94)*uGrow,I=vec2(.25,.62)*uGrow;float A=dot(rd.xy,rd.xy),B=dot(ro.xy,rd.xy)/A,C=(dot(ro.xy,ro.xy)-sq(S.x*1.35))/A,q=B*B-C;if(q<=0.)return;q=sqrt(q);
 float iz=1./(abs(rd.z)<1e-4?1e-4:rd.z),za=(-S.y*1.16-ro.z)*iz,zb=(S.y*1.16-ro.z)*iz,t0=max(max(min(za,zb),-B-q),0.),t1=min(max(za,zb),-B+q);if(t1<=t0)return;
 float dt=(t1-t0)/float(uSteps),j=ign(gl_FragCoord.xy),tp=-ro.z*iz,hide=mix(.22,1.,smoothstep(.55,1.05,length(ro.xy+rd.xy*tp)));vec3 c=vec3(0.);                       // the disc dims what lies behind it
 for(int i=0;i<uSteps;i++){float t=t0+(float(i)+j)*dt;vec3 p=ro+rd*t;float h=abs(p.z),r=length(p.xy);if(h<.004)continue;gW=max(uPix*t*2.,dt*.35);vec4 n=nzl(p*vec3(1.1,1.1,.72)-vec3(0.,0.,sign(p.z)*uTime*.006),1.1);h*=1.+(n.r-.5)*.26;r*=1.+(n.a-.5)*.55;
  float a=wall(r,h,S),b=wall(r,h,I),up=smoothstep(.0,.42,h/S.y);if(a+b<.004)continue;vec4 m=nzl(p*vec3(3.1,3.1,1.7)+n.rga*.45-vec3(0.,0.,sign(p.z)*uTime*.012),3.);
  float w=.10+3.4*sq(sat(m.b*.62+m.r*.34+n.r*.36-.40));c+=(mix(vec3(.26,.24,.70),vec3(.86,.38,.40),smoothstep(.36,.64,n.b*.5+m.a*.5))*a*w*mix(.20,1.,up)*(1.15-.80*h/S.y)+vec3(.22,.46,.95)*b*(.25+.75*w)*mix(.25,1.,smoothstep(0.,.35,h/I.y))*(1.1-.6*h/I.y)*.62)*(t>tp?hide:1.);}
 o=vec4(c*uK*dt*4.2,1.);}`;
// ---- light from far behind a cluster arrives by several roads at once: thin lens, softened core, a little shear
const GFS = COMMON + RAY + `out vec4 o;uniform vec2 uC,uAsp;uniform float uK,uE,uCore,uFar,uTime;uniform vec2 uShear,uDrift;
vec3 gal(vec2 p,float f,float seed,float px){vec3 c=vec3(0.);vec2 g=p*f,i0=floor(g),sd=sign(g-i0-.5);for(int j=0;j<4;j++){vec2 ci=i0+vec2(j&1,j>>1)*sd;vec2 h=hash22(ci+seed),k=hash22(ci*1.7+seed+9.1);if(k.x>.62)continue;vec2 d=g-ci-.15-.7*h;float z=.045+.16*pow(h.y,5.),d2=dot(d,d);if(d2>min(z*z*42.,.41))continue;float a=h.x*6.28,q=.28+.6*k.y,cut=smoothstep(.41,.20,d2);d=mat2(cos(a),sin(a),-sin(a),cos(a))*d;d.y/=q;float r=length(d)/z;           // the four nearest cells; most of the sky between the galaxies is empty
  float sp=.75+.45*cos(2.*atan(d.y,d.x)-log(r+.2)*5.);vec3 t=k.y>.55?vec3(.42,.66,1.):h.x>.5?vec3(1.,.62,.34):vec3(.95,.90,.80);c+=t*(exp(-r*1.5)*mix(1.,sp,smoothstep(.3,1.,r))*.75+exp(-r*r*5.)*1.1)*(.25+k.x*1.3)*cut;}return c;}
void main(){vec2 u=(vNdc-uC)*uAsp;float r2=dot(u,u);vec2 s=u*(1.-uE*uE/(r2+uCore*uCore));s+=vec2(uShear.x*u.x+uShear.y*u.y,uShear.y*u.x-uShear.x*u.y);s+=uDrift;
 // the magnification keeps surface brightness, so arcs are as bright as the galaxies they come from
 vec3 c=gal(s,3.1,3.,1.)*1.5+gal(s+7.3,6.1,11.,1.)*1.1+gal(s-3.9,12.,23.,1.)*.55;float ring=exp(-sq((sqrt(r2)-uE)/(uE*.55)));o=vec4(c*uK*(.12+1.75*ring)*smoothstep(uE*.10,uE*.55,sqrt(r2)),1.);}`;
// ---- the last kind of galaxy: it has swallowed all its neighbours, whose remains stand round it as shells, and only its red dwarfs still shine. One by one they go out, from the edge inward
const EFS = COMMON + RAY + NOISE + `out vec4 o;uniform mat3 uRot;uniform float uK,uGone;
float left(float r,float n){return smoothstep(-.10,.16,1.08-r*.62+(n-.5)*.55-uGone*1.22);}                       // the share still burning at this distance
void main(){vec3 rd=uRot*ray(),ro=uRot*uCam;float I=0.,ns=0.;vec3 c=vec3(0.);float b=dot(ro,rd);vec3 P=ro-b*rd;float q=length(P);if(q>1.6||b>0.){o=vec4(0.);return;}
 gW=uPix*abs(b);vec3 u=P/max(q,1e-3);vec4 n0=nzl(P*.9+.2,.9),n1=nzl(P*2.7+.6,2.7);float n=n0.r*.6+n1.a*.4;
 for(int k=0;k<3;k++){float fl=k==0?.58:k==1?.085:.60,re=k==0?.105:k==1?.30:.42;vec3 S=vec3(1.,1.,fl),a=ro/S,d=rd/S;float A=dot(d,d),B=dot(a,d);float m=sqrt(max(dot(a,a)-B*B/A,0.)),x=(m+.004)/re;   // spheroids, seen from any side
  float f=k==0?3.4*exp(-3.4*(pow(x,.42)-.35)):k==1?.80*exp(-x*1.05)*smoothstep(3.3,1.7,x+(n-.5)*1.7)*(.7+.6*n1.r):.105*exp(-2.4*(pow(x,.6)-.6));f*=1./sqrt(A)/max(fl,.36)*left(m,n);I+=f;if(k==1)ns=f;}
 // a ragged ring of old dust round the waist, darkening what lies behind it
 float t=-ro.z/(abs(rd.z)<1e-4?1e-4:rd.z);if(t>0.){vec2 h=(ro+rd*t).xy;float r=length(h),a=atan(h.y,h.x);vec4 w=nzl(vec3(h*2.1,.3),2.1),w2=nzl(vec3(h*6.3+w.r,.7),6.3);float ta=smoothstep(.13,.24,r)*smoothstep(.60,.36,r+(w.r-.5)*.24)*smoothstep(.30,.75,w.a*.55+w2.b*.5)*2.6/(abs(rd.z)+.20),fr=t<-b?.80:.26;I*=1.-fr*(1.-exp(-ta));}
 // shells: the wreckage of small galaxies, swinging through the big one until it stands still in arcs
 for(int k=0;k<4;k++){float fk=float(k),R=.62+.19*fk+.05*sin(fk*4.1),sd=mod(fk,2.)*2.-1.,y=q/R*(1.+.30*(n0.a-.5)+.11*(n1.r-.5));float an=dot(u,normalize(vec3(.88,.40+.1*fk,.18)))*sd;float arc=smoothstep(.42+.06*fk,.96,an+(n0.r-.5)*.35);I+=arc*smoothstep(1.05,.93,y)*exp(-max(1.-y,0.)*5.5)*(.062-.009*fk)*(n1.r*n1.a*3.4)*left(q*.8,n);}
 float g=clamp(I,0.,4.);c=mix(vec3(1.,.150,.026),vec3(1.,.46,.17),smoothstep(.0,1.7,g))*g*(.82+.36*n);
 o=vec4(c*uK*smoothstep(1.6,1.2,q),1.);}`;
const EVS = COMMON + PRJ + `uniform mat3 uRot;uniform vec3 uCam;uniform float uK,uGone;out vec2 q;out vec3 vC;
void main(){float i=float(gl_VertexID>>2);vec3 h=hash33(vec3(i*.137,i*.071+3.,i*.0113)),g=hash33(vec3(i*.0931+7.,i*.0217,i*.311));float k=step(.60,g.x)+step(.90,g.x);
 float r=k<.5?.06+.42*pow(h.x,1.6)/(1.15-h.x):k<1.5?.10-.24*log(1.-h.x*.985):.12+1.1*h.x*h.x,cs=2.*h.y-1.,a=6.2832*h.z,s=sqrt(1.-cs*cs);vec3 p=k>.5&&k<1.5?vec3(cos(a)*r,sin(a)*r,(g.y-.5)*.075*(1.+r)):vec3(s*cos(a),s*sin(a),cs*.66)*r;
 float die=clamp(1.10-r*.55+(g.z-.5)*.85,.06,1.02),y=die-uGone,on=smoothstep(-.012,.02,y),fl=exp(-sq((y-.03)/.030))*step(.93,g.y);                                       // a red dwarf burns longest, and at the very end turns blue-white before it fades
 vec3 d=p*uRot-uCam;float z=dot(d,uFwd);vec2 c=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.;float L=pow(fract(g.y*7.7+g.z*3.1),14.)*.75+.045,w=(.80+.5*L+.55*fl)*uPix*1.15*z;vec3 X=normalize(uRight),Y=normalize(uUp);q=c;gl_Position=z<=0.||on<=0.?vec4(9.,9.,9.,1.):prj(d+(X*c.x+Y*c.y)*w*1.8);
 vC=mix(mix(vec3(1.,.20,.05),vec3(1.,.50,.22),g.x),vec3(.62,.80,1.),fl)*(L*on*(.85+.15*sin(uTime*(2.+5.*g.x)+i))+1.1*fl)*uK*min(1.,.0009/uPix/length(d)*2.4);}`;
const EPS = `in vec2 q;in vec3 vC;out vec4 o;void main(){float r=dot(q,q);if(r>1.)discard;o=vec4(vC*(exp(-r*5.5)-.004),1.);}`;
// ---- a neighbour (units of our own horizon, ours at the origin): a far larger bubble that drifts in, touches our shell and dents it. Where the two walls meet stands a glowing disc
const NBS = COMMON + RAY + NOISE + `out vec4 o;uniform mediump sampler2DArray uWeb;uniform vec4 uBub;uniform vec3 uX;uniform float uK,uTime,uTouch,uDie,uHeat;
float web(vec3 p,float l,float s,float w){s*=uBub.w*.30;vec2 u=vec2(dot(p,vec3(.31,.02,.95)),dot(p,vec3(-.17,.98,.03)))*s+l*.37;float v=textureLod(uWeb,vec3(u,l),log2(max(w*s*2048.,1.))+.3).r,b=textureLod(uWeb,vec3(u*.31+.2,mod(l+3.,8.)),3.).r;float x=max(v-.295-uDie*.55,0.)*1.7;return x*x*(.25+2.6*x)*smoothstep(.16,.44,b)*2.;}
void main(){vec3 rd=ray(),ro=uCam,C=uBub.xyz,ax=normalize(C);float R=uBub.w,b=dot(ro-C,rd);vec3 pc=ro-C-b*rd;float q=length(pc)/R,pw=uPix*max(-b,.1)/R,cov=sat((1.-q)/pw+.5);o=vec4(0.,0.,0.,1.);
 float b1=dot(ro,rd),q1=length(ro-b1*rd),mine=smoothstep(1.+pw*R,1.-pw*R,q1);vec3 c=vec3(0.);float A=max(uTouch,1e-3);
 {vec3 m0=ro-b1*rd;float k0=sqrt(max(1.-q1*q1,0.));mine*=max(smoothstep(R-.02,R+.02,length(m0+rd*k0-C)),smoothstep(R-.02,R+.02,length(m0-rd*k0-C)));}
 if(cov>0.){float mu=sqrt(max(1.-q*q,0.)),h=mu*R;vec3 n1=normalize(pc-rd*h),n2=normalize(pc+rd*h),P1=C+n1*R;
  gW=pw/max(mu,.15)*1.6;float m=nzl(n1*1.7+vec3(0.,uTime*.0012,.4),1.7).a;
  float l1=pow(1.-mu,4.),l2=pow(1.-mu,14.),l3=pow(1.-mu,60.);
  c+=vec3(.42,.022,.050)*l1*.20*(.75+.5*m)+vec3(1.,.12,.060)*l2*.42*(.75+.5*m)+vec3(1.,.55,.38)*l3*1.25;                                                 // its wall: black where we look straight at it, a burning edge where we look along it
  for(int k=0;k<3;k++){float fk=float(k),z=.62-fk*.55;vec3 N=vec3(.94,.16,-.30);float t=(z-dot(pc+rd*(-0.),N)/R)/dot(rd,N);vec3 p=(pc/R+rd*t);float e=length(p);if(e>1.)continue;                                          // and in its depths a web that is not ours
   float x=web(p,1.+2.*fk,.62+.18*fk,pw)*smoothstep(1.,.55,e);c+=mix(vec3(.75,.030,.045),vec3(1.,.46,.24),sat(x*1.3))*x*(1.45-.35*fk);}
  float g=max(length(P1-ax*dot(P1,ax))-A,0.),near=max(length(P1)-1.,0.);c+=vec3(1.,.42,.17)*(exp(-near*3.2)*.045*(1.-uDie)+uHeat*exp(-g*7.)*.10*smoothstep(.9,.0,near));   // our light, and that of the disc, falls on it
  c*=mix(1.,mix(.10,1.,uDie),mine)*cov;}
 // the disc: that part of its wall which stands inside our shell. Its rim burns; the face is a film, crossed by ripples that run outward
 if(uTouch>0.)for(int k=0;k<2;k++){float d=R*R-dot(pc,pc);if(d<0.)break;float t=-b+(k==0?-1.:1.)*sqrt(d);if(t<=0.)continue;vec3 p=ro+rd*t;float out1=smoothstep(1.16,1.0,length(p));if(out1<=0.)continue;
  vec3 n=(p-C)/R;float a=length(p-ax*dot(p,ax)),m=max(abs(dot(n,rd)),.16);vec3 e1=normalize(cross(ax,uX)),e2=cross(ax,e1);vec2 u=vec2(dot(p,e1),dot(p,e2)),v=u/max(a,1e-3);gW=uPix*t/m;
  vec4 z=nzl(vec3(v*.42,a*.22-uTime*.020),.45),y=nzl(vec3(v*1.7,a*.55-uTime*.055+z.r),1.8);float x=a/(A*(1.+.05*(z.a-.5)));if(x>1.5)continue;
  float rip=pow(.5+.5*cos(a*27.-uTime*3.6+z.r*7.),3.),edge=exp(-sq((x-1.)/.022))*2.2+exp(-abs(x-1.)*13.)*.62+smoothstep(1.02,.99,x)*pow(x,6.)*.34,face=smoothstep(1.,.93,x)*(.030+.30*pow(x,1.6)*y.b*y.b+.13*rip*(.3+y.a)*(.25+x))+exp(-x*x*9.)*.30*max(uHeat-1.05,0.);
  vec3 col=mix(mix(vec3(.85,.10,.10),vec3(1.,.42,.13),sat(face*3.2)),vec3(1.,.86,.66),sat(edge*.55+face*.6));col=mix(vec3(1.,.13,.035),col,smoothstep(.05,.85,uHeat));c+=col*(edge*(.35+1.1*y.a)+face)*out1*out1/sqrt(m)*uHeat*.95;}
 o=vec4(c*uK,1.);}`;
// ---- universes beside ours, as bubbles in a foam (eternal inflation). uOut: how many have gone dark
const VVS = COMMON + PRJ + `layout(location=0) in vec4 aB;layout(location=1) in vec4 aC;uniform vec3 uCam;uniform float uK,uOut;out vec2 q;out vec4 v;out vec4 vL;out float vS;out vec4 vR;
void main(){float R=aB.w;vec3 r=aB.xyz-uCam;float z=dot(r,uFwd),d=length(r);vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;float g=1.10+min(3.*uPix*d/R,1.);q=c*g;float a=R*g/sqrt(max(d*d-R*R,1e-3))*d;vec3 X=normalize(cross(r,vec3(0.,1.,0.01))),Y=normalize(cross(X,r));gl_Position=d<R*1.3||z<0.?vec4(9.,9.,9.,1.):prj(r+(X*c.x+Y*c.y)*a);vR=vec4(r+(X*c.x+Y*c.y)*a,step(length(uCam),d));
 v=vec4(aC.xyz,fract(aC.x*7.3+aC.y));float t=aC.w;vS=R/d/uPix;                                      // first the stars inside go out, one universe after another; long after that the last black hole evaporates, and the film is gone
 float near=smoothstep(R*1.6,R*7.,d);vL=vec4(smoothstep(0.,.10,.03+.58*t-uOut),(exp(-d/(1.6*length(uCam)))*1.65+.62)*.72*uK*mix(.10,1.,near)*mix(clamp(vS*vS*2.2,.16,1.2),1.,smoothstep(1.2,9.,vS)),exp(-sq((.67+.30*t-uOut)*70.)),mix(.22,.012,smoothstep(R*2.,R*8.,d)));vL.x*=1.;v.w=smoothstep(-.02,.02,.67+.30*t-uOut);}`;
const VFS = COMMON + NOISE + `in vec2 q;in vec4 v;in vec4 vL;in float vS;in vec4 vR;out vec4 o;uniform float uTime;uniform vec3 uCam;
void main(){float r=length(q),px=1./max(vS,.5),soft=max(vL.w,px*1.2);vec3 id=v.xyz*7.;vec2 h=q/max(r,1e-3);gW=.02;
 float wob=nzl(vec3(h*.16+id.xy,id.z+uTime*.004),.2).r-.5,rr=r*(1.+.16*wob);if(rr>1.+soft)discard;                                                      // a film under tension: nearly round, never quite
 float e=sqrt(max(1.-rr*rr,0.)),in1=smoothstep(1.+soft,1.-soft,rr);vec3 p=vec3(q,e)*.42+id;gW=px*.42;vec4 n=nzl(p*.8,.8),m=nzl(p*2.6+n.rga*.5,2.6);
 float lit=smoothstep(.42,.70,nzl(vec3(h*.24+id.yz,id.x),.3).a*.6+n.r*.4),r1=min(rr,1.),film=(pow(r1,mix(9.,26.,v.y))*1.2+pow(r1,4.)*.10)*(.10+2.6*lit*lit)*(.5+1.0*m.a),k=v.x;
 vec3 F=k<.45?vec3(1.,.50,.20):k<.75?vec3(.46,.62,1.):k<.88?vec3(1.,.22,.10):vec3(.62,.48,1.),c=vec3(0.);float core=exp(-rr*rr*3.2);
 if(k<.18){float co=exp(-rr*rr*6.);c=mix(vec3(1.,.30,.07),vec3(1.,.92,.80),sat(co*1.3+(m.r-.5)*.8))*(.030+1.0*co*co)*(.35+1.3*n.r)*smoothstep(1.02,.55,rr);}                                   // still in its first light
 else if(k<.50){float w=pow(sat(1.-abs(m.r*.6+n.a*.4-.5)*7.),2.5)*(.15+2.*m.b*m.b);vec3 W=v.z<.6?vec3(.22,.38,1.):v.z<.85?vec3(1.,.48,.22):vec3(.62,.20,.62);c=W*(w*.62+.05)*smoothstep(1.,.25,rr)*(.3+core)*in1;}      // grown up: a web of its own
 else c=F*.012*(.4+n.r)*in1;                                                                                                                      // most came out empty
 float tiny=smoothstep(5.,1.4,vS);c=mix(c,(F*.70+vec3(.20))*exp(-r*r*1.1)*(.30+2.6*pow(v.z,4.)),tiny);          // too far to have a shape: only a grain of light
 c*=vL.x*vL.y;c+=F*(1.-.8*tiny)*film*in1*vL.y*.62*(.16+.84*vL.x)*v.w;c+=vec3(1.,.90,.78)*vL.z*(exp(-r*r/(.0002+px*px*1.6))*1.3+exp(-r*r*40.)*.03)*min(vL.y*9.,1.);
 float cov=in1*(k<.50?.55+.4*vL.x:.42)*v.w*min(vL.y*5.,1.);o=vec4(c,cov);{vec3 d=normalize(vR.xyz);float b=dot(uCam,d);o*=1.-vR.w*smoothstep(1.004,.99,sqrt(max(dot(uCam,uCam)-b*b,0.)));}}`;
export class Wonders {
  constructor() { this.n = new Program('newborn', RECT_VS, NFS); this.u = new Program('fermi-bubbles', RECT_VS, UFS); this.g = new Program('lensed-galaxies', RECT_VS, GFS); this.v = new Program('multiverse', VVS, VFS); this.e = new Program('last-galaxy', RECT_VS, EFS); this.es = new Program('last-stars', EVS, EPS); this.nb = new Program('neighbour', RECT_VS, NBS); this.va = gl.createVertexArray(); this.vn = gl.createVertexArray(); }
  newborn(f, cam, u, pipe) { if (u.uK <= .002) return; const r = f.rect(cam.map(x => -x), 4.2); if (!r) return; pipe.beginLayer(f.q.neb > 20 ? .68 : f.q.neb > 12 ? .60 : .52); blend.off(); this.n.use({ ...f.rayU, uRect: r, uCam: cam, uNoise: f.noise, uTime: f.time, uSteps: Math.round(3 + f.q.neb * .72), ...u }); quad(); pipe.endLayer(); }
  bubbles(f, o, k, grow, pipe) { if (k <= .002 || grow < .01) return; const r = f.rect(o.rel, 1.25); if (!r) return; pipe.beginLayer(.5); blend.off(); this.u.use({ ...f.rayU, uRect: r, uCam: o.cam, uNoise: f.noise, uRot: o.rot, uTime: f.time, uK: k, uGrow: grow, uSteps: Math.round(3 + f.q.neb * .75) }); quad(); pipe.endLayer(); }
  lensed(f, c, u) { if (u.uK <= .002) return; blend.add(); this.g.use({ ...f.rayU, uRect: [-1, -1, 1, 1], uC: c, uAsp: [f.tX / f.tY, 1], uTime: f.time, ...u }); quad(); }
  // the lonely galaxy: k its light, gone 0..1 how many of its stars have burnt out
  ember(f, o, k, gone) {
    if (k <= .001) return; const r = f.rect(o.rel, 1.6); if (!r) return; const u = { ...f.rayU, uCam: o.cam, uRot: o.rot, uGone: gone, uTime: f.time };
    blend.add(); this.e.use({ ...u, uRect: r, uNoise: f.noise, uK: .42 * k }); quad();
    this.es.use({ ...u, uFwd: f.fwd, uK: .75 * k }); squares(this.vn, Math.round(15000 * f.q.gpts)); gl.bindVertexArray(null);
  }
  neighbour(f, cam, { bub, touch, k, die, heat }, web) {
    if (k <= .002) return; const r = f.rect(V.sub(bub.slice(0, 3), cam).map(x => x / bub[3]), 1.01); if (!r) return; blend.add();
    this.nb.use({ ...f.rayU, uRect: r, uCam: cam, uBub: bub, uX: [.2, .9, .3], uWeb: web, uNoise: f.noise, uTime: f.time, uTouch: touch, uK: k, uDie: die, uHeat: heat }); quad();
  }
  many(f, cam, k, out) {
    if (k <= .002) return; const N = Math.round(9000 * (.4 + .6 * f.q.stars));
    if (!this.foam) { // where the others are: none in front of ours, so it stays in view until the end
      let h = 77; const R = () => (h = (h * 16807) % 2147483647) / 2147483647, L = []; while (L.length < 9000) { const r = R() < .028 ? 5 * Math.exp(3.6 * R()) : 26 + 420 * R() ** .40, c = 2 * R() - 1, a = 6.2832 * R(), s = Math.sqrt(1 - c * c), p = [r * s * Math.cos(a), r * c, r * s * Math.sin(a)], q = .10 + .75 * R() ** 6 + 2.6 * R() ** 22; let ok = 1; for (const z of [122, 129, 136, 143, 150]) { const u = [Math.sin(z / 57.3) * .98, .19, Math.cos(z / 57.3) * .98], d = V.dot(p, u); if (d > 0 && V.len(V.mad(p, u, -d)) < q + 1.5 + d * .05) ok = 0; } if (ok) L.push([...p, q, R(), R(), R(), R()]); }
      this.foam = L; this.fb = gl.createBuffer(); this.fd = new Float32Array(9000 * 8); gl.bindVertexArray(this.va); gl.bindBuffer(gl.ARRAY_BUFFER, this.fb); gl.bufferData(gl.ARRAY_BUFFER, this.fd.byteLength, gl.DYNAMIC_DRAW); for (const l of [0, 1]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, l * 16); gl.vertexAttribDivisor(l, 1); } }
    const o = this.foam.slice(0, N); for (const b of o) b.d = (b[0] - cam[0]) ** 2 + (b[1] - cam[1]) ** 2 + (b[2] - cam[2]) ** 2; o.sort((a, b) => b.d - a.d); o.forEach((b, i) => this.fd.set(b, i * 8));
    blend.over(); gl.bindVertexArray(this.va); gl.bindBuffer(gl.ARRAY_BUFFER, this.fb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.fd, 0, N * 8); this.v.use({ ...f.rayU, uFwd: f.fwd, uTime: f.time, uNoise: f.noise, uCam: cam, uK: k, uOut: out }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, N); gl.bindVertexArray(null);
  }
}
