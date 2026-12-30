// Eliminazione: a ogni giro escono gli ultimi due a tagliare il traguardo, finché ne resta uno. Si lotta fino alla riga: il taglio arriva quando passa l'ultimo che si salva.
import { KNOCKOUT_PER_LAP, TICK } from '../../constants.js';
import { takeOut } from '../retire.js';

/** Con `config.endAlone` la gara si chiude tanto dopo che è uscita l'ultima persona: in rete nessuno può mandare avanti veloce. */
export const ALONE_TICKS = 12 * TICK;

/** Giri che servono perché di `n` kart ne resti uno. */
export const knockoutLaps = (n) => Math.max(1, Math.ceil((n - 1) / KNOCKOUT_PER_LAP));

export const shape = (config) => ({ ...config, laps: knockoutLaps(config.players.length) });

/** `round`: tagli già fatti; `cut`: chi è sotto la riga adesso; `aloneT`: da quanto non corre più nessuna persona. */
export const init = (race) => ({ round: 0, cut: cutOf(race), aloneT: 0 });

const lapsDone = (race, k) => (k.finished ? race.config.laps : k.lap - 1);

/** Chi corre ancora, dal primo all'ultimo, e quanti di loro si salvano al prossimo taglio. */
function field(race) {
  const alive = race.karts.filter((k) => !k.out && !k.finished).sort((a, b) => a.rank - b.rank);
  return { alive, safe: Math.max(race.karts.some((k) => k.finished) ? 0 : 1, alive.length - KNOCKOUT_PER_LAP) };
}
/** Chi uscirebbe se si restasse in quest'ordine, dal meno indietro. Si ricava dai kart, quindi vale anche in rete. */
export function cutOf(race) { const { alive, safe } = field(race); return alive.slice(safe).map((k) => k.idx); }
/** L'ultimo che si salva: quando chiude il giro, chi gli sta dietro è fuori. null se non corre più nessuno. */
export function lastSafe(race) { const { alive, safe } = field(race); return alive[safe - 1] || null; }

export function step(race) {
  const { rule, karts } = race;
  if (race.phase !== 'racing') return;
  const won = karts.some((k) => k.finished), last = lastSafe(race);
  rule.cut = cutOf(race);
  if (won ? karts.some((k) => !k.out && !k.finished) : last && lapsDone(race, last) > rule.round) {
    // Finita la gara non resta nessuno in bilico: chi non ha vinto è fuori.
    const round = rule.round = won ? race.config.laps : rule.round + 1, gone = won ? karts.filter((k) => !k.out && !k.finished).map((k) => k.idx) : rule.cut;
    for (const idx of gone) dismiss(race, karts[idx], round);
    rule.cut = cutOf(race);
  }
  rule.aloneT = karts.some((k) => !k.out && !race.config.players[k.idx].bot) || race.config.players.every((p) => p.bot) ? 0 : rule.aloneT + 1;
}

function dismiss(race, k, round) {
  takeOut(race, k);
  k.outRound = round;
  race.emit('eliminated', { k: k.idx, round });
}

/** Se qualcuno si è ritirato può restarne uno solo prima dell'ultimo giro: ha vinto, non gli si fanno finire i giri da solo. */
const lastStanding = (race) => race.karts.some((k) => k.quit) && race.karts.filter((k) => !k.out).length === 1;

export const over = (race) => race.karts.every((k) => k.out || k.finished) || lastStanding(race) || (!!race.config.endAlone && race.rule.aloneT > ALONE_TICKS);

/** Prima chi ha tagliato il traguardo, poi chi corre ancora, poi gli eliminati dall'ultimo uscito al primo. */
export function rank(race) {
  const { karts } = race, place = new Array(karts.length).fill(karts.length);
  race.finishOrder.forEach((idx, i) => { place[idx] = i; });
  return karts.map((k) => k.idx).sort((a, b) => place[a] - place[b] || karts[a].out - karts[b].out
    || (karts[b].outRound || 0) - (karts[a].outRound || 0) || karts[b].prog - karts[a].prog || a - b);
}
