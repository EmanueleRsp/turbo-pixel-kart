// Ciò che ci si porta addosso: cassa a tempo, bolla scudo, nuvola dell'ampolla. Più i casi scomodi tra loro e con gli altri oggetti.
import { IO } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, MODE, SURF } from '../../shared/constants.js';
import { hitKart, dropRespawn, kartMaxSpeed } from '../../shared/sim/kart.js';
import { collideKarts } from '../../shared/sim/collisions.js';
import { createRace } from '../../shared/sim/race.js';
import { CRATE_HOPS, T } from '../../shared/sim/items/tuning.js';
import { spawn } from '../../shared/sim/items/spawn.js';
import { cloudOver, stickCrate } from '../../shared/sim/items/burden.js';
import { arena, give, makeRace, ofType, place, rankByPlace, run, seen, setInput, stadium, tap } from './helpers.js';

const hits = (r, k, item) => seen(r, 'itemHit', (e) => e.k === k && (!item || e.item === item));
function duel(d = 200, opts = {}, v = 0) {
  const r = makeRace(opts);
  r.karts.forEach((k, i) => place(r, i, i > 1 ? 5200 + i * 200 : 300 + i * d, { v }));
  rankByPlace(r);
  return r;
}
/** Un oggetto a terra proprio addosso al kart, di un altro proprietario. */
const under = (r, i, type, owner = 1) => spawn(r, type, { x: r.karts[i].x, y: r.karts[i].y, state: 'terra', owner });
/** Saltella: tasto giù e su finché non serve più, al massimo per `ticks`. */
function shake(r, i, ticks) {
  return run(r, ticks, () => { const k = r.karts[i]; setInput(r, i, { drift: k.onGround && !k.prevDrift }); return k.crateN > 0; });
}

test('cassa: lasciata dietro, finisce in testa a chi la tocca e dopo tre secondi scoppia', () => {
  const r = duel(100);
  give(r, 1, 'cassa'); tap(r, 1);
  assert.equal(ofType(r, 'cassa').length, 1);
  setInput(r, 0, { accel: true });
  run(r, 200, () => !(r.karts[0].crateN > 0));
  setInput(r, 0, {});
  assert.equal(r.karts[0].crateT, T.cassa);
  assert.equal(ofType(r, 'cassa').length, 0, 'non è più a terra');
  assert.equal(hits(r, 0).length, 0, 'prenderla non fa ancora danno');
  const n = run(r, 400, () => !hits(r, 0).length);
  assert.ok(Math.abs(n - 180) < 10, `scoppiata dopo ${n} tick`);
  assert.deepEqual([hits(r, 0)[0].by, hits(r, 0)[0].item, hits(r, 0)[0].kind], [1, 'cassa', 'tumble']);
  assert.equal(r.karts[0].crateN, 0);
  assert.deepEqual(seen(r, 'crateTick').map((e) => e.n), [2, 1, 0.5, 0.25]);
});

test('cassa: si scrolla via saltellando, ma solo chi comincia subito fa in tempo', () => {
  const r = duel(400); under(r, 0, 'cassa'); r.step();
  const n = shake(r, 0, 300);
  assert.equal(r.karts[0].crateN, 0);
  assert.ok(n > 60 && n < 150, `libero dopo ${n} tick`);
  assert.equal(seen(r, 'crateOff').length, 1);
  assert.equal(seen(r, 'crateShake').length, CRATE_HOPS - 1);
  run(r, 300);
  assert.equal(hits(r, 0).length, 0);
  const late = duel(400); under(late, 0, 'cassa'); late.step(); run(late, 120); shake(late, 0, 120);
  assert.equal(hits(late, 0, 'cassa').length, 1, 'troppo tardi');
});

test('cassa: tenere premuto il salto non basta, contano i saltelli', () => {
  const r = duel(400); under(r, 0, 'cassa'); r.step();
  setInput(r, 0, { drift: true }); run(r, 300);
  assert.equal(hits(r, 0, 'cassa').length, 1);
});

test('cassa: lo scoppio prende anche chi sta a contatto, non chi è lontano', () => {
  const r = duel(400, { n: 3 }); stickCrate(r, r.karts[0], 2);
  Object.assign(r.karts[1], { x: r.karts[0].x + 32, y: r.karts[0].y });
  run(r, 220);
  assert.equal(hits(r, 1, 'cassa').length, 1);
  assert.equal(hits(r, 2).length, 0);
});

