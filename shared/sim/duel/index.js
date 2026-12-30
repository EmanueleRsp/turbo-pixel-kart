// Motore dei duelli: tempi delle mosse, preavvisi, elastico e punto debole di chi in gara è un rivale. I personaggi stanno in cast.js.
// Lo stato sta in kart.duel (dati semplici, per le istantanee). Contratto: docs/CONTRATTI.md, sezione 14.
import { PHASE, TICK } from '../../constants.js';
import { clamp, lerp } from '../../math.js';
import { CAST } from './cast.js';
import { roomy } from './steer.js';

export const CUE = 66;               // preavviso minimo: poco più di un secondo
const CUE_SOFT = 30;                 // e quanto si allunga con i meno bravi
const FIRST = 3.5 * TICK, FIRST_OUT = 10 * TICK; // nessuna mossa prima che la gara si sia sgranata: nei duelli e altrove
const OUTSIDE = 3;                   // fuori dai duelli le mosse di `every`, tre volte più rade
const EASY = 5.6;                    // nei duelli, quanto si allungano intervalli e pause coi meno bravi
const REACH = { front: 620, back: 760 };
const JUDGE = 75;                    // l'ultima mossa di una serie può ancora arrivare: si aspetta prima di dire che è stata schivata
const BLINK = 30;                    // il punto debole non lampeggia tra una curva e l'altra
const FORM = 0.35;                   // nei duelli la forma del giorno pesa meno: decide chi guida
const MERCY = 2.5 * TICK, PITY = 2 * TICK; // tregua di chi ha subito una mossa, e quanto cresce a ogni colpo: mai due di fila, mai una gara di soli colpi
// Elastico del duello, in unità di strada: il rivale punta a stare poco davanti, dove ciò che lascia cadere conta.
const NEAR = 180, FAR = 360, SLACK = 700, WAIT = 0.5;
// Con `push` un rivale va più forte (o più piano) del solito, e di conseguenza recupera di più e può correre oltre il tetto dell'andatura.
const CHASE = 2.4, CAP = 1.25;
const LONGER = 0.2;                  // da questa `fury` in su le serie hanno una mossa in più
/** Ultima parte della gara, in giri, senza rimonta: chi è davanti lì se l'è guadagnato. */
export const SPRINT = 0.4;

/** Come si comporta adesso: nel duello `duel`, nella rivincita `rematch`, altrove la voce di base. */
const voiceOf = ({ id, solo, level }) => (solo ? (level === 2 && CAST[id].rematch) || CAST[id].duel : CAST[id]);
/** Quante mosse ha una serie: il preavviso di ciascuna non cambia mai, così si possono sempre schivare. */
const movesOf = (V, d) => V.moves + (d.fury >= LONGER ? 1 : 0);
/** La mossa in corso: l'ultima di una serie può averne una versione potenziata. */
const moveOf = (V, { move, big }) => (big && V[move].big) || V[move];

/** Un valore che cambia con la bravura, da una tabella [[bravura, valore], …]. */
export function bySkill(table, skill) {
  let i = 1;
  while (i < table.length - 1 && skill > table[i][0]) i++;
  const [a, v] = table[i - 1], [b, w] = table[i];
  return lerp(v, w, (skill - a) / (b - a));
}

/** Assegna le mosse a chi è un rivale. `player.rival` vale in ogni gara; con `rules.duel` basta la regola, che dice anche quanto è forte (`push`, `hold`, `fury`). */
export function initDuel(race) {
  const rule = race.config.rules?.duel, { players } = race.config, named = players.some((p) => p.rival);
  players.forEach((p, i) => {
    const id = p.rival || (rule && !named && p.bot ? rule.rival : ''), k = race.karts[i];
    if (!CAST[id]) return;
    k.duel = { id, solo: !!rule, base: 0, level: rule?.level === 2 ? 2 : 1, move: '', big: false, turn: 0, landed: false, restT: 0, judgeT: 0, cueT: 0, cue: 0, runT: 0, foe: -1, aim: 0, next: 0, weakT: 0, weak: false, calm: 0, struck: {}, pace: 1, size: 1, push: rule?.push || 0, hold: rule?.hold || 0, fury: rule?.fury || 0, cap: CAP * (1 + 2 * Math.max(0, rule?.push || 0)) };
    const d = k.duel;
    if (rule) d.base = bySkill(voiceOf(d).top, k.skill) * (1 + d.push);
    d.next = Math.round((rule ? FIRST : FIRST_OUT) * race.rng.range(0.9, 1.3));
    if (rule && k.ai) k.ai.form *= FORM;
  });
}

