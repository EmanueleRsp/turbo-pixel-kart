// Una pagina che resta ferma per qualche secondo (computer molto carico) non deve credere morto un collegamento sano.
import './browser-paths.js';
import test from 'node:test';
import assert from 'node:assert/strict';
const { createConnection } = await import('../../client/net/connection.js');

/** Il collegamento con l'orologio in mano: `run(ms)` fa scorrere il tempo e i battiti, `freeze(ms)` ferma la pagina e poi le ridà un battito solo. */
function rig(t) {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const made = [];
  class Socket {
    constructor() { this.readyState = 0; this.bufferedAmount = 0; this.closed = false; made.push(this); }
    send() {}
    close() { this.closed = true; }
    welcome() { this.readyState = 1; this.onopen(); this.hear({ t: 'welcome', id: 1, token: 'x' }); }
    hear(msg) { this.onmessage({ data: JSON.stringify(msg) }); }
  }
  let clock = 0;
  const conn = createConnection({ url: 'ws://prova/ws', profile: () => ({}), Socket, now: () => clock, store: { get: () => undefined, set() {} } });
  return {
    conn, made,
    run(ms) { for (let i = 0; i < ms; i += 250) { clock += 250; t.mock.timers.tick(250); } },
    freeze(ms) { clock += ms - 250; clock += 250; t.mock.timers.tick(250); },
  };
}

test('ferma mentre si collega: il collegamento già pronto non si butta', (t) => {
  const { conn, made, run, freeze } = rig(t);
  conn.open(); run(250); freeze(9000);
  assert.equal(made[0].closed, false); made[0].welcome();
  assert.equal(conn.status, 'dentro'); assert.equal(made.length, 1);
});

test('ferma mentre è in stanza: i messaggi arrivati intanto valgono', (t) => {
  const { conn, made, run, freeze } = rig(t);
  conn.open(); made[0].welcome(); run(1000); freeze(9000); made[0].hear({ t: 'room', members: [] }); run(5000);
  assert.equal(conn.status, 'dentro'); assert.equal(made.length, 1);
});

test('se dopo il silenzio continua, il collegamento è perso davvero', (t) => {
  for (const frozen of [true, false]) {
    const { conn, made, run, freeze } = rig(t);
    conn.open(); made[0].welcome(); if (frozen) { freeze(9000); run(2500); } else run(7500);
    assert.equal(made[0].closed, true); assert.equal(conn.status, 'rientro'); conn.close(); t.mock.timers.reset();
  }
});
