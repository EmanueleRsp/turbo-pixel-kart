// Meno botte a catena quando si corre in tanti. Dopo un colpo c'è una tregua: niente altri colpi e gli altri kart gli passano
// attraverso. In battaglia, nei duelli e da soli non cambia nulla: lì le botte sono il gioco, o non ce ne sono.
import { MODE, TICK } from '../constants.js';

/** Protezione minima dopo un colpo, contata da quando si riprendono i comandi. */
export const BRIEF = 2 * TICK;
/** In gara, nel gruppo: abbastanza da riprendere velocità e uscire dalla mischia. */
export const TRUCE = 4 * TICK;
/** Quanto si trasmette di un urto nel gruppo, rispetto a uno a tu per tu. */
const SOFT = 0.8;

export const crowded = (race) => race.config.mode !== MODE.BATTLE && race.karts.length > 2;
export const truceTicks = (race) => (crowded(race) ? TRUCE : BRIEF);
export const shoveOf = (race) => (crowded(race) ? SOFT : 1);
/** Chi è in tregua, o è appena stato rimesso in pista, non si urta e non ferisce chi lo tocca: né con uno scudo né con la bolla. */
export const inTruce = (race, k) => k.invT > 0 && crowded(race);
export const passThrough = (race, a, b) => inTruce(race, a) || inTruce(race, b);
/** Chi attacca rinuncia alla parte lunga della tregua: serve a ripartire, non a colpire senza rischi. */
export function spendTruce(k) { k.invT = Math.min(k.invT, BRIEF); }
