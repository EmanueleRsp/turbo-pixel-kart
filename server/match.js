// Una gara sul server: comandi per tick, passo della simulazione, istantanee a 30 Hz.
import { MODE, PHASE, NO_INPUT, TICK } from '../shared/constants.js';
import { SnapshotEncoder, OwnEncoder } from '../shared/net/codec.js';
import { encodeFrame } from '../shared/net/protocol.js';
import { createTally } from '../shared/progress/tally.js';
import { arrivalOrder, stillOut } from '../shared/sim/arrival.js';
import { GONE_TICKS, IDLE_TICKS, retire } from '../shared/sim/retire.js';

const RING = 128;                 // comandi conservati per giocatore, in tick
const MAX_AHEAD = 90;             // oltre questo anticipo un comando è rifiutato
const HOLD = 20;                  // per quanti tick si ripete l'ultimo comando noto se ne manca uno
const ABSENT = 3 * TICK;          // silenzio dopo il quale chi guida risulta scollegato
const STILL = 80;                 // spostamento oltre il quale un kart non è fermo
const SNAP_EVERY = 2;             // tick tra un'istantanea e l'altra
const BACKLOG = 96 * 1024;        // byte in coda oltre i quali a quel client si saltano istantanee
const MAX_PENDING_EVENTS = 200;

export class Match {
  /** `sim`: {createRace}. `seats`: indici dei kart guidati da persone. */
  constructor({ sim, config, seats, gone = GONE_TICKS, idle = IDLE_TICKS }) {
    this.gone = gone; this.idle = idle;
    this.race = sim.createRace(config);
    this.tally = createTally(this.race);
    this.enc = new SnapshotEncoder();
    this.events = [];
    this.seats = new Map(seats.map((idx) => [idx, {
      ticks: new Int32Array(RING).fill(-1), inputs: new Array(RING).fill(NO_INPUT),
      latest: -1, used: -1, silent: 0, late: null, margin: 0, minMargin: Infinity, still: 0, x: NaN, y: NaN,
    }]));
    this.leaving = new Set();   // chi va ritirato al prossimo passo
    this.viewers = new Map(); // conn → {idx, own, key, pending}
    this.bytes = 0;
  }

  addInputs(idx, { lastTick, inputs }) {
    const s = this.seats.get(idx);
    if (!s) return;
    const now = this.race.tick;
    if (lastTick > now + MAX_AHEAD || lastTick < now - RING) return;
    for (let i = 0; i < inputs.length; i++) {
      const tick = lastTick - inputs.length + 1 + i, slot = tick & (RING - 1);
      if (tick < 0 || s.ticks[slot] >= tick) continue;
      s.ticks[slot] = tick; s.inputs[slot] = inputs[i];
      // Arrivato tardi: il suo tick è già passato, ma un lancio dell'oggetto non deve andare perso, né cambiare direzione.
      if (tick <= now && tick > s.used && inputs[i].item) s.late = inputs[i];
    }
    if (lastTick > s.latest) { s.latest = lastTick; s.silent = 0; }
  }

  /** Il collegamento è caduto: lo si sa subito, senza aspettare il silenzio. */
  lost(idx) { const s = this.seats.get(idx); if (s) s.silent = Math.max(s.silent, ABSENT); }

  /** Chi se ne va di proposito, o è stato tolto, è fuori subito. */
  retire(idx) { if (this.seats.has(idx)) this.leaving.add(idx); }

