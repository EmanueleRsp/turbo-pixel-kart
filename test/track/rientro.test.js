// Fuori pista: nessuna trappola dietro i muri, e la rete di sicurezza scatta solo quando serve.
import { IO } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CELL, GRID, MODE, PHASE, SURF, TICK, TRACKS } from '../../shared/constants.js';
import { angleDiff } from '../../shared/math.js';
import { surfAt, trackStates } from '../../shared/track/index.js';
import { roadClearance } from '../../shared/track/walls.js';
import { inTube } from '../../shared/track/tube.js';
import { createRace } from '../../shared/sim/race.js';
import { dropRespawn, sunkAt } from '../../shared/sim/kart.js';
import { relocate, sDelta, walledOff } from '../../shared/sim/progress.js';
import { RETURN_S, onWay, strayAround } from '../../tools/return-driver.mjs';
import { ctl } from '../sim/helpers.js';

const BLOCKED = new Set([SURF.WALL, SURF.VOID, SURF.WATER]);
const each = (fn, opt) => { for (const { id } of TRACKS) for (const t of new Set(trackStates(id, opt))) fn(t, `${id}, stato ${t.state}${t.mirror ? ', specchio' : ''}`); };
const center = (k) => [(k % GRID + 0.5) * CELL, (Math.floor(k / GRID) + 0.5) * CELL];

test('dalla strada non si arriva mai dietro un muro', () => each((t, who) => {
  const seen = new Uint8Array(t.surf.length), list = [];
  for (let k = 0; k < seen.length; k++) if (t.edge[k] > 0 && !BLOCKED.has(t.surf[k])) { seen[k] = 1; list.push(k); }
  let out = 0;
  for (let h = 0; h < list.length; h++) {
    if (!inTube(t, ...center(list[h]))) out++;
    for (const d of [1, -1, GRID, -GRID]) { const m = list[h] + d; if (m >= 0 && m < seen.length && !seen[m] && !BLOCKED.has(t.surf[m])) { seen[m] = 1; list.push(m); } }
  }
  assert.ok(out < 60, `${who}: ${out} celle fuori dal corridoio raggiungibili dalla strada`);
}));

for (const mirror of [false, true]) test(`chi esce rientra guidando in avanti${mirror ? ', anche allo specchio' : ''}`, () => {
  each((t, who) => {
    const all = strayAround(t, { step: mirror ? 320 : 200 }), slow = all.filter((r) => r.t > RETURN_S * TICK), worst = slow.sort((a, b) => b.t - a.t)[0];
    assert.ok(slow.length <= Math.max(1, all.length * 0.01), `${who}: ${slow.length} rientri su ${all.length} oltre i ${RETURN_S} s, il peggiore da ${worst?.x},${worst?.y}`);
    assert.ok(!worst || worst.t < 9 * TICK, `${who}: da ${worst?.x},${worst?.y} non si rientra`);
  }, { mirror });
});

test('la rete di sicurezza non scatta su chi esce di strada e rientra da solo', () => {
  let nets = 0, all = 0;
  each((t) => { const r = strayAround(t, { step: 400, net: true }); all += r.length; nets += r.filter((q) => q.net).length; });
  assert.ok(nets <= all * 0.002, `${nets} volte su ${all} uscite`);
});

function alone(trackId, seed = 3) {
  const race = createRace({ trackId, mode: MODE.RACE, cc: 150, laps: 3, seed, items: false, players: [{ id: 'a', char: IO, body: 'classico', bot: false }] });
  while (race.phase !== PHASE.RACING) race.step();
  return race;
}
/** Mette il kart fermo in (x,y) e conta i tick prima che venga sollevato, al massimo `limit`. */
function untilLifted(race, x, y, limit) {
  const k = race.karts[0];
  Object.assign(k, { x, y, vx: 0, vy: 0, speed: 0, coins: 7 });
  relocate(race.track, k); k.lost = false; k.cp = k.sec; k.safeS = k.s - 60;
  for (let t = 1; t <= limit; t++) { race.setInput(0, ctl()); race.step(); if (k.respawnT > 0) return t; }
  return Infinity;
}
/** Una cella di terreno che soddisfa `ok`, per provarci un kart. */
function spot(t, ok) {
  for (let k = GRID * 40; k < t.surf.length - GRID * 40; k += 7) { const [x, y] = center(k); if (t.surf[k] === SURF.OFFROAD && t.edge[k] === 0 && t.along[k] === 0 && ok(x, y)) return [x, y]; }
  return assert.fail('nessun punto adatto');
}
const nearest = (t, x, y) => t.path.reduce((b, p, i) => ((p.x - x) ** 2 + (p.y - y) ** 2 < (t.path[b].x - x) ** 2 + (t.path[b].y - y) ** 2 ? i : b), 0);

