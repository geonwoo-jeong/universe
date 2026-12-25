// The Moon at its true size and distance, from Lunar Reconnaissance Orbiter mapping.
import { Program, quad, blend } from '../gl.js';
import { COMMON, RECT_VS, RAY } from '../glsl.js';
import { V } from '../math.js';
const FS = COMMON + RAY + `out vec4 o;uniform sampler2D uMap;uniform vec3 uSun;uniform vec3 uX,uZ;
void main(){vec3 rd=ray();float b=dot(uCam,rd);vec3 pc=uCam-b*rd;float q=dot(pc,pc),q1=sqrt(q);float cov=sat((1.-q1)/(uPix*max(-b,.02))+.5);if(cov<=0.||b>0.)discard;
 vec3 N=normalize(uCam+rd*(-b-sqrt(max(1.-q,0.))));vec3 Y=vec3(0,1,0);vec2 uv=vec2(.5+atan(dot(N,uX),dot(N,uZ))/(2.*PI),acos(clamp(dot(N,Y),-1.,1.))/PI);
 vec2 dx=dFdx(uv),dy=dFdy(uv);dx.x-=round(dx.x);dy.x-=round(dy.x);vec3 a=textureGrad(uMap,uv,dx,dy).rgb;
 float mu0=dot(N,uSun),mu=max(dot(N,-rd),.02);float l=max(mu0,0.)/(max(mu0,0.)+mu)*1.5;                       // Lommel-Seeliger: the Moon has no limb darkening
 o=vec4(a*(l*7.+.012)*cov,1.-cov);}`;
export class Moon {
  constructor() { this.p = new Program('moon', RECT_VS, FS); }
  draw(f, pos, R, map) {
    const cam = V.mul(V.sub(f.pos, pos), 1 / R), d = V.len(cam); if (d > 60000 || d < 1.2) return; const r = f.rect(V.mul(cam, -1), 1.05); if (!r) return;
    const Z = V.norm([pos[0] * -1, 0, pos[2] * -1]), X = V.cross([0, 1, 0], Z);
    blend.trans(); this.p.use({ ...f.rayU, uRect: r, uCam: cam, uMap: map, uSun: f.sun, uX: X, uZ: Z }); quad();
  }
}
