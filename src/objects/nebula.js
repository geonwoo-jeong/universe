// The Orion Nebula. Hubble's 2006 mosaic, star-subtracted, is wrapped onto a relief of the
// blister cavity and wrapped in a glowing haze; the subtracted stars return as real 3D points.
import { gl, Program, quad, blend, vao } from '../gl.js';
import { COMMON, RECT_VS, RAY, NOISE } from '../glsl.js';
import { mvec } from '../math.js';
const FS = COMMON + RAY + NOISE + `out vec4 o;uniform sampler2D uCol,uDep;uniform float uTime,uI,uFade;uniform int uSteps;uniform mat3 uRot;
const float ZS=.95;
vec2 uvOf(vec3 p){return vec2(p.x,-p.y)*.5+.5;}
float relief(vec2 uv){return (textureLod(uDep,uv,0.).r*1.2-.5)*ZS;}
void main(){vec3 rd=uRot*ray(),ro=uRot*uCam;
 float z0=.55,z1=-.55;float t0=(z0-ro.z)/rd.z,t1=(z1-ro.z)/rd.z;if(rd.z>-.05){o=vec4(0,0,0,1);return;}t0=max(t0,0.);if(t1<=t0){o=vec4(0,0,0,1);return;}
 int N=uSteps;float dt=(t1-t0)/float(N),j=.5+(ign(gl_FragCoord.xy)-.5)*.45;float t=t0,hit=t1,pt=t0;vec3 haze=vec3(0.);bool got=false;
 for(int i=0;i<N;i++){t=t0+(float(i)+j)*dt;vec3 p=ro+rd*t;vec2 uv=uvOf(p);float h=p.z-relief(uv);
  if(h<0.){hit=t;got=true;break;}
  vec2 e=min(uv,1.-uv);float in1=smoothstep(-.02,.16,min(e.x,e.y));
  if(in1>0.){vec4 n=nzl(p*.8+vec3(uTime*.0006,0,-uTime*.0004),0.);vec3 c=textureLod(uCol,uv,4.5).rgb;haze+=c*exp(-h*7.5)*in1*(.25+1.5*sq(n.b))*dt;}
  pt=t;}
 if(got){float a=pt,b=hit;for(int i=0;i<5;i++){float m=.5*(a+b);vec3 p=ro+rd*m;if(p.z<relief(uvOf(p)))b=m;else a=m;}hit=b;}
 vec3 p=ro+rd*hit;vec2 uv=uvOf(p);
 vec2 w=vec2(nzl(vec3(uv*.55,.2),0.).r,nzl(vec3(uv*.55,.7),0.).a)-.5;vec2 q=(uv-vec2(.49,.47))*vec2(2.05,2.10)+w*.85;
 float m=smoothstep(1.02,.50,length(q))*smoothstep(0.,.07,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
 vec2 gx=dFdx(uv),gy=dFdy(uv);float gl=max(length(gx),length(gy));if(gl>.01){gx*=.01/gl;gy*=.01/gl;}
 gW=max(length(gx),length(gy));vec3 c=textureGrad(uCol,uv,gx,gy).rgb;
 // sub-texel filaments when the camera is close to the wall
 float cl=smoothstep(.0011,.0003,gl);float n=nzl(vec3(uv*7.,p.z*2.+.3),7.).b*.6+nzl(vec3(uv*19.,.6),19.).b*.4;c*=1.+(n-.48)*.75*cl;
 {float l0=dot(textureLod(uCol,uv,4.6).rgb,vec3(.3,.55,.15)),l1=dot(c,vec3(.3,.55,.15));c*=pow(clamp((l1+.02)/(l0+.02),.25,3.),.75*cl);              // local contrast, so wisps survive a close look
  float tr=dot(uv-vec2(.505,.455),uv-vec2(.505,.455));c*=mix(vec3(1.),vec3(.62,.60,.64)+vec3(1.10,1.28,1.42)*exp(-tr*46.),cl);}                       // lit from the Trapezium
 c=pow(c,vec3(1.10));c=mix(vec3(dot(c,vec3(.3,.55,.15))),c,.96);
 vec3 col=(c*2.1*m+haze*2.1*smoothstep(1.2,.6,length(q)))*uI;
 // The camera backs out of the nebula: its light rises evenly over the whole view, and the gas it has just flown through comes in from behind the lens, sheet after sheet, blurred at first,
 // and shrinks towards the middle at the pace of the flight. Each sheet stands still in space; some shine, some are dust.
 float fd=smoothstep(.24,.78,uFade);col*=fd;float T=1.-fd*sat(m*.97);
 float near=smoothstep(.22,.50,uFade)*smoothstep(.95,.74,uFade);
 if(near>0.&&ro.z>.2){float k0=floor(log(ro.z/.20)/.17);vec2 ax=ro.xy/ro.z;for(int i=6;i>=0;i--){float k=k0-float(i),z=.20*exp(.17*k),t=(z-ro.z)/rd.z,h=1.-z/ro.z;if(t<=0.)continue;vec3 q=ro+rd*t;vec2 g=q.xy/z;
  float a=smoothstep(.02,.34,h)*smoothstep(.70,.42,h);gW=(uPix*ro.z/z+.030*exp(-h*9.))*.7;vec4 w=nzl(vec3(g*.42+k*vec2(.37,.61),k*.231),.42),x=nzl(vec3(g*1.5+w.ra*.55,k*.317+.2),1.5),y=nzl(vec3(g*4.6+x.ra*.40,k*.411),4.6);
  float d=smoothstep(.53,.80,w.r*.46+x.b*.40+y.b*.24),s=(1.-exp(-d*2.4))*a*near,glow=fract(k*.618)>.5?1.:.12;vec3 e=textureLod(uCol,clamp(uvOf(q),.12,.88),5.).rgb;e=mix(e,vec3(.62,.16,.34),.16);
  float lit=.25+1.5*sat((x.r-.5)*2.4+(y.a-.5)*1.6+.35);col=col*(1.-s*vec3(.50,.62,.70))+e*e*s*lit*1.15*glow*uI;T*=1.-s*.75;}}
 o=vec4(col,T);}`;