test('chi resta oltre un muro viene ripreso dopo circa quattro secondi, alla stessa altezza e con le sue monete', () => {
  const race = alone('prato'), t = race.track, k = race.karts[0];
  const [x, y] = spot(t, (a, b) => !inTube(t, a, b) && roadClearance(t.path, a, b) < 120 && walledOff(t, a, b, nearest(t, a, b)));
  const ticks = untilLifted(race, x, y, 600), s = k.s;
  assert.ok(ticks >= 3.5 * TICK && ticks <= 4.6 * TICK, `ripreso dopo ${ticks} tick`);
  while (k.respawnT > 0) race.step();
  assert.equal(k.coins, 7);
  assert.ok(Math.abs(sDelta(t, k.s, s)) < 120, `rimesso a ${sDelta(t, k.s, s) | 0} unità`);
  assert.ok(roadClearance(t.path, k.x, k.y) < -30);
});

test("chi atterra oltre l'acqua, dove il muro non serve, viene ripreso lo stesso", () => {
  const race = alone('ghiaccio'), t = race.track;
  const [x, y] = spot(t, (a, b) => !inTube(t, a, b) && !walledOff(t, a, b, nearest(t, a, b)));
  const ticks = untilLifted(race, x, y, 600);
  assert.ok(ticks >= 3.5 * TICK && ticks <= 4.6 * TICK, `ripreso dopo ${ticks} tick`);
});

test('su un prato aperto e in un taglio non si viene ripresi mai', () => {
  const race = alone('spiaggia'), t = race.track;
  const [x, y] = spot(t, (a, b) => inTube(t, a, b) && roadClearance(t.path, a, b) > 60 && !walledOff(t, a, b, nearest(t, a, b)) && !onWay(t, { x: a, y: b }));
  assert.equal(untilLifted(race, x, y, 900), Infinity);
  const cut = t.shortcuts.find((c) => c.surf === SURF.OFFROAD), [cx, cy] = cut.pts[cut.pts.length >> 1];
  assert.equal(untilLifted(alone('spiaggia'), cx, cy, 900), Infinity);
});

/** Plana dalla rampa tenendo una direzione, `turn` radianti rispetto alla pista: tick passati di fila fuori dal corridoio e strada guadagnata al secondo. */
function flight(t, ramp, turn) {
  const race = createRace({ trackId: t.id, mode: MODE.RACE, cc: 150, laps: 3, seed: 3, items: false, players: [{ id: 'a', char: IO, body: 'classico', bot: false }] }, { track: t });
  while (race.phase !== PHASE.RACING) race.step();
  const [k] = race.karts, x = ramp.x - Math.cos(ramp.ang) * 60, y = ramp.y - Math.sin(ramp.ang) * 60;
  Object.assign(k, { x, y, ang: ramp.ang, vx: Math.cos(ramp.ang) * 440, vy: Math.sin(ramp.ang) * 440, speed: 440, lap: 1 });
  relocate(t, k); k.cp = k.sec; k.safeS = k.s;
  const s0 = k.s;
  let most = 0;
  for (let tick = 1, out = 0; tick < 12 * TICK; tick++) {
    race.setInput(0, ctl({ accel: true, steer: Math.max(-1, Math.min(1, angleDiff(ramp.ang + turn, k.ang) * 4)) }));
    race.step();
    most = Math.max(most, out = inTube(t, k.x, k.y) || k.respawnT > 0 ? 0 : out + 1);
    if (tick > 30 && k.respawnT === 0 && k.onGround && onWay(t, k)) return { most, pace: sDelta(t, k.s, s0) / tick * TICK };
  }
  return { most, pace: 0 };
}

test('chi plana fuori dal corridoio ricade subito o viene ripreso, e non salta un pezzo di pista', () => {
  let glides = 0;
  each((t, who) => {
    for (const ramp of t.ramps) if (ramp.kind === 'glide') for (let turn = -1.5; turn <= 1.5; turn += 0.125) {
      const { most, pace } = flight(t, ramp, turn);
      glides++;
      assert.ok(most <= 4.1 * TICK, `${who}: ${(most / TICK).toFixed(1)} s fuori dal corridoio planando a ${turn}`);
      assert.ok(pace < 620, `${who}: planando a ${turn} si va avanti a ${pace | 0} unità al secondo`);
    }
  });
  assert.ok(glides > 100);
});

