// La gara: conto alla rovescia, ordine del passo, giri, classifica, fine. Deterministica: stesso seme e stessi comandi, stesso stato.
import { CC, COUNTDOWN_TICKS, KART_R, MAX_COINS, MAX_KARTS, MODE, NO_INPUT, PHASE, ROCKET, TICK, TRACKS } from '../constants.js';
import { Rng, clamp } from '../math.js';
import { applyBoost, clearBurden, createKart, dropRespawn, stepKart } from './kart.js';
import { collideHazards, collideKarts, stepSlipstream } from './collisions.js';
import { locate, rankKarts, updateLap, updateWrongWay } from './progress.js';
import { initBattle, stepBattle } from './battle.js';
import { giveRandomItem, initItems, stepItems } from './items.js';
import { coinWorth } from './items/power.js';
import { reveal } from './items/veil.js';
import { initBot, thinkBot } from './ai.js';
import { bareHanded, driveDuel, initDuel, stepDuel } from './duel/index.js';
import { awaited, lastCall } from './arrival.js';
import { retire, sinkRetired } from './retire.js';
import { initTrackState, statesFor, stepTrackState } from './track-state.js';
import { countRules, initRules, placeRules, rulesOver, rulesRank, shapeRules, stepRules } from './rules/index.js';

const BOX_TICKS = 2.5 * TICK, COIN_TICKS = 12 * TICK;
const HIDDEN = -1;                                   // scatola che in questa gara non esiste (oggetti disattivati)
export const START_EARLY = ROCKET.early, START_BEST = ROCKET.best, START_LATE = ROCKET.late;
export const STALL_TICKS = 75;
const WAIT = Object.freeze({ ...NO_INPUT, brake: true });

/** `track` o `states` si possono passare già pronte (prove su piste sintetiche); di norma arrivano da trackStates. */
export function createRace(config, { track, states } = {}) { return new Race(config, states ?? (track && [track])); }

function normalize(c) {
  const meta = TRACKS.find((t) => t.id === c.trackId);
  return shapeRules({
    ...c, mode: c.mode ?? MODE.RACE, cc: CC[c.cc] ? Number(c.cc) : 100, mirror: !!c.mirror, items: c.items !== false, power: c.power !== false, waitAll: !!c.waitAll,
    laps: c.laps > 0 ? Math.floor(c.laps) : meta?.laps ?? 3, seed: (c.seed ?? 1) >>> 0, players: c.players.slice(0, MAX_KARTS),
  });
}

function cleanInput(i) {
  const steer = Number(i?.steer);
  return {
    steer: Number.isFinite(steer) ? clamp(steer, -1, 1) + 0 : 0, accel: !!i?.accel, brake: !!i?.brake, drift: !!i?.drift,
    item: !!i?.item, look: !!i?.look, aim: i?.aim > 0 ? 1 : i?.aim < 0 ? -1 : 0,
  };
}

/** Copia profonda di dati semplici, già nella forma che JSON restituirebbe (−0 → 0, array tipati → array). */
function plain(v) {
  if (typeof v === 'number') return v + 0;
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v) || ArrayBuffer.isView(v)) { const a = new Array(v.length); for (let i = 0; i < v.length; i++) a[i] = plain(v[i]) ?? null; return a; }
  const o = {};
  for (const key in v) { const x = v[key]; if (x !== undefined && typeof x !== 'function') o[key] = plain(x); }
  return o;
}
// Tutto ciò che sta sulla gara è stato mutabile, tranne questi: così anche lo stato privato degli oggetti finisce nelle istantanee.
const NOT_STATE = new Set(['config', 'states', 'rng', 'events']);

class Race {
  constructor(config, tracks) {
    this.config = normalize(config);
    this.states = statesFor(this.config, tracks);   // le piste dei tre giri; quella che vale adesso è `track`
    this.trackState = 1;
    this.rng = new Rng(this.config.seed);
    this.tick = 0;
    this.hazardTick = 0;
    this.phase = PHASE.COUNTDOWN;
    this.countdown = COUNTDOWN_TICKS;
    this.goTick = COUNTDOWN_TICKS;
    this.timeLeft = 0;
    this.entities = [];
    this.nextEid = 1;
    this.events = [];
    this.finishOrder = [];
    this.inputs = this.config.players.map(() => ({ ...NO_INPUT }));
    this.boxes = this.track.boxes.map(() => (this.boxesOn() ? 0 : HIDDEN));
    this.coinsT = this.track.coins.map(() => 0);
    initTrackState(this);
    this.karts = [];
    this.config.players.forEach((p, i) => this.karts.push(createKart(p, i, this)));
    initBattle(this);
    initRules(this);
    initItems(this); // nella prova a tempo assegna anche i tre peperoncini
    placeRules(this);
    for (const k of this.karts) if (k.bot) initBot(this, k);
    initDuel(this);
  }

