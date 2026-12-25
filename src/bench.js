// The long speed test: plays a few seconds of every stop and reports what this machine really delivered. It runs only when somebody presses its button on the title page (?bench shows it at once; ?bench=now starts by itself, for tests).
// Frames are counted when the GPU finishes them (fences), not when the browser asks for them.
import { gl, caps } from './gl.js';
import { STATIONS, HOME_STOPS } from './script.js';
import { NAMES, chip } from './detail.js';
import { OUTWARD } from './journey.js';
import { put, tr } from './words.js';
// every stop there and back, and the moments between them that ask the most of a graphics chip
const STOPS = [...STATIONS, ...HOME_STOPS, { name: 'A star is born', from: 370 }, { name: 'Among the stars of the disc', from: 388 }, { name: 'Two galaxies in collision', from: 434 }, { name: 'After the collision', from: 445 }, { name: 'Low over the Moon', from: OUTWARD + 88.5 }, { name: 'Night and sunrise', from: OUTWARD + 109 }].sort((a, b) => a.from - b.from);
export async function bench({ state, gov, pipe, tier, leave }) {
  const make = (t, p, s) => { const e = document.createElement(t); if (s) put(e, s); p.append(e); return e; }, box = make('section', document.body); box.id = 'bench'; make('h2', box, 'Speed test'); const p = make('p', box), out = make('button', box, 'Stop the test'), table = make('table', box), head = make('tr', table);
  for (const t of ['Stop', 'Frames per second', 'Slowest 1% of frames', 'Resolution']) make('th', head, t);
  const rows = [], pend = []; let done = 0, gaps = [], last = performance.now(), on = true, wake = () => {}; const wait = ms => new Promise(r => { wake = r; setTimeout(r, ms); });
  const poll = setInterval(() => { while (pend.length && gl.getSyncParameter(pend[0], gl.SYNC_STATUS) === gl.SIGNALED) { gl.deleteSync(pend.shift()); done++; } }, 2), end = () => { on = false; clearInterval(poll); state.playing = false; };
  let gone = false; out.onclick = () => { gone = true; end(); wake(); box.remove(); leave(); };                    // back to the title, at any moment
  requestAnimationFrame(function f(n) { if (!on) return; gaps.push(n - last); last = n; pend.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)); requestAnimationFrame(f); });
  for (const [i, s] of STOPS.entries()) {
    p.textContent = tr('Testing {0}, {1} of {2}. Keep this tab in front.', tr(s.name), i + 1, STOPS.length); state.t = Math.max(0, s.from - .6); state.target = null; state.playing = true; await wait(3200); if (gone) return;
    done = 0; gaps = []; const a = performance.now(); await wait(2600); if (gone) return; const sec = (performance.now() - a) / 1000, g = gaps.slice(1).sort((x, y) => x - y);
    const r = { stop: s.name, fps: +(done / sec).toFixed(1), p99: +(g[Math.floor(g.length * .99)] ?? 0).toFixed(1), res: `${pipe.rw} × ${pipe.rh}` }; rows.push(r);
    const row = make('tr', table); for (const [j, t] of [s.name, r.fps, r.p99 + ' ms', r.res].entries()) { const c = make('td', row); if (j) c.textContent = t; else put(c, t); }
  }
  end(); const worst = rows.reduce((m, r) => r.fps < m.fps ? r : m), res = { gpu: caps.renderer, detail: tier, screen: `${innerWidth} × ${innerHeight} at ${devicePixelRatio}x`, worst: worst.stop, worstFps: worst.fps, rows }; window.BENCH = res;
  p.textContent = [worst.fps >= 58 ? tr('Holds 60 frames per second at every stop.') : tr('Slowest stop: {0}, {1} frames per second.', tr(worst.stop), worst.fps), tr('{0} detail on {1}.', tr(NAMES[tier]), chip())].join(tr(' '));
  put(out, 'Back to the film'); const b = document.createElement('button'); put(b, 'Copy results'); b.onclick = () => navigator.clipboard.writeText(JSON.stringify(res, null, 1)).then(() => put(b, 'Copied')); out.after(b);
}
