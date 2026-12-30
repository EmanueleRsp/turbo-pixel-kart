// Carattere e bravura: dalla scheda del pilota e da `skill` ai numeri che la guida usa.
import { CC, MODE, PLAIN_CHAR } from '../../constants.js';
import { clamp, lerp } from '../../math.js';
import { tether } from '../duel/index.js';
import { PILOTS } from './persona-own.js';

export const pilotOf = (k) => PILOTS[k.char] || PILOTS[PLAIN_CHAR];

const ELASTIC = 0.06;          // correzione massima dell'andatura
const ELASTIC_FREE = 160;      // distacco entro cui non c'è nessuna correzione
const ELASTIC_FULL = 1500;     // e oltre cui è piena

// Forma del giorno, dalla peggiore: è ciò che sgrana il gruppo. A 200cc la gara dura poco e per avere gli stessi distacchi serve più differenza.
const FORM_LOW = -0.105, FORM_LOW_200 = -0.16;

/** Stato iniziale del bot: solo numeri e valori semplici, perché finisce nelle istantanee. */
export function createBrain(race, k) {
  const { rng } = race, skill = clamp(k.skill ?? 0.6, 0, 1), p = pilotOf(k);
  return {
    pace: basePace(race, skill), form: rng.range(race.config.cc >= 200 ? FORM_LOW_200 : FORM_LOW, 0.03),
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
    eye: -1, eyeT: 0, seenX: 0, seenY: 0, seekT: 0,     // chi è invisibile (sight.js)
    px: 0, py: 0, spotT: 0, roam: 0, pivot: 0, way: -1, wayT: 0,                   // battaglia: uscita dai punti in cui ci si è impantanati
  };
}

const NOVICE = 0.46, NOVICE_DROP = 0.28; // sotto questa bravura si va anche piano: chi comincia deve poterli superare

function basePace(race, skill) {
  const cc = (CC[race.config.cc] || CC[100]).bot;
  return cc * (race.config.mode === MODE.BATTLE ? lerp(0.86, 1, skill) : lerp(0.82, 0.985, skill * skill) - NOVICE_DROP * Math.max(0, 1 - (skill / NOVICE) ** 2));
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
    elastic = k.duel?.solo ? tether(race, k, gap) : -Math.sign(gap) * ELASTIC * clamp((Math.abs(gap) - ELASTIC_FREE) / (ELASTIC_FULL - ELASTIC_FREE), 0, 1);
  }
  ai.pace = (k.duel?.base || basePace(race, clamp(k.skill ?? 0.6, 0, 1))) * (1 + ai.form) * (1 + elastic) * (k.duel?.pace ?? 1);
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
