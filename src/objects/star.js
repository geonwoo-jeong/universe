// Stars. Each kind is a different piece of physics, so each has its own surface and its own surroundings:
// Proxima a spotted, flaring dwarf; the Sun a carpet of granules; Sirius a still, blinding wall; Rigel a sea of waves with
// a wind wound into spirals; Betelgeuse a handful of rising and sinking giants; VY Canis Majoris a crimson glow in its own ruins.
import { gl, Program, quad, blend, bindTarget, target, free } from '../gl.js';
import { COMMON, RECT_VS, FULL_VS, RAY, NOISE } from '../glsl.js';
const PRE = COMMON + RAY + NOISE + `out vec4 o;
uniform mat3 uRot;uniform sampler3D uCells;uniform float uTime,uI,uFine,uFade,uFlare,uFlN,uSeed,uBare,uGrow;uniform vec4 uTide;
vec3 tide(vec3 v){vec3 a=uTide.xyz*dot(v,uTide.xyz);return uTide.w>1.?(v-a)*sqrt(uTide.w)+a/uTide.w:v;}      // a body drawn out by tides: the ray is squeezed instead
vec3 flow(vec3 p,float f){return nzl(p,f).rga-.5;}
vec4 cl(vec3 p,float f){return textureLod(uCells,p,log2(max(gW*f*96.,1.)));}      // six convection cells per unit of p
vec3 glow(float e,vec3 a,vec3 n){return a*pow(vec3(max(e,.001)),n);}
vec3 hot(vec3 c){c.g=min(c.g,c.b*.965);c.r=min(c.r,c.b*.90);return c;}                 // however bright, a blue star never turns white-gold
      // hotter gas is brighter in every colour, and most of all in the blue
`;
// ---- shared frame: SHAPE the limb's radius by direction, SOFT how gradually it ends, surface() and aura() per star
const MAIN = `
void main(){
 vec3 rd=normalize(tide(ray())),ro=tide(uCam);float b=dot(ro,rd);vec3 pc=ro-b*rd;float q1=length(pc),pw=uPix*max(-b,.02);
 vec3 dl=uRot*(pc/max(q1,1e-4));gW=pw/max(q1,.5);
 float R=shape(dl),cov=b<0.?(SOFT>0.?1.-smoothstep(1.-SOFT,1.+pw,q1/R):sat((R-q1)/pw+.5)):0.;vec3 col=vec3(0.);
 if(cov>0.){float u=min(q1/R,.99999),mu=sqrt(1.-u*u);vec3 N=pc/R-rd*mu;gW=pw/max(mu,.11);col=surface(uRot*N,N,mu)*cov;}
 gW=pw/max(q1,.5);
 if(b<0.||dot(ro,ro)<4.)col+=aura(dl,pc,q1/R,1.-cov,ro,rd,b)*smoothstep(5.7,3.6,q1/R);            // nothing is left where the drawn rectangle ends
 o=vec4(col*uI*uFade,1.-cov*uFade);}`;
const ROUND = `
#define SOFT 0.
float shape(vec3 d){return 1.;}
`;
// ---------------------------------------------------------------------------------------------------------------- Proxima
// Convective to the core, so its field is enormous: spots cover a third of it, the gaps glow like embers, and it flares.
const DWARF = PRE + ROUND + `
vec3 flareAt(){return normalize(vec3(.62,-.52,.42)+.30*sin(uFlN*vec3(2.4,1.7,3.1)));}
// two-ribbon flare: uneven, beaded rows of bright footpoints drifting apart, bridged by an arcade of cooling loops
vec3 flare(vec3 p,inout vec3 c){float tm=uTime;vec3 fp=flareAt(),e1=normalize(cross(fp,vec3(.3,.2,1.))),e2=cross(fp,e1);float d=length(p-fp),fx=dot(p,e1),fy=dot(p,e2)+.10*fx;if(d>1.2)return vec3(0.);
 float rb=0.,w0=max(.0115,gW*1.4),amp=.0085/w0,sep=.046+.036*sat(1.3-uFlare),on=step(0.,dot(p,fp)),hot=min(pow(uFlare,.62)*1.25,1.45),warm=sqrt(min(uFlare,1.)*.8+.02),sd=uFlN*.31;
 float bend=1.15*fx*fx+(textureLod(uNoise,vec3(fx*2.4+sd,.23,uFlN*.61),3.).r-.5)*.050;
 for(int k=0;k<2;k++){float sg=float(k)*2.-1.,fk=float(k),hk=max(sg*fx-.055,0.);
  float m=textureLod(uNoise,vec3(fx*4.6+uFlN*.43,fk*.41+.60,uFlN*.27+tm*.02),3.).r-.5,jag=textureLod(uNoise,vec3(fx*7.+sd,fk*.37+.21,uFlN*.17+tm*.03),2.6).r-.5,yc=bend+sg*(sep*(1.+.22*m)+1.7*hk*hk)+jag*.0065,ay=(fy-yc)*sg;
  float kn=nzl(vec3(fx*19.+fk*.37,fk*.4+.1+uFlN*.13,.1+tm*.10),19.).r,ft=nzl(vec3(fx*26.,ay*26.,fk*.3+tm*.12),26.).r,w=w0*(1.+1.5*sq(kn));
  rb+=(exp(-sq(ay/w))*(.42+2.1*kn*kn*kn)*amp*hot+(.34*exp(-abs(ay)/.020)+.26*exp(-abs(ay)/(ay>0.?.060:.036)))*(.55+.9*ft))*exp(-sq((fx-sg*.026)/.135))*on;}
 float yy=(fy-bend)/max(sep,.01),hh=1.-yy*yy,lx=fx-.050*hh,l1=nzl(vec3(lx*7.+sd,yy*.035+.3,uFlN*.19+tm*.012),7.).r,l2=nzl(vec3(lx*19.+sd,yy*.05+.6,uFlN*.23+tm*.02),19.).r;
 float lp=pow(sat((l1*.55+l2*.45-.38)*3.2),2.4)*smoothstep(-.10,.16,hh)*(.45+.75*yy*yy)*exp(-sq(lx/.125))*on;
 c*=1.-.35*smoothstep(-.1,.3,hh)*exp(-sq(lx/.13))*on*min(uFlare,1.);
 return (mix(vec3(1.,.74,.50),vec3(.90,.95,1.),sat(uFlare*1.2))*rb*20.+vec3(1.,.72,.48)*lp*7.*warm/uFlare+vec3(1.,.86,.78)*exp(-d*d*90.)*4.2+vec3(1.,.66,.46)*exp(-d*d*26.)*1.8+vec3(1.,.44,.24)*exp(-d*d*8.)*.70+vec3(1.,.30,.14)*exp(-d*d*2.6)*.34)*uFlare;}
vec3 surface(vec3 p,vec3 N,float mu){float tm=uTime;vec3 up=vec3(tm*.045,0.,0.);
 vec3 w=flow(p*2.1+up*.3,2.1);vec4 A=cl(p*3.6+w*.17+up,3.6),B=cl(p*9.+w*.30+up*2.2,9.);
 float big=nzl(p*.47+uSeed+vec3(0.,0.,tm*.0016),.47).r,mid=nzl(p*1.25+w*.05+uSeed-tm*.002,1.25).r,rag=nzl(p*6.+w*.5,6.).r,fin=nzl(p*17.+w*1.4+up*2.,17.).b;
 vec4 S=cl(p*.62+w*.045+(rag-.5)*.05+uSeed,.62);float rd1=S.r*1.2/(.16+.26*fract(S.b*9.1))+(rag-.5)*.35,small=S.b>.35?1.:0.;                                     // single round spots between the great groups
 float s=big*.85+mid*.36+(rag-.5)*.07-.105;s=min(s,mix(1.,.425+.075*rd1,small*smoothstep(.0,.10,S.g)));float pen=smoothstep(.575,.470,s),umb=smoothstep(.480,.330,s);
 float cell=1.-sq(min(A.r*1.35,1.)),c2=1.-sq(min(B.r*1.35,1.));
 float e=.63+(cell-.62)*.30+(A.b-.5)*.16+(c2-.62)*.22*uFine+(rag-.5)*.42+(fin-.45)*.18*uFine+(mid-.5)*.35;
 e+=.24*smoothstep(.0,.10,rag-.46)*smoothstep(.68,.56,s)*(1.-pen);                                         // bright faculae hem the spots
 float comb=nzl(p*11.+w*2.3,11.).b-.45;e=mix(e,.43+.62*comb+.12*(cell-.6)+(fin-.45)*.10*uFine,pen*.94);e=mix(e,.13+.16*comb,umb);
 float ld=pow(mu,.62);e*=.52+.48*ld;
 vec3 c=glow(e,vec3(2.7,.66,.17),vec3(2.0,3.5,5.0))*(.30+.70*ld);
 if(uFlare>0.)c+=flare(p,c);return c;}
vec3 aura(vec3 dl,vec3 pc,float q,float o1,vec3 ro,vec3 rd,float b){float tm=uTime,h=max(q-1.,0.),in1=max(1.-q,0.);vec3 c=vec3(0.);
 float s1=nzl(dl*.45+vec3(tm*.002,0.,-tm*.004+h*.03),.45).r,s2=nzl(dl*1.3+vec3(0.,tm*.004,h*.05),1.3).a,s3=nzl(dl*4.1+vec3(tm*.02,0.,h*.4-tm*.05),4.1).b;
 float ray=pow(sat(s1*.95+s2*.55-.42),2.);
 c+=vec3(1.,.15,.035)*((.10+ray*1.1)*(exp(-h*2.6)*.16+exp(-h*11.)*.34)+exp(-h*46.)*(.25+1.1*s3)*.75)*o1*smoothstep(4.5,.5,h);
 c+=vec3(1.,.13,.030)*(.0018/(sq(h+.06)+.004)+exp(-h*2.4)*.030)*(o1<1.?exp(-in1*10.):1.)*mix(1.,o1,.35)*smoothstep(5.8,1.6,q);
 if(uFlare>0.){vec3 fp=transpose(uRot)*flareAt();float d=length(pc-fp);c+=vec3(1.,.66,.50)*exp(-d*4.5)*uFlare*o1*.8;}
 return c;}` + MAIN;
