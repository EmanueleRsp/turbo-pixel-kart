// La stanza: chi c'è, chi comanda, in che momento siamo. lobby → caricamento → gara → lobby;
// in coppa tra una gara e l'altra ci sono i risultati.
import { randomBytes } from 'node:crypto';
import { GAME, KARTS, MODE, TICK, MAX_KARTS, TRACKS, ARENAS, CUPS } from '../shared/constants.js';
import { STAGE, LIMITS, CLOSE, PROTOCOL, DEFAULT_SETTINGS, mergeSettings, cleanName, cleanChar, cleanBody, cleanCode, cleanKarts, cleanTeam, lentBody } from '../shared/net/protocol.js';
import { ASK_MS, ASK_RACE_MS, INVITE_MS, cleanAccess, cleanFace, cleanLobbyName, cleanPass, cleanPid } from '../shared/net/lan.js';
import { cleanLook } from '../shared/look.js';
import { cleanCard, earnedLook } from '../shared/net/card.js';
import { hashCode } from '../shared/hash.js';
import { cupUndecided } from '../shared/progress/cups.js';
import { makeBots, paint, gridOrder, addPoints } from '../shared/net/roster.js';
import { dealTeams, seatPeople, snakeTeams, teamKarts } from '../shared/net/teams.js';
import { NIGHT_ID, nightConfig, nightCup, nightKarts } from '../shared/night.js';
import { Match } from './match.js';
import { createTicker } from './ticker.js';

const TIMES = Object.freeze({
  load: 20000,       // attesa massima dei client che caricano la pista
  after: 4500,       // la gara resta viva dopo l'arrivo, per godersela
  arrivals: 20000,   // e, se qualcuno è ancora in pista, al massimo così tanto: intanto la tabella si completa
  results: 25000,    // poi si va avanti da soli
  lent: 120000,      // l'host che cade o cambia pagina ritrova il ruolo se torna entro questo tempo
  grace: 12000,      // chi cade in lobby tiene il posto (basta ricaricare la pagina)
  lonely: 20000,     // gara che nessuno guarda
  publish: 100,      // al più un aggiornamento della stanza ogni tanto
  ask: ASK_MS, askRace: ASK_RACE_MS, invite: INVITE_MS,
});

const MAX_ASKS = 8, MAX_NO = 2;     // richieste in attesa tutte insieme, e quanti rifiuti prima di non sentire più la stessa persona
const secret = () => randomBytes(8).toString('hex');

const OUTCOME_AFTER = 2 * TICK;   // l'esito aspetta chi taglia il traguardo subito dopo la bandiera, e arriva prima della tabella

export class Room {
  /** `fixed`: il nome di una lobby sempre aperta, che si vede anche vuota. `net`: porta gli inviti e sa quando qualcosa cambia ({id, changed, invite, cancel, nameOf, unique}). */
  constructor({ sim, addresses = () => ({ lan: [], tailscale: [] }), port = () => 0, times = {}, log = () => {}, fixed = '' }) {
    this.sim = sim; this.fixed = fixed; this.shownAs = ''; this.net = null; this.addresses = addresses; this.port = port; this.log = log;
    this.times = { ...TIMES, ...times };
    this.members = new Map();       // id → membro
    this.byToken = new Map();
    this.hostId = null;
    this.lent = null;            // il ruolo di host dato in prestito: {back: di chi è, until: entro quando deve tornare}
    this.settings = { ...DEFAULT_SETTINGS };
    this.stage = STAGE.LOBBY;
    this.stageEnds = 0;
    this.match = null; this.raceInfo = null;
    this.serial = randomBytes(5).toString('hex');      // con il numero di gara rende unico ogni esito
    this.raceId = randomBytes(3).readUIntLE(0, 3) + 1; // casuale: dopo un riavvio del server un vecchio numero non deve combaciare
    this.cup = null; this.results = null;
    this.nextId = 1; this.seed = randomBytes(4).readUInt32LE();
    this.pubTimer = null; this.stageTimer = null;
    this.ticker = createTicker(() => this.tick());
    this.asks = new Map(); this.invites = new Map();      // richieste di entrare; inviti mandati, per segreto
    this.nextAsk = 1; this.closed = false;
    this.renew();
  }

  // --- persone ---------------------------------------------------------------------------------------------------

