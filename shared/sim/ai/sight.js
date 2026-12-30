// Occhi dei bot in battaglia: chi è invisibile non c'è, a meno di accorgersene da vicinissimo. Chi lo inseguiva va dove l'ha visto
// l'ultima volta e poi cambia bersaglio. In k.ai: eye/eyeT (chi ha notato e per quanto), seenX/seenY (ultima posizione della preda), seekT.
import { angleDiff, clamp, lerp } from '../../math.js';
import { mates } from '../teams.js';
import { SHIMMER, canSee } from '../items/veil.js';

const LOOK = 24;       // tick tra due occhiate a ciò che ha attorno
const NOTICED = 50;    // per quanto segue chi ha notato, prima di doverlo notare di nuovo
const SEEK = 75;       // per quanto cerca nell'ultimo posto in cui l'ha visto
const ARMED = new Set(['disco', 'cacciatore', 'bomba', 'fuoco', 'boomerang', 'peperone', 'peperone3', 'stella', 'disco3', 'cacciatore3', 'pianta', 'molla', 'megafono', 'buccia3', 'ampolla']);

/** Un'arma pronta, o un effetto con cui si fa male. */
export const armed = (k) => k.starT > 0 || k.shieldT > 60 || k.pepperT > 0 || !!k.orbit || (!!k.items[0] && !(k.roulette[0] > 0) && ARMED.has(k.items[0].id));
export const sees = (k, o) => canSee(k, o) || (k.ai.eyeT > 0 && k.ai.eye === o.idx);

/** `o` è armato, vicino e col muso verso `k`. */
export const aimsAt = (o, k, reach) => armed(o) && Math.hypot(o.x - k.x, o.y - k.y) < reach
  && Math.abs(angleDiff(Math.atan2(k.y - o.y, k.x - o.x), o.ang)) < 0.5;
/** Un avversario visibile lo sta puntando. */
export const stalked = (race, k, reach) => race.karts.some((o) => o !== k && !mates(o, k) && !o.out && !(o.respawnT > 0) && sees(k, o) && aimsAt(o, k, reach));

/** Un passo di sguardo: il tremolio di chi è a un palmo, e la preda appena sparita. */
export function watch(race, k) {
  const ai = k.ai, foe = race.karts[ai.foe];
  if (ai.eyeT > 0) ai.eyeT--;
  if ((race.tick + k.idx * 5) % LOOK === 0) for (const o of race.karts) {
    if (o.out || o.respawnT > 0 || canSee(k, o) || Math.hypot(o.x - k.x, o.y - k.y) > SHIMMER) continue;
    if (race.rng.next() < lerp(0.12, 0.45, clamp(k.skill ?? 0.6, 0, 1))) { ai.eye = o.idx; ai.eyeT = NOTICED; }
  }
  if (!foe) { ai.seekT = 0; return; }
  if (sees(k, foe)) { ai.seenX = foe.x; ai.seenY = foe.y; ai.seekT = 0; return; }
  if (ai.seekT === 0 && ai.mood === 'caccia') { ai.seekT = SEEK; return; }
  if (--ai.seekT <= 0 || Math.hypot(ai.seenX - k.x, ai.seenY - k.y) < 45) { ai.foe = -1; ai.seekT = 0; ai.plan = 0; }
}
