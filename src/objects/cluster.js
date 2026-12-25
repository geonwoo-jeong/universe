// The heart of the Virgo Cluster: M87's Sersic starlight, its jet, and the X-ray gas between galaxies.
import { gl, Program, quad, blend, vao } from '../gl.js';
import { COMMON, RECT_VS, RAY, NOISE } from '../glsl.js';
import { V, clamp } from '../math.js';
const FS = COMMON + RAY + NOISE + `out vec4 o;uniform vec3 uE1,uJet;uniform float uStar,uGas,uTime;
void main(){vec3 rd=ray();float b=-dot(uCam,rd);vec3 c=uCam+rd*b;float q=length(c);                 // impact parameter, Mpc
 float qe=q*(1.-.15*(2.*sq(dot(c,uE1)/max(q,1e-7))-1.));                              // oblate, fixed in space
float beh=.5+.5*b/sqrt(b*b+q*q+2e-5);                    // share of the line of sight that lies ahead of the camera
vec3 col=vec3(0.);
 float re=.0165;float x=qe/re;float I=exp(-5.8*(pow(x+.0012,.27)-1.));                               // cE profile, envelope to ~150 kpc
 vec3 st=mix(vec3(1.,.80,.56),vec3(1.,.70,.44),smoothstep(0.,1.6,x));col+=st*I*.105*uStar*beh/(1.+I*.026);
 vec3 jp=uJet;vec3 w=cross(rd,jp);float wl=max(length(w),1e-3);float dist=abs(dot(uCam,w))/wl;       // nearest approach to the jet axis
 float s=dot(uCam+rd*b,jp)/max(1.-sq(dot(rd,jp)),.05);float sj=s/.0040;if(sj>0.){float wd=.00005+.00010*sj;float kn=.35+1.3*pow(nzl(vec3(sj*1.7,.3,uTime*.004),0.).a,2.);
  float px=uPix*b;float ww=max(wd,px*.8);col+=vec3(.55,.72,1.)*exp(-sq(dist/ww))*exp(-sj*1.9)*kn*15.*uStar*min(1.,wd/ww+.25)*smoothstep(0.,.05,sj);}
 gW=uPix*abs(b)*2.2;vec3 pn=c*2.2;vec4 n=nzl(pn+.31,1.);vec4 n2=nzl(pn*2.7+n.xyz*.35+vec3(0,uTime*.0008,0),2.7);                  // sloshing, turbulent plasma
 float g=pow(1.+sq(q/.055),-.62)*.55+pow(1.+sq(q/.38),-1.25)*.42;g*=.45+1.1*n.r*n2.r*2.2+.25*n2.b;
 col+=mix(vec3(.30,.36,.95),vec3(.62,.40,.92),smoothstep(.5,.0,q))*g*uGas*beh*smoothstep(2.4,1.2,q);
 o=vec4(col,1.);}`;
const LONG = V.norm([.86, .12, -.42]), JET = V.norm([-.13, -.98, -.13]);        // same spin axis as M87* earlier in the film, 17 degrees from the line to Earth
export class Cluster {
  constructor(ptProg) { this.p = new Program('cluster', RECT_VS, FS); this.s = ptProg; }
  init() { // 9000 globular clusters swarm around M87
    const n = 9000, a = new Float32Array(n * 4), c = new Uint8Array(n * 4); let k = 31; const R = () => (k = (k * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) { const r = .0035 * Math.pow(R() + .004, -.72), u = 2 * R() - 1, h = 6.2832 * R(), s = Math.sqrt(1 - u * u); a.set([r * s * Math.cos(h), r * u * .85, r * s * Math.sin(h), .10 * Math.pow(R() + .01, -.55)], i * 4); c.set(R() < .35 ? [190, 215, 255, 0] : [255, 214, 160, 0], i * 4); }
    this.n = n; this.vao = vao([{ data: a, attrs: [[0, 4, gl.FLOAT, false, 16, 0]] }, { data: c, attrs: [[1, 4, gl.UNSIGNED_BYTE, true, 4, 0]] }]);
  }
  draw(f, cam, { star, gas }) { // cam: camera relative to M87, Mpc
    if (star <= 0 && gas <= 0) return; const d = V.len(cam), r = f.rect(V.mul(cam, -1), 2.4); if (!r) return;
    blend.add();
    this.p.use({ ...f.rayU, uRect: r, uCam: cam, uNoise: f.noise, uE1: LONG, uJet: JET, uStar: star, uGas: gas, uTime: f.time }); quad();
    const k = star * clamp(1.4 - d / .5); if (k > 0) {
      this.s.use({ uRight: f.rayU.uRight, uUp: f.rayU.uUp, uFwd: f.fwd, uShift: f.rayU.uShift, uCam: cam, uPx: f.px, uK: k * .5, uRef: .12, uTime: 0 });
      gl.bindVertexArray(this.vao); gl.drawArrays(gl.POINTS, 0, Math.floor(this.n * f.q.gpts));
    }
  }
}
