// After the last light, the first. For 380,000 years the young universe is a glowing fog in which sound runs round every
// dense place; then it cools, clears and goes dark, and what remains is the pattern we see as the microwave background.
import { Program, quad, blend } from '../gl.js';
import { COMMON, RECT_VS, RAY, NOISE } from '../glsl.js';
export const CLEAR = 4.1, GONE = 5.8, SPARK = 6.35;                                                  // seconds after the first instant: the fog begins to clear, has cleared; the first star
const FS = COMMON + RAY + NOISE + `out vec4 o;uniform sampler2D uMap;uniform mat3 uGal,uBase;uniform float uA,uTime,uAsp;
vec3 heat(float t){vec3 c=mix(vec3(1.35,1.65,2.5),vec3(2.3,1.45,.55),smoothstep(0.,.20,t));c=mix(c,vec3(2.0,.62,.075),smoothstep(.16,.48,t));return mix(c,vec3(1.0,.115,.014),smoothstep(.46,.95,t));}
void main(){vec3 rd=ray(),l=rd*uBase;float a=uA,tt=smoothstep(.45,2.4,a)*.27+.33*smoothstep(1.6,4.0,a)+.40*smoothstep(3.6,5.4,a);
 vec2 s=(vNdc-uShift)*vec2(uAsp,1.);float r=length(s);
 // everything rushes apart: four sheets of turbulence, each growing until it fades and is born again small
 float d=0.,fine=0.;gW=uPix;vec4 w0=nzl(l*2.1+vec3(0.,0.,a*.05),2.1);
 for(int k=0;k<4;k++){float ph=fract(a*.13+float(k)*.25),f=15.*exp2(-ph*2.7),w=sin(PI*ph);w*=w;vec3 p=l*f*.32+float(k)*vec3(.37,.19,.53)+(w0.rga-.5)*.45;vec4 n=nzl(p,f*.32),m=nzl(p*3.1+n.arg*.22,f);d+=w*((n.r-.5)*1.7+(n.a-.5)*.7+(m.a-.5)*.55+(m.b-.42)*.22);fine+=w*(m.a-.5);}
 // sound: rings leaving every dense place, meeting and passing through each other
 float W=0.,C=0.;for(int i=0;i<26;i++){float fi=float(i);vec3 h=hash33(vec3(fi*3.7+.5,fi*1.3,7.1));vec3 c=normalize(vec3((h.x-.5)*1.9,(h.y-.5)*1.15,1.));float t0=.55+fi*.115+h.z*.35,y=a-t0;if(y<0.)continue;
  float R=.235*(1.-exp(-y*.62)),q=length(l-c),x=q-R,wd=.0085+.016*exp(-y*.8);x+=(w0.r-.5)*.022;float amp=smoothstep(0.,.25,y)*exp(-y*.16)*(.6+.8*h.x);W+=amp*(exp(-sq(x/wd))-.55*exp(-sq((x+wd*2.6)/(wd*1.7)))+.30*exp(-sq((x+wd*6.5)/(wd*1.8))));C+=amp*exp(-sq(q/.020))*.8;}
 float depth=1.06-.10*smoothstep(.1,1.5,r),plasma=(.70+d*.26+W*.40+C*.45)*depth;      // the same everywhere, but for the sound: the light comes from every side
 // the fog freezes into the oldest picture there is
 vec3 g=uGal*rd;vec2 uv=vec2(fract(atan(g.y,g.x)/(2.*PI)),acos(clamp(g.z,-1.,1.))/PI);float m=textureLod(uMap,uv,log2(max(uPix*float(textureSize(uMap,0).y)/PI,1.))).r+(nzl(g*13.,13.).r-.5)*.30;
 float fz=smoothstep(3.0,4.5,a);plasma=mix(.86,plasma,smoothstep(.55,1.9,a)*.8+.2);float L=mix(plasma,(.16+1.05*smoothstep(.20,.88,m)+W*.22+d*.10)*mix(1.,depth,.5),fz);L=max(L,.02);
 float out1=smoothstep(${GONE.toFixed(1)},${CLEAR.toFixed(1)},a);
 float E=(.075+1.0*pow(L,2.5))*mix(5.5,1.,smoothstep(.55,1.9,a))*mix(1.,1.25,smoothstep(3.1,4.4,a));E/=1.+.22*E;vec3 c=heat(clamp(tt+mix(.12+.68*smoothstep(1.0,2.6,a),.42,fz)*(.72-L),.10*smoothstep(.35,1.3,a),1.))*E*mix(1.55,1.,fz);
 // the first instant: no point and no centre. Light rises everywhere at once
 float up=smoothstep(0.,.75,a);c=mix(mix(vec3(1.,.42,.13),vec3(1.,.90,.74),smoothstep(.15,.8,a))*(1.7+.5*d),c,smoothstep(.35,1.7,a))*up*up;
 float thin=smoothstep(0.,1.,out1*1.35-.35*smoothstep(.25,.8,m));o=vec4(c*mix(.55,1.,out1)*sat(out1*1.6),thin);}`;
export class Dawn {
  constructor() { this.p = new Program('first-light', RECT_VS, FS); }
  // a: seconds since the first instant; base: the view at that moment, so the fire belongs to the sky and not to the screen
  draw(f, a, map, gal, base) { if (a < 0 || a >= GONE) return; blend.over(); this.p.use({ ...f.rayU, uRect: [-1, -1, 1, 1], uNoise: f.noise, uMap: map, uGal: gal, uBase: base, uA: a, uTime: f.time, uAsp: f.tX / f.tY }); quad(); }
}
