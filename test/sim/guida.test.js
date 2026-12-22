import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE_SPEED, BOOSTS, CC, CHARACTERS, KARTS, SURF, TRACKS } from '../../shared/constants.js';
import { applyBoost, dropRespawn, hitKart, kartMaxSpeed, stepKart } from '../../shared/sim/kart.js';
import { getTrack } from '../../shared/track/index.js';
import { GAS, ctl, loopTrack, makeRace, openField, paintRect, pilot, place, player, stadium, toGo } from './helpers.js';

const run = (race, n, input, each) => {
  const seen = [];
  for (let i = 0; i < n; i++) { race.setInput(0, typeof input === 'function' ? input(i) : input); race.step(); seen.push(...race.events); each?.(i); }
  return seen;
};
const types = (evs) => evs.map((e) => e.type);
const field = openField();
const ready = (o, track = field) => { const r = toGo(makeRace(track, o)); return [r, r.karts[0]]; };

test('accelerazione forte in basso e morbida vicino al massimo', () => {
  const [r, k] = ready({ cc: 100 });
  const v = [];
  run(r, 300, GAS, (i) => { if (i % 60 === 59) v.push(k.speed); });
  assert.ok(v[0] > 170 && v[0] < 250, `dopo 1 s: ${v[0]}`);
  assert.ok(v[1] - v[0] < v[0] / 2 && Math.abs(v[4] - BASE_SPEED) < 1);
});

test('le combinazioni pilota+kart stanno entro il 7% di velocità massima', () => {
  for (const c of CHARACTERS) for (const b of KARTS) {
    const r = makeRace(field, { cc: 100, players: [player(0, { char: c.id, body: b.id })] });
    const f = kartMaxSpeed(r, r.karts[0]) / BASE_SPEED;
    assert.ok(Math.abs(f - 1) <= 0.07, `${c.id}+${b.id}: ${f}`);
  }
});

test('un kart da accelerazione scatta meglio, uno da velocità arriva più in alto', () => {
  const sprint = (char, body) => { const [r, k] = ready({ cc: 150, players: [player(0, { char, body })] }); run(r, 45, GAS); const early = k.speed; run(r, 500, GAS, () => { k.x = 1500; }); return [early, k.speed]; };
  const [a0, a1] = sprint('rana', 'bolla'), [b0, b1] = sprint('robot', 'freccia');
  assert.ok(a0 > b0 * 1.15 && b1 > a1 * 1.05);
});

test('freno, retromarcia e giravolta sul posto', () => {
  const [r, k] = ready({ cc: 150 });
  run(r, 120, GAS); run(r, 60, ctl({ brake: true }));
  assert.ok(k.speed < 0 && k.speed > -200);
  run(r, 40, ctl({}));
  const x = k.x, y = k.y; let turned = 0, a = k.ang;
  run(r, 100, ctl({ accel: true, brake: true, steer: 1 }), () => { turned += Math.abs(Math.atan2(Math.sin(k.ang - a), Math.cos(k.ang - a))); a = k.ang; });
  assert.ok(turned > Math.PI, `girato di ${turned}`);
  assert.ok(Math.hypot(k.x - x, k.y - y) < 60);
});

test('saltello, derapata nella direzione dello sterzo, tre livelli e mini-turbo', () => {
  const need = [];
  for (const lv of [1, 2, 3]) {
    const [r, k] = ready({ cc: 150 });
    place(k, 2048, 2048, 0, 340);
    let n = 0; const seen = [];
    while (k.driftLv < lv && n++ < 400) seen.push(...run(r, 1, ctl({ accel: true, drift: true, steer: -1 })));
    assert.equal(k.drift, -1);
    assert.ok(types(seen).includes('hop') && types(seen).includes('driftStart'));
    need.push(n);
    const out = run(r, 1, GAS);
    assert.deepEqual(out.filter((e) => e.type === 'miniTurbo').map((e) => e.lv), [lv]);
    assert.equal(k.boostKind, 'mini');
    run(r, 12, GAS);
    assert.ok(k.speed > 354 * 1.15, `spinta: ${k.speed}`);
  }
  assert.ok(need[0] < 70 && need[1] > need[0] + 18 && need[2] > need[1] + 22 && need[2] < 130, need.join());
});