  /** Entra (o rientra col gettone, o col codice dell'account). `conn`: {json(obj), send(bytes), buffered(), close(codice), ping}. */
  join(conn, msg) {
    if (typeof msg.game === 'string' && msg.game !== GAME) { conn.close(CLOSE.GAME); return null; }
    if (msg.v !== PROTOCOL) { conn.close(CLOSE.VERSION); return null; }
    let m = typeof msg.token === 'string' ? this.byToken.get(msg.token) : null;
    // Chi ha chiuso la pagina non ha più il gettone: il posto rimasto vuoto lo riconosce dal codice dell'account, che gli altri non vedono.
    const code = cleanCode(msg.code);
    if (!m && code) m = [...this.members.values()].find((o) => !o.conn && o.code === code) || null;
    if (!m) {
      const keys = this.keysOf(conn, msg), way = this.gate(conn, keys, cleanPass(msg.pass));
      if (way === 'invito') { conn.close(CLOSE.INVITE_ONLY); return null; }
      if (way === 'richiesta') { this.request(conn, msg, keys); return null; }
    }
    return this.admit(conn, msg, m);
  }
  /** Dentro. `m`: il posto che aveva già, se lo si è riconosciuto. */
  admit(conn, msg, m = null) {
    const code = cleanCode(msg.code);
    if (m) {
      if (m.conn) { const old = m.conn; this.unplug(m); old.close(CLOSE.REPLACED); }
      clearTimeout(m.graceTimer);
      // Mentre era via il suo posto può averlo preso un altro.
      if (m.seat < 0 && !m.spect) m.spect = this.players().length >= MAX_KARTS;
    } else {
      // Il posto tenuto a chi è caduto non deve lasciare fuori chi c'è davvero.
      if (this.members.size >= LIMITS.clients) { const gone = [...this.members.values()].find((o) => !o.conn && o.seat < 0); if (gone) this.forget(gone); }
      if (this.members.size >= LIMITS.clients) { conn.close(CLOSE.FULL); return null; }
      m = { id: this.nextId++, token: randomBytes(16).toString('hex'), name: '', char: '', body: '', karts: [], look: cleanLook(), team: null, ready: false, spect: false, seat: -1, loaded: 0, watch: 0, conn: null, graceTimer: null, code: null, racer: null, gaveUp: false, outcome: null, card: null, mic: false, done: false, back: this.wayBack(cleanPass(msg.pass), code), visit: 0 };
      this.members.set(m.id, m);
      this.byToken.set(m.token, m); this.backs.set(m.back, code);
      m.spect = this.players().length >= MAX_KARTS;
    }
    m.conn = conn; conn.member = m;
    m.visit++;
    m.own = conn.own === true; m.pid = cleanPid(msg.pid); m.from = conn.from || '';
    this.setProfile(m, msg);
    // È entrato: non è più fuori, e l'invito non serve più.
    for (const k of this.keysOf(conn, msg)) this.barred.delete(k), this.no.delete(k);
    for (const i of [...this.invites.values()]) if (i.pass === msg.pass || (m.pid && i.pid === m.pid)) this.dropInvite(i);
    this.pickHost();
    if (this.lent?.back === m.back && performance.now() < this.lent.until) { this.lent.until = Infinity; this.giveBack(); }
    conn.json({ t: 'welcome', v: PROTOCOL, id: m.id, token: m.token, back: m.back, sid: this.net?.id ?? '', port: this.port(), ...this.addresses() });
    conn.json(this.state());
    // Caduto proprio all'arrivo: la sua gara lo ha aspettato.
    if (m.outcome) { conn.json(m.outcome); m.outcome = null; }
    // Chi era in gara o la guardava ci torna subito; chi è nuovo sceglie se guardare.
    if (this.match && (m.seat >= 0 || m.watch === this.raceId)) this.sendStart(m);
    this.publish();
    return m;
  }

  // --- chi può entrare -------------------------------------------------------------------------------------------

  /** Regole di partenza: valgono finché dentro c'è qualcuno. Svuotata, la lobby torna aperta a tutti. */
  renew() {
    this.access = 'aperta'; this.custom = ''; this.barred = new Set(); this.no = new Map(); this.link = secret(); this.backs = new Map(); this.lent = null;
    for (const i of [...this.invites.values()]) this.dropInvite(i);
  }
  /** Il permesso di rientrare è uno per persona: chi torna dopo che il suo posto è scaduto ritrova quello, così uscendo o venendo espulso non ne resta uno in giro. */
  wayBack(pass, code) { return this.backs.has(pass) ? pass : (code && [...this.backs].find(([, c]) => c === code)?.[0]) || secret(); }
  /** Come si riconosce una persona: l'account, la scheda aperta e, se non ha né l'uno né l'altra, l'indirizzo. */
  keysOf(conn, msg) { const k = [cleanCode(msg.code), cleanPid(msg.pid)].filter(Boolean); return k.length ? k : [conn.from || '?']; }
  /** → 'aperta' (entra), 'richiesta' o 'invito'. Chi è al computer che ospita entra sempre; chi è stato espulso deve chiedere, o essere invitato di nuovo. */
  gate(conn, keys, pass) {
    if (!this.members.size || conn.own || this.invites.has(pass)) return 'aperta';
    const out = keys.some((k) => this.barred.has(k));
    if (!out && this.backs.has(pass)) return 'aperta';      // c'era già: ha cambiato pagina
    if (this.access === 'invito') return !out && pass === this.link ? 'aperta' : 'invito';
    return out || (this.access === 'richiesta' && pass !== this.link) ? 'richiesta' : 'aperta';
  }
  request(conn, msg, keys) {
    const no = keys.map((k) => this.no.get(k)).find(Boolean), now = performance.now();
    if (no && no.n < MAX_NO && now - no.at < this.times.ask) { conn.close(CLOSE.DENIED); return; }
    if (this.members.size >= LIMITS.clients || this.asks.size >= MAX_ASKS) { conn.close(CLOSE.FULL); return; }
    // Dopo due rifiuti chi ospita non la vede più: a chi chiede risulta senza risposta.
    const ask = { id: this.nextAsk++, conn, msg, keys, face: { ...cleanFace(msg), name: cleanName(msg.name) || 'Pilota' }, hidden: !!no && no.n >= MAX_NO, cap: now + this.times.askRace, until: 0, timer: null };
    conn.ask = ask;
    this.asks.set(ask.id, ask);
    this.arm(ask);
    this.publish();
  }
  /** Mentre si corre chi ospita non può rispondere: la richiesta aspetta la fine della gara, ma non per sempre. */
  arm(ask) {
    clearTimeout(ask.timer);
    const now = performance.now(), idle = this.stage === STAGE.LOBBY || this.stage === STAGE.RESULTS;
    ask.until = idle ? now + this.times.ask : Math.max(now, ask.cap);
    ask.timer = setTimeout(() => this.settle(ask, CLOSE.NO_ANSWER), ask.until - now);
    ask.conn.json({ t: 'waiting', host: this.members.get(this.hostId)?.name ?? '', label: this.label(), busy: !idle, left: Math.round((ask.until - now) / 1000) });
  }
  /** Chiude una richiesta: `code` è il motivo, oppure 0 se entra. */
  settle(ask, code) {
    if (!this.withdraw(ask)) return;
    ask.conn.ask = null;
    if (code) ask.conn.close(code); else this.admit(ask.conn, ask.msg);
  }
  withdraw(ask) { clearTimeout(ask.timer); if (!this.asks.delete(ask.id)) return false; this.publish(); return true; }
  answer(id, yes) {
    const ask = this.asks.get(id);
    if (!ask || ask.hidden) return;
    if (!yes) for (const k of ask.keys) this.no.set(k, { n: (this.no.get(k)?.n || 0) + 1, at: performance.now() });
    this.settle(ask, yes ? 0 : CLOSE.DENIED);
  }
  setAccess(v) {
    this.access = cleanAccess(v, this.access);
    for (const ask of [...this.asks.values()]) {
      if (this.access === 'invito') this.settle(ask, CLOSE.INVITE_ONLY);
      else if (this.access === 'aperta' && !ask.keys.some((k) => this.barred.has(k))) this.settle(ask, 0);
    }
  }

