// The camera's clock for the composer: how fast the scale changes, ten times a second, and how many years have gone by over the Solar System.
//   node cues.mjs [path/to/journey.js]
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const src = process.argv[2] ? pathToFileURL(process.argv[2]).href : new URL('../../src/journey.js', import.meta.url).href;
const { cameraAt, OUTWARD, DURATION, FIRST, solPath } = await import(src);
const sp = []; let p = null;
for (let i = 0; i <= DURATION * 10; i++) { const l = Math.log(cameraAt(i / 10).D); sp.push(p == null ? 0 : +(Math.abs(l - p) * 10).toFixed(4)); p = l; }
sp[Math.round(OUTWARD * 10) + 1] = sp[Math.round(OUTWARD * 10)] = 0;                      // the cut in the dark between the last light and the first is not a flight
// the years run faster the further out the camera is: the same sum as in objects/planetary.js, twenty times a second from 157
const years = []; { const T0 = 157, dT = 30 / 1200; let y = 0; for (let i = 0; i < 1200; i++) { if (i % 2 === 0) years.push(+y.toFixed(5)); y += dT * .072 * Math.min(90, Math.max(.5, solPath(T0 + (i + .5) * dT)[1])) ** 1.5; } }
// Three clocks that live in show.js and are not exported there, so their formulas are repeated here. If one of them is changed in the film, change it here and build again.
// 1. the neutron star: when one of its two beams points nearest to the camera (it spins at 5.4 radians a second, and the camera goes round it as well)
const DEG = Math.PI / 180, dir = (a, e) => [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norm = a => { const l = Math.hypot(...a); return a.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const beams = []; { const Z = norm([.20, .96, .18]), X = norm([0, 1, 2].map(i => (i === 0) - Z[i] * Z[0])), Y = cross(Z, X); let p = 0, q = 0;
  for (let T = 256; T < 264.4; T += .001) { const a = (T - .03) * 5.4, c = cameraAt(T), m = norm([0, 1, 2].map(i => .6 * (X[i] * Math.cos(a) + Y[i] * Math.sin(a)) + .8 * Z[i])), v = Math.abs(dot(m, dir(c.az, c.el))); if (q > p && q >= v && T > 256.5) beams.push(+(T - .001).toFixed(3)); p = q; q = v; } }
// 2. the smaller black hole going round TON 618: every quarter turn, counted from the arrival at 333, to the merger at 343.5
const orbit = []; { const sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, T0 = 291, M = 308.5, N = 17500, near = t => { const x = Math.min(1, Math.max(0, (M - t) / (M - T0))); return Math.max(.05, .60 * x ** .30 + .40 * sm(.52, 1, x) ** 1.5); };
  const ang = [0]; for (let i = 0; i < N; i++) ang.push(ang[i] + .001 * .60 * sm(T0, T0 + 3.5, T0 + i * .001) * Math.max(.17, near(T0 + (i + .5) * .001)) ** -1.5); const at = ang[7000];
  for (let k = -9, i = 0; k < 40; k++) { const a = at + k * Math.PI / 2; if (a < .12) continue; while (i <= N && ang[i] < a) i++; if (i <= N) orbit.push(+(T0 + 35 + i * .001).toFixed(3)); } }
// 3. the first stars: when each one lights, how bright, where across the picture
const stars = Array.from({ length: 150 }, (_, i) => { const h = k => { const x = Math.sin(i * 57.31 + k * 191.7) * 43758.5453; return x - Math.floor(x); }; return [+(FIRST + 5.7 + 4.6 * (i / 150) ** .55 + .3 * h(4)).toFixed(3), +(.28 + h(5) ** 5 * 1.7).toFixed(3), +(h(2) * 2 - 1).toFixed(3)]; }).sort((a, b) => a[0] - b[0]);
writeFileSync(new URL('./cues.json', import.meta.url), JSON.stringify({ outward: OUTWARD, duration: DURATION, first: FIRST, speed: sp, years, beams, orbit, stars }));
console.log('outward', OUTWARD, 'first light', FIRST, 'duration', DURATION, 'years over the Solar System', years[years.length - 1]);
let s = ''; for (let i = 0; i < DURATION; i += 6) s += i + ':' + Math.max(...sp.slice(i * 10, i * 10 + 60)).toFixed(2) + ' '; console.log(s);
console.log('beams', beams.join(' ')); console.log('orbit', orbit.join(' '));
