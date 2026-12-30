// La pista che cambia: quale stato vale adesso, il preavviso e il passaggio di kart e oggetti sulla pista nuova.
// Il cambio è deterministico e uguale per tutti; in LAN lo decide solo il server. Contratto: docs/CONTRATTI.md, sezione 9.
import { BASE_SPEED, CC, CELL, GRID, KART_R, MODE, STATE_WARN, SURF, TICK, TRACK_STATES, WORLD } from '../constants.js';
import { clamp } from '../math.js';
import { trackStates } from '../track/index.js';
import { inTube } from '../track/tube.js';
import { courseOf } from './ai/course.js';
import { GRACE, carriedDown, dropRespawn, prepareTrack, sunkAt } from './kart.js';
import { SECTORS, carryS, locate, nearestSeg, placeOn, progOn, sectorOf, walledOff } from './progress.js';
import { shiftEntities } from './items/shift.js';

const HIDDEN = -1;
const FINISH_RUSH = 1.08;   // quanto si va più forte della media verso la fine di un giro

const changes = (config) => (config.mode === MODE.RACE || config.mode === MODE.TRIAL) && config.laps > 1;

/** Le piste dei tre giri per questa gara; `given`: piste già pronte (prove). */
export function statesFor(config, given) {
  if (given?.length === TRACK_STATES) return given;
  const all = given ? [given[0], given[0], given[0]] : trackStates(config.trackId, { mirror: config.mirror });
  return changes(config) ? all : [all[0], all[0], all[0]];
}

/** Prepara prima del via tutto ciò che si calcola una volta per pista: il cambio in gara non deve costare un fotogramma. */
export function initTrackState(race) {
  race.trackState = 1; race.stateWarn = 0; race.stateTick = -GRACE;
  hidePickups(race, null, race.states[0]);
  if (race.states[0].arena) return;
  for (const t of new Set(race.states)) { prepareTrack(t); courseOf(t, race.config.cc); }
}

/** Scatole e monete che in questo stato non ci sono; quelle che tornano ricompaiono subito. */
function hidePickups(race, old, now) {
  for (const [list, times] of [['boxes', race.boxes], ['coins', race.coinsT]]) now[list].forEach((o, i) => {
    if (o.off) times[i] = HIDDEN;
    else if (old?.[list][i]?.off) times[i] = list === 'boxes' && !race.boxesOn() ? HIDDEN : 0;
  });
}

/** Ultima cosa prima della verifica di fine gara: cambio quando il primo comincia un giro, preavviso quando gli manca poco. */
export function stepTrackState(race) {
  const { states, config } = race;
  if (states[0] === states[1] && states[1] === states[2]) return;
  let lap = 0, lead = null;
  for (const k of race.karts) { lap = Math.max(lap, k.lap); if (!k.finished && !k.out && !(lead?.prog >= k.prog)) lead = k; }
  const n = Math.max(race.trackState, Math.min(TRACK_STATES, lap));
  if (n !== race.trackState) {
    const moved = setTrackState(race, n);
    if (moved) race.emit('trackChange', { state: n });
    return;
  }
  const next = n + 1;
  if (n >= TRACK_STATES || next > config.laps || states[n] === states[n - 1] || !lead) return;
  // Quanto manca al ritmo che il primo ha tenuto finora, non a quello massimo: chi va piano avrebbe un avviso troppo lungo. A fine giro
  // però si corre più della media, che comprende la partenza da fermi e i colpi presi: senza correzione l'avviso durerebbe otto secondi.
  const unit = race.track.lapUnit ?? race.track.length, top = (BASE_SPEED * (CC[config.cc] ?? CC[100]).speed) / TICK;
  const pace = clamp((lead.prog / Math.max(1, race.tick - race.goTick)) * FINISH_RUSH, top * 0.55, top * FINISH_RUSH);
  const ticks = Math.max(1, Math.ceil((n * unit - lead.prog) / pace));
  if (race.stateWarn > 0) race.stateWarn = Math.min(race.stateWarn, ticks);
  else if (ticks <= STATE_WARN) { race.stateWarn = ticks; race.emit('trackWarn', { state: next }); }
}

/** Porta la gara allo stato `n`. Rende vero se la pista è davvero un'altra. */
export function setTrackState(race, n) {
  const old = race.track;
  race.trackState = Math.max(1, Math.min(TRACK_STATES, n | 0));
  race.stateWarn = 0;
  const now = race.track;
  if (now === old) return false;
  race.stateTick = race.tick;
  hidePickups(race, old, now);
  if (!now.arena) {
    for (const k of race.karts) moveKart(race, k, old, now);
    shiftEntities(race, old, now);
  }
  return true;
}

const cellAt = (x, y) => (x < 0 || y < 0 || x >= WORLD || y >= WORLD ? -1 : Math.floor(y / CELL) * GRID + Math.floor(x / CELL));
const deadly = (s) => s === SURF.VOID || s === SURF.WATER;
const known = (t, c) => c >= 0 && (t.edge[c] > 0 || t.along[c] > 0);

/** La strada si è spostata: chi ne è appena fuori, sul prato e senza muri di mezzo, rientra da sé. */
function strayed(t, k) {
  const p = t.path[k.seg], d = Math.hypot(p.x - k.x, p.y - k.y);
  return d > p.hw + 50 || walledOff(t, k.x, k.y, k.seg);
}

function moveKart(race, k, old, now) {
  if (k.out) return;   // gli eliminati non corrono più, e il loro progresso dice in che ordine sono usciti
  const c = cellAt(k.x, k.y), sec = sectorOf(old, k.s), wasOn = known(old, c), was = k.s;
  k.safeS = carryS(old, now, k.safeS);
  if (known(now, c)) placeOn(now, k, now.along[c]);
  else placeOn(now, k, known(old, c) || k.respawnT > 0 ? carryS(old, now, was) : now.path[nearestSeg(now, k.x, k.y)].s);
  locate(now, k);
  // Chi era in regola resta alla stessa distanza dall'ultimo settore guadagnato, senza mai passare il traguardo per il solo ricalcolo.
  const to = sectorOf(now, k.s), behind = k.cp - sec;
  if (!k.lost && behind >= 0 && behind < SECTORS / 2 && Math.abs(to - sec) < SECTORS / 2) k.cp = Math.min(SECTORS - 1, to + behind);
  k.sec = to; k.cutT = 0; k.outT = 0;
  // Tutti ricalcolati insieme sulla stessa pista: la classifica resta quella vera anche se le lunghezze sono diverse.
  if (!k.lost && !k.finished) k.prog = progOn(now, k);
  if (k.ai && k.ai.rail !== undefined) Object.assign(k.ai, { rail: 0, cut: -1, cutAsk: -1, i: k.seg, dir: 0, think: 0 });
  if (k.respawnT > 0) { carriedDown(now, k); return; }
  // Nessuno intrappolato: a terra dove ora si cade, dentro un muro o dove la strada non c'è più si viene riportati in pista.
  if (!k.onGround || k.bulletT > 0) return;
  const surf = c < 0 ? SURF.VOID : now.surf[c];
  if (deadly(surf) || surf === SURF.WALL || (wasOn && !known(now, c) && strayed(now, k)) || !inTube(now, k.x, k.y) || sunkAt(now, k.x, k.y) > KART_R * 0.6) dropRespawn(race, k, { lift: true, free: true });
}