const SVS = COMMON + `layout(location=0) in vec4 aP;layout(location=1) in vec4 aC;uniform vec3 uRight,uUp,uFwd,uCam;uniform vec2 uShift;uniform float uPx,uK,uTime;out vec3 vC;out float vR;
void main(){vec3 d=aP.xyz-uCam;float z=dot(d,uFwd);vec2 n=vec2(dot(d,uRight)/dot(uRight,uRight),dot(d,uUp)/dot(uUp,uUp))/z+uShift;
 gl_Position=z>.01?vec4(n,0,1):vec4(9,9,9,1);float tw=1.+.10*sin(uTime*(1.+aC.a*3.)+aC.a*40.);float L=aP.w*tw/(z*z)*uK;float s=(1.5+min(sqrt(L)*2.6,20.))*uPx;gl_PointSize=s*2.;vR=s;
 vC=mix(vec3(1.),aC.rgb,.75)*min(L*2.6,9.);}`;
const SFS = `in vec3 vC;in float vR;out vec4 o;void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.)discard;float e=1.-r;float px=r*vR*vR;
 float c=exp(-px*.55)*1.3+.045*e*e/(px*.10+.16);
 float sp=(exp(-abs(p.x)*vR*1.1)+exp(-abs(p.y)*vR*1.1))*e*e*e*.10*step(6.,vR);o=vec4(vC*(c+sp),1.);}`;
export class Nebula {
  constructor() { this.p = new Program('nebula', RECT_VS, FS); this.s = new Program('nebula-stars', SVS, SFS); }
  init(starBuf) {
    const s = new Float32Array(starBuf), n = s.length / 6, a = new Float32Array(n * 8); let k = 7; const R = () => (k = (k * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) {
      const x = s[i * 6] * 2 - 1, y = 1 - s[i * 6 + 1] * 2, f = s[i * 6 + 2], r2 = x * x + y * y;
      const front = -0.30 + 0.40 * Math.min(r2 * 3, 1.4) + 0.05 + Math.pow(R(), 1.6) * 0.62;      // young cluster fills the cavity in front of the wall
      a.set([x, y, front, 0.02 + f * 0.055], i * 8); a.set([s[i * 6 + 3], s[i * 6 + 4], s[i * 6 + 5], R()], i * 8 + 4);
    }
    this.vao = vao([{ data: a, attrs: [[0, 4, gl.FLOAT, false, 32, 0], [1, 4, gl.FLOAT, false, 32, 16]] }]); this.N = n;
  }
  draw(f, o, tex) {
    const r = f.rect(o.rel, 1.5); if (!r || o.fade + o.pts <= 0) return;
    blend.trans();
    this.p.use({ ...f.rayU, uRect: r, uCam: o.cam, uNoise: f.noise, uCol: tex.orion, uDep: tex.orionZ, uTime: f.time, uI: o.I, uFade: o.fade, uSteps: f.q.neb, uRot: o.rot }); quad();
    blend.add(); const R = v => mvec(o.rot, v);
    this.s.use({ uRight: R(f.rayU.uRight), uUp: R(f.rayU.uUp), uFwd: R(f.fwd), uShift: f.rayU.uShift, uCam: R(o.cam), uPx: f.px, uK: 6 * o.pts * (1 - .5 * o.fade), uTime: f.time });
    gl.bindVertexArray(this.vao); gl.drawArrays(gl.POINTS, 0, this.N);
  }
}
