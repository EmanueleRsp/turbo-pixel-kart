// Scatola: roulette, slot, distribuzione per posizione, vincoli.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, ITEM_IDS, MODE } from '../../shared/constants.js';
import { giveRandomItem, itemOdds } from '../../shared/sim/items.js';
import { arena, far, give, makeRace, ofType, run, seen, setInput, tap } from './helpers.js';

const RECOVERY = ['stella', 'fulmine', 'razzo', 'peperoneoro', 'peperone3', 'corona', 'cacciatore3', 'otto', 'cacciatore', 'inchiostro', 'peperone'];

/** Frequenze di `n` scatole prese dal kart i, senza passare per la roulette. */
function sample(race, i, n = 4000) {
  const out = {}, k = race.karts[i];
  for (let j = 0; j < n; j++) {
    k.items = [null, null]; k.roulette = [0, 0];
    assert.ok(giveRandomItem(race, k));
    out[k.items[0].id] = (out[k.items[0].id] || 0) + 1 / n;
  }
  k.items = [null, null]; k.roulette = [0, 0];
  return out;
}
const sum = (o, ids) => ids.reduce((n, id) => n + (o[id] || 0), 0);
function late(opts) { const r = makeRace(opts); far(r); r.step(); r.tick += 5000; return r; }

test('ogni riga di probabilità usa solo oggetti veri e pesi validi', () => {
  for (const mode of [MODE.RACE, MODE.BATTLE]) {
    const r = late({ n: 12, mode, ...(mode === MODE.BATTLE ? { track: arena() } : {}) });
    const all = new Set();
    for (let f = 0; f <= 1.0001; f += 0.05) {
      const o = itemOdds(r, f);
      for (const id in o) { assert.ok(ITEMS[id]); assert.ok(Number.isFinite(o[id]) && o[id] >= 0); if (o[id] > 0) all.add(id); }
    }
    if (mode === MODE.RACE) assert.deepEqual([...all].sort(), ITEM_IDS.filter((id) => !ITEMS[id].battle).sort(), 'in gara escono tutti gli oggetti tranne quelli della battaglia');
    else for (const id of ['corona', 'fulmine', 'razzo', 'peperoneoro', 'otto']) assert.ok(!all.has(id));
  }
});

test('il primo: difesa e monete, mai recupero; in fondo: stella, razzo, fulmine, peperoncini', () => {
  const r = late({ n: 12 });
  r.karts.forEach((k, i) => { k.prog = 9000 - i * 530; k.rank = i + 1; });
  const first = sample(r, 0), last = sample(r, 11), mid = sample(r, 5);
  assert.equal(sum(first, RECOVERY), 0);
  assert.ok(sum(first, ['buccia', 'moneta', 'disco', 'cassa']) > 0.7);
  assert.ok(sum(last, ['stella', 'razzo', 'fulmine', 'peperoneoro']) > 0.75, JSON.stringify(last));
  assert.equal(sum(last, ['buccia', 'moneta', 'disco']), 0);
  assert.ok(sum(mid, ['cacciatore', 'cacciatore3', 'peperone', 'peperone3']) > 0.25, JSON.stringify(mid));
});

test('conta anche il distacco: ultimo ma vicino riceve meno aiuto', () => {
  const r = late({ n: 12 });
  const strong = ['stella', 'razzo', 'fulmine'];
  r.karts.forEach((k, i) => { k.rank = i + 1; k.prog = 9000 - i * 20; });
  const near = sum(sample(r, 11), strong);
  r.karts.forEach((k, i) => { k.prog = 9000 - i * 400; });
  assert.ok(sum(sample(r, 11), strong) > near + 0.2);
});

test('pochi kart: tabella più mite', () => {
  const few = late({ n: 2 }), many = late({ n: 12 }), strong = ['razzo', 'fulmine', 'corona'];
  const share = (r) => { const o = itemOdds(r, 0.9), t = Object.values(o).reduce((a, b) => a + b, 0); return sum(o, strong) / t; };
  assert.ok(share(few) < share(many) * 0.7);
});

test('corona e fulmine: non nei primi 20 s, uno solo in mano, in volo o in effetto', () => {
  const r = makeRace({ n: 12 }); far(r); run(r, 5);
  assert.ok(!itemOdds(r, 0.7).corona && !itemOdds(r, 1).fulmine);
  r.tick += 1200;
  assert.ok(itemOdds(r, 0.7).corona > 0 && itemOdds(r, 1).fulmine > 0);
  give(r, 5, 'corona'); give(r, 6, 'fulmine');
  assert.ok(!itemOdds(r, 0.7).corona && !itemOdds(r, 1).fulmine);
  tap(r, 5);
  assert.equal(ofType(r, 'corona').length, 1);
  assert.ok(!itemOdds(r, 0.7).corona);
  tap(r, 6);
  assert.ok(!itemOdds(r, 1).fulmine, 'finché qualcuno è piccolo');
  run(r, 900);
  assert.ok(itemOdds(r, 0.7).corona > 0 && itemOdds(r, 1).fulmine > 0);
});

test('roulette: 2,5 s, si abbrevia col pulsante, non si usa prima', () => {
  const r = makeRace(); far(r); r.step();
  const k = r.karts[2];
  assert.ok(giveRandomItem(r, k));
  const id = k.items[0].id;
  run(r, 149);
  assert.equal(seen(r, 'itemGot').length, 0);
  r.step();
  assert.deepEqual(seen(r, 'itemGot').map((e) => [e.k, e.item]), [[2, id]]);
  k.items = [null, null];
  giveRandomItem(r, k); run(r, 60); tap(r, 2); run(r, 8);
  assert.equal(k.roulette[0], 0);
  assert.ok(k.items[0], 'la pressione ferma la roulette ma non usa l\'oggetto');
});

test('due slot indipendenti: roulette proprie, il terzo non entra, il secondo avanza', () => {
  const r = makeRace(); far(r); r.step();
  const k = r.karts[1];
  giveRandomItem(r, k); run(r, 60); giveRandomItem(r, k);
  assert.ok(k.roulette[1] > k.roulette[0]);
  assert.equal(giveRandomItem(r, k), false);
  run(r, 160);
  k.items = [{ id: 'moneta', charges: 1 }, { id: 'stella', charges: 1 }];
  tap(r, 1);
  assert.deepEqual([k.items[0].id, k.items[1]], ['stella', null]);
  // Un secondo slot ancora in roulette avanza portandosi dietro il suo tempo.
  k.items = [{ id: 'moneta', charges: 1 }, null]; k.roulette = [0, 0];
  giveRandomItem(r, k); const second = k.items[1].id;
  tap(r, 1);
  assert.equal(k.items[0].id, second);
  assert.ok(k.roulette[0] > 100 && k.roulette[1] === 0);
});

test('oggetti disattivati e prova a tempo', () => {
  const off = makeRace({ items: false });
  assert.equal(giveRandomItem(off, off.karts[0]), false);
  const trial = makeRace({ n: 1, mode: MODE.TRIAL });
  assert.deepEqual(trial.karts[0].items[0], { id: 'peperone3', charges: 3 });
  setInput(trial, 0, { accel: true }); tap(trial, 0);
  assert.equal(trial.karts[0].items[0].charges, 2);
});
