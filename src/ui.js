// Interface: titles, narration, the film's progress, markers and input.
import { STATIONS, HOME_LINES, HOME_STOPS } from './script.js';
import { since, label, away } from './clock.js';
import { big, changed, light, put, span, spell, tr } from './words.js';
import { bodies, OUTWARD, DURATION, LY } from './journey.js';
import { clamp } from './math.js';
import { Cloud, around } from './light.js';
const $ = id => document.getElementById(id), body = document.body;
// the bar runs with the film, never with the distance: the camera often closes in again, and the way home leads back to where it began
const CHAPTERS = [[0, 'Planets'], [118.5, 'Stars'], [294.5, 'Black holes'], [355, 'Galaxies'], [489, 'The universe'], [OUTWARD, 'The way home']], STOPS = [...STATIONS, ...HOME_STOPS];
// film seconds in which everything written steps back: the flash of the supernova, and the first light. A second or so before, it begins to go
const BARE = [[246.05, 249.0], [OUTWARD + .36, OUTWARD + 1.6]], ALREADY = OUTWARD - .7;
// a small thing stands right before the lens, and "across this frame" would be said of it
const CLOSE = [[57.5, 63.5], [86, 89.8], [192.5, 204], [369, 380], [656, 661]];
const AGELESS = [521.5, 589.8];                                                       // the pictures show today's universe, so the clock rests until the end begins
const MOVE = 6;                                                                        // pixels: less is a click, more is a drag

