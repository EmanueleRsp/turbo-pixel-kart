// Istantanea della gara in binario. Il trasporto (WebSocket) è affidabile e ordinato, quindi ogni istantanea è una
// differenza dalla precedente; un client che ne ha saltate riceve un fotogramma chiave, che riparte da zero.
//  - i campi noti (tabella FIELDS) sono quantizzati e viaggiano come delta interi dietro una maschera a lunghezza variabile;
//  - i contatori alla rovescia si danno per scontati (−dt), perciò di norma non costano nulla;
//  - ogni altro campo passa dai dizionari generici di values.js;
//  - il kart di chi riceve viaggia anche a precisione piena (OwnEncoder): serve a rieseguire stepKart da lì.
import { TAU } from '../math.js';
import { LOOK_KEYS } from '../look.js';
import { ByteWriter, ByteReader } from './bytes.js';
import { StringTable, writeDictDelta, readDictDelta } from './values.js';

const NUM = 0, ANGLE = 1, BOOL = 2, TIMER = 3, NAME = 4;
const TURN = 65536;
const sub = (list, i, key) => ({
  get: (o) => o[list]?.[i]?.[key],
});
// [nome, tipo, scala, lettura per i campi annidati]. In testa quelli che cambiano sempre: la maschera resta corta.
const KART = [
  ['x', NUM, 16], ['y', NUM, 16], ['s', NUM, 1], ['prog', NUM, 1], ['ang', ANGLE], ['vx', NUM, 4], ['vy', NUM, 4],
  ['speed', NUM, 4], ['steer', NUM, 64], ['seg', NUM, 1], ['z', NUM, 8], ['vz', NUM, 2], ['charge', NUM, 1], ['slipT', NUM, 1],
  ['drift', NUM, 1], ['driftLv', NUM, 1], ['hopT', TIMER], ['onGround', BOOL], ['surf', NUM, 1], ['antigrav', BOOL], ['rank', NUM, 1],
  ['boostT', TIMER], ['boostMul', NUM, 256], ['boostKind', NAME], ['coins', NUM, 1], ['cp', NUM, 1], ['lap', NUM, 1],
  ['item0', NAME, 0, sub('items', 0, 'id')], ['charges0', NUM, 1, sub('items', 0, 'charges')],
  ['item1', NAME, 0, sub('items', 1, 'id')], ['charges1', NUM, 1, sub('items', 1, 'charges')],
  ['roulette0', TIMER, 1, { get: (o) => o.roulette?.[0] }], ['roulette1', TIMER, 1, { get: (o) => o.roulette?.[1] }],
  ['heldId', NAME, 0, { get: (o) => o.held?.id }], ['orbitId', NAME, 0, { get: (o) => o.orbit?.id }],
  ['orbitN', NUM, 1, { get: (o) => o.orbit?.n }], ['orbitPhase', NUM, 64, { get: (o) => o.orbit?.phase }],
  ['gliding', BOOL], ['pitch', NUM, 64], ['trickOk', NUM, 1], ['trickT', TIMER], ['spinT', TIMER], ['spinKind', NAME],
  ['invT', TIMER], ['squashT', TIMER], ['starT', TIMER], ['shrinkT', TIMER], ['bulletT', TIMER], ['inkT', TIMER], ['ghostT', TIMER],
  ['plantT', TIMER], ['pepperT', TIMER], ['startCharge', NUM, 1], ['stallT', TIMER], ['respawnT', TIMER], ['wrongWay', NUM, 1],
  ['finished', BOOL], ['finishTick', NUM, 1], ['lapStart', NUM, 1], ['balloons', NUM, 1], ['score', NUM, 1], ['out', BOOL], ['bot', BOOL], ['outRound', NUM, 1],
  ['quit', BOOL], ['gone', BOOL], ['awayT', TIMER],
  ['crateT', TIMER], ['crateN', NUM, 1], ['shieldT', TIMER], ['cloudT', TIMER], ['veilT', TIMER], ['pow', NUM, 1],
];
const ENTITY = [
  ['x', NUM, 16], ['y', NUM, 16], ['ang', ANGLE], ['z', NUM, 8], ['vx', NUM, 4], ['vy', NUM, 4], ['vz', NUM, 4],
  ['ttl', TIMER], ['r', NUM, 4], ['t', NUM, 1],
];
// Campi che ai client non servono (o che conoscono già dalla configurazione).
const SKIP_KART = new Set([...KART.map((f) => f[0]), 'idx', 'id', 'name', 'char', 'body', ...LOOK_KEYS, 'color', 'team', 'skill', 'ai', 'prevItem',
  'items', 'roulette', 'held', 'orbit',
  // stato interno della fisica: serve solo a chi prevede, che lo riceve da OwnEncoder
  'prevDrift', 'glideT', 'wallT', 'safeS', 'cutT', 'wrongT', 'outT', 'tricked']);
