// Pluto and Charon after New Horizons: the ice heart with its slowly turning cells, blocks of water ice at its shore, the dark whale on the equator, layers of blue haze.
import { Program, quad, blend } from '../gl.js';
import { V, clamp, smooth, lerp, mmul, mT, mvec, rotZ, DEG } from '../math.js';
import { RECT_VS } from '../glsl.js';
import { stop } from '../descent.js';
import { Atlas, ROCK, orient, tiltUp, viewDir, mapScale, dodge, leave } from './atlas.js';
const HEIGHT = `
const float KM=1.7/1188.;
const vec3 CRATER[6]=vec3[6](vec3(6.5,.5,3.),vec3(14.,.6,11.),vec3(31.,.75,23.),vec3(67.,.8,37.),vec3(140.,.8,53.),vec3(290.,.7,71.));      // cells per radius, density, seed
// broken blocks: x distance to the crack between two of them, y height of the tilted top
vec2 blocks(vec3 p){vec3 i=floor(p),f=p-i,bq=vec3(0),bh=vec3(0);float a=9.,b=9.;for(int k=0;k<UPTO(27);k++){vec3 c=vec3(k%3,(k/3)%3,k/9)-1.,h=hash33(i+c),q=c+h-f;float d=dot(q,q);if(d<a){b=a;a=d;bq=q;bh=h;}else if(d<b)b=d;}
 vec3 t=normalize(hash33(bh*91.)-.5);return vec2(sqrt(b)-sqrt(a),bh.x*.75+.25+dot(bq,t)*1.15);}
float plain,whale,lobe,hills;vec3 W1,W2;
// Sputnik Planitia: above 0 inside. Wide in the north, narrow in the south
float shore(vec3 p){vec3 c=ll(20.,176.),e=normalize(vec3(-c.y,c.x,0.)),n=cross(c,e),d=p-c;float x=dot(d,e),y=dot(d,n);x-=.03*sin(y*4.)+.04*y;float w=.265+.13*y-.42*max(y-.28,0.)-.10*max(-y-.18,0.);return (1.-length(vec2(x/w,(y-.02)/.455)))*.30+W1.x*.062+W2.x*.040+fbm(p*17.+3.,5)*.050;}
float ground(vec3 p){
 W1=vec3(gn(p*3.1),gn(p*3.1+11.),gn(p*3.1+23.));W2=vec3(gn(p*9.),gn(p*9.+17.),gn(p*9.+29.));vec3 u=p+W1*.05+W2*.016;float lat=asin(p.z)*57.2958,s=shore(p);
 plain=smoothstep(.0,.012,s);
 {vec3 c=ll(-2.,119.);vec3 e=normalize(vec3(-c.y,c.x,0.)),n=cross(c,e),d=p-c;float x=dot(d,e),y=dot(d,n)+W1.y*.06+W2.y*.035+gn(p*21.)*.018+gn(p*47.)*.010;float sz=.195*sqrt(max(1.-sq(x/.76),0.))*(1.+.30*sin(x*5.+1.))-.02;whale=dot(p,c)>0.?smoothstep(-.012,.022,sz-abs(y+.03*sin(x*4.))):0.;}      // Cthulhu, the whale
 {vec3 c=ll(13.,203.);float d=length((p-c)*vec3(1.,1.,1.05))/.43+W1.z*.22+W2.z*.16+fbm(p*21.,4)*.26;lobe=smoothstep(1.06,.70,d)*(1.-plain);}       // the eastern half of the heart: no plain, but uplands under the same bright frost
 float old=whale*.9+.45*(1.-whale)*smoothstep(.15,-.1,lobe),h=0.;
 float rr=rid(u*7.3,6);h+=fbm(p*4.7,8)*2.6+(rr-.4)*3.0;h+=(rid(p*21.+W2*.9,6)-.4)*2.0;h-=.9*pow(sat(rid(u*13.+20.,4)*1.15),5.);
 h+=1.4*exp(-sq((s+.045)/.045));                                                                       // the worn rim of the basin
 float dn=mix(.34,.95,old)*(1.-lobe*.85);for(int j=0;j<UPTO(6);j++)h+=craters(j==0?p+W2*.004:p,CRATER[j].x,dn*CRATER[j].y,CRATER[j].z,1188.3,KM,6.).x/KM*.85;
 {float d=length(u-ll(46.,134.))/.115;h-=1.6*smoothstep(1.,.7,d);h+=.9*exp(-sq((d-1.08)/.14));}       // Burney
 {float d=length(p-ll(12.,139.))/.038;h+=d<1.?-2.6*(1.-d*d*d)+.9*exp(-d*d*30.):1.0*pow(d,-4.);}        // Elliot
 // long rifts, broken open as the plain sank
 for(int i=0;i<UPTO(5);i++){float k=float(i);vec3 a=ll(16.-k*7.5,118.+k*5.),b=ll(4.-k*9.,163.-k*2.);float d=seg(p+W1*.012+W2*.004,a,b);h-=2.4*smoothstep(.0095,.003,d)*smoothstep(-.3,.2,gn(p*11.+k*5.)+.2);h+=.4*exp(-sq((d-.012)/.004));}
 {float m=smoothstep(.10,.03,abs(dot(p,normalize(cross(ll(62.,155.),ll(-28.,158.)))+vec3(0.))+W2.x*.02))*(1.-plain)*(1.-smoothstep(.72,.9,p.z));h-=m*1.5*pow(sat(rid(vec3(p.xy*30.,p.z*9.)+W2*.6,3)*1.2),4.);}
 // the frosted north, cut by wide old valleys
 float nth=smoothstep(.55,.80,p.z+W1.y*.12);h-=nth*2.0*pow(sat(rid(u*5.1+40.,3)*1.18),6.);
 // knife ridges of methane ice in the east
 {vec3 q=(p-ll(14.,226.));float m=smoothstep(.36,.18,length(q)+W1.x*.12);hills=m;vec3 e=normalize(ll(0.,316.)+vec3(0,0,.25));h+=m*(1.4*(1.-abs(gn(vec3(dot(p,e)*105.,p.z*17.,dot(p,ll(0.,226.))*17.)+W2*2.))*2.4)-.3);}
 {float d=length(p-ll(-21.5,173.))/.068;h+=4.2*exp(-d*d*1.8)*(1.+.25*gn(p*60.))-5.5*smoothstep(.36,.12,d);d=length(p-ll(-34.,177.))/.09;h+=4.6*exp(-d*d*1.8)*(1.+.25*gn(p*50.))-6.*smoothstep(.34,.1,d);}      // Wright and Piccard, volcanoes of ice
 h=mix(h,h*.32+1.0,lobe);h+=lobe*(-.50*smoothstep(.55,.12,vor(p*88.+W2*3.+W1*4.).x)*smoothstep(-.25,.30,gn(p*10.+5.))+.9*fbm(p*26.,6));
 // the sea of nitrogen ice: flat, a net of cells where warm ice wells up, pitted in the south
 {vec3 q=p*31.+W2*1.3+W1*1.2;vec3 c=vor(q);float net=smoothstep(.0,.085,c.y),far=smoothstep(.36,.20,abs(dot(p-ll(27.,174.),ll(90.,0.)))+W1.y*.10+.6*max(-s+.02,0.)),v=-2.9+.10*fbm(p*17.,4);
  v+=far*(.11*smoothstep(.02,.45,c.y)-.13*(1.-net))*(.55+.6*c.z);v-=(1.-far*.85)*.26*smoothstep(.50,.12,vor(p*vec3(125.,125.,160.)+W2*3.).x)*smoothstep(-.2,.25,gn(p*8.+3.)+.12);h=mix(h,v,plain);
  // bergs of water ice, jammed along the western shore, a few adrift
  vec3 cc=ll(20.,176.);float west=smoothstep(.05,-.16,dot(p-cc,normalize(vec3(-cc.y,cc.x,0.)))-.10*smoothstep(-.05,-.40,p.z-cc.z)+W1.z*.05),band=smoothstep(-.036,-.006,s+gn(p*21.)*.016)*smoothstep(.060,.010,s+gn(p*15.)*.036)*west*smoothstep(-.42,-.1,gn(p*7.+13.)+.12);
  vec2 b=blocks(p*47.+W2*1.6),b2=blocks(p*97.+W2*2.2);float drift=west*plain*smoothstep(.13,.03,s)*smoothstep(.80,.97,hash13(floor(p*97.+W2*2.2)));
  float pk=band*smoothstep(-.30,.30,gn(p*19.+7.)+gn(p*6.)*.8);float bh=max(pk*3.6*smoothstep(.02,.24,b.x)*max(b.y,0.),max(band*1.9,drift*1.5)*smoothstep(.03,.28,b2.x)*max(b2.y,0.));h=mix(h,max(h,-2.7),band)+bh+bh*.35*gn(p*130.);plain*=1.-smoothstep(.35,.9,bh);hills=max(hills*.5,smoothstep(.3,1.2,bh));}
 h+=fbm(p*170.,4)*.30*(1.-plain*.93);return h*KM;}
void main(){o=vec4(clamp(ground(here()),uLim.x,uLim.y),0.,0.,1.);}`;
const COLOUR = `
void main(){vec3 p=here();float h=ground(p),z=h/KM,tx=uMap.z;float hc=hs(vec2(0)).r;vec2 g=vec2(hs(vec2(1,0)).r-hs(vec2(-1,0)).r,hs(vec2(0,1)).r-hs(vec2(0,-1)).r)/(2.*tx);float sl=length(g);
 float ao=0.,cv=0.;for(int i=0;i<24;i++){float a=float(i)*2.399963,r=1.5+20.*pow(float(i)/24.,1.4);float d=hs(vec2(cos(a),sin(a))*r).r-hc;ao+=max(d,0.)/(r*tx);cv+=d/(r*tx);}ao=1./(1.+ao/24.*3.4);cv/=24.;
 float n1=fbm(p*3.7+W1*.5,6),n2=fbm(p*15.+W1*2.,6),n3=fbm(p*60.,5),lat=asin(p.z)*57.2958;
 vec3 tan1=mix(vec3(.200,.118,.070),vec3(.470,.345,.230),sat(.48+n1*1.9+n2*1.3+n3*.5)),c=tan1;
 float yel=smoothstep(.45,.85,p.z+W1.y*.15+n2*.15);c=mix(c,mix(vec3(.37,.265,.155),vec3(.56,.465,.33),sat(.5+n2*1.8+n1)),yel);
 float eq=smoothstep(.42,.05,abs(p.z+.06+W1.x*.10))*(1.-lobe);c=mix(c,c*vec3(.70,.58,.50),eq*sat(.55+n1*2.));
 vec3 bark=mix(vec3(.060,.026,.017),vec3(.150,.066,.040),sat(.45+n2*1.5+n3*.9));c=mix(c,bark,whale);
 for(int i=0;i<4;i++){float k=float(i);vec3 m=ll(-14.+k*5.*(k-1.4),207.+k*27.);float d=length((p-m)*vec3(1.,1.,1.5))/(.13+.02*k)+W1.y*.5+n2*.9;c=mix(c,bark*1.25,smoothstep(1.,.62,d)*.92);}      // the dark beads east of the heart
 c=mix(c,mix(vec3(.60,.49,.36),vec3(.86,.77,.63),sat(.60+n2*1.5+n3*.7)),lobe*.95);
 c*=1.+n3*.45+n2*.25;
 // snow of methane on the crests, tar in the hollows
 float crest=smoothstep(.02,.22,-cv);c=mix(c,vec3(.74,.67,.57),crest*mix(.30,.62*smoothstep(1.2,3.2,z),whale));c*=clamp(1.-cv*1.1,.70,1.22);
 c=mix(c,c*vec3(.80,.70,.62),smoothstep(.35,.9,sl)*.5);
 c=mix(c,mix(vec3(.73,.63,.49),vec3(.93,.86,.74),sat(.62+n2*1.3+n3*.6+W2.y*.4))*clamp(1.-cv*.45,.84,1.12),lobe*.86);           // frost lies over ridge and hollow alike
 // nitrogen ice: cream, pale blue-white where it is fresh, grey-brown in the seams between the cells
 {vec3 q=p*31.+W2*1.3+W1*1.2;vec3 k=vor(q);float s=shore(p),far=smoothstep(.36,.20,abs(dot(p-ll(27.,174.),ll(90.,0.)))+W1.y*.10+.6*max(-s+.02,0.));vec3 ice=mix(vec3(.74,.62,.47),vec3(.90,.83,.71),sat(.5+gn(p*5.)*1.1+n2*.7+(k.z-.5)*.35*far));{float ln=smoothstep(-.32,.22,gn(p*8.+2.)+gn(p*19.)*.6);ice*=1.-(.10+.34*k.z)*ln*far*exp(-sq(k.y/.045))-.13*far*exp(-sq(k.y/.22));ice*=1.+.07*far*smoothstep(.5,.0,k.x);}ice=mix(ice,ice*vec3(.72,.62,.53),smoothstep(.12,.42,gn(p*4.3+17.)+n2*.7)*.55);ice=mix(ice,ice*vec3(.80,.72,.64),smoothstep(.05,.0,s)*.6);c=mix(c,ice*(1.+n3*.10),plain);}
 c=mix(c,mix(vec3(.40,.31,.24),vec3(.62,.55,.47),sat(.5+n3*2.)),hills*smoothstep(.0,.05,shore(p)+.045)*.8*(1.-whale));
 o=vec4(sat(c),ao);}`;
