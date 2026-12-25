// Four worlds on the way home. Every surface is made here, on the graphics card, at start-up: a height map and a colour map per world, in one
// seamless projection (Lambert's equal-area disc around the side we see), then lit in real time: relief that stands out from the limb, cast shadows, air.
import { gl, caps, Program, Brush, bindTarget, quad, blend, free, target, loadImage } from '../gl.js';
import { V, clamp, smooth, lerp, mmul, mT, rotZ, DEG } from '../math.js';
import { COMMON, FULL_VS, RECT_VS, RAY, NOISE } from '../glsl.js';
import { descend, stop } from '../descent.js';

// ---- noise for the maps: hashed, not from the 8-bit volume, so slopes stay smooth at any depth
export const BAKE = COMMON + `in vec2 vUv;out vec4 o;uniform vec4 uMap;uniform mat3 uB;uniform sampler2D uH;uniform vec2 uLim;uniform int uInf;     // uMap: half-width of the map, texel, seed, 0 ; uB: map frame -> body
// Direct3D's compiler unrolls every loop whose length it knows and pastes every function where it is called: Mars alone took it over two minutes. A length capped by a uniform (uInf, always 99) it has to leave alone.
#define UPTO(n) min(n,uInf)
float gn(vec3 p){vec3 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);float s=0.;for(int k=0;k<UPTO(8);k++){vec3 c=vec3(k&1,(k>>1)&1,k>>2),w=mix(1.-u,u,c);s+=w.x*w.y*w.z*dot(hash33(i+c)*2.-1.,f-c);}return s;}
const mat3 TW=mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6);
float fbm(vec3 p,int n){float a=.5,s=0.;for(int i=0;i<UPTO(n);i++){s+=a*gn(p);a*=.5;p=TW*p*2.03+7.3;}return s;}
float rid(vec3 p,int n){float a=.5,s=0.,w=1.;for(int i=0;i<UPTO(n);i++){float v=1.-min(abs(gn(p))*2.1,1.);v*=v*w;w=sat(v*1.6);s+=a*v;a*=.5;p=TW*p*2.07+3.1;}return s;}
vec3 vor(vec3 p){vec3 i=floor(p),f=p-i;float a=9.,b=9.,id=0.;for(int k=0;k<UPTO(27);k++){vec3 c=vec3(k%3,(k/3)%3,k/9)-1.,h=hash33(i+c),q=c+h-f;float d=dot(q,q);if(d<a){b=a;a=d;id=h.x*.37+h.y*.63;}else if(d<b)b=d;}return vec3(sqrt(a),sqrt(b)-sqrt(a),fract(id*7.3));}
vec3 ll(float la,float lo){la*=PI/180.;lo*=PI/180.;return vec3(cos(la)*cos(lo),cos(la)*sin(lo),sin(la));}
float seg(vec3 p,vec3 a,vec3 b){vec3 e=b-a;return length(p-a-e*clamp(dot(p-a,e)/dot(e,e),0.,1.));}
// Craters: one per cell of a grid laid through the sphere, with measured proportions: small ones are bowls a fifth as deep as wide, large ones are shallow, with flat floors and central peaks.
// x: height, y: how fresh the ground is (ejecta), z: inside a floor. kr: km per radius, kh: map height per km, cx: diameter in km where bowls turn into flat floors
vec3 craters(vec3 p,float f,float dens,float seed,float kr,float kh,float cx){vec3 q=p*f,i=floor(q),s=vec3(0.);
 for(int k=0;k<UPTO(27);k++){vec3 g=i+vec3(k%3,(k/3)%3,k/9)-1.,h=hash33(g+seed),c=(g+h)/f;float L=length(c);if(abs(L-1.)*f>.5)continue;vec3 e=hash33(g*1.7+seed+31.7);if(e.x>dens)continue;c/=L;
  float R=.09+.33*e.y*e.y,d=length(p-c)*f/R,Dk=2.*R/f*kr,dep=min(.20*Dk,.36*pow(Dk,.49)*pow(cx/7.,.51))*kh;if(d>2.3)continue;vec3 dv=normalize(p-c+1e-6);float wob=gn(dv*2.3+g)*.13+gn(dv*6.1+g)*.05;d*=1.+wob;
  float fr=.18+.82*e.z,kx=smoothstep(cx*.7,cx*4.,Dk),bowl=d<1.?mix(-1.+d*d,-smoothstep(1.,.66,d)*(.96+.04*gn(p*f*9.+g)),kx):0.;
  float rim=mix(.24,.17,kx)*(d<1.?exp(-sq((d-1.)/.15)):pow(d,-3.4)*(1.+.45*gn(dv*9.+g)+.3*gn(dv*21.+g)))*smoothstep(2.3,1.4,d),pk=kx*.42*exp(-sq(d/(.14+.05*wob*5.)))*step(.35,h.x)*smoothstep(1.,.2,1.-kx);
  bowl+=kx*.10*smoothstep(1.,.86,d)*smoothstep(.70,.80,d);s.x+=(bowl*mix(1.,.55,1.-e.z)+(rim+pk)*fr)*dep;s.y+=smoothstep(.62,1.,e.z)*exp(-max(d-.9,0.)*1.7)*(.7+.9*gn(dv*7.+g))*smoothstep(2.3,1.2,d);s.z=max(s.z,smoothstep(.95,.7,d));}
 return s;}
vec3 here(){vec2 q=(vUv*2.-1.)*uMap.x;float r=min(dot(q,q),3.99);return uB*normalize(vec3(q*sqrt(1.-r*.25),1.-r*.5));}
vec4 hs(vec2 d){return textureLod(uH,vUv+d*uMap.y,0.);}
`;
// ---- shared by the bodies with a map. Everything happens in the frame of the map (z: its centre)
export const ROCK = COMMON + RAY + NOISE + `out vec4 o;uniform mat3 uM;uniform sampler2D uHgt,uCol;uniform vec4 uMap,uShape;uniform vec3 uSun,uPole;uniform float uTime,uE;uniform int uN;      // uMap: 1/(2 half-width), texel in radians, height scale ; uShape: lowest and highest ground, top of the air
vec2 muv(vec3 p){return p.xy*inversesqrt(max(.5+.5*p.z,2e-3))*uMap.x+.5;}
float LOD=0.;float H(vec3 p){return textureLod(uHgt,muv(p),LOD).r;}
vec3 ro,rd,sun;float bb,qq,q1,pw;
// where the view ray meets the ground: x distance, y coverage of the pixel (soft at the outline of the mountains)
vec2 trace(){float Ro=1.+uShape.y;if(bb>0.||q1>Ro+pw*2.)return vec2(-1.,0.);float s=sqrt(max(Ro*Ro-qq,0.)),lo=sq(1.+uShape.x)-qq,t0=-bb-s,t1=lo>0.?-bb-sqrt(lo):-bb+s,dt=(t1-t0)/float(uN),t=t0,pt=t0,pc=uShape.y,mc=1e3,mt=t0;
 for(int i=0;i<=uN;i++){t=t0+dt*float(i);vec3 p=ro+rd*t;float r=length(p),c=r-1.-H(p/r);if(c<mc){mc=c;mt=t;}
  if(c<0.){float a=pt,b=t,ca=pc,cb=c;for(int k=0;k<4;k++){float m=mix(a,b,clamp(ca/(ca-cb),.08,.92));p=ro+rd*m;r=length(p);c=r-1.-H(p/r);if(c<0.){b=m;cb=c;}else{a=m;ca=c;}}return vec2(b,1.);}pt=t;pc=c;}
 return vec2(mt,sat(1.-mc/pw));}
// sunlight reaching height h over n: marched through the relief, softer with distance
float shade(vec3 n,float h,float ms,int N,float jit){float top=uShape.y-h;if(ms<-.12||top<=0.)return 1.;float S=min(-ms+sqrt(ms*ms+2.*top),.5),v=1.;vec3 p=n*(1.+h);
 for(int i=0;i<N;i++){float s=S*pow((float(i)+.35+.5*jit)/float(N),1.7)+uMap.y;vec3 q=p+sun*s;float r=length(q);v=min(v,.5+(r-1.-H(q/r))/(s*.035+gW*.7));if(v<=0.)break;}return smoothstep(0.,1.,sat(v));}
void slope(vec3 n,float e,out vec3 t1,out vec3 t2,out vec2 g){t1=normalize(cross(abs(n.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.),n));t2=cross(n,t1);g=vec2(H(normalize(n+t1*e))-H(normalize(n-t1*e)),H(normalize(n+t2*e))-H(normalize(n-t2*e)))/(2.*e);}
void begin(){ro=uM*uCam;rd=uM*ray();sun=uM*uSun;bb=dot(ro,rd);vec3 c=ro-bb*rd;qq=dot(c,c);q1=sqrt(qq);pw=uPix*max(-bb,.02);gW=pw;LOD=max(log2(pw/uMap.y),0.);}
`;
// ---- frames
const latlon = (la, lo) => [Math.cos(la * DEG) * Math.cos(lo * DEG), Math.cos(la * DEG) * Math.sin(lo * DEG), Math.sin(la * DEG)];
const basis = (c, up) => { const n = V.norm(V.mad(up, c, -V.dot(up, c))); return [...V.cross(n, c), ...n, ...c]; };                     // columns: east, north, out
export const mapFrame = (la, lo) => basis(latlon(la, lo), [0, 0, 1]);                                                       // map -> body
export const orient = (toward, up, la, lo) => mmul(basis(V.norm(toward), up), mT(mapFrame(la, lo)));                       // body -> world, so that (la, lo) faces `toward` and north there points `up`
export const viewDir = (az, el) => [Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG)];
export const tiltUp = (az, el, roll) => { const d = viewDir(az, el), r = V.norm(V.cross(V.mul(d, -1), [0, 1, 0])), u = V.cross(r, V.mul(d, -1)); return V.add(V.mul(u, Math.cos(roll * DEG)), V.mul(r, Math.sin(roll * DEG))); };      // screen-up seen from (az, el), turned clockwise
// ---- a world's maps: height (16-bit float) and colour (rgb + ambient light in alpha), drawn strip by strip
const tex = (n, inner, fmt, type) => { const t = { tex: gl.createTexture(), w: n, h: n }; gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(n)) + 1, inner, n, n);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (caps.aniso) gl.texParameterf(gl.TEXTURE_2D, caps.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, caps.maxAniso)); t.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0); return t; };
// NAME_h.webp: height in the red and green bytes of its upper half, open sky (a world) or the horizon's height (the Moon, lower half) beside it; NAME_c.jpg: colour
const UNPACK = `uniform sampler2D uA,uC;uniform vec4 uK;uniform int uKind;in vec2 vUv;out vec4 o;ivec2 N(){return textureSize(uA,0);}
float two(vec2 b){return (b.x*255.*256.+b.y*255.)/65535.;}
void main(){ivec2 p=ivec2(gl_FragCoord.xy);if(uKind==0)o=vec4(mix(uK.x,uK.y,two(texelFetch(uA,p,0).rg)),0.,0.,1.);
 else if(uKind==1)o=vec4(texture(uC,vUv).rgb,texture(uA,vUv).b);
 else o=vec4(mix(uK.x,uK.y,two(texelFetch(uA,p,0).rg)),mix(uK.z,uK.w,two(texelFetch(uA,p+ivec2(0,N().y/2),0).rg)),0.,1.);}`;