// ---------------------------------------------------------------------------------------------------------------- the Sun
// Gold, darker and redder towards the edge. A granule is a thousandth of its width, so the face is a fine even boil; what the eye finds are the
// spots, in pairs along two belts, with black hearts and combed skirts, the bright net and the veins of light round them, and dark filaments.
// The spots stand in the world's own axes, where show.js roots the arches: azimuth, elevation in degrees, radius of the skirt
const at3 = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]; }, v4 = (az, el, w) => `vec4(${[...at3(az, el), w].map(x => x.toFixed(5)).join(',')})`;
const SPOTS = [[-28.6, 12.2, .058], [-37.6, 16.4, .036], [-34.2, 11.6, .013], [-32.6, 17.6, .015], [-40.4, 13.4, .010], [22.6, -17.6, .050], [14.0, -22.6, .034], [18.4, -23.4, .012], [51.5, 24, .034], [45, 28, .021], [-74, -11, .040], [-82, -14, .028], [-3.4, 24.6, .017], [-7.6, 26.4, .011]];
const ACTIVE = [[-33.5, 14.2, 42], [18, -20, 48], [48.5, 26, 70], [-78, -12, 60], [-5.4, 25.6, 190], [-60, 7, 60]];
const SUN = PRE + ROUND + `
const vec4 SP[${SPOTS.length}]=vec4[](${SPOTS.map(s => v4(...s)).join(',')});const vec4 AR[${ACTIVE.length}]=vec4[](${ACTIVE.map(s => v4(...s)).join(',')});
// gas that wells up and sinks passes through the surface from below: the pattern changes in place and never slides
vec4 boil(vec3 p,float f,float s){float a=fract(uTime/16.),w=smoothstep(.86,1.,a);vec4 c=cl(p*(f+s*a),f);if(w>0.)c=mix(c,cl(p*(f+s*(a-1.)),f),w);return c;}
// a filament: cool gas hung up in the field and seen from above, a broken dark thread with feathered sides
float dark(vec3 N,vec3 c,vec2 d,float len,float sag,float w){vec3 e1=normalize(vec3(c.z,0.,-c.x)*d.x+vec3(0.,1.,0.)*d.y);e1=normalize(e1-c*dot(e1,c));vec3 e2=cross(c,e1);float x=dot(N,e1)/len,y=dot(N,e2);if(abs(x)>1.||abs(y)>.14||dot(N,c)<0.)return 0.;
 float t=1.-x*x,n=textureLod(uNoise,vec3(x*len*1.7,.31,len),3.6).r-.5,m=textureLod(uNoise,vec3(x*len*2.9+.4,.77,len),2.6).a;vec4 f=nzl(vec3(x*len*2.5+y*3.,y*8.,len),6.);y-=sag*(x*x-.4)+n*.80*len*t;w*=(.25+.75*t)*(.30+1.5*sq(m*1.35));
 return smoothstep(w*1.5,w*.2,abs(y)+(f.b-.45)*w*1.5+(nzl(N*43.,43.).b-.45)*.006)*smoothstep(0.,.15,t)*smoothstep(.30,.52,f.r*.45+m*.6);}
vec3 surface(vec3 p,vec3 N,float mu){float tm=uTime;
 float rr=9.,ar=0.;vec4 S=SP[0];for(int i=0;i<${SPOTS.length};i++){float d=length(N-SP[i].xyz)/SP[i].w;if(d<rr){rr=d;S=SP[i];}}for(int i=0;i<${ACTIVE.length};i++){vec3 d=N-AR[i].xyz;ar+=exp(-dot(d,d)*AR[i].w);}
 vec3 w=flow(p*7.,7.);vec4 G=boil(p+w*.007,47.,4.8),C=boil(p+w*.030,4.1,.12);vec4 m=nzl(p*2.7+w*.12,2.7),q=nzl(p*13.+w*1.1+vec3(tm*.02,0.,0.),13.),z=nzl(p*43.+w*1.1+q.rga*.16-vec3(tm*.05,0.,0.),43.);
 float gran=(smoothstep(-.02,.24,G.g)-.70)*.66+(.52-sq(min(G.r*1.3,1.)))*.44+(G.b-.5)*.30;
 // quiet gas: the boil, and over it the net into which the field has been swept, dark tufts and bright points along it
 float fc=smoothstep(.0011,.0004,uPix*length(uCam)),net=1.-smoothstep(.0,.20,C.g+(q.b-.47)*.22),tuft=(q.b-.46)*.80+(z.r-.5)*.62,e=1.+gran*(.74+.46*mu)+(m.r-.5)*.24+(tuft*mix(.62,1.,fc)+net*.13-.03)*(1.25-.35*mu);
 // the bright veins round the spots
 float vein=smoothstep(.36,.68,q.b*.46+z.b*.34+m.b*.20);e+=ar*(vein*1.35+net*.35-.14)*(.55+.80*(1.-mu));
 if(rr<3.2){ // a spot: threads run from the black heart out over the skirt, and beyond it into the net
  vec3 e1=normalize(cross(S.xyz,vec3(.3,.2,1.))),e2=cross(S.xyz,e1),d=N-S.xyz;float u=dot(d,e1),v=dot(d,e2);vec2 dir=vec2(u,v)/max(length(vec2(u,v)),1e-5);float id=S.x*7.+S.w*31.;
  vec4 lo=nzl(N*(.055/S.w)*5.+id,(.055/S.w)*5.),l2=nzl(vec3(dir*.13+id,.3),.3);float r=rr*(1.+(l2.r-.5)*.7)+(lo.r-.5)*.62,tw=.45*log(max(rr,.2))*(l2.g>.5?1.:-1.);dir=mat2(cos(tw),sin(tw),-sin(tw),cos(tw))*dir;
  float kf=1./(max(rr,.25)*S.w);vec4 c1=nzl(vec3(dir*2.2+id,r*.22-tm*.04),2.2*kf),c2=nzl(vec3(dir*5.3+id,r*.55-tm*.09),5.3*kf);float comb=(c1.b*.55+c2.b*.45-.46)*(.6+.8*lo.a),big=smoothstep(.012,.030,S.w);
  float pen=smoothstep(1.12,.90,r+comb*.8)*big,umb=smoothstep(.60,.47,r+comb*.20+(lo.b-.45)*.25)*big+(1.-big)*smoothstep(1.05,.55,r+tuft*.4);
  e+=comb*.75*smoothstep(2.6,1.05,r)*(1.-pen)*big;e=mix(e,.56+comb*1.35+.16*smoothstep(.65,1.,r)+(z.r-.5)*.3,pen);e=mix(e,.02+.05*q.r+.10*max(comb,0.),umb);}
 float fil=dark(N,vec3(${at3(-13, 34).map(x => x.toFixed(4))}),vec2(1.,.22),.21,-.03,.0095);fil=max(fil,dark(N,vec3(${at3(30, 6).map(x => x.toFixed(4))}),vec2(1.,-.45),.14,.02,.0080));fil=max(fil,dark(N,vec3(${at3(2, -44).map(x => x.toFixed(4))}),vec2(1.,.12),.20,-.05,.009));
 fil=max(fil,dark(N,vec3(${at3(-60, 7).map(x => x.toFixed(4))}),vec2(.1,1.),.17,.05,.012)*smoothstep(.12,.0,uFlN));e*=1.-.66*min(fil,1.);
 if(uFlare>0.){float d=acos(clamp(dot(N,vec3(-.8596,.1219,.4963)),-1.,1.))+(nzl(p*1.7,1.7).r-.5)*.22-uFlN,s=exp(-sq(d/.045))+.45*exp(-sq((d+.13)/.05))-.30*smoothstep(-.02,-.10,d)*smoothstep(-.9,-.2,d);e+=uFlare*s*(.40+.9*gran+.9*tuft);
  vec3 f=N-vec3(${at3(-61, 5).map(x => x.toFixed(4))});float fx=dot(f,vec3(.11,.985,.13)),fy=dot(f,vec3(.48,-.13,.87)),bend=.35*fx*fx+(m.r-.5)*.05+(q.r-.5)*.012,sep=.016+.050*sat(uFlN*.8);for(int i=0;i<2;i++){float g=float(i)*2.-1.,y=(fy-bend)*g-sep;e+=uFlare*(exp(-sq(y/.0055))*2.6*(.35+z.r+tuft)+exp(-abs(y)/(y>0.?.012:.030))*.55)*exp(-sq((fx-g*.02)/(.10+.05*uFlN)));}}   // the shock of the eruption runs over the whole face
 float big=nzl(N*1.3+w*.25+vec3(0.,tm*.002,0.),1.3).r*.6+m.g*.4-.5;e=pow(max(e,.0),1.22)*(.90+.26*big)*mix(.63+.70*mu,1.,fc);     // wide, faint fields of brighter and darker gas, so that the whole face is never one even tone
 return glow(max(e,.03),vec3(1.36,.49,.075),vec3(1.35,2.1,3.3))*(vec3(.13,.03,.01)+vec3(.87,.97,.99)*pow(vec3(mu),vec3(.78,1.28,1.95)));}
vec3 aura(vec3 dl,vec3 pc,float q,float o1,vec3 ro,vec3 rd,float b){float tm=uTime,h=max(q-1.,0.),in1=max(1.-q,0.);vec3 c=vec3(0.);
 // pearl-white corona: long rays, helmets over the belts and plumes at the poles
 float s1=nzl(dl*.33+vec3(tm*.006,0,-tm*.010),.33).r,s2=nzl(dl*1.05-vec3(0,tm*.006,-tm*.012),1.05).a,s3=nzl(dl*4.3+vec3(tm*.004,0,h*.03-tm*.02),4.3).r;
 float ray=pow(sat((s1*.70+s2*.55+(s3-.5)*.42)*1.75-.50),2.2),den=exp(-h*1.8)*.26+exp(-h*7.)*.50+.015;den*=.45+.85*exp(-sq(dl.z/.55));
 c+=vec3(.90,.92,1.)*den*(.05+ray)*.24*o1*smoothstep(4.5,.5,h);
 if(h<.34){ // a fringe of spicules, and here and there a hedge of cool gas hung up in the field: thin threads, each with its own light
  vec3 P=uRot*pc,wv=flow(P*2.0+vec3(tm*.020),2.0);float reg=smoothstep(.47,.70,nzl(dl*.42+vec3(.13,.4,.7)+tm*2e-4,.42).r),top=.022+.16*sq(nzl(dl*1.15+.37+tm*.002,1.15).a*1.35)*reg,k=h/max(top,.004);
  vec3 sw=dl*(1.+h*.25)+wv*(.03+h*.65);float a1=nzl(sw*5.1+vec3(0,tm*.012,h*1.4-tm*.03),5.1).b,a2=nzl(sw*15.+vec3(tm*.02,0,h*3.0-tm*.10),15.).b,a3=nzl(sw*37.+vec3(0.,tm*.03,h*6.-tm*.22),37.).b;
  float body=smoothstep(.36,.72,a1+.18-max(k-.35,0.)*.34)*smoothstep(1.25,.45,k)*reg,th=pow(sat(a2*.62+a3*.42*uFine+.21*(1.-uFine)-.10),3.4)*4.2,d=body*(.05+th);
  float sp=exp(-h/(.0035+.006*sq(a3*.5+a2*.5)))*(.35+.8*a3);
  c+=(mix(vec3(1.,.07,.006),vec3(1.,.34,.07),sat(d*.8))*d*(1.15-.35*k)+vec3(1.,.15,.02)*sp*.62)*o1*1.35;}
 c+=vec3(1.,.66,.34)*(.0010/(sq(h+.05)+.004)+exp(-h*3.)*.022+exp(-h*15.)*.035)*(o1<1.?exp(-in1*22.):1.)*mix(1.,o1,.55)*smoothstep(5.8,1.6,q);
 return c;}` + MAIN;