const SKIP_ENTITY = new Set([...ENTITY.map((f) => f[0]), 'eid', 'type']);
const SKIP_OWN = new Set(['idx', 'id', 'name', 'char', 'body', ...LOOK_KEYS, 'color', 'team', 'skill', 'ai']);
const SKIP_EVENT = new Set(['type', 'k', 'x', 'y', 'tick']);
const PHASES = ['countdown', 'racing', 'finished'];

function quantize(fields, o, st, out) {
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i], kind = f[1];
    const v = f[3] ? f[3].get(o) : o[f[0]];
    if (kind === NAME) out[i] = v == null ? 0 : st.id(String(v)) + 1;
    else if (kind === BOOL) out[i] = v ? 1 : 0;
    else if (kind === ANGLE) out[i] = ((Math.round((v || 0) / TAU * TURN) % TURN) + TURN) % TURN;
    else if (kind === TIMER) out[i] = Math.ceil(v || 0);
    else {
      const n = Math.round((v === true ? 1 : v || 0) * f[2]);
      out[i] = Number.isFinite(n) ? n : 0;
    }
  }
  return out;
}
const expected = (kind, prev, dt) => (kind === TIMER && prev > 0 ? Math.max(0, prev - dt) : prev);

function writeRow(w, fields, base, now, dt) {
  let last = -1;
  for (let i = 0; i < fields.length; i++) if (now[i] !== expected(fields[i][1], base[i], dt)) last = i;
  // Maschera a gruppi di 7 campi, col bit alto che dice se ne segue un altro.
  let i = 0;
  do {
    let m = 0;
    for (let b = 0; b < 7 && i + b < fields.length; b++) if (now[i + b] !== expected(fields[i + b][1], base[i + b], dt)) m |= 1 << b;
    i += 7;
    w.u8(i <= last ? m | 128 : m);
  } while (i <= last);
  for (let k = 0; k <= last; k++) {
    const kind = fields[k][1], p = expected(kind, base[k], dt);
    if (now[k] === p) continue;
    let d = now[k] - p;
    if (kind === ANGLE) { if (d > TURN / 2) d -= TURN; else if (d <= -TURN / 2) d += TURN; }
    w.vari(d);
  }
}
function readRow(r, fields, row, dt) {
  const n = fields.length;
  for (let i = 0; i < n; i++) row[i] = expected(fields[i][1], row[i], dt);
  const masks = [];
  let m;
  do { m = r.u8(); masks.push(m & 127); if (masks.length > 32) throw new RangeError('maschera troppo lunga'); } while (m & 128);
  for (let g = 0; g < masks.length; g++) {
    for (let b = 0; b < 7; b++) {
      if (!(masks[g] & (1 << b))) continue;
      const i = g * 7 + b;
      if (i >= n) throw new RangeError('campo sconosciuto');
      row[i] += r.vari();
      if (fields[i][1] === ANGLE) row[i] = ((row[i] % TURN) + TURN) % TURN;
    }
  }
}
function valueAt(f, q, st) {
  switch (f[1]) {
    case NAME: return q ? st.get(q - 1) : null;
    case BOOL: return q === 1;
    case ANGLE: return (q > TURN / 2 ? q - TURN : q) / TURN * TAU;
    case TIMER: return q;
    default: return q / f[2];
  }
}
const iK = Object.fromEntries(KART.map((f, i) => [f[0], i]));
const FLAT_KART = KART.map((f, i) => [f, i]).filter(([f]) => !f[3]);
function kartFromRow(row, extra, st) {
  const k = {};
  for (const [f, i] of FLAT_KART) k[f[0]] = valueAt(f, row[i], st);
  const name = (key) => valueAt(KART[iK[key]], row[iK[key]], st);
  const item = (n) => { const id = name('item' + n); return id ? { id, charges: row[iK['charges' + n]] } : null; };
  k.items = [item(0), item(1)];
  k.roulette = [row[iK.roulette0], row[iK.roulette1]];
  const held = name('heldId'), orbit = name('orbitId');
  k.held = held ? { id: held } : null;
  k.orbit = orbit ? { id: orbit, n: row[iK.orbitN], phase: row[iK.orbitPhase] / 64 } : null;
  return Object.assign(k, extra);
}

