// Quanto rende una gara, e i premi che si pagano una volta sola. Funzioni pure; le cifre stanno in constants.js.
import { COIN_PAY, CUP_PAY, MODE, ONCE_PAY, RELIC_GRADES, TICK } from '../constants.js';

/** Una battaglia o una prova in arena vale una gara intera se dura almeno così; sotto, in proporzione. */
export const FULL_ARENA = 90 * TICK;

/** Parte di gara intera percorsa dalla riga: a giri, o a tempo dove i giri non ci sono. */
function share(outcome, row) {
  if (outcome.mode === MODE.BATTLE || outcome.mode === MODE.CRYSTALS) return Math.min(1, outcome.ticks / FULL_ARENA);
  // Nell'eliminazione chi esce al primo taglio ha corso quasi un giro: conta quello in cui è uscito.
  return Math.min(1, Math.max(row.laps.length, row.out || 0) / COIN_PAY.laps);
}

/** Monete della riga `idx` → {picked: raccolte che contano, place: premio per la posizione, total}. */
export function raceCoins(outcome, idx) {
  const row = outcome.rows.find((r) => r.idx === idx), part = outcome.complete && row ? share(outcome, row) : 0;
  const foes = outcome.rows.length - 1, alone = foes < 1, { cap, byRank, fewFoes, aloneCap } = COIN_PAY, last = byRank.length - 1;
  if (!part) return { picked: 0, place: 0, total: 0 };
  const picked = Math.min(row.coins, Math.round((alone ? aloneCap : cap) * part));
  const place = alone ? 0 : Math.round(byRank[foes < fewFoes ? last : Math.min(last, row.rank - 1)] * part);
  return { picked, place, total: picked + place };
}

/** Che cosa ha conquistato in tutto un account, una voce per premio: {chiave: monete}. */
export function dues(account) {
  const out = {}, giro = account.giro || {}, won = (table) => Object.keys(table || {}).filter((id) => table[id]);
  for (const [id, t] of Object.entries(account.trophies)) out[`coppa:${id}`] = CUP_PAY[t.rank - 1] || 0;
  for (const id of won(giro.trophies)) out[`trofeo:${id}`] = ONCE_PAY.trophy;
  for (const id of [...won(giro.tokens), ...won(giro.crystals)]) out[`gettone:${id}`] = ONCE_PAY.token;
  for (const id of won(giro.relics)) out[`reliquia:${id}`] = ONCE_PAY.relic * Math.min(RELIC_GRADES.length, giro.relics[id].grade || 0);
  for (const id of won(giro.gems)) out[`gemma:${id}`] = ONCE_PAY.gem;
  return out;
}

/**
 * Salda i premi non ancora pagati → {wallet, paid: [{id, n}]}. Di un premio migliorato si paga la differenza; ripeterlo non dà
 * nulla, quindi vale sia dopo ogni gara sia la prima volta che si apre un salvataggio con le coppe già vinte.
 */
export function settle(account) {
  let { wallet } = account;
  const paid = [];
  for (const [id, due] of Object.entries(dues(account))) {
    const n = due - (wallet.paid[id] || 0);
    if (n <= 0) continue;
    wallet = { ...addCoins(wallet, n), paid: { ...wallet.paid, [id]: due } };
    paid.push({ id, n });
  }
  return { wallet, paid };
}

export const addCoins = (wallet, n) => ({ ...wallet, coins: wallet.coins + n, earned: wallet.earned + n });
