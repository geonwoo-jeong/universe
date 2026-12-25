// TRAPPIST-1: a red star hardly wider than Jupiter and seven rocky worlds the size of Earth, all closer to it than Mercury to the Sun. We ride along with the fourth, e:
// it always turns the same face to its star, so there lies an open sea under a standing storm, ringed by broken ice, and behind it a night that never ends.
import { Program, quad, blend } from '../gl.js';
import { V, smooth, mT } from '../math.js';
import { COMMON, RECT_VS, RAY, NOISE } from '../glsl.js';
import { Atlas, ROCK, mapScale } from './atlas.js';
import { ride, at, size, days, PLANETS, STAR_R, N } from './trappist_path.js';
// body frame: x to the star, z north. Heights in radii, relief drawn about four times too high
const HEIGHT = `
float cont,ang;
float ground(vec3 p){ang=acos(clamp(p.x,-1.,1.));vec3 w=vec3(gn(p*2.1),gn(p*2.1+11.),gn(p*2.1+23.)),w2=vec3(gn(p*7.),gn(p*7.+17.),gn(p*7.+29.));vec3 u=p+w*.16+w2*.030;
 float c=fbm(u*1.55+4.7,9)*1.45+.10*gn(p*1.1+31.)-.015;cont=smoothstep(-.012,.045,c);
 // old folded mountains along the edges of the land, plains between them, fjords cut by the ice
 float belt=smoothstep(-.20,.25,gn(p*2.6+w*.5+9.)),m=rid(u*5.2+2.,7),m2=rid(u*13.+w2*.5,6);
 float h=cont*(.0004+.0012*sat(c*4.)+(.18+belt)*.0135*pow(m,1.7)*smoothstep(-.01,.09,c)+.0030*m2*m2*(.35+belt)+.0011*fbm(p*70.,5));
 h-=cont*.0021*pow(sat(rid(u*8.3+31.,4)*1.25),6.)*smoothstep(.35,.9,ang);
 // away from the star the land is buried, only the peaks stand out
 float gl=smoothstep(1.05,1.55,ang+w.x*.25+w2.y*.10);h=mix(h,max(h*.86,.0021*cont+.0011*fbm(p*9.,5)*cont+h*.38),gl*cont);
 // the frozen sea: a rim of drifting floes, then a closed shelf with leads and pressure ridges
 float e=ang+w.y*.17+w2.x*.09+fbm(p*19.,4)*.09,cl=smoothstep(1.02,1.36,e);float ice=0.;
 if(cl>0.){vec3 a=vor(p*34.+w2*1.5),b=vor(p*83.+w2*2.),k=vor(p*190.);float fa=step(a.z,cl*1.5-.12)*smoothstep(.10,.20,a.y+cl*.10),fb=step(b.z,cl*1.35-.05)*smoothstep(.10,.22,b.y+cl*.14),fk=step(k.z,cl*1.2)*smoothstep(.12,.30,k.y+cl*.2);
  ice=max(fa,max(fb*.8,fk*.6))*smoothstep(.02,.22,cl);float shut=smoothstep(.72,1.,cl);float ld=min(smoothstep(.0,.055,abs(gn(p*11.+w*2.)+.35*gn(p*31.))),smoothstep(.0,.05,abs(gn(p*17.+w2+5.)+.3*gn(p*47.))));ice=max(ice,shut*mix(1.,ld,.93*smoothstep(1.75,1.0,e)));
  ice*=.00030+.00120*shut*pow(rid(p*21.+w2*1.4+w,5)*1.2,3.)+.00012*a.z;}
 return max(h,ice*(1.-cont));}
void main(){o=vec4(clamp(ground(here()),uLim.x,uLim.y),0.,0.,1.);}`;
const COLOUR = `
void main(){vec3 p=here();float h=ground(p),tx=uMap.z,hc=hs(vec2(0)).r;vec2 g=vec2(hs(vec2(1,0)).r-hs(vec2(-1,0)).r,hs(vec2(0,1)).r-hs(vec2(0,-1)).r)/(2.*tx);float sl=length(g),ao=0.;
 for(int i=0;i<18;i++){float a=float(i)*2.399963,r=1.5+18.*pow(float(i)/18.,1.4);ao+=max(hs(vec2(cos(a),sin(a))*r).r-hc,0.)/(r*tx);}ao=1./(1.+ao/18.*3.4);
 float n1=fbm(p*4.+1.,6),n2=fbm(p*17.,6),n3=fbm(p*63.,5);vec3 w=vec3(gn(p*2.1),gn(p*7.),gn(p*7.+17.));
 vec3 rock=mix(vec3(.060,.040,.036),vec3(.21,.125,.090),sat(.42+n1*1.7+n2*1.1));rock=mix(rock,vec3(.035,.028,.028),smoothstep(.18,.5,sl)*.8);rock*=1.+n3*.7;
 float cold=ang+w.y*.10+h*70.+n2*.35,snow=smoothstep(.92,1.28,cold)*(1.-.80*smoothstep(.28,.62,sl));vec3 white=mix(vec3(.50,.62,.74),vec3(.84,.87,.90),sat(.5+n1*1.3+n2))*(1.+n3*.25);vec3 land=mix(rock,white,snow);
 // sea ice: old floes white with snow, young ice grey and thin
 float thick=smoothstep(.00012,.00040,h);vec3 fl=mix(vec3(.16,.23,.29),white*.96,thick)*(1.+n3*.25);fl=mix(fl,vec3(.30,.48,.58),.55*smoothstep(.10,.40,n2+n1*.5)*smoothstep(1.0,1.5,ang));
 vec3 sea=vec3(.006,.022,.036)*(1.+n1*.6);vec3 c=mix(mix(sea,fl,smoothstep(.00004,.00012,h)),land,cont);o=vec4(pow(sat(c),vec3(1.)),ao);}`;
