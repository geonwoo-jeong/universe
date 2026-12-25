// Mars: Tharsis at dawn. Olympus Mons, the three great shields, Valles Marineris, the old cratered south, the northern cap; a dust storm that grows and creeps, clouds streaming off the volcanoes, Phobos.
import { Program, quad, blend } from '../gl.js';
import { V, clamp, smooth, lerp, mmul, mT, mvec, rotZ, DEG } from '../math.js';
import { COMMON, RECT_VS, RAY, NOISE } from '../glsl.js';
import { descend, stop } from '../descent.js';
import { Atlas, ROCK, orient, tiltUp, viewDir, mapScale, dodge, leave } from './atlas.js';
const HEIGHT = `
const float KM=2.3/3389.5;
// lists, because a function called nine times is compiled nine times. Craters: cells per radius, density (times, plus), seed
const vec4 CRATER[6]=vec4[6](vec4(5.5,.6,0.,3.),vec4(13.,.7,0.,11.),vec4(29.,.8,0.,23.),vec4(63.,.9,0.,37.),vec4(131.,1.,.015,53.),vec4(270.,1.,.04,71.));
// shield volcanoes: latitude, longitude, radius, height ; caldera, cliff at the foot
const vec4 SHIELD[9]=vec4[9](vec4(18.65,226.2,.122,23.),vec4(11.9,255.9,.100,17.),vec4(1.2,247.2,.084,13.),vec4(-8.4,239.7,.106,15.),vec4(40.5,250.4,.175,5.2),vec4(24.,262.7,.026,6.),vec4(26.5,267.8,.021,5.),vec4(13.5,269.2,.025,6.),vec4(-2.8,236.,.014,3.));
const vec2 FOOT[9]=vec2[9](vec2(.135,.26),vec2(.15,.07),vec2(.22,.07),vec2(.30,.07),vec2(.16,.0),vec2(.25,.25),vec2(.3,.25),vec2(.32,.25),vec2(.3,.2));
// the canyons of Valles Marineris, then the channels to the north: from, to (latitude, longitude) ; width in degrees
const vec4 RIFT[22]=vec4[22](vec4(-6.8,264.5,-7.6,272.),vec4(-7.6,272.,-8.3,279.5),vec4(-4.9,268.,-5.3,279.5),vec4(-8.7,280.,-10.6,289.),vec4(-6.4,283.4,-6.5,291.),vec4(-4.0,285.,-4.3,290.6),vec4(-5.,287.5,-9.5,287.),vec4(-10.8,288.,-12.6,296.),vec4(-12.6,296.,-14.2,305.),vec4(-14.,305.,-12.8,314.),vec4(-16.2,309.,-15.,318.),vec4(-7.6,307.5,-8.6,315.),vec4(-1.1,282.,-1.3,285.6),vec4(-2.6,297.,-5.2,298.6),vec4(-11.6,291.,-13.6,300.),vec4(-12.,315.,-3.,318.),vec4(-3.,318.,8.,322.),vec4(8.,322.,19.,326.),vec4(1.,279.,13.,283.5),vec4(13.,283.5,21.,290.),vec4(21.,290.,25.,302.),vec4(-3.6,299.,8.,302.));
const float WIDE[22]=float[22](0.82,1.06,0.69,2.31,1.91,1.39,1.45,1.39,1.21,2.31,1.45,1.32,0.99,1.12,0.55,1.8,1.5,2.2,1.9,1.6,2.4,.7);
// a shield volcano: radius r, height h (km), caldera of radius cal (fraction), share of the height in the cliff at its foot
float shield(vec3 p,vec3 c,float r,float h,float cal,float cliff,inout float mask){vec3 e=p-c;float d=length(e)/r;if(d>1.25)return 0.;vec3 t1=normalize(cross(c,vec3(0,0,1))),t2=cross(c,t1);vec2 a=vec2(dot(e,t1),dot(e,t2))/max(length(e),1e-5);
 float w=gn(vec3(a*2.6,h))*.055+gn(vec3(a*7.,h+3.))*.025+gn(p*90.)*.012;d*=1.+w*smoothstep(.15,.9,d);float s=sat(1.-d);mask=max(mask,smoothstep(1.02,.9,d));
 float z=cliff*smoothstep(1.005,.955,d)+(1.-cliff)*(s*.86+.14*smoothstep(.0,1.,s));float zr=cliff+(1.-cliff)*(1.-cal)*.93;z=min(z,zr);
 float fl=(gn(vec3(a*17.,d*2.2+h))+.6*gn(vec3(a*41.,d*3.7+h))+.4*gn(vec3(a*90.,d*6.+h)))*smoothstep(.05,.3,d)*smoothstep(1.05,.8,d);z=z*h+fl*.36+rid(p*70.,3)*.12*smoothstep(1.1,.9,d);
 float cr=cal*r;vec3 q=e/cr;vec2 g=vec2(dot(q,t1),dot(q,t2));float n=1.+gn(p*120.)*.10;
 z-=h*.055*smoothstep(1.,.90,length(g)*n);z-=h*.050*smoothstep(1.,.86,length(g-vec2(.30,.24))*n/.62);z-=h*.045*smoothstep(1.,.82,length(g-vec2(-.40,-.18))*n/.50);z-=h*.04*smoothstep(1.,.8,length(g-vec2(.12,-.45))*n/.36);return z;}
float cnv,vlc,rough;
float ground(vec3 p){
 float lat=asin(p.z)*57.2958;vec3 w=vec3(gn(p*3.1),gn(p*3.1+11.),gn(p*3.1+23.)),w2=vec3(gn(p*9.),gn(p*9.+17.),gn(p*9.+29.));vec3 u=p+w*.030+w2*.008;
 float north=smoothstep(-.10,.22,u.z+.16*fbm(p*1.7+4.,4)+.10*dot(p,ll(0.,330.))),th=exp(-sq(length(p-ll(-2.,252.))/.62)),old=(1.-north)*(1.-smoothstep(.35,.85,th));
 rough=mix(.20,1.,old);float h=mix(1.1,-1.2,north)+2.4*th;
 h+=fbm(p*5.3,8)*1.5*rough+(rid(u*7.,6)-.42)*1.1*rough*(1.-north*.5);
 h+=(pow(rid(p*4.7+w*.25+9.,2)*1.35,6.)*.55+gn(p*42.)*.06)*(1.-old);                                                  // wrinkle ridges on the lava plains
 {vec3 e=p-ll(-2.,250.);float r=length(e);float lv=gn(normalize(e)*7.+r*5.)+.55*gn(normalize(e)*19.+r*11.)+.3*gn(p*55.);h+=(1.-old)*smoothstep(1.1,.2,r)*(smoothstep(-.03,.03,lv)+smoothstep(.25,.30,lv)+smoothstep(-.34,-.29,lv))*.20;}      // lobes of old lava, one over the other
 // craters, from basins down to the smallest the picture can hold
 float dn=mix(.05,.85,old)*(1.-.85*smoothstep(.35,.8,th));
 for(int j=0;j<UPTO(6);j++){vec4 k=CRATER[j];h+=craters(j==0?u:j==1?p+w2*.002:p,k.x,dn*k.y+k.z,k.w,3389.5,KM,9.).x/KM;}
 {float d=length(u-ll(-49.7,316.))/.15;h-=3.4*smoothstep(1.,.55,d);h+=1.4*exp(-sq((d-1.12)/.17))*(.6+1.6*rid(p*13.,4));}                 // Argyre
 // dry valleys in the old highlands
 h-=.9*old*pow(sat(rid(u*6.3+31.,5)*1.12),7.);
 // grabens fanning out from Tharsis
 {vec3 e=p-ll(-4.,250.);float d=length(e);vec3 t1=normalize(cross(p,ll(-4.,250.))),r=normalize(cross(t1,p));float a=atan(dot(e,ll(90.,0.)),dot(e,ll(0.,340.)));float g=0.;
  for(int i=0;i<2;i++){float f=38.+float(i)*31.;float x=gn(vec3(a*f*.5,d*1.6+float(i)*9.,float(i)))+.25*gn(vec3(a*f,d*7.,3.));g+=smoothstep(.10,.0,abs(x))*(.7-.17*float(i));}h-=g*.30*smoothstep(-.1,.3,gn(p*9.+31.)+.1)*smoothstep(.24,.42,d)*smoothstep(1.05,.6,d)*smoothstep(-.15,.25,gn(p*4.3+3.)+.12)*(1.-north*.4);}
 // the shields
 vlc=0.;float v=0.;for(int j=0;j<UPTO(9);j++)v=max(v,shield(p,ll(SHIELD[j].x,SHIELD[j].y),SHIELD[j].z,SHIELD[j].w,FOOT[j].x,FOOT[j].y,vlc));
 h=mix(h,h*.35+1.2,vlc)+v;
 {float d=length(p-ll(18.65,226.2))/.122;float a=smoothstep(1.02,1.12,d)*smoothstep(2.15,1.5,d+gn(p*8.)*.5)*smoothstep(-.35,.5,dot(normalize(p-ll(18.65,226.2)),normalize(ll(35.,212.)-ll(18.65,226.2))));h+=a*(rid(p*vec3(34.,34.,26.)+w2*.6,4)*1.9-.3);}      // the broken skirts of Olympus
 // Valles Marineris. The rims retreat in spurs and gullies, the walls are steep, the floors flat with slumps and layered mounds
 float gu=rid(p*31.+w2*.4,5),bn=fbm(p*17.,6),b=bn*.028-(gu-.4)*.0135-(rid(p*74.+w2,3)-.4)*.0045+gn(p*7.3)*.010,c=9.;
 for(int j=0;j<UPTO(15);j++)c=min(c,(seg(p,ll(RIFT[j].x,RIFT[j].y),ll(RIFT[j].z,RIFT[j].w))+b)/(WIDE[j]*.01745));
 float dp=7.4*smoothstep(1.02,.50,c)+1.4*smoothstep(1.04,.94,c),fl=smoothstep(.75,.5,c);cnv=smoothstep(1.03,.9,c);dp+=(gu-.38)*2.0*smoothstep(1.,.85,c)*smoothstep(.55,.8,c);
 dp-=fl*(4.2*smoothstep(.10,.55,gn(p*21.+4.)+gn(p*47.)*.4)+1.6*pow(sat(rid(p*38.+5.,4)*1.15),2.)+fbm(p*70.,4)*1.3);
 // chaos and the great outflow channels to the north
 float f=9.;for(int j=15;j<UPTO(22);j++)f=min(f,(seg(p,ll(RIFT[j].x,RIFT[j].y),ll(RIFT[j].z,RIFT[j].w))+bn*.05)/(WIDE[j]*.01745));
 float ch=smoothstep(1.,.55,f);h=mix(h,h*.4,cnv);h-=max(ch*1.9*(1.-cnv)+ch*.4*rid(p*vec3(40.,40.,16.),3),0.);h+=smoothstep(1.,.6,length(p-ll(-10.5,318.))/.10+bn)*(1.-cnv)*(smoothstep(.02,.16,vor(p*62.+w2*2.).y)*1.4-1.6);h-=dp;
 // Noctis Labyrinthus: a net of rifts
 {vec3 x=(p-ll(-7.5,258.5))*vec3(1.,1.,1.5);float m=smoothstep(.118,.05,length(x)+gn(p*13.)*.025);if(m>0.){vec3 k=vor(p*vec3(24.,24.,34.)+w2*3.2+fbm(p*40.,4)*1.1),k2=vor(p*47.+w2*4.+fbm(p*60.,3)*.8);float t=max(smoothstep(.30,.05,k.y),.45*smoothstep(.20,.04,k2.y));h-=m*t*3.0;cnv=max(cnv,m*t*.8);}}
 // the northern cap, cut by spiral troughs
 {float co=(90.-lat)/57.2958,lo=atan(p.y,p.x),cap=smoothstep(.26,.18,co+gn(p*11.)*.03+gn(p*30.)*.012);h+=cap*(2.2*smoothstep(.20,.02,co)-1.1*smoothstep(.35,.0,abs(gn(vec3(cos(lo+co*9.),sin(lo+co*9.),.3)*1.6+vec3(0.,0.,co*17.))))*smoothstep(.02,.06,co));}
 h+=fbm(p*170.,4)*.34*mix(.55,1.,rough);
 return h*KM;}
void main(){o=vec4(clamp(ground(here()),uLim.x,uLim.y),0.,0.,1.);}`;
const COLOUR = `
float ell(vec3 p,float la,float lo,float a,float b,float rot){vec3 c=ll(la,lo),n=normalize(vec3(0,0,1)-c*c.z),e=cross(n,c),d=p-c;vec2 q=vec2(dot(d,e),dot(d,n));float s=sin(rot),k=cos(rot);q=mat2(k,-s,s,k)*q/(vec2(a,b)*.01745);return 1.-length(q);}
void main(){vec3 p=here();float h=ground(p),z=h/KM;float tx=uMap.z;
 float hc=hs(vec2(0)).r;vec2 g=vec2(hs(vec2(1,0)).r-hs(vec2(-1,0)).r,hs(vec2(0,1)).r-hs(vec2(0,-1)).r)/(2.*tx);float sl=length(g);
 // sky seen from the ground, and whether this is a crest or a hollow
 float ao=0.,cv=0.;for(int i=0;i<24;i++){float a=float(i)*2.399963,r=1.5+22.*pow(float(i)/24.,1.4);float d=hs(vec2(cos(a),sin(a))*r).r-hc;ao+=max(d,0.)/(r*tx);cv+=d/(r*tx);}ao=1./(1.+ao/24.*3.4);cv/=24.;
 vec3 w=vec3(gn(p*2.3),gn(p*2.3+9.),gn(p*2.3+19.));vec3 q=p+w*.10+vec3(gn(p*7.),gn(p*7.+3.),gn(p*7.+5.))*.035;
 float n1=fbm(q*4.,6),n2=fbm(p*17.+w*2.,6),n3=fbm(p*63.,5);
 // dark basalt sands, where the telescopes have drawn them for two hundred years
 float d=-1.;d=max(d,ell(p,-27.,318.,34.,11.,.10));d=max(d,ell(p,-13.,311.,15.,6.,.2));d=max(d,ell(p,-25.5,272.,7.,5.,0.)+.1);d=max(d,ell(p,-32.,205.,34.,8.,.12));d=max(d,ell(p,-42.,240.,30.,7.,-.1));d=max(d,ell(p,-4.,355.,16.,5.,0.));d=max(d,ell(p,46.,330.,24.,13.,-.3));d=max(d,ell(p,2.,302.,7.,9.,.3)*.7);d=max(d,ell(p,-10.,278.,30.,3.5,.12)*.55);d=max(d,ell(p,-47.,290.,38.,9.,.05));d=max(d,ell(p,58.,250.,46.,8.,0.)*.8);d=max(d,ell(p,-16.,283.,14.,3.,.1)*.8);d=max(d,ell(p,-28.,300.,9.,9.,.4));
 float dark=smoothstep(-.22,.42,d+n1*1.9+n2*.9+n3*.35);
 vec3 dust=mix(vec3(.40,.165,.070),vec3(.56,.270,.125),sat(.5+n1*1.3+n2*.8)),rock=mix(vec3(.105,.062,.043),vec3(.215,.105,.058),sat(.5+n2*1.8+n3*.8));
 vec3 c=mix(dust,rock,dark*.92);c*=1.+n3*.75+n2*.40+fbm(p*190.,3)*.45;
 // wind streaks behind the craters; lava flows of different age
 c*=1.+.16*(1.-dark)*gn(vec3(dot(p,ll(0.,250.))*60.,dot(p,ll(0.,340.))*14.,p.z*70.)+w*5.);
 float fz=vlc*(.5+.5*gn(p*60.));{float k=0.;vec3 vc[5]=vec3[5](ll(18.65,226.2),ll(11.9,255.9),ll(1.2,247.2),ll(-8.4,239.7),ll(40.5,250.4));float vr[5]=float[5](.122,.100,.084,.106,.15);for(int i=0;i<5;i++){vec3 e=p-vc[i];float r=length(e)/vr[i];vec3 u=normalize(e+1e-5);float s=gn(u*5.+float(i)*3.)*.30+gn(u*14.+r)*.22+gn(u*34.+r*3.)*.14;k=max(k,smoothstep(1.12,.25,r+s)*(i==4?.35:1.)*(.72+.5*smoothstep(.55,.2,r)));}c=mix(c,vec3(.200,.092,.050)*(1.+n2*.9+n3*.6),sat(k)*.74);}c*=1.-.12*fz;{vec3 e=p-ll(-2.,250.);float r=length(e),lv=gn(normalize(e)*7.+r*5.)+.55*gn(normalize(e)*19.+r*11.)+.3*gn(p*55.);c*=1.+(1.-dark)*.13*smoothstep(1.1,.2,r)*(smoothstep(-.05,.05,lv)-.5+smoothstep(.23,.32,lv));}
 // steep ground sheds its dust: the walls show dark rock and pale layers
 float st=smoothstep(.22,.75,sl);vec3 wall=mix(vec3(.185,.088,.047),vec3(.40,.215,.12),smoothstep(.35,.65,fract(z*.62+n2*.7))*.55);c=mix(c,wall,st*.75);
 float fl=cnv*(1.-st);c=mix(c,mix(vec3(.15,.078,.046),vec3(.42,.225,.12),smoothstep(-.02,.42,n2+n1*.6)),fl*.85);c*=1.-.28*fl;c=mix(c,vec3(.52,.31,.18),fl*smoothstep(.12,.5,gn(p*21.+4.)+gn(p*47.)*.4)*.75);
 c*=clamp(1.-cv*1.5,.72,1.30);                                                                              // crests swept bright, hollows full of sand
 float lat=asin(p.z)*57.2958,co=90.-lat,ice=smoothstep(16.5,12.5,co+gn(p*11.)*2.4+gn(p*34.)*1.2-n3*2.)*(1.-.75*smoothstep(.10,.32,sl));c=mix(c,vec3(.80,.78,.75)*(1.+n3*.25),ice);
 float fr=smoothstep(26.,14.,co+n2*13.+n3*7.)*.42;c=mix(c,vec3(.68,.62,.57),fr*(1.-ice));
 o=vec4(pow(sat(c),vec3(1.)),ao);}`;