/** In un duello il rivale corre senza oggetti: le scatole sono tutte della persona. */
export const bareHanded = (k) => !!k.duel?.solo;

const inPlay = (race, k) => race.phase === PHASE.RACING && k.bot && !k.finished && !k.out;
const stunned = (k) => k.spinT > 0 || k.respawnT > 0 || k.bulletT > 0 || k.squashT > 0 || k.shrinkT > 0;

/** L'avversario più vicino da quella parte, entro `reach` unità di strada. */
export function foeAt(race, k, ahead, reach = Infinity) {
  let best = null, near = reach;
  for (const o of race.karts) {
    if (o === k || o.finished || o.out || o.respawnT > 0) continue;
    const d = (o.prog - k.prog) * (ahead ? 1 : -1);
    if (d >= 0 && d < near) { near = d; best = o; }
  }
  return best;
}

const isHit = (e) => e.type === 'itemHit' || e.type === 'rivalHit';
/** Lo stato del rivale in duello che ha messo a segno quel colpo su un altro, o null. */
const struckBy = (race, e) => (isHit(e) && e.by >= 0 && e.by !== e.k && race.karts[e.by].duel?.solo ? race.karts[e.by].duel : null);
const skillOf = (k) => clamp(k.skill ?? 0.6, 0, 1);

/** Riprende fiato: nella pausa tra una serie e l'altra, o perché la serie è stata schivata tutta. Finché dura vale il suo punto debole. */
export const winded = (k) => k.duel.restT > 0 || k.duel.weakT > 0;

/**
 * Elastico di un duello: quanto cambia l'andatura del rivale a `gap` unità dalla persona (positivo: è davanti lui). Davanti la aspetta, tanto più quanto è lontano, ma
 * all'ultimo giro si lascia staccare di `hold` unità in più prima di farlo; dietro
 * recupera fino a `chase`, ma non mentre riposa o è senza fiato, né quando il primo è nell'ultima parte della gara: nessuno perde per una rimonta regalata.
 */
export function tether(race, k, gap) {
  const V = voiceOf(k.duel), late = race.karts.some((o) => o.prog > (race.config.laps - SPRINT) * race.track.lapUnit);
  const { push, hold } = k.duel, last = hold > 0 && race.karts.some((o) => o.prog > (race.config.laps - 1) * race.track.lapUnit), far = last ? FAR + hold : FAR;
  if (gap > far) return -WAIT * Math.min(1, (gap - far) / SLACK);
  return late || winded(k) ? 0 : Math.max(0, bySkill(V.chase, skillOf(k)) + CHASE * push) * clamp((NEAR - gap) / SLACK, 0, 1);
}

/** Fuori dai duelli le mosse sono rade e a intervalli variabili. */
const wait = (race, k, V, every) => Math.round(every * OUTSIDE * (1.3 - 0.4 * skillOf(k)) * (V.haste?.(race, k) ?? 1) * race.rng.range(0.85, 1.15));

/** Quanti colpi ha già messo a segno su uno. */
const total = (own) => Object.values(own ?? {}).reduce((a, n) => a + n, 0);

/** Nel duello vanno a serie sempre uguali: `moves` mosse ogni `gap` tick, l'ultima potenziata, poi una pausa di `rest`, mai più corta di JUDGE; con `fury` le attese si accorciano (o si allungano, se è negativa). Poi si guarda se qualcuna è andata a segno (`judge`). */
function nextInSeries(race, k, V) {
  const d = k.duel, slow = (1 + EASY * (1 - skillOf(k)) ** 2.5 * (1 + total(d.struck[d.foe]) / 2)) * (V.haste?.(race, k) ?? 1) * (1 - d.fury);
  if (++d.turn < movesOf(V, d)) return Math.round(V.gap * slow);
  d.turn = 0; d.restT = Math.max(JUDGE, Math.round(V.rest * slow)); d.judgeT = JUDGE;
  return d.restT;
}
/** Serie finita e colpi arrivati: se nessuno è andato a segno resta senza fiato, e non riparte prima di averlo ripreso. */
function judge(race, k, V) {
  const d = k.duel;
  if (d.landed || race.events.some((e) => struckBy(race, e) === d)) return;
  tire(race, k, V.tired.t, V.tired.pace); d.weak = false;   // l'avviso riparte anche se la pausa lo mostrava già debole
  d.base *= 1 - (V.wear ?? 0); d.next = Math.max(d.next, d.weakT);
}