test('cassa in testa: caduta, colpo, stella, razzo e fantasma', () => {
  const on = () => { const r = duel(600); stickCrate(r, r.karts[0], 1); assert.ok(r.karts[0].crateN > 0); return [r, r.karts[0]]; };
  { const [r, k] = on(); dropRespawn(r, k); assert.equal(k.crateN + k.crateT, 0); run(r, 300); assert.equal(hits(r, 0).length, 0, 'caduta'); }
  { const [r, k] = on(); hitKart(r, k, 'spin', { by: 1, item: 'disco' }); assert.equal(k.crateN, 0); run(r, 300); assert.equal(hits(r, 0, 'cassa').length, 0, 'un colpo solo'); }
  for (const id of ['stella', 'razzo']) { const [r, k] = on(); give(r, 0, id); tap(r, 0); assert.equal(k.crateN, 0, id); run(r, 300); assert.equal(hits(r, 0).length, 0, id); }
  { const [r, k] = on(); run(r, 60); k.ghostT = 300; run(r, 200); assert.equal(hits(r, 0).length, 0, 'intangibile allo scoppio'); assert.equal(k.crateN, 0); }
});

test('cassa: chi è invulnerabile o ne ha già una la rompe e basta', () => {
  for (const f of ['starT', 'invT']) {
    const r = duel(400); r.karts[0][f] = 100; under(r, 0, 'cassa'); r.step();
    assert.equal(r.karts[0].crateN, 0, f);
    assert.equal(ofType(r, 'cassa').length, 0, f);
  }
  const r = duel(400); under(r, 0, 'cassa'); r.step(); run(r, 60);
  const left = r.karts[0].crateT; under(r, 0, 'cassa'); r.step();
  assert.equal(r.karts[0].crateT, left - 1, 'il conto non riparte');
  assert.equal(ofType(r, 'cassa').length, 0);
});

test('cassa tenuta dietro: para un disco, o passa in testa a chi la tampona', () => {
  const a = duel(250); give(a, 1, 'cassa'); setInput(a, 1, { item: true }); a.step();
  give(a, 0, 'disco'); tap(a, 0); run(a, 80);
  assert.equal(hits(a, 1).length, 0); assert.equal(seen(a, 'blocked', (e) => e.k === 1).length, 1);
  const b = duel(250); give(b, 1, 'cassa'); setInput(b, 1, { item: true }); b.step();
  Object.assign(b.karts[0], { x: b.karts[1].x - 34, y: b.karts[1].y }); b.step();
  assert.ok(b.karts[0].crateN > 0);
  assert.deepEqual([b.karts[1].held, b.karts[1].items[0]], [null, null]);
});

test('bolla scudo: para un colpo solo, da qualunque parte, poi scade', () => {
  const r = duel(250); give(r, 1, 'scudo'); tap(r, 1);
  assert.ok(r.karts[1].shieldT > T.scudo - 5);
  give(r, 0, 'disco'); tap(r, 0); run(r, 60);
  assert.equal(hits(r, 1).length, 0);
  assert.deepEqual(seen(r, 'shieldPop').map((e) => [e.k, e.by, e.item]), [[1, 0, 'disco']]);
  assert.equal(r.karts[1].shieldT, 0);
  run(r, 60); give(r, 0, 'disco'); tap(r, 0); run(r, 60);
  assert.equal(hits(r, 1).length, 1, 'il secondo passa');
  const b = duel(250); give(b, 1, 'scudo'); tap(b, 1);
  assert.ok(Math.abs(run(b, 600, () => b.karts[1].shieldT > 0) - T.scudo) < 4);
  assert.equal(seen(b, 'shieldEnd').length, 1);
  assert.equal(seen(b, 'shieldPop').length, 0);
});

