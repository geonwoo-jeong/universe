// The languages. English stands in the code itself; src/lang/ko.js, ja.js and zh.js hold, for every English sentence, their own.
// index.html finds out which one the visitor's browser prefers before anything is drawn; the choice stands on the title page while the
// sky loads and the graphics chip is measured, and later behind the button "Settings". A change is seen at once, in mid-film too.
import { LY } from './journey.js';
export const LANGS = { en: 'English', ko: '한국어', ja: '日本語', zh: '中文' };
const FACE = { ko: 'Noto Sans KR', ja: 'Noto Sans JP', zh: 'Noto Sans SC' }, root = document.documentElement, calls = [];
for (const e of document.querySelectorAll('[data-t]')) e.dataset.t ||= e.textContent;
let D = null; export let lang = 'en'; export const missing = new Set();
export const tr = (s, ...a) => { let x = s; if (D && s) { x = D.words[s]; if (x == null) { missing.add(s); x = s; } x = x.replace(/\|/g, '\u200b'); if (D.gap) x = x.replace(/([만억조]) (?=[\d년광개배])/g, '$1\u00a0'); } return a.length ? x.replace(/\{(\d)\}/g, (_, i) => a[i]) : x; };
export const put = (e, s) => { e.dataset.t = s; e.textContent = tr(s); };                // text that is still right after a change of language
export const changed = f => { calls.push(f); };

const num = (v, d = 0) => v.toLocaleString('en', { maximumFractionDigits: d }), three = v => { const q = 10 ** Math.max(0, (v < 100 ? 0 : Math.floor(Math.log10(v)) - 2)); return Math.round(v / q) * q; }, s1 = (v, u) => num(three(v)) + ' ' + u + (Math.round(v) === 1 ? '' : 's');
// how each language says a number, a length, the time light needs for it, and an age (l: the logarithm of the years)
const EN = {
  big: v => v >= 1e12 ? num(v / 1e12, 1) + ' trillion' : v >= 1e9 ? num(v / 1e9, v < 1e10 ? 1 : 0) + ' billion' : v >= 1e6 ? num(v / 1e6, v < 1e7 ? 1 : 0) + ' million' : num(+v.toPrecision(v >= 1e4 ? 3 : 2)),
  m: v => num(v) + ' metres', km: n => n + ' km', ly: n => n + ' light-years', ns: v => num(v) + ' billionths of a second', us: v => num(v) + ' millionths of a second', s: (v, d) => num(v, d) + ' seconds', min: v => num(v) + ' minutes', h: v => num(v) + ' hours', d: v => num(v) + ' days', y: n => n + ' years',
  age: (y, s) => s < 90 ? s1(Math.floor(s), 'second') : s < 5400 ? s1(Math.floor(s / 60 + .01), 'minute') : s < 129600 ? s1(s / 3600, 'hour') : y < 1 ? s1(y * 365.25, 'day') : y < 1e6 ? s1(y, 'year') : y < 1e9 ? (y < 1e7 ? (y / 1e6).toFixed(1) : num(three(y / 1e6))) + ' million years' : y < 1e12 ? (y < 2e10 ? (y / 1e9).toFixed(1) : num(three(y / 1e9))) + ' billion years' : (y < 1e13 ? (y / 1e12).toFixed(1) : num(three(y / 1e12))) + ' trillion years',
};
// East Asian numbers go by ten thousands. from: where the first of these words sets in; u: ten thousand, a hundred million, a trillion
const four = ({ u, from, comma }) => w => { const v = three(w), n = (x, d) => { const t = num(x, d); return comma ? t : t.replace(/^(\d),/, '$1'); }; return v < from ? n(v) : v < 1e8 ? n(v / 1e4, v < 1e5 ? 1 : 0) + u[0] : v < 1e12 ? n(v / 1e8, v < 1e9 ? 1 : 0) + u[1] : n(v / 1e12, v < 1e13 ? 1 : 0) + u[2]; };
const units = d => { const big = four(d), w = d.unit, f = (k, n) => { const t = w[k].replace('{0}', n); return d.gap ? t.replace(d.gap, '$1\u00a0') : t; }; return {
  big, m: v => f('m', num(v)), km: n => f('km', n), ly: n => f('ly', n), ns: v => f('ns', num(v)), us: v => f('us', num(v)), s: (v, k) => f('s', num(v, k)), min: v => f('min', num(v)), h: v => f('h', num(v)), d: v => f('d', num(v)), y: n => f('y', n),
  age: (y, s) => s < 90 ? f('s', Math.floor(s)) : s < 5400 ? f('min', Math.floor(s / 60 + .01)) : s < 129600 ? f('h', Math.round(s / 3600)) : y < 1 ? f('d', Math.round(y * 365.25)) : f('y', big(y)) }; };
let N = EN;
export const big = v => N.big(v);
export const span = km => km < 1 ? N.m(km * 1e3) : km < .12 * LY ? N.km(N.big(km)) : N.ly(km / LY < 10 ? num(km / LY, 1) : N.big(km / LY));
export const light = km => { const s = km / 299792.458; return s < 2e-6 ? N.ns(s * 1e9) : s < 1e-3 ? N.us(s * 1e6) : s < 1 ? N.s(s, 2) : s < 90 ? N.s(s, s < 10 ? 1 : 0) : s < 5400 ? N.min(s / 60) : s < 172800 ? N.h(s / 3600) : s < 3e7 ? N.d(s / 86400) : N.y(N.big(s / 31557600)); };
export const spell = l => l >= 15 ? N.y(`10<sup>${Math.round(l)}</sup>`) : N.age(10 ** l, 10 ** l * 31557600);

const home = new Map();                                                                 // the page's own English, kept for the way back
function write() {
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = tr(e.dataset.t);
  for (const e of document.querySelectorAll('[data-a]')) { e.dataset.a ||= e.ariaLabel; e.ariaLabel = tr(e.dataset.a); }
  for (const e of document.querySelectorAll('[data-h]')) { if (!home.has(e)) home.set(e, e.innerHTML); e.innerHTML = D?.html[e.dataset.h] ?? home.get(e); }
  document.title = tr('To Scale: Earth to the edge of the observable universe');
}
let turn = 0;
export async function speak(code) {
  const me = ++turn; let d = null;
  if (code !== 'en') { try { d = (await import(`./lang/${code}.js`)).default; await Promise.race([document.fonts.load(`400 20px "${FACE[code]}"`, d.words.Begin), new Promise(r => setTimeout(r, 2500))]); } catch (e) { console.warn('language: ' + e.message); code = 'en'; d = null; } }
  if (me !== turn) return; D = d; N = d ? units(d) : EN; lang = root.lang = code; write(); for (const f of calls) f(code); root.classList.remove('wait');
  const r = document.querySelector(`#lang [value=${code}]`); if (r) r.checked = true;
}
export function choose(code) { try { localStorage.setItem('lang', code); } catch { /* private window: the browser's own preference again next time */ } const u = new URL(location.href); if (u.searchParams.has('lang')) { u.searchParams.set('lang', code); history.replaceState(null, '', u); } return speak(code); }
document.getElementById('lang').onchange = e => choose(e.target.value);
speak(root.lang);
