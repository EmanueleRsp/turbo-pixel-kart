// Il collegamento col server: apertura, rientro automatico col gettone, latenza, smistamento dei messaggi.
import { WS_PATH, PROTOCOL, BIN, CLOSE, closeText, encodePing } from '/shared/net/protocol.js';
import { BRIDGE_PATH } from '/shared/net/lan.js';
import { ByteReader } from '/shared/net/bytes.js';
import { addressText } from '/shared/net/address.js';
import { GAME } from '/shared/constants.js';

const TOKEN_KEY = `turbo-${GAME}-kart:gettone`;
const RETRY = [300, 700, 1500, 2500, 4000];
const GIVE_UP = 20000, RESTART = 90000;   // per quanto si tenta di rientrare da soli; di più se il gioco si sta aggiornando
const SILENCE = 7000;             // senza alcun messaggio il collegamento è morto anche se nessuno lo ha chiuso
const FROZEN = 1500, GRACE = 2000; // un battito così in ritardo vuol dire pagina ferma: prima di giudicare si lascia arrivare ciò che è in coda
/** Dopo questi non si riprova da soli: chi ospita ha deciso, o la lobby non c'è più. */
const FINAL = new Set([CLOSE.KICKED, CLOSE.FULL, CLOSE.VERSION, CLOSE.GAME, CLOSE.REPLACED, CLOSE.INVITE_ONLY, CLOSE.DENIED, CLOSE.NO_ANSWER, CLOSE.CLOSED, CLOSE.SHUTDOWN]);

/** Un gettone per ogni stanza (`where`: l'indirizzo di un collega, o niente per la propria): rientrando si ritrova il posto giusto. */
function tokenStore() {
  const mem = {}, key = (where) => (where ? `${TOKEN_KEY}@${where}` : TOKEN_KEY);
  return {
    get(where) { try { return sessionStorage.getItem(key(where)) ?? mem[where]; } catch { return mem[where]; } },
    set(v, where) { mem[where] = v; try { if (v) sessionStorage.setItem(key(where), v); else sessionStorage.removeItem(key(where)); } catch { /* storage negato: vale la copia in memoria */ } },
  };
}

/**
 * `profile()` → {name, char, body, look, code}: il codice dell'account lo legge solo il server. Eventi: 'json' (messaggio), 'frame' (byte, istante), 'status', 'rtt' (ms).
 * status: 'fermo' | 'apro' | 'attesa' (si è chiesto di entrare) | 'dentro' | 'rientro' | 'chiuso'; `code`: il motivo dell'ultima chiusura.
 */
