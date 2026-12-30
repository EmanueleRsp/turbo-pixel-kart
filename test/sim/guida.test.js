import { LEGGERO, PILOTI } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, BASE_SPEED, BOOSTS, CC, CHARACTERS, DT, KARTS, SURF, TRACKS } from '../../shared/constants.js';
import { applyBoost, dropRespawn, hitKart, kartMaxSpeed, stepKart } from '../../shared/sim/kart.js';
import { getTrack, surfAt, trackStates } from '../../shared/track/index.js';
import { respawnProblems } from '../../tools/track-checks.mjs';
import { TRACK_DEFS } from '../../shared/track/defs/index.js';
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

test('le combinazioni pilota+kart stanno entro il 3% di velocità massima', () => {
  for (const c of CHARACTERS) for (const b of KARTS) {
    const r = makeRace(field, { cc: 100, players: [player(0, { char: c.id, body: b.id })] });
    const f = kartMaxSpeed(r, r.karts[0]) / BASE_SPEED;
    assert.ok(Math.abs(f - 1) <= 0.03, `${c.id}+${b.id}: ${f}`);
  }
});

test('un kart da accelerazione scatta meglio, uno da velocità arriva più in alto', () => {
  const sprint = (char, body) => { const [r, k] = ready({ cc: 150, players: [player(0, { char, body })] }); run(r, 45, GAS); const early = k.speed; run(r, 500, GAS, () => { k.x = 1500; }); return [early, k.speed]; };
  const [a0, a1] = sprint(LEGGERO, 'bolla'), [b0, b1] = sprint(PILOTI[2], 'freccia');
  assert.ok(a0 > b0 * 1.15 && b1 > a1 * 1.03);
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

// Mezzo giro di raggio 170: nelle piste non ce n'è (la curva più chiusa ha raggio medio 263). Fino a 150cc si chiude a tutto gas, a 200cc si deve anche alzare il gas.
test('tornante stretto percorribile a tutte le cilindrate', () => {
  // La curva più chiusa delle piste vere ha raggio 263: qui si resta ben sotto, un po' meno alla cilindrata più alta.
  for (const cc of [50, 100, 150, 200]) {
    const track = loopTrack(stadium(1300, cc === 200 ? 200 : 170), { hw: 80, base: SURF.VOID });
    const [r, k] = ready({ cc }, track);
    let falls = 0;
    for (let i = 0; i < 12000 && !k.finished; i++) { r.setInput(0, pilot(r, k, { care: cc >= 150 })); r.step(); falls += r.events.filter((e) => e.type === 'fall').length; }
    assert.ok(k.finished && falls === 0, `${cc}cc: arrivato ${k.finished}, cadute ${falls}`);
  }
});

test('la derapata è larga quanto le curve vere delle piste', () => {
  // Raggio medio di ogni curva (piega sotto raggio 800, almeno 35°) lungo la mezzeria di tutte le piste.
  const radii = [], widths = [], turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  for (const { id } of TRACKS) {
    widths.push(...getTrack(id).path.map((q) => q.hw * 2));
    const p = getTrack(id).path, n = p.length, at = (i) => p[((i % n) + n) % n], gap = (i) => Math.hypot(at(i + 1).x - at(i).x, at(i + 1).y - at(i).y);
    const side = p.map((_, i) => { let len = 0; for (let q = -3; q < 3; q++) len += gap(i + q); const c = turn(at(i - 3).ang, at(i + 3).ang) / len; return Math.abs(c) > 1 / 800 ? Math.sign(c) : 0; });
    const from = side.findIndex((s, i) => s !== side[(i + n - 1) % n]);
    for (let q = 0, e; q < n; q = e) {
      const s = side[(from + q) % n];
      let len = 0, arc = 0;
      for (e = q; e < n && side[(from + e) % n] === s; e++) { len += gap(from + e); arc += turn(at(from + e).ang, at(from + e + 1).ang); }
      if (s && Math.abs(arc) > 0.6) radii.push(len / Math.abs(arc));
    }
  }
  radii.sort((a, b) => a - b);
  const typical = radii[radii.length >> 1], tightest = radii[Math.floor(radii.length * 0.1)], widest = radii[Math.floor(radii.length * 0.9)];
  const road = widths.reduce((x, y) => x + y, 0) / widths.length;
  for (const cc of [50, 100, 150, 200]) {
    const radius = (drift, steer) => {
      const [r, k] = ready({ cc }), v = BASE_SPEED * CC[cc].speed;
      place(k, 2048, 2048, 0, v); Object.assign(k, { drift, steer, prevDrift: !!drift });
      stepKart(r, k, ctl({ accel: true, drift: !!drift, steer }));
      return v / (k.ang / DT);
    };
    const tight = radius(1, 1), neutral = radius(1, 0), wide = radius(1, -1), plain = radius(0, 1);
    const seen = `${cc}cc: stretta ${tight | 0}, neutra ${neutral | 0}, larga ${wide | 0}, senza derapata ${plain | 0}; curve ${tightest | 0}/${typical | 0}/${widest | 0}`;
    assert.ok(neutral > typical * 0.55 && neutral < typical * 1.1, seen); // senza toccare lo sterzo si segue una curva tipica; a 50cc, che va piano, una un po' più stretta
    assert.ok(neutral > road * 1.1, `${seen}; strada larga ${road | 0}`);      // chi allarga le strade allarga anche la derapata, o si finisce sul bordo interno
    assert.ok(wide > widest && tight < tightest, seen);                    // allargando si tiene il curvone, stringendo la curva più chiusa
    assert.ok(tight > plain * 0.72 && tight < plain * 0.95, seen);         // stringe più dello sterzo, ma non gira su sé stessa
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

test('dopo il rientro davanti a un salto basta l\'acceleratore, da ogni posto e in ogni giro: nessuna caduta a catena', () => {
  for (const { id } of TRACKS) for (const track of new Set(trackStates(id))) assert.deepEqual(respawnProblems(track), [], id);
});

test('dodici kart ritirati insieme ricompaiono tutti staccati e in strada', () => {
  for (const { id } of [...TRACKS, ...ARENAS]) for (const track of new Set(id in TRACK_DEFS ? trackStates(id) : [getTrack(id)])) {
    for (const fast of [false, true]) for (let q = 0; q < (track.arena ? 12 : 40); q++) {
      const at = track.arena ? track.starts[q] : null, s = (track.length * q) / 40;
      // Cadute vicine ma non uguali: chi era un po' più avanti e chi un po' più indietro.
      const spots = Array.from({ length: 12 }, (_, i) => track.respawnAt(at ? 0 : s + i * 9, at ? at.x + i : 0, at ? at.y : 0, i, fast));
      spots.forEach((p, i) => {
        assert.ok(![SURF.VOID, SURF.WATER, SURF.WALL, SURF.OFFROAD].includes(surfAt(track, p.x, p.y)), `${id}: posto ${i} da ${Math.round(s)}`);
        for (const o of spots.slice(i + 1)) assert.ok(Math.hypot(o.x - p.x, o.y - p.y) > 28, `${id}: rientri sovrapposti da ${Math.round(s)}`);
      });
    }
  }
});