const FS = ROCK + `uniform float uHaze,uSpin,uSeed;
float layers(float h,vec3 l){float w=nzl(l*.35+.2,.35).r*.020;float x=h+w;return .60*sin(x*690.)+.45*sin(x*431.+1.7)+.35*sin(x*1130.+.6);}
void main(){begin();vec3 col=vec3(0.);float A=0.,jit=ign(gl_FragCoord.xy);
 vec3 nS=normalize(ro+rd*(-bb-sqrt(max(1.-qq,0.))));vec2 uv=muv(nS),dx=dFdx(uv),dy=dFdy(uv);float lm=max(length(dx),length(dy));if(lm>.01){dx*=.01/lm;dy*=.01/lm;}
 vec2 hit=trace();float cg=dot(rd,sun),ph=.09+1.25*pow(sat(.5+.5*cg),7.)+2.6*pow(sat(.5+.5*cg),46.);const vec3 BL=vec3(.30,.52,1.);
 if(hit.y>0.){vec3 p=ro+rd*hit.x;float r=length(p);vec3 n=p/r;float mu=max(dot(n,-rd),.03),ms=dot(n,sun);gW=pw/max(mu,.25);LOD=max(log2(gW/uMap.y)-.5,0.);
  vec3 t1,t2;vec2 g;slope(n,max(uMap.y,gW*.8),t1,t2,g);uv=muv(n);vec4 c=textureGrad(uCol,uv,dx,dy);vec3 alb=c.rgb;
  float fk=smoothstep(.0026,.0008,gW)*(1.-.8*smoothstep(.50,.72,alb.g));if(fk>0.){float e=max(gW,3e-4),f=53.;float a0=nzl(n*f,f).r,a1=nzl((n+t1*e)*f,f).r,a2=nzl((n+t2*e)*f,f).r,b0=nzl(n*151.+a0*.3,151.).b;g+=vec2(a1-a0,a2-a0)/e*.0019*fk;alb*=1.+((a0-.5)*.6+(b0-.47)*.6)*fk;}
  vec3 B=normalize(n-t1*g.x-t2*g.y);float sh=shade(n,r-1.+3e-4,ms,uN+6,jit),m0=max(dot(B,sun),0.),l=mix(m0,m0/(m0+mu)*1.35,.55)*smoothstep(-.09,.03,ms)*sh;
  col=alb*(vec3(1.,.97,.92)*l+BL*uHaze*.030*c.a*smoothstep(-.30,.25,ms)+.0016*c.a)*uE/PI;
  if(uHaze>0.){float tv=uHaze*.020/(mu+.085),lit=smoothstep(-.34,.10,ms);col+=BL*tv*lit*ph*uE*.62;}
  col*=hit.y;A=hit.y;}
 // haze: twenty thin sheets of it, blue against the light
 if(uHaze>0.&&A<1.&&bb<0.){float h=max(q1-1.,0.);if(h<uShape.z){const float Hs=.036;vec3 T=ro-bb*rd,l=T/max(q1,1e-3);float s=sqrt((1.+h)*Hs),lit=0.;
   for(int i=-2;i<3;i++){float x=float(i);vec3 P=T+rd*s*x*1.1;float a=dot(P,sun),d=length(P-sun*a);lit+=(a>0.?1.:smoothstep(.985,1.03,d))*exp(-x*x*.6);}lit/=2.28;
   float lk=smoothstep(.0045,.0012,pw)*smoothstep(uShape.z*.95,.03,h),rho=exp(-h/Hs)*(1.+.34*lk*layers(h,l));rho*=1.-.0*h;float low=exp(-h/.0085);
   col+=mix(BL,vec3(.62,.74,1.),low*.6)*(rho*.32+low*.24)*lit*ph*uE*uHaze*smoothstep(uShape.z,uShape.z*.6,h)*(1.-A);}}
 o=vec4(col,1.-A);}`;
