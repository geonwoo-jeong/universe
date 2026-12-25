// The real night sky: NASA/Gaia Milky Way panorama + 48,808 catalogued stars (HYG, V < 8.2).
import { gl, Program, quad, vao, blend } from '../gl.js';
import { COMMON, RECT_VS, RAY } from '../glsl.js';
export const SKY_GLSL = `
uniform sampler2D uSky; uniform mat3 uSkyRot;
vec3 skyTex(vec3 d,float lod){d=uSkyRot*d;vec2 uv=vec2(.5-atan(d.y,d.x)/(2.*PI),acos(clamp(d.z,-1.,1.))/PI);
 vec3 c=textureLod(uSky,uv,lod).rgb;c=max(c*c-.0125,0.);return c*vec3(1.02,1.,1.04);}
`;
const FS = COMMON + RAY + SKY_GLSL + `out vec4 o;uniform float uK;void main(){o=vec4(skyTex(ray(),0.)*uK,1.);}`;
const VS = COMMON + `
layout(location=0) in vec3 aD;layout(location=1) in vec2 aM;
uniform mat3 uSkyInv;uniform vec3 uRight,uUp,uFwd;uniform vec2 uShift,uRes;uniform float uK,uPx;out vec3 vC;out float vS;
void main(){vec3 d=uSkyInv*aD;float z=dot(d,uFwd);
 vec2 n=vec2(dot(d,uRight)/dot(uRight,uRight),dot(d,uUp)/dot(uUp,uUp))/z+uShift;
 float m=aM.x*12.-2.,ci=aM.y*2.4-.4;
 float T=4600.*(1./(.92*ci+1.7)+1./(.92*ci+.62));
 float fl=pow(10.,-.4*(m-2.));                 // relative to 2nd magnitude
 float I=pow(fl,.72)*uK;
 float s=(1.55+1.1*pow(sat(I*.6),.5))*uPx;
 vS=s;vC=mix(vec3(1.),blackbody(T),.85)*I*2.6/(s*s)*uPx*uPx*2.2;
 gl_Position=z>0.02?vec4(n,0.,1.):vec4(9.,9.,9.,1.);gl_PointSize=s*2.4;}`;
const PF = `in vec3 vC;in float vS;out vec4 o;void main(){vec2 p=(gl_PointCoord-.5)*2.4;o=vec4(vC*max(exp(-dot(p,p)*3.2)-.01,0.),1.);}`;
export class Sky {
  constructor(tex, starData) {
    this.tex = tex; this.pano = new Program('sky', RECT_VS, FS); this.pts = new Program('stars', VS, PF);
    this.n = starData.byteLength / 8;
    this.vao = vao([{ data: starData, attrs: [[0, 3, gl.SHORT, true, 8, 0], [1, 2, gl.UNSIGNED_BYTE, true, 8, 6]] }]);
  }
  draw(f, k, kStars = k) {
    if (k <= 0.0005 && kStars <= 0.0005) return;
    blend.off();
    this.pano.use({ ...f.rayU, uRect: [-1, -1, 1, 1], uSky: this.tex, uSkyRot: f.skyRot, uK: k }); quad();
    blend.add();
    this.pts.use({ ...f.rayU, uSkyInv: f.skyInv, uRes: [f.rw, f.rh], uK: kStars, uPx: f.px });
    gl.bindVertexArray(this.vao); gl.drawArrays(gl.POINTS, 0, Math.floor(this.n * f.q.stars));
  }
}