  /** La pista del giro in corso: si legge a ogni tick e non si tiene da parte. */
  get track() { return this.states[this.trackState - 1]; }

  boxesOn() { return this.config.items && this.config.mode !== MODE.TRIAL; }

  emit(type, data = {}) {
    const k = data.k ?? -1, kart = this.karts[k];
    this.events.push({ type, k, x: kart ? kart.x : 0, y: kart ? kart.y : 0, ...data });
  }

  setInput(idx, input) {
    const k = this.karts[idx];
    if (k && !k.bot && !k.finished) this.inputs[idx] = cleanInput(input);
  }

  /** Passa un kart al computer o lo restituisce al giocatore (disconnessioni e rientri in LAN). */
  setBot(idx, on) {
    const k = this.karts[idx];
    if (!k || k.bot === !!on) return;
    k.bot = !!on;
    this.inputs[idx] = { ...NO_INPUT };
    if (on) initBot(this, k); else k.ai = {};
  }

  step() {
    this.events = [];
    this.tick++;
    this.hazardTick++;
    if (this.phase === PHASE.COUNTDOWN) { this.#stepCountdown(); return; }
    this.#drivers();
    for (const k of this.karts) stepKart(this, k, this.inputs[k.idx]);
    stepSlipstream(this);
    collideKarts(this);
    collideHazards(this);
    this.#pickups();
    stepItems(this);
    stepDuel(this);
    stepRules(this);
    this.#progress();
    if (this.phase === PHASE.RACING) stepTrackState(this);
    if (this.phase === PHASE.RACING && this.#shouldEnd()) this.#end();
  }

  #drivers() {
    const parked = this.phase === PHASE.FINISHED && (this.config.mode === MODE.BATTLE || this.config.mode === MODE.CRYSTALS);
    for (const k of this.karts) {
      if (k.out || parked) this.inputs[k.idx] = WAIT;
      else if (k.bot || k.finished || this.phase === PHASE.FINISHED) this.inputs[k.idx] = cleanInput(k.duel ? driveDuel(this, k, thinkBot(this, k)) : thinkBot(this, k));
    }
  }

  #stepCountdown() {
    this.countdown--;
    for (const k of this.karts) {
      if (k.bot) this.inputs[k.idx] = cleanInput(thinkBot(this, k));
      const i = this.inputs[k.idx];
      k.prevDrift = i.drift;
      if (!i.accel) k.startCharge = 0;
      else if (k.startCharge === 0) k.startCharge = this.countdown + 1; // +1: resta > 0 anche premendo sull'ultimo tick
    }
    countRules(this);
    if (this.countdown > 0) {
      if (this.countdown % TICK === 0) this.emit('countdown', { n: this.countdown / TICK });
      return;
    }
    this.phase = PHASE.RACING;
    this.goTick = this.tick;
    this.emit('go');
    for (const k of this.karts) {
      const at = k.startCharge - 1;
      k.startCharge = 0;
      k.lapStart = this.tick;
      if (at > START_EARLY) { k.stallT = STALL_TICKS; this.emit('stall', { k: k.idx }); }
      else if (at >= START_LATE) {
        this.emit('rocketStart', { k: k.idx });
        applyBoost(this, k, 'start', at >= START_BEST ? undefined : 50); // prima si preme (nella finestra), più dura
      }
    }
  }