// Liste di contatori (scatole, monete): si prova sia "invariati" sia "scesi di dt" e si tiene la base che costa meno.
function writeTimers(w, base, now, dt) {
  const same = [], down = [];
  for (let i = 0; i < now.length; i++) {
    const v = Math.round(now[i]) || 0;
    if (v !== base[i]) same.push(i);
    if (v !== expected(TIMER, base[i], dt)) down.push(i);
  }
  const falling = down.length < same.length, idx = falling ? down : same;
  w.varu(idx.length * 2 + (falling ? 1 : 0));
  let at = 0;
  for (const i of idx) { w.varu(i - at); w.vari(Math.round(now[i]) || 0); at = i; }
  for (let i = 0; i < now.length; i++) base[i] = Math.round(now[i]) || 0;
}
function readTimers(r, row, dt) {
  const head = r.varu();
  if (head % 2) for (let i = 0; i < row.length; i++) row[i] = expected(TIMER, row[i], dt);
  let at = 0;
  for (let n = Math.floor(head / 2); n > 0; n--) {
    at += r.varu();
    if (at >= row.length) throw new RangeError('indice fuori lista');
    row[at] = r.vari();
  }
}

/** Stato di partenza comune a chi scrive e a chi legge. */
class Baseline {
  constructor(st = new StringTable()) {
    this.st = st;
    this.tick = 0;
    this.karts = [];
    this.ents = new Map(); // eid → {type, row, extra}
    this.boxes = [];
    this.coins = [];
    this.order = '';
  }
}

function writeHead(w, race) {
  w.varu(race.tick);
  w.u8(Math.max(0, PHASES.indexOf(race.phase)));
  w.varu(Math.max(0, Math.round(race.countdown || 0)));
  w.varu(Math.max(0, Math.round(race.timeLeft || 0)));
  w.varu(Math.max(0, Math.round(race.hazardTick ?? race.tick)));
  w.u8(race.trackState ?? 1);
  w.varu(Math.max(0, Math.round(race.stateWarn || 0)));
}

