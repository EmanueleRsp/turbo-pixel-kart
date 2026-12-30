// Invisibilità: solo in battaglia, quanto dura, che cosa fa riapparire, chi la perde di vista.
import { IO } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, ITEM_IDS, MAX_COINS, MODE, TICK } from '../../shared/constants.js';
import { giveRandomItem, itemOdds } from '../../shared/sim/items.js';
import { pickItem } from '../../shared/sim/items/odds.js';
import { cloudOver, stickCrate } from '../../shared/sim/items/burden.js';
import { OTTO_LIST, T } from '../../shared/sim/items/tuning.js';
import { SHIMMER, canSee } from '../../shared/sim/items/veil.js';
import { hunterTarget } from '../../shared/sim/items/launch.js';
import { POW, hasPow } from '../../shared/sim/items/power.js';
import { dropRespawn, hitKart } from '../../shared/sim/kart.js';
import { createRace } from '../../shared/sim/race.js';
import { arena, far, give, makeRace, ofType, run, seen, setInput, stadium, tap } from './helpers.js';

const LONG = Math.round(T.velo * 1.5);
/** Due kart (o più) fermi nell'arena: lo 0 guarda verso +x, l'1 gli sta davanti a `ahead`. */
function fight({ n = 2, ahead = 300, coins = 0, veil = true } = {}) {
  const r = makeRace({ n, track: arena(), mode: MODE.BATTLE });
  r.karts.forEach((k, i) => { Object.assign(k, { x: 1500 + i * ahead, y: 2000, ang: 0, coins: 0, invT: 0 }); setInput(r, i, {}); });
  r.karts[0].coins = coins;
  if (veil) { give(r, 0, 'velo'); tap(r, 0); assert.ok(r.karts[0].veilT > 0); }
  return r;
}

test('non esce mai fuori dalla battaglia: né dalla scatola, né dalla pozione, né dal jolly', () => {
  assert.ok(ITEMS.velo.battle && !OTTO_LIST.includes('velo'));
  for (const mode of Object.values(MODE).filter((m) => m !== MODE.BATTLE)) for (const n of [1, 2, 12]) {
    const r = makeRace({ n, mode, track: stadium() }); far(r); r.tick += 5000;
    for (let i = 0; i <= 20; i++) assert.ok(!('velo' in itemOdds(r, i / 20)), `${mode} ${n}`);
    for (let i = 0; i < 3000; i++) assert.notEqual(pickItem(r, i / 3000), 'velo');
    for (let i = 0; i < 1500 && mode !== MODE.TRIAL; i++) {
      const k = r.karts[i % n]; k.items = [null, null]; k.roulette = [0, 0];
      giveRandomItem(r, k); assert.notEqual(k.items[0]?.id, 'velo');
      k.cloudT = 0; k.invT = 0; k.roulette = [0, 0];
      cloudOver(r, k, -1); assert.notEqual(k.items[0]?.id, 'velo', 'cambiato dalla pozione');
    }
  }
});

test('in battaglia esce: poco a chi è in testa, un po\' di più a chi è indietro', () => {
  const r = makeRace({ n: 8, track: arena(), mode: MODE.BATTLE }), share = (f) => { const o = itemOdds(r, f); return o.velo / Object.values(o).reduce((a, b) => a + b, 0); };
  assert.ok(share(0) > 0.005 && share(0) < 0.025, `${share(0)}`);
  assert.ok(share(1) > 0.025 && share(1) < 0.05, `${share(1)}`);
  assert.ok(share(0) < share(0.5) && share(0.5) < share(1));
});

test('dura sei secondi, poi avvisa una volta sola', () => {
  const r = fight();
  run(r, T.velo - 5); assert.ok(r.karts[0].veilT > 0); assert.equal(seen(r, 'veilOff').length, 0);
  run(r, 20); assert.equal(r.karts[0].veilT, 0);
  assert.equal(seen(r, 'veilOn').length, 1); assert.equal(seen(r, 'veilOff').length, 1);
  assert.equal(T.velo, 6 * TICK);
});

test('usata da invisibili si prolunga, e l\'avviso dice che lo si era già', () => {
  const r = fight(); run(r, 60); give(r, 0, 'velo'); tap(r, 0); run(r, 4);
  const on = seen(r, 'veilOn'); assert.deepEqual(on.map((e) => !!e.again), [false, true]); assert.ok(r.karts[0].veilT > T.velo - 10);
});

test('chi la vede: sé stesso, i compagni e chi guarda da fuori; gli avversari no', () => {
  const [a, b, c] = fight({ n: 3 }).karts;
  assert.ok(canSee(a, a) && canSee(null, a) && !canSee(b, a) && canSee(a, b));
  a.team = b.team = 0; c.team = 1;
  assert.ok(canSee(b, a) && !canSee(c, a));
});

