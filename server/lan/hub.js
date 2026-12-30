// Chi c'è in rete: tiene il filo con le pagine aperte da questo computer, con gli altri giochi trovati, e porta gli inviti dagli uni agli altri.
// Contratto: docs/CONTRATTI.md, sezione 29.
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { WebSocketServer } from 'ws';
import { INVITE_MS, LAN_API, cleanCard, cleanFace, cleanLobbyName, cleanPass, cleanPeer, cleanPerson, cleanPid, isPlainName, sameName } from '../../shared/net/lan.js';
import { LIMITS, PROTOCOL, parseMessage } from '../../shared/net/protocol.js';
import { WORK } from '../update/source.js';

const PULL_MS = 2500, PULL_BYTES = 64 * 1024, BODY = 2048, SEND_MS = 200, STAY_MS = 6 * 60000, MAX_PAGES = LIMITS.clients + 40, MAX_INVITES = 12, DEAD_MS = 25000;
const HEAD = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'cross-origin-resource-policy': 'same-origin' };
const bare = (ip = '') => ip.replace(/^::ffff:/i, '');

/** Legge al massimo `max` byte di JSON; null se è di più o non è un oggetto. */
async function json(stream, max) {
  const parts = [];
  let size = 0;
  for await (const d of stream) { size += d.length; if (size > max) return null; parts.push(d); }
  try { const v = JSON.parse(Buffer.concat(parts).toString('utf8')); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; }
}

/** L'indirizzo con cui chi usa questo computer apre il suo gioco: è lì che il suo browser tiene account e tempi. Conta solo se l'account ha un nome. */
function doorStore(root) {
  const file = root && join(root, WORK, 'porta.json');
  let door = '';
  try { door = String(JSON.parse(readFileSync(file, 'utf8')).door ?? ''); } catch { /* mai aperto finora */ }
  return {
    get: (port) => { try { const u = new URL(door); return Number(u.port || 80) === port ? u.origin : ''; } catch { return ''; } },
    set(v) { if (v === door) return; door = v; try { mkdirSync(join(root, WORK), { recursive: true }); writeFileSync(file, JSON.stringify({ door })); } catch { /* cartella in sola lettura: vale finché il gioco è acceso */ } },
  };
}