function writeBody(w, b, race, dt) {
  const { st } = b;
  w.u8(race.karts.length);
  for (let i = 0; i < race.karts.length; i++) {
    const kart = race.karts[i];
    let k = b.karts[i];
    if (!k) k = b.karts[i] = { row: new Array(KART.length).fill(0), now: new Array(KART.length).fill(0), extra: new Map() };
    quantize(KART, kart, st, k.now);
    writeRow(w, KART, k.row, k.now, dt);
    [k.row, k.now] = [k.now, k.row];
    writeDictDelta(w, st, k.extra, kart, SKIP_KART);
  }
  const alive = new Set();
  for (const e of race.entities) alive.add(e.eid);
  const gone = [];
  for (const eid of b.ents.keys()) if (!alive.has(eid)) gone.push(eid);
  w.varu(gone.length);
  for (const eid of gone) { w.varu(eid); b.ents.delete(eid); }
  // Un'entità invariata non occupa neppure un byte: si scrive il proprio blocco in prova e lo si annulla se è vuoto.
  const at = w.n;
  w.varu(0); w.varu(0); // posto per il conteggio (fino a 16383 entità)
  let n = 0;
  for (const ent of race.entities) {
    let e = b.ents.get(ent.eid);
    const fresh = !e;
    if (fresh) {
      e = { type: ent.type, row: new Array(ENTITY.length).fill(0), now: new Array(ENTITY.length).fill(0), extra: new Map() };
      b.ents.set(ent.eid, e);
    }
    const mark = w.n;
    w.varu(ent.eid * 2 + (fresh ? 1 : 0));
    if (fresh) w.varu(st.id(ent.type));
    const head = w.n;
    quantize(ENTITY, ent, st, e.now);
    writeRow(w, ENTITY, e.row, e.now, dt);
    [e.row, e.now] = [e.now, e.row];
    writeDictDelta(w, st, e.extra, ent, SKIP_ENTITY);
    if (!fresh && w.n === head + 2 && w.buf[head] === 0 && w.buf[head + 1] === 0) w.n = mark; else n++;
  }
  w.buf[at] = (n % 128) | 128;
  w.buf[at + 1] = Math.floor(n / 128);
  while (b.boxes.length < race.boxes.length) b.boxes.push(0);
  while (b.coins.length < race.coinsT.length) b.coins.push(0);
  w.varu(race.boxes.length);
  writeTimers(w, b.boxes, race.boxes, dt);
  w.varu(race.coinsT.length);
  writeTimers(w, b.coins, race.coinsT, dt);
  const order = (race.finishOrder || []).join();
  if (order === b.order) w.u8(0);
  else { b.order = order; w.u8(1); w.varu(race.finishOrder.length); for (const i of race.finishOrder) w.u8(i); }
}

function writeEvents(w, st, events, tick) {
  w.varu(events.length);
  for (const ev of events) {
    w.varu(st.id(ev.type));
    w.vari(ev.k ?? -1);
    w.varu(Math.max(0, tick - (ev.tick ?? tick)));
    w.vari(Math.round(ev.x || 0));
    w.vari(Math.round(ev.y || 0));
    writeDictDelta(w, st, new Map(), ev, SKIP_EVENT);
  }
}

/** Codificatore delle istantanee di una gara, comune a tutti i client. `events`: eventi dall'ultima istantanea, con `tick`. */
export class SnapshotEncoder {
  constructor() { this.b = new Baseline(); this.body = new ByteWriter(4096); this.out = new ByteWriter(4096); this.sent = 0; }

  encode(race, events = []) {
    const { b, body, out } = this;
    body.reset(); out.reset();
    writeHead(body, race);
    writeBody(body, b, race, Math.max(0, race.tick - b.tick));
    writeEvents(body, b.st, events, race.tick);
    b.tick = race.tick;
    out.u8(0);
    b.st.write(out, this.sent);
    this.sent = b.st.list.length;
    out.bytes(body.buf.subarray(0, body.n));
    return out.done();
  }
  /** Fotogramma chiave: porta chi lo legge allo stesso punto di chi ha letto tutti i delta fin qui (si chiama dopo encode). */
  keyframe(race, events = []) {
    const { body, out } = this;
    body.reset(); out.reset();
    const fresh = new Baseline(this.b.st);
    writeHead(body, race);
    writeBody(body, fresh, race, 0);
    writeEvents(body, this.b.st, events, race.tick);
    out.u8(1);
    this.b.st.write(out, 0);
    out.bytes(body.buf.subarray(0, body.n));
    return out.done();
  }
}

export class SnapshotDecoder {
  constructor() { this.b = null; }