export function createConnection({ url = null, profile, Socket = globalThis.WebSocket, now = () => performance.now(), store = tokenStore() }) {
  const handlers = { json: new Set(), frame: new Set(), status: new Set(), rtt: new Set() };
  const emit = (type, ...a) => { for (const fn of [...handlers[type]]) fn(...a); };
  let ws = null, tries = 0, downSince = 0, timer = null, beat = null, pingN = 0, lastHeard = 0, lastPing = 0, lastTick = 0, until = GIVE_UP;
  const sent = new Map();

  const conn = {
    status: 'fermo', error: '', code: 0, rtt: 0, me: null, server: null,
    pingEvery: 2000,
    /** Il computer che ospita, {host, port}; null: la lobby da cui viene questa pagina. */
    remote: null,
    /** Il segreto di un invito: vale per un ingresso solo. */
    pass: '',
    /** Il permesso di rientrare in questa lobby da un'altra pagina, finché non la si lascia. */
    back: '',
    /** Il gioco di questo computer non risponde più, mentre si era nella lobby di un altro. */
    homeless: false,
    /** Il primo ingresso non è riuscito nemmeno una volta. */
    unreached: false,

    on(type, fn) { handlers[type].add(fn); return () => handlers[type].delete(fn); },
    open() { if (ws || timer) return; tries = 0; downSince = 0; conn.homeless = false; connect('apro'); },
    send(obj) { if (conn.status === 'dentro' && ws.readyState === 1) ws.send(JSON.stringify(obj)); },
    sendBytes(b) { if (conn.status === 'dentro' && ws.readyState === 1 && ws.bufferedAmount < 32768) ws.send(b); },
    /** Esce di propria volontà: il posto si libera subito. */
    close() {
      if (conn.status === 'attesa' && ws.readyState === 1) ws.send(JSON.stringify({ t: 'leave' }));
      conn.send({ t: 'leave' });
      store.set(null, where());
      shut();
      set('fermo');
    },
    /** Lascia la lobby di adesso ed entra in un'altra; null: nella propria. */
    goTo(remote, pass = '') { conn.close(); conn.remote = remote; conn.pass = pass; conn.back = ''; conn.open(); },
  };

  function set(status, error = '') { conn.status = status; conn.error = error; emit('status', status); }
  function shut() {
    clearTimeout(timer); clearInterval(beat); timer = beat = null;
    const old = ws;
    ws = null;
    if (old) { old.onopen = old.onmessage = old.onclose = old.onerror = null; try { old.close(); } catch { /* già chiuso */ } }
  }
  const where = () => (conn.remote ? addressText(conn.remote) : '');
  // Verso un altro computer passa il server di questa pagina: qui restano account e tempi, e vale anche dal telefono e in https.
  const base = () => url?.replace(/\/[^/]*$/, '') ?? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;
  const address = () => (conn.remote ? `${base()}${BRIDGE_PATH}?a=${where()}` : url || `${base()}${WS_PATH}`);

  function connect(status) {
    timer = null;
    set(status);
    let sock;
    try { sock = new Socket(address()); } catch { lost(0); return; }
    ws = sock;
    sock.binaryType = 'arraybuffer';
    lastHeard = lastTick = now();
    sock.onopen = () => sock.send(JSON.stringify({ t: 'hello', v: PROTOCOL, game: GAME, token: store.get(where()) || undefined, ...profile(), ...(conn.pass && { pass: conn.pass }) }));
    sock.onmessage = (ev) => { lastHeard = now(); receive(ev.data); };
    sock.onclose = (ev) => { if (ws === sock) lost(ev.code, ev.reason); };
    sock.onerror = () => {}; // seguirà sempre onclose
    clearInterval(beat);
    beat = setInterval(tick, 250);
  }

  function tick() {
    const t = now();
    if (t - lastTick > FROZEN) lastHeard = Math.max(lastHeard, t - SILENCE + GRACE);
    lastTick = t;
    if (t - lastHeard > SILENCE) { const s = ws; shut(); if (s) lost(0); return; }
    if (conn.status === 'dentro' && t - lastPing >= conn.pingEvery) {
      lastPing = t;
      sent.set(++pingN, t);
      if (sent.size > 20) sent.delete(sent.keys().next().value);
      conn.sendBytes(encodePing(pingN));
    }
  }

  function receive(data) {
    if (typeof data !== 'string') {
      const b = new Uint8Array(data);
      if (b[0] === BIN.FRAME) emit('frame', b, now());
      else if (b[0] === BIN.PONG) {
        const r = new ByteReader(b);
        r.u8();
        const n = r.varu(), t = sent.get(n);
        if (t === undefined) return;
        sent.delete(n);
        const rtt = now() - t;
        conn.rtt = conn.rtt ? conn.rtt * 0.7 + rtt * 0.3 : rtt;
        emit('rtt', rtt);
      }
      return;
    }
    const msg = JSON.parse(data);
    if (msg.t === 'waiting') set('attesa');
    if (msg.t === 'welcome') {
      store.set(msg.token, where());
      conn.me = msg.id;
      conn.server = { id: msg.sid, lan: msg.lan, tailscale: msg.tailscale, port: msg.port };
      tries = 0; downSince = 0; until = GIVE_UP; conn.pass = ''; conn.back = msg.back ?? ''; conn.homeless = false;
      set('dentro');
    }
    emit('json', msg);
  }

  function lost(code, why = '') {
    const was = conn.status;
    shut();
    conn.unreached = false;
    conn.code = code;
    if (FINAL.has(code)) {
      if (code === CLOSE.KICKED || code === CLOSE.CLOSED || code === CLOSE.SHUTDOWN) store.set(null, where());
      set('chiuso', closeText(code, why));
      return;
    }
    downSince ||= now();
    if (code === CLOSE.RESTART) until = RESTART;
    // Senza un codice il filo si è rotto prima del ponte: è il gioco di questo computer che non c'è più.
    conn.homeless = !!conn.remote && was === 'rientro' && (conn.homeless || code !== CLOSE.UNREACHED) && code !== CLOSE.RESTART;
    // Al primo ingresso si insiste poco: se il server non c'è è meglio dirlo subito.
    const first = was === 'apro' || was === 'attesa';
    if ((first && tries >= 2) || now() - downSince > until) {
      until = GIVE_UP;
      conn.unreached = first;
      set('chiuso', first ? conn.remote ? `Nessuno risponde a ${where()}.` : 'Nessuna lobby a questo indirizzo.' : 'La connessione con la lobby si è interrotta.');
      return;
    }
    set(first ? 'apro' : 'rientro', closeText(code));
    timer = setTimeout(() => connect(conn.status), RETRY[Math.min(tries++, RETRY.length - 1)]);
  }
  return conn;
}