test('bolla scudo: ferma anche fulmine, inchiostro, megafono, cassa e ampolla', () => {
  for (const id of ['fulmine', 'inchiostro']) {
    const r = duel(250); r.karts[1].shieldT = 200; give(r, 1, 'stella'); give(r, 0, id); tap(r, 0);
    assert.equal(hits(r, 1).length, 0, id);
    assert.equal(r.karts[1].shieldT + r.karts[1].shrinkT + r.karts[1].inkT, 0, id);
    assert.equal(r.karts[1].items[0].id, 'stella', id);
  }
  const m = duel(60); m.karts[1].shieldT = 200; give(m, 0, 'megafono'); tap(m, 0); assert.equal(hits(m, 1).length, 0);
  for (const id of ['cassa', 'ampolla']) {
    const r = duel(400); r.karts[0].shieldT = 200; under(r, 0, id); r.step();
    assert.equal(r.karts[0].crateN + r.karts[0].cloudT + r.karts[0].shieldT, 0, id);
  }
});

test('bolla scudo: ferma anche la corona', () => {
  const r = duel(1200, { n: 2 });
  give(r, 0, 'corona'); tap(r, 0);
  run(r, 600, () => { r.karts[1].shieldT = Math.max(r.karts[1].shieldT, 2); return ofType(r, 'corona').length > 0; });
  assert.equal(hits(r, 1).length, 0);
  assert.equal(seen(r, 'shieldPop', (e) => e.k === 1 && e.item === 'corona').length, 1);
});

test('bolla scudo: con la cassa in testa si prende lei lo scoppio', () => {
  const r = duel(400); stickCrate(r, r.karts[0], 1); run(r, 170); r.karts[0].shieldT = 200; run(r, 60);
  assert.equal(hits(r, 0).length, 0);
  assert.equal(seen(r, 'shieldPop').length, 1);
});

test('bolla scudo: toccando un avversario lo fa sbandare e si consuma', () => {
  const near = (setup) => { const r = duel(24); setup(r.karts[0], r.karts[1]); r.events = []; collideKarts(r); r.log.push(...r.events); return r; };
  const a = near((k) => { k.shieldT = 200; });
  assert.deepEqual(hits(a, 1).map((e) => [e.by, e.item]), [[0, 'scudo']]);
  assert.equal(a.karts[0].shieldT, 0);
  const both = near((k, o) => { k.shieldT = o.shieldT = 200; });
  assert.equal(hits(both, 0).length + hits(both, 1).length, 0, 'bolla contro bolla: scoppiano tutte e due');
  assert.equal(both.karts[0].shieldT + both.karts[1].shieldT, 0);
  const blink = near((k, o) => { k.shieldT = 200; o.invT = 60; });
  assert.equal(blink.karts[0].shieldT, 200, 'chi è intoccabile non la consuma');
  for (const f of ['starT', 'bulletT']) {
    const r = near((k) => { k.shieldT = 200; k[f] = 100; });
    assert.equal(r.karts[0].shieldT, 200, `${f}: travolge già da sé, la bolla resta`);
  }
});

test('bolla scudo: con un oggetto tenuto dietro si consuma prima l\'oggetto', () => {
  const r = duel(250); r.karts[1].shieldT = 300; give(r, 1, 'buccia'); setInput(r, 1, { item: true }); r.step();
  give(r, 0, 'disco'); tap(r, 0); run(r, 60);
  assert.equal(seen(r, 'blocked', (e) => e.k === 1).length, 1);
  assert.ok(r.karts[1].shieldT > 0);
});

test('bolla scudo: la stella la attraversa una volta sola per volta', () => {
  const r = duel(28); r.karts[0].starT = 200; r.karts[1].shieldT = 200; r.step();
  assert.equal(hits(r, 1).length, 0);
  assert.equal(seen(r, 'shieldPop').length, 1);
  run(r, 80);
  assert.equal(hits(r, 1, 'stella').length, 1, 'chi resta addosso a una stella prima o poi le prende');
});

test('ampolla: lanciata avanti ad arco resta a terra; dietro si posa', () => {
  const r = duel(900); give(r, 0, 'ampolla'); tap(r, 0);
  let top = 0;
  run(r, 80, () => { top = Math.max(top, ofType(r, 'ampolla')[0]?.z ?? 0); });
  const [e] = ofType(r, 'ampolla');
  assert.ok(top > 30); assert.equal(e.state, 'terra'); assert.ok(e.x > r.karts[0].x + 100);
  const b = duel(900); give(b, 0, 'ampolla'); tap(b, 0, { aim: -1 });
  assert.ok(ofType(b, 'ampolla')[0].x < b.karts[0].x);
});