// ---------------------------------------------------------------------------------------------------------------- Sirius
// Ten thousand degrees and hardly any convection: nothing to see on it but light. The middle is far beyond what a lens can take and burns out to white;
// only near the sharp edge, where we look into higher, cooler gas, does its colour show. uBare 0: a white dwarf, whose air is a few hundred metres thick.
const ATYPE = PRE + ROUND + `
vec3 surface(vec3 p,vec3 N,float mu){float k=mix(.30+.70*pow(mu,.45),.046+.954*pow(mu,1.75),uBare);return hot(glow(k,vec3(8.4,9.6,11.)*mix(.33,1.,uBare),vec3(1.40,1.06,.82)))*(1.+.03*(ign(gl_FragCoord.xy)-.5));}      // the grain hides the steps of an 11-bit buffer
vec3 aura(vec3 dl,vec3 pc,float q,float o1,vec3 ro,vec3 rd,float b){float tm=uTime,h=max(q-1.,0.),in1=max(1.-q,0.);
 float r1=nzl(dl*.9+vec3(0.,0.,-tm*.008),.9).r,r2=nzl(dl*3.7+vec3(tm*.006,0.,h*.04-tm*.016),3.7).a,wind=pow(sat(r1*.8+r2*.5-.32),2.2);
 float veil=exp(-h*20.)*.26+exp(-h*4.5)*.17+.0085/(sq(h+.22)+.014);
 return (mix(vec3(.18,.40,1.),vec3(.42,.68,1.),exp(-h*6.))*veil*(o1<1.?exp(-in1*30.):1.)+vec3(.30,.54,1.)*wind*exp(-h*1.7)*.11*o1)*smoothstep(5.8,1.6,q)*mix(.55,1.,uBare);}` + MAIN;