  // --- inviti ----------------------------------------------------------------------------------------------------

  invite(m, list) {
    const host = m.id === this.hostId, tell = (text) => m.conn?.json({ t: 'notice', text });
    if (!this.net) return;
    if (!host && this.access !== 'aperta') { tell('In questa lobby invita solo l\'host.'); return; }
    const pids = [...new Set((Array.isArray(list) ? list : [list]).map(cleanPid).filter(Boolean))].slice(0, LIMITS.clients * 2);
    for (const pid of pids) {
      if (this.barred.has(pid) && !host) { tell(`Dopo un'espulsione solo l'host può invitare di nuovo${this.net.nameOf(pid) ? ` ${this.net.nameOf(pid)}` : ''}.`); continue; }
      if ([...this.members.values()].some((o) => o.conn && o.pid === pid) || [...this.invites.values()].some((i) => i.pid === pid)) continue;
      const i = { pass: secret(), pid, by: m.id, name: this.net.nameOf(pid), alone: pids.length === 1, until: performance.now() + this.times.invite, timer: null };
      i.timer = setTimeout(() => this.refused(i.pass), this.times.invite);
      this.invites.set(i.pass, i);
      this.net.invite(pid, { pass: i.pass, by: { name: m.name, char: m.char, ...earnedLook(m.look, m.card) }, left: this.times.invite }).then((ok) => { if (!ok && this.invites.has(i.pass)) { this.dropInvite(i, false); tell(`${i.name || 'Questa persona'} non è più in rete.`); this.publish(); } });
    }
  }
  /** Scaduto o rifiutato: a chi ha invitato si dice la stessa cosa. */
  refused(pass) {
    const i = this.invites.get(pass);
    if (!i) return;
    this.dropInvite(i, false);
    if (i.alone) this.members.get(i.by)?.conn?.json({ t: 'notice', text: `Invito non accettato${i.name ? `: ${i.name}` : ''}` });
    this.publish();
  }
  dropInvite(i, tell = true) { clearTimeout(i.timer); if (this.invites.delete(i.pass) && tell) this.net?.cancel(i.pid, i.pass); }

  setProfile(m, msg) {
    m.name = this.freeName(cleanName(msg.name) || m.name || `Giocatore ${m.id}`, m);
    m.char = cleanChar(msg.char, m.char || undefined);
    m.body = cleanBody(msg.body, m.body || undefined);
    if (msg.look) m.look = cleanLook(msg.look);
    if (Array.isArray(msg.karts)) m.karts = cleanKarts(msg.karts);
    if ('code' in msg) m.code = cleanCode(msg.code);
  }
  freeName(name, self) {
    const taken = new Set([...this.members.values()].filter((o) => o !== self).map((o) => o.name.toLowerCase()));
    if (!taken.has(name.toLowerCase())) return name;
    for (let i = 2; ; i++) { const n = `${name.slice(0, LIMITS.name - String(i).length - 1).trim()} ${i}`; if (!taken.has(n.toLowerCase())) return n; }
  }