// Charon: grey water ice, a torn belt of canyons, and a pole stained red by gas that escaped from Pluto
const C_H = `
const float KM=1.6/606.;const vec3 CRATER[5]=vec3[5](vec3(4.,.7,3.),vec3(9.,.8,13.),vec3(21.,.85,29.),vec3(47.,.9,41.),vec3(100.,.9,59.));float vulcan,mord,belt;
float ground(vec3 p){vec3 w=vec3(gn(p*3.),gn(p*3.+9.),gn(p*3.+21.));float y=p.z+w.x*.10+.10*p.y;vulcan=smoothstep(.02,-.14,y);belt=exp(-sq((y-.02)/.12));mord=smoothstep(.62,.20,length(p-vec3(0,0,1.))+w.y*.16+gn(p*9.)*.07);
 float o1=1.-.7*vulcan,h=fbm(p*4.,7)*2.6*o1+(rid(p*6.+w,5)-.4)*2.2*o1;for(int j=0;j<UPTO(5);j++)h+=craters(p,CRATER[j].x,CRATER[j].y*(j<4?o1:1.),CRATER[j].z,606.,KM,8.).x/KM*.75;
 float a=abs(y-.03+gn(p*7.)*.05);h-=belt*4.5*smoothstep(.055,.012,a)*smoothstep(-.35,.1,gn(p*3.7+5.)+.1);h-=belt*2.4*pow(sat(rid(vec3(p.xy*5.,p.z*17.)+w,3)*1.2),4.);h-=1.5*mord*smoothstep(.25,.1,length(p-vec3(0,0,1.)));h=mix(h,h*.6-1.2,vulcan);return (h+fbm(p*80.,4)*.4)*KM;}
void main(){o=vec4(clamp(ground(here()),uLim.x,uLim.y),0.,0.,1.);}`;
const C_C = `
void main(){vec3 p=here();float h=ground(p),tx=uMap.z,hc=hs(vec2(0)).r;float ao=0.,cv=0.;for(int i=0;i<20;i++){float a=float(i)*2.399963,r=1.5+14.*pow(float(i)/20.,1.4);float d=hs(vec2(cos(a),sin(a))*r).r-hc;ao+=max(d,0.)/(r*tx);cv+=d/(r*tx);}ao=1./(1.+ao/20.*3.);cv/=20.;
 float n1=fbm(p*4.,5),n2=fbm(p*17.,5);vec3 c=mix(vec3(.235,.225,.215),vec3(.40,.385,.365),sat(.5+n1*1.3+n2*.9));c=mix(c,vec3(.30,.285,.27)*(1.+n2*.6),vulcan*.6);c=mix(c,vec3(.215,.088,.052)*(1.+n2*.9),mord*.90);
 vec3 r=craters(p,9.,.8,13.,606.,KM,8.)+craters(p,21.,.8,29.,606.,KM,8.);c=mix(c,vec3(.60,.59,.57),sat(r.y)*.45*(1.-mord*.6));c*=clamp(1.-cv*1.2,.7,1.3);o=vec4(sat(c),ao);}`;