  /** Chi non manda più comandi resta in pista e si ferma; se non torna in tempo è ritirato. Lo è anche chi è collegato ma non si muove più. */
  watch(idx, s) {
    const { race } = this, k = race.karts[idx];
    if (race.phase !== PHASE.RACING || k.finished || k.out) { k.awayT = 0; return; }
    k.gone = ++s.silent > ABSENT;
    // In battaglia ci si può appostare, e il tempo della prova finisce comunque.
    if (race.config.mode === MODE.RACE && Math.hypot(k.x - s.x, k.y - s.y) < STILL) s.still++;
    else { s.still = 0; s.x = k.x; s.y = k.y; }
    const left = Math.min(k.gone ? ABSENT + this.gone - s.silent : Infinity, s.still * 2 > this.idle ? this.idle - s.still : Infinity);
    k.awayT = left === Infinity ? 0 : Math.max(1, left);
    if (left <= 0) this.leaving.add(idx);
  }

  pickInput(s, tick) {
    const slot = tick & (RING - 1);
    let input = NO_INPUT;
    if (s.ticks[slot] === tick) { input = s.inputs[slot]; s.used = tick; } else {
      // Manca: vale l'ultimo ricevuto prima di questo tick, se è recente.
      for (let t = tick - 1; t > tick - HOLD && t >= 0; t--) {
        const j = t & (RING - 1);
        if (s.ticks[j] === t) { input = s.inputs[j]; break; }
      }
    }
    if (s.late) { if (!input.item) input = { ...input, item: true, aim: s.late.aim }; s.late = null; }
    return input;
  }

  step() {
    const { race } = this, tick = race.tick + 1;
    for (const [idx, s] of this.seats) {
      s.minMargin = Math.min(s.minMargin, s.latest - tick);
      this.watch(idx, s);
      race.setInput(idx, this.pickInput(s, tick));
    }
    race.step();
    // Dopo il passo, che azzera gli eventi: così il ritiro si legge anche sugli altri schermi.
    for (const idx of this.leaving) retire(race, idx);
    this.leaving.clear();
    this.tally.step();
    for (const e of race.events) { e.tick = race.tick; this.events.push(e); }
    if (race.tick % SNAP_EVERY === 0) this.broadcast();
  }

  /** `conn`: {send(bytes), buffered()}. `idx`: kart guidato, o -1 per chi guarda. */
  addViewer(conn, idx) { this.viewers.set(conn, { idx, own: idx >= 0 ? new OwnEncoder() : null, key: true, pending: [] }); }
  removeViewer(conn) { this.viewers.delete(conn); }

  broadcast() {
    const { race } = this, events = this.events;
    this.events = [];
    const shared = this.enc.encode(race, events);
    let key = null;
    const owns = new Map();
    for (const [conn, v] of this.viewers) {
      if (conn.buffered() > BACKLOG) {
        // Rete satura: niente istantanee finché non si svuota, poi un fotogramma chiave con gli eventi mancati.
        v.key = true;
        v.pending.push(...events);
        if (v.pending.length > MAX_PENDING_EVENTS) v.pending.splice(0, v.pending.length - MAX_PENDING_EVENTS);
        continue;
      }
      let own = null, margin = 0;
      const seat = this.seats.get(v.idx);
      if (seat) {
        if (!owns.has(v.idx)) { owns.set(v.idx, Math.max(-99, Math.min(99, seat.minMargin === Infinity ? 0 : seat.minMargin))); seat.minMargin = Infinity; }
        margin = owns.get(v.idx);
        if (!race.karts[v.idx].bot) own = v.own.encode(race.karts[v.idx]);
      }
      let body = shared;
      if (v.key) {
        if (v.pending.length) body = this.enc.keyframe(race, [...v.pending, ...events]);
        else body = key ||= this.enc.keyframe(race, events);
        v.key = false; v.pending = [];
      }
      const msg = encodeFrame(margin, own, body);
      this.bytes += msg.length;
      conn.send(msg);
    }
  }

  get finished() { return this.race.phase === PHASE.FINISHED; }

  /** Ordine d'arrivo com'è adesso, indici dei kart: dopo la bandiera cambia finché c'è qualcuno in pista. */
  order() { return arrivalOrder(this.race).slice(); }
  /** Chi è ancora in pista a bandiera data. */
  get racing() { return stillOut(this.race); }
}
