// Resolved spiral galaxies: seven emission/dust sheets through a real disc map, an ellipsoidal
// bulge split by the dust plane, and tens of thousands of individual star clouds for parallax.
import { gl, Program, quad, blend, vao, grab } from '../gl.js';
import { COMMON, RECT_VS, RAY, NOISE } from '../glsl.js';
import { mvec, smooth } from '../math.js';
const FS = COMMON + RAY + NOISE + `out vec4 o;uniform sampler2D uDisc,uDust;uniform mat3 uRot;uniform int uSheets,uKnots;uniform float uRef;uniform float uMap,uI,uFade,uTime,uDustK,uBul,uHz,uCore,uWind,uSpur,uNuc,uBox;uniform vec3 uBulR,uBulC;uniform vec2 uBar,uCoreR;uniform vec4 uHost;uniform float uFlat;
float gw0(float l){return 1./max(exp(l),.05);}
// every scale carries its own warp, so nothing shifts where one scale takes over from the next
float thread(vec2 u,float f,float l){vec2 w=(nzl(vec3(u*f*.30,.19+.37*mod(l,8.)),f*.30).ra-.5)*.50;float r=nzl(vec3(u*f+w,.13+.37*mod(l,8.)),f).r;return pow(sat(1.-abs(r*2.-1.)*2.6),2.2);}
vec3 sl(vec2 p,float k){return p.x*vec3(.80,.36,.48)+p.y*vec3(-.51,.83,.2275)+k*vec3(.31,.42,-.85);}   // a slanted cut through the noise tile: it never comes round to the same place again
void main(){vec3 rd=uRot*ray(),ro=uRot*uCam;float s=rd.z>0.?1.:-1.;float az=max(abs(rd.z),.035);
 float tm=-ro.z/(s*az);vec2 pm=ro.xy+rd.xy*tm;vec2 uv0=.5+vec2(pm.x,-pm.y)/(2.*uMap);vec2 gx=dFdx(uv0),gy=dFdy(uv0);
 {float a=max(length(gx),length(gy));if(a>.03){gx*=.03/a;gy*=.03/a;}}
 float gM=max(length(gx),length(gy)),gr=max(gM*.38,sqrt(gM*min(length(gx),length(gy)))),gm=gr*uRef;float near=smoothstep(.0014,.0003,gm),near2=smoothstep(.00046,.00012,gm),near3=smoothstep(.00017,.00004,gm);gW=gr;
 vec3 T=vec3(1.),c=vec3(0.);
 // dust spurs and feathers: noise drawn out along logarithmic spirals
 float lr0=log(max(length(pm)/uMap,.02)),ph=atan(pm.y,pm.x)+uWind*lr0;vec3 fq=vec3(cos(ph),sin(ph),lr0*.30);vec4 fw=nzl(fq*.7,1.);
 float fe=nzl(fq*vec3(.80,.80,1.)+fw.rga*.16,gw0(lr0)*3.).b,fe2=nzl(fq*vec3(1.9,1.9,2.2)+fw.agr*.30+fe*.10,gw0(lr0)*7.).b;
 float spur=.72*smoothstep(.40,.92,fe*.74+fe2*.26)*smoothstep(.24,.44,exp(lr0))*smoothstep(.40,.62,nzl(vec3(pm*.62,.4),.7).a)*smoothstep(.06,.18,exp(lr0))*smoothstep(.92,.55,exp(lr0));
 float zk=1.;vec2 gs=vec2(rd.x,-rd.y)/az*uHz*.75*3./float(uSheets/2)/(2.*uMap),ga=gx,gb=gy;{float ls=length(gs),lm=min(length(gx),length(gy)),lx=max(length(gx),length(gy));if(ls>lx){zk=min(1.,lm*2.6/ls);gs*=zk;ga=vec2(-gs.y,gs.x)*(lm/length(gs));gb=gs;}}zk*=1.-uFlat;
 // bulge integral along the ray (projected Einasto-like profile), split front/back of the plane
 vec3 q0=vec3(dot(ro.xy,uBar),dot(ro.xy,vec2(-uBar.y,uBar.x)),ro.z)/uBulR,qd=vec3(dot(rd.xy,uBar),dot(rd.xy,vec2(-uBar.y,uBar.x)),rd.z)/uBulR;
 float ql=length(qd);qd/=ql;float qb=-dot(q0,qd);vec3 qc=q0+qd*qb;vec3 q2=qc*qc;float qr=mix(length(qc),pow(dot(q2,q2),.25),uBox);
 float front=smoothstep(-1.1,1.1,-qc.z*s*2.2);                                         // share of bulge light in front of the dust sheet
 float hs=uHz,flat1=smoothstep(mix(.050,.07,uHost.w),mix(.190,.23,uHost.w),abs(rd.z));vec3 bul=uBulC*uBul*mix(exp(-pow(qr*2.2,.80)*1.35),1.35*exp(-pow(qr*1.55,1.35)*1.5),uBox*(1.-flat1))*(1.+.9*(1.-flat1));if(qb<0.)bul*=exp(qb*3.);
 c+=bul*front;
 vec3 c0=c;
 int nS=uFlat>=1.?1:uSheets;                                                              // close above the disc its sheets fall into one
 if(flat1>0.)for(int i=0;i<nS;i++){int im=nS/2;float zi=s*float(i-im)*hs*.75*3./float(max(im,1));float wz0=abs(zi)/hs;zi*=zk;float t=(zi-ro.z)/(s*az);if(t<=0.)continue;
  vec2 p=ro.xy+rd.xy*t;float r=length(p)/uMap;if(r>=1.)continue;vec2 uv=.5+vec2(p.x,-p.y)/(2.*uMap);
  float wz=exp(-wz0*1.15)*.40*(nS<2?2.33:nS<4?2.:nS<7?1.35:1.);vec3 e=textureGrad(uDisc,uv,ga,gb).rgb;e*=e*1.6;e*=mix(vec3(1.10,.98,.80),vec3(.92,.97,1.04),smoothstep(.08,.62,r));e*=.55+.9*sat(dot(e,vec3(.6)));e*=mix(uCore,1.,smoothstep(uCoreR.x,uCoreR.y,r));e.r=mix(e.r,min(e.r,max(e.g,e.b)*1.12),smoothstep(.00040,.00010,gm));
  vec4 n=nzl(vec3(uv*9.,zi*8.+.37),9.);float fine=(n.r-.5)*.8+(nzl(vec3(uv*31.,.11+zi*20.),31.).a-.5)*.9*near;
  float path=min(1./az,3.4);
  if(near2>0.){ // inside the map's own resolution: break the glow into clouds, knots and dust threads
   vec4 m1=nzl(vec3(uv*46.,.23+zi*30.)+n.rar*.55,46.),m2=nzl(vec3(uv*150.,.61+zi*60.)+m1.ara*.7,150.);float cl=m1.r*.70+m2.a*.30,th=m1.b*.72+m2.b*.28;
   e*=mix(1.,.34+3.4*pow(sat(cl*1.12),3.4),near2*.85);T*=exp(-near2*(1.-.8*near3)*(i==im?1.:0.)*2.0*smoothstep(.50,.78,th)*smoothstep(.40,.62,n.a)*smoothstep(.02,.2,dot(e,vec3(.4)))*vec3(.62,.86,1.18));
   if(near3>0.&&abs(i-im)>1)e=mix(e,dot(e,vec3(.3,.45,.25))*vec3(.93,.97,1.09),near3*.50)*(1.-.10*near3);                                  // the faint outer sheets only need the light, not the grain
   else if(near3>0.){vec4 m3=nzl(vec3(uv*430.,.17+zi*60.)+m2.rar*.28,430.),m4=nzl(vec3(uv*1300.,.43+zi*120.)+m3.rar*.22,1300.);              // rising out of the disc: single clouds, with dust threads only where a larger lane already runs
    float ln=smoothstep(.46,.70,m1.a*.6+n.a*.4);e=mix(e,dot(e,vec3(.3,.45,.25))*vec3(.93,.97,1.09),near3*.62*(1.-.55*smoothstep(.55,.75,m2.r)));e*=mix(1.,.40+2.5*pow(sat((m3.r*.68+m4.r*.32)*1.14),2.8),near3*.85*mix(1.,.45,smoothstep(.000004,.000012,gm)*smoothstep(.00008,.00003,gm)));T*=exp(-near3*(i==im?1.:0.)*(.20+1.5*ln)*smoothstep(.44,.90,m3.r*.66+m4.r*.34)*vec3(.80,.92,1.06));}}
  if(abs(i-im)<2){float d=textureGrad(uDust,uv,gx,gy).r;d=d*d*(1.+fine*1.9)*(.62+1.4*spur)+spur*uSpur;d=max(d+(n.b-.5)*.10*smoothstep(.02,.15,d),0.);
   T*=exp(-d*uDustK*(nS<2?.75:i==im?.5:.25)*sqrt(path)*vec3(.62,.86,1.18));}
  c+=T*e*max(1.+fine*1.05,0.)*wz*path*uI*smoothstep(1.,.9,r);}
 // nearly edge-on the sheets break down: integrate through the disc itself, dust lane included
 if(flat1<1.){vec3 cv=c0,Tv=vec3(1.),Th=vec3(1.);vec4 k0=vec4(.5),k1=vec4(.5);float rz=abs(rd.z)<1e-5?1e-5:rd.z;float za=(-9.*hs-ro.z)/rz,zb=(9.*hs-ro.z)/rz;
  float A=dot(rd.xy,rd.xy),B=dot(ro.xy,rd.xy)/A,C=(dot(ro.xy,ro.xy)-uMap*uMap)/A,q=B*B-C;
  if(q>0.){q=sqrt(q);float t0=max(max(min(za,zb),-B-q),0.),t1=min(max(za,zb),-B+q);
   {float qn=(B*B-(dot(ro.xy,ro.xy)-uMap*uMap*.40)/A)/(uMap*uMap);vec3 pn=ro+rd*(-B-uMap*sqrt(.5*(qn+sqrt(qn*qn+.03))));gW=.0012;k0=nzl(vec3(pn.xy/uMap*6.,pn.z*34.),16.);k1=nzl(vec3(pn.xy/uMap*19.,pn.z*95.)+k0.rga*.7,50.);}   // clouds on the near rim, seen sharply against the glow behind
   float tl=smoothstep(mix(.018,.05,uHost.w),mix(.085,.17,uHost.w),abs(rd.z)),tm1=smoothstep(.0,.105,abs(rd.z))*(1.-uHost.w),fall=mix(.50,1.05,tm1);   // tm1: tilted far enough that the same disc is also drawn as sheets; there both must have one light, one colour and one thickness
   if(t1>t0){int n=uKnots<3?(abs(ro.z)<9.*hs?10+int(8.*smoothstep(.10,.34,uFade)):13):uSheets*(abs(ro.z)<9.*hs?2+int(4.*smoothstep(.10,.34,uFade)):4);float dt=(t1-t0)/float(n),j=.36+.28*ign(gl_FragCoord.xy),ae=max(abs(rd.z),mix(.026,.012,uHost.w));
    for(int i=0;i<n;i++){vec3 p=ro+rd*(t0+(float(i)+j)*dt);float rr=length(p.xy)/uMap,z=abs(p.z)/hs;vec2 uv=.5+vec2(p.x,-p.y)/(2.*uMap);
     vec3 e=textureLod(uDisc,uv,mix(5.,1.6,tl)).rgb;e*=e*1.6;e*=mix(vec3(1.10,.98,.80),vec3(.92,.97,1.04),smoothstep(.08,.62,rr));e*=.55+.9*sat(dot(e,vec3(.6)));e*=mix(1.,mix(uCore,1.,smoothstep(uCoreR.x,uCoreR.y,rr)),tm1);e*=mix(vec3(1.),vec3(.74,.93,1.30),smoothstep(.12,.55,rr)*(1.-uHost.w)*(1.-tm1));
     float d=textureLod(uDust,uv,4.-1.5*tm1).r;gW=.0012;vec4 nn=nzl(vec3(uv*5.,p.z*22.),16.);float zd=abs(p.z+((nn.a-.5)*1.1+(nn.r-.5)*.6+(k0.a-.5)*1.5+(k1.r-.5)*1.1)*hs)/(hs*.62);
     d=mix((d*d*.8+mix(.15,.20,uHost.w)*smoothstep(mix(.86,1.,uHost.w),.35,rr))*(.10+2.3*nn.b*nn.b*1.6)*mix(.30+3.6*k0.b*k0.b*(.4+1.2*k1.b),.55,tl*.8*(1.-uHost.w)),d*d*.20,tm1);
     Tv*=exp(-d*uDustK*3.6*ae/hs*dt*exp(-zd*zd)*1.5*vec3(.62,.86,1.18));
     float old=exp(-rr*3.4)*.62;vec3 thick=vec3(1.,.80,.58)*old*exp(-z*.36)*.55*(1.-.92*tm1)*mix(smoothstep(.80,.30,rr),1.,uHost.w);
     if(t0+(float(i)+j)*dt<-B)Th=Tv;                                                    // what lies this side of the centre is all that dims the bulge
     cv+=Tv*(e*exp(-z*fall)*fall*mix(1.9,2.1,tm1)*(.55+.9*nn.r)*mix(.58+1.75*pow(k1.a,2.)*(.5+k0.r),1.,tl*.7*(1.-uHost.w))+thick*(1.-.6*tl*(1.-uHost.w)))*ae/hs*dt*uI*smoothstep(1.,.9,rr)*(1.-smoothstep(4.5,8.8,z));}}}
  c=mix(cv+Th*bul*(1.-front),c+T*bul*(1.-front),flat1);T=mix(Tv,T,flat1);}
 else c+=T*bul*(1.-front);
 {float nn=smoothstep(.00030,.00004,gm)*flat1;float lc=dot(c,vec3(.3,.5,.2));c*=mix(1.,.62*pow(clamp(lc/.42,.05,2.2),.42),nn);}                    // close to the clouds: less glare, deeper shadows
 // From a few hundred to some thousand light-years the disc is made of stars: pinpoints of every brightness and colour, thickest where the arms are bright, cut by brown lanes of dust.
 // In the arms lie nurseries: a pink cloud of glowing hydrogen round a few blue stars, and older open clusters that have lost theirs. All of them stand fixed in the disc.
 if(uHost.w>0.&&flat1>0.&&tm>0.){float sk=smoothstep(.00024,.00005,gm)*smoothstep(.0000003,.0000013,gm)*flat1*smoothstep(.10,.60,uHost.w)*smoothstep(1.02,.80,length(pm)/uMap);if(sk>0.){mat2 J=inverse(mat2(gx,gy));float gs=min(length(gx),length(gy)),lv=log2(1./(max(length(gx),length(gy))*3.9)),l0=floor(lv),lf=lv-l0;
   c*=mix(1.,.26,sk);{float g=dot(c,vec3(.3,.45,.25));c=mix(c,mix(g*mix(vec3(.86,.90,1.18),vec3(.70,.90,1.36),smoothstep(.08,.40,g)),c*vec3(1.06,.98,1.0),.30),sk);c*=mix(1.,.62+1.1*sat(g*2.1),sk);}      // blue star clouds, brown dust
   vec4 d0=nzl(sl(uv0*47.,.27),47.),d1=nzl(sl(uv0*190.+d0.ra*.55,.61),190.),d2=nzl(sl(uv0*820.+d1.ra*.50,.35),820.),d3=nzl(sl(uv0*3600.+d2.ra*.45,.77),3600.);
   vec4 dw=nzl(sl(uv0*11.+d0.ra*.10,.51),11.);float wide=smoothstep(.0000075,.000040,gm),ln=smoothstep(.50,.78,mix(d0.b*.60+d1.b*.27+d2.b*.13,dw.b*.62+d0.b*.24+d1.b*.14,wide*.85)+(d3.b-.45)*.13)*mix(1.,.62,wide),fl=sq(smoothstep(.46,.86,d1.b*.30+d2.b*.40+d3.b*.30));c*=exp(-sk*(ln*2.7+fl*.55)*vec3(.58,.88,1.22));c+=sk*vec3(.050,.058,.086)*(.30+1.9*sq(sat(mix(d0.r*.5+d1.r*.5,dw.r*.6+d0.r*.25+d1.r*.15,wide))))*(1.+.7*wide)*exp(-(ln*1.9+fl)*vec3(.6,.9,1.2));
   float lm=dot(c,vec3(.3,.5,.2)),arm=smoothstep(.010,.10,lm+.25*sk*max(d0.r-.45,0.));vec3 kn=vec3(0.);float boost=1.;
   if(arm*sk>.01)for(int k=0;k<uKnots;k++){float sz=110.*exp2(2.1*float(k));vec2 q=uv0*sz,ci=floor(q);for(int j=0;j<4;j++){vec2 cc=ci+vec2(j&1,j>>1)*sign(fract(q)-.5);vec3 h=hash33(vec3(cc,float(k)*7.+3.));if(h.z>.50)continue;
     float R=(.030+.13*pow(fract(h.z*41.7),3.))/sz,rp=R/gs,rq=rp/uRef;if(rq<2.||rq>64.||rp<1.)continue;vec2 dp=J*((cc+.22+.56*h.xy)/sz-uv0);float rr=length(dp)/rp;if(rr>2.2)continue;float w=smoothstep(2.,7.,rq)*smoothstep(64.,26.,rq)*arm*sk*(.25+1.5*sq(fract(h.z*113.)));dp*=mat2(1.,.35*(h.x-.5),.35*(h.y-.5),1.+.9*(h.x-.4));rr=length(dp)/rp;
     float r1=rr*(1.+(d2.r-.5)*1.5+(d3.r-.5)*.55);if(h.z<.22)kn+=w*(vec3(1.,.17,.27)*(exp(-sq((r1-.55)/.30))*.55+exp(-r1*r1*2.6)*.50)*(.35+1.5*d3.b)+vec3(1.,.62,.66)*exp(-r1*r1*11.)*1.5+vec3(.70,.84,1.)*exp(-rr*rr*90.)*3.);
     else{kn+=w*vec3(.42,.62,1.)*exp(-rr*rr*5.)*.34;boost+=w*7.*exp(-rr*rr*3.4);}}}
   c*=1.-.42*sk*smoothstep(.02,.16,lm);vec3 sc=vec3(0.);for(int k=0;k<3;k++){float sz=exp2(l0-float(k)),wk=k==0?lf:k==2?1.-lf:1.;vec2 q=uv0*sz,ci=floor(q);
    for(int j=0;j<4;j++){vec2 cc=ci+vec2(j&1,j>>1)*sign(fract(q)-.5);vec3 h=hash33(vec3(mod(cc,8192.),l0-float(k)+31.));vec2 dp=J*((cc+.2+.6*h.xy-q)/sz);float r2=dot(dp,dp);if(r2>(h.z>.985?40.:3.5))continue;float b=min(.0085*pow(1.00035-h.z,-1.02),26.),hot=fract(h.z*37.);
     vec3 col=hot<.42?mix(vec3(1.,.42,.17),vec3(1.,.74,.46),hot*2.4):hot<.66?vec3(1.,.93,.84):mix(vec3(.80,.89,1.),vec3(.48,.66,1.),(hot-.66)*2.9);
     sc+=col*b*(exp(-r2*1.75)+.055*exp(-r2*.16)*smoothstep(.8,6.,b))*wk;}}                                       // the brightest stand in a small glow, so they keep their colour
   c+=(sc*(.50+9.*lm+26.*lm*lm)*boost*3.6*exp(-ln*1.4)+kn*.85*exp(-ln*.8))*sk;}}
 c/=1.+.42*dot(c,vec3(.3,.5,.2));
 c+=uBulC*vec3(1.,1.12,1.35)*(exp(-qr*5.5)*.75+exp(-qr*17.)*1.6)*(.35+.65*front)*step(0.,qb)*uNuc;
 // diffuse stellar halo
 vec3 hc=ro-rd*dot(ro,rd);float hr=length(hc*vec3(1.,1.,1.5));c+=vec3(.75,.80,1.)*.0045*uI*exp(-hr*2.6);
 float ed=smoothstep(1.45,1.05,length(hc)/max(uMap,1.));
 float al=dot(T,vec3(.333))*(1.-.82*sat(dot(c,vec3(1.6))));
 // Leaving Orion: the clouds around it are there while the nebula still fills the frame, faint at first, and brighten as the view widens.
 float fd=ed;
 if(uHost.w>0.&&flat1>0.&&tm>0.){gW=gr;float near4=smoothstep(.0000090,.0000018,gm),wl=1.-.80*smoothstep(.0000003,.0000013,gm);vec2 h0=(pm-uHost.xy)/uHost.z;
  vec4 a1=nzl(sl(uv0*900.,.33),900.),a2=nzl(sl(uv0*3100.+a1.ra*.30,.71),3100.);
  if(near4>0.){vec4 a3=nzl(sl(uv0*9500.+a2.ra*.30,.19),9500.),a4=nzl(sl(uv0*31000.+a3.ra*.3,.57),31000.);c*=mix(1.,.30+2.7*pow(sat((a2.r*.46+a3.r*.34+a4.r*.20)*1.12),2.6),wl*near4*flat1*(.35+.65*smoothstep(.62,.36,a1.a)));}
  c*=mix(1.,.30+2.2*pow(sat((a1.r*.72+a2.r*.28)*1.10),2.4),wl*smoothstep(.0000170,.0000040,gm)*flat1);
  {vec4 b1=nzl(sl(uv0*64.+(a1.ra-.5)*.05,.83),64.),b2=nzl(sl(uv0*210.+b1.ra*.5,.47),210.);c*=mix(1.,.34+2.3*pow(sat((b1.r*.55+b2.r*.45)*1.12),2.6),smoothstep(.000002,.000008,gm)*smoothstep(.00016,.00004,gm)*flat1);}   // banks of cloud, a few hundred light-years across
  vec4 e1=nzl(sl(uv0*330.,.13),330.);float wd=smoothstep(.0000012,.000005,gm),q=length(h0+(e1.ra-.5)*mix(1.1,2.6,wd)),cl=mix(a1.r*.45+a2.r*.55,e1.r*.52+a1.b*.30+a2.r*.20,wd);                                            // the Orion cloud complex, some 300 light-years of dim red gas
  c+=(vec3(.60,.17,.20)*exp(-q*q*1.5)*pow(sat(cl*1.15),2.4)*2.1+vec3(.16,.20,.34)*exp(-q*q*.35)*pow(sat(mix(a2.r,e1.a,wd)*1.1),2.)*.8)*flat1*smoothstep(.000013,.000003,gm);
  {float on=smoothstep(.0000075,.0000024,gm)*flat1,dl=smoothstep(.47,.74,e1.b*.42+a1.b*.38+a2.b*.20)*on;c*=exp(-dl*vec3(.80,1.25,1.65))*(1.+.22*on)*mix(vec3(1.),mix(vec3(1.10,.92,.97),vec3(.86,.97,1.18),smoothstep(.38,.62,e1.a)),.75*on);}        // lanes of brown dust across it; here gas that glows, there dust that only mirrors blue stars
  float tH=min(abs(ro.z)/max(abs(rd.z),.002),uMap)/uMap,hor=smoothstep(-3.7,-1.1,log(tH+1e-4));
  float br=smoothstep(.30,.75,cl);fd*=uFade<1.?uFade*mix(mix(.42,1.,br),1.,max(uFade,hor)):1.;}
 else fd*=uFade;
 if(uHost.w>0.&&uFade<1.)fd*=mix(1.,smoothstep(.45,1.,uFade),smoothstep(-.05,.03,rd.z*sign(ro.z)));       // above the horizon the painted sky still stands in for the disc
 o=vec4(c*fd,mix(1.,al,fd));}`;