// light of a star at 2566 K, and what thin air makes of it: rose by day, blood red along the edge of the night
const LIGHT = `const vec3 LC=vec3(1.,.330,.115),DAY=vec3(.62,.245,.140),DUSK=vec3(1.,.125,.022);\n`;
const FS = ROCK + LIGHT + `uniform float uSnow;
vec3 swirl(vec3 p){float a=acos(clamp(dot(p,sun),-1.,1.)),k=2.7*exp(-a*1.7)+uTime*.012*exp(-a*1.2),c=cos(k),s=sin(k);return p*c+cross(sun,p)*s+sun*dot(sun,p)*(1.-c);}
// the standing storm under the star, the arms it throws out, and streets of cloud drawn on toward the night
float cloud(vec3 n){float a=acos(clamp(dot(n,sun),-1.,1.));vec3 p=swirl(n),q=p-sun*dot(p,sun)*.55;vec3 w=nzl(p*1.1+.17,1.1).rga-.5,w2=nzl(p*2.7+w*.7+.4,2.7).rga-.5;
 float b=nzl(p*1.9+w*.6+.71,1.9).r,c=nzl(q*4.3+w2*.55,4.3).a,d=nzl(q*10.3+w2*1.1+c*.12,10.3).a,e=nzl(q*25.+w2*2.2+d*.25-uTime*.003,25.).a,f=nzl(q*61.+w2*4.+e*.35,61.).a;
 float v=b*.44+c*.27+d*.15+e*.09+f*.05,core=smoothstep(.80,.10,a+(c-.5)*.5),out_=smoothstep(1.9,1.25,a),th=mix(.555,.405,core)+.05*(1.-out_)+.035*smoothstep(.45,.75,a)*smoothstep(1.2,.8,a);
 float s=smoothstep(th,th+.15,v);return s*(.55+.45*smoothstep(th+.06,th+.24,v+(e-.5)*.12))*out_;}
void main(){begin();vec3 col=vec3(0.);float A=0.,jit=ign(gl_FragCoord.xy),cg=dot(rd,sun);
 vec3 nS=normalize(ro+rd*(-bb-sqrt(max(1.-qq,0.))));vec2 uv=muv(nS),dx=dFdx(uv),dy=dFdy(uv);float lm=max(length(dx),length(dy));if(lm>.01){dx*=.01/lm;dy*=.01/lm;}
 vec2 hit=trace();
 if(hit.y>0.){vec3 p=ro+rd*hit.x;float r=length(p);vec3 n=p/r;float mu=max(dot(n,-rd),.03),ms=dot(n,sun);gW=pw/max(mu,.25);LOD=max(log2(gW/uMap.y)-.5,0.);
  vec3 t1,t2;vec2 g;slope(n,max(uMap.y,gW*.8),t1,t2,g);uv=muv(n);vec4 c=textureGrad(uCol,uv,dx,dy);vec3 alb=c.rgb;float hh=r-1.,sea=smoothstep(.00010,.00002,H(n));
  float fk=smoothstep(.0022,.0007,gW)*(1.-sea);if(fk>0.){float e=max(gW,3e-4),f=47.;float a0=nzl(n*f,f).r,a1=nzl((n+t1*e)*f,f).r,a2=nzl((n+t2*e)*f,f).r;g+=vec2(a1-a0,a2-a0)/e*.0012*fk;alb*=1.+((a0-.5)*.5+(nzl(n*151.,151.).b-.47)*.5)*fk;}
  vec3 B=normalize(n-t1*g.x-t2*g.y);
  float sh=shade(n,hh+2e-4,ms,uN+3,jit),pen=smoothstep(-.045,.060,ms),nl=max(dot(B,sun),0.)*pen*sh;
  // sunlight reddens on its long way through the air near the edge of the night
  vec3 sunC=LC*mix(vec3(1.,.42,.20),vec3(1.),smoothstep(-.02,.40,ms)),sky=mix(DUSK,DAY,smoothstep(0.,.4,ms))*.10*smoothstep(-.20,.45,ms);
  float cs=cloud(normalize(n+sun*.016)),ci=cloud(n);vec3 body=alb*(sunC*nl*(1.-.78*cs)+sky*c.a*2.)/PI;
  // the sea: a long path of broken red light toward the star
  if(sea>.001){vec3 h=normalize(sun-rd),m=n*mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6);float f0=.02+.98*pow(1.-mu,5.),rf=nzl(m*3.7+uTime*.002,3.7).a,w1=nzl(m*13.+uTime*.012,13.).a,w2=nzl(n.zxy*vec3(23.,21.,25.)+m*4.-uTime*.02,24.).b,nr=smoothstep(.012,.002,gW);
   float nh=max(dot(n,h),0.),s=pow(nh,mix(110.,330.,rf))*1.9+pow(nh,34.)*.10;s*=mix(1.,smoothstep(.30,.74,w1*.5+w2*.55)*1.9,nr*.75);
   body+=sea*(sunC*s*(.30+7.*f0)*pen*(1.-.85*cs)+mix(DUSK,DAY,sat(ms*2.))*.045*f0*smoothstep(-.15,.4,ms));}
  // clouds, lit from the side: thick heads throw their shade on the sheet behind
  if(ci>.003){float up=cloud(normalize(n+sun*.020));vec3 cc=(sunC*(.80+clamp((ci-up)*1.1,-.45,.55))*smoothstep(-.09,.75,ms+.10)+sky*1.4)*.78/PI;body=mix(body,cc,ci*.93);}
  // the night: ice in the light of the sister worlds
  body+=(1.-smoothstep(-.28,.06,ms))*vec3(1.,.62,.45)*(alb*.9+.02)*uSnow*(.25+.75*mu)*(1.-.5*ci);
  float tv=1.-exp(-.030/mu);vec3 hz=mix(DUSK,DAY,smoothstep(-.05,.38,ms))*(.17+.55*pow(sat(cg),6.))*smoothstep(-.20,.25,ms);body=body*(1.-tv*.7)+hz*tv;
  col=body*uE*hit.y;A=hit.y;}
 {float h=max(q1-1.,0.);if(bb<0.&&h<uShape.z){vec3 l=normalize(ro-bb*rd);float ms=dot(l,sun),li=smoothstep(-.34,.22,ms),fw=.8+5.5*pow(sat(cg),5.);float a=exp(-h/.0050),b=exp(-h/.0125);
   vec3 k=mix(DUSK,DAY,smoothstep(-.02,.35,ms));col+=(k*a*.060+mix(DUSK,vec3(.45,.20,.22),smoothstep(.0,.3,ms))*b*.034)*li*fw*uE*(1.-A);}}
 o=vec4(col,1.-A);}`;