// ---------------------------------------------------------------------------------------------------------------- Rigel
// Not a ball but a swell: pulsations too large to be sound run round it like surf, and lift its edge. The wind that leaves the bright
// places is wound up by the turning star into spiral streams, slow gas ploughed into by fast.
const BSUPER = PRE + `
#define SOFT 0.
const vec3 AX=vec3(.62,-.20,.7585);        // the star's own axis in its frame, tipped towards us so the spiral is seen from above
float swell(vec3 p,float t,out float crest){float z=dot(p,AX);vec3 e1=normalize(cross(AX,vec3(.1,1.,.2))),e2=cross(AX,e1);float x=dot(p,e1),y=dot(p,e2),ph=atan(y,x),s=sqrt(max(1.-z*z,0.));
 vec3 w=nzl(p*.42+vec3(t*.004),.42).rga-.5;ph+=w.x*.9+z*w.y*1.1;float s3=s*s*s,x1=3.*ph-t*1.05+z*1.1,x2=5.*ph-t*1.9+1.7-z*2.2,x3=2.*ph+t*.55+.6+z*.8;
 float a=s3*cos(x1),b=s3*s*cos(x2)*(.75+w.z*1.6),c=s*s*z*2.2*cos(x3);
 crest=s3*(exp(2.6*sin(x1+.6*cos(x1))-2.6)*1.15-.32)+s3*s*(exp(2.4*sin(x2+.6*cos(x2))-2.4)*.95-.28)*(.8+w.z*1.8)+c*.16;return a*.55+b*.38+c*.4;}      // steep in front, long behind
float shape(vec3 d){float c;return 1.+.0045*swell(d,uTime,c);}
vec3 surface(vec3 p,vec3 N,float mu){float tm=uTime,cr;swell(p,tm,cr);vec3 up=vec3(tm*.05,0.,0.);
 vec3 w=flow(p*1.4+up*.3,1.4);vec4 C=cl(p*6.+w*.30+cr*.06+up*1.3,6.);float h1=nzl(p*3.6+w*.35+cr*.10+up,3.6).r-.5,h2=nzl(p*11.+w*.6-up*1.4,11.).a-.5,h3=nzl(p*29.+w*1.3+up*2.,29.).r-.5,big=nzl(p*.7+uSeed,.7).r-.5;
 float g=cr*.46+big*.22+(h1*.34+h2*.17+(.5-sq(min(C.r*1.3,1.)))*.15+h3*.20*uFine)*(.7+.5*smoothstep(-.35,.75,cr));
 float k=(.17+.83*pow(mu,.95))*exp(g*(.85+.45*(1.-mu)));
 return hot(glow(k,vec3(1.75,2.15,3.0),vec3(2.4,1.55,.84)));}
vec3 aura(vec3 dl,vec3 pc,float q,float o1,vec3 ro,vec3 rd,float b){float tm=uTime,h=max(q-1.,0.),in1=max(1.-q,0.);vec3 c=vec3(0.),ax=AX*uRot;
 vec3 e1=normalize(cross(ax,vec3(.31,.2,.93))),e2=cross(ax,e1);float dz=dot(rd,ax),hz=dot(ro,ax);float fr=o1<1.?-b-sqrt(max(1.-q*q,0.)):1e9;
 for(int i=0;i<3;i++){float fi=float(i)-1.,tz=(fi*.34-hz)/dz;if(tz<=0.)continue;vec3 P=ro+rd*tz;float r=length(P);if(r<1.||r>6.)continue;float hide=tz>fr?o1:1.;
  float lr=log(r),ph=atan(dot(P,e2),dot(P,e1)),x=ph+1.15*lr+.26*(r-1.)-tm*.42+fi*.20;gW=uPix*tz*1.2;
  vec3 q3=vec3(cos(x),sin(x),0.)*.42;vec4 n=nzl(q3+vec3(0.,0.,lr*.22-tm*.05+fi*.21),1.2),m=nzl(q3*2.3+vec3(n.r*.5,n.a*.3,lr*.8-tm*.16+fi*.3),4.);
  float arm=pow(.5+.5*cos(2.*x+(n.r-.5)*3.4),3.4)+.5*pow(.5+.5*cos(3.*x+2.+(n.a-.5)*4.),6.),v=arm*(.10+.95*sq(m.b)+.8*smoothstep(.40,.75,n.r*.6+m.a*.5))+.03;
  c+=mix(vec3(.12,.26,1.),vec3(.46,.70,1.),sat(arm*m.b*1.1))*v*(fi==0.?1.:.55)*pow(r,-1.5)*smoothstep(6.,2.,r)*smoothstep(.96,1.75,r)*smoothstep(.02,.22,abs(dz))*hide;}
 c*=.66*uBare;
 c+=vec3(.17,.38,1.)*(.0085/(sq(h+.10)+.008)+exp(-h*2.6)*.13+exp(-h*10.)*.22)*(o1<1.?exp(-in1*30.):1.)*smoothstep(5.8,1.6,q);
 return c;}` + MAIN;
// ---------------------------------------------------------------------------------------------------------------- Betelgeuse
// So large and so cool that half a dozen convection cells cover it. Each wells up white-hot, spreads, reddens and sinks at its rim; the star
// is as lopsided as they are.
const GIANT = PRE + `
#define SOFT .085
float shape(vec3 d){float tm=uTime;return 1.+.060*((nzl(d*.24+uSeed+vec3(tm*.006,0.,tm*.004),.24).r-.5)*2.+(nzl(d*.62-vec3(tm*.013,0.,0.),.62).a-.5)*.9);}
vec3 surface(vec3 p,vec3 N,float mu){float tm=uTime;vec3 up=vec3(tm*.012,0.,0.);
 vec3 w=flow(p*1.0+up,1.0),w2=flow(p*3.3+w*.5+up*2.,3.3);vec3 a=p*.33+w*.090+w2*.020+up+uSeed;vec4 A=cl(a,.33),B=cl(p*.86+w*.16+w2*.05+up*2.6+.3,.86);
 float r=A.r*1.2+w2.x*.16,ta=fract(tm*.13+A.b*5.3),pl=smoothstep(.0,.16,ta)*pow(1.-ta,.75),r2=B.r*1.2+w2.y*.18,tb=fract(tm*.24+B.b*7.1),pl2=smoothstep(.0,.2,tb)*(1.-tb);
 float hot=exp(-sq(r/(.20+ta*.62))*1.5)*pl,hot2=exp(-sq(r2/(.22+tb*.5))*1.6)*pl2;                     // rises as a point, spreads, fades
 float ln=smoothstep(.0,.16+.14*w.y,A.g+w2.z*.10),ln2=smoothstep(.0,.26,B.g+w2.x*.12);
 float f1=nzl(p*2.6+w2*.8+up*3.,2.6).b-.47,f2=nzl(p*7.7+w2*1.3-up*5.,7.7).b-.47,f3=nzl(p*20.+w2*2.0+up*8.,20.).a-.5;
 float e=.27+hot*.62+hot2*.24+(ln-.75)*.26+(ln2-.7)*.13+(f1*.46+f2*.24+f3*.16*uFine)*(.45+.9*hot+.3*hot2)+(nzl(p*.40+uSeed*2.,.40).r-.5)*.55;
 float ld=1.-.62*(1.-mu)-.22*sq(1.-mu);e*=.55+.45*ld;
 return glow(e+.12,vec3(2.55,.98,.36),vec3(1.85,3.3,5.0))*ld;}
vec3 aura(vec3 dl,vec3 pc,float q,float o1,vec3 ro,vec3 rd,float b){float tm=uTime,h=max(q-1.,0.),in1=max(1.-q,0.);vec3 c=vec3(0.);
 // plumes of gas and new dust, thrown off over single cells rather than all round
 vec3 P=uRot*pc*uGrow,wv=flow(P*.55,.55);float n1=nzl(dl*.55+wv*.20+vec3(0.,0.,tm*.004-h*.06),.55).a,n2=nzl(P*.80+wv*.45,.80).r,n3=nzl(P*2.3+wv*1.1+tm*.01,2.3).b;
 float pm=smoothstep(.46,.74,n1),d=pow(sat(n2*.9+n3*.42-.42),1.6);
 c+=mix(vec3(1.,.20,.045),vec3(1.,.42,.13),n3)*d*(exp(-h*3.2)*.55+pm*exp(-h*1.15)*.85)*o1*smoothstep(4.5,1.2,h)*.55;
 c+=vec3(1.,.26,.065)*(.0046/(sq(h+.17)+.004)+exp(-h*2.4)*.055)*(o1<1.?exp(-in1*3.2):1.)*(.35+1.3*n1)*mix(1.,o1,.35)*smoothstep(5.8,1.6,q);
 return c;}` + MAIN;
