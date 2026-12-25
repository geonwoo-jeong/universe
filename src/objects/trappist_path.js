// The seven planets of TRAPPIST-1 and the camera's ride beside one of them. Lengths in units of the outermost orbit (9.3 million km), the star at the origin.
import { V, clamp, smooth, lerp, spline, DEG } from '../math.js';
import { descend, stop } from '../descent.js';
import { viewDir } from './atlas.js';
const KMR = 9.3e6, S = stop('trappist'), [IN, OUT] = S.at;
export const STAR_R = 82900 * 2.2 / KMR;                                                       // drawn 2.2 times its true width
// orbit (million km), period (days), radius (Earths), phase at the start (turns)
export const PLANETS = { b: [1.73, 1.511, 1.12, 0.8], c: [2.37, 2.422, 1.10, 0.95], d: [3.33, 4.050, .79, 0], e: [4.38, 6.101, .92, 0], f: [5.76, 9.206, 1.05, 0.1917], g: [7.01, 12.353, 1.13, 0.3167], h: [9.27, 18.767, .76, 0.3] };
export const phases = p => { for (const k in p) PLANETS[k][3] = p[k]; };
const v = V.mul(viewDir(88, 7), -1), r = V.norm(V.cross(v, [0, 1, 0])), u = V.cross(r, v), io = 13 * DEG, ro = -13 * DEG;
// the plane of the orbits: the star stands above the middle of the picture, and the line of worlds climbs to the right
export const N = V.norm(V.add(V.mul(V.add(V.mul(u, Math.cos(io)), V.mul(v, -Math.sin(io))), Math.cos(ro)), V.mul(r, Math.sin(ro)))), X = V.norm(V.mad(V.add(V.mul(v, Math.cos(io)), V.mul(u, Math.sin(io))), N, -V.dot(V.add(V.mul(v, Math.cos(io)), V.mul(u, Math.sin(io))), N))), Y = V.cross(X, N);
// where the star stands to the left of straight ahead, seen from planet e, degrees. Its orbit is the film's clock here: fast at first, slow while star and world share the picture, then fast again
const BETA = spline([52.0, 53.4, 54.4, 55.2, 56.1, 57.1, 58.4, 59.6], [-140, -56, 2, 19, 37, 72, 122, 190]);
export const days = d => BETA(d) / 360 * PLANETS.e[1];
export const at = (k, d) => { const [a, T, , p] = PLANETS[k], b = (days(d) / T + p) * 2 * Math.PI, A = a * 1e6 / KMR; return V.mad(V.mul(X, -Math.cos(b) * A), Y, Math.sin(b) * A); };
// planets are drawn four times their size; the sisters are also brought up to 2.2 times closer along the line of sight (in a picture the same as growing by that much). near: 0..1
export const size = (k, near) => PLANETS[k][2] * 6371 / KMR * 4 * (k === 'e' ? 1 : 1 + 1.2 * near);
const RE = size('e', 0);
// the camera: from far outside it falls toward planet e, rides along with it, and leaves past its night side
export function ride(d, cam) {
  const P = at('e', d), w = smooth(53.75, 54.95, d), gx = lerp(11, 17, smooth(55, 58.4, d)) * DEG, gy = lerp(-3, -5, smooth(55, 58.4, d)) * DEG, rho = RE * lerp(6.6, 3.7, smooth(54.4, 58.8, d));
  if (d < 53.7) return { C: cam, P, w: 0 };
  const c = d > OUT ? OUT_CAM : cam, off = V.sub(c, P), look = V.norm(V.add(v, V.add(V.mul(r, Math.tan(gx)), V.mul(u, Math.tan(gy))))), L = Math.exp(lerp(Math.log(V.len(off)), Math.log(rho), w)); let rel = V.mul(V.norm(V.mix(V.norm(off), V.mul(look, -1), w)), L);
  if (d > OUT) { const m = V.sub(cam, OUT_CAM), l = V.len(m); const s = 1.4 * .33 * RE / 7 * (Math.exp(7 * (d - OUT)) - 1); if (l > 1e-12) rel = V.mad(rel, m, 1 / (1 + (l / s) ** 8) ** .125 );  }
  return { C: V.add(P, rel), P, w };
}
const OUT_CAM = V.mul(descend(OUT).off, 1 / S.R);
