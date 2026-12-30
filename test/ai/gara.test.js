// I bot in gara: arrivano, non si fermano, usano tutto, hanno un'andatura onesta e costano poco.
import { IO } from '../own.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CC, CHARACTERS, TICK, TRACKS } from '../../shared/constants.js';
import { thinkBot } from '../../shared/sim/ai.js';
import { courseOf } from '../../shared/sim/ai/course.js';
import { pilotOf } from '../../shared/sim/ai/persona.js';
import { createRace } from '../../shared/sim/race.js';
import { makeRace, playAs, run, toGo } from './helpers.js';

/** Corre fino in fondo e misura il tempo più lungo passato quasi fermi senza un motivo. */
function whole(race, limit = 300) {
  const still = race.karts.map(() => 0), out = { still: 0, falls: 0, types: new Set() };
  run(race, limit * TICK, () => {
    for (const e of race.events) { out.types.add(e.type); if (e.type === 'fall') out.falls++; }
    if (race.phase === 'countdown') return;
    for (const k of race.karts) {
      const idle = !k.finished && !k.spinT && !k.respawnT && !k.stallT && Math.abs(k.speed) < 25;
      still[k.idx] = idle ? still[k.idx] + 1 : 0;
      out.still = Math.max(out.still, still[k.idx] / TICK);
    }
  });
  return out;
}

for (const { id } of TRACKS) test(`${id}: arrivano tutti, a 50 e 200cc e in specchio, senza mai restare fermi`, () => {
  for (const cfg of [{ cc: 50, skill: 0.3 }, { cc: 200, skill: 0.9 }, { cc: 150, skill: 0.6, mirror: true }]) {
    const race = makeRace({ track: id, seed: 7, ...cfg }), r = whole(race);
    assert.equal(race.finishOrder.length, 12, `${id} ${cfg.cc}: arrivati ${race.finishOrder.length}`);
    assert.ok(r.still < 4, `${id} ${cfg.cc}: fermo ${r.still} s`);
    assert.ok(r.falls <= 36, `${id} ${cfg.cc}: ${r.falls} cadute`);
  }
});

test('a 150cc i giri durano 25-45 s in media e il gruppo si sgrana senza spezzarsi', () => {
  for (const track of ['fabbrica', 'neon']) {
    const race = makeRace({ track, seed: 3, skill: 0.85 }); whole(race);
    const laps = race.karts.flatMap((k) => k.lapTimes), avg = laps.reduce((a, b) => a + b, 0) / laps.length / TICK;
    assert.ok(avg > 24 && avg < 45, `${track}: ${avg}`);
    const t = race.karts.map((k) => k.finishTick), gap = (Math.max(...t) - Math.min(...t)) / TICK;
    assert.ok(gap > 5 && gap < 45, `${track}: ${gap}`);
  }
});

test('fanno vedere tutto il repertorio: derapate, acrobazie, monete, oggetti, scie', () => {
  const seen = new Set();
  for (const track of ['stelle', 'bosco']) for (const t of whole(makeRace({ track, seed: 5, skill: 0.9 })).types) seen.add(t);
  for (const t of ['miniTurbo', 'trick', 'coin', 'boxHit', 'itemUse', 'itemHit', 'rocketStart']) assert.ok(seen.has(t), `manca ${t}`);
});

test('ognuno dei piloti ha un carattere suo', () => {
  const seen = new Set(CHARACTERS.map((c) => { const p = pilotOf({ char: c.id }); for (const f of ['aggr', 'drift', 'greed', 'cuts', 'calm']) assert.ok(p[f] >= 0 && p[f] <= 1, `${c.id} ${f}`); assert.ok(Math.abs(p.lane) <= 1); return JSON.stringify(p); }));
  assert.equal(seen.size, CHARACTERS.length);
});

test('chi è più bravo va più forte', () => {
  const wins = [0, 0];
  for (let seed = 1; seed <= 6; seed++) {
    const race = createRace({ trackId: 'spiaggia', cc: 150, seed, items: false, players: Array.from({ length: 8 }, (_, i) => ({ id: `${i}`, name: '', char: IO, body: 'classico', bot: true, skill: i % 2 ? 0.95 : 0.2 })) });
    whole(race); wins[race.finishOrder[0] % 2]++;
  }
  assert.ok(wins[1] >= 5, `${wins}`);
});

test('partenza: i bravi centrano il razzo, i deboli molto meno', () => {
  const rockets = (skill) => { let n = 0; for (let seed = 1; seed <= 10; seed++) { const r = makeRace({ seed, skill }); toGo(r); n += r.events.filter((e) => e.type === 'rocketStart').length; } return n / 120; };
  const good = rockets(1), bad = rockets(0);
  assert.ok(good > 0.75, `${good}`);
  assert.ok(bad < 0.45 && bad > 0.05, `${bad}`);
});

test('elastico onesto: al massimo il 6% sull\'andatura, in entrambi i versi, e nullo da vicino', () => {
  const race = makeRace({ humans: 1, skill: 0.6, items: false }); toGo(race);
  const [human, bot] = race.karts;
  const paceAt = (gap) => { bot.ai.pace = NaN; human.prog = 5000; bot.prog = 5000 + gap; race.tick += 15 - ((race.tick + bot.idx) % 15); thinkBot(race, bot); return bot.ai.pace; };
  const base = paceAt(0);
  assert.equal(paceAt(120), base);
  assert.equal(paceAt(-120), base);
  assert.ok(Math.abs(paceAt(9000) / base - 0.94) < 1e-9);
  assert.ok(Math.abs(paceAt(-9000) / base - 1.06) < 1e-9);
  assert.ok(base <= CC[150].bot * 1.02 * 1.03);
});

