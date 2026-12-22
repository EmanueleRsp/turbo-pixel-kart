// Carattere e bravura: dalla scheda del pilota e da `skill` ai numeri che la guida usa.
import { CC, MODE } from '../../constants.js';
import { clamp, lerp } from '../../math.js';

// aggr: cerca il contatto e spara presto · drift: ama derapare · greed: devia per monete e scatole ·
// cuts: tenta le scorciatoie · calm: conserva gli oggetti come scudo · lane: corsia preferita (−1 sinistra, 1 destra)
const PILOTS = {
  gatto:    { aggr: 0.5,  drift: 0.6, greed: 0.6, cuts: 0.6, calm: 0.5, lane: 0 },
  rana:     { aggr: 0.3,  drift: 0.5, greed: 0.9, cuts: 0.7, calm: 0.6, lane: -0.5 },
  robot:    { aggr: 0.6,  drift: 0.4, greed: 0.4, cuts: 0.4, calm: 0.8, lane: 0.2 },
  volpe:    { aggr: 0.5,  drift: 1,   greed: 0.5, cuts: 0.9, calm: 0.3, lane: 0.5 },
  polpo:    { aggr: 0.6,  drift: 0.6, greed: 0.8, cuts: 0.8, calm: 0.4, lane: -0.3 },
  orso:     { aggr: 1,    drift: 0.3, greed: 0.4, cuts: 0.4, calm: 0.3, lane: 0.3 },
  drago:    { aggr: 0.8,  drift: 0.8, greed: 0.3, cuts: 0.7, calm: 0.2, lane: 0 },
  pinguino: { aggr: 0.25, drift: 0.7, greed: 0.7, cuts: 0.5, calm: 0.9, lane: -0.1 },
};
export const pilotOf = (k) => PILOTS[k.char] || PILOTS.gatto;

const ELASTIC = 0.06;          // correzione massima dell'andatura
const ELASTIC_FREE = 160;      // distacco entro cui non c'è nessuna correzione
const ELASTIC_FULL = 1500;     // e oltre cui è piena

/** Stato iniziale del bot: solo numeri e valori semplici, perché finisce nelle istantanee. */
export function createBrain(race, k) {
  const { rng } = race, skill = clamp(k.skill ?? 0.6, 0, 1), p = pilotOf(k);
  return {
    pace: basePace(race, skill), form: rng.range(-0.088, 0.03),
    think: k.idx % 8,                                   // sfasati: non ragionano tutti nello stesso tick
    go: startMoment(rng, skill),
    rail: 0, i: k.seg | 0, cut: -1, cutAsk: -1,         // binario seguito, campione, scorciatoia decisa, ultima valutata
    want: 0, off: 0, bias: p.lane * 16 + rng.range(-12, 12), // corsia scelta, corsia attuale, corsia preferita
    dir: 0, dirT: 0, over: 0, noDrift: 0,               // derapata voluta, da quanto, saturazione, attesa dopo un rilascio
    slip: 0, slipKind: '', nextSlip: rng.range(3, 14) * 60, // errore in corso e prossimo errore
    stuck: 0, back: 0, backDir: 1, jams: 0,             // incastri
    trick: 0,                                           // tick che mancano all'acrobazia (−1: fatta o rinunciata)
    btn: 0, rest: 0, hold: 0, ready: 0, had: '', wait: 0, aim: 0, // pulsante degli oggetti
    goal: -1, foe: -1, flee: -1, mood: '', plan: 0, side: 1,
    px: 0, py: 0, spotT: 0, roam: 0, pivot: 0, way: -1, wayT: 0,                   // battaglia: uscita dai punti in cui ci si è impantanati
  };
}

function basePace(race, skill) {
  const cc = (CC[race.config.cc] || CC[100]).bot;
  return cc * (race.config.mode === MODE.BATTLE ? lerp(0.86, 1, skill) : lerp(0.82, 0.985, skill * skill));
}

/** Conto alla rovescia residuo a cui premere: i bravi centrano la partenza razzo, gli altri tardano o ingolfano. */
function startMoment(rng, skill) {
  const roll = rng.next();
  if (roll < 0.22 + 0.68 * skill) return Math.round(rng.range(lerp(60, 84, skill), 116));
  return Math.round(roll > 1 - 0.1 * (1 - skill) ? rng.range(124, 150) : rng.range(8, 54));
}

/** Andatura: bravura, forma del giorno ed elastico sul distacco dagli umani ancora in gara. */
export function updatePace(race, k) {
  const ai = k.ai;
  let lead = -Infinity, tail = Infinity;
  for (const o of race.karts) if (!o.bot && !o.finished && !o.out) { lead = Math.max(lead, o.prog); tail = Math.min(tail, o.prog); }
  let elastic = 0;
  if (lead > -Infinity && race.config.mode !== MODE.BATTLE) {
    const gap = k.prog > lead ? k.prog - lead : k.prog < tail ? k.prog - tail : 0;
    elastic = -Math.sign(gap) * ELASTIC * clamp((Math.abs(gap) - ELASTIC_FREE) / (ELASTIC_FULL - ELASTIC_FREE), 0, 1);
  }
  ai.pace = basePace(race, clamp(k.skill ?? 0.6, 0, 1)) * (1 + ai.form) * (1 + elastic);
}

const SLIPS = ['largo', 'largo', 'distratto', 'dritto'];
/** Errori umani: ogni tanto si va larghi, ci si distrae o si dimentica di derapare. */
export function updateSlip(race, k) {
  const ai = k.ai, skill = clamp(k.skill ?? 0.6, 0, 1);
  if (ai.slip > 0) { ai.slip--; if (!ai.slip) ai.slipKind = ''; return; }
  if (--ai.nextSlip > 0) return;
  ai.slipKind = race.rng.pick(SLIPS);
  ai.slip = Math.round(race.rng.range(20, 50) * (1.5 - skill));
  ai.side = race.rng.next() < 0.5 ? -1 : 1;
  ai.nextSlip = Math.round(race.rng.range(5, 13) * 60 * (0.5 + 2.6 * skill * skill));
}