export class UI {
  constructor(app) {
    this.app = app; this.idle = 0; this.cur = {}; const s = app.state;
    this.buildRuler(); addEventListener('resize', () => this.buildRuler());
    $('play').onclick = () => this.toggle(); $('mute').onclick = () => this.mute(); $('full').onclick = () => this.full();
    $('pic').onclick = () => { const d = $('detail'), on = d.classList.toggle('open'); if (d.parentElement !== body) { d.classList.add('panel'); body.append(d); d.append($('lang')); } $('pic').ariaExpanded = on; if (on) d.querySelector(':checked')?.focus(); };                     // the choices from the title page, now beside the film
    const info = $('info'); $('about').onclick = $('endAbout').onclick = () => { this.was = s.playing; s.playing = false; $('stats').textContent = app.stats(); info.showModal(); }; info.onclose = () => { s.playing = this.was; };
    info.onclick = e => { if (e.target === info && e.clientX < info.getBoundingClientRect().left) info.close(); };
    $('again').onclick = () => app.restart(); $('words').onclick = () => this.hide(false); $('copy').onclick = () => this.copy();
    // lim: how bright the picture may be behind these words, 0 to 1 on screen, for 4.5 : 1
    const h = $('shade'); this.clouds = { card: new Cloud(h, .42), clock: new Cloud(h, .39), tools: new Cloud(h, .25), ruler: new Cloud(h, .285), intro: new Cloud(h, .32), end: new Cloud(h, .37) };
    this.input();
    changed(() => { this.zw = 0; clearTimeout(this.cp); this.buildRuler(); put($('mute'), app.score?.muted ? 'Sound on' : 'Mute'); put($('copy'), 'Copy link to this moment'); });
  }
  log(D) { return Math.log10(D * 1e3 * this.app.spanK()); }
  buildRuler() {
    const el = $('scale'), W = el.clientWidth || 1000, x = t => t / DURATION * W; let g = `<line class="axis" x1="0" x2="${W}" y1="10" y2="10"/>`; for (const [t] of [...CHAPTERS, [DURATION]]) g += `<line x1="${x(t)}" x2="${x(t)}" y1="10" y2="18"/>`;
    // the longest chapters claim their space first; a name that would touch its neighbour is left out
    const used = []; for (const [c, n] of CHAPTERS.map(([t, n], i) => [(t + (CHAPTERS[i + 1]?.[0] ?? DURATION)) / 2, tr(n), (CHAPTERS[i + 1]?.[0] ?? DURATION) - t]).sort((a, b) => b[2] - a[2])) { const h = [...n].reduce((a, c) => a + (c > '\u2e80' ? 6.6 : 3.4), 0), m = clamp(x(c), h, W - h); if (used.some(([a, b]) => m - h < b + 12 && m + h > a - 12)) continue; used.push([m - h, m + h]); g += `<text x="${m}" y="34">${n}</text>`; }
    el.innerHTML = `<svg aria-hidden="true">${g}</svg><i id="done"></i>`; this.done = $('done');
    this.stops = STOPS.map(s => { const b = document.createElement('button'); b.className = 'stop'; b.style.left = x(s.at) + 'px'; b.innerHTML = `<em>${tr(s.name)}</em>`; b.ariaLabel = tr('Travel to {0}', tr(s.name)); b.tabIndex = -1; b.onclick = e => { e.stopPropagation(); this.app.go(s.at); }; el.append(b); const e = b.firstChild, h = e.offsetWidth / 2; e.style.marginLeft = clamp(0, h - x(s.at), W - h - x(s.at)) + 'px'; return b; });
    const n = document.createElement('div'); n.id = 'needle'; n.innerHTML = '<em></em>'; el.append(n); this.needle = n; this.x = x; this.nx = null;
  }
  input() {
    const { app } = this, s = app.state, c = $('gl'), pt = new Map(); let pinch = 0, still = null;
    const wake = () => { this.idle = 0; }; for (const e of ['pointermove', 'pointerdown', 'keydown', 'wheel']) addEventListener(e, wake, { passive: true });
    c.onpointerdown = e => { still = pt.size || e.button ? null : [e.clientX, e.clientY]; pt.set(e.pointerId, [e.clientX, e.clientY]); c.setPointerCapture(e.pointerId); s.held = true; };
    c.onpointermove = e => {
      const p = pt.get(e.pointerId); if (!p) return; const k = 2.4 / innerHeight; if (still) { if (Math.hypot(e.clientX - still[0], e.clientY - still[1]) < MOVE) return; still = null; c.classList.add('drag'); }
      if (pt.size === 1) { s.yawT = clamp(s.yawT - (e.clientX - p[0]) * k, -1.5, 1.5); s.pitchT = clamp(s.pitchT + (e.clientY - p[1]) * k, -.75, .75); }
      pt.set(e.pointerId, [e.clientX, e.clientY]);
      if (pt.size === 2) { const [a, b] = [...pt.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) app.nudge(Math.log(pinch / d) * 22); pinch = d; }
    };
    c.onpointerup = c.onpointercancel = e => { pt.delete(e.pointerId); pinch = 0; if (!pt.size) { c.classList.remove('drag'); s.held = false; if (still && e.type === 'pointerup') this.tap(); still = null; } };
    addEventListener('wheel', e => { if (!app.started || $('info').open || e.target.closest?.('#detail')) return; app.nudge(clamp(e.deltaY * (e.deltaMode ? 16 : 1), -160, 160) * .022); }, { passive: true });
    const r = $('scale'); let on = null; const at = e => { const b = r.getBoundingClientRect(); return clamp((e.clientX - b.left) / b.width) * DURATION; };
    r.onpointerdown = e => { if (e.target.classList.contains('stop')) return; on = e.clientX; r.setPointerCapture(e.pointerId); app.go(at(e)); };
    r.onpointermove = e => { if (on != null && (s.drag || Math.abs(e.clientX - on) >= MOVE / 2)) app.scrub(at(e)); }; r.onpointerup = r.onpointercancel = () => { on = null; app.drop(); };
    // while the words are hidden, a hand that keeps moving the mouse brings the buttons, and among them the way back
    let was = null, since = 0, moved = 0; addEventListener('pointermove', e => { const n = performance.now(), far = was && Math.hypot(e.clientX - was[0], e.clientY - was[1]) > 1; was = [e.clientX, e.clientY]; if (!body.classList.contains('hide') || !far || s.held) return; moved = n - since < 400 ? moved + n - since : 0; since = n; if (moved > 500 && n - (this.hidden || 0) > 1200) body.classList.add('peek'); }, { passive: true });
    // the space bar always means the film, whatever button was used last; only the dialog, the choice of detail and the buttons at the end keep it
    const own = e => !app.started || $('info').open || e.metaKey || e.ctrlKey || e.altKey || !!e.target.closest?.('#detail, #end'), space = e => e.key === ' ' && !own(e); addEventListener('keyup', e => { if (space(e)) e.preventDefault(); });
    addEventListener('keydown', e => {
      if ($('info').open || !app.started || e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key, l = k.toLowerCase();
      if (k === 'Escape') { if ($('detail').classList.contains('open')) { $('pic').click(); $('pic').focus(); } else this.hide(false); return; } if (e.target.name === 'detail' || e.target.name === 'lang') return;
      if (k === ' ') { if (space(e)) { e.preventDefault(); if (!e.repeat) this.toggle(); } } else if (k === 'ArrowRight' || k === 'ArrowLeft') { e.preventDefault(); this.step(k === 'ArrowRight' ? 1 : -1); }
      else if (k === 'Home' || k === 'End') { e.preventDefault(); app.go(k === 'Home' ? 0 : DURATION); }
      else if (l === 'm') this.mute(); else if (l === 'f') this.full(); else if (l === 'h' && !e.repeat) this.hide(!body.classList.contains('hide'));
    });
  }
  hide(on) { body.classList.toggle('hide', on); body.classList.remove('peek'); this.hidden = performance.now(); }
  // a click on the picture; the first one on a page that was opened in mid-film only brings the sound, and one beside the open panel closes it
  tap() { const { app } = this; if (!app.started || app.after >= 6 || app.score.out && !app.score.on && !app.quiet) return; if ($('detail').classList.contains('open')) $('pic').click(); else this.toggle(); }
  async copy() {
    const u = `${location.origin}${location.pathname}?at=${+this.app.state.t.toFixed(1)}`, b = $('copy'), word = tr('Copy link to this moment'); let ok = true;
    try { await navigator.clipboard.writeText(u); } catch { const i = document.createElement('input'); i.value = u; body.append(i); i.select(); ok = document.execCommand('copy'); i.remove(); }
    if (!ok) { prompt(word, u); return; } put(b, 'Link copied'); clearTimeout(this.cp); this.cp = setTimeout(() => put(b, 'Copy link to this moment'), 2200);
  }
  step(d) { const t = this.app.state.target ?? this.app.state.t, l = STOPS.map(s => s.at); l.splice(STATIONS.length, 0, OUTWARD + .5); const n = d > 0 ? l.find(v => v > t + 1.5) : l.filter(v => v < t - (t > OUTWARD + 12 ? 3 : 6)).pop(); this.app.go(n ?? (d > 0 ? DURATION : 0)); }
  toggle() { const { app } = this, s = app.state; if (app.after >= 6) { app.restart(); return; } s.playing = !s.playing; if (s.cut !== 'out') s.target = null; }
  mute() { const a = this.app.score; a.mute(!a.muted); put($('mute'), a.muted ? 'Sound on' : 'Mute'); }
  full() { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {}); }
  text(el, v) { // cross-fade: out, swap, in
    const c = this.cur, k = v && String(v); if (c[el] === k) return; c[el] = k; const n = $(el); clearTimeout(c[el + 't']); const shown = n.classList.contains('on'); n.classList.remove('on');
    if (v) c[el + 't'] = setTimeout(() => { if (Array.isArray(v)) [...n.children].forEach((e, i) => { e.textContent = v[i] || ''; }); else n.textContent = v; n.classList.add('on'); }, shown ? 1000 : 60);
  }
  // A tag at an object: a ring with its name, the name alone ({ ring: false }), or a ring alone (no label). The name goes right, left, above or
  // below, wherever it touches neither other words nor the edge; if a ring itself would lie on the words, nothing is shown
  mark(id, label, p, on, r = 9, { ring = true, side: want } = {}) {
    this.m ??= {}; let e = this.m[id]; if (!e) { if (!on) return; e = this.m[id] = document.createElement('div'); e.innerHTML = '<span></span>'; $('marks').append(e); }
    if (e.l !== label) { e.l = label; e.firstChild.textContent = label || ''; e.firstChild.hidden = !label; e.w = 0; } if (!p || !on) { e.classList.remove('on'); return; }
    if (!e.w) { e.w = e.firstChild.offsetWidth || 1; e.h = e.firstChild.offsetHeight || 1; }
    const [x, y] = p, g = r + 7 + (ring ? 0 : 12), hit = (l, t, w, h, m = 6) => this.boxes?.some(b => l < b.right + m && l + w > b.left - m && t < b.bottom + m && t + h > b.top - m), k = Math.min(r, 60), free = !hit(x - k, y - k, 2 * k, 2 * k, 0);
    let side = 'none'; if (label && free) { const at = { right: [x + g, y - 12], left: [x - g - e.w, y - 12], above: [x - e.w / 2, y - g - e.h], below: [x - e.w / 2, y + g] }, fits = ([l, t]) => l > 6 && l + e.w < innerWidth - 6 && t > 6 && t + e.h < innerHeight - 6 && !hit(l, t, e.w, e.h); side = [want, e.side, 'right', 'left', 'above', 'below'].find(s => at[s] && fits(at[s])) || 'none'; }
    if (side !== 'none') e.side = side; const v = free && (side !== 'none' || ring && (!label || e.classList.contains('on')));                   // a ring that has just lost the room for its name keeps going without
    e.className = `${v ? 'on ' : ''}${ring ? '' : 'plain '}${side === 'none' ? 'mute ' + (e.side || '') : side}`; e.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; e.style.setProperty('--r', r.toFixed(1) + 'px');
  }
  // where the words stand right now: one rectangle for every line of letters
  letters(...els) { const l = []; for (const e of els) { this.rg ??= document.createRange(); this.rg.selectNodeContents(e); for (const { left, top, right, bottom } of this.rg.getClientRects()) if (right - left > 1) { const o = l.at(-1); if (o && Math.abs(o.top - top) < 4) { o.left = Math.min(o.left, left); o.right = Math.max(o.right, right); } else l.push({ left, top, right, bottom }); } } return l; }
  // 10 to the power of l, written out: a 1 that moves to the left and leaves zeros behind, in as many rows as the window needs
  zeros(l) {
    const box = $('zeros'), W = box.clientWidth; if (!this.zz) { box.innerHTML = '<i>0</i>'.repeat(100) + '<b>1</b><span></span>'; this.zz = [...box.children]; }
    if (W !== this.zw) { // one size for all: 100 zeros, the 1 and the word fill the width
      this.zw = W; const g = document.createElement('canvas').getContext('2d'), y = this.zz[101].textContent = tr('years'); g.font = '300 100px ' + getComputedStyle(box).fontFamily; const d = g.measureText('0').width / 100, word = (g.measureText(y).width / 100 + .42) / d; let R = 1; while (R < 6 && W * R / (101 + word + R - 1) < 8.4) R++;
      const p = this.zp = Math.min(24, W / Math.ceil((101 + word) / R + (R > 1 ? .5 : 0))), n = this.zn = Math.floor(W / p + 1e-6), fs = p / d; this.zo = Math.ceil(word); box.style.fontSize = fs + 'px'; this.zh = fs * 1.2; this.zl = 0; this.zz.forEach((e, i) => { if (i < 101) e.style.width = p + 'px'; if (i < 100) e.style.transform = this.slot(i); }); this.zr = Math.ceil((101 + this.zo) / n);
    }
    if (l === this.zl) return; const a = Math.max(0, Math.floor(Math.min(l, this.zl)) - 1), b = Math.min(99, Math.ceil(Math.max(l, this.zl))); for (let i = a; i <= b; i++) this.zz[i].style.opacity = clamp((l - i - .35) / .55); this.zl = l; this.zz[100].style.transform = this.slot(l);
  }
  slot(j) { const q = j + this.zo, n = this.zn, i = Math.floor(q), c = Math.floor((i + 1) / n) !== Math.floor(i / n) ? Math.round(q) : q, y = Math.floor(c / n); return `translate3d(${(this.zw - (c - y * n + 1) * this.zp).toFixed(2)}px,${(-y * this.zh).toFixed(1)}px,0)`; }
  update(dt, f) {
    const { app } = this, s = app.state, t = s.t, C = (n, v) => body.classList.toggle(n, !!v); this.idle += dt; const cut = s.cut === 'out' || s.drag, fast = cut || s.target != null && Math.abs(s.target - t) > 3, over = app.after >= 6 || s.hold && t >= DURATION - .05;
    const dark = app.dark, gone = dark.x != null && dark.x >= 3, bare = gone || BARE.some(([a, b]) => t >= a && t < b) || dark.done && t >= ALREADY && t < OUTWARD, panel = $('detail');
    const busy = panel.classList.contains('open') && (panel.matches(':hover') || panel.contains(document.activeElement)) || body.contains(document.querySelector('#tools :focus-visible')), hush = app.started && this.idle > 3.2 && (s.playing || t >= DURATION - .05) && !busy;
    C('hush', hush); if (hush) body.classList.remove('peek'); C('bare', bare); C('gone', gone); C('paused', app.started && !s.playing); C('drag', s.drag); C('close', CLOSE.some(([a, b]) => t > a - .5 && t < b)); C('ageless', t >= AGELESS[0] && t < AGELESS[1]); C('white', t > OUTWARD + .5 && t < OUTWARD + 3.5);
    const st = (t > OUTWARD ? HOME_STOPS : STATIONS).find(v => t >= v.from && t < v.to), key = STATIONS.reduce((a, v) => (t >= v.from - 6 ? v : a), STATIONS[0]);
    this.station = t > OUTWARD ? (t > OUTWARD + 84 ? 'home' : 'universe') : key.id;
    if (app.started && !fast) {
      let line = null; if (t > OUTWARD + .4) { for (const [a, x] of HOME_LINES) if (t >= a) line = x; } else for (const v of STATIONS) for (const [a, x] of v.lines) if (t >= a && t < v.to && (t < v.from ? t < a + 7.5 : true)) line = x;
      if (app.began && t > 495.8 && t < 501.9) { const s = (Date.now() - app.began) / 1000; if (s > 488 && s < 511) line = 'The sunlight that set out when you pressed Begin is reaching Earth now.'; }      // 499 seconds; only for someone who has watched without a break
      const tt = st && t < (st.title ?? st.to) ? st : null; this.text('name', tt ? tr(tt.name) : null); this.text('size', tt ? [tr(tt.size), tr(tt.note)] : null); this.text('line', line && tr(line)); C('reading', st || line);
    } else { this.text('name', null); this.text('size', null); this.text('line', null); body.classList.remove('reading'); }
    C('last', t > OUTWARD + 109.5); if ($('end').hidden === !!over) $('end').hidden = !over;
    if (over) { const n = $('light'); if (app.began && app.after > 8.5) { const v = tr('The light that left your window when you began is now {0} kilometres away.', big(Math.max(1, Math.round((Date.now() - app.began) * .299792458 / 1e3)) * 1e6)); if (v !== this.cur.li) n.textContent = this.cur.li = v; n.classList.add('on'); } else n.classList.remove('on'); }
    const pl = tr(over ? 'Play again' : s.playing ? 'Pause' : 'Play'); if (this.cur.pl !== pl) $('play').textContent = this.cur.pl = pl;
    const to = cut ? s.target ?? t : t, nx = this.x(to); if (this.nx == null || Math.abs(nx - this.nx) > .05) { this.needle.style.transform = `translate3d(${nx.toFixed(2)}px,0,0)`; this.done.style.transform = `scaleX(${(to / DURATION).toFixed(5)})`; this.nx = nx; }
    if (s.drag) { const e = this.needle.firstChild, m = Math.floor(to / 60), v = `${tr(STOPS.findLast(v => to >= v.from)?.name ?? 'Earth')}  ${m}:${String(Math.floor(to % 60)).padStart(2, '0')}`; if (v !== this.cur.dr) { e.textContent = this.cur.dr = v; e.w = e.offsetWidth / 2; } e.style.transform = `translateX(${(clamp(nx, e.w, this.x(DURATION) - e.w) - nx - e.w).toFixed(1)}px)`; }
    const l = away(f.cam) ? 0 : since(f.cam), long = l >= 15; C('long', long); C('void', (f.cam.dark || 0) > .10); if (long && !bare || long && !this.zl) this.zeros(Math.min(l, 100));
    this.vt = (this.vt || 0) - dt; if (this.vt <= 0) {
      this.vt = .12; if (!long && !body.classList.contains('turn')) {
        const ck = () => away(f.cam) ? span(Math.max(0, Math.hypot(...f.pos) - 6371)) : spell(l), cl = tr(label(f.cam)), set = () => { const v = ck(); if (v !== this.cur.ck) $('time').textContent = this.cur.ck = v; if (cl !== this.cur.cl) $('from').textContent = this.cur.cl = cl; };
        if (this.cur.cl && cl !== this.cur.cl && app.started && !fast && !bare) { C('turn', true); setTimeout(() => { this.cur.cl = null; C('turn', false); this.vt = 0; }, 380); } else set();                             // another count begins: out, swap, in
      }
      const w = 10 ** this.log(f.cam.D) / 1e3, h = tr('<b>{0}</b> across this frame.<span> Light needs {1}.</span>', span(w), light(w)); if (h !== this.cur.v) $('view').innerHTML = this.cur.v = h;
      $('scale').ariaValueNow = Math.round(t / DURATION * 100); $('scale').ariaValueText = tr('{0} minutes {1} seconds, {2}', Math.floor(t / 60), Math.floor(t % 60), tr(CHAPTERS.findLast(c => t >= c[0])[1])); this.stops.forEach((b, i) => { b.classList.toggle('now', st === STOPS[i]); b.classList.toggle('past', t >= STOPS[i].at); });
    }
    this.shade(dt, { bare, gone, hush, long });
    // tags: the three below, and whatever the stage hands over: app.tags(f) -> [id, label, [x, y] in pixels or null, on, radius, { ring }]
    const on = m => st?.mark === m, mw = app.project(app.sunAt()), show = app.started && !fast && !bare, all = new Map([
      ['sun', 'You are here', mw, on('sun'), Math.max(8, app.pixels(3200 * LY, f))],
      ['mw', 'The Milky Way', app.project(bodies.milkyway.pos), on('milkyway') && t < st.title, Math.max(11, app.pixels(60000 * LY, f, bodies.milkyway.pos))],
      ['home', 'Home was here', mw, on('home') && !f.cam.hollow && t < (st.title ?? st.to), 8], ...app.tags?.(f) ?? []].map(g => [g[0], g]));
    for (const id in this.m) if (!all.has(id)) this.m[id].classList.remove('on'); for (const [id, name, p, v, r, o] of all.values()) this.mark(id, name && tr(name), p, v && show, r, o);
  }
  // the clouds behind the words, five times a second told what lies under them
  shade(dt, { bare, gone, hush, long }) {
    const { app } = this, { light, state: s } = app, c = body.classList, k = this.clouds, title = c.contains('title'), off = title || c.contains('hide'), last = c.contains('last') && hush;
    if (light.fresh || light.dead) {
      const on = ['name', 'size', 'line'].map($).filter(e => e.classList.contains('on')), tools = !title && !gone && !hush && (!off || c.contains('peek')), clock = !off && !bare && !long && !last && !c.contains('ageless') && !c.contains('turn'), ruler = !off && !bare && !last;
      const card = off || bare ? [] : this.letters(...on), time = clock ? this.letters($('from'), $('time')) : [], bar = !ruler || c.contains('void') && !long ? [] : long ? [this.row()] : [...c.contains('close') ? [] : this.letters($('view')), ...hush ? [] : [$('scale').getBoundingClientRect()]], tool = tools ? this.letters(...$('tools').children) : [];
      k.card.aim(card, light); k.clock.aim(time, light); k.ruler.aim(bar, light, hush || !bar.length || long ? [] : [...$('scale').querySelectorAll('text')].map(e => e.getBoundingClientRect())); { const r = around(tool); k.tools.aim(r ? [{ left: r.left - 18, top: r.top - 6, right: r.right + 18, bottom: r.bottom + 6 }] : [], light, tool); } k.end.aim($('end').hidden ? [] : this.letters(...[...$('end').children].filter(e => e.id !== 'light' || e.classList.contains('on'))), light); k.intro.aim(title ? this.letters(...$('intro').querySelectorAll('h1, :scope > p:not([hidden]), #begin, #over:not([hidden]), #detail:not(:disabled) div')) : [], light);
      this.boxes = [card, time, bar, tool, $('end').hidden ? [] : [$('end').getBoundingClientRect()]].map(around).filter(Boolean);
    }
    if (bare) for (const n of ['card', 'clock', 'ruler', 'tools']) k[n].want = 0; for (const n in k) k[n].step(dt);
  }
  row() { const b = $('zeros').getBoundingClientRect(); return { left: b.left, right: b.right, bottom: b.bottom, top: b.bottom - this.zr * this.zh }; }
}