// the six sisters: round rocks with their own faces. uLook: ice, darkness of the relief, air, seed
const SIS = COMMON + RAY + NOISE + LIGHT + `out vec4 o;uniform mat3 uM;uniform vec3 uSun,uA,uB,uAir;uniform vec4 uLook;uniform float uE,uNight;
float land(vec3 n){float s=uLook.w;vec4 a=nzl(n*.9+s,.9),b=nzl(n*2.3+a.rga*.3+s,2.3),c=nzl(n*6.1+s,6.1),d=nzl(n*15.+s,15.);float cr=smoothstep(.70,.92,nzl(n*1.5+s*2.,1.5).g)*.5+smoothstep(.72,.93,nzl(n*3.7+s,3.7).g)*.35+smoothstep(.74,.94,nzl(n*8.9+s,8.9).g)*.2;
 return mix(a.r*.3+b.r*.35+c.b*.25+d.b*.14-cr*.35,a.r*.45+b.a*.35+(1.-smoothstep(.0,.16,abs(c.a-.5)))*-.12+d.r*.12,uLook.x);}
void main(){vec3 rd=uM*ray(),ro=uM*uCam,L=uM*uSun;float b=dot(ro,rd);if(b>0.)discard;vec3 pc=ro-b*rd;float q=dot(pc,pc),q1=sqrt(q),pw=uPix*-b;float cov=sat((1.-q1)/pw+.5)*min(1.,1.6/pw),cg=dot(rd,L);vec3 col=vec3(0.);
 if(cov>0.){vec3 n=normalize(ro+rd*(-b-sqrt(max(1.-q,0.))));float mu=max(dot(n,-rd),.04),ms=dot(n,L);gW=pw/max(mu,.25);float h=land(n),e=max(gW*1.2,.012);vec3 t1=normalize(cross(n,vec3(.2,.1,1.))),t2=cross(n,t1);vec2 g=vec2(land(normalize(n+t1*e))-h,land(normalize(n+t2*e))-h)/e;vec3 B=normalize(n-(t1*g.x+t2*g.y)*uLook.y);
  float ice=uLook.x*smoothstep(.05,.55,.62-n.x*.55+(h-.5)*1.6);vec3 alb=mix(mix(uA,uB,smoothstep(.28,.72,h)),mix(vec3(.50,.60,.70),vec3(.86,.88,.90),smoothstep(.3,.7,h)),ice);
  vec3 s=LC*mix(vec3(1.,.5,.3),vec3(1.),smoothstep(0.,.35,ms));col=alb*(s*max(dot(B,L),0.)*smoothstep(-.05,.07,ms)+uNight*(1.-smoothstep(-.2,.1,ms)))/PI;float tv=(1.-exp(-.06/mu))*uLook.z;col=col*(1.-tv*.6)+uAir*tv*(.16+.5*pow(sat(cg),5.))*smoothstep(-.25,.3,ms);col*=uE*cov;}
 {float d=max(q1-1.,0.);col+=mix(DUSK,uAir,smoothstep(-.05,.35,dot(pc/q1,L)))*uLook.z*exp(-d/max(.011,pw*.5))*(.06+.30*pow(sat(cg),5.))*smoothstep(-.35,.25,dot(pc/q1,L))*uE*(1.-cov)*min(1.,.02/pw);}
 o=vec4(col,1.-cov);}`;
