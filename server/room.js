// La stanza: chi c'è, chi comanda, in che momento siamo. lobby → caricamento → gara → lobby;
// in coppa tra una gara e l'altra ci sono i risultati.
import { randomBytes } from 'node:crypto';
import { MODE, TICK, MAX_KARTS, TRACKS, ARENAS, CUPS } from '../shared/constants.js';
import { STAGE, LIMITS, CLOSE, PROTOCOL, DEFAULT_SETTINGS, mergeSettings, cleanName, cleanChar, cleanBody } from '../shared/net/protocol.js';
import { makeBots, paint, gridOrder, addPoints } from '../shared/net/roster.js';
import { Match } from './match.js';
import { createTicker } from './ticker.js';

const TIMES = Object.freeze({
  load: 20000,       // attesa massima dei client che caricano la pista
  after: 4500,       // la gara resta viva dopo l'arrivo, per godersela
  results: 25000,    // poi si va avanti da soli
  grace: 12000,      // chi cade in lobby tiene il posto (basta ricaricare la pagina)
  lonely: 20000,     // gara che nessuno guarda
  publish: 100,      // al più un aggiornamento della stanza ogni tanto
});

export class Room {
  constructor({ sim, addresses = () => ({ lan: [], tailscale: [] }), port = () => 0, times = {}, log = () => {} }) {
    this.sim = sim; this.addresses = addresses; this.port = port; this.log = log;
    this.times = { ...TIMES, ...times };
    this.members = new Map();       // id → membro
    this.byToken = new Map();
    this.hostId = null;
    this.settings = { ...DEFAULT_SETTINGS };
    this.stage = STAGE.LOBBY;
    this.stageEnds = 0;
    this.match = null; this.raceInfo = null;
    this.raceId = randomBytes(3).readUIntLE(0, 3) + 1; // casuale: dopo un riavvio del server un vecchio numero non deve combaciare
    this.cup = null; this.results = null;
    this.nextId = 1; this.seed = randomBytes(4).readUInt32LE();
    this.pubTimer = null; this.stageTimer = null;
    this.ticker = createTicker(() => this.tick());
  }

  // --- persone ---------------------------------------------------------------------------------------------------

  /** Entra (o rientra col gettone). `conn`: {json(obj), send(bytes), buffered(), close(codice), ping}. */
  join(conn, msg) {
    if (msg.v !== PROTOCOL) { conn.close(CLOSE.VERSION); return null; }
    let m = typeof msg.token === 'string' ? this.byToken.get(msg.token) : null;
    if (m) {
      if (m.conn) { const old = m.conn; this.unplug(m); old.close(CLOSE.REPLACED); }
      clearTimeout(m.graceTimer);
      // Mentre era via il suo posto può averlo preso un altro.
      if (m.seat < 0 && !m.spect) m.spect = this.players().length >= MAX_KARTS;
    } else {
      // Il posto tenuto a chi è caduto non deve lasciare fuori chi c'è davvero.
      if (this.members.size >= LIMITS.clients) { const gone = [...this.members.values()].find((o) => !o.conn && o.seat < 0); if (gone) this.forget(gone); }
      if (this.members.size >= LIMITS.clients) { conn.close(CLOSE.FULL); return null; }
      m = { id: this.nextId++, token: randomBytes(16).toString('hex'), name: '', char: '', body: '', ready: false, spect: false, seat: -1, loaded: 0, watch: 0, conn: null, graceTimer: null };
      this.members.set(m.id, m);
      this.byToken.set(m.token, m);
      m.spect = this.players().length >= MAX_KARTS;
    }
    m.conn = conn;
    this.setProfile(m, msg);
    this.pickHost();
    conn.json({ t: 'welcome', v: PROTOCOL, id: m.id, token: m.token, port: this.port(), ...this.addresses() });
    conn.json(this.state());
    // Chi era in gara o la guardava ci torna subito; chi è nuovo sceglie se guardare.
    if (this.match && (m.seat >= 0 || m.watch === this.raceId)) this.sendStart(m);
    this.publish();
    return m;
  }

  setProfile(m, msg) {
    m.name = this.freeName(cleanName(msg.name) || m.name || `Pilota ${m.id}`, m);
    m.char = cleanChar(msg.char, m.char || undefined);
    m.body = cleanBody(msg.body, m.body || undefined);
  }
  freeName(name, self) {
    const taken = new Set([...this.members.values()].filter((o) => o !== self).map((o) => o.name.toLowerCase()));
    if (!taken.has(name.toLowerCase())) return name;
    for (let i = 2; ; i++) { const n = `${name.slice(0, LIMITS.name - String(i).length - 1).trim()} ${i}`; if (!taken.has(n.toLowerCase())) return n; }
  }

