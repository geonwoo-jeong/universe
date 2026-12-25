// How long you have been away. The film moves through time as it does through space: seconds at first, then years, then
// ages, up to the last light. Everything on screen that changes does so by this clock. On the way home it counts from the beginning.
import { clamp } from './math.js';
import { DURATION, OUTWARD, FIRST } from './journey.js';
const DAY = 1 / 365.25, SEC = DAY / 86400;
// journey second -> years, joined by straight lines in the logarithm. It rests at Neptune while the caption speaks of 165 years
const AT = [[23, 23 * SEC], [26, 600 * SEC], [30, .25 * DAY], [38, 2.6 * DAY], [46, 12 * DAY], [52, 1], [58, 14], [66, 164.6], [70.5, 165.4], [74, 420], [90, 1200], [110, 4000], [128, 26700], [142, 40000], [155, 52000], [175, 70000], [200, 88000], [224, 1e5], [234, 1.01e5], [240, 1.4e5], [262, 6e5], [280, 2e6], [300, 7e6], [318, 1.4e7], [342, 3e7], [361, 7e7], [382, 3.0e8], [396, 3.6e9], [401, 4.5e9], [411.5, 7.0e9], [414, 8e9], [440, 4e10], [475, 1.5e11], [505, 1e12], [530, 1e13], [554, 1e14]].map(([t, y]) => [t, Math.log10(y)]);
// seconds after the first instant -> years after it. The fog clears at 380,000, the first stars come around a hundred million, and three seconds after the first billion it is today again
const ERA = [[0, SEC], [1.2, 1200 * SEC], [2.4, 1], [5.0, 3.8e5], [5.4, 5e5], [6.55, 1.0e8], [10.05, 1.0e9], [12.95, 1.38e10]].map(([t, y]) => [t, Math.log10(y)]), NEAR = 13.95, BACK = OUTWARD + 99.4;
export const away = cam => cam.home && cam.first >= NEAR && cam.T < BACK;                                             // on the way down one number counts: how far it still is
export const label = cam => away(cam) ? 'Distance to Earth' : cam.home && cam.first >= 0 && cam.T < BACK ? 'After the beginning' : 'Since you left Earth';
const walk = (K, t) => { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const [a, x] = K[i], [b, y] = K[i + 1]; return x + (y - x) * clamp((t - a) / (b - a)); };
export function since(cam) { // log10 of the years on the clock
  if (cam.home && cam.first >= 0) return cam.T < BACK ? walk(ERA, cam.first) : Math.log10(Math.round(DURATION / 60) * 60.05 * SEC);                                       // home again, and by your own watch it was ten minutes
  const t = cam.t; if (t < 23) return Math.log10(Math.max(t, 1) * SEC); const l = walk(AT, t); return l + (100 - l) * (cam.dark || 0) ** 2.4;
}