export const RANGE = { 'trappist-e': [0, .0126], pluto: [-.0082, .0080], charon: [-.0202, .0050], mars: [-.0080, .0145], moon: [-6.5, 7.5, -7.5, 30.5] };
let unpack; const draw = (t, set) => { blend.off(); bindTarget(t); Program.cur = null; unpack.use(set); quad(); gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.generateMipmap(gl.TEXTURE_2D); };
export async function smallMap(name, pace) {
  unpack ??= new Program('unpack', FULL_VS, COMMON + UNPACK); const K = RANGE[name], moon = name === 'moon', near = { filter: 'nearest' };
  const [a, c] = await Promise.all([loadImage(`assets/${name}_h.webp`, 'rgba8', near, pace), moon ? null : loadImage(`assets/${name}_c.jpg`, 'srgb8', {}, pace)]); while (!unpack.done) await pace(); await pace();
  let r; if (moon) { r = target(a.w, a.h / 2, 'rg16f', { mips: true }); draw(r, { uA: a, uC: a, uK: K, uKind: 2 }); }
  else { r = { h: tex(a.w, gl.R16F, gl.RED, gl.HALF_FLOAT), c: tex(c.w, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE) }; draw(r.h, { uA: a, uC: c, uK: [...K, 0, 0], uKind: 0 }); await pace(); draw(r.c, { uA: a, uC: c, uK: [...K, 0, 0], uKind: 1 }); free(c); }
  free(a); return r;
}
export class Atlas {
  constructor(name, height, colour, { at, half = 1.75, size, lohi }) { Object.assign(this, { at, half, size, lohi, name, height, colour }); this.B = mapFrame(...at); if (!caps.parallel) this.make(); }
  // The largest programs of all, and nobody needs them for ten minutes: they are asked for when the map is painted, so the opening need not queue behind them. Only a browser that cannot compile on the side (Firefox) has them made before the start
  make() { if (this.ph) return; const { name, height, colour } = this; this.ph = new Program(name + '-height', FULL_VS, BAKE + height); this.pc = new Program(name + '-colour', FULL_VS, BAKE + height.replace(/void main[\s\S]*$/, '') + colour); }
  // the small maps that come as files (tools/small_maps.mjs), so that every world is there for whoever skips ahead. The real ones are painted during the film
  async load(pace) { const s = await smallMap(this.name, pace); if (this.h) { free(s.h); free(s.c); } else { this.h = s.h; this.c = s.c; } }
  async bake(pace, k = 1) {
    this.make(); for (const p of [this.ph, this.pc]) while (!p.done) await pace();
    // time a small piece from the middle first: a slow graphics card gets smaller maps instead of a long wait. The film may be running, so the piece is tiny; other work can only make it look slower, so a poor result is checked twice
    { const q = 384, t = tex(q, gl.R16F, gl.RED, gl.HALF_FLOAT), px = new Float32Array(4), go = s => { const o = (q - s) / 2; blend.off(); bindTarget(t); gl.enable(gl.SCISSOR_TEST); gl.scissor(o, o, s, s); Program.cur = null; this.ph.use({ uMap: [this.half, 1 / q, 0, 0], uB: this.B, uLim: this.lohi, uInf: 99 }); quad(); gl.disable(gl.SCISSOR_TEST); const a = performance.now(); gl.readPixels(q / 2, q / 2, 1, 1, gl.RGBA, gl.FLOAT, px); return performance.now() - a; };
      go(8); await pace(); this.guess = 1e9; for (let i = 0; i < 3 && this.guess > 12000; i++) { go(8); this.guess = Math.min(this.guess, go(64) * (this.size[0] * k / 64) ** 2 * .42); await pace(); }
      gl.deleteFramebuffer(t.fbo); gl.deleteTexture(t.tex); if (this.guess > 12000) { const c = this.guess > 48000 ? .25 : .5; k *= c; this.guess *= c * c; } await pace(); }
    const n = this.size[0] * k, m = this.size[1] * k;
    // slices of so many milliseconds, however fast the chip is: a fixed share of the map took a weak one down to 41 fps
    const run = async (p, t, cost, set) => { const brush = new Brush(cost);
      for (let y0 = 0, y1; y0 < t.h; y0 = y1) { y1 = Math.min(t.h, y0 + Math.ceil(t.h * brush.share(pace.ms?.() ?? 14, pace.hurry?.() ? 1 : 1 / 12)));
        brush.stroke((y1 - y0) / t.h, () => { blend.off(); bindTarget(t); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y0, t.w, y1 - y0); Program.cur = null; p.use(set); quad(); gl.disable(gl.SCISSOR_TEST); }); gl.flush(); await pace(); }
      brush.end(); gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.generateMipmap(gl.TEXTURE_2D); await pace(); };
    const h = tex(n, gl.R16F, gl.RED, gl.HALF_FLOAT), c = tex(m, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE), was = [this.h, this.c]; await run(this.ph, h, this.guess, { uMap: [this.half, 1 / n, 0, 0], uB: this.B, uLim: this.lohi, uInf: 99 });
    await run(this.pc, c, this.guess * (m / n) ** 2 * 1.7, { uMap: [this.half, 1 / n, 2 * this.half / n, 0], uB: this.B, uH: h, uLim: this.lohi, uInf: 99 }); while (pace.shown?.()) await pace(); this.h = h; this.c = c; for (const t of was) if (t) { gl.deleteFramebuffer(t.fbo); gl.deleteTexture(t.tex); }
  }
  // uniforms for ROCK; rot: body -> world
  set(rot) { return { uM: mmul(mT(this.B), mT(rot)), uHgt: this.h, uCol: this.c, uMap: [.5 / this.half, 2 * this.half / this.h.w, 0, 0] }; }
}
// The flight on to the next world would graze or cut through a body passed this close: bend the path around it. v: direction of travel, m: closest approach, a: where the bend begins
export const dodge = (cam, v, m, a) => { const z = -V.dot(cam, v), L = V.mad(cam, v, z), b = V.len(L); if (b >= m || z > a) return cam; return V.mad(cam, L, (m / Math.max(b, 1e-3) - 1) * smooth(a, 0, z)); };
// The flight leaves a world behind within a few frames. Let it slide past instead: the same direction and the same speed at first, then growing r-fold a second at most, until the true path takes over
export const leave = (id, cam, d, r = 4.2) => { const S = stop(id), x = d - S.at[1]; if (x <= 0) return cam; const C = V.mul(descend(S.at[1]).off, 1 / S.R), m = V.sub(cam, C), l = V.len(m); if (l < 1e-9) return cam; const a = 1.4 * S.D[1] * S.lens * Math.log(S.D[0] / S.D[1]) / (S.at[1] - S.at[0]) / r * (Math.exp(r * x) - 1); return V.mad(C, m, 1 / (1 + (l / a) ** 8) ** .125); };
// The smallest quality level draws a small picture and needs only small maps
export const mapScale = pipe => { const full = innerWidth * innerHeight * Math.min(devicePixelRatio || 1, 2) ** 2; return pipe && pipe.W * pipe.H <= 1280 * 720 * 1.02 && pipe.W * pipe.H < Math.min(full, 2560 * 1440) * .98 ? .5 : 1; };