test('un attacco fa riapparire, lasciare a terra o accelerare no', () => {
  const act = (id, extra = {}, prep) => {
    const r = fight(); prep?.(r); give(r, 0, id); tap(r, 0, extra); run(r, 2);
    assert.ok(r.karts[0].items[0]?.id !== id || r.karts[0].orbit || ['fuoco', 'boomerang'].includes(id), `${id} usato`);
    return r.karts[0].veilT > 0;
  };
  for (const id of ['disco', 'cacciatore', 'bomba', 'fuoco', 'boomerang', 'inchiostro', 'megafono', 'pianta', 'fulmine']) assert.equal(act(id, { aim: 1 }), false, id);
  for (const id of ['buccia', 'cassa', 'ampolla']) assert.equal(act(id, { aim: 1 }), false, `${id} lanciata avanti`);
  for (const id of ['buccia', 'cassa', 'ampolla', 'bomba']) assert.equal(act(id, { aim: -1 }), true, `${id} lasciata dietro`);
  for (const id of ['disco', 'cacciatore', 'fuoco']) assert.equal(act(id, { aim: -1 }), false, `${id} tirato indietro`);
  for (const id of ['peperone', 'scudo', 'molla', 'moneta', 'stella']) assert.equal(act(id), true, id);
});

test('un pezzo in orbita tirato fa riapparire, aprire l\'orbita no', () => {
  const r = fight(); give(r, 0, 'disco3'); tap(r, 0); assert.ok(r.karts[0].orbit && r.karts[0].veilT > 0);
  run(r, 3); tap(r, 0, { aim: 1 }); assert.equal(r.karts[0].veilT, 0);
});

test('un colpo dato addosso fa riapparire: pezzi in orbita, oggetto tenuto dietro, stella, peperoncino, scudo, molla', () => {
  const near = { disco3: 31, buccia3: 31, disco: -25, buccia: -25, cassa: -25, ampolla: -25, bomba: -25 };
  for (const [id, off] of Object.entries(near)) for (const gift of [false, true]) {
    const r = fight(), [a, b] = r.karts; if (gift) a.pow |= POW.velo;
    give(r, 0, id); if (off < 0) { setInput(r, 0, { item: true }); run(r, 3); } else { tap(r, 0); run(r, 3); }
    assert.ok(a.veilT > 0 && hasPow(a, POW.velo) === gift, `${id} pronto: ancora invisibile`);
    b.x = a.x + off; b.y = a.y; a.shieldT = id === 'bomba' ? 600 : 0; run(r, 14, () => a.veilT > 0 && hasPow(a, POW.velo) === gift); // la bolla: la bomba non deve colpire anche chi la porta
    assert.equal(a.veilT > 0, gift, `${id}${gift ? ' potenziata' : ''}`); assert.ok(!hasPow(a, POW.velo));
    assert.equal(seen(r, 'itemHit', (e) => e.k === 0).length, 0);
  }
  const by = { stella: (a) => { a.starT = 200; }, peperone: (a) => { a.boostT = 60; a.boostKind = 'pepper'; }, scudo: (a) => { a.shieldT = 200; }, piccolo: (a, b) => { b.shrinkT = 200; } };
  const race = (prep) => { const r = createRace({ trackId: 'cortile', mode: 'battle', seed: 3, players: [0, 1].map((i) => ({ id: 'k' + i, name: 'P', char: IO, body: 'classico', bot: false })) }); while (r.phase !== 'racing') r.step();
    const [a, b] = r.karts, s = r.track.starts[0]; for (const k of [a, b]) Object.assign(k, { x: s.x, y: s.y, z: 0, ang: s.ang, vx: 0, vy: 0, invT: 0 }); b.x += 18; a.veilT = 200; prep(a, b); for (let i = 0; i < 3; i++) r.step(); return [a, b]; };
  for (const id in by) { const [a, b] = race(by[id]); assert.equal(b.balloons, 4, `${id}: colpito`); assert.equal(a.veilT, 0, id); }
  const [a, b] = race(() => {}); assert.ok(a.veilT > 0 && b.balloons === 5, 'un urto e basta no');
  const r = fight(), [m, o] = r.karts; o.x = m.x + 10; give(r, 0, 'molla'); tap(r, 0); run(r, 20, () => m.veilT > 0); assert.equal(m.veilT, 0, 'molla'); assert.equal(o.balloons, 4);
});

test('una trappola lasciata a terra che colpisce più tardi non tradisce chi l\'ha messa', () => {
  const r = fight(), [a, b] = r.karts; give(r, 0, 'buccia'); tap(r, 0, { aim: -1 }); run(r, 40);
  const e = ofType(r, 'buccia')[0]; a.x += 300; b.x = e.x; b.y = e.y; run(r, 5); assert.ok(b.spinT > 0 && a.veilT > 0);
});

test('a battaglia finita si vede chi ha vinto: niente più trasparenza, un solo avviso', () => {
  const r = createRace({ trackId: 'cortile', mode: 'battle', seed: 3, players: [0, 1].map((i) => ({ id: 'k' + i, name: 'P', char: IO, body: 'classico', bot: false })) }); while (r.phase !== 'racing') r.step();
  const [a, b] = r.karts; a.veilT = 300; a.pow |= POW.velo; r.step(); b.balloons = 0; b.out = true; let off = 0;
  for (let i = 0; i < 400 && !(r.isOver() && i > 300); i++) { r.step(); off += r.events.filter((e) => e.type === 'veilOff').length; if (r.isOver()) assert.equal(a.veilT, 0); }
  assert.ok(r.isOver()); assert.equal(off, 1); assert.ok(!hasPow(a, POW.velo));
});

