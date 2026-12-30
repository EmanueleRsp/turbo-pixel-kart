// Ciò che le prove spargono in pista per le persone: lettere, casse, cristalli. Si prende passandoci sopra.
import { KART_R } from '../../constants.js';

const REACH = (KART_R + 15) ** 2, TOP = 30;    // come le scatole: ci si arriva anche sfiorandole, ma non volandoci sopra
const low = (k) => k.z <= TOP;

/** Chiama `take(kart, i)` per ogni posto di `spots` non ancora preso (`done[i]` falso) che una persona in gara sta toccando.
 *  `fits(kart, posto)`: se può prenderlo; di norma basta non volarci sopra. */
export function collect(race, spots, done, take, fits = low) {
  for (const k of race.karts) {
    if (k.bot || k.finished || k.out || k.respawnT > 0) continue;
    for (let i = 0; i < done.length; i++) {
      if (done[i]) continue;
      const p = spots[i], dx = p.x - k.x, dy = p.y - k.y;
      if (dx * dx + dy * dy > REACH || !fits(k, p)) continue;
      done[i] = true;
      take(k, i);
    }
  }
}
export const leftIn = (done) => done.reduce((n, d) => n + (d ? 0 : 1), 0);
