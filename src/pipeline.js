// HDR frame: scene -> bloom pyramid -> filmic composite. Targets are allocated
// once at maximum size; dynamic resolution only changes the viewport, so the
// governor can move every frame without reallocating or popping.
import { gl, Program, target, free, bindTarget, quad, blend } from './gl.js';
import { FULL_VS, COMMON } from './glsl.js';

const DOWN = `in vec2 vUv;out vec4 o;uniform sampler2D uTex;uniform vec4 uS;uniform float uFirst; // uS: uv scale, texel
vec3 t(vec2 u){vec3 c=texture(uTex,min(u*uS.xy,uS.xy-uS.zw*.5)).rgb;return dot(c,vec3(1.))>=0.?clamp(c,0.,4000.):vec3(0.);}      // one invalid number would spread through the whole pyramid: it fails the test and counts as dark
void main(){vec2 p=uS.zw/uS.xy;
 vec3 a=t(vUv+p*vec2(-1,-1)),b=t(vUv+p*vec2(1,-1)),c=t(vUv+p*vec2(-1,1)),d=t(vUv+p*vec2(1,1)),e=t(vUv);
 if(uFirst>.5){ // Karis weighting on the first level keeps sub-pixel highlights from flickering
  vec4 w=1./(1.+vec4(max(a.r,max(a.g,a.b)),max(b.r,max(b.g,b.b)),max(c.r,max(c.g,c.b)),max(d.r,max(d.g,d.b)))*.25);
  float we=2./(1.+max(e.r,max(e.g,e.b))*.25);
  o=vec4((a*w.x+b*w.y+c*w.z+d*w.w+e*we)/(w.x+w.y+w.z+w.w+we),1.);
 } else o=vec4((a+b+c+d)*.125+e*.5,1.);}`;
const UP = `in vec2 vUv;out vec4 o;uniform sampler2D uTex;uniform vec4 uS;uniform float uGain;
vec3 t(vec2 u){return texture(uTex,min(u*uS.xy,uS.xy-uS.zw*.5)).rgb;}
void main(){vec2 p=uS.zw/uS.xy;vec3 s=t(vUv)*4.;
 s+=(t(vUv+p*vec2(1,0))+t(vUv-p*vec2(1,0))+t(vUv+p*vec2(0,1))+t(vUv-p*vec2(0,1)))*2.;
 s+=t(vUv+p)+t(vUv-p)+t(vUv+p*vec2(1,-1))+t(vUv+p*vec2(-1,1));o=vec4(s/16.*uGain,1.);}`;