test('stringere carica prima che allargare, e il raggio lo decide lo sterzo', () => {
  const arc = (steer) => {
    const [r, k] = ready({ cc: 150 });
    place(k, 2048, 2048, 0, 340);
    run(r, 40, ctl({ accel: true, drift: true, steer: 1 }));
    const a = k.ang, c = k.charge;
    run(r, 25, ctl({ accel: true, drift: true, steer }));
    assert.equal(k.drift, 1, 'la direzione resta fissata');
    return [Math.atan2(Math.sin(k.ang - a), Math.cos(k.ang - a)), k.charge - c];
  };
  const tight = arc(1), mid = arc(0), wide = arc(-1);
  assert.ok(tight[0] > mid[0] * 1.3 && mid[0] > wide[0] * 1.5 && wide[0] > 0);
  assert.ok(tight[1] > mid[1] && mid[1] > wide[1]);
});

test('senza sterzo il tasto fa solo il saltello', () => {
  const [r, k] = ready({ cc: 150 });
  run(r, 90, GAS);
  const seen = types(run(r, 60, ctl({ accel: true, drift: true, steer: 0.1 })));
  assert.equal(seen.filter((t) => t === 'hop').length, 1);
  assert.equal(k.drift, 0);
  assert.ok(k.onGround);
});

test('sui curvoni derapare è più rapido, a ogni cilindrata', () => {
  const track = loopTrack(stadium(1200, 300), { wall: 40 });
  for (const cc of [50, 100, 150, 200]) {
    const best = [false, true].map((drift) => {
      const [r, k] = ready({ cc }, track);
      for (let i = 0; i < 9000 && !k.finished; i++) { r.setInput(0, pilot(r, k, { drift })); r.step(); }
      assert.ok(k.finished);
      return Math.min(...k.lapTimes);
    });
    assert.ok(best[1] < best[0] * 0.97, `${cc}cc: normale ${best[0]}, derapando ${best[1]}`);
  }
});

test('tornante stretto percorribile a tutte le cilindrate', () => {
  const track = loopTrack(stadium(1300, 170), { hw: 80, base: SURF.VOID });
  for (const cc of [50, 100, 150, 200]) {
    const [r, k] = ready({ cc }, track);
    let falls = 0;
    for (let i = 0; i < 12000 && !k.finished; i++) { r.setInput(0, pilot(r, k)); r.step(); falls += r.events.filter((e) => e.type === 'fall').length; }
    assert.ok(k.finished && falls === 0, `${cc}cc: arrivato ${k.finished}, cadute ${falls}`);
  }
});

test('fondi: fuori strada rallenta molto, il turbo lo annulla, il ghiaccio scivola', () => {
  const speedOn = (surf, boost) => { const [r, k] = ready({ cc: 150 }, openField(surf)); place(k, 600, 2048, 0, 354); run(r, 60, GAS, () => { if (boost && k.boostT < 5) applyBoost(r, k, 'pepper'); }); return k.speed; };
  const road = speedOn(SURF.ROAD);
  assert.ok(speedOn(SURF.OFFROAD) < road * 0.62);
  assert.ok(speedOn(SURF.MUD) < road * 0.7);
  const shallow = speedOn(SURF.SHALLOW);
  assert.ok(shallow < road * 0.95 && shallow > road * 0.75);
  assert.ok(speedOn(SURF.OFFROAD, true) > road * 1.4);
  const slip = (surf) => { const [r, k] = ready({ cc: 150 }, openField(surf)); place(k, 2048, 2048, 0, 354); run(r, 40, ctl({ accel: true, steer: 1 })); return Math.abs(-k.vx * Math.sin(k.ang) + k.vy * Math.cos(k.ang)); };
  assert.ok(slip(SURF.ICE) > slip(SURF.ROAD) * 2);
});

test('freccia turbo', () => {
  const t = openField(); paintRect(t, { x: 1500, y: 2000, ang: 0, w: 80, l: 46 }, SURF.BOOST);
  const [r, k] = ready({ cc: 100 }, t);
  place(k, 1400, 2000, 0, 290);
  const evs = run(r, 40, GAS);
  assert.deepEqual(evs.filter((e) => e.type === 'boost').map((e) => e.kind), ['pad']);
  assert.ok(k.speed > 300 * 1.35);
});