  /** Collegamento caduto o chiuso. */
  drop(m, conn) {
    if (m.conn !== conn || this.closed) return;
    this.lend(m);
    this.unplug(m);
    if (m.seat >= 0 && this.match) this.match.lost(m.seat);
    else this.waitOrForget(m);
    this.pickHost();
    if (!this.online().length && !this.awaited()) this.empty();
    this.checkLoaded();
    this.publish();
  }
  /** Chi cade tiene il posto per un po'. Durante una coppa chi ha già dei punti lo tiene finché non è finita: può tornare quando vuole. */
  waitOrForget(m) { clearTimeout(m.graceTimer); m.graceTimer = setTimeout(() => { if (m.conn || this.scored(m)) return; this.forget(m); this.publish(); }, this.times.grace); }
  scored(m) { return !!this.cup?.table.some((r) => r.id === `u${m.id}`); }
  unplug(m) { if (m.conn) this.match?.removeViewer(m.conn); m.conn = null; m.ready = false; m.loaded = 0; m.mic = false; }
  forget(m) {
    clearTimeout(m.graceTimer);
    this.members.delete(m.id);
    for (const i of [...this.invites.values()]) if (i.by === m.id) this.dropInvite(i);
    this.byToken.delete(m.token);
    for (const o of this.members.values()) o.conn?.offers.delete(m.id);
    if (m.seat >= 0 && this.match) this.match.retire(m.seat);
    if (this.cup && !this.match) this.cup.table = this.cup.table.filter((r) => r.id !== `u${m.id}`);
    this.pickHost();
    if (!this.members.size) this.vacate();
  }
  /** Non c'è più nessuno: chi aspettava entra, la prossima lobby ricomincia da capo. */
  vacate() { this.empty(); this.renew(); for (const ask of [...this.asks.values()]) this.settle(ask, 0); }
  leave(m, code, why = '') {
    const { conn } = m;
    this.unplug(m);
    this.forget(m);
    conn?.close(code, why);
    if (!this.online().length && !this.awaited()) this.empty();
    this.checkLoaded();
    this.publish();
  }
  pickHost() {
    const old = this.members.get(this.hostId);
    if (old?.conn) return;
    const had = this.hostId !== null, next = this.online()[0];
    this.hostId = next?.id ?? null;
    if (had && next) next.conn.json({ t: 'notice', text: `${old ? `${old.name} non è più nella lobby: ora` : 'Ora'} l'host sei tu.` });
  }
  /** Chi cade o cambia pagina non rinuncia al ruolo: lo tiene un altro finché torna. */
  lend(m) {
    const now = performance.now();
    if (this.lent && now >= this.lent.until) this.lent = null;      // scaduto: chi è tornato tardi non lo riapre ricaricando la pagina
    if (this.lent ? this.lent.back === m.back : m.id === this.hostId) this.lent = { back: m.back, until: now + this.times.lent };
  }
  /** Chi è tornato lo riprende, ma non a metà di una gara: allora aspetta che finisca. */
  giveBack() {
    if (this.lent?.until !== Infinity || (this.stage !== STAGE.LOBBY && this.stage !== STAGE.RESULTS)) return;
    const m = this.online().find((o) => o.back === this.lent.back), held = this.members.get(this.hostId);
    if (!m) return;
    this.crown(m, held && held !== m ? 'Sei di nuovo l\'host.' : '');
    if (held !== m) held?.conn?.json({ t: 'notice', text: `${m.name} è di nuovo l'host.` });
    this.publish();
  }
  /** Esce per scelta, sua o dell'host: non rientra col permesso e non riprende il ruolo. */
  revoke(m) { this.backs.delete(m.back); if (this.lent?.back === m.back) this.lent = null; }
  crown(m, text) { this.lent = null; this.hostId = m.id; if (text) m.conn.json({ t: 'notice', text }); }
  online() { return [...this.members.values()].filter((m) => m.conn); }
  /**
   * Qualcuno è caduto dalla gara in corso, o tra una gara di coppa e l'altra, e può ancora rientrare. A chiudere, se non torna,
   * pensano il tempo di tick() e quello della classifica.
   */
  awaited() { return [...this.members.values()].some((m) => !m.conn && (this.match ? m.seat >= 0 : this.scored(m))); }
  players() { return this.online().filter((m) => !m.spect); }

  // --- messaggi --------------------------------------------------------------------------------------------------

