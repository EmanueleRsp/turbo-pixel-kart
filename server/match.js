// Una gara sul server: comandi per tick, passo della simulazione, istantanee a 30 Hz.
import { PHASE, NO_INPUT, TICK } from '../shared/constants.js';
import { SnapshotEncoder, OwnEncoder } from '../shared/net/codec.js';
import { encodeFrame } from '../shared/net/protocol.js';

const RING = 128;                 // comandi conservati per giocatore, in tick
const MAX_AHEAD = 90;             // oltre questo anticipo un comando è rifiutato
const HOLD = 20;                  // per quanti tick si ripete l'ultimo comando noto se ne manca uno
const ABSENT = 3 * TICK;          // silenzio dopo il quale guida un bot
const SNAP_EVERY = 2;             // tick tra un'istantanea e l'altra
const BACKLOG = 96 * 1024;        // byte in coda oltre i quali a quel client si saltano istantanee
const MAX_PENDING_EVENTS = 200;

export class Match {
  /** `sim`: {createRace}. `seats`: indici dei kart guidati da persone. */
  constructor({ sim, config, seats }) {
    this.race = sim.createRace(config);
    this.enc = new SnapshotEncoder();
    this.events = [];
    this.seats = new Map(seats.map((idx) => [idx, {
      ticks: new Int32Array(RING).fill(-1), inputs: new Array(RING).fill(NO_INPUT),
      latest: -1, used: -1, silent: 0, late: null, margin: 0, minMargin: Infinity, away: false,
    }]));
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
    if (s.away) this.setAway(idx, false);
  }

  /** Affida il kart a un bot, o lo restituisce. */
  setAway(idx, away) {
    const s = this.seats.get(idx), kart = this.race.karts[idx];
    if (!s || !kart || s.away === away) return;
    s.away = away;
    s.silent = 0;
    // Dopo l'arrivo guida comunque il computer: non c'è niente da restituire.
    if (away || !kart.finished) this.race.setBot(idx, away);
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
      if (++s.silent > ABSENT && !s.away && race.phase === PHASE.RACING && !race.karts[idx].finished) this.setAway(idx, true);
      if (!s.away) race.setInput(idx, this.pickInput(s, tick));
    }
    race.step();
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

  /** Classifica finale: indici dei kart, dal primo all'ultimo. */
  order() { return this.race.standings().slice(); }
}