const COMP = COMMON + `in vec2 vUv;out vec4 o;uniform sampler2D uScene,uBloom;uniform vec4 uS,uB;uniform float uExp,uBloomK,uTime,uFade,uSharp;uniform vec2 uRes;uniform vec3 uTint,uFlash,uFC;uniform vec4 uGW,uShk,uLens,uRip;uniform vec3 uRipB;float rim=0.;
vec3 sc(vec2 u){return texture(uScene,clamp(u*uS.xy,uS.zw*.5,uS.xy-uS.zw*.5)).rgb;}
// ACES (Hill) with a slightly lifted toe: keeps deep blacks but holds faint nebulosity
vec3 aces(vec3 c){
 c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c;
 c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);
 return sat(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c);}
// space itself can move: gravitational waves (centre, strength, phase), a shock front (centre, radius, strength), a lens (centre, squared radius, core)
vec2 bend(vec2 u){vec2 a=vec2(uRes.x/uRes.y,1.);
 if(uLens.z>0.){vec2 d=(u-uLens.xy)*a;u-=d/a*uLens.z/(dot(d,d)+uLens.w);}
 vec2 u0=u;if(uShk.w>0.){vec2 d=(u-uShk.xy)*a;float r=length(d),wd=.07+.15*uShk.z,x=(r-uShk.z)/wd;u-=d/max(r,1e-3)/a*min(uShk.w,.26*wd)*x*exp(-x*x)*2.;}
 if(uGW.z>0.){vec2 d=(u-uGW.xy)*a;float r=length(d),an=atan(d.y,d.x);u+=d/max(r,1e-3)/a*uGW.z*sin(2.*an+r*24.-uGW.w)*smoothstep(.02,.22,r)/(1.+1.4*r);}
 vec2 m=min(u0,1.-u0);u=mix(u0,u,smoothstep(0.,.11,min(m.x,m.y)));
 if(uRip.w>0.){u=.5+(u-.5)*(1.-.75*uRip.w); // one great wave of bent space (centre, radius, strength; its axis, width, tremble behind it): everything it runs over is thrown outward and falls back
  vec2 d=(u-uRip.xy)*a;float r=max(length(d),1e-4),an=2.*atan(d.y,d.x)-uRipB.x,x=(r-uRip.z)/uRipB.y,e=exp(-x*x),e2=exp(-sq((x+2.3)/.9));vec2 n=d/r,g=vec2(-n.y,n.x);float am=smoothstep(.34,.80,uRip.z),D=uRip.w*(e*(1.+.30*am*cos(an))-.26*e2);                       // close in, where the middle is drawn many times larger, the wave is still round: any lopsidedness there would tie the ring of light into a knot
D/=pow(1.+pow(abs(D)/(mix(.64,.85,am)*r),3.),.3333);
  u-=(n*(D+am*uRipB.z*r*cos(an)*smoothstep(.5,-1.5,x))-g*am*(uRip.w*.35*e*min(r*r*40.,1.)+uRipB.z*r*smoothstep(.5,-1.5,x))*sin(an))/a;rim=exp(-sq((x-.55)*2.1));u=1.-abs(1.-abs(u));}
 return u;} // the ripples die out towards the border: beyond it there is no picture to fetch
void main(){vec2 p=uS.zw/uS.xy,vU=uGW.z+uShk.w+uLens.z+uRip.w>0.?bend(vUv):vUv;
 vec3 c=sc(vU);
 vec3 n=sc(vU+vec2(0,p.y)),s=sc(vU-vec2(0,p.y)),e=sc(vU+vec2(p.x,0)),w=sc(vU-vec2(p.x,0));
 vec3 mn=min(c,min(min(n,s),min(e,w))),mx=max(c,max(max(n,s),max(e,w)));
 float mg=0.;if(uRip.w>0.){vec2 k=uS.xy/uS.zw;mg=smoothstep(.85,.40,max(length(dFdx(vU)*k),length(dFdy(vU)*k)));}      // where the wave magnifies the picture: smooth its pixels instead of sharpening them
 c=clamp(c+(c*4.-n-s-e-w)*uSharp*(1.-mg)/(1.+dot(mx,vec3(.6))),mn,mx+(mx-mn)*.15);
 if(mg>0.){vec4 k=1./(1.+vec4(dot(n,vec3(1.)),dot(s,vec3(1.)),dot(e,vec3(1.)),dot(w,vec3(1.)))*uExp);float k0=2./(1.+dot(c,vec3(1.))*uExp);c=mix(c,(c*k0+n*k.x+s*k.y+e*k.z+w*k.w)/(k0+k.x+k.y+k.z+k.w),mg);}
 vec3 b=texture(uBloom,min(vU*uB.xy,uB.xy-uB.zw*.5)).rgb;
 c=mix(c,b,uBloomK)+b*uBloomK*.9;if(rim>0.)c=c*(1.+1.1*rim)+vec3(.30,.40,.62)*rim*.05*min(uRip.w*12.,1.);
 vec2 q=vUv-.5;q.x*=uRes.x/uRes.y;c*=1./sq(1.+dot(q,q)*.34);
 c=c*uExp+uFlash*(uFC.z>0.?exp(-length((vUv-uFC.xy)*vec2(uRes.x/uRes.y,1.))*uFC.z):1.);c*=uTint*1.35;{vec3 a=aces(c);float m=max(c.r,max(c.g,c.b))+1e-5;vec3 h=c/m*aces(vec3(m)).g;c=mix(a,h,.45);} // part hue-preserving: hot colours stay saturated
 c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
 float g=hash12(gl_FragCoord.xy+fract(uTime*7.13)*vec2(311.,173.))-.5,g2=hash12(gl_FragCoord.yx+fract(uTime*5.71)*vec2(97.,411.))-.5;
 float l=dot(c,vec3(.3,.6,.1));c+=(g+g2)*(1./255.+.011*sqrt(l)*(1.-l));
 o=vec4(c*uFade,1.);}`;