test('un giocatore al livello dei bot corre in mezzo a loro; dopo l\'arrivo guida il computer', () => {
  const race = makeRace({ humans: 1, seed: 4, skill: 0.6 }), k = race.karts[0];
  let after = 0;
  while (!race.isOver() && race.tick < 300 * TICK) {
    playAs(race, 0); race.step();
    if (k.finished && Math.abs(k.speed) > 100) after++;
  }
  assert.ok(k.finished && k.rank >= 1 && k.rank <= 12);
  run(race, 120, () => { if (Math.abs(k.speed) > 100) after++; });
  for (let i = 0; i < 180; i++) { race.step(); if (Math.abs(k.speed) > 100) after++; }
  assert.ok(after > 120, `mosso per ${after} tick`);
});

test('setBot: chi si scollega viene guidato e torna padrone del kart quando rientra', () => {
  const race = makeRace({ humans: 1, seed: 2 }); toGo(race); run(race, 60);
  const k = race.karts[0], from = k.prog;
  race.setBot(0, true); run(race, 600);
  assert.ok(k.prog > from + 1500, `avanzato di ${k.prog - from}`);
  race.setBot(0, false); race.setInput(0, { accel: false, brake: false, steer: 0 }); run(race, 5);
  assert.equal(race.inputs[0].accel, false);
});

test('lo stesso seme dà la stessa gara, anche ripresa da un\'istantanea', () => {
  const a = makeRace({ track: 'stelle', seed: 11 }), b = makeRace({ track: 'stelle', seed: 11 });
  run(a, 1500); run(b, 700);
  const c = makeRace({ track: 'stelle', seed: 99 });
  c.applySnapshot(JSON.parse(JSON.stringify(b.snapshot())));
  run(b, 800); run(c, 800);
  const key = (r) => JSON.stringify(r.karts.map((k) => [k.x, k.y, k.ang, k.prog, k.ai]));
  assert.equal(key(b), key(a));
  assert.equal(key(c), key(a));
});

test('un bot costa meno di 0,05 ms a tick', () => {
  const race = makeRace({ track: 'bosco', seed: 6 }); courseOf(race.track); run(race, 1200);
  const best = Array.from({ length: 5 }, () => {
    const t0 = performance.now();
    for (let i = 0; i < 100; i++) for (const k of race.karts) thinkBot(race, k);
    return (performance.now() - t0) / 1200;
  });
  assert.ok(Math.min(...best) < 0.05, `${Math.min(...best)} ms`);
});

test('chi finisce lontano dalla strada viene riportato in pista entro pochi secondi', () => {
  const race = makeRace({ track: 'bosco', humans: 1, n: 1, items: false }), k = race.karts[0], { edge, along, surf } = race.track;
  toGo(race);
  let spot = -1;
  for (let c = 0; c < edge.length && spot < 0; c += 37) if (surf[c] === 0 && edge[c] === 0 && along[c] === 0) spot = c;
  assert.ok(spot >= 0);
  k.x = (spot % 1024 + 0.5) * 4; k.y = (Math.floor(spot / 1024) + 0.5) * 4; k.vx = k.vy = 0;
  run(race, 10 * TICK);
  const p = race.track.path[k.seg];
  assert.ok(Math.hypot(p.x - k.x, p.y - k.y) < p.hw + 10, 'ancora fuori strada');
});

test('chi si ritrova dentro una scorciatoia senza seguirla la percorre fino in fondo', () => {
  for (const { id } of TRACKS) {
    const race = makeRace({ track: id, n: 1, items: false }), k = race.karts[0], rails = courseOf(race.track).rails;
    toGo(race);
    for (let c = 1; c < rails.length; c++) {
      const r = rails[c], i = r.n >> 1, main = rails[0];
      k.x = r.x[i]; k.y = r.y[i]; k.z = k.vx = k.vy = 0; k.respawnT = 0; k.ai.rail = 0; k.ai.cut = -1;
      k.seg = (r.inI + 8) % main.n;
      let out = false;
      run(race, 14 * TICK, () => { const p = race.track.path[k.seg]; if (Math.hypot(p.x - k.x, p.y - k.y) < p.hw && k.speed > 100) out = true; });
      assert.ok(out, `${id}, scorciatoia ${c}`);
    }
  }
});

test('le monete a terra attirano chi le può prendere, mai chi le ha perse', () => {
  const drive = (owner, side) => {
    const race = toGo(makeRace({ track: 'prato', seed: 4, n: 2, items: false })), k = race.karts[1], path = race.track.path;
    race.karts[0].out = true; // fuori gara: se raccoglie lui, chi ha perso le monete si scosta per non urtarlo, non per loro
    run(race, 200); k.coins = 2;
    if (owner !== null) for (let i = 0; i < 5; i++) {
      const p = path[(k.seg + 14 + i) % path.length];
      race.entities.push({ eid: 900 + i, type: 'moneta', x: p.x - Math.sin(p.ang) * side, y: p.y + Math.cos(p.ang) * side, z: 0, vx: 0, vy: 0, vz: 0, ang: 0, owner, ttl: 600, state: 'terra', target: -1, r: 9, t: 100 });
    }
    run(race, 60);
    return [k.x, k.y];
  };
  const none = drive(null), sides = [-70, -45, -20, 20, 45, 70], moved = (owner) => sides.filter((side) => String(drive(owner, side)) !== String(none)).length;
  assert.equal(moved(1), 0, 'le proprie non spostano la guida');
  assert.ok(moved(0) > 0, 'quelle degli altri sì');
});