function gapTrack(kind, power, gap) {
  const t = openField(SURF.VOID), ramp = { x: 1000, y: 2000, ang: 0, w: 200, l: 44, kind, power };
  paintRect(t, { x: 700, y: 2000, ang: 0, w: 400, l: 600 }, SURF.ROAD);
  paintRect(t, ramp, kind === 'glide' ? SURF.GLIDE : SURF.RAMP);
  paintRect(t, { x: 1022 + gap + 900, y: 2000, ang: 0, w: 400, l: 1800 }, SURF.ROAD);
  t.ramps.push(ramp);
  return t;
}
test('la rampa porta oltre il vuoto anche da quasi fermi; l’acrobazia dà il turbo all’atterraggio', () => {
  for (const cc of [50, 100, 150, 200]) for (const v of [30, 300]) {
    const [r, k] = ready({ cc }, gapTrack('ramp', 190, 110));
    place(k, 960, 2000, 0, v);
    let done = false;
    const evs = run(r, 90, () => { const press = !done && k.trickOk > 0 && k.trickOk < 30; done ||= press; return ctl({ accel: true, drift: press }); });
    assert.ok(!types(evs).includes('fall'), `${cc}cc da ${v}`);
    assert.deepEqual(types(evs).filter((x) => x === 'trick'), ['trick']);
    assert.deepEqual(evs.filter((e) => e.type === 'boost').map((e) => e.kind), ['trick']);
  }
});
test('il saltello appena prima del bordo vale come acrobazia', () => {
  const [r, k] = ready({ cc: 150 }, gapTrack('ramp', 190, 100));
  place(k, 930, 2000, 0, 340);
  assert.ok(types(run(r, 80, (i) => ctl({ accel: true, drift: i >= 4 && i < 8 }))).includes('trick'));
});
test('planata: attraversa un vuoto largo, il beccheggio cambia la durata, lo sterzo è dolce', () => {
  const fly = (input, cc = 150, gap = 1100) => {
    const [r, k] = ready({ cc }, gapTrack('glide', 300, gap));
    place(k, 940, 2000, 0, 200);
    let up = 0;
    const evs = run(r, 500, () => (k.gliding ? input : GAS), () => { if (k.gliding) up++; if (k.x > 3500) k.x = 3000; });
    return { evs: types(evs), up, k };
  };
  for (const cc of [50, 100, 150, 200]) {
    const { evs } = fly(GAS, cc);
    assert.ok(evs.includes('glideStart') && evs.includes('glideEnd') && !evs.includes('fall'), `${cc}cc`);
  }
  const free = fly(GAS, 150, 40).up, dive = fly(ctl({ accel: true, aim: 1 }), 150, 40).up, up = fly(ctl({ accel: true, brake: true }), 150, 40).up;
  assert.ok(dive < free * 0.8 && up > free * 1.15, `picchiata ${dive}, neutra ${free}, cabrata ${up}`);
  const [r, k] = ready({ cc: 150 }, gapTrack('glide', 300, 1100));
  place(k, 940, 2000, 0, 300);
  run(r, 60, ctl({ accel: true, steer: 1 }));
  assert.ok(k.gliding && k.ang > 0.3 && k.ang < 1.3, `angolo ${k.ang}`);
});

test('partenza: razzo nella finestra, motore ingolfato se si preme prima', () => {
  const start = (from) => {
    const r = makeRace(field, { cc: 150 }), seen = [];
    while (r.phase === 'countdown') { r.setInput(0, r.countdown <= from ? GAS : ctl()); r.step(); seen.push(...types(r.events)); }
    run(r, 30, GAS);
    return { seen, v: r.karts[0].speed };
  };
  const good = start(110), late = start(30), early = start(200);
  assert.ok(good.seen.includes('rocketStart') && !late.seen.includes('rocketStart') && early.seen.includes('stall'));
  assert.ok(good.v > late.v * 1.5 && early.v < 5);
  assert.deepEqual(good.seen.filter((t) => t === 'countdown').length, 3);
});