// star clouds and H II regions sampled from the disc map
const PVS = COMMON + `layout(location=0) in vec4 aP;layout(location=1) in vec4 aC;uniform vec3 uRight,uUp,uFwd,uCam;uniform vec2 uShift;uniform float uPx,uK,uTime,uRef,uHz;out vec3 vC;
void main(){vec3 d=aP.xyz-uCam;float z=dot(d,uFwd);vec2 n=vec2(dot(d,uRight)/dot(uRight,uRight),dot(d,uUp)/dot(uUp,uUp))/z+uShift;
 gl_Position=z>1e-4?vec4(n,0,1):vec4(9,9,9,1);float cl=smoothstep(1.1,.35,z),L=aP.w*uK*sq(uRef/max(z,.95))*mix(1.,2.6*pow(hash11(float(gl_VertexID)*.731+.37),2.6)+.16,cl)*min(.17*pow(hash11(float(gl_VertexID)*.317+.11)+.0008,-.62),6.);{float vz=normalize(d).z,sd=vz>0.?-1.:1.,h=aP.z*sd/uHz;L*=exp(-.055/max(abs(vz),.022)*(h<0.?1.:.55*exp(-h*1.1)))*mix(.55,1.,smoothstep(.02,.2,abs(vz)));}
 float id=float(gl_VertexID),sph=uTime*.22+hash11(id*.137+.7)*17.,ep=floor(sph);float sn=step(.99997,hash12(vec2(id*.0731+3.,ep*1.31)))*exp(-fract(sph)*6.);   // supernovae, time-compressed
 L=min(L,2.4)+sn*22.;float s=(1.35+min(sqrt(L)*.55,5.))*uPx;gl_PointSize=s*2.;vec3 sc=mix(aC.rgb,mix(vec3(1.,.55,.28),vec3(.55,.72,1.),smoothstep(.30,.70,hash11(id*.417+.23))),cl*.75);vC=mix(sc,vec3(1.,.95,.9),sn)*L;}`;
