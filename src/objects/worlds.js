// Four worlds on the way home: TRAPPIST-1 and its seven planets, Pluto and Charon, Uranus, Mars. Shared tools are in atlas.js.
import { Trappist } from './trappist.js';
import { Pluto } from './pluto.js';
import { Uranus } from './uranus.js';
import { Mars } from './mars.js';
export class Worlds {
  constructor(m) { this.all = { trappist: new Trappist(m), pluto: new Pluto(m), uranus: new Uranus(m), mars: new Mars(m) }; }
  async init(pace) { for (const w of Object.values(this.all)) await w.init?.(pace); }
}