//             dark ground, pale ground, colour of the air, [ice, relief, air, seed]
const FACES = { b: [[.085, .070, .064], [.25, .19, .15], [.8, .3, .15], [0, .16, .10, .11]], c: [[.13, .10, .085], [.36, .27, .20], [.8, .3, .15], [0, .14, .15, .37]], d: [[.20, .13, .09], [.44, .31, .21], [.75, .36, .22], [.12, .08, 1, .53]], f: [[.10, .13, .17], [.42, .47, .50], [.60, .34, .28], [.80, .07, .9, .71]], g: [[.20, .24, .28], [.55, .58, .60], [.62, .36, .30], [1, .06, .6, .29]], h: [[.30, .27, .27], [.62, .56, .54], [.6, .35, .3], [1, .10, .15, .83]] };
const LOOK = { kind: 'DWARF', seed: .71, I: .95, point: [1, .30, .11], pointI: .95 };
export class Trappist {
  constructor(m) { this.m = m; this.map = new Atlas('trappist-e', HEIGHT, COLOUR, { at: [4, 84], half: 1.75, size: [2560, 2048], lohi: [0, .0125] }); this.p = new Program('trappist-e', RECT_VS, FS); this.q = new Program('trappist-sister', RECT_VS, SIS); }
  async init(pace) { await this.map.bake(pace, mapScale(this.m.pipe)); }
  async load(pace) { await this.map.load(pace); }
  draw(f, o, s) {
    const d = s.d, { C, P, w } = ride(d, o.cam), t = days(d), list = [], star = this.m.star, base = { ...f.rayU, uNoise: f.noise };
    { const dist = V.len(C) / STAR_R, a = t * .35, X = V.norm(V.cross([.3, 1, .2], N)), Y = V.cross(N, X), rot = mT([...V.add(V.mul(X, Math.cos(a)), V.mul(Y, Math.sin(a))), ...V.add(V.mul(Y, Math.cos(a)), V.mul(X, -Math.sin(a))), ...N]), cam = V.mul(C, 1 / STAR_R), px = 1 / dist / f.pix;
      list.push([V.len(C), () => { star.draw(f, { cam, rel: V.mul(cam, -1), dist, rot }, LOOK); star.glare(f, V.mul(C, -1), { col: [1, .27, .075], k: .55 * smooth(3, 40, px), size: 1.7, core: 700, halo: 1, spike: 0 }); }]); }
    for (const k in PLANETS) {
      const p = k === 'e' ? P : at(k, d), S = size(k, w), cam = V.mul(V.sub(C, p), 1 / S), dist = V.len(cam); if (dist < 1.02 || 1 / dist / f.pix < .12) continue;
      const sun = V.norm(V.mul(p, -1)), r = f.rect(V.mul(cam, -1), 1.07 + 2.5 * dist * f.pix), rot = [...sun, ...V.cross(N, sun), ...N]; if (!r) continue;
      const near = k === 'e' && 1 / dist / f.pix > 6;
      list.push([V.len(V.sub(C, p)), () => { blend.trans();
        if (near) this.p.use({ ...base, ...this.map.set(rot), uRect: r, uCam: cam, uSun: sun, uE: 7, uTime: 30 + t * 9, uN: f.q.neb >> 1, uShape: [-1e-5, .0126, .07, 0], uSnow: .0045 });
        else { const F = FACES[k === 'e' ? 'f' : k]; this.q.use({ ...base, uRect: r, uCam: cam, uSun: sun, uM: mT(rot), uA: F[0], uB: F[1], uAir: F[2], uLook: F[3], uE: 7, uNight: .004 }); } quad(); }]);
    }
    list.sort((a, b) => b[0] - a[0]); for (const [, fn] of list) fn();
  }
}