  /** → false se il messaggio non ha senso (conta come errore di chi lo manda). */
  handle(m, msg) {
    const host = m.id === this.hostId;
    switch (msg.t) {
      case 'profile': this.setProfile(m, msg); break;
      case 'card': m.card = cleanCard(msg.card); break;
      case 'card?': {
        // Si risponde a chi chiede e basta: la scheda non sta nello stato della stanza. L'impronta serve a «Tra voi due».
        const who = this.members.get(msg.id);
        if (who) m.conn?.json({ t: 'card', id: who.id, card: who.card, tag: who.code ? hashCode(who.code) : null });
        return true;
      }
      case 'ready': m.ready = msg.v === true && !m.spect; break;
      case 'spect':
        if (msg.v !== true && m.spect && this.players().length >= MAX_KARTS) return true;
        m.spect = msg.v === true; m.ready = false; break;
      case 'team': m.team = cleanTeam(msg.v); break;
      case 'settings':
        if (host && this.stage === STAGE.LOBBY) {
          this.settings = mergeSettings(this.settings, msg.s);
          // voce spenta: tutti i microfoni si azzerano, così non riemerge un mic fantasma
          if (this.settings.voice === 'no') for (const o of this.members.values()) o.mic = false;
        }
        break;
      case 'start': if (host && this.stage === STAGE.LOBBY) this.begin(msg.force === true, m); break;
      case 'next': if (host && this.stage === STAGE.RESULTS) this.advance(); break;
      case 'stop':
        if (!host || this.stage === STAGE.LOBBY) break;
        // Agli altri la gara sparisce da sotto: va detto chi l'ha chiusa.
        for (const o of this.online()) if (o !== m) o.conn.json({ t: 'notice', text: `${m.name} ha chiuso ${this.cup ? (this.cup.id === NIGHT_ID ? 'il torneo' : 'la coppa') : 'la gara'}.` });
        this.toLobby(); break;
      case 'kick': {
        const who = this.members.get(msg.id);
        if (!host || !who || who === m || who.own) break;
        for (const k of [who.code, who.pid].filter(Boolean)) this.barred.add(k);
        if (!who.code && !who.pid) this.barred.add(who.from || '?');
        this.log(`${who.name} è stato espulso dalla lobby`);
        this.revoke(who);
        this.leave(who, CLOSE.KICKED, m.name);
        break;
      }
      case 'host': {
        const who = this.members.get(msg.id);
        if (host && who?.conn && who !== m) this.crown(who, `${m.name} ti ha nominato host.`);
        break;
      }
      // Chi è al computer che ospita può sempre riprendersi il ruolo, ma non a metà di una gara.
      case 'claim': if (m.own && !host && (this.stage === STAGE.LOBBY || this.stage === STAGE.RESULTS)) { const old = this.members.get(this.hostId); this.crown(m, ''); old?.conn?.json({ t: 'notice', text: `${m.name} ha ripreso il ruolo di host.` }); } break;
      case 'access': if (host) this.setAccess(msg.v); break;
      case 'name': if (host) this.custom = cleanLobbyName(msg.v); break;
      case 'answer': if (host) this.answer(msg.id, msg.yes === true); break;
      case 'invite': this.invite(m, msg.to); break;
      case 'close':
        if (!host) break;
        for (const o of [...this.members.values()]) if (o !== m) this.leave(o, CLOSE.CLOSED, m.name);
        this.leave(m, 1000); break;
      case 'mic': if (this.settings.voice === 'no') break; if (typeof msg.v !== 'boolean') return false; m.mic = msg.v; break;
      case 'rtc': return this.relay(m, msg);
      case 'loaded': if (this.match && msg.race === this.raceId) this.onLoaded(m, msg.again === true); break;
      case 'watch': if (this.match) this.sendStart(m); break;
      case 'quit': if (this.match && msg.race === this.raceId && m.loaded === this.raceId) this.quitRace(m); break;
      case 'leave': this.revoke(m); this.leave(m, 1000); break;
      default: return false;
    }
    if (m.conn) this.publish();
    return true;
  }
  /** Inoltra un messaggio 'rtc' al destinatario, ricostruito campo per campo. → true (accettato, anche se buttato). */
  relay(m, msg) {
    if (this.settings.voice === 'no') return true;
    if (!Number.isInteger(msg.to) || !Number.isInteger(msg.n)) return false;
    const k = msg.k;
    if (k !== 'offer' && k !== 'answer') return false;
    if (typeof msg.sdp !== 'string') return false;
    const to = this.members.get(msg.to);
    if (!to?.conn || to === m) return true;
    // Un'offerta consuma la quota; una risposta passa solo se quell'offerta c'è stata, e una volta sola.
    if (k === 'offer') { if (!m.conn.signal()) return true; to.conn.offers.set(m.id, msg.n); }
    else if (m.conn.offers.get(to.id) !== msg.n || !m.conn.offers.delete(to.id)) return true;
    to.conn.json({ t: 'rtc', from: m.id, visit: m.visit, n: msg.n, k, sdp: msg.sdp });
    return true;
  }

  input(m, packet) { if (this.match && m.seat >= 0 && m.loaded === this.raceId && this.stage === STAGE.RACE) this.match.addInputs(m.seat, packet); }

  // --- gara ------------------------------------------------------------------------------------------------------

  begin(force, host) {
    const players = this.players();
    if (!players.length) { host.conn?.json({ t: 'notice', text: 'Serve almeno un giocatore in gara.' }); return; }
    if (this.settings.mode === 'eliminazione' && Math.max(players.length, this.settings.fill) < 2) { host.conn?.json({ t: 'notice', text: 'Per l\'eliminazione servono almeno due kart: alza «Kart in gara».' }); return; }
    // Coi bot le squadre sono sempre pari; senza, basta che ci sia qualcuno da tutte e due le parti.
    if (this.settings.mode === 'squadre' && this.settings.fill < 2 && new Set(seatPeople(players.map((p) => p.team))).size < 2) { host.conn?.json({ t: 'notice', text: 'L\'altra squadra è vuota: qualcuno cambi squadra, oppure alza «Squadre».' }); return; }
    const missing = players.filter((p) => p !== host && !p.ready).length;
    if (missing && !force) { host.conn?.json({ t: 'confirm', missing }); return; }
    const plan = this.settings.mode === 'serata' ? nightCup(randomBytes(4).readUInt32LE()) : this.settings.mode === 'coppa' ? CUPS.find((c) => c.id === this.settings.cup) : null;
    this.cup = plan && { id: plan.id, tracks: plan.tracks, round: 0, table: [], bots: [] };
    this.results = null;
    this.launch();
  }