test('ampolla: rallenta per qualche secondo e cambia l\'oggetto in mano', () => {
  const r = duel(400); r.tick = 5000; give(r, 0, 'stella');
  const full = kartMaxSpeed(r, r.karts[0]);
  under(r, 0, 'ampolla'); r.step();
  const k = r.karts[0];
  assert.ok(kartMaxSpeed(r, k) < full * 0.9);
  assert.notEqual(k.items[0].id, 'stella');
  assert.ok(ITEMS[k.items[0].id] && k.roulette[0] > 0, 'si vede cambiare');
  assert.equal(seen(r, 'itemSwap').length, 1);
  assert.equal(hits(r, 0).length, 0, 'non fa sbandare');
  assert.ok(Math.abs(run(r, 600, () => k.cloudT > 0) - T.nuvola) < 4);
  assert.equal(kartMaxSpeed(r, k), full);
});

test('ampolla: mani vuote, scatola che gira, tripli in orbita e oggetto tenuto dietro', () => {
  const hit = (prep) => { const r = duel(400); r.tick = 5000; prep(r, r.karts[0]); r.events = []; cloudOver(r, r.karts[0], 1); return r.karts[0]; };
  assert.equal(hit(() => {}).items[0], null);
  const spin = hit((r, k) => { k.items[0] = { id: 'stella', charges: 1 }; k.roulette[0] = 80; });
  assert.deepEqual([spin.items[0].id, spin.roulette[0]], ['stella', 80]);
  const orb = hit((r) => { give(r, 0, 'disco3'); tap(r, 0); });
  assert.deepEqual([orb.items[0].id, orb.orbit.n], ['disco3', 3]);
  const held = hit((r) => { give(r, 0, 'bomba'); setInput(r, 0, { item: true }); r.step(); });
  assert.equal(held.held, null); assert.notEqual(held.items[0].id, 'bomba');
});

test('ampolla: il primo non ci guadagna mai un oggetto da rimonta', () => {
  const strong = new Set(['stella', 'razzo', 'fulmine', 'peperoneoro', 'peperone3']);
  const r = duel(400, { n: 6 }); r.tick = 5000; const k = r.karts.find((q) => q.rank === 1);
  for (let i = 0; i < 400; i++) { k.items = [{ id: 'megafono', charges: 1 }, null]; k.roulette = [0, 0]; k.cloudT = 0; cloudOver(r, k, 0); assert.ok(!strong.has(k.items[0].id), k.items[0].id); }
});

test('stella e razzo soffiano via la nuvola', () => {
  for (const id of ['stella', 'razzo']) { const r = duel(400); give(r, 0, id); r.karts[0].cloudT = 200; tap(r, 0); assert.equal(r.karts[0].cloudT, 0, id); }
});

test('casse e ampolle nel vuoto spariscono, a terra spariscono col tempo', () => {
  const r = makeRace({ n: 2, track: stadium({ outside: 'void', gap: true }) });
  const e = spawn(r, 'cassa', { x: 1800, y: 2000, z: 30, state: 'volo', vz: 10 });
  assert.equal(r.track.surf[(e.y >> 2) * 1024 + (e.x >> 2)], SURF.VOID);
  spawn(r, 'ampolla', { x: 2500, y: 1000, state: 'terra' });
  run(r, 60); assert.equal(ofType(r, 'cassa').length, 0);
  run(r, 3700); assert.equal(r.entities.length, 0);
});

test('battaglia: la cassa scoppia un palloncino e dà il punto a chi l\'ha lasciata; la bolla lo salva', () => {
  const r = makeRace({ n: 3, track: arena(), mode: MODE.BATTLE });
  stickCrate(r, r.karts[0], 1); run(r, 220);
  assert.equal(r.karts[0].balloons, 4); assert.equal(r.karts[1].score, 1);
  r.karts[2].shieldT = 300; hitKart(r, r.karts[2], 'spin', { by: 1, item: 'disco' });
  assert.equal(r.karts[2].balloons, 5);
  r.karts[0].balloons = 1; r.karts[0].invT = 0; r.karts[0].spinT = 0; stickCrate(r, r.karts[0], 1); r.karts[0].cloudT = 100; hitKart(r, r.karts[0], 'spin', { by: 1, item: 'disco' });
  assert.ok(r.karts[0].out); assert.equal(r.karts[0].crateN + r.karts[0].cloudT + r.karts[0].shieldT, 0);
});

