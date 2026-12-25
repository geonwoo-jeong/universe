// Names and rings at things in the picture: a familiar measure beside a strange one, or the one point of light that would otherwise be missed.
// tags(f, app, show) gives the page a list of [id, label, [x, y] in pixels, shown, radius in pixels, { ring, side: where the name should stand if there is room }]; the page fades them in and out.
import { V } from './math.js';
import { bodies, AU, LY } from './journey.js';
import { MOON_POS } from './descent.js';
import { starAt } from './lastsky.js';
const NEPTUNE = 30.07 * AU, EARTH = [0, 0, 0];
export function tags(f, app, show) {
  const T = f.cam.T, out = [], on = (a, b) => T > a && T < b, put = (id, label, p, shown, r, o) => { const q = app.project(p); out.push([id, label, q, shown && !!q, r, o]); }, px = (r, p) => app.pixels(r, f, p);
  if (on(155, 164) && show.grain) put('grain', 'Earth, to scale', show.grain, on(157.2, 161.4), Math.max(9, px(6371, show.grain) + 5), { ring: true });
  if (on(179, 187)) put('oursun', 'The Sun', bodies.sun.pos, on(181, 184.9), 9, { ring: false });
  if (on(190, 206) && show.pair) { const { w, e } = show.pair, far = T > 202.0, s = show.pair.k > .02; put('siriusb', 'Sirius B', w, s && on(193.4, 204.4), Math.max(far ? 8 : 0, px(5850, w)), { ring: false, side: 'above' }); put('ghost', 'Earth', e, s && on(193.8, 200.7), px(6371, e), { ring: false, side: 'below' }); }
  if (on(216, 231)) put('siriusa', 'Sirius A', bodies.sirius.pos, on(220.6, 228.6), 10, { ring: false });
  if (on(305, 318)) put('orbit87', '', bodies.m87bh.pos, on(307, 315.4), px(NEPTUNE, bodies.m87bh.pos), { ring: true });
  if (on(326, 337)) put('orbit618', '', bodies.ton618.pos, on(328.4, 335), Math.max(3.5, px(NEPTUNE, bodies.ton618.pos)), { ring: true });
  if (on(424, 434)) { const a = bodies.andromeda.pos, m = bodies.milkyway.pos; put('and', 'Andromeda', a, on(425.2, 432.6), Math.max(12, px(44000 * LY, a)), { ring: true }); put('ours', 'The Milky Way', m, on(425.2, 432.0), px(30000 * LY, m), { ring: false }); }
  if (T > 602) {
    put('way', 'Home', EARTH, on(630.6, 633.4), 10, { ring: true });
    if (f.dot) put('dot', '', f.dot, on(669.7, 672.4), 11, { ring: true });
    if (on(684, 690)) { const a = app.project(EARTH), b = app.project(MOON_POS), apart = a && b && Math.hypot(a[0] - b[0], a[1] - b[1]) > 64; put('blue', 'Earth', EARTH, on(685.9, apart ? 688.2 : 687.4), 10, { ring: false, side: 'left' }); put('grey', 'Moon', MOON_POS, apart && T < 688.6, Math.max(8, px(1737, MOON_POS)), { ring: false }); }
  }
  if (T > 712) for (const [id, name] of [['sirius', 'Sirius'], ['betelgeuse', 'Betelgeuse'], ['rigel', 'Rigel']]) put('sky' + id, name, V.mad(f.pos, starAt(id), 1e9), on(713.9, 717.0), 7, { ring: false });      // three of the stars the film has been to
  return out;
}
