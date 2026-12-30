// Spinte dei rivali: spostano, non fermano, e non buttano mai nel vuoto chi poteva restare in strada.
import { surfOf } from '../kart.js';
import { SURF } from '../../constants.js';

const LOOK = 110;
const pit = (track, x, y) => { const s = surfOf(track, x, y); return s === SURF.VOID || s === SURF.WATER; };

/** Dà a `o` una spinta di `pow` unità/s verso (nx,ny); se di là si cade, dall'altra parte, e se si cade da tutte e due appena un tocco. */
export function shove(race, o, nx, ny, pow) {
  let dir = 1;
  if (pit(race.track, o.x + nx * LOOK, o.y + ny * LOOK)) { dir = -1; if (pit(race.track, o.x - nx * LOOK, o.y - ny * LOOK)) pow *= 0.25; }
  o.vx += nx * pow * dir; o.vy += ny * pow * dir;
  o.drift = 0; o.charge = 0; o.driftLv = 0;
  return dir;
}