test('caduta: ricompare in circa 1,5 s su un punto sicuro e perde tre monete', () => {
  const track = loopTrack(stadium(1200, 300), { base: SURF.VOID });
  const [r, k] = ready({ cc: 150 }, track);
  k.coins = 7;
  const p = track.path[40];
  place(k, p.x, p.y, p.ang - Math.PI / 2, 300); Object.assign(k, { seg: 40, lap: 1, cp: Math.floor((p.s / track.length) * 8) });
  let n = 0, fell = -1, back = -1;
  while (n < 400 && back < 0) { run(r, 1, GAS); const t = types(r.events); if (t.includes('fall')) fell = n; if (t.includes('respawn')) back = n; n++; }
  assert.ok(back - fell >= 80 && back - fell <= 100, `${back - fell} tick`);
  assert.equal(k.coins, 4);
  assert.equal(track.surf[Math.floor(k.y / 4) * 1024 + Math.floor(k.x / 4)], SURF.ROAD);
  assert.ok(k.invT > 0 && k.onGround && Math.abs(k.s - p.s) < 80);
});

test('colpi: monete, invulnerabilità breve, comandi tolti e poi restituiti', () => {
  for (const kind of ['spin', 'tumble', 'squash', 'zap']) {
    const [r, k] = ready({ cc: 150 });
    place(k, 1500, 2000, 0, 350); k.coins = 5;
    assert.equal(hitKart(r, k, kind, {}), true);
    assert.equal(hitKart(r, k, kind, {}), false, 'immune subito dopo');
    assert.ok(k.coins < 5 && k.spinT > 0);
    run(r, 30, GAS);
    assert.ok(k.speed < 230);
    run(r, 260, GAS, () => { k.x = 1500; });
    assert.ok(k.spinT === 0 && k.invT === 0 && k.squashT === 0 && k.speed > 200, `${kind}: ${k.speed}`);
    if (kind === 'zap') run(r, 260, GAS, () => { k.x = 1500; });
    assert.equal(k.shrinkT, 0);
    assert.equal(hitKart(r, k, kind, {}), true, 'di nuovo vulnerabile');
  }
});

test('stepKart è ripetibile: stesso stato e stessi comandi, stesso risultato, senza rng', () => {
  const track = loopTrack(stadium(1200, 300), { wall: 20 }), [r, k] = ready({ cc: 200, n: 4 }, track);
  for (let i = 0; i < 200; i++) { r.karts.forEach((o) => r.setInput(o.idx, pilot(r, o))); r.step(); }
  const saved = structuredClone(k), seed = r.rng.s, inputs = Array.from({ length: 90 }, (_, i) => ctl({ accel: true, drift: i % 50 > 10, steer: Math.sin(i / 9) }));
  const replay = () => { const c = structuredClone(saved); for (const i of inputs) stepKart(r, c, i); return c; };
  const once = replay();
  r.karts[1].x += 500;
  assert.deepEqual(replay(), once);
  assert.equal(r.rng.s, seed);
});

test('un turbo debole non spegne quello forte in corso', () => {
  const [r, k] = ready({ cc: 150 });
  applyBoost(r, k, 'pepper'); const t = k.boostT;
  applyBoost(r, k, 'mini');
  assert.equal(k.boostMul, BOOSTS.pepper.mul);
  assert.ok(k.boostT > t && k.boostT < t + 40);
  assert.ok(kartMaxSpeed(r, k) > BASE_SPEED * CC[150].speed * 1.4);
});

test('dopo il rientro davanti a un salto basta l\'acceleratore: nessuna caduta a catena', () => {
  for (const { id } of TRACKS) for (const cc of [50, 100, 150, 200]) {
    const [r, k] = ready({ cc }, getTrack(id));
    for (const g of r.track.gaps.filter((q) => !q.bypass)) {
      k.safeS = g.sRamp - 100; dropRespawn(r, k);
      while (k.respawnT > 0) run(r, 1, ctl({}));
      const seen = [];
      for (let n = 0; n < 300 && !((k.s - g.s1 + r.track.length) % r.track.length < 1500 && k.onGround); n++) seen.push(...run(r, 1, GAS));
      assert.ok(!types(seen).includes('fall'), `${id} a ${cc}: si ricade al salto ${Math.round(g.sRamp)}`);
      assert.ok((k.s - g.s1 + r.track.length) % r.track.length < 1500, `${id} a ${cc}: salto non passato`);
    }
  }
});
