// Schermo diviso in battaglia: con che occhi si guarda ogni riquadro e chi segue chi è già fuori. La schermata di gara è quella vera, disegno e suoni sono finti.
import { IO } from '../own.js';
import './loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { createRaceScreen } = await import('../../client/ui/race-screen.js');
const { createLocalSession } = await import('../../client/game/local-session.js');

const nil = () => new Proxy(function () {}, { get: (o, k) => (k === Symbol.toPrimitive ? () => 0 : k in o ? o[k] : nil()), apply: () => undefined });
const player = (i) => ({ id: `u${i}`, name: `U${i}`, char: IO, body: 'classico', bot: false });
/** Battaglia avviata con `n` persone sullo stesso schermo; `look` dà le viste dopo aver messo i kart in campo come serve. */
async function battle(n, { bots = 0, teams = null } = {}) {
  let views = null, clock = 0; const now = performance.now; performance.now = () => clock;
  const players = Array.from({ length: n + bots }, (_, i) => ({ ...player(i), bot: i >= n, ...(teams ? { team: teams[i] } : {}) }));
  const session = createLocalSession({ trackId: 'cortile', mode: 'battle', cc: 100, seed: 2, items: false, players, ...(teams ? { rules: { teams: true } } : {}) }, players.filter((p) => !p.bot).map((_, i) => i));
  const input = { menu: () => ({}), pointer: () => ({}), read: () => ({ steer: 0, look: false }), flush() {}, setTouchGame() {}, rumble() {}, missing: [], seated: true, device: 'pad' };
  globalThis.document ??= { hidden: false, hasFocus: () => true };
  const app = { art: nil(), hud: nil(), chrome: nil(), audio: nil(), input, renderer: new Proxy({}, { get: (_, k) => (k === 'render' ? (f, v) => { views = v; } : () => undefined) }), save: { options: {} }, nextFrame: async () => {}, toast() {} };
  const screen = createRaceScreen(app); screen.enter({ session, quit() {} });
  while (screen.state === 'load') await new Promise((r) => setTimeout(r, 20));
  const go = (s) => { for (let i = 0; i < s * 60; i++) { clock += 1000 / 60; screen.update(1 / 60); screen.draw(nil(), 0); } };
  const { karts } = session.race;
  go(4.5); assert.equal(session.race.phase, 'racing');
  for (const k of karts) k.invT = 0;
  return { karts, race: session.race, screen, out(i) { karts[i].balloons = 0; karts[i].out = true; }, look(s = 0.1) { go(s); return views; }, end() { screen.leave(); performance.now = now; } };
}

test('chi gioca guarda coi suoi occhi; il riquadro di chi è fuori non svela chi è invisibile agli altri', async () => {
  const b = await battle(3); assert.deepEqual(b.look().map((v) => v.eyes), [[0], [1], [2]]);
  b.karts[0].score = 5; b.out(2); let v = b.look(3);
  assert.deepEqual(v.map((o) => o.eyes), [[0], [1], [0, 1]]); assert.equal(v[2].kartIdx, 0, 'segue il primo');
  b.karts[0].veilT = 200; assert.equal(b.look()[2].kartIdx, 1, 'il primo è sparito: segue un altro');
  b.karts[1].veilT = 200; assert.equal(b.look()[2].kartIdx, 2, 'spariti tutti: resta dove è uscito');
  b.karts[0].veilT = b.karts[1].veilT = 0; assert.equal(b.look()[2].kartIdx, 0); b.end();
});

test('un bot invisibile non si vede dal riquadro di chi è fuori; quando non gioca più nessuno qui, sì', async () => {
  const b = await battle(2, { bots: 2 }); b.out(1); b.karts[2].score = 9; b.karts[2].veilT = 400; let v = b.look(3);
  assert.deepEqual(v[1].eyes, [0]); assert.notEqual(v[1].kartIdx, 2);
  b.out(0); b.karts[2].veilT = 400; v = b.look(3); assert.deepEqual(v.map((o) => o.eyes), [[], []]); assert.equal(v[0].kartIdx, 2); b.end();
});

test('a squadre chi è fuori segue il compagno invisibile solo se qui non gioca un avversario', async () => {
  const b = await battle(3, { teams: [0, 1, 0] }); b.out(2); assert.equal(b.look(3)[2].kartIdx, 0); b.karts[0].veilT = 200; assert.equal(b.look()[2].kartIdx, 1); b.end();
  const c = await battle(2, { bots: 2, teams: [0, 0, 1, 1] }); c.out(1); c.karts[0].veilT = 400; assert.equal(c.look(3)[1].kartIdx, 0); c.end();
});