  launch() {
    const { settings: s, cup } = this, night = cup?.id === NIGHT_ID, seed = (this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0) || 1;
    const all = this.players(), humans = all.slice(0, MAX_KARTS);
    for (const m of all.slice(MAX_KARTS)) { m.spect = true; m.conn.json({ t: 'notice', text: 'La griglia è al completo: segui questa gara da spettatore.' }); }
    if (!humans.length) { this.toLobby(); return; }
    const people = humans.map((m) => ({ id: `u${m.id}`, name: m.name, char: m.char, body: this.bodyOf(m), ...earnedLook(m.look, m.card), title: m.card?.title || '', bot: false }));
    const squads = s.mode === 'squadre', wants = humans.map((m) => m.team);
    const fill = night ? nightKarts(s.fill, people.length) : squads ? teamKarts(seatPeople(wants), s.fill) : s.fill;
    const bots = makeBots({ humans: people, fill, skill: s.skill, seed, keep: cup?.bots });
    if (cup) cup.bots = bots;
    // Prima i colori e poi la griglia: in coppa la griglia cambia a ogni gara, la livrea no.
    let drivers = paint([...people, ...bots]);
    if (squads) drivers = dealTeams(drivers.filter((d) => !d.bot).map((d, i) => ({ ...d, want: wants[i] })), drivers.filter((d) => d.bot));
    let players = gridOrder(drivers.filter((d) => !d.bot), drivers.filter((d) => d.bot), seed, cup?.table.length ? cup.table : null);
    const event = night ? nightConfig(cup.round) : {};
    // Nella serata le squadre le fa il gioco, alla pari, sulla classifica di quel momento.
    if (event.rules?.teams) { const teams = snakeTeams(players); players = players.map((p, i) => ({ ...p, team: teams[i] })); }
    const battle = squads || s.mode === 'battaglia' || event.mode === MODE.BATTLE;
    const trackId = cup ? cup.tracks[cup.round] : battle ? s.arena : s.track;
    const rules = event.rules ?? (squads ? { teams: true } : s.mode === 'eliminazione' ? { knockout: true } : null);
    const config = {
      trackId, mode: battle ? MODE.BATTLE : MODE.RACE, cc: s.cc, mirror: s.mirror && !battle, seed,
      items: battle || (event.items ?? s.items), power: s.power, players, ...(rules ? { rules } : {}), ...(rules?.knockout ? { endAlone: true } : {}),
    };
    this.lineup = players;   // la gara può vestirli in divisa: classifica e podio li ricordano com'erano
    for (const m of this.members.values()) { m.seat = -1; m.loaded = 0; m.ready = false; m.done = m.told = false; }
    // Il codice di adesso: chi cambia account a gara iniziata la conclude con quello con cui è partito. Nella configurazione, che vedono tutti, non entra.
    for (const m of humans) Object.assign(m, { seat: players.findIndex((p) => p.id === `u${m.id}`), racer: m.code, gaveUp: false, outcome: null });
    this.told = this.moveOn = false;
    this.raceId++;
    try { this.match = new Match({ sim: this.sim, config, seats: humans.map((m) => m.seat), ...this.times.match }); } catch (e) { this.fail(e); return; }
    this.raceInfo = { trackId, name: [...TRACKS, ...ARENAS].find((t) => t.id === trackId).name };
    this.expected = new Set(this.online().map((m) => m.id));
    this.setStage(STAGE.LOADING, this.times.load);
    this.log(`Gara ${this.raceId}: ${this.raceInfo.name}, ${humans.length} in gara e ${bots.length} del computer`);
    for (const m of this.online()) this.sendStart(m);
  }

  /** Con i kart da vincere non prestati, chi non ha il suo corre col primo, e lo sa. */
  bodyOf(m) {
    const body = lentBody(m.body, m.karts, this.settings.lend), name = (id) => KARTS.find((k) => k.id === id).name;
    if (body !== m.body) m.conn.json({ t: 'notice', text: `${name(m.body)} è da sbloccare: in questa lobby corri con ${name(body)}.` });
    return body;
  }