export function createHub({ id, room, port, root = null, log = () => {} }) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: LIMITS.json, perMessageDeflate: false, clientTracking: false });
  const pages = new Map();      // numero → chi ha il gioco aperto passando da questo computer
  const secrets = new Map();    // chiave della scheda → numero: ricaricando la pagina si resta la stessa persona, coi propri inviti
  const states = new Map();     // id → ciò che un altro gioco ha detto di sé
  const inbox = new Map();      // segreto dell'invito → invito per qualcuno di qui
  const door = doorStore(root);
  let discovery = null, next = 1, stamp = 1, sendTimer = null, last = '', closed = false;

  // --- che cosa si racconta agli altri giochi --------------------------------------------------------------------
  const present = () => [...pages.values()].filter((p) => p.ws && p.name && p.visible);
  const people = () => present().map((p) => ({ pid: p.pid, ...cleanPerson(p) }));
  const mine = () => ({ id, room: room.card(), people: people(), door: door.get(port()) });
  /** Il nome della nostra lobby, che in rete non ha nessun'altra: se due si chiamano uguale cede quella del gioco con l'id più alto, così la scelta è la stessa vista da ogni computer. */
  function unique(label) {
    const used = [...states].filter(([other]) => other < id && discovery?.peers.has(other)).map(([, s]) => s.room?.label ?? '');
    for (let n = 1; ; n++) { const name = n > 1 ? `${label} ${n}` : label; if (!used.some((u) => sameName(u, name))) return name; }
  }
  /** Qualcosa di nostro è cambiato: gli altri lo sapranno dal prossimo annuncio, le pagine aperte qui subito. */
  function changed() {
    if (closed) return;
    const text = JSON.stringify([room.card(), people()]);
    if (text !== last) { last = text; stamp = (stamp % 999999999) + 1; discovery?.changed(); }
    refresh();
  }
  function refresh() { sendTimer ||= setTimeout(() => { sendTimer = null; for (const p of pages.values()) tell(p); }, SEND_MS); }

  function lobbies() {
    const out = [], own = room.card();
    if (own) out.push({ id, mine: true, ...own });
    for (const p of discovery?.peers.values() ?? []) {
      const card = states.get(p.id)?.room;
      if (card) out.push({ id: p.id, host: p.host, port: p.port, old: p.v < PROTOCOL ? 'loro' : p.v > PROTOCOL ? 'qui' : '', ...card });
    }
    return out;
  }
  function tell(p) {
    if (p.ws?.readyState !== 1 || !p.met) return;
    const all = [...people(), ...[...(discovery?.peers.values() ?? [])].filter((q) => q.v === PROTOCOL).flatMap((q) => states.get(q.id)?.people ?? [])];
    // Chi ha aperto il link di un altro ma il gioco ce l'ha acceso anche sul suo computer: lì ha il suo profilo.
    const home = p.own ? null : [...(discovery?.peers.values() ?? [])].find((q) => q.host === p.from && q.v === PROTOCOL && states.has(q.id));
    const now = performance.now(), msg = {
      t: 'lan', on: !!discovery?.on, id, you: p.pid, own: p.own, lobbies: lobbies(), people: all.filter((q) => q.pid !== p.pid),
      home: home ? { door: safeDoor(home), port: home.port } : null,
      invites: [...inbox.values()].filter((i) => i.pid === p.pid).map(({ pass, by, lobby, room: where }) => ({ pass, by, lobby, room: where })),
    };
    const told = JSON.stringify(msg);
    if (told === p.told) return;
    p.told = told;
    for (const i of msg.invites) i.left = Math.max(0, Math.round((inbox.get(i.pass).until - now) / 1000));     // il tempo che resta da solo non è una novità
    p.ws.send(JSON.stringify(msg));
  }
  /** La porta di casa la dichiara un altro computer: si accetta solo se porta davvero al gioco che sta lì. */
  function safeDoor(peer) {
    try {
      const u = new URL(states.get(peer.id).door);
      if (/^https?:$/.test(u.protocol) && Number(u.port || 80) === peer.port && ['localhost', '127.0.0.1', peer.host].includes(u.hostname)) return u.origin;
    } catch { /* non l'ha mai aperto da lì */ }
    return `http://localhost:${peer.port}`;
  }

  // --- le pagine aperte ------------------------------------------------------------------------------------------
  function upgrade(req, socket, head, own) {
    if (pages.size >= MAX_PAGES * 2 || [...pages.values()].filter((p) => p.ws).length >= MAX_PAGES) { socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n', () => socket.destroy()); return; }
    wss.handleUpgrade(req, socket, head, (ws) => {
      let p = null, budget = 40;
      const refill = setInterval(() => { budget = 40; }, 5000);
      ws.alive = performance.now();
      ws.on('error', () => {});
      ws.on('pong', () => { ws.alive = performance.now(); });
      ws.on('close', () => { clearInterval(refill); if (p?.ws !== ws) return; p.ws = null; p.stay = setTimeout(() => { pages.delete(p.n); secrets.delete(p.key); }, STAY_MS); p.stay.unref(); changed(); });
      ws.on('message', (data, binary) => {
        const msg = binary || --budget < 0 ? null : parseMessage(data.toString('utf8'));
        if (!msg) { ws.close(1008); return; }
        if (msg.t === 'here') {
          p ||= enter(ws, msg, { own, from: bare(req.socket.remoteAddress) });
          Object.assign(p, cleanPerson(msg), { visible: msg.visible !== false, met: true });
          p.told = '';
          if (own && p.name && !isPlainName(p.name) && req.headers.host) door.set(`${req.socket.encrypted ? 'https' : 'http'}://${req.headers.host}`);
          changed();
        } else if (msg.t === 'refuse' && p) { const i = inbox.get(cleanPass(msg.pass)); if (i?.pid === p.pid) { answered(i); drop(i.pass); } }
      });
    });
  }
  function enter(ws, msg, { own, from }) {
    const key = cleanPass(msg.key) || randomBytes(8).toString('hex');
    let p = pages.get(secrets.get(key));
    if (!p) { const n = next++; p = { n, pid: `${id}.${n}`, key }; pages.set(n, p); secrets.set(key, n); }
    clearTimeout(p.stay);
    const old = p.ws;
    Object.assign(p, { ws, own, from });
    old?.close(1000);
    return p;
  }
  const beat = setInterval(() => { for (const { ws } of pages.values()) if (ws) { if (performance.now() - ws.alive > DEAD_MS) ws.terminate(); else if (ws.readyState === 1) ws.ping(); } }, 8000);
  beat.unref();

  // --- gli altri giochi ------------------------------------------------------------------------------------------
  async function pull(p) {
    if (p.busy) { p.again = true; return; }
    p.busy = true; p.again = false;
    try {
      const res = await fetch(`http://${p.host}:${p.port}${LAN_API}`, { signal: AbortSignal.timeout(PULL_MS), redirect: 'error' });
      const state = res.ok ? cleanPeer(await json(res.body, PULL_BYTES), p.id) : null;
      if (discovery.peers.has(p.id)) { if (state) states.set(p.id, state); else { states.delete(p.id); p.stamp = null; } }
    } catch { states.delete(p.id); p.stamp = null; }        // si riprova al prossimo annuncio
    p.busy = false;
    room.relabel();     // un'altra lobby può avere preso il nostro stesso nome
    refresh();
    if (p.again && !closed) pull(p);
  }
  async function post(p, path, body) {
    try {
      const res = await fetch(`http://${p.host}:${p.port}${LAN_API}/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, ...body }), signal: AbortSignal.timeout(PULL_MS), redirect: 'error' });
      await res.arrayBuffer();
      return res.ok;
    } catch { return false; }
  }

  // --- inviti ----------------------------------------------------------------------------------------------------
  const peerOf = (pid) => discovery?.peers.get(pid.slice(0, 8));
  const nameOf = (pid) => [...people(), ...(states.get(pid.slice(0, 8))?.people ?? [])].find((q) => q.pid === pid)?.name ?? '';
  /** Consegna un invito della nostra lobby. → false se quella persona non c'è più. */
  async function invite(pid, { pass, by, left = INVITE_MS }) {
    const card = { ...(room.card(true) ?? {}) };
    if (pid.startsWith(`${id}.`)) return receive({ pass, pid, by, lobby: card, room: { id }, left });
    const peer = peerOf(pid);
    return !!peer && post(peer, 'invite', { pass, pid, by, lobby: card, left });
  }
  function cancel(pid, pass) { if (pid.startsWith(`${id}.`)) drop(pass); else { const p = peerOf(pid); if (p) post(p, 'cancel', { pass }); } }
  function receive({ pass, pid, by, lobby, room: where, left }) {
    const p = [...pages.values()].find((q) => q.pid === pid);
    if (!p?.ws || !p.visible || [...inbox.values()].filter((i) => i.pid === pid).length >= MAX_INVITES) return false;
    // Un invito nuovo dalla stessa lobby prende il posto di quello di prima.
    for (const i of inbox.values()) if (i.pid === pid && i.room.id === where.id) drop(i.pass);
    const ms = Math.min(INVITE_MS, Math.max(0, Number(left) || 0));
    inbox.set(pass, { pass, pid, by, lobby, room: where, until: performance.now() + ms, timer: setTimeout(() => drop(pass), ms) });
    refresh();
    return true;
  }
  function drop(pass) { const i = inbox.get(pass); if (!i) return; clearTimeout(i.timer); inbox.delete(pass); refresh(); }
  function answered(i) { if (i.room.id === id) room.refused(i.pass); else { const p = discovery?.peers.get(i.room.id); if (p) post(p, 'refuse', { pass: i.pass }); } }

  // --- chiamate degli altri giochi -------------------------------------------------------------------------------
  const send = (res, code, body, head = {}) => { res.writeHead(code, { ...HEAD, ...head }); res.end(JSON.stringify(body)); };
  async function answer(req, res, path) {
    if (path === LAN_API && req.method === 'GET') { send(res, 200, mine()); return; }
    // Le altre le manda solo un gioco trovato in rete, dal suo indirizzo: un browser scrive sempre Origin su una POST, e resta fuori.
    const from = bare(req.socket.remoteAddress), body = req.method === 'POST' && !req.headers.origin && /^application\/json\b/i.test(req.headers['content-type'] ?? '') ? await json(req, BODY) : null;
    const peer = body && discovery?.peers.get(body.id), pass = cleanPass(body?.pass);
    if (!peer || peer.host !== from || !pass) { send(res, 403, {}, { connection: 'close' }); return; }
    if (path === `${LAN_API}/invite`) {
      const pid = cleanPid(body.pid), lobby = cleanCard(body.lobby), by = cleanFace(body.by);
      const ok = !!lobby && !!by.name && receive({ pass, pid, by, lobby, room: { id: peer.id, host: peer.host, port: peer.port }, left: body.left });
      send(res, ok ? 200 : 404, {});
    } else if (path === `${LAN_API}/cancel`) { if (inbox.get(pass)?.room.id === peer.id) drop(pass); send(res, 200, {}); }
    else if (path === `${LAN_API}/refuse`) { room.refused(pass, peer.id); send(res, 200, {}); }
    else send(res, 404, {});
  }

  return {
    id, upgrade, changed, invite, cancel, nameOf, unique,
    /** true se la richiesta era sua. */
    api(req, res) {
      const path = req.url.split('?', 1)[0];
      if (path !== LAN_API && !path.startsWith(`${LAN_API}/`)) return false;
      answer(req, res, path).catch(() => { if (!res.headersSent) send(res, 500, {}); else res.destroy(); });
      return true;
    },
    known: (host, p) => [...(discovery?.peers.values() ?? [])].some((q) => q.host === host && q.port === p),
    stamp: () => stamp,
    /** Collega la ricerca in rete, se c'è. */
    use(d) { discovery = d; },
    onPeer(p, fresh) { if (fresh) pull(p); },
    onGone(p) { states.delete(p.id); for (const i of [...inbox.values()]) if (i.room.id === p.id) drop(i.pass); room.relabel(); refresh(); },
    /** Le pagine si ricollegano da sole: qui basta lasciarle andare. */
    async close() {
      closed = true;
      clearInterval(beat); clearTimeout(sendTimer);
      for (const i of inbox.values()) clearTimeout(i.timer);
      for (const p of pages.values()) { clearTimeout(p.stay); p.ws?.close(1001); }
      await discovery?.close();
    },
  };
}
