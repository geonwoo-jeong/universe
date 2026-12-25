export const V = {
  add: (a, b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]],
  sub: (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]],
  mul: (a, s) => [a[0]*s, a[1]*s, a[2]*s],
  mad: (a, b, s) => [a[0]+b[0]*s, a[1]+b[1]*s, a[2]+b[2]*s],
  dot: (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
  cross: (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0]/l, a[1]/l, a[2]/l]; },
  mix: (a, b, t) => [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t],
};
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a+(b-a)*t;
export const smooth = (a, b, x) => { const t = clamp((x-a)/(b-a)); return t*t*(3-2*t); };
export const DEG = Math.PI/180;
// 3x3 column-major helpers
export const rotY = a => { const c = Math.cos(a), s = Math.sin(a); return [c,0,-s, 0,1,0, s,0,c]; };
export const rotX = a => { const c = Math.cos(a), s = Math.sin(a); return [1,0,0, 0,c,s, 0,-s,c]; };
export const rotZ = a => { const c = Math.cos(a), s = Math.sin(a); return [c,s,0, -s,c,0, 0,0,1]; };
export const mmul = (a, b) => { const r = new Array(9); for (let c = 0; c < 3; c++) for (let i = 0; i < 3; i++) r[c*3+i] = a[i]*b[c*3]+a[3+i]*b[c*3+1]+a[6+i]*b[c*3+2]; return r; };
export const mvec = (m, v) => [m[0]*v[0]+m[3]*v[1]+m[6]*v[2], m[1]*v[0]+m[4]*v[1]+m[7]*v[2], m[2]*v[0]+m[5]*v[1]+m[8]*v[2]];
export const mT = m => [m[0],m[3],m[6], m[1],m[4],m[7], m[2],m[5],m[8]];

// Monotone cubic Hermite through (x, y) with optional fixed tangents.
export function spline(xs, ys, tangents) {
  const n = xs.length, d = [], m = new Array(n);
  for (let i = 0; i < n-1; i++) d.push((ys[i+1]-ys[i])/(xs[i+1]-xs[i]));
  for (let i = 0; i < n; i++) {
    if (tangents && tangents[i] != null) { m[i] = tangents[i]; continue; }
    if (i === 0) m[i] = d[0]; else if (i === n-1) m[i] = d[n-2];
    else if (d[i-1]*d[i] <= 0) m[i] = 0;
    else { const h0 = xs[i]-xs[i-1], h1 = xs[i+1]-xs[i], w1 = 2*h1+h0, w2 = h1+2*h0; m[i] = (w1+w2)/(w1/d[i-1]+w2/d[i]); }
  }
  return x => {
    if (x <= xs[0]) return ys[0]+(x-xs[0])*0; if (x >= xs[n-1]) return ys[n-1];
    let i = 0; while (x > xs[i+1]) i++;
    const h = xs[i+1]-xs[i], t = (x-xs[i])/h, t2 = t*t, t3 = t2*t;
    return ys[i]*(2*t3-3*t2+1)+h*m[i]*(t3-2*t2+t)+ys[i+1]*(-2*t3+3*t2)+h*m[i+1]*(t3-t2);
  };
}
