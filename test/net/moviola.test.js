// La moviola in LAN: ogni computer registra ciò che vede e rivede lo stesso arrivo, anche chi passa dopo la bandiera.
import './browser-paths.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createRace } from '../../shared/sim/race.js';
import { createGameServer } from '../../server/app.js';
import { STAGE } from '../../shared/net/protocol.js';
import { createTestClient, stopAll } from './client.js';
import { sleep, until } from './helpers.js';
const { createReel } = await import('../../client/game/replay.js');

test('fotofinish in rete: stesso primo, stesso distacco, chi conta è sulla linea', async (t) => {
  const app = createGameServer({ root: fileURLToPath(new URL('../../', import.meta.url)), sim: { createRace }, times: { results: 60000 } }), port = await app.listen(0, '127.0.0.1');
  t.after(() => { stopAll(); return app.close(); });
  const { room } = app, a = await createTestClient(port, { name: 'Anna' }).join(), b = await createTestClient(port, { name: 'Bruno' }).join(), all = [a, b];
  a.send({ t: 'settings', s: { fill: 6, cc: 150 } }); await sleep(150); a.send({ t: 'start', force: true });
  await until(() => room.stage === STAGE.RACE, 9000, 'partenza');
  const { race } = room.match, reels = new Map(); race.phase = 'racing'; race.goTick = race.tick;
  for (const c of all) c.onFrame = (frame, s) => {
    if (!reels.has(c)) reels.set(c, { reel: createReel(s), from: c.events.length });
    const r = reels.get(c); r.reel.push(frame, c.events.slice(r.from)); r.from = c.events.length;
  };
  await sleep(700);
  // Anna e Bruno all'ultimo rettilineo, uno accanto all'altro; gli altri lontani.
  const line = race.track.finish, put = (name, back, side) => {
    const k = race.karts.find((e) => e.name === name);
    Object.assign(k, { x: line.x - Math.cos(line.ang) * back - Math.sin(line.ang) * side, y: line.y - Math.sin(line.ang) * back + Math.cos(line.ang) * side, ang: line.ang, vx: Math.cos(line.ang) * 300, vy: Math.sin(line.ang) * 300, speed: 300, z: 0, vz: 0, lap: race.config.laps, cp: race.track.checkpoints?.length ?? k.cp, invT: 600 });
    k.s = k.safeS = race.track.length - back; k.prog = race.config.laps * race.track.length - back;
    return k;
  };
  const ka = put('Anna', 700, -40), kb = put('Bruno', 715, 40);
  await until(() => race.isOver(), 12000, 'bandiera'); await sleep(2500);
  const late = [ka, kb].map((k) => (k.finished ? k.finishTick : k.lateTick)); assert.ok(late.every((v) => v > 0), `arrivi ${late}`);
  const scenes = all.map((c) => reels.get(c).reel.scenes().find((s) => s.kind === 'arrivo')); assert.ok(scenes.every(Boolean));
  for (const [n, s] of scenes.entries()) {
    assert.deepEqual([...s.focus].sort(), [ka.idx, kb.idx].sort()); assert.equal(Math.abs(s.gap), Math.abs(late[0] - late[1])); assert.equal(s.photo, Math.abs(s.gap) < 6);
    const p = s.spot(s.focus[0], s.peak), d = (p.x - line.x) * Math.cos(line.ang) + (p.y - line.y) * Math.sin(line.ang); assert.ok(Math.abs(d) < 24, `computer ${n}: a ${d.toFixed(1)} dalla linea`);
  }
  assert.deepEqual(scenes[0].focus, scenes[1].focus, 'stesso protagonista'); assert.ok(room.match && all.every((c) => c.session.race.karts.every((k, i) => k.rank === race.karts[i].rank)), 'classifica uguale per tutti');
});

test('sorpasso decisivo in rete: i due computer raccontano lo stesso, centrato su ciò che ognuno ha visto', async (t) => {
  const app = createGameServer({ root: fileURLToPath(new URL('../../', import.meta.url)), sim: { createRace }, times: { results: 60000 } }), port = await app.listen(0, '127.0.0.1');
  t.after(() => { stopAll(); return app.close(); });
  const { room } = app, a = await createTestClient(port, { name: 'Anna' }).join(), b = await createTestClient(port, { name: 'Bruno' }).join(), all = [a, b];
  a.send({ t: 'settings', s: { fill: 0, cc: 150, items: false } }); await sleep(150); a.send({ t: 'start', force: true });
  await until(() => room.stage === STAGE.RACE, 9000, 'partenza');
  const { race } = room.match, reels = new Map(), { step } = race, L = race.track.length, ka = race.karts.find((k) => k.name === 'Anna'), kb = race.karts.find((k) => k.name === 'Bruno');
  race.phase = 'racing'; race.goTick = race.tick;
  const at = race.track.path.find((p) => p.s > L - 3600), start = { x: at.x, y: at.y, ang: at.ang, vx: Math.cos(at.ang) * 300, vy: Math.sin(at.ang) * 300, speed: 300, s: at.s, safeS: at.s, lap: race.config.laps, cp: Math.floor((at.s / L) * 8), sec: Math.floor((at.s / L) * 8), prog: (race.config.laps - 1) * L + at.s };
  Object.assign(ka, start); Object.assign(kb, start);
  // Bruno corre accanto ad Anna, 60 unità avanti; a metà strada scivola 60 indietro.
  race.step = () => {
    step.call(race);
    if (ka.finished || ka.lap !== race.config.laps || ka.s > L - 300) return;
    const f = 60 - 120 * Math.max(0, Math.min(1, (ka.s - L + 2400) / 500)), { x, y, z, ang, vx, vy, vz, speed, s, seg, lap, cp, sec, prog } = ka;
    Object.assign(kb, { x: x + Math.cos(ang) * f + Math.sin(ang) * 30, y: y + Math.sin(ang) * f - Math.cos(ang) * 30, z, ang, vx, vy, vz, speed, s: s + f, seg, lap, cp, sec, prog: prog + f });
  };
  for (const c of all) c.onFrame = (frame, s) => {
    if (!reels.has(c)) reels.set(c, { reel: createReel(s), from: c.events.length });
    const r = reels.get(c); r.reel.push(frame, c.events.slice(r.from)); r.from = c.events.length;
  };
  await until(() => race.isOver(), 25000, 'bandiera'); await sleep(2200);
  assert.equal(ka.rank, 1);
  for (const [n, c] of all.entries()) {
    const e = reels.get(c).reel.scenes().find((s) => s.pass); assert.ok(e, `computer ${n}`); assert.deepEqual([e.pass.by, e.pass.on, e.pass.place, e.pass.up], [ka.idx, kb.idx, 1, true]);
    const u = e.kind === 'sorpasso' ? e.peak : null, road = race.track.path, margin = (at) => { const p = e.spot(ka.idx, at), q = e.spot(kb.idx, at), far = (o) => (o.x - p.x) ** 2 + (o.y - p.y) ** 2, { ang } = road.reduce((x, y) => (far(y) < far(x) ? y : x)); return (p.x - q.x) * Math.cos(ang) + (p.y - q.y) * Math.sin(ang); };
    assert.ok(margin(0) < 0 && margin(1) > 0, `computer ${n}: prima dietro, poi davanti`); if (u !== null) assert.ok(Math.abs(margin(u)) < 10, `computer ${n}: a ${margin(u).toFixed(1)} nel momento del passaggio`);
  }
});