export class Pluto {
  constructor(m) {
    this.m = m; this.map = new Atlas('pluto', HEIGHT, COLOUR, { at: [14, 186], half: 1.75, size: [3072, 2048], lohi: [-.0085, .0125] });
    this.moon = new Atlas('charon', C_H, C_C, { at: [28, 0], half: 1.85, size: [1024, 1024], lohi: [-.020, .016] }); this.p = new Program('pluto', RECT_VS, FS);
  }
  async init(pace) { const k = mapScale(this.m.pipe); await this.map.bake(pace, k); await this.moon.bake(pace, k); }
  async load(pace) { await Promise.all([this.map.load(pace), this.moon.load(pace)]); }
  draw(f, o, s) {
    const x = s.x, cam = dodge(leave('pluto', o.cam, s.d), f.fwd, 1.5, 2.4), az = stop('pluto').az[1] - 4, el = 9, rot = mmul(orient(viewDir(az, el), tiltUp(az, el, -16), 12, 201), rotZ(x * 1.5 * DEG));
    const U = { ...f.rayU, uNoise: f.noise, uSun: s.sun, uE: 10, uN: f.q.neb >> 1 };
    const put = () => { const r = f.rect(V.mul(cam, -1), 1.25); if (r) { blend.trans(); this.p.use({ ...U, ...this.map.set(rot), uRect: r, uCam: cam, uShape: [-.0086, .0126, .24, 0], uHaze: 1 }); quad(); } };
    // Charon, tied to Pluto, always the same side turned to it
    const N = V.norm(mvec(rot, [0, 0, 1])), A = V.norm(V.mad(viewDir(az, el), N, -V.dot(viewDir(az, el), N))), B = V.cross(N, A), th = (181 + x * 5) * DEG, P = V.mul(V.add(V.mul(A, Math.cos(th)), V.mul(B, Math.sin(th))), 12.5), k = 606 / 1188.3, c2 = V.mul(V.sub(cam, P), 1 / k);
    const moon = () => { const r = f.rect(V.mul(c2, -1), 1.03); if (!r) return; const back = V.norm(V.mul(P, -1)); blend.trans(); this.p.use({ ...U, ...this.moon.set(orient(back, N, 0, 0)), uRect: r, uCam: c2, uShape: [-.0201, .0161, .02, 0], uHaze: 0 }); quad(); };
    if (V.len(V.sub(cam, P)) > V.len(cam)) { moon(); put(); } else { put(); moon(); }
  }
}