const FS = ROCK + `uniform vec4 uStorm,uPh;uniform vec3 uMt[4];uniform vec3 uEast;     // uStorm: centre, reach ; uPh: Phobos' shadow ; uMt: the volcanoes ; uEast: along the wind
// the storm: thickness of the dust over p
vec2 dust(vec3 p,vec3 w,float fine){vec3 q=p-uStorm.xyz;float al=dot(q,uEast);q-=uEast*al*.35;float d=length(q)/max(uStorm.w,.001);if(d>1.7)return vec2(0.);vec3 v=uEast*uTime,s=p-uEast*al*.30;float a=nzl(s*1.9+w*.22-v*.008,1.9).r,b=nzl(s*4.1+w*.45-v*.022,4.1).a,c=nzl(s*7.3+w*.9-v*.045+b*.12,7.3).a,e=nzl(s.yzx*17.+w*1.3-v.yzx*.10+c*.22,17.).a,g=nzl(s.zxy*39.+w*2.-v.zxy*.2+e*.22,39.).a;
 float n=b*.24+c*.36+e*.26+g*.14*fine+(1.-fine)*.07,k=1.-d+(a-.5)*1.15+(b-.5)*.75,rag=smoothstep(.75,.05,k);      // k: how deep inside the storm we are; only its rim is ragged
 float bank=smoothstep(.02,.62,k+(n-.5)*1.25*rag),veil=.42*smoothstep(-.42,.45,k+(c-.5)*.35);return vec2(1.-(1.-bank)*(1.-veil),sat(.5+(n-.5)*mix(1.5,2.3,rag)));}      // x: how much of the ground it hides, y: its billows
float wisps(vec3 p,vec3 w){vec3 v=uEast*uTime;float s=0.;for(int i=0;i<4;i++){vec3 e=p-uMt[i];float x=dot(e,uEast),y=length(e-uEast*x),r=.050+.022*float(i&1);      // water ice condenses over the flanks and trails off down the wind
  s=max(s,exp(-sq(y/(r*(1.+max(x,0.)*2.6))))*smoothstep(-1.2*r,.2*r,x)*exp(-max(x,0.)*4.2));}
 vec3 k=p-uEast*dot(p,uEast)*.72;float a=nzl(k*5.+w*.5-v*.040,5.).r,b=nzl(k*14.+w*1.6-v*.11+a*.3,14.).b,c=nzl(k*37.+w*3.-v*.24+b*.3,37.).b;float belt=smoothstep(.56,.80,nzl(p*vec3(1.3,1.3,2.6)-v*.012+.4,2.).r)*.55*smoothstep(.55,.1,abs(dot(p,uPole)-.12)),cov=max(s,belt);
 return sat(a*.45+b*.62+c*.42-.60+cov*.26)*1.7*cov;}
void main(){begin();vec3 col=vec3(0.);float A=0.,jit=ign(gl_FragCoord.xy);
 vec3 nS=normalize(ro+rd*(-bb-sqrt(max(1.-qq,0.))));vec2 uv=muv(nS),dx=dFdx(uv),dy=dFdy(uv);float lm=max(length(dx),length(dy));if(lm>.01){dx*=.01/lm;dy*=.01/lm;}
 vec2 hit=trace();const vec3 air=vec3(.86,.55,.34),ice=vec3(.66,.70,.76);
 if(hit.y>0.){vec3 p=ro+rd*hit.x;float r=length(p);vec3 n=p/r;float mu=max(dot(n,-rd),.03),ms=dot(n,sun);gW=pw/max(mu,.25);LOD=max(log2(gW/uMap.y)-.5,0.);
  vec3 t1,t2;vec2 g;slope(n,max(uMap.y,gW*.8),t1,t2,g);uv=muv(n);vec4 c=textureGrad(uCol,uv,dx,dy);vec3 alb=c.rgb;
  // sand and rubble finer than the map
  float fk=smoothstep(.0022,.0007,gW);if(fk>0.){float e=max(gW,3e-4),f=47.;float a0=nzl(n*f,f).r,a1=nzl((n+t1*e)*f,f).r,a2=nzl((n+t2*e)*f,f).r;g+=vec2(a1-a0,a2-a0)/e*.00045*fk;float b0=nzl(n*151.+a0*.3,151.).b,b1=nzl(n*23.,23.).a;alb*=1.+((a0-.5)*.75+(b0-.47)*.65+(b1-.5)*.35)*fk;}
  vec3 B=normalize(n-t1*g.x-t2*g.y);
  vec3 w=nzl(n*1.7+uTime*.002,1.7).rga-.5;
  float sh=shade(n,r-1.+3e-4,ms,uN+4,jit),nl=max(dot(B,sun),0.)*smoothstep(-.10,.05,ms)*sh;if(uPh.w>0.)nl*=smoothstep(.55,1.5,length(n-uPh.xyz)/uPh.w);
  float dawn=smoothstep(-.10,.32,ms);vec3 sunC=mix(vec3(1.,.60,.42),vec3(1.),dawn),sky=air*.075*smoothstep(-.16,.5,ms);
  vec2 st=dust(n,w,1.);vec3 body=alb*(sunC*nl*(1.-.45*st.x)+sky*c.a*2.+.0022)/PI;
  // storm: soft billows lit from the side
  if(st.x>.002){vec2 s2=dust(normalize(n+sun*.022),w,.8);float lit=(.80+clamp((st.y-s2.y)*1.1+(st.x-s2.x)*.35,-.36,.36)+(st.y-.5)*.30)*max(ms+.05,0.);vec3 dc=mix(vec3(.43,.205,.095),vec3(.60,.335,.175),sat(st.x*.7+(st.y-.5)*.7))*(sunC*lit+sky*1.3)/PI;body=mix(body,dc,st.x*.90);}
  float ci=wisps(n,w),cs=wisps(normalize(n+sun*.012),w);body*=1.-.45*cs*(1.-ci);body=mix(body,vec3(.80,.76,.72)*max(ms+.08,0.)*sunC/PI,min(ci*ci*1.3,1.)*.55);
  // air: a little dust between us and the ground, thick toward the limb
  float tv=1.-exp(-.045/mu),cg=dot(rd,sun);vec3 hz=mix(air,ice,.45*pow(1.-mu,3.))*(.16+.20*pow(sat(.5+.5*cg),4.))*smoothstep(-.20,.35,ms)*sunC;body=body*(1.-tv*.75)+hz*tv*1.35/PI*2.;
  col=body*uE*hit.y;A=hit.y;}
 // the air beyond the edge: ochre dust below, a thin blue veil of ice above it
 {float h=max(q1-1.,0.);if(bb<0.&&h<uShape.z){vec3 l=normalize(ro-bb*rd);float ms=dot(l,sun),li=smoothstep(-.26,.30,ms);float a=exp(-h/.0055),b=exp(-sq((h-.014)/.006))*(.2+.8*nzl(l*2.6+.3,2.6).r)*.55+exp(-h/.011)*.40;col+=(mix(vec3(1.,.50,.27),air,smoothstep(-.1,.4,ms))*a*.115+ice*b*.036)*li*uE*(1.-A);}}
 o=vec4(col,1.-A);}`;
