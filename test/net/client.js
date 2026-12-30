// Un giocatore finto completo: gli stessi moduli di rete del browser, guidati da un timer.
import { IO } from '../own.js';
import './browser-paths.js';
import { WebSocket } from 'ws';
import { drive, until } from './helpers.js';
import { VIA } from '../../server/lan/bridge.js';

const { createConnection } = await import('../../client/net/connection.js');
const { createNetSession } = await import('../../client/net/net-session.js');

/** Come nel browser: chiudere un collegamento ancora in apertura non è un errore, mentre in Node, senza chi lo ascolta, ferma tutta la prova. */
class Socket extends WebSocket { constructor(...args) { super(...args); this.on('error', () => {}); } }
/** Come da un altro computer: da qui sarebbero tutti seduti a quello che ospita, che nessuno può espellere. */
export class Guest extends Socket { constructor(url) { super(url, { headers: { [VIA]: '1' } }); } }
/** Client aperti: ogni prova li chiude alla fine, anche se fallisce. */
export const open = new Set();
export const stopAll = () => { for (const c of [...open]) c.stop(); };

export function createTestClient(port, { name = 'Prova', char = IO, body = 'classico', look, play = true, token = null, code = undefined, karts = [], store = null, hz = 60, controls = drive, owner = false, pid = '', pass = undefined, path = '/ws' } = {}) {
  let mem = token;
  const c = {
    room: null, desk: null, waiting: null, session: null, starts: 0, log: [], raw: [], outcomes: [], events: [], notices: [], bytesIn: 0, frames: 0, paused: false,
    get token() { return mem; },
    conn: createConnection({
      url: `ws://127.0.0.1:${port}${path}`, profile: () => ({ name, char, body, look, code, karts, pid, pass }), Socket: owner ? Socket : Guest, store: store || { get: () => mem, set: (v) => { mem = v; } },
    }),
    get me() { return c.room?.members.find((m) => m.id === c.conn.me); },
    send: (o) => c.conn.send(o),
    async join() { c.conn.open(); await until(() => c.room && c.conn.status === 'dentro', 4000, 'ingresso'); return c; },
    stop() { open.delete(c); clearInterval(timer); c.session?.destroy(); c.conn.close(); },
    onFrame: null,
  };
  c.conn.on('frame', (b) => { c.bytesIn += b.length; c.frames++; });
  c.conn.on('json', (msg) => {
    c.log.push(msg.t); c.raw.push(JSON.stringify(msg));
    if (msg.t === 'room') c.room = msg;
    else if (msg.t === 'desk') c.desk = msg;
    else if (msg.t === 'waiting') c.waiting = msg;
    else if (msg.t === 'start') {
      c.starts++;
      if (c.session && !c.session.over && c.session.raceId === msg.race) c.session.resume();
      else if (play) c.session = createNetSession(c.conn, msg);
    } else if (msg.t === 'loading') c.session?.onLoading(msg);
    else if (msg.t === 'end') c.session?.end('', msg);
    else if (msg.t === 'outcome') c.outcomes.push(msg);
    else c.notices.push(msg);
  });
  const timer = setInterval(() => {
    const s = c.session;
    if (!s || c.paused || s.over) return;
    if (s.localIdxs.length) s.setInput(0, controls(s.race, s.race.karts[s.localIdxs[0]], s.race.tick));
    s.update();
    c.events.push(...s.drainEvents());
    c.onFrame?.(s.frame(), s);
  }, 1000 / hz);
  open.add(c);
  return c;
}
