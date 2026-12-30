// L'unico punto che registra una gara: dall'esito a ciò che ogni account di questo computer si porta a casa.
// Vale uguale da soli, sullo stesso schermo e in LAN. Contratto: docs/CONTRATTI.md, sezione 11.
import { CUPS, MEDALS } from '/shared/constants.js';
import { drove } from '/shared/progress/tally.js';
import { addToStats } from '/shared/progress/stats.js';
import { shinyTile, SHINY_TRACKS } from '/shared/progress/shiny.js';
import { trophyOf, betterTrophy } from '/shared/progress/cups.js';
import { raceCoins, settle, addCoins } from '/shared/progress/coins.js';
import { medalOf } from '/shared/progress/medals.js';
import { FEATS, newFeats, featsDone } from '/shared/progress/feats.js';
import { SEEN_MAX } from './account.js';
import { campaign, kartsOf } from './own.js';

/** Le statistiche, e i kart che si vincono contando le gare. */
function stats(account, outcome, row) {
  const change = { stats: addToStats(account.stats, outcome, row.idx) }, had = kartsOf(account);
  return { change, items: kartsOf({ ...account, ...change }).filter((id) => !had.includes(id)).map((id) => ({ kind: 'kart', id, n: 1 })) };
}

function shiny(account, outcome, row) {
  const tile = shinyTile(outcome, row.idx), had = account.shiny[row.char] || [];
  if (!tile || had.includes(tile.trackId)) return null;
  const now = [...had, tile.trackId];
  return {
    change: { shiny: { ...account.shiny, [tile.char]: now } },
    items: [{ kind: 'shiny', id: tile.trackId, char: tile.char, n: now.filter((t) => SHINY_TRACKS.includes(t)).length, total: SHINY_TRACKS.length }],
  };
}

/** Le coppe si vincono contro il computer: in LAN gli avversari li decide chi ospita, quindi non danno trofei. */
function cup(account, outcome, row) {
  const c = outcome.context?.cup;
  if (!c?.last || !row.cup || outcome.kind === 'lan' || outcome.context.event) return null;   // la coppa di una gemma non è una coppa: ci pensa la campagna
  const id = `${c.id}:${c.cls}`, real = CUPS.find((e) => e.id === c.id), trophy = real && trophyOf(row.cup.place, row.cup.points, real.tracks.length);   // la serata si gioca per il podio
  if (!trophy || !betterTrophy(trophy, account.trophies[id])) return null;
  return { change: { trophies: { ...account.trophies, [id]: trophy } }, items: [{ kind: 'coppa', id, n: trophy.rank, total: trophy.stars }] };
}

function medal(account, outcome, row) {
  const n = medalOf(outcome, row.idx), id = outcome.trackId;
  if (n <= (account.medals[id] || 0)) return null;
  return { change: { medals: { ...account.medals, [id]: n } }, items: [{ kind: 'medaglia', id, n, total: MEDALS.length }] };
}

function feats(account, outcome, row) {
  const ids = newFeats(account, outcome, row.idx), had = featsDone(account).length;
  if (!ids.length) return null;
  return {
    change: { feats: { ...account.feats, ...Object.fromEntries(ids.map((id) => [id, true])) } },
    items: ids.map((id, i) => ({ kind: 'impresa', id, n: had + i + 1, total: FEATS.length })),
  };
}

/** La paga della gara, e i premi una tantum che i passi prima di questo hanno appena fatto vincere. */
function coins(account, outcome, row) {
  const pay = raceCoins(outcome, row.idx), items = [];
  let wallet = account.wallet;
  if (pay.total) { wallet = addCoins(wallet, pay.total); items.push({ kind: 'monete', id: 'gara', n: pay.total, total: wallet.coins, picked: pay.picked, place: pay.place }); }
  const due = settle({ ...account, wallet });
  for (const { id, n } of due.paid) items.push({ kind: 'monete', id, n, total: due.wallet.coins });
  return items.length ? { change: { wallet: due.wallet }, items } : null;
}

/** In ordine: ognuno riceve l'account già cambiato dai precedenti e restituisce {change, items}, o null se non tocca nulla. */
// Le imprese guardano anche coppe, medaglie e Giro: chi aggiunge un passo lo mette prima di loro. Le monete per ultime: pagano tutto ciò che si è vinto.
const STEPS = [stats, shiny, cup, campaign, medal, feats, coins];

/** Ciò che la riga `row` vale per `account`. Pura: non tocca né l'account né il salvataggio. */
export function rewardsFor(account, outcome, row) {
  const change = {}, items = [];
  for (const step of STEPS) {
    const got = step({ ...account, ...change }, outcome, row);
    if (!got) continue;
    Object.assign(change, got.change);
    items.push(...(got.items || []));
  }
  return { change, items };
}

/**
 * Registra una gara finita → [{account, seat, items: [Reward]}], una voce per ogni persona di questo computer. Un ospite vede
 * che cosa avrebbe guadagnato, senza che resti. Lo stesso esito incassato due volte la seconda non dà nulla.
 */
export function applyOutcome(save, outcome) {
  const out = [];
  if (!outcome?.complete || !Array.isArray(outcome.rows)) return out;
  for (const row of outcome.rows) {
    if (!drove(row) || (!row.account && row.seat < 0)) continue;
    let items = [];
    const done = save.update(row.account, (a) => {
      if (a.seen.includes(outcome.id)) return null;
      const got = rewardsFor(a, outcome, row);
      items = got.items;
      return { ...got.change, seen: [...a.seen, outcome.id].slice(-SEEN_MAX) };
    });
    if (done) out.push({ account: row.account, seat: row.seat, items });
  }
  return out;
}