// ---------------------------------------------------------------------------------------------------------------- VY Canis Majoris
// A dying ember with no edge of its own. What it has thrown off hangs round it in arcs and knots and hides half of it: that is drawn as
// a volume (RUIN below), and this is only the furnace inside.
const HYPER = PRE + `
#define SOFT .022
// a star that no longer holds: its limb swells and sinks, and near something heavier it runs out into a point (the lobe Roche computed, drawn out further)
float drop(vec3 d){if(uTide.w<=1.)return 0.;float c=dot(d,uRot*uTide.xyz),k=sat((uTide.w-1.)/.35);if(c<=0.)return -.10*k*sq(c);float a=max(c,.02);return k*((2./a*cos((acos(-a)+12.5663706)/3.))*1.5-1.+.42*pow(c,12.)+.34*pow(c,70.));}
float shape(vec3 d){float tm=uTime;return 1.+drop(d)+.045*((nzl(d*.22+uSeed+vec3(tm*.005,0.,0.),.22).r-.5)*2.+(nzl(d*.66-vec3(tm*.010,0.,0.),.66).a-.5)*.9);}
vec3 surface(vec3 p,vec3 N,float mu){float tm=uTime;vec3 up=vec3(tm*.010,0.,0.);
 vec3 w=flow(p*.8+up,.8),w2=flow(p*2.9+w*.6+up*2.,2.9);vec4 A=cl(p*.21+w*.11+w2*.022+up*.7+uSeed,.21);
 float ta=fract(tm*.10+A.b*5.3),hot=exp(-sq((A.r*1.2+w2.x*.2)/(.18+ta*.6))*1.7)*smoothstep(.0,.2,ta)*(1.-ta),ln=smoothstep(.0,.30,A.g+w2.z*.14);
 float f1=nzl(p*1.9+w2*.9+up*3.,1.9).b-.47,f2=nzl(p*5.1+w2*1.1-up*5.,5.1).a-.5;
 float e=.29+hot*.66+(ln-.7)*.28*(.3+.7*mu)+f1*.24+f2*.34*uFine,ld=.22+.78*pow(mu,.8),to=uTide.w>1.?sat((uTide.w-1.)/.35)*pow(max(dot(p,uRot*uTide.xyz),0.),4.):0.;e=mix(e*(.55+.45*ld),.80+f1*.6,to*.75);
 return glow(e+.08,vec3(2.3,.44,.085),vec3(2.0,3.5,4.6))*ld;}
vec3 aura(vec3 dl,vec3 pc,float q,float o1,vec3 ro,vec3 rd,float b){float h=max(q-1.,0.),in1=max(1.-q,0.);
 float pl=nzl(dl*(1.3+h*2.2)+vec3(0.,uTime*.004,0.),1.9).b;
 return vec3(1.,.085,.026)*(.0036/(sq(h+.30)+.01)+exp(-h*2.6)*.030+exp(-h*(26.-16.*pl*pl))*(.05+.36*pl*pl*pl)*vec3(1.,1.6,1.3)*o1)*(o1<1.?exp(-in1*2.):1.)*mix(1.,o1,.35)*smoothstep(5.8,1.6,q);}` + MAIN;
// The dust round it, marched front to back at reduced resolution. Eruptions centuries apart threw single arcs in single directions; knots
// cooled out of them. The star lights every piece from inside, so the side towards it glows and the side towards us is dark.
const RUIN = COMMON + RAY + NOISE + `out vec4 o;uniform mat3 uRot;uniform float uTime,uK,uSeed,uGrow;uniform int uSteps;uniform vec4 uTide;uniform float uDrain;const float RM=4.15;vec4 W;
vec3 tide(vec3 v){vec3 a=uTide.xyz*dot(v,uTide.xyz);return uTide.w>1.?(v-a)*sqrt(uTide.w)+a/uTide.w:v;}
// x arcs, y knots, z thin haze
vec3 dens(vec3 p,float r,vec3 d,float t){float edge=smoothstep(1.02,1.40,r)*smoothstep(RM,RM*.62,r);if(edge<.01)return vec3(0.);
 p*=uGrow;vec4 w=nzl(p*.15+uSeed,.15);W=w;vec4 n=nzl(p*.42+(w.rga-.5)*.34,.42);
 float lop=.5+.5*dot(d,vec3(.50,-.72,-.48)),lr=log(r*uGrow)*1.9+(w.r-.5)*3.4+dot(d,vec3(.5,.2,-.4))*.8,x=abs(fract(lr)-.5)*2.,id=floor(lr);
 float k=n.r*.62+n.b*.20+(w.a-.5)*.75+(lop-.5)*.34;vec3 D=vec3(0.,0.,smoothstep(.50,.80,n.a*.6+n.r*.4)*lop);
 if(x<.66||k>.62){vec4 m=nzl(p*1.45+(n.rga-.5)*.40+t*.006,1.45);D.y=smoothstep(.90,1.06,k+m.b*.30)*smoothstep(1.1,1.7,r);                                       // the coarse shapes say where the fine ones can matter at all
  if(x<.66)D.x=exp(-sq((x+(m.b-.5)*.30)/.24))*smoothstep(.52,.63,nzl(d*.30+id*.37+uSeed,.30).a)*smoothstep(.34,.66,m.b*.6+n.a*.4)*(.35+.9*lop);}
 return D*edge;}
void main(){vec3 rd=normalize(tide(ray())),ro=tide(uCam);float b=dot(ro,rd),q=dot(ro,ro)-b*b;if(q>RM*RM){o=vec4(0.,0.,0.,1.);return;}
 float z=sqrt(RM*RM-q),behind=b<0.?smoothstep(.36,1.1,q):1.,clear=b<0.?mix(.13,1.,smoothstep(.9,3.2,q)):1.,n=float(uSteps),T=1.;ivec2 ip=ivec2(gl_FragCoord.xy)%3;float j=(float(int[9](0,4,8,5,6,1,7,2,3)[ip.x+ip.y*3])+.5)/9.;vec3 L=vec3(0.);
 for(int i=0;i<uSteps;i++){float u=-1.+2.*(float(i)+j)/n,sx=u*(.34+.66*u*u);if(sx>0.&&behind<=0.)break;float t=-b+sx*z,dt=z*(.34+1.98*u*u)*2./n;if(t<.02)continue;   // samples crowd where the dust does
  vec3 P=ro+rd*t;if(uDrain>0.){vec3 A=uTide.xyz*2.3,v=P-A;float l=length(v);P=A+v*(1.+uDrain*2.4/(.5+l*l*.35));}              // the dust runs together towards the point where the star is torn open
  vec3 p=uRot*P;float r=length(p);if(r<1.02)continue;vec3 d=p/r;gW=uPix*t*2.;vec3 D=dens(p,r,d,uTime);float ds=(D.x*2.6+D.y*3.0+D.z*.03)*(sx>0.?behind:clear)*(1.-.85*uDrain);if(ds<.007)continue;
  vec3 pi=(p-d*.42)*uGrow;float sh=D.y<.004?0.:nzl(pi*.42+(W.rga-.5)*.34,.42).r,c=dot(rd,P)/r;                                                        // how much lies between this piece and the star
  float shade=exp(-max(sh-.47,0.)*D.y*22.),lit=(4.6/(r*r)*exp(-(r-1.)*.32)+.012)*(shade*(.10+1.15*pow(max(.5+.5*c,0.),1.4))+.035+1.3*pow(max(-c,0.),4.)*exp(-ds*1.6));
  float a=1.-exp(-ds*dt);L+=T*a*mix(vec3(1.,.12,.036),vec3(1.,.36,.13),sat(D.x*.9+shade*D.y*.6/(r*.8)))*lit;T*=1.-a;if(T<.035)break;}
 o=vec4(L*uK,mix(1.,T,min(uK,1.)));}`;