const PFS = `in vec3 vC;out vec4 o;void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);o=vec4(vC*max(exp(-r*4.5)-.011,0.),1.);}`;
export class Galaxy {
  constructor() { this.p = new Program('galaxy', RECT_VS, FS); this.s = new Program('galaxy-stars', PVS, PFS); this.sets = {}; }
  async stars(id, url, n, map, hz) {
    const bmp = await createImageBitmap(await grab(url, 'blob'), { resizeWidth: 512, resizeHeight: 512, resizeQuality: 'medium' });
    const cv = new OffscreenCanvas(512, 512), cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(bmp, 0, 0); const px = cx.getImageData(0, 0, 512, 512).data;
    let k = 11; const R = () => (k = (k * 16807) % 2147483647) / 2147483647; const a = new Float32Array(n * 4), c = new Uint8Array(n * 4);
    for (let i = 0, g = 0; i < n && g < n * 60; g++) {
      const x = R() * 512, y = R() * 512, o = ((y | 0) * 512 + (x | 0)) * 4, r = px[o] / 255, gg = px[o + 1] / 255, b = px[o + 2] / 255, l = r * .3 + gg * .5 + b * .2; if (R() > l * l * 2.4) continue;
      const m = Math.max(r, gg, b, .01); let z = -Math.log(1 - R() * .98) * hz * (R() < .5 ? -1 : 1);
      a.set([((x + R()) / 256 - 1) * map, -((y + R()) / 256 - 1) * map, z, .10 * Math.pow(R() + .004, -.62)], i * 4);
      const sat = 1.5; c.set([Math.pow(r / m, sat) * 255, Math.pow(gg / m, sat) * 255, Math.pow(b / m, sat) * 255, R() * 255], i * 4); i++;
    }
    this.sets[id] = { n, vao: vao([{ data: a, attrs: [[0, 4, gl.FLOAT, false, 16, 0]] }, { data: c, attrs: [[1, 4, gl.UNSIGNED_BYTE, true, 4, 0]] }]) };
  }
  draw(f, o, g) {
    const r = f.rect(o.rel, 1.5); if (!r || o.fade <= 0) return;
    blend.trans();
    this.p.use({ ...f.rayU, uRect: r, uCam: o.cam, uNoise: f.noise, uDisc: g.disc, uDust: g.dust, uRot: o.rot, uMap: g.map, uI: g.I, uFade: o.fade, uTime: f.time, uDustK: g.dustK, uBul: g.bul, uBulR: g.bulR, uBulC: g.bulC, uBar: g.bar, uHz: g.hz, uCore: g.core ?? 1, uCoreR: g.coreR, uWind: g.wind, uSpur: g.spur, uNuc: g.nuc, uBox: g.box, uSheets: f.q.sheets, uRef: f.rh / 1080, uKnots: f.q.neb > 20 ? 4 : f.q.neb > 12 ? 3 : 2, uHost: o.host || [0, 0, 1, 0], uFlat: o.flat || 0 }); quad();
    const S = this.sets[o.id]; if (!S || o.dist > 60) return; const near = 1 - smooth(25, 60, o.dist);
    blend.add(); const R = v => mvec(o.rot, v), px = 1 / o.dist / f.pix;
    this.s.use({ uRight: R(f.rayU.uRight), uUp: R(f.rayU.uUp), uFwd: R(f.fwd), uShift: f.rayU.uShift, uCam: R(o.cam), uPx: f.px, uHz: g.hz, uK: o.fade * near * (1 - (o.flat || 0)) * g.pts * Math.min(1, px / 260) * (1 + 2.2 * smooth(1.2, .15, o.dist)), uRef: 2.6, uTime: f.time });
    gl.bindVertexArray(S.vao); gl.drawArrays(gl.POINTS, 0, Math.floor(S.n * f.q.gpts));
  }
}
export const GALAXIES = {
  milkyway: { map: 1.3552, I: 1.3, dustK: 3.0, bul: .62, core: .30, coreR: [.02, .34], wind: 4.2, spur: .15, nuc: 1.9, box: 1, bulR: [.18, .098, .125], bulC: [1, .70, .38], bar: [.72, .69], hz: .0085, pts: .50 },
  andromeda: { map: 1.0, I: 1.15, dustK: 3.6, bul: 1.05, core: .05, coreR: [.10, .56], wind: 5.6, spur: .05, nuc: 1.5, box: 0, bulR: [.150, .125, .105], bulC: [1, .66, .34], bar: [.9, .43], hz: .0080, pts: .26 },
};