// Reduced-resolution layer (rgb = in-scatter, a = transmittance). The 3x3 kernel exactly spans the
// interleaved-gradient dither used by the ray-marchers, so their noise cancels here.
const LAYER = `in vec2 vUv;out vec4 o;uniform sampler2D uTex;uniform vec4 uS;
vec4 t(vec2 u){return texture(uTex,clamp(u*uS.xy,uS.zw*.5,uS.xy-uS.zw*.5));}
void main(){vec2 p=uS.zw/uS.xy,x=vUv/p-.5,i=floor(x),f=x-i,a=(i-.5+1./(2.-f))*p,b=(i+1.5+f/(1.+f))*p,w=(2.-f)/3.,v=1.-w;   // the weights 1-f, 1, 1, f along each axis, in two filtered reads
 o=(t(a)*w.x+t(vec2(b.x,a.y))*v.x)*w.y+(t(vec2(a.x,b.y))*w.x+t(b)*v.x)*v.y;}`;
const ZERO = [0, 0, 0, 0];
export class Pipeline {
  constructor(canvas) {
    this.canvas = canvas; this.levels = [];
    this.down = new Program('bloom-down', FULL_VS, DOWN);
    this.up = new Program('bloom-up', FULL_VS, UP);
    this.comp = new Program('composite', FULL_VS, COMP);
    this.layer = new Program('layer', FULL_VS, LAYER);
    this.scale = 1; this.W = this.H = 0;
  }
  resize(w, h, half) { const c = this.canvas; this.fit(w, h, half); if (c.width !== this.W || c.height !== this.H) { c.width = this.W; c.height = this.H; } }
  fit(w, h, half = .5) {
    w = Math.max(16, Math.round(w)); h = Math.max(16, Math.round(h));
    if (w === this.W && h === this.H && half === this.hk) return;
    this.W = w; this.H = h; this.hk = half;
    free(this.scene); free(this.half); this.levels.forEach(free); this.levels = [];
    this.scene = target(w, h, 'r11g11b10f');
    this.half = target(Math.floor(w * half) + 1, Math.floor(h * half) + 1, 'rgba16f');            // volumetrics
    let bw = w, bh = h;
    for (let i = 0; i < 7; i++) { bw = Math.max(2, (bw + 1) >> 1); bh = Math.max(2, (bh + 1) >> 1); this.levels.push(target(bw, bh, 'r11g11b10f')); }
  }
  begin(scale) {
    this.scale = scale;
    this.rw = Math.max(8, Math.round(this.W * scale)); this.rh = Math.max(8, Math.round(this.H * scale));
    this.bindScene(); blend.off();
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  }
  bindScene() { bindTarget(this.scene, this.rw, this.rh); }
  beginLayer(k = 0.5) {
    this.lw = Math.min(this.half.w, Math.max(4, Math.round(this.rw * k))); this.lh = Math.min(this.half.h, Math.max(4, Math.round(this.rh * k)));
    bindTarget(this.half, this.lw, this.lh); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    return [this.lw, this.lh];
  }
  endLayer() {
    this.bindScene(); blend.trans(); const h = this.half;
    this.layer.use({ uTex: h, uS: [this.lw / h.w, this.lh / h.h, 1 / h.w, 1 / h.h] }); quad();
  }
  end({ exposure, bloom, time, fade, tint = [1, 1, 1], flash = ZERO, gw = ZERO, shock = ZERO, lens = ZERO, rip = ZERO, ripB = [0, 1, 0], out = null, outW, outH }) {
    blend.off();
    const sz = [[this.rw, this.rh]];
    let src = this.scene;
    for (let i = 0; i < this.levels.length; i++) {
      const [pw, ph] = sz[i], w = Math.max(1, (pw + 1) >> 1), h = Math.max(1, (ph + 1) >> 1);
      sz.push([w, h]); bindTarget(this.levels[i], w, h);
      this.down.use({ uTex: src, uS: [pw / src.w, ph / src.h, 1 / src.w, 1 / src.h], uFirst: i === 0 ? 1 : 0 }); quad();
      src = this.levels[i];
    }
    blend.add();
    for (let i = this.levels.length - 1; i > 0; i--) {
      const s = this.levels[i], d = this.levels[i - 1], [pw, ph] = sz[i + 1], [w, h] = sz[i];
      bindTarget(d, w, h);
      this.up.use({ uTex: s, uS: [pw / s.w, ph / s.h, 1 / s.w, 1 / s.h], uGain: 0.82 }); quad();
    }
    blend.off();
    const b = this.levels[0], [bw, bh] = sz[1];
    if (out) bindTarget(out, outW, outH); else bindTarget(null, this.W, this.H);
    this.comp.use({
      uScene: this.scene, uBloom: b, uS: [this.rw / this.scene.w, this.rh / this.scene.h, 1 / this.scene.w, 1 / this.scene.h],
      uB: [bw / b.w, bh / b.h, 1 / b.w, 1 / b.h], uExp: exposure, uBloomK: bloom, uTime: time % 97, uFade: fade,
      uSharp: 0.18 + 0.35 * (1 - this.scale), uRes: [this.W, this.H], uTint: tint, uFlash: flash.slice(0, 3), uFC: flash.length > 5 ? flash.slice(3, 6) : [.5, .5, 0], uGW: gw, uShk: shock, uLens: lens, uRip: rip, uRipB: ripB,
    }); quad();
  }
}

