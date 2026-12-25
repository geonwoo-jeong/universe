// Tiling 3D noise volume and blue-ish dither, baked on the GPU at start-up.
import { gl, Program, tex3D, quad, blend, mip } from './gl.js';
import { FULL_VS, COMMON } from './glsl.js';
const FS = COMMON + `in vec2 vUv;out vec4 o;uniform float uZ;
vec3 wrap(vec3 i,float n){ivec3 k=ivec3(round(i)),m=ivec3(int(n));return vec3((k%m+m)%m);}      // in integers: a float mod() can miss by one tile, and then the volume does not close
vec3 g3(vec3 i,float n){i=wrap(i,n);return normalize(hash33(i+n*7.31)*2.-1.+1e-4);}
float perlin(vec3 p,float n){vec3 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);
 float r[8];for(int k=0;k<8;k++){vec3 c=vec3(k&1,(k>>1)&1,k>>2);r[k]=dot(g3(i+c,n),f-c);}
 return mix(mix(mix(r[0],r[1],u.x),mix(r[2],r[3],u.x),u.y),mix(mix(r[4],r[5],u.x),mix(r[6],r[7],u.x),u.y),u.z);}
float worley(vec3 p,float n){vec3 i=floor(p),f=p-i;float d=1e3;
 for(int z=-1;z<2;z++)for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec3 c=vec3(x,y,z),q=c+hash33(wrap(i+c,n)+n*3.7)-f;d=min(d,dot(q,q));}return 1.-min(sqrt(d),1.);}
void main(){vec3 p=vec3(vUv,uZ);
 float a=0.,b=0.,r=0.,w=0.,am=1.,f=4.;
 for(int i=0;i<4;i++){a+=am*perlin(p*f,f);b+=am*perlin(p*f+vec3(.37,.71,.13)*f,f);r+=am*(1.-2.4*abs(perlin(p*f+vec3(.11,.53,.29)*f,f)));am*=.52;f*=2.;}
 w=worley(p*4.,4.)*.625+worley(p*8.,8.)*.25+worley(p*16.,16.)*.125;
 o=vec4(a*.62+.5,w,r*.5,b*.62+.5);}`;
function bake(name, fs, size) {
  const p = new Program(name, FULL_VS, fs), t = tex3D(size, size, size, 'rgba8', null, { wrap: 'repeat', mips: true });
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, size, size); blend.off();
  p.use();
  for (let z = 0; z < size; z++) {
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t.tex, 0, z);
    p.set({ uZ: (z + 0.5) / size }); quad();
  }
  gl.deleteFramebuffer(f); mip(t); return t;
}
export const bakeNoise = size => bake('noise-bake', FS, size);

// Cellular volume for convection and starspots: R distance to the nearest centre, G distance to the cell wall,
// B a random number per cell, A wall distance of a second set of cells half the size. Six cells per tile.
const CS = COMMON + `in vec2 vUv;out vec4 o;uniform float uZ;
vec3 wrap(vec3 i,float n){ivec3 k=ivec3(round(i)),m=ivec3(int(n));return vec3((k%m+m)%m);}
vec3 w(vec3 p,float n,float s){vec3 i=floor(p),f=p-i;float a=9.,b=9.,id=0.;
 for(int z=-2;z<3;z++)for(int y=-2;y<3;y++)for(int x=-2;x<3;x++){vec3 c=vec3(x,y,z),h=hash33(wrap(i+c,n)+s),q=c+h*.86-f;float d=dot(q,q);if(d<a){b=a;a=d;id=h.x*.37+h.y*.63;}else if(d<b)b=d;}
 return vec3(sqrt(a),sqrt(b)-sqrt(a),fract(id*7.3));}
void main(){vec3 p=vec3(vUv,uZ),a=w(p*6.,6.,3.7),b=w(p*12.,12.,41.3);o=vec4(a.x/1.2,a.y,a.z,b.y);}`;
export const bakeCells = size => bake('cell-bake', CS, size);