// Self-similar stream of field stars that carries the eye from light-years to the whole disc.
const FVS = COMMON + `layout(location=0) in vec4 aP;layout(location=1) in vec2 aC;uniform vec3 uRight,uUp,uFwd,uRel;uniform vec2 uShift;uniform float uPx,uK,uD;out vec3 vC;
void main(){float rr=aP.w;vec3 d=(aP.xyz*rr-uRel);float z=dot(d,uFwd);vec2 n=vec2(dot(d,uRight)/dot(uRight,uRight),dot(d,uUp)/dot(uUp,uUp))/z+uShift;
 gl_Position=z>1e-3?vec4(n,0,1):vec4(9,9,9,1);float far=length(d)/uD;float L=uK*sq(rr/length(d))*min(.030*pow(aC.x+.0008,-.80),2.6);L*=smoothstep(.02,.12,far)*mix(.10,1.,smoothstep(26.,4.,far));      // many faint, few bright, as counts of real stars go; the distant ones melt into the glow of the disc

 float s=(1.25+min(sqrt(L)*1.5,7.))*uPx;gl_PointSize=s*2.;vC=mix(vec3(1.),blackbody(mix(3400.,13000.,pow(aC.y,1.6))),.75)*min(L*1.7,6.);}`;
export class StarStream {
  constructor() { this.p = new Program('star-stream', FVS, PFS); }
  init(N, normal) {
    const a = new Float32Array(N * 6); let k = 99; const R = () => (k = (k * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < N; i++) {
      const r = Math.pow(10, 0.75 + 3.75 * R()); let ct = 2 * R() - 1, ph = R() * 6.2832; const thick = Math.min(1, 620 / r); ct *= thick; const st = Math.sqrt(1 - ct * ct);
      const u = Math.abs(normal[1]) < .9 ? [0, 1, 0] : [1, 0, 0], e1 = nrm(crs(u, normal)), e2 = crs(normal, e1), v = [0, 1, 2].map(j => e1[j] * st * Math.cos(ph) + e2[j] * st * Math.sin(ph) + normal[j] * ct);
      a.set([v[0], v[1], v[2], r, R(), R()], i * 6);
    }
    this.N = N; this.vao = vao([{ data: a, attrs: [[0, 4, gl.FLOAT, false, 24, 0], [1, 2, gl.FLOAT, false, 24, 16]] }]);
  }
  draw(f, rel, D, k) { // rel = camera relative to the origin of the stream, light-years
    if (k <= 0) return; blend.add();
    this.p.use({ ...f.rayU, uFwd: f.fwd, uRel: rel, uPx: f.px, uK: k, uD: D });
    gl.bindVertexArray(this.vao); gl.drawArrays(gl.POINTS, 0, Math.floor(this.N * f.q.stars));
  }
}
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