// Phobos: 27 x 22 x 18 km of rubble, with the crater that nearly broke it
const PH = COMMON + RAY + NOISE + `out vec4 o;uniform mat3 uRot;uniform vec3 uSun;uniform float uE,uShine;
float lump(vec3 p){float g0=gW;gW=.09;float r=length(p/vec3(1.18,.98,.84));vec3 n=normalize(p);float h=(nzl(n*.55+.2,.55).r-.5)*.26+(nzl(n*1.3+.6,1.3).r-.5)*.09;float s=length(n-normalize(vec3(.75,.55,.25)));h+=-.20*smoothstep(.46,.26,s)+.05*exp(-sq((s-.50)/.07));for(int i=0;i<14;i++){float k=float(i);vec3 c=normalize(hash33(vec3(k*1.7+3.,k*.9+5.,k*2.3+1.))*2.-1.);float r=.10+.24*hash11(k+7.3)*hash11(k+1.9),d=length(n-c)/r;h+=r*(-.20*smoothstep(1.,.25,d)+.05*exp(-sq((d-1.06)/.20)));}gW=max(g0,.02);h+=(nzl(n*2.3+.3,2.3).a-.5)*.035;gW=g0;h+=sin(dot(n,vec3(9.,31.,14.))+nzl(n*1.2,1.2).r*3.)*.006;return (r-1.-h)*.72;}
void main(){vec3 rd=uRot*ray(),ro=uRot*uCam,L=uRot*uSun;float b=dot(ro,rd),q=dot(ro,ro)-b*b,pw=uPix*max(-b,.02);if(q>2.2||b>0.)discard;gW=pw;float t=-b-sqrt(max(2.2-q,0.)),m=1e3,te=-b+sqrt(max(2.2-q,0.));bool hit=false;
 for(int i=0;i<40;i++){float d=lump(ro+rd*t);m=min(m,d);if(d<pw*.4){hit=true;break;}t+=d;if(t>te)break;}float cov=hit?1.:sat(1.-m/pw);if(cov<=0.)discard;vec3 p=ro+rd*t;float e=max(pw,.012);vec2 k=vec2(1.,-1.);vec3 n=normalize(k.xyy*lump(p+k.xyy*e)+k.yyx*lump(p+k.yyx*e)+k.yxy*lump(p+k.yxy*e)+k.xxx*lump(p+k.xxx*e));
 float s=1.;for(int i=1;i<9;i++){float x=.05+.09*float(i);s=min(s,.5+lump(p+L*x)/(x*.16));}float al=.062*(.7+.7*nzl(p*2.3,2.3).b);vec3 c=al*vec3(1.12,.98,.88)*(max(dot(n,L),0.)*sat(s)+uShine*vec3(1.,.50,.27)*(dot(n,uRot*-normalize(uCam))*.5+.5)*.14+.004);o=vec4(c*uE*cov,1.-cov);}`;
