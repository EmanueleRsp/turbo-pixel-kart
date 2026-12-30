// Stato extra degli oggetti: race.itemState, JSON semplice salvato negli snapshot. Più i predicati sui kart.
import { MODE, NO_INPUT, PHASE } from '../../constants.js';
import { mates } from '../teams.js';
import { POW, hasPow } from './power.js';

const TIMERS = ['starT', 'shrinkT', 'bulletT', 'inkT', 'ghostT', 'plantT', 'pepperT', 'crateT', 'shieldT', 'cloudT', 'veilT'];
export const INK_WASH = 6; // con un turbo attivo l'inchiostro se ne va così tante volte più in fretta

const blankKart = () => ({
  btn: false,      // pulsante al tick prima
  cd: 0,           // attesa prima del prossimo colpo a raffica
  fireT: 0,        // tempo residuo delle palle di fuoco
  ottoT: 0,        // tempo residuo del jolly
  honk: 0,         // attesa prima del prossimo colpo di clacson
  held: 0,         // tick consecutivi di pulsante premuto
  biteT: 0, dashT: 0,
  leap: null,      // in volo con la molla, o appena sceso (`down`) {t: tick, hole: ha scavalcato un vuoto, far: strada fatta, s, prog, safeS: da dove, …}
  crateBy: -1,     // di chi è la cassa che ha in testa
  rocket: null,    // razzo in corso {t: tick dalla partenza}
  rich: false,     // monete al massimo al tick prima: l'avviso degli oggetti potenziati suona una volta sola
  last: {},        // valore dei timer alla fine del tick prima
});

export function resetState(race) {
  race.itemState = { goTick: -1, boltUntil: 0, k: (race.karts || []).map(blankKart) };
  return race.itemState;
}
export const itemState = (race) => race.itemState || resetState(race);
export function kartState(race, k) {
  const st = itemState(race);
  while (st.k.length <= k.idx) st.k.push(blankKart());
  return st.k[k.idx];
}

export const inputOf = (race, k) => (race.inputs && race.inputs[k.idx]) || k.input || NO_INPUT;
export const isBattle = (race) => race.config.mode === MODE.BATTLE;
/** Ancora in gara: né arrivato né eliminato. */
export const isActive = (k) => !k.out && !k.finished;
/** Si può toccare: chi è intangibile non consuma nemmeno l'oggetto che attraversa. */
export const isSolid = (k) => isActive(k) && !(k.respawnT > 0) && !(k.ghostT > 0);
/** Prova dei cristalli finita: i kart si fermano da sé, e dietro il cartello non scoppia più niente addosso a nessuno. */
export const isParked = (race) => race.config.mode === MODE.CRYSTALS && race.phase === PHASE.FINISHED;
export const isJuggernaut = (k) => k.starT > 0 || k.bulletT > 0;

/** Primo tra chi è ancora in gara, o null. */
export function leaderOf(race) {
  let best = null;
  for (const k of race.karts) if (isActive(k) && (!best || k.rank < best.rank)) best = k;
  return best;
}
/** Avversari colpiti dagli oggetti a distanza: chi è davanti, oppure tutti in battaglia (mai i compagni). */
export const rivalsAhead = (race, k) =>
  race.karts.filter((o) => o !== k && isActive(o) && !mates(o, k) && (isBattle(race) || o.rank < k.rank));

/**
 * Scala i timer degli effetti. Anche stepKart può farlo (gli serve per la previsione in rete):
 * si scala solo se il valore è rimasto quello lasciato a fine tick, così non scorre mai doppio.
 */
export function tickTimers(race, k, ks) {
  const had = ks.last;
  for (const f of TIMERS) {
    let v = k[f] || 0;
    if (v > 0 && v === had[f] && !(f === 'shieldT' && hasPow(k, POW.scudo))) v--; // la bolla potente aspetta il suo colpo
    if (f === 'inkT' && v > 0 && k.boostT > 0) v -= INK_WASH;
    if (f === 'shieldT' && v === 0 && had[f] > 0 && k[f] > 0) race.emit('shieldEnd', { k: k.idx });
    k[f] = v > 0 ? v : 0;
  }
  if (had.starT > 0 && !k.starT) race.emit('starEnd', { k: k.idx });
}
export function rememberTimers(k, ks) {
  for (const f of TIMERS) ks.last[f] = k[f] || 0;
}