  /** → {tick, phase, countdown, timeLeft, hazardTick, trackState, stateWarn, karts, entities, boxes, coinsT, finishOrder, events} con oggetti sempre nuovi. */
  decode(bytes) {
    const r = bytes instanceof ByteReader ? bytes : new ByteReader(bytes);
    const key = r.u8() === 1;
    if (key) this.b = new Baseline();
    const b = this.b;
    if (!b) throw new RangeError('delta senza fotogramma chiave');
    const { st } = b;
    st.read(r);
    const f = { tick: r.varu(), phase: PHASES[r.u8()], countdown: r.varu(), timeLeft: r.varu(), hazardTick: r.varu(), trackState: r.u8(), stateWarn: r.varu() };
    const dt = key ? 0 : Math.max(0, f.tick - b.tick);
    b.tick = f.tick;
    f.karts = [];
    const nk = r.u8();
    for (let i = 0; i < nk; i++) {
      const k = (b.karts[i] ||= { row: new Array(KART.length).fill(0), extra: {} });
      readRow(r, KART, k.row, dt);
      readDictDelta(r, st, k.extra);
      f.karts.push(kartFromRow(k.row, k.extra, st));
    }
    for (let n = r.varu(); n > 0; n--) b.ents.delete(r.varu());
    const changed = new Set();
    for (let n = r.varu(); n > 0; n--) {
      const head = r.varu(), eid = Math.floor(head / 2);
      if (head % 2) b.ents.set(eid, { type: st.get(r.varu()), row: new Array(ENTITY.length).fill(0), extra: {} });
      const e = b.ents.get(eid);
      if (!e) throw new RangeError('entità sconosciuta');
      readRow(r, ENTITY, e.row, dt);
      readDictDelta(r, st, e.extra);
      changed.add(eid);
    }
    f.entities = [];
    for (const [eid, e] of b.ents) {
      if (!changed.has(eid)) for (let i = 0; i < ENTITY.length; i++) e.row[i] = expected(ENTITY[i][1], e.row[i], dt);
      const o = { eid, type: e.type };
      for (let i = 0; i < ENTITY.length; i++) o[ENTITY[i][0]] = valueAt(ENTITY[i], e.row[i], st);
      f.entities.push(Object.assign(o, e.extra));
    }
    const nb = r.varu();
    while (b.boxes.length < nb) b.boxes.push(0);
    readTimers(r, b.boxes, dt);
    const nc = r.varu();
    while (b.coins.length < nc) b.coins.push(0);
    readTimers(r, b.coins, dt);
    f.boxes = b.boxes.slice();
    f.coinsT = b.coins.slice();
    if (r.u8()) { b.finish = []; for (let n = r.varu(); n > 0; n--) b.finish.push(r.u8()); }
    f.finishOrder = (b.finish || []).slice();
    f.events = [];
    for (let n = r.varu(); n > 0; n--) {
      const ev = { type: st.get(r.varu()), k: r.vari() };
      ev.tick = f.tick - r.varu();
      ev.x = r.vari();
      ev.y = r.vari();
      f.events.push(readDictDelta(r, st, ev));
    }
    return f;
  }
}

/** Il kart di chi riceve, a precisione piena e a differenze: uno per connessione. */
export class OwnEncoder {
  constructor() { this.reset(); this.w = new ByteWriter(512); this.body = new ByteWriter(512); }
  reset() { this.st = new StringTable(); this.base = new Map(); this.fresh = true; }
  encode(kart) {
    const from = this.st.list.length;
    this.body.reset(); this.w.reset();
    writeDictDelta(this.body, this.st, this.base, kart, SKIP_OWN);
    this.w.u8(this.fresh ? 1 : 0);
    this.fresh = false;
    this.st.write(this.w, from);
    this.w.bytes(this.body.buf.subarray(0, this.body.n));
    return this.w.done();
  }
}
export class OwnDecoder {
  constructor() { this.st = null; this.state = {}; }
  /** → copia nuova dello stato completo del kart (senza i campi fissi della configurazione). */
  decode(bytes) {
    const r = new ByteReader(bytes);
    if (r.u8() === 1) { this.st = new StringTable(); this.state = {}; }
    if (!this.st) throw new RangeError('delta senza stato iniziale');
    this.st.read(r);
    readDictDelta(r, this.st, this.state);
    // Oggetti e liste vanno copiati: la previsione li modifica e lo stato ricevuto deve restare intatto.
    const copy = {};
    for (const k in this.state) { const v = this.state[k]; copy[k] = v !== null && typeof v === 'object' ? structuredClone(v) : v; }
    return copy;
  }
}