const vera = (skill, extra = {}) => createRace({ trackId: 'prato', mode: 'race', cc: 150, laps: 3, seed: 3, items: true, players: Array.from({ length: 4 }, (_, i) => ({ id: `b${i}`, char: IO, body: 'classico', bot: true, skill })), ...extra });

test('gara vera: chi taglia il traguardo non si porta dietro niente', () => {
  const r = vera(0.9), k = r.karts[0];
  let done = false;
  for (let i = 0; i < 60 * 200 && !done; i++) {
    if (k.lap === 3 && !k.finished && r.phase === 'racing') { k.crateN = 6; k.crateT = 170; k.cloudT = 100; k.shieldT = 100; }
    r.step(); done = k.finished;
  }
  assert.ok(done);
  assert.equal(k.crateN + k.crateT + k.cloudT + k.shieldT, 0);
  const before = k.finishTick; for (let i = 0; i < 240; i++) r.step();
  assert.equal(k.spinT, 0); assert.equal(k.finishTick, before);
});

test('gara vera: al cambio di pista la cassa in testa continua il suo conto e quella a terra non resta nel vuoto', () => {
  const r = vera(0.9, { trackId: 'rovine' });
  while (r.trackState < 2) { r.step(); const k = r.karts[1]; if (r.stateWarn > 0 && r.stateWarn < 30 && !k.crateN) stickCrate(r, k, 0); }
  const k = r.karts[1];
  for (let i = 0; i < 300; i++) r.step();
  assert.equal(k.crateN, 0);
  for (const e of r.entities) assert.ok(e.z > 0 || ![SURF.VOID, SURF.WATER].includes(r.track.surf[(e.y >> 2) * 1024 + (e.x >> 2)]) || e.type === 'corona', e.type);
});

test('i bot si scrollano la cassa: i bravi quasi sempre, chi comincia di rado', () => {
  const rate = (skill) => {
    let ok = 0, n = 0;
    for (const seed of [1, 2, 3]) {
      const r = vera(skill, { seed, items: false });
      for (let i = 0; i < 60 * 75; i++) {
        if (i % 420 === 400) for (const k of r.karts) if (stickCrate(r, k, (k.idx + 1) % 4)) n++;
        r.step();
        for (const e of r.events) if (e.type === 'crateOff') ok++;
      }
    }
    return ok / n;
  };
  const good = rate(0.95), mid = rate(0.6), novice = rate(0.2);
  assert.ok(good > 0.8, `bravi ${good.toFixed(2)}`);
  assert.ok(novice < 0.3, `principianti ${novice.toFixed(2)}`);
  assert.ok(mid > novice && mid < good, `medi ${mid.toFixed(2)}`);
  console.log(`# liberati: bravi ${good.toFixed(2)}, medi ${mid.toFixed(2)}, principianti ${novice.toFixed(2)}`);
});

test('squadre: cassa, ampolla e bolla di un compagno non toccano; quelle di un avversario sì', () => {
  for (const [mate, want] of [[true, false], [false, true]]) {
    for (const type of ['cassa', 'ampolla']) {
      const r = makeRace({ track: arena(), mode: MODE.BATTLE }), [a, b] = r.karts;
      a.team = 0; b.team = mate ? 0 : 1;
      spawn(r, type, { x: a.x, y: a.y, state: 'terra', owner: 1, t: 200 }); run(r, 3);
      assert.equal(type === 'cassa' ? a.crateN > 0 : a.cloudT > 0, want, `${type}, compagno ${mate}`);
      assert.equal(ofType(r, type).length, want ? 0 : 1, 'se non tocca non si spreca');
    }
    const r = makeRace({ track: arena(), mode: MODE.BATTLE }), [a, b] = r.karts;
    a.team = 0; b.team = mate ? 0 : 1; b.x = a.x + 12; b.y = a.y; a.shieldT = 200;
    collideKarts(r);
    assert.deepEqual([b.spinT > 0, a.shieldT > 0], [want, !want], `bolla, compagno ${mate}`);
  }
});