// Resolution governor. GPU timers alone mislead: a lightly loaded GPU lowers its clock until each
// frame takes most of the interval. So missed frames are the evidence for backing off, the timer
// only confirms real overload, and spare time is found by probing upward beneath a remembered ceiling.
import { caps } from './gl.js';
export class Governor {
  constructor(min = 0.45, max = 1) {
    this.min = min; this.max = max; this.scale = max; this.gpu = 0; this.dt = 16.7; this.target = 16.7;
    this.q = []; this.miss = 0; this.clean = 0; this.cool = 60; this.ceil = max; this.hold = 0; this.back = 180; this.starve = 0; this.active = null; this.run = [];
  }
  beginGPU() {
    if (!caps.timer || this.q.length > 3) return;
    this.active = gl.createQuery(); gl.beginQuery(caps.timer.TIME_ELAPSED_EXT, this.active);
  }
  endGPU() {
    if (!this.active) return;
    gl.endQuery(caps.timer.TIME_ELAPSED_EXT); this.q.push(this.active); this.active = null;
  }
  tick(dt) {
    const T = this.target; if (dt < 250) this.dt += (dt - this.dt) * 0.1;
    if (caps.timer) {
      const dis = gl.getParameter(caps.timer.GPU_DISJOINT_EXT);
      while (this.q.length && gl.getQueryParameter(this.q[0], gl.QUERY_RESULT_AVAILABLE)) {
        const ms = gl.getQueryParameter(this.q[0], gl.QUERY_RESULT) / 1e6; gl.deleteQuery(this.q.shift());
        if (!dis && ms > 0 && ms < 400) this.gpu = this.gpu ? this.gpu + (ms - this.gpu) * 0.2 : ms;
      }
    }
    // the frame before this one was late if it was long and neither neighbour made up for it: Safari's frames come unevenly, a long one and then a short one, and nothing is missing.
    // lost: how many refreshes went by without a new picture in the last twenty frames. Only that is a sign of too much work
    if (dt < 250) { this.run.push(dt); if (this.run.length > 20) this.run.shift(); } const lost = this.run.reduce((s, x) => s + x, 0) / T - this.run.length;
    const [a, b] = this.last ?? [T, T]; this.last = [b, dt]; const late = b > T * 1.4 && b < 250 && b + Math.min(a, dt) > T * 2.4; this.miss = this.miss * 0.94 + (late ? 1 : 0); this.clean = late ? 0 : this.clean + 1;
    if (this.hold > 0 && --this.hold === 0) this.ceil = this.max;
    // a scene that has become clearly cheaper voids the remembered ceiling
    if (this.gpu && this.gpu < T * 0.7 && this.clean > 20) { this.ceil = Math.max(this.ceil, Math.min(this.max, this.scale * Math.sqrt(T * 0.88 / this.gpu))); this.back = 180; }
    if (this.cool > 0) { this.cool--; return; }
    const over = this.gpu > T * 1.15 && this.dt > T * 1.04 ? this.gpu / T : 0, slow = this.miss > 2.2 && lost > 1.8 ? Math.max(this.dt / T, 1.06) : 0, load = Math.max(over, slow);
    if (load > 0) {
      if (this.scale <= this.min * 1.02) { if (load > 1.12 && ++this.starve > 3) { this.starve = 0; this.onStarve?.(); } this.cool = 25; this.miss = 0; return; }
      this.ceil = Math.max(this.min, this.scale * 0.97); this.hold = this.back; this.back = Math.min(900, this.back * 1.5);
      this.scale = Math.max(this.min, this.scale * Math.max(0.72, Math.sqrt(0.90 / load))); this.cool = 10; this.miss = 0; this.clean = 0; if (this.gpu) this.gpu *= 0.92;
    } else if (this.scale < this.ceil && this.clean > (this.gpu && this.gpu < T * 0.82 ? 8 : 30)) {
      this.scale = Math.min(this.ceil, this.scale * 1.025); this.cool = 5; if (this.scale >= this.max) this.back = 180;
    }
  }
}