  #pickups() {
    const { track, boxes, coinsT, tick } = this, boxR = (KART_R + 15) ** 2, coinR = (KART_R + 11) ** 2;
    for (let i = 0; i < boxes.length; i++) if (boxes[i] > 0 && boxes[i] <= tick) boxes[i] = 0;
    for (let i = 0; i < coinsT.length; i++) if (coinsT[i] > 0 && coinsT[i] <= tick) coinsT[i] = 0;
    for (const k of this.karts) {
      if (k.out || k.respawnT > 0 || k.z > 30) continue;
      for (let i = 0; i < boxes.length; i++) {
        if (boxes[i] !== 0 || bareHanded(k)) continue;
        const b = track.boxes[i], dx = b.x - k.x, dy = b.y - k.y;
        if (dx * dx + dy * dy > boxR) continue;
        boxes[i] = tick + BOX_TICKS;
        this.emit('boxHit', { k: k.idx, box: i });
        if (!k.finished) giveRandomItem(this, k);
      }
      if (k.finished) continue;   // al traguardo il conto delle monete è chiuso: restano a chi corre ancora
      for (let i = 0; i < coinsT.length; i++) {
        if (coinsT[i] !== 0) continue;
        const c = track.coins[i], dx = c.x - k.x, dy = c.y - k.y;
        if (dx * dx + dy * dy > coinR) continue;
        coinsT[i] = tick + COIN_TICKS;
        const n = coinWorth(this, k);
        k.coins = Math.min(MAX_COINS, k.coins + n);
        this.emit('coin', { k: k.idx, coin: i, ...(n > 1 ? { n } : {}) });
      }
    }
  }

  #progress() {
    const done = [];
    for (const k of this.karts) {
      if (k.out) continue;
      if (k.respawnT === 0) locate(this.track, k); // urti e oggetti l'hanno spostato dopo stepKart
      if (k.finished) continue;
      const what = updateLap(this, k);
      if (what === 'cut') dropRespawn(this, k, { lift: true });
      else if (what === 'astray') dropRespawn(this, k, { lift: true, free: true });
      else if (what === 'lap') this.#lapDone(k, done);
      updateWrongWay(this, k);
    }
    // Più arrivi nello stesso tick: passa prima chi ha superato il traguardo di più.
    done.sort((a, b) => b.s - a.s || a.idx - b.idx).forEach((k) => this.#finish(k));
    this.standings().forEach((idx, i) => { this.karts[idx].rank = i + 1; });
  }

  #lapDone(k, done) {
    if (this.config.mode === MODE.BATTLE) return;
    // A gara chiusa si gira ancora, ma la classifica è quella della bandiera. L'ordine d'arrivo vero lo legge arrival.js.
    if (this.phase === PHASE.FINISHED) { if (k.lap > this.config.laps) this.#late(k); k.lap = Math.min(k.lap, this.config.laps); return; }
    const time = this.tick - k.lapStart;
    k.lapTimes.push(time);
    k.lapStart = this.tick;
    this.emit('lap', { k: k.idx, lap: k.lap - 1, time });
    if (k.lap > this.config.laps) { k.lap = this.config.laps; done.push(k); }
    else if (k.lap === this.config.laps) this.emit('finalLap', { k: k.idx });
  }

  /** Traguardo dopo la bandiera: il tempo si conserva per il fotofinish e per la tabella d'arrivo, la classifica resta. */
  #late(k) {
    if (k.lateTick) return;
    k.lateTick = this.tick;
    this.emit('lateFinish', { k: k.idx, time: this.tick - this.goTick });
  }

  #finish(k) {
    k.finished = true;
    k.finishTick = this.tick;
    k.wrongWay = false;
    k.items = [null, null]; k.roulette = [0, 0]; k.held = null; k.orbit = null;
    clearBurden(k);
    this.finishOrder.push(k.idx);
    k.rank = this.finishOrder.length;
    this.emit('finish', { k: k.idx, rank: k.rank, time: this.tick - this.goTick });
    if (!k.bot) initBot(this, k); // da qui guida il computer
  }

  #shouldEnd() {
    const ruled = rulesOver(this);
    if (ruled !== null) return ruled;
    if (this.config.mode === MODE.BATTLE) return stepBattle(this);
    // Ritirate tutte le persone non corre più nessuno per davvero.
    if (this.karts.some((k) => k.quit) && !this.karts.some((k) => !k.bot && !k.quit)) return true;
    return awaited(this).every((k) => k.finished) || lastCall(this) === 0;
  }

  #end() {
    // Chi alla bandiera è ancora scollegato non è rientrato in tempo.
    for (const k of this.karts) if (k.gone) retire(this, k.idx);
    const order = this.standings();
    this.finishOrder = order;
    order.forEach((idx, i) => { this.karts[idx].rank = i + 1; });
    this.phase = PHASE.FINISHED;
    for (const k of this.karts) reveal(k); // la vittoria e i risultati si guardano con tutti in vista
    for (const k of this.karts) if (!k.bot && !k.finished && !k.out) initBot(this, k); // fuori tempo: al traguardo la porta il computer
    this.emit('raceOver');
  }

  standings() { return sinkRetired(this, rulesRank(this) ?? rankKarts(this)); }
  isOver() { return this.phase === PHASE.FINISHED; }

  snapshot() {
    const snap = { rng: this.rng.s };
    for (const key of Object.keys(this)) if (!NOT_STATE.has(key)) snap[key] = plain(this[key]);
    return snap;
  }

  /** Ripristina un'istantanea. I kart restano gli stessi oggetti: chi ne tiene un riferimento vede lo stato nuovo. */
  applySnapshot(snap) {
    for (const key of Object.keys(snap)) {
      if (key === 'rng') this.rng.s = snap.rng;
      else if (key === 'karts') snap.karts.forEach((s, i) => { Object.assign(this.karts[i], plain(s)); });
      else if (!NOT_STATE.has(key)) this[key] = plain(snap[key]);
    }
    this.events = [];
  }
}