function announce(race, k, V) {
  const d = k.duel, behind = foeAt(race, k, false, V.front.reach ?? REACH.front), ahead = foeAt(race, k, true, V.back.reach ?? REACH.back);
  if (!behind && !ahead) return;
  // Con qualcuno da tutte e due le parti si guarda al più vicino.
  const front = behind && (!ahead || k.prog - behind.prog < ahead.prog - k.prog), move = front ? 'front' : 'back', foe = front ? behind : ahead;
  if (d.solo && !roomy(race, k, foe)) return;      // troppo stretto: la mossa resta pronta
  if (!d.turn) d.landed = false;
  d.move = move; d.foe = foe.idx; d.big = d.solo && d.turn === movesOf(V, d) - 1;
  d.cue = d.cueT = CUE + Math.round(CUE_SOFT * (1 - skillOf(k)));
  race.emit('rivalCue', { k: k.idx, id: d.id, move });
}

function endMove(race, k, V, done) {
  const d = k.duel, M = moveOf(V, d);
  d.next = !d.solo ? wait(race, k, V, M.every) : done ? nextInSeries(race, k, V) : Math.round(V.gap * (1 - d.fury));
  M.end?.(race, k);
  d.move = ''; d.big = false; d.cueT = d.runT = 0; d.size = 1;
}

/** Il punto debole dura `t` tick, con andatura `pace`. */
export function tire(race, k, t, pace) {
  const d = k.duel;
  d.weakT = Math.round(t); d.pace = pace;
}

/** Un passo delle mosse, dopo oggetti e urti. */
export function stepDuel(race) {
  for (const k of race.karts) {
    const d = k.duel;
    if (!d) continue;
    const V = voiceOf(d);
    if (!inPlay(race, k)) { d.move = ''; d.cueT = d.runT = d.weakT = d.restT = d.judgeT = 0; d.weak = false; d.size = 1; continue; }
    if (d.restT > 0) d.restT--;
    if (d.weakT > 0 && --d.weakT === 0) d.pace = 1;
    if (d.judgeT > 0 && --d.judgeT === 0) judge(race, k, V);
    // Chi viene colpito perde la mossa che stava preparando: è un modo di difendersi.
    if (stunned(k)) { if (d.move) endMove(race, k, V, false); } else if (d.runT > 0) {
      moveOf(V, d).run?.(race, k, race.karts[d.foe]);
      if (d.runT > 0 && --d.runT === 0) endMove(race, k, V, true);
    } else if (d.cueT > 0) {
      moveOf(V, d).wind?.(race, k, race.karts[d.foe]);
      if (--d.cueT === 0) {
        race.emit('rivalMove', { k: k.idx, id: d.id, move: d.move });
        if (race.karts[d.foe].invT > 0) d.landed = true;      // chi è ancora in tregua non l'ha schivata
        d.runT = moveOf(V, d).time ?? 1;
        moveOf(V, d).start?.(race, k, race.karts[d.foe]);
      }
    } else if (d.next > 0) d.next--; else announce(race, k, V);
    if (!d.runT && (d.weakT > 0 || V.weak?.(race, k))) {
      if (!d.weak) race.emit('rivalWeak', { k: k.idx, id: d.id, t: d.weakT });
      d.weak = true; d.calm = BLINK;
    } else if (d.weak && (d.runT || --d.calm <= 0)) d.weak = false;
  }
  for (const e of race.events) if (isHit(e)) settle(race, e);
}

/** Conta le mosse a segno e regola che cosa succede dopo un colpo. */
function settle(race, e) {
  const hit = race.karts[e.k], by = struckBy(race, e);
  if (by) {
    const own = (by.struck[e.k] ||= {}); own[e.item] = (own[e.item] || 0) + 1;
    by.landed = true;
    hit.invT = Math.max(hit.invT, MERCY + PITY * total(own));
  }
  // Un rivale robusto si riprende prima e per un po' non si ferma di nuovo.
  const tough = hit.duel?.solo && e.type === 'itemHit' ? voiceOf(hit.duel).tough : null;
  if (tough) { hit.spinT = Math.round(hit.spinT * tough.stun); hit.shrinkT = Math.round(hit.shrinkT * tough.stun); hit.invT = Math.max(hit.invT, tough.guard); }
}

/** Ritocca i comandi del bot che guida un rivale. */
export function driveDuel(race, k, input) {
  if (!inPlay(race, k)) return input;
  return voiceOf(k.duel).drive?.(race, k, input) ?? input;
}