  /** Collegamento caduto o chiuso. */
  drop(m, conn) {
    if (m.conn !== conn) return;
    this.unplug(m);
    if (m.seat >= 0 && this.match) this.match.setAway(m.seat, true);
    else this.waitOrForget(m);
    this.pickHost();
    if (!this.online().length && !this.awaited()) this.empty();
    this.checkLoaded();
    this.publish();
  }
  waitOrForget(m) { clearTimeout(m.graceTimer); m.graceTimer = setTimeout(() => { if (!m.conn) { this.forget(m); this.publish(); } }, this.times.grace); }
  unplug(m) { if (m.conn) this.match?.removeViewer(m.conn); m.conn = null; m.ready = false; m.loaded = 0; }
  forget(m) {
    clearTimeout(m.graceTimer);
    this.members.delete(m.id);
    this.byToken.delete(m.token);
    if (m.seat >= 0 && this.match) this.match.setAway(m.seat, true);
    if (this.cup && !this.match) this.cup.table = this.cup.table.filter((r) => r.id !== `u${m.id}`);
    this.pickHost();
  }
  leave(m, code) {
    const { conn } = m;
    this.unplug(m);
    this.forget(m);
    conn?.close(code);
    if (!this.online().length && !this.awaited()) this.empty();
    this.checkLoaded();
    this.publish();
  }
  pickHost() {
    if (this.members.get(this.hostId)?.conn) return;
    this.hostId = this.online()[0]?.id ?? null;
  }
  online() { return [...this.members.values()].filter((m) => m.conn); }
  /** Qualcuno è caduto dalla gara in corso e può ancora rientrare: a chiuderla, se non torna, pensa il tempo di tick(). */
  awaited() { return !!this.match && [...this.members.values()].some((m) => !m.conn && m.seat >= 0); }
  players() { return this.online().filter((m) => !m.spect); }

  // --- messaggi --------------------------------------------------------------------------------------------------

  /** → false se il messaggio non ha senso (conta come errore di chi lo manda). */
  handle(m, msg) {
    const host = m.id === this.hostId;
    switch (msg.t) {
      case 'profile': this.setProfile(m, msg); break;
      case 'ready': m.ready = msg.v === true && !m.spect; break;
      case 'spect':
        if (msg.v !== true && m.spect && this.players().length >= MAX_KARTS) return true;
        m.spect = msg.v === true; m.ready = false; break;
      case 'settings': if (host && this.stage === STAGE.LOBBY) this.settings = mergeSettings(this.settings, msg.s); break;
      case 'start': if (host && this.stage === STAGE.LOBBY) this.begin(msg.force === true, m); break;
      case 'next': if (host && this.stage === STAGE.RESULTS) this.advance(); break;
      case 'stop':
        if (!host || this.stage === STAGE.LOBBY) break;
        // Agli altri la gara sparisce da sotto: va detto chi l'ha chiusa.
        for (const o of this.online()) if (o !== m) o.conn.json({ t: 'notice', text: `${m.name} ha chiuso la ${this.cup ? 'coppa' : 'gara'}.` });
        this.toLobby(); break;
      case 'kick': {
        const who = this.members.get(msg.id);
        if (host && who && who !== m) { this.log(`${who.name} è stato tolto dalla stanza`); this.leave(who, CLOSE.KICKED); }
        break;
      }
      case 'loaded': if (this.match && msg.race === this.raceId) this.onLoaded(m, msg.again === true); break;
      case 'watch': if (this.match) this.sendStart(m); break;
      case 'quit': if (this.match && msg.race === this.raceId && m.loaded === this.raceId) this.quitRace(m); break;
      case 'leave': this.leave(m, 1000); break;
      default: return false;
    }
    if (m.conn) this.publish();
    return true;
  }
  input(m, packet) { if (this.match && m.seat >= 0 && m.loaded === this.raceId && this.stage === STAGE.RACE) this.match.addInputs(m.seat, packet); }

  // --- gara ------------------------------------------------------------------------------------------------------

  begin(force, host) {
    const players = this.players();
    if (!players.length) { host.conn?.json({ t: 'notice', text: 'Serve almeno un pilota in gara.' }); return; }
    const missing = players.filter((p) => p !== host && !p.ready).length;
    if (missing && !force) { host.conn?.json({ t: 'confirm', missing }); return; }
    this.cup = this.settings.mode === 'coppa' ? { id: this.settings.cup, round: 0, table: [], bots: [] } : null;
    this.results = null;
    this.launch();
  }