// ---- The eruption: a rope of cool gas that the Sun's field has held down, and lets go. It is wound: the threads on the near side slant one way,
// those on the far side the other. Drawn as curved veils one behind the other, each with its own threads, clots and streams; ahead of it runs a bubble of thin gas.
// Lengths in solar radii from the Sun's centre. uC: where it stands, uE: from foot to foot, uP: height, half-width, lean along uE, lean across, uQ: strength, seconds since it tore, radius and strength of the bubble
const ERUPT = COMMON + RAY + NOISE + `out vec4 o;uniform vec3 uC,uE;uniform vec4 uP,uQ;uniform float uTime;uniform int uSteps;
void main(){vec3 rd=ray(),ro=uCam,e3=cross(uC,uE);float dz=dot(rd,e3);dz=(dz<0.?-1.:1.)*max(abs(dz),.12);vec3 L=vec3(0.);float T=1.;
 float b=dot(ro,rd),q0=dot(ro,ro)-b*b,tS=q0<1.&&b<0.?-b-sqrt(1.-q0):1e9,edge=q0<1.?0.:smoothstep(0.,.006,sqrt(q0)-1.),H=uP.x;
 if(uQ.w>0.){ // the bubble: a shell so thin that only its rim is seen, rippled and torn
  vec3 C=uC*(1.+uQ.z*.52)+uE*uP.z*uQ.z,m=ro-C;float bb=dot(m,rd);vec3 pc=m-bb*rd;float r=length(pc);vec3 dn=pc/max(r,1e-4);gW=uPix*-bb/uQ.z;vec4 n=textureLod(uNoise,dn*.42+vec3(0.,0.,uQ.z*.10),3.6);
  float x=r/(uQ.z*(1.+(n.r-.5)*.22)),in1=max(1.-x,0.),rim=exp(-sq((x-.93)/(x<.93?.075:.045)))*.72+(x<1.?.13/(.35+in1*7.)+.03:.40*exp(-sq((x-1.)/.045)))*smoothstep(1.12,.92,x)*smoothstep(.95,.80,q0<1.?1.-sqrt(1.-q0):0.);
  vec4 n2=nzl(dn*(1.15+(x-1.)*1.5)+n.rga*.30-vec3(uQ.z*.20),1.6),n3=nzl(dn*(3.4+(x-1.)*5.5)+n2.rga*.22+.4,5.),n4=nzl(dn*(9.+(x-1.)*9.)+n3.rga*.16,12.);float strand=pow(sat(n2.r*.42+n2.b*.26+n3.b*.34+n4.b*.22-.20),2.5)*1.7;            // torn veils, drawn out along the front
if(tS>1e8||bb>-tS)L+=mix(vec3(1.,.17,.030),vec3(1.,.52,.20),sat(strand))*rim*(.10+1.45*strand)*smoothstep(.10,.62,n.a+.10)*uQ.w*(tS<1e8?0.:edge);}
 float n=float(uSteps),t0=-dot(ro,e3)/dz;
 for(int i=0;i<uSteps;i++){float k=(float(i)+.5)/n*2.-1.;if(dz<0.)k=-k;                                              // near veils first
  float t=t0,X=0.,y=0.,rho=1.,th=0.,s=0.,up=0.,tr=.05,R=1.,cyc=0.;
  for(int j=0;j<2;j++){vec3 P=ro+rd*t;y=dot(P,uC)-.965;float yy=max(y,0.)/H;X=dot(P,uE)-uP.z*H*yy*yy;vec2 d=vec2(X/uP.y,(y/H-.40)/.60);rho=length(d);th=atan(d.x,d.y);s=th/2.30;up=1.-s*s;if(abs(s)>1.12)break;
   vec2 u=vec2(uP.y*sin(th),H*.60*cos(th));R=length(u);tr=(.020+.15*H*up*up+.028*H*max(up,0.));cyc=.22*H*sin(th*1.3);t=t0+(uP.w*H*yy*yy+cyc+k*tr)/dz;}
  if(abs(s)>1.12||t<=0.||y<-.03)continue;float hid=t<tS?1.:edge;if(t>tS&&tS<1e8)continue;
  float hw=sqrt(max(1.-k*k,.05)),v=(rho-1.)*R/tr;if(abs(v)>2.1)continue;gW=uPix*t/tr;float len=(uP.y+H)*1.9/ (.10*H+.03),sg=mod(float(i),2.)<.5?1.:-1.,A=s*len*.085,fl=uTime*sg*.030,id=float(i)*.37;       // streams run both ways, veil by veil
  vec4 n0=textureLod(uNoise,vec3(v*.16,A*1.1-fl*.5,id*.6+uTime*.004),3.4),nk=textureLod(uNoise,vec3(v*.45+.3,A*3.1-fl,id*.9),3.);float w=v+(n0.r-.5)*1.7+(nk.r-.5)*.16+(n0.a-.5)*1.2*up+k*(A*1.7+uTime*.03)*1.1;
  vec4 n1=nzl(vec3(w*.42,A*.62-fl+id,id),.42),n2=nzl(vec3(w*1.25+(n1.r-.5)*.09,A*.95-fl*1.6+id*1.7,id*.7),1.25),n3=nzl(vec3(w*3.4+(n2.r-.5)*.07,A*1.5-fl*2.5,id*1.3),3.4);
  float ragged=abs(v)/hw+(n0.a-.5)*1.6+(n1.a-.5)*1.1+(n2.a-.5)*.5,as=abs(s),body=smoothstep(1.20,.15,ragged)*smoothstep(1.06,.78,as),clot=smoothstep(.38,.68,nk.a*.45+n1.r*.35+nk.b*.30);
  float fib=n1.b*.26+n2.b*.42+n3.b*.42,thr=pow(sat(fib*1.32-.13),4.6)*3.4,thin=mix(1.,.40,smoothstep(1.,6.,uQ.y)*up),d=body*(.05+thr*1.1)*(.14+1.50*clot*clot)*thin;d+=.09*smoothstep(2.1,.6,abs(v))*pow(sat(n2.b*.8+n3.b*.5-.15),3.6)*smoothstep(1.02,.7,as);
  float hot=sat(thr*.45*clot+.7*exp(-max(y,0.)*9.)*thr+exp(-uQ.y*uQ.y*1.2)*.4*thr),a=1.-exp(-d*uQ.x*6./n*hw);
  L+=T*a*hid*mix(vec3(.95,.065,.004),vec3(1.2,.42,.075),smoothstep(.02,.80,hot))*(.42+1.25*hot);T*=1.-a*hid*.62;}
 o=vec4(L,T);}`;
