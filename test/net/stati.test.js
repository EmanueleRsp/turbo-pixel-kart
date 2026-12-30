// La pista che cambia in LAN: la decide il server, e client, spettatori e chi arriva tardi vedono la stessa, senza scatti.
import { PILOTI } from '../own.js';
import './browser-paths.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createRace } from '../../shared/sim/race.js';
import { STATE_WARN, SURF } from '../../shared/constants.js';
import { surfAt, trackStates } from '../../shared/track/index.js';
import { createGameServer } from '../../server/app.js';
import { STAGE } from '../../shared/net/protocol.js';
import { createTestClient, stopAll } from './client.js';
import { sleep, until } from './helpers.js';

/** Mette un kart del server all'ascissa `s` del giro in corso, con la velocità di chi sta correndo. */
function shift(race, k, s, lap, d = 0) {
  const t = race.track, i = Math.floor((s / t.length) * t.path.length), p = t.path[i], sec = Math.floor((s / t.length) * 8);
  Object.assign(k, {
    x: p.x - Math.sin(p.ang) * d, y: p.y + Math.cos(p.ang) * d, z: 0, ang: p.ang, vx: Math.cos(p.ang) * 250, vy: Math.sin(p.ang) * 250, vz: 0, onGround: true,
    seg: i, s, sec, cp: sec, lap, lost: false, safeS: s, prog: (lap - 1) * t.lapUnit + s,
  });
}

test('due giocatori, uno spettatore e uno che arriva tardi: stesso preavviso, stesso cambio, previsione che tiene', async (t) => {
  const app = createGameServer({ root: fileURLToPath(new URL('../../', import.meta.url)), sim: { createRace } });
  const port = await app.listen(0, '127.0.0.1');
  t.after(() => { stopAll(); return app.close(); });
  const a = await createTestClient(port, { name: 'Anna' }).join(), b = await createTestClient(port, { name: 'Bruno', char: PILOTI[1] }).join();
  a.send({ t: 'settings', s: { fill: 6, track: 'prato', mode: 'gara', items: false } });
  await sleep(100);
  a.send({ t: 'start', force: true });
  await until(() => app.room.stage === STAGE.RACE && a.session?.race.phase === 'racing' && b.session?.race.phase === 'racing', 15000, 'verde');
  const w = await createTestClient(port, { name: 'Curioso' }).join();
  w.send({ t: 'watch' });
  await until(() => w.session?.remote.latest, 4000, 'spettatore');

  const { race } = app.room.match, L = race.track.length, states = trackStates('prato'), all = [a, b, w], jumps = [];
  assert.ok(all.every((c) => c.session.track === states[0]));
  for (const k of race.karts) shift(race, k, L * 0.93 - k.idx * 60, 1);
  await until(() => all.every((c) => c.session.race.stateWarn > 0 && c.events.some((e) => e.type === 'trackWarn' && e.state === 2)), 3000, 'preavviso');
  assert.ok(a.session.frame().stateWarn <= STATE_WARN && a.session.frame().trackState === 1);
  let last = null;
  a.onFrame = (f) => {
    const now = performance.now(), v = f.karts[a.session.localIdxs[0]];
    if (last && now - last.now < 50) jumps.push(Math.hypot(v.x - last.x - (v.vx * (now - last.now)) / 1000, v.y - last.y - (v.vy * (now - last.now)) / 1000));
    last = { now, x: v.x, y: v.y };
  };
  await until(() => all.every((c) => c.session.race.trackState === 2), 8000, 'secondo stato');
  assert.ok(all.every((c) => c.session.track === states[1] && c.session.race.stateWarn === 0));
  await until(() => all.every((c) => c.events.some((e) => e.type === 'trackChange' && e.state === 2)), 1500, 'evento del cambio');
  await sleep(500);
  assert.ok(jumps.length > 20 && Math.max(...jumps) < 8, `il proprio kart è scattato di ${Math.max(...jumps).toFixed(1)}`);

  // Terzo giro: Anna è proprio sul pezzo che frana, gli altri stanno per passare il traguardo.
  const hole = states[2].gaps[0], me = race.karts[a.session.localIdxs[0]];
  a.events.length = 0;
  for (const k of race.karts) shift(race, k, L * 0.985 - k.idx * 30, 2);
  await until(() => race.trackState === 2 && race.stateWarn > 0 && race.stateWarn < 24, 6000, 'quasi al terzo giro');
  shift(race, me, hole.s0 - 60, 2, -states[2].path[0].hw * 0.4); me.coins = 5;
  await until(() => race.trackState === 3 && a.session.race.trackState === 3, 4000, 'terzo stato');
  await until(() => me.respawnT === 0 && a.session.race.karts[me.idx].respawnT === 0 && race.tick - race.stateTick > 200, 6000, 'di nuovo in pista');
  assert.ok(a.session.track === states[2] && b.session.track === states[2]);
  assert.ok(![SURF.WATER, SURF.VOID].includes(surfAt(race.track, me.x, me.y)));
  assert.ok(me.coins >= 5, `monete: ${me.coins}`);
  await until(() => Math.hypot(a.session.race.karts[me.idx].x - me.x, a.session.race.karts[me.idx].y - me.y) < 40, 2000, 'client e server d\'accordo');

  const late = await createTestClient(port, { name: 'Tardi' }).join();
  late.send({ t: 'watch' });
  await until(() => late.session?.remote.latest, 4000, 'chi arriva tardi');
  await until(() => late.session.track === states[2], 1500, 'chi arriva al terzo giro vede già la terza pista');
});