  sendStart(m) {
    if (!m.conn) return;
    m.loaded = 0;
    m.watch = this.raceId;
    this.match.removeViewer(m.conn);
    m.conn.json({ t: 'start', race: this.raceId, config: this.match.race.config, you: m.seat, cup: this.cup && { id: this.cup.id, round: this.cup.round, total: this.cupTotal } });
  }
  /** `again`: il client ha perso il filo e chiede di ricominciare da un fotogramma chiave. */
  onLoaded(m, again = false) {
    if (m.loaded === this.raceId && !again) return;
    m.loaded = this.raceId; m.gaveUp = false;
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
    // Chi arriva o è eliminato smette subito di sentirsi in gara: gli altri devono saperlo adesso.
    for (const m of this.members.values()) {
      const k = m.seat >= 0 ? this.match.race.karts[m.seat] : null;
      if (k?.finished && !m.done) { m.done = true; this.publish(); }
      if (k && !!k.out !== !!m.told) { m.told = !!k.out; this.publish(); }
    }
    // Una gara che nessuno guarda più si chiude: chi è caduto ha però il tempo di rientrare.
    this.lonely = this.watched() ? 0 : (this.lonely || 0) + 1;
    if (this.lonely > this.times.lonely / 1000 * TICK) { this.lonely = 0; this.toLobby(); return; }
    if (this.match.finished) {
      this.afterTicks = (this.afterTicks || 0) + 1;
      if (this.afterTicks === 1) this.publish();       // in stanza si legge che la gara è finita
      if (this.afterTicks >= OUTCOME_AFTER && !this.told && !this.undecided()) this.sendOutcome();
      if (this.afterTicks >= this.times.after / 1000 * TICK && this.settled()) this.finish();
    }
  }
  /** La tabella d'arrivo è definitiva: sono arrivati tutti, chi ospita è andato avanti, non la guarda più nessuno o si è aspettato abbastanza. */
  settled() { return this.moveOn || !this.match.racing.length || !this.watched() || this.afterTicks >= this.times.arrivals / 1000 * TICK; }
  /** All'ultima gara di una coppa il posto finale di qualcuno dipende ancora da chi è in pista. */
  undecided() {
    const { cup, match, lineup } = this;
    if (!cup || cup.round + 1 < this.cupTotal) return false;
    const missing = lineup.filter((p) => !cup.table.some((r) => r.id === p.id)).map((p) => ({ id: p.id, points: 0, places: [] }));
    return cupUndecided([...cup.table, ...missing], match.order().map((i) => lineup[i].id), new Set(match.racing.map((k) => lineup[k.idx].id)), lineup.filter((p) => !p.bot).map((p) => p.id), new Set(match.race.karts.filter((k) => k.quit).map((k) => lineup[k.idx].id)));
  }
  /** I piloti nell'ordine d'arrivo, com'erano prima della divisa; chi si è ritirato è segnato, e non prende punti. */
  arrived() { const { match, lineup } = this; return match.order().map((i) => (match.race.karts[i].quit ? { ...lineup[i], quit: true } : lineup[i])); }
  quitRace(m) {
    if (m.id === this.hostId && this.match.finished) this.moveOn = true;
    this.match.removeViewer(m.conn);
    m.loaded = 0; m.watch = 0;
    if (m.seat >= 0) { const k = this.match.race.karts[m.seat]; m.gaveUp = !k.finished && !k.out && !this.match.finished; this.match.lost(m.seat); }   // il kart aspetta come quello di chi è caduto: si può rientrare
    this.expected.delete(m.id);
    const waiting = this.stage === STAGE.LOADING && this.online().some((o) => this.expected.has(o.id));
    // A gara finita chi esce va solo ai risultati: la chiusura e i punti seguono il loro corso.
    if (!waiting && !this.watched() && !this.awaited() && !this.match.finished) this.toLobby();
    else this.checkLoaded();
  }

  /** L'esito della gara a chi l'ha corsa, uno per volta: ciascuno ci trova il proprio account, degli altri solo l'impronta. */
  sendOutcome() {
    if (this.told) return;
    this.told = true;
    const { match, cup, lineup: players } = this;
    const racers = [...this.members.values()].filter((m) => m.seat >= 0 && !m.gaveUp), last = !!cup && cup.round + 1 >= this.cupTotal;
    const table = last && Object.fromEntries(addPoints(cup.table, this.arrived()).map((r, i) => [r.id, { place: i + 1, points: r.points }]));
    const o = match.tally.outcome({
      id: `${this.serial}-${this.raceId}`, kind: 'lan', skill: this.settings.skill, table: table || null,
      context: cup && { cup: { id: cup.id, cls: match.race.config.mirror ? 'specchio' : String(match.race.config.cc), race: cup.round + 1, last } },
      people: racers.map((m) => ({ idx: m.seat, seat: -1, account: m.racer })),
    });
    for (const m of racers) {
      const msg = { t: 'outcome', race: this.raceId, o: { ...o, rows: o.rows.map((r) => (r.idx === m.seat ? r : { ...r, account: null })) } };
      if (m.conn) m.conn.json(msg); else m.outcome = msg;
    }
  }

  finish() {
    const { match } = this;
    this.sendOutcome();
    const karts = match.race.karts, players = this.lineup, { rules } = match.race.config;
    const order = this.arrived();
    const go = Math.min(...karts.filter((k) => k.finished).map((k) => k.finishTick), Infinity);
    this.results = {
      track: this.raceInfo.name, teams: rules?.teams ? { win: karts[match.order()[0]].team, score: match.race.rule.score } : null, battle: match.race.config.mode === MODE.BATTLE,
      rows: match.order().map((i, n) => {
        const k = karts[i], p = players[i];
        return {
          id: p.id, name: p.name, char: p.char, ...cleanLook(p), color: p.color, bot: p.bot, rank: n + 1, team: k.team, score: k.score || 0, out: k.outRound || 0, quit: !!k.quit,
          gap: (k.finished || k.lateTick) && Number.isFinite(go) ? Math.max(0, (k.finished ? k.finishTick : k.lateTick) - go) : null,
          best: k.lapTimes?.length ? Math.min(...k.lapTimes) : null,
        };
      }),
    };
    if (this.cup) {
      this.cup.table = addPoints(this.cup.table, order);
      this.cup.round++;
    }
    this.endMatch({ order: match.order(), late: karts.map((k) => k.lateTick || 0) });
    // La tabella d'arrivo si vede già nella schermata di gara: solo la coppa ha una sosta sua, per la classifica.
    if (this.cup) this.setStage(STAGE.RESULTS, this.times.results); else this.setStage(STAGE.LOBBY);
    this.publish();
  }
  /** `final`: {order, late}, l'ordine d'arrivo definitivo; manca se la gara è stata interrotta. */
  endMatch(final = null) {
    this.ticker.stop();
    this.afterTicks = 0;
    for (const m of this.online()) if (m.loaded === this.raceId) m.conn.json({ t: 'end', race: this.raceId, ...final });
    this.match = null; this.raceInfo = null;
    for (const m of [...this.members.values()]) { m.seat = -1; m.loaded = 0; if (!m.conn) this.waitOrForget(m); }
  }
  get cupTotal() { return this.cup.tracks.length; }
  advance() {
    if (this.cup && this.cup.round < this.cupTotal) this.launch();
    else this.toLobby();
  }
  toLobby() {
    const { cup } = this;
    this.cup = null;
    if (this.match) this.endMatch(); else for (const m of this.members.values()) { m.seat = -1; if (cup && !m.conn) this.waitOrForget(m); }
    this.results = null;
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
    this.giveBack();
    for (const ask of this.asks.values()) this.arm(ask);
  }

