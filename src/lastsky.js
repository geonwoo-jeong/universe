// The last sky of the film. Real stars at their real places against each other, but the whole sky is placed by hand:
// Orion stands above the edge of the world, and under it Sirius has just risen, minutes before the Sun. Over the Nile, where the film begins, that morning once opened the year.
import { V, mT, DEG } from './math.js';
import { cameraAt, OUTWARD } from './journey.js';
export const LAST_TURN = 93;                                                         // seconds after the turning point: the sky turns above the sunlit Moon, where no star shows
const eq = (ra, dec) => [Math.cos(ra * DEG) * Math.cos(dec * DEG), Math.sin(ra * DEG) * Math.cos(dec * DEG), Math.sin(dec * DEG)];
// right ascension and declination in degrees, visual magnitude, colour
export const ORION = { betelgeuse: [88.79, 7.41, .5, [1, .56, .30]], rigel: [78.63, -8.20, .13, [.72, .84, 1]], bellatrix: [81.28, 6.35, 1.64, [.72, .84, 1]], saiph: [86.94, -9.67, 2.06, [.74, .86, 1]], alnitak: [85.19, -1.94, 1.77, [.72, .84, 1]], alnilam: [84.05, -1.20, 1.69, [.72, .84, 1]], mintaka: [83.00, -.30, 2.23, [.72, .84, 1]],
  sirius: [101.29, -16.72, -1.46, [.84, .92, 1]], procyon: [114.83, 5.22, .34, [1, .95, .86]], aldebaran: [68.98, 16.51, .85, [1, .66, .40]] };
let last = null;
export function skyLast() {
  if (last) return last; const c = cameraAt(OUTWARD + 113.4), F = c.pose.fwd, R = V.norm(V.cross(F, c.pose.up)), U = V.cross(R, F), t = Math.tan(19 * DEG), at = V.norm(V.add(F, V.add(V.mul(R, .29 * t * 1.78), V.mul(U, .605 * t)))), a = 10 * DEG, r = V.norm(V.cross(at, U)), u = V.cross(r, at);
  const n = V.add(V.mul(u, Math.cos(a)), V.mul(r, -Math.sin(a))), e = V.mul(V.cross(at, n), -1), b = eq(84.05, -1.2), en = V.norm(V.mad([0, 0, 1], b, -b[2])), ee = V.cross(en, b);
  return last = [0, 1, 2].flatMap(k => [0, 1, 2].map(i => b[i] * at[k] + en[i] * n[k] + ee[i] * e[k]));       // world -> equatorial
}
export const starAt = id => { const [ra, dec] = ORION[id], d = eq(ra, dec), m = skyLast(); return [0, 1, 2].map(k => d[0] * m[3 * k] + d[1] * m[3 * k + 1] + d[2] * m[3 * k + 2]); };