  launch() {
    const { settings: s, cup } = this, seed = (this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0) || 1;
    const all = this.players(), humans = all.slice(0, MAX_KARTS);
    for (const m of all.slice(MAX_KARTS)) { m.spect = true; m.conn.json({ t: 'notice', text: 'I posti in gara sono finiti: questa la guardi.' }); }
    if (!humans.length) { this.toLobby(); return; }
    const people = humans.map((m) => ({ id: `u${m.id}`, name: m.name, char: m.char, body: m.body, bot: false }));
    const bots = makeBots({ humans: people, fill: s.fill, skill: s.skill, seed, keep: cup?.bots });
    if (cup) cup.bots = bots;
    // Prima i colori e poi la griglia: in coppa la griglia cambia a ogni gara, la livrea no.
    const drivers = paint([...people, ...bots]);
    const players = gridOrder(drivers.filter((d) => !d.bot), drivers.filter((d) => d.bot), seed, cup?.table.length ? cup.table : null);
    const battle = s.mode === 'battaglia';
    const trackId = battle ? s.arena : cup ? CUPS.find((c) => c.id === cup.id).tracks[cup.round] : s.track;
    const config = {
      trackId, mode: battle ? MODE.BATTLE : MODE.RACE, cc: s.cc, mirror: s.mirror && !battle, seed,
      items: battle || s.items, players,
    };
    for (const m of this.members.values()) { m.seat = -1; m.loaded = 0; m.ready = false; }
    for (const m of humans) m.seat = players.findIndex((p) => p.id === `u${m.id}`);
    this.raceId++;
    try { this.match = new Match({ sim: this.sim, config, seats: humans.map((m) => m.seat) }); } catch (e) { this.fail(e); return; }
    this.raceInfo = { trackId, name: [...TRACKS, ...ARENAS].find((t) => t.id === trackId).name };
    this.expected = new Set(this.online().map((m) => m.id));
    this.setStage(STAGE.LOADING, this.times.load);
    this.log(`Gara ${this.raceId}: ${this.raceInfo.name}, ${humans.length} in gara e ${bots.length} bot`);
    for (const m of this.online()) this.sendStart(m);
  }

  sendStart(m) {
    if (!m.conn) return;
    m.loaded = 0;
    m.watch = this.raceId;
    this.match.removeViewer(m.conn);
    m.conn.json({ t: 'start', race: this.raceId, config: this.match.race.config, you: m.seat });
  }
  /** `again`: il client ha perso il filo e chiede di ricominciare da un fotogramma chiave. */
  onLoaded(m, again = false) {
    if (m.loaded === this.raceId && !again) return;
    m.loaded = this.raceId;
    this.match.addViewer(m.conn, m.seat);
    this.checkLoaded();
  }
  checkLoaded() {
    if (this.stage !== STAGE.LOADING) return;
    const wait = this.online().filter((m) => this.expected.has(m.id)), ready = wait.filter((m) => m.loaded === this.raceId).length;
    for (const m of wait) m.conn.json({ t: 'loading', race: this.raceId, ready, total: wait.length });
    if (wait.length && ready === wait.length) this.go();
  }
  go() {
    this.setStage(STAGE.RACE);
    // Chi non ha caricato in tempo parte col bot al volante e subentra appena è pronto.
    for (const m of this.members.values()) if (m.seat >= 0 && m.loaded !== this.raceId) this.match.setAway(m.seat, true);
    this.ticker.start();
  }
  watched() { return this.online().some((m) => m.loaded === this.raceId); }
  /** Un errore nella simulazione chiude la gara, non il server. */
  fail(e) {
    this.log(`Gara interrotta da un errore: ${e.stack || e}`);
    for (const m of this.online()) m.conn.json({ t: 'notice', text: 'La gara si è interrotta per un errore.' });
    this.toLobby();
  }
  tick() {
    try { this.match.step(); } catch (e) { this.fail(e); return; }
    // Una gara che nessuno guarda più si chiude: chi è caduto ha però il tempo di rientrare.
    this.lonely = this.watched() ? 0 : (this.lonely || 0) + 1;
    if (this.lonely > this.times.lonely / 1000 * TICK) { this.lonely = 0; this.toLobby(); return; }
    if (this.match.finished) {
      this.afterTicks = (this.afterTicks || 0) + 1;
      if (this.afterTicks >= this.times.after / 1000 * TICK) this.finish();
    }
  }
  quitRace(m) {
    this.match.removeViewer(m.conn);
    m.loaded = 0; m.watch = 0;
    if (m.seat >= 0) this.match.setAway(m.seat, true);
    this.expected.delete(m.id);
    const waiting = this.stage === STAGE.LOADING && this.online().some((o) => this.expected.has(o.id));
    // A gara finita chi esce va solo ai risultati: la chiusura e i punti seguono il loro corso.
    if (!waiting && !this.watched() && !this.awaited() && !this.match.finished) this.toLobby();
    else this.checkLoaded();
  }