// ---- The path of a star that circles another, as a long exposure draws it: brightest at its head, faint where it was long ago. uO: the focus, uK: half the long axis, eccentricity, mean anomaly, length of the trail
const TRACE = COMMON + `uniform vec3 uRight,uUp,uFwd,uP,uQ,uO;uniform vec2 uShift;uniform float uPix,uW;uniform vec4 uK;out vec2 v;
vec3 at(float M){float E=M+uK.y*sin(M);for(int i=0;i<6;i++)E-=(E-uK.y*sin(E)-M)/(1.-uK.y*cos(E));return uO+uP*uK.x*(cos(E)-uK.y)+uQ*uK.x*sqrt(1.-uK.y*uK.y)*sin(E);}
void main(){float u=float(gl_VertexID>>1)/200.,s=float(gl_VertexID&1)*2.-1.,M=uK.z-u*uK.w;vec3 a=at(M),n=normalize(cross(at(M+.004)-at(M-.004),a)+1e-12),p=a+n*s*uW*uPix*length(a)*(1.-.6*u);v=vec2(u,s);float z=dot(p,uFwd);gl_Position=vec4(dot(p,uRight)/dot(uRight,uRight)+uShift.x*z,dot(p,uUp)/dot(uUp,uUp)+uShift.y*z,0.,z);}`;
const TRACEF = `in vec2 v;out vec4 o;uniform vec3 uCol;void main(){float u=1.-v.x;o=vec4(uCol*exp(-v.y*v.y*5.)*u*u*u,1.);}`;
// ---- Unresolved or barely resolved star: physically an Airy core, drawn as a soft glare sprite.
const SPRITE = COMMON + `in vec2 vNdc;out vec4 o;uniform vec2 uC,uAsp;uniform vec3 uCol;uniform float uSize,uSpike,uCore,uHalo,uHole,uEven;
void main(){vec2 p=(vNdc-uC)*uAsp/uSize;float r=length(p);if(r>1.)discard;float e=sq(1.-r);
 float c=exp(-r*r*uCore)*1.6+(.010/(r*r+.0022)*e+.05*e*e)*uHalo;
 float a=atan(p.y,p.x);float sp=(pow(abs(cos(a*3.+.5)),220.)+pow(abs(cos(a*7.+1.)),160.)*.35)*uSpike*e*e*.10/(r+.05)*mix(uHalo,1.,.35);
 if(uSize>.3){ // the Sun through a lens: many fine streaks of unequal length
  float A=a*10.1859,k=floor(A+.5),h=hash11(mod(k,64.)*1.71+3.3+uEven*41.7),x=(A-k)/10.1859*r,ln=.10+mix(.62*h*h*h,.12+.26*h,uEven);
  sp=exp(-sq(x/(.0012+.0050*r+.0010*h)))*(.10+mix(h*h,.30+.35*h,uEven))*pow(max(1.-r/ln,0.),2.6)*.036/(r+.030)*uSpike*smoothstep(uHole,uHole*2.6+1e-5,r);}   // streaks start at the glowing gas, never inside the shadow
 o=vec4(uCol*(c+sp),1.);}`;