const AT = [-1, 282];
export class Mars {
  constructor(m) {
    this.m = m; this.map = new Atlas('mars', HEIGHT, COLOUR, { at: [2, 272], half: 1.72, size: [3072, 2048], lohi: [-.0080, .0175] });
    this.p = new Program('mars', RECT_VS, FS); this.q = new Program('phobos', RECT_VS, PH);
  }
  async init(pace) { await this.map.bake(pace, mapScale(this.m.pipe)); }
  async load(pace) { await this.map.load(pace); }
  draw(f, o, s) {
    const cam = dodge(leave('mars', o.cam, s.d), f.fwd, 1.34, 1.9), r = f.rect(V.mul(cam, -1), 1.04); if (!r) return; const x = s.x, az = stop('mars').az[1] - 7, el = 5;
    const rot = mmul(orient(viewDir(az, el), tiltUp(az, el, 14), lerp(17, 8, smooth(-.5, 3.2, x)), 259), rotZ((x - 1.3) * 11 * DEG)), S = this.map.set(rot), pt = (la, lo) => mvec(mT(this.map.B), [Math.cos(la * DEG) * Math.cos(lo * DEG), Math.cos(la * DEG) * Math.sin(lo * DEG), Math.sin(la * DEG)]);
    const c = V.norm(pt(lerp(26, 12, smooth(-1, 5, x)), lerp(322, 306, smooth(-1, 5, x)))), east = V.norm(V.cross(mvec(mT(this.map.B), [0, 0, 1]), pt(5, 262)));
    // Phobos at its true distance, four times its true size, overtakes the turning planet from west to east
    const A = this.over ??= (d0 => V.norm(descend(d0).off))(stop('mars').at[0] + 1.25), pole = mvec(rot, [0, 0, 1]), N = V.norm(V.mad(pole, A, -V.dot(pole, A))), B = V.cross(N, A), th = (x - 1.25) * 11 * DEG, ph = V.add(V.mul(A, 2.766 * Math.cos(th)), V.mul(B, 2.766 * Math.sin(th))), pr = .0033 * 4;
    const al = -V.dot(ph, s.sun), L = V.mad(ph, s.sun, al), l2 = V.dot(L, L), foot = al < 0 && l2 < 1 ? mvec(S.uM, V.mad(L, s.sun, Math.sqrt(1 - l2))) : null;
    const U = { ...f.rayU, uNoise: f.noise, uSun: s.sun, uE: 9.4 };
    blend.trans(); this.p.use({ ...f.rayU, ...S, uRect: r, uCam: cam, uNoise: f.noise, uSun: s.sun, uTime: 20 + x * 3, uE: 9.4, uN: f.q.neb >> 1, uShape: [-.0081, .0176, .05, 0], uStorm: [...c, lerp(.12, .50, smooth(-1.5, 4.2, x))], uPh: foot ? [...foot, pr] : [0, 0, 1, 0], uMt: [...pt(18.65, 226.2), ...pt(11.9, 255.9), ...pt(1.2, 247.2), ...pt(-8.4, 239.7)], uEast: V.mul(east, -1), uPole: mvec(mT(this.map.B), [0, 0, 1]) }); quad();
    const c2 = V.mul(V.sub(cam, ph), 1 / pr), r2 = f.rect(V.mul(c2, -1), 1.5); if (r2 && V.len(c2) > 1.6) { this.q.use({ ...U, uRect: r2, uCam: c2, uRot: mmul(rotZ(.6), mT([...B, ...N, ...A])), uShine: 1 }); quad(); }
  }
}
