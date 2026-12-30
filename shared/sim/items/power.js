// Oggetti potenziati: chi usa un oggetto con le monete al massimo ne ottiene la versione potente. La regola sta tutta qui; i numeri
// in tuning.js (POWER). Le monete non si spendono: conta averle nel momento in cui l'oggetto parte o colpisce.
// Contratto: docs/CONTRATTI.md, «Oggetti potenziati».
import { MAX_COINS, MODE } from '../../constants.js';

/** Oggetti che hanno una versione potente; tripli e jolly la passano a ogni pezzo che lanciano. */
export const POWERED = new Set(['cassa', 'scudo', 'ampolla', 'bomba', 'cacciatore', 'disco', 'buccia', 'peperone', 'stella', 'razzo', 'fulmine',
  'inchiostro', 'megafono', 'corona', 'buccia3', 'disco3', 'cacciatore3', 'peperone3', 'peperoneoro', 'otto', 'velo']);

/** Segni in kart.pow: quale effetto in corso è potente. Ogni segno cade da sé quando l'effetto finisce. */
export const POW = Object.freeze({ stella: 1, razzo: 2, peperoneoro: 4, scatto: 8, scudo: 16, nuvola: 32, inchiostro: 64, fulmine: 128, botta: 256, velo: 512 });
const LASTS = [
  [POW.stella, (k) => k.starT > 0], [POW.razzo, (k) => k.bulletT > 0], [POW.peperoneoro, (k) => k.pepperT > 0],
  [POW.scatto, (k) => k.boostT > 0 && k.boostKind === 'pepper'], [POW.scudo, (k) => k.shieldT > 0], [POW.nuvola, (k) => k.cloudT > 0],
  [POW.inchiostro, (k) => k.inkT > 0], [POW.fulmine, (k) => k.shrinkT > 0], [POW.botta, (k) => k.spinT > 0],
  [POW.velo, (k) => k.veilT > 0],
];

/** Nella prova a tempo no: i peperoncini valgono sempre uguale, altrimenti i tempi non si confrontano. */
export const powerOn = (config) => config.power !== false && config.items !== false && config.mode !== MODE.TRIAL;
/** In questo momento gli oggetti del kart partono potenti. */
export const isPowered = (race, k) => !!k && k.coins >= MAX_COINS && powerOn(race.config);
/** L'oggetto che ha in mano partirebbe potente: è la casella dorata, per il HUD e per i bot. */
export const powersUp = (race, k, id) => POWERED.has(id) && isPowered(race, k);

/** L'effetto è potente. Vale solo mentre dura: chi chiede guarda prima il suo contatore. */
export const hasPow = (k, bit) => (k.pow & bit) !== 0;
export function setPow(k, bit, on) { k.pow = on ? k.pow | bit : k.pow & ~bit; }

/** A fine tick: via i segni di ciò che è finito, e l'avviso a chi arriva al massimo delle monete. */
export function stepPower(race, k, ks) {
  if (k.pow) for (const [bit, on] of LASTS) if (k.pow & bit && !on(k)) k.pow &= ~bit;
  const rich = !k.out && !k.finished && isPowered(race, k);
  if (rich && !ks.rich) race.emit('powerUp', { k: k.idx });
  ks.rich = rich;
}

/**
 * Il vantaggio dei potenziati va a chi è davanti e trova le monete per primo: nella seconda metà del gruppo ogni moneta raccolta in pista
 * vale di più, finché non si è al massimo. Restituisce quante ne dà.
 */
export function coinWorth(race, k) {
  if (!powerOn(race.config) || k.coins >= MAX_COINS || !rearHalf(race, k)) return 1;
  return REAR_COIN;
}
export const REAR_COIN = 3;
/** Posizione tra chi corre ancora, oltre la metà del gruppo. */
function rearHalf(race, k) {
  let n = 0, ahead = 0;
  for (const o of race.karts) if (!o.out && !o.finished) { n++; if (o.rank < k.rank) ahead++; }
  return ahead >= Math.ceil(n / 2);
}
