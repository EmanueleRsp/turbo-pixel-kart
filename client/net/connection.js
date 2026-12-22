// Il collegamento col server: apertura, rientro automatico col gettone, latenza, smistamento dei messaggi.
import { WS_PATH, PROTOCOL, BIN, CLOSE, CLOSE_TEXT, encodePing } from '/shared/net/protocol.js';
import { ByteReader } from '/shared/net/bytes.js';

const TOKEN_KEY = 'turbo-pixel-kart:gettone';
const RETRY = [300, 700, 1500, 2500, 4000];
const GIVE_UP = 90000;            // per quanto si tenta di rientrare da soli
const SILENCE = 7000;             // senza alcun messaggio il collegamento è morto anche se nessuno lo ha chiuso
const FINAL = new Set([CLOSE.KICKED, CLOSE.FULL, CLOSE.VERSION, CLOSE.REPLACED]);

function tokenStore() {
  let mem = null;
  return {
    get() { try { return sessionStorage.getItem(TOKEN_KEY) ?? mem; } catch { return mem; } },
    set(v) { mem = v; try { if (v) sessionStorage.setItem(TOKEN_KEY, v); else sessionStorage.removeItem(TOKEN_KEY); } catch { /* storage negato: vale la copia in memoria */ } },
  };
}

/**
 * `profile()` → {name, char, body}. Eventi: 'json' (messaggio), 'frame' (byte, istante), 'status', 'rtt' (ms).
 * status: 'fermo' | 'apro' | 'dentro' | 'rientro' | 'chiuso'
 */
export function createConnection({ url = null, profile, Socket = globalThis.WebSocket, now = () => performance.now(), store = tokenStore() }) {
  const handlers = { json: new Set(), frame: new Set(), status: new Set(), rtt: new Set() };
  const emit = (type, ...a) => { for (const fn of [...handlers[type]]) fn(...a); };
  let ws = null, tries = 0, downSince = 0, timer = null, beat = null, pingN = 0, lastHeard = 0, lastPing = 0;
  const sent = new Map();

  const conn = {
    status: 'fermo', error: '', rtt: 0, me: null, server: null,
    pingEvery: 2000,

    on(type, fn) { handlers[type].add(fn); return () => handlers[type].delete(fn); },
    open() { if (ws || timer) return; tries = 0; downSince = 0; connect('apro'); },
    send(obj) { if (conn.status === 'dentro' && ws.readyState === 1) ws.send(JSON.stringify(obj)); },
    sendBytes(b) { if (conn.status === 'dentro' && ws.readyState === 1 && ws.bufferedAmount < 32768) ws.send(b); },
    /** Esce di propria volontà: il posto si libera subito. */
    close() {
      conn.send({ t: 'leave' });
      store.set(null);
      shut();
      set('fermo');
    },
  };

  function set(status, error = '') { conn.status = status; conn.error = error; emit('status', status); }
  function shut() {
    clearTimeout(timer); clearInterval(beat); timer = beat = null;
    const old = ws;
    ws = null;
    if (old) { old.onopen = old.onmessage = old.onclose = old.onerror = null; try { old.close(); } catch { /* già chiuso */ } }
  }
  const address = () => url || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${WS_PATH}`;

  function connect(status) {
    timer = null;
    set(status);
    let sock;
    try { sock = new Socket(address()); } catch { lost(0); return; }
    ws = sock;
    sock.binaryType = 'arraybuffer';
    lastHeard = now();
    sock.onopen = () => sock.send(JSON.stringify({ t: 'hello', v: PROTOCOL, token: store.get() || undefined, ...profile() }));
    sock.onmessage = (ev) => { lastHeard = now(); receive(ev.data); };
    sock.onclose = (ev) => { if (ws === sock) lost(ev.code); };
    sock.onerror = () => {}; // seguirà sempre onclose
    clearInterval(beat);
    beat = setInterval(tick, 250);
  }

  function tick() {
    const t = now();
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
    if (msg.t === 'welcome') {
      store.set(msg.token);
      conn.me = msg.id;
      conn.server = { lan: msg.lan, tailscale: msg.tailscale, port: msg.port };
      tries = 0; downSince = 0;
      set('dentro');
    }
    emit('json', msg);
  }

  function lost(code) {
    const was = conn.status;
    shut();
    if (FINAL.has(code)) {
      if (code === CLOSE.KICKED) store.set(null);
      set('chiuso', CLOSE_TEXT[code]);
      return;
    }
    downSince ||= now();
    // Al primo ingresso si insiste poco: se il server non c'è è meglio dirlo subito.
    const first = was === 'apro';
    if ((first && tries >= 2) || now() - downSince > GIVE_UP) {
      set('chiuso', first ? 'Nessuna stanza a questo indirizzo.' : CLOSE_TEXT[code] || 'Collegamento perso.');
      return;
    }
    set(first ? 'apro' : 'rientro', code === CLOSE.SHUTDOWN ? CLOSE_TEXT[code] : '');
    timer = setTimeout(() => connect(conn.status), RETRY[Math.min(tries++, RETRY.length - 1)]);
  }
  return conn;
}
