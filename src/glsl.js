// Shared GLSL. Every body is ray-traced analytically inside a screen-space
// bounding quad, in units of its own radius, so float32 is always sufficient.
export const COMMON = `
#define PI 3.14159265359
#define sat(x) clamp(x,0.,1.)
float sq(float x){return x*x;}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float hash11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float hash12(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 hash22(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec3 hash33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float hash13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
// Planckian locus -> linear sRGB chromaticity, luminance-normalised (fit, 1000..40000 K)
vec3 blackbody(float T){
  T=clamp(T,900.,40000.);float t=T/1000.;vec3 c;
  c.r=t<6.6?1.:1.2929*pow(max(t*10.-60.,1e-3),-.1332);
  c.g=t<6.6?max(.39008*log(t*10.)-.63184,0.):1.12989*pow(max(t*10.-60.,1e-3),-.07551);
  c.b=t>=6.6?1.:(t<=1.9?0.:.54321*log(t*10.-10.)-1.19625);
  c=pow(sat(c),vec3(2.2));return c/max(dot(c,vec3(.2126,.7152,.0722)),1e-3);}
`;
// Quad vertex shader: uRect is an NDC rectangle, vNdc the resulting coordinate.
export const RECT_VS = `
uniform vec4 uRect; out vec2 vNdc;
void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);vNdc=mix(uRect.xy,uRect.zw,q);gl_Position=vec4(vNdc,0.,1.);}
`;
export const RAY = `
uniform vec3 uRight,uUp,uFwd; uniform vec2 uShift; uniform vec3 uCam; uniform float uPix; in vec2 vNdc;
vec3 ray(){return normalize(uFwd+(vNdc.x-uShift.x)*uRight+(vNdc.y-uShift.y)*uUp);}   // uRight,uUp carry tan(fov/2)
`;
export const FULL_VS = `
out vec2 vUv;void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);vUv=q;gl_Position=vec4(q*2.-1.,0.,1.);}
`;
export const NOISE = `
uniform sampler3D uNoise;             // R gradient fbm, G worley fbm, B ridged, A second gradient fbm (all 0..1, tiling)
// Most lookups sit inside branches or loops, where implicit derivatives are undefined and make Direct3D run
// both sides. So the level is explicit: gW is the pixel footprint in body units, f the frequency of the lookup.
float gW=0.;
vec4 nzl(vec3 p,float f){return textureLod(uNoise,p,log2(max(gW*f*128.,1.)));}
`;