// ---- Depth of field: everything drawn so far is thrown out of focus and stopped down, and what is drawn next stands sharp in front of it.
const BOKEH = `in vec2 vUv;out vec4 o;uniform sampler2D uTex;uniform vec4 uS;uniform vec2 uR;uniform int uN;
void main(){vec3 s=vec3(0.);float n=float(uN);for(int i=0;i<uN;i++){float a=float(i)*2.3999632,r=sqrt((float(i)+.5)/n);s+=texture(uTex,clamp((vUv+vec2(cos(a),sin(a))*r*uR)*uS.xy,uS.zw*.5,uS.xy-uS.zw*.5)).rgb;}o=vec4(s/n,1.);}`;
const BACK = `in vec2 vUv;out vec4 o;uniform sampler2D uTex;uniform vec4 uS;uniform float uMix,uDim;
void main(){o=vec4(texture(uTex,clamp(vUv*uS.xy,uS.zw*.5,uS.xy-uS.zw*.5)).rgb*uMix*uDim,(1.-uMix)*uDim);}`;
// Nine equal taps: exactly the block in which the marcher's dither cancels, so no weave is left in the dust
const LAY = `in vec2 vUv;out vec4 o;uniform sampler2D uTex;uniform vec4 uS;
void main(){vec2 p=uS.zw/uS.xy;vec4 s=vec4(0.);for(int i=0;i<9;i++)s+=texture(uTex,clamp((vUv+p*vec2(i%3-1,i/3-1))*uS.xy,uS.zw*.5,uS.xy-uS.zw*.5));o=s/9.;}`;
const KINDS = { DWARF, SUN, ATYPE, BSUPER, GIANT, HYPER };
const turn = (m, a) => { const c = Math.cos(a), s = Math.sin(a), o = m.slice(); for (let i = 0; i < 3; i++) { const x = m[i * 3], y = m[i * 3 + 1]; o[i * 3] = c * x - s * y; o[i * 3 + 1] = s * x + c * y; } return o; };       // about the star's own pole
export class Star {
  constructor(pipe) {
    this.pipe = pipe;
    this.p = Object.fromEntries(Object.entries(KINDS).map(([k, fs]) => [k, new Program('star-' + k.toLowerCase(), RECT_VS, fs)]));
    this.s = new Program('glare', RECT_VS, SPRITE); this.r = new Program('star-ruin', RECT_VS, RUIN); this.b = new Program('bokeh', FULL_VS, BOKEH); this.m = new Program('bokeh-back', FULL_VS, BACK); this.l = new Program('dust-back', FULL_VS, LAY); this.e = new Program('eruption', RECT_VS, ERUPT); this.o = new Program('orbit-trace', TRACE, TRACEF); this.va = gl.createVertexArray();
  }
  draw(f, o, s) {
    const px = 1 / o.dist / f.pix;                     // apparent radius in pixels
    const fade = o.fade ?? 1; if (fade <= 0) return;
    const rot = s.spin ? turn(o.rot, s.spin * ((f.cam.T ?? f.t) - s.mid)) : o.rot, tide = o.tide || [0, 0, 0, 0], I = s.I * (o.gain ?? 1), big = Math.min(1, Math.max(0, (px - 6) / 60)), grow = s.grow ? Math.exp(Math.max(-1.2, Math.min(1.2, (s.at - f.t) * s.grow))) : 1;         // what was thrown off long ago spreads by the film's clock
    if (px > 0.7) {
      const r = f.rect(o.rel, 6 * (o.tide ? Math.min(o.tide[3], 6) : 1)); if (!r) return; blend.trans();
      this.p[s.kind].use({ ...f.rayU, uRect: r, uCam: o.cam, uNoise: f.noise, uCells: f.cells, uRot: rot, uTime: f.time, uI: I, uSeed: s.seed || 0, uFine: Math.min(1, Math.max(0, (px - 90) / 140)), uFlare: o.flare || 0, uFlN: o.flareN || 0, uBare: (s.bare ?? 1) * (s.wake ? Math.min(1, Math.max(0, (f.t - s.wake[0]) / (s.wake[1] - s.wake[0]))) : 1), uGrow: grow, uFade: fade, uTide: tide }); quad();
      const calm = .62; if (s.ruin && big * calm > 0 && this.pipe) { this.pipe.beginLayer(f.q.layer * .86); blend.off(); this.r.use({ ...f.rayU, uRect: r, uCam: o.cam, uNoise: f.noise, uRot: rot, uTime: f.time, uSeed: s.dust, uGrow: grow, uSteps: Math.round(4 + f.q.neb * .46), uK: I * s.ruin * big * fade * calm, uTide: tide, uDrain: o.drain || 0 }); quad(); const P = this.pipe, h = P.half, uS = [P.lw / h.w, P.lh / h.h, 1 / h.w, 1 / h.h]; if (!this.t || this.t.w !== h.w || this.t.h !== h.h) { if (this.t) free(this.t); this.t = target(h.w, h.h, 'rgba16f'); }
        bindTarget(this.t, P.lw, P.lh); this.l.use({ uTex: h, uS }); quad(); P.bindScene(); blend.trans(); this.l.use({ uTex: this.t, uS }); quad(); }      // twice through the box: once cancels the dither, the second time its remains on steep edges
      if (o.flare > .02 && big > 0 && s.kind !== 'SUN') { // a flare that outshines the whole star
        const n = o.flareN || 0, v = [.62 + .30 * Math.sin(n * 2.4), -.52 + .30 * Math.sin(n * 1.7), .42 + .30 * Math.sin(n * 3.1)], l = Math.hypot(...v), w = [0, 1, 2].map(i => (rot[i * 3] * v[0] + rot[i * 3 + 1] * v[1] + rot[i * 3 + 2] * v[2]) / l), up = -(w[0] * o.rel[0] + w[1] * o.rel[1] + w[2] * o.rel[2]) / o.dist;
        const see = Math.min(1, Math.max(0, up * 3 + .1)); this.glare(f, w.map((x, i) => x + o.rel[i]), { col: [1, .78, .62], k: 1.5 * o.flare ** 1.4 * see * fade * big, size: .75 * Math.min(1, px / 300), core: 700, halo: .55, spike: 1.6 });
      }
      if (s.rays && big > 0 && !o.tide) { const size = Math.min(1.7, s.rays[1] * px * f.pix / f.tY); this.glare(f, o.rel, { col: s.glowC, k: s.rays[0] * I * big * fade, size, core: 1e8, halo: 0, spike: 1, even: 1, hole: .55 * px * f.pix / f.tY / size }); }
    }
    if (px < 14) {
      const k = Math.min(1, (14 - px) / 10);
      this.glare(f, o.rel, { col: s.point || [1, 1, 1], k: k * fade * s.pointI * Math.min(1.6, 0.25 + px * .5), size: 0.035 + 0.012 * Math.min(px, 6), spike: s.spike || 0 });
    }
  }
  // focus: from the camera, P, Q: the axes of the orbit; any one unit of length
  trace(f, { focus, P, Q, a, e, M, span, width, col }) { blend.add(); gl.bindVertexArray(this.va); this.o.use({ ...f.rayU, uP: P, uQ: Q, uO: focus, uK: [a, e, M, span], uW: width, uCol: col }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 402); }
  // o: the Sun from f.obj, c: where the rope stands, e: from foot to foot, both of length 1 and at right angles
  eruption(f, o, { c, e, height, half, lean = [0, 0], k, age, bubble = [1, 0] }) {
    if (k <= .002) return; const m = c.map((x, i) => x * (1 + height * .5) + e[i] * lean[0] * height * .5 + o.rel[i]), R = bubble[1] > 0 ? Math.max(height * .95, bubble[0] * 1.25) : height * .95, r = f.rect(bubble[1] > 0 ? c.map((x, i) => x * (1 + bubble[0] * .52) + e[i] * lean[0] * bubble[0] + o.rel[i]) : m, R + .1); if (!r) return; blend.trans();
    this.e.use({ ...f.rayU, uRect: r, uCam: o.cam, uNoise: f.noise, uTime: f.time, uC: c, uE: e, uP: [height, half, ...lean], uQ: [k, age, ...bubble], uSteps: f.q.neb > 20 ? 7 : f.q.neb > 12 ? 5 : 3 }); quad();
  }
  // glare around a direction (world, unnormalised); size in NDC-height units
  glare(f, dir, { col, k, size, spike = 0, core = 900, halo = 1, hole = 0, even = 0 }) {
    const z = dir[0] * f.fwd[0] + dir[1] * f.fwd[1] + dir[2] * f.fwd[2]; if (z <= 0 || k <= 0) return;
    const x = (dir[0] * f.right[0] + dir[1] * f.right[1] + dir[2] * f.right[2]) / z / f.tX + f.rayU.uShift[0], y = (dir[0] * f.up[0] + dir[1] * f.up[1] + dir[2] * f.up[2]) / z / f.tY + f.rayU.uShift[1];
    const a = f.tX / f.tY, r = [Math.max(-1, x - size / a), Math.max(-1, y - size), Math.min(1, x + size / a), Math.min(1, y + size)];
    if (r[2] <= r[0] || r[3] <= r[1]) return; blend.add();
    this.s.use({ uRect: r, uC: [x, y], uAsp: [a, 1], uSize: size, uCol: [col[0] * k, col[1] * k, col[2] * k], uSpike: spike, uCore: core, uHalo: halo, uHole: hole, uEven: even }); quad();
  }
  // radius of the blur as a share of the picture's height; dim: how far the lens is stopped down for what comes next
  defocus(f, radius, dim = 1) {
    const P = this.pipe; if (!P || (radius <= 0 && dim >= 1)) return; const k = Math.min(1, radius * f.rh / 3), asp = f.rw / f.rh;
    if (k > 0) {
      const S = P.scene, A = P.levels[0], B = P.levels[1], w1 = Math.max(1, (P.rw + 1) >> 1), h1 = Math.max(1, (P.rh + 1) >> 1), w2 = Math.max(1, (w1 + 1) >> 1), h2 = Math.max(1, (h1 + 1) >> 1); blend.off();         // the first two levels of the bloom pyramid are free until the end of the frame
      bindTarget(A, w1, h1); P.down.use({ uTex: S, uS: [P.rw / S.w, P.rh / S.h, 1 / S.w, 1 / S.h], uFirst: 0 }); quad();
      bindTarget(B, w2, h2); P.down.use({ uTex: A, uS: [w1 / A.w, h1 / A.h, 1 / A.w, 1 / A.h], uFirst: 0 }); quad();
      bindTarget(A, w1, h1); this.b.use({ uTex: B, uS: [w2 / B.w, h2 / B.h, 1 / B.w, 1 / B.h], uR: [radius / asp, radius], uN: f.rh > 800 ? 36 : 18 }); quad();
      P.bindScene(); blend.trans(); this.m.use({ uTex: A, uS: [w1 / A.w, h1 / A.h, 1 / A.w, 1 / A.h], uMix: k, uDim: dim }); quad();
    } else { blend.trans(); this.m.use({ uTex: P.levels[0], uS: [1, 1, .001, .001], uMix: 0, uDim: dim }); quad(); }
  }
}
export const STARS = {
  proxima: { kind: 'DWARF', seed: .43, I: 1, spin: .045, mid: 127, point: [1, .30, .12], pointI: .98 },
  sun: { kind: 'SUN', I: 1.32, point: [1, .86, .62], pointI: 1.5 },
  sirius: { kind: 'ATYPE', seed: .11, I: 2.1, rays: [.80, 5.6], glowC: [.62, .80, 1], point: [.75, .86, 1], pointI: 9, spike: 1 },
  rigel: { kind: 'BSUPER', seed: .3, I: 1.75, rays: [.7, 4.6], glowC: [.40, .62, 1], wake: [184.5, 189], point: [.55, .72, 1], pointI: 5.2, spike: .6 },
  betelgeuse: { kind: 'GIANT', seed: .66, at: 217, grow: .030, I: 1.7, point: [1, .42, .18], pointI: 2.1 },
  vycma: { kind: 'HYPER', seed: .61, at: 243, grow: .035, I: 2.0, ruin: .85, dust: .86, point: [1, .24, .08], pointI: 1.25 },
};
// Sirius B: heavier than the Sun, no wider than Earth, and hot enough that its light has weight
export const WHITE_DWARF = { kind: 'ATYPE', seed: .7, I: 3.0, bare: .12, glowC: [.72, .85, 1], point: [.8, .88, 1], pointI: 34 };
