// ?bench : plays a few seconds of every stop and reports what this machine really delivered.
// Frames are counted when the GPU finishes them (fences), not when the browser asks for them.
import { gl, caps } from './gl.js';
import { STATIONS, HOME_STOPS } from './script.js';
import { NAMES, chip } from './detail.js';
import { OUTWARD } from './journey.js';
// every stop there and back, and the moments between them that ask the most of a graphics chip
const STOPS = [...STATIONS, ...HOME_STOPS, { name: 'A star is born', from: 370 }, { name: 'Among the stars of the disc', from: 388 }, { name: 'Two galaxies in collision', from: 434 }, { name: 'After the collision', from: 445 }, { name: 'Low over the Moon', from: OUTWARD + 88.5 }, { name: 'Night and sunrise', from: OUTWARD + 109 }].sort((a, b) => a.from - b.from);
const wait = ms => new Promise(r => setTimeout(r, ms));
export async function bench({ state, gov, pipe, tier }) {
  const box = document.createElement('section'); box.id = 'bench'; box.innerHTML = '<h2>Speed test</h2><p></p><table></table>'; document.body.append(box);
  const say = t => { box.querySelector('p').textContent = t; }, table = box.querySelector('table'), rows = [], pend = []; let done = 0, gaps = [], last = performance.now();
  const poll = setInterval(() => { while (pend.length && gl.getSyncParameter(pend[0], gl.SYNC_STATUS) === gl.SIGNALED) { gl.deleteSync(pend.shift()); done++; } }, 2);
  let on = true; requestAnimationFrame(function f(n) { if (!on) return; gaps.push(n - last); last = n; pend.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)); requestAnimationFrame(f); });
  table.innerHTML = '<tr><th>Stop<th>Frames per second<th>Slowest 1% of frames<th>Resolution</tr>';
  for (const [i, s] of STOPS.entries()) {
    say(`Testing ${s.name}, ${i + 1} of ${STOPS.length}. Keep this tab in front.`); state.t = Math.max(0, s.from - .6); state.target = null; state.playing = true; await wait(3200);
    done = 0; gaps = []; const a = performance.now(); await wait(2600); const sec = (performance.now() - a) / 1000, g = gaps.slice(1).sort((x, y) => x - y);
    const r = { stop: s.name, fps: +(done / sec).toFixed(1), p99: +(g[Math.floor(g.length * .99)] ?? 0).toFixed(1), res: `${pipe.rw} × ${pipe.rh}` }; rows.push(r);
    table.insertAdjacentHTML('beforeend', `<tr><td>${r.stop}<td>${r.fps}<td>${r.p99} ms<td>${r.res}</tr>`);
  }
  on = false; clearInterval(poll); state.playing = false; const worst = rows.reduce((m, r) => r.fps < m.fps ? r : m);
  const out = { gpu: caps.renderer, detail: tier, screen: `${innerWidth} × ${innerHeight} at ${devicePixelRatio}x`, worst: worst.stop, worstFps: worst.fps, rows }; window.BENCH = out;
  say(`${worst.fps >= 58 ? 'Holds 60 frames per second at every stop.' : `Slowest stop: ${worst.stop}, ${worst.fps} frames per second.`} ${NAMES[tier]} detail on ${chip()}.`);
  const b = document.createElement('button'); b.textContent = 'Copy results'; b.onclick = () => navigator.clipboard.writeText(JSON.stringify(out, null, 1)).then(() => { b.textContent = 'Copied'; }); table.before(b);
}