test('non è invulnerabile: un colpo, una trappola o una caduta la tolgono; la bolla che para no', () => {
  const by = (fn) => { const r = fight(), k = r.karts[0]; k.invT = 0; fn(r, k); r.step(); assert.equal(seen(r, 'veilOff').length, k.veilT ? 0 : 1); return k; };
  const hit = by((r, k) => assert.ok(hitKart(r, k, 'spin', { by: 1, item: 'disco' }))); assert.equal(hit.veilT, 0); assert.equal(hit.balloons, 4);
  assert.equal(by((r, k) => stickCrate(r, k, 1)).veilT, 0);
  assert.equal(by((r, k) => cloudOver(r, k, 1)).veilT, 0);
  assert.equal(by((r, k) => dropRespawn(r, k)).veilT, 0);
  assert.ok(by((r, k) => { k.shieldT = 100; assert.ok(!hitKart(r, k, 'spin', { by: 1, item: 'disco' })); }).veilT > 0, 'la bolla para');
});

test('buccia, disco e scoppio la prendono come chiunque', () => {
  for (const [id, aim] of [['disco', 1], ['bomba', 1], ['fuoco', 1]]) {
    const r = fight({ ahead: 200, veil: false }), [a, b] = r.karts;
    b.veilT = 300; give(r, 0, id); tap(r, 0, { aim }); run(r, 200, () => b.veilT > 0);
    assert.ok(seen(r, 'itemHit', (e) => e.k === 1 && e.by === 0).length || id === 'bomba', id); assert.ok(a.veilT === 0);
  }
});

test('eliminato: niente più invisibilità e nessun avviso', () => {
  const r = fight(), k = r.karts[0]; k.balloons = 1; k.invT = 0;
  hitKart(r, k, 'spin', { by: 1, item: 'disco' }); r.step();
  assert.ok(k.out && k.veilT === 0); assert.equal(seen(r, 'veilOff').length, 0);
});

test('con dieci monete dura nove secondi e il primo attacco non tradisce', () => {
  const r = fight({ coins: MAX_COINS }), k = r.karts[0];
  assert.ok(Math.abs(k.veilT - LONG) <= 2 && hasPow(k, POW.velo) && seen(r, 'veilOn')[0].pow);
  k.coins = 0; // conta averle quando parte
  give(r, 0, 'buccia'); tap(r, 0, { aim: -1 }); assert.ok(hasPow(k, POW.velo), 'lasciare a terra non consuma il primo attacco');
  give(r, 0, 'disco'); tap(r, 0, { aim: 1 }); assert.ok(k.veilT > 0 && !hasPow(k, POW.velo));
  give(r, 0, 'disco'); tap(r, 0, { aim: 1 }); assert.equal(k.veilT, 0);
});

test('una seconda invisibilità non accorcia la prima', () => {
  const r = fight({ coins: MAX_COINS }), k = r.karts[0]; k.coins = 0;
  run(r, 20); const left = k.veilT; give(r, 0, 'velo'); tap(r, 0);
  assert.ok(k.veilT >= left - 3 && k.veilT > T.velo);
});

test('il disco a ricerca non la sceglie, e la perde se sparisce in volo', () => {
  const r = fight({ n: 3, ahead: 250, veil: false }), [a, b, c] = r.karts;
  assert.equal(hunterTarget(r, a), 1); b.veilT = 200; assert.equal(hunterTarget(r, a), 2); c.veilT = 200; assert.equal(hunterTarget(r, a), -1);
  b.veilT = c.veilT = 0; b.x = 2500; b.y = 2100; c.y = 1300;
  give(r, 0, 'cacciatore'); tap(r, 0, { aim: 1 }); const e = ofType(r, 'cacciatore')[0]; assert.equal(e.target, 1);
  run(r, 6); b.veilT = 300; r.step();
  assert.equal(e.target, -1); assert.equal(e.state, 'dritto');
  const ang = Math.atan2(e.vy, e.vx); b.y = 2400; run(r, 10); assert.ok(e.dead || Math.abs(Math.atan2(e.vy, e.vx) - ang) < 0.01, 'non la segue più');
  assert.equal(seen(r, 'redWarning', (v) => v.k === 1 && v.dist < 100).length, 0);
});

test('un compagno invisibile non cambia bersagli e non cancella la caccia di chi lo vede', () => {
  const r = fight({ n: 3, veil: false }), [a, b] = r.karts; a.team = 0; b.team = 0; r.karts[2].team = 1; b.veilT = 200;
  assert.equal(hunterTarget(r, a), 2);
});

test('il tremolio si nota da circa un kart e mezzo', () => { assert.ok(SHIMMER >= 42 && SHIMMER <= 70); assert.ok(ITEM_IDS.includes('velo')); });