  finish() {
    const { match } = this;
    const karts = match.race.karts, players = match.race.config.players;
    const order = match.order().map((i) => players[i]);
    const go = Math.min(...karts.filter((k) => k.finished).map((k) => k.finishTick), Infinity);
    this.results = {
      track: this.raceInfo.name, battle: match.race.config.mode === MODE.BATTLE,
      rows: match.order().map((i, n) => {
        const k = karts[i], p = players[i];
        return {
          id: p.id, name: p.name, char: p.char, color: p.color, bot: p.bot, rank: n + 1, score: k.score || 0,
          gap: k.finished && Number.isFinite(go) ? Math.max(0, k.finishTick - go) : null,
          best: k.lapTimes?.length ? Math.min(...k.lapTimes) : null,
        };
      }),
    };
    if (this.cup) {
      this.cup.table = addPoints(this.cup.table, order);
      this.cup.round++;
    }
    this.endMatch();
    // La tabella d'arrivo si vede già nella schermata di gara: solo la coppa ha una sosta sua, per la classifica.
    if (this.cup) this.setStage(STAGE.RESULTS, this.times.results); else this.setStage(STAGE.LOBBY);
    this.publish();
  }
  endMatch() {
    this.ticker.stop();
    this.afterTicks = 0;
    for (const m of this.online()) if (m.loaded === this.raceId) m.conn.json({ t: 'end', race: this.raceId });
    this.match = null; this.raceInfo = null;
    for (const m of [...this.members.values()]) { m.seat = -1; m.loaded = 0; if (!m.conn) this.waitOrForget(m); }
  }
  get cupTotal() { return CUPS.find((c) => c.id === this.cup.id).tracks.length; }
  advance() {
    if (this.cup && this.cup.round < this.cupTotal) this.launch();
    else this.toLobby();
  }
  toLobby() {
    if (this.match) this.endMatch(); else for (const m of this.members.values()) m.seat = -1;
    this.cup = null; this.results = null;
    this.setStage(STAGE.LOBBY);
    this.publish();
  }
  empty() {
    if (this.match) this.endMatch();
    this.cup = null; this.results = null;
    this.setStage(STAGE.LOBBY);
  }
  setStage(stage, ms = 0) {
    this.stage = stage;
    clearTimeout(this.stageTimer);
    this.stageEnds = ms ? performance.now() + ms : 0;
    if (ms) this.stageTimer = setTimeout(() => (stage === STAGE.LOADING ? this.go() : this.advance()), ms);
  }

  // --- stato pubblico --------------------------------------------------------------------------------------------

  state() {
    return {
      t: 'room', stage: this.stage, host: this.hostId, settings: this.settings,
      left: this.stageEnds ? Math.max(0, Math.round((this.stageEnds - performance.now()) / 1000)) : 0,
      members: [...this.members.values()].map((m) => ({
        id: m.id, name: m.name, char: m.char, body: m.body, ready: m.ready, spect: m.spect, on: !!m.conn, racing: m.seat >= 0,
        ping: m.conn ? Math.round(m.conn.ping || 0) : -1,
      })),
      race: this.raceInfo, raceId: this.match ? this.raceId : 0, results: this.results,
      cup: this.cup && { id: this.cup.id, round: this.cup.round, total: this.cupTotal, table: this.cup.table },
    };
  }
  publish() {
    if (this.pubTimer) return;
    this.pubTimer = setTimeout(() => {
      this.pubTimer = null;
      const text = JSON.stringify(this.state());
      for (const m of this.online()) m.conn.text(text);
    }, this.times.publish);
  }
  close() {
    this.ticker.stop();
    clearTimeout(this.pubTimer); clearTimeout(this.stageTimer);
    for (const m of this.members.values()) { clearTimeout(m.graceTimer); m.conn?.close(CLOSE.SHUTDOWN); }
  }
}
