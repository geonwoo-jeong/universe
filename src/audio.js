// The score is composed and rendered ahead of time (tools/score), to the film's own clock, so a weak computer only has to play a file.
// Two players share it: whenever the film jumps, one fades out where it was while the other fades in where the film now is.
// Otherwise the music is never touched: an ear hears a skipped tenth of a second, an eye does not. So the film follows the music (pull).
// While the traveller stands still, or moves by hand, the music gives way to a drone and to the wind of their own speed.
// The file is played while it arrives, and asked for before any picture, so that its first minute is there when the film begins.
// A server that cannot send parts of a file gets the old treatment as well: the whole file is fetched, and jumps have music from then on.
import { grab } from './gl.js';
import { DURATION } from './journey.js';
const FILE = 'assets/score.mp3?66', SR = 48000, END = DURATION + 5.5, LOUD = .92, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export class Score {
  constructor() {
    this.on = false; this.muted = false; this.p = []; this.cur = -1; this.live = false; this.hidden = false; this.still = false; this.tries = 0;
    this.e = [0, 1].map(i => { const e = new Audio(); e.preload = i ? 'none' : 'auto'; e.preservesPitch = false; e.src = FILE; e.onerror = () => this.lost(e); return e; });      // the second waits for Begin: until then the pictures need the line more
    this.parts = fetch(FILE, { headers: { range: 'bytes=0-1' } }).then(r => { r.body?.cancel(); return r.status === 206; }, () => true).then(v => this.parts = v);
  }
  // opening audio takes several frames, so it happens behind the loading screen; browsers keep it silent until a click
  async prepare(pace) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const a = this.a = new AC({ sampleRate: SR }), g = v => { const n = a.createGain(); n.gain.value = v; return n; };
    this.out = g(0); this.out.connect(a.destination);
    const nb = a.createBuffer(1, SR * 4, SR), nd = nb.getChannelData(0); let b0 = 0, b1 = 0; for (let i = 0; i < nd.length; i++) { if (i % 48000 === 0) await pace(); const w = Math.random() * 2 - 1; b0 = .985 * b0 + w * .09; b1 = .86 * b1 + w * .18; nd[i] = (b0 + b1) * .6; }
    const n = a.createBufferSource(), f = this.wind = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 300; f.Q.value = .7; this.windG = g(0); n.buffer = nb; n.loop = true; n.connect(f).connect(this.windG).connect(this.out); n.start(); this.voidG = g(0); this.voidG.connect(this.out);
    this.load().catch(e => console.warn('No music: ' + e.message));                       // never holds up the film; if it is late it joins in where the film is
  }
  async load() {
    const a = this.a; this.p = this.e.map(e => { const g = a.createGain(); g.gain.value = 0; a.createMediaElementSource(e).connect(g).connect(this.out); return { e, g, off: 0 }; }); if (this.on) this.unlock();
    grab('assets/void.mp3?66', 'arrayBuffer').then(b => a.decodeAudioData(b, b => { const s = a.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = .5; s.loopEnd = 16.5; s.connect(this.voidG); s.start(0, .5); }, () => {})).catch(() => {});
    if (await this.parts) return; const film = await grab(FILE, 'arrayBuffer'); this.whole = URL.createObjectURL(new Blob([film], { type: 'audio/mpeg' })); this.p.forEach((p, i) => i !== this.cur && this.swap(p));
  }
  swap(p) { if (this.whole && p.e.src !== this.whole && p.e.paused) p.e.src = this.whole; }
  // a player whose line broke is loaded again, a little later; the film goes on meanwhile
  lost(e) { if (this.p[this.cur]?.e === e) this.cur = -1; if (this.tries++ > 5) return; this.wait = performance.now() + 2600; setTimeout(() => { e.src = this.whole || FILE; }, 2500); }
  can(t) { return this.p.length > 0 && !(performance.now() < this.wait) && !!(this.parts !== false || this.whole || Math.abs(this.p[0].e.currentTime - t) < 2.5); }      // is there music for this second?
  unlock() { for (const p of this.p) { p.e.muted = true; p.e.play()?.then(() => { if (p !== this.p[this.cur]) p.e.pause(); p.e.muted = false; }, () => { p.e.muted = false; }); } }      // some browsers let a player sound only if it was first started by a click
  start() { if (this.on || !this.out) return; this.on = true; this.a.resume(); this.e[1].preload = 'auto'; this.unlock(); this.out.gain.setTargetAtTime(this.muted ? 0 : LOUD, this.a.currentTime, .05); }
  ramp(g, v, s) { const t = this.a.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(v, t, s / 3); }
  leave(s) { const p = this.p[this.cur]; if (!p) return; this.ramp(p.g, 0, s); p.off = this.a.currentTime + s * 1.8; this.cur = -1; }
  join(t, s) {
    this.leave(s); let i = this.p.findIndex(p => p.e.paused); if (i < 0) i = this.p[0].off < this.p[1].off ? 0 : 1; if (this.parts === false && !this.whole) i = 0; const p = this.p[i]; this.cur = i; p.off = 0; p.lag = null; p.at = p.moved = this.a.currentTime; p.was = -1;
    p.e.playbackRate = 1; p.e.currentTime = Math.min(t, END); p.e.play()?.catch(() => {}); p.g.gain.cancelScheduledValues(0); p.g.gain.value = 0; this.ramp(p.g, 1, t < .5 ? .05 : s);
  }
  // The film stands still in the last dark, where the file is silent: the player waits in its place, and neither drone nor wind may be heard
  hold() { this.still = true; this.from = null; this.p[this.cur]?.e.pause(); }
  go() { // true as soon as the music runs again, so that both leave together
    const p = this.p[this.cur]; if (!this.on || this.hidden || !p) return this.free(); if (this.from == null) { this.from = p.e.currentTime; this.at = performance.now(); p.e.play()?.catch(() => {}); }
    return p.e.currentTime > this.from + .004 || performance.now() - this.at > 600 ? this.free() : false;
  }
  free() { const p = this.p[this.cur]; if (this.still && p) { p.lag = null; p.at = p.moved = this.a.currentTime; if (p.e.paused) this.cur = -1; } this.still = false; return true; }
  // every frame: the film's clock, whether it is running by itself, how fast the scale is changing (e-folds a second), and whether this is only a cut through black
  update(t, live, speed, cut) {
    if (!this.on || this.hidden) return; const now = this.a.currentTime, p = this.p[this.cur];
    for (const q of this.p) if (q.off && now > q.off) { q.off = 0; q.e.pause(); this.swap(q); }
    if (this.still) { if (now - (this.w || 0) > .08) { this.w = now; for (const g of [this.windG, this.voidG]) g.gain.setTargetAtTime(0, now, .1); } return; }
    if (live !== this.live || (live && !p && this.can(t))) { if (live && this.can(t)) this.join(t, .9); else if (!live) this.leave(.7); this.live = live; }
    else if (live && p && this.whole && p.e.src !== this.whole && (p.e.seeking || p.lag == null && now - p.moved > 1.5)) this.join(t, .9);      // it ran dry before the whole file was here
    else if (live && p) {
      const c = p.e.currentTime; if (c !== p.was) { p.was = c; p.moved = now; }
      if (now - p.at < .25 || now - p.moved > .4 || p.e.seeking || p.e.paused || t > DURATION - .5) p.lag = null; else { const d = c - t; p.lag = p.lag == null ? d : p.lag + (d - p.lag) * (now - p.at < 1.4 ? .3 : .08); if (Math.abs(p.lag) > 2.5) this.join(t, .9); }      // how far the music has run ahead of the picture; after a long freeze it starts afresh
    }
    if (now - (this.w || 0) > .08) { this.w = now; const s = Math.min(1, speed / 1.6), still = cut || live && p && !p.e.ended ? 0 : 1; this.windG.gain.setTargetAtTime(still * (.015 + .40 * s ** 1.3), now, still ? .25 : .5); this.wind.frequency.setTargetAtTime(160 + 1100 * s, now, .4); this.voidG.gain.setTargetAtTime(still * .9, now, still ? .7 : .4); }
  }
  pull() { const p = this.live && !this.hidden ? this.p[this.cur] : null, l = p?.lag; if (!l || Math.abs(l) < .02) return 0; return this.a.currentTime - p.at < 1.4 ? clamp(l * 6, -.8, 1.5) : clamp(l * 1.2, -.3, .6); }      // seconds of film a second, to be added until picture and music agree
  mute(m) { this.muted = m; if (this.on) this.ramp(this.out, m ? 0 : LOUD, .5); }
  suspend(h) { this.hidden = h; if (!this.on) return; if (h) { this.p.forEach(p => { p.e.pause(); p.off = 0; p.g.gain.cancelScheduledValues(0); p.g.gain.value = 0; }); this.cur = -1; this.live = false; this.a.suspend(); } else this.a.resume(); }
}