test('chi finisce col muso contro un albero o una roccia ci scivola attorno tenendo solo il gas', () => {
  const race = alone('spiaggia'), t = race.track, [k] = race.karts;
  const free = (o, a) => { for (let d = o.r + 16; d < o.r + 60; d += 8) if (sunkAt(t, o.x + Math.cos(a) * d, o.y + Math.sin(a) * d) > 0) return false; return true; };
  let tried = 0;
  for (const o of t.scenery) if (o.solid && inTube(t, o.x, o.y)) for (const a of [0, 1.57, 3.14, -1.57]) {
    const side = [-1.2, -0.6, 0, 0.6, 1.2, 1.57].every((w) => free(o, a + w) && free(o, a + Math.PI + w));
    if (!side) continue;
    const c = Math.cos(a), s = Math.sin(a);
    Object.assign(k, { x: o.x - c * (o.r + 40), y: o.y - s * (o.r + 40), ang: a, vx: c * 200, vy: s * 200, speed: 200, z: 0, vz: 0, onGround: true, wallT: 0, steer: 0, respawnT: 0, outT: 0 });
    relocate(t, k); k.cp = k.sec;
    let past = 0;
    for (let i = 1; i < 4 * TICK && !past; i++) { race.setInput(0, ctl({ accel: true })); race.step(); if ((k.x - o.x) * c + (k.y - o.y) * s > 0) past = i; }
    tried++;
    assert.ok(past && past < 2.5 * TICK, `${o.kind} in ${o.x | 0},${o.y | 0}, direzione ${a}: ${past} tick`);
  }
  assert.ok(tried >= 5, `solo ${tried} prove`);
});

test('si ricompare in mezzo alla strada, col fondo libero attorno e nel verso di marcia', () => {
  for (const mirror of [false, true]) each((t, who) => {
    for (let s = 0; s < t.length; s += 110) for (const slot of [0, 5, 7]) {
      const p = t.respawnAt(s, 0, 0, slot), q = t.path[nearest(t, p.x, p.y)];
      assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 56, `${who}: a ${Math.hypot(p.x - q.x, p.y - q.y) | 0} dal centro, da ${s}`);
      assert.ok(Math.abs(angleDiff(p.ang, q.ang)) < 0.75, `${who}: storto di ${angleDiff(p.ang, q.ang).toFixed(2)} da ${s}`);
      for (let a = 0; a < 6.3; a += 0.785) { const c = Math.floor((p.y + Math.sin(a) * 26) / CELL) * GRID + Math.floor((p.x + Math.cos(a) * 26) / CELL); assert.ok(!BLOCKED.has(t.surf[c]), `${who}: muro o vuoto accanto al rientro da ${s}`); }
    }
  }, { mirror });
});

test('a 200cc non si riparte sopra una freccia turbo, salvo dove solo da lì si passa il salto tenendo il gas', () => {
  each((t, who) => {
    const left = new Set();
    for (let s = 0; s < t.length; s += 110) for (let slot = 0; slot < 12; slot++) {
      const p = t.respawnAt(s, 0, 0, slot, true);
      if (surfAt(t, p.x, p.y) !== SURF.BOOST) continue;
      left.add(slot);
      assert.ok(t.gaps.some((g) => !g.bypass && sDelta(t, g.sRamp, t.path[nearest(t, p.x, p.y)].s) > 0 && sDelta(t, g.sRamp, t.path[nearest(t, p.x, p.y)].s) < 440), `${who}: posto ${slot} da ${s}, senza un salto davanti`);
    }
    assert.ok(left.size <= 2, `${who}: posti ${[...left]}`);
  });
});

test('a 200cc chi riparte davanti a una planata e sterza dalla parte sbagliata fa in tempo a correggere', () => {
  each((t, who) => {
    for (const g of t.gaps) if (g.kind === 'glide' && !g.bypass) for (let slot = 0; slot < 12; slot++) for (const wrong of [-1, 1]) {
      const race = createRace({ trackId: t.id, mode: MODE.RACE, cc: 200, seed: 3, items: false, players: Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, char: IO, body: 'classico' })) }, { track: t });
      while (race.phase !== PHASE.RACING) race.step();
      for (const o of race.karts) o.out = o.idx !== slot;
      const k = race.karts[slot], n = t.path.length;
      k.safeS = g.sRamp - 20; dropRespawn(race, k);
      while (k.respawnT > 0) race.step();
      // Più di un decimo tutto da una parte, tre per accorgersene, poi coi tasti verso la strada davanti.
      for (let i = 0; i < 140; i++) {
        const to = t.path[(k.seg + Math.round((400 / t.length) * n)) % n], err = angleDiff(Math.atan2(to.y - k.y, to.x - k.x), k.ang);
        race.setInput(slot, ctl({ accel: true, steer: i < 8 ? wrong : i < 26 || Math.abs(err) < 0.07 ? 0 : Math.sign(err) })); race.step();
        assert.ok(!race.events.some((e) => e.type === 'fall'), `${who}: posto ${slot}, sterzo ${wrong}`);
        if (k.onGround && sDelta(t, k.s, g.s1) > 0) break;
      }
    }
  });
});
