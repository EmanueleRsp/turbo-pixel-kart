// Conta ciò che succede in una gara e ne scrive l'esito. È l'unico posto che lo fa: da qui dipendono statistiche, premi e
// caselle, da soli, sullo stesso schermo e in LAN. Contratto: docs/CONTRATTI.md, sezione 11.
import { PHASE } from '../constants.js';
import { hashCode } from '../hash.js';
import { relicClock } from '../sim/rules/crates.js';

/** Quota di gara guidata sotto la quale una persona non conta come avversario né si prende il risultato: ha guidato il computer. */
export const DROVE_MIN = 0.6;

const COUNT = {
  coin: (r, e) => { r.coins += e.coin === undefined ? e.n ?? 1 : 1; },   // una moneta di pista è una, anche quando a chi rincorre ne dà tre
  itemHit: (r, e) => { r.hitsTaken++; if (e.by >= 0 && e.by !== e.k) r.hitsBy[e.by] = (r.hitsBy[e.by] || 0) + 1; },
  rivalHit: (r, e) => COUNT.itemHit(r, e),
  itemUse: (r) => { r.itemsUsed++; },
  miniTurbo: (r, e) => { if (r.drifts[e.lv - 1] !== undefined) r.drifts[e.lv - 1]++; },
  fall: (r) => { r.falls++; },
  finalLap: (r, e, k) => { r.rankLastLap = k.rank; },
};

/** Lettere, casse e cristalli di una riga. */
function trialOf(race, k) {
  const { rules } = race.config, { rule } = race, taken = (list) => list.reduce((n, d) => n + (d ? 1 : 0), 0);
  return {
    letters: rules?.letters && !k.bot ? taken(rule.got) : 0,
    crates: rules?.crates ? { broken: taken(rule.broken), all: rule.broken.every(Boolean), ticks: k.finished ? relicClock(race, k) : null } : null,
    crystals: rules?.crystals ? taken(rule.got) : null,
  };
}

export function createTally(race) {
  const counts = race.karts.map(() => ({
    coins: 0, hitsTaken: 0, hitsBy: {}, itemsUsed: 0, drifts: [0, 0, 0], falls: 0, rankLastLap: null, worstRank: 0,
    ticks: 0, human: 0, closed: false,
  }));
  let flag = null;

  return {
    /** Da chiamare dopo ogni `race.step()`: legge gli eventi di quel tick. */
    step() {
      if (race.phase === PHASE.COUNTDOWN) return;
      for (const e of race.events) {
        const r = counts[e.k];
        if (r && !r.closed) COUNT[e.type]?.(r, e, race.karts[e.k]);
      }
      const over = race.phase === PHASE.FINISHED;
      if (over && flag === null) flag = race.tick;
      for (const k of race.karts) {
        const r = counts[k.idx];
        if (r.closed) continue;
        r.ticks++;
        if (!k.bot) r.human++;
        // La posizione al via la decide la griglia: conta dal primo giro finito in poi.
        if (k.lapTimes.length) r.worstRank = Math.max(r.worstRank, k.rank);
        if (k.finished || k.out || over) r.closed = true;
      }
    },

    /**
     * `people`: [{idx, seat, account, name}] le persone a questo computer (in LAN tutte, col loro codice).
     * `table`: {id: {place, points}}, la classifica finale della coppa quando questa era la sua ultima gara.
     */
    outcome({ id, kind, skill = null, context = null, people = [], table = null }) {
      const { config } = race, order = race.standings(), bots = config.players.some((p) => p.bot);
      const { rules = null } = config;
      return {
        v: 1, id, kind, mode: config.mode, rules, trackId: config.trackId, cc: config.cc, mirror: config.mirror, laps: config.laps, items: config.items,
        skill: bots ? skill : null, ticks: (flag ?? race.tick) - race.goTick, complete: race.phase === PHASE.FINISHED, context,
        rows: order.map((idx, i) => {
          const k = race.karts[idx], c = counts[idx], who = people.find((p) => p.idx === idx), ticks = k.finished ? k.finishTick - race.goTick : null;
          return {
            idx, id: k.id, name: who?.name || k.name, account: who?.account || null, tag: who?.account ? hashCode(who.account) : null,
            char: k.char, body: k.body, bot: !!config.players[idx].bot, team: k.team ?? null, seat: who?.seat ?? -1,
            rank: i + 1, finished: !!k.finished, ticks, late: k.lateTick && flag !== null ? k.lateTick - flag : null, laps: [...k.lapTimes],
            out: k.outRound || null, quit: !!k.quit, score: k.score || 0, drove: c.ticks ? Math.round((c.human / c.ticks) * 1000) / 1000 : 0,
            coins: c.coins, hitsTaken: c.hitsTaken, hitsBy: { ...c.hitsBy }, itemsUsed: c.itemsUsed, drifts: [...c.drifts], falls: c.falls,
            rankLastLap: c.rankLastLap, worstRank: c.worstRank || i + 1, ...trialOf(race, k), cup: table?.[k.id] || null,
          };
        }),
      };
    },
  };
}

/** Una persona che ha guidato davvero: solo lei conta come avversario e solo lei si prende il risultato. */
export const drove = (row) => !row.bot && !row.quit && row.drove >= DROVE_MIN;

/** Quanti avversari forti ha avuto la riga `row`: i bot della bravura chiesta e le persone che non si sono ritirate, anche se il tempo per gli ultimi è scaduto. */
export const strongFoes = (outcome, row, skill) => outcome.rows.filter((r) => r !== row && (r.bot ? outcome.skill === skill : drove(r))).length;