  // --- stato pubblico --------------------------------------------------------------------------------------------

  state() {
    return {
      t: 'room', stage: this.stage, host: this.hostId, settings: this.settings, access: this.access, label: this.label(),
      invited: [...this.invites.values()].map((i) => ({ pid: i.pid, left: Math.max(0, Math.round((i.until - performance.now()) / 1000)) })),
      left: this.stageEnds ? Math.max(0, Math.round((this.stageEnds - performance.now()) / 1000)) : 0,
      members: [...this.members.values()].map((m) => ({
        id: m.id, name: m.name, char: m.char, body: m.body, ...earnedLook(m.look, m.card), title: m.card?.title || '', team: m.team, ready: m.ready, spect: m.spect, on: !!m.conn, own: !!m.own, pid: m.pid || '', racing: m.seat >= 0, out: !!this.match?.race.karts[m.seat]?.out,
        ping: m.conn ? Math.round(m.conn.ping || 0) : -1,
        mic: m.mic, seat: m.seat, done: m.done, visit: m.visit,
      })),
      race: this.raceInfo, ending: !!this.match?.finished, raceId: this.match ? this.raceId : 0, results: this.results,
      cup: this.cup && { id: this.cup.id, round: this.cup.round, total: this.cupTotal, table: this.cup.table },
    };
  }
  publish() {
    if (this.pubTimer) return;
    this.pubTimer = setTimeout(() => {
      this.pubTimer = null;
      const text = JSON.stringify(this.state());
      for (const m of this.online()) m.conn.text(text);
      this.tellHost();
      this.net?.changed();
    }, this.times.publish);
  }
  /** Solo a chi ospita: chi sta chiedendo di entrare, e il segreto da mettere nel link d'invito. */
  tellHost() {
    const conn = this.members.get(this.hostId)?.conn;
    conn?.json({ t: 'desk', link: this.link, asks: [...this.asks.values()].filter((a) => !a.hidden).map((a) => ({ id: a.id, ...a.face, left: Math.max(0, Math.round((a.until - performance.now()) / 1000)) })) });
  }
  /** Come si chiama: il nome dato all'avvio o da chi l'ha creata, se no quello dell'host. In rete non ce ne sono due uguali. */
  label() {
    const host = this.members.get(this.hostId), name = this.fixed || this.custom || (host ? `Lobby di ${host.name}` : '');
    return this.shownAs = (name && this.net?.unique?.(name)) || name;
  }
  /** Il nome può dover cambiare per una lobby comparsa in rete: allora lo si dice a chi è dentro. */
  relabel() { const old = this.shownAs; if (this.label() !== old) this.publish(); }
  /** Come si vede nell'elenco delle lobby in rete; null se non si deve vedere. `even`: per chi riceve un invito, anche se è solo su invito. */
  card(even = false) {
    const here = this.online(), host = this.members.get(this.hostId);
    if ((!here.length && !this.fixed) || (this.access === 'invito' && here.length && !even)) return null;
    const { mode, track, arena, cup, cc, mirror } = this.settings;
    return {
      ...(host ? { name: host.name, char: host.char, ...earnedLook(host.look, host.card) } : { name: '', char: '' }), label: this.label(), access: this.access,
      busy: this.stage !== STAGE.LOBBY, players: this.players().length, full: this.members.size >= LIMITS.clients, round: this.cup ? Math.min(this.cup.round + 1, this.cupTotal) : 0, total: this.cup ? this.cupTotal : 0,
      set: { mode, track, arena, cup, cc, mirror },
    };
  }
  /** `again`: il gioco riparte da solo per un aggiornamento, e chi c'era rientra. */
  close({ again = false } = {}) {
    this.closed = true;
    this.ticker.stop();
    const who = (this.online().find((m) => m.own) ?? this.members.get(this.hostId))?.name ?? '';
    for (const a of this.asks.values()) { clearTimeout(a.timer); a.conn.close(again ? CLOSE.RESTART : CLOSE.SHUTDOWN, who); }
    for (const i of this.invites.values()) clearTimeout(i.timer);
    clearTimeout(this.pubTimer); clearTimeout(this.stageTimer);
    for (const m of this.members.values()) { clearTimeout(m.graceTimer); m.conn?.close(again ? CLOSE.RESTART : CLOSE.SHUTDOWN, who); }
  }
}
