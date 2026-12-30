// Un gruppo per oggetto: effetto, mira, scudo, immunità, fine.
import { IO } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CELL, GRID, MODE, PHASE, SURF } from '../../shared/constants.js';
import { hitKart } from '../../shared/sim/kart.js';
import { scatterCoins } from '../../shared/sim/items/launch.js';
import { OWNER_GRACE } from '../../shared/sim/items/tuning.js';
import { createRace } from '../../shared/sim/race.js';
import { setTrackState } from '../../shared/sim/track-state.js';
import { arena, far, give, makeRace, ofType, place, rankByPlace, run, seen, setInput, stadium, tap } from './helpers.js';

const hits = (r, k, item) => seen(r, 'itemHit', (e) => e.k === k && (!item || e.item === item));
/** Kart 0 dietro, kart 1 davanti a `d` unità, gli altri lontani. */
function duel(d = 200, opts = {}, v = 0) {
  const r = makeRace(opts);
  r.karts.forEach((k, i) => place(r, i, i > 1 ? 5200 + i * 200 : 300 + i * d, { v }));
  rankByPlace(r);
  return r;
}

test('buccia: lasciata dietro, fa testacoda, sparisce', () => {
  const r = duel(100);
  give(r, 1, 'buccia');
  setInput(r, 1, { item: true }); r.step();
  assert.equal(r.karts[1].held.id, 'buccia', 'tenuta dietro finché il pulsante è premuto');
  setInput(r, 1, {}); r.step();
  assert.equal(r.karts[1].held, null);
  assert.equal(r.karts[1].items[0], null);
  const [b] = ofType(r, 'buccia');
  assert.ok(b.x < r.karts[1].x - 20);
  setInput(r, 0, { accel: true });
  run(r, 120);
  assert.equal(hits(r, 0, 'buccia')[0].by, 1);
  assert.equal(ofType(r, 'buccia').length, 0);
});

test('buccia: lanciata avanti ad arco e scavalca chi è vicino', () => {
  const r = duel(110);
  give(r, 0, 'buccia');
  tap(r, 0, { aim: 1 });
  let top = 0;
  run(r, 60, () => { top = Math.max(top, ofType(r, 'buccia')[0]?.z ?? 0); });
  const [b] = ofType(r, 'buccia');
  assert.ok(top > 35, `quota ${top}`);
  assert.equal(b.state, 'terra');
  assert.ok(b.x > r.karts[1].x + 50);
  assert.equal(hits(r, 1).length, 0);
});

test('tripla buccia: orbita, tre lanci, slot libero alla fine', () => {
  const r = duel(400);
  give(r, 0, 'buccia3');
  tap(r, 0);
  assert.deepEqual([r.karts[0].orbit.id, r.karts[0].orbit.n], ['buccia3', 3]);
  tap(r, 0);
  assert.equal(r.karts[0].orbit.n, 2);
  assert.equal(r.karts[0].items[0].charges, 2);
  tap(r, 0, { aim: 1 }); tap(r, 0);
  assert.equal(r.karts[0].orbit, null);
  assert.equal(r.karts[0].items[0], null);
  assert.equal(ofType(r, 'buccia').length, 3);
});

test('dischetto: dritto, rimbalza, si spegne dopo il massimo', () => {
  const r = makeRace({ n: 1 }), k = place(r, 0, 500);
  k.ang = 1.2;
  give(r, 0, 'disco');
  tap(r, 0);
  // Il tiratore si toglie di mezzo: qui contano solo i rimbalzi.
  k.ghostT = 9999;
  run(r, 500);
  const b = seen(r, 'shellBounce').length;
  assert.equal(b, 6);
  assert.equal(ofType(r, 'disco').length, 0);
});

test('dischetto: di rimbalzo colpisce chi lo ha lanciato', () => {
  const r = makeRace({ n: 1 }), k = place(r, 0, 800);
  k.ang = Math.PI / 2;
  give(r, 0, 'disco');
  tap(r, 0);
  run(r, 90);
  assert.equal(hits(r, 0, 'disco').length, 1);
});

test('dischetto: colpisce davanti e, con mira indietro, dietro', () => {
  const a = duel(250); give(a, 0, 'disco'); tap(a, 0); run(a, 60);
  assert.equal(hits(a, 1, 'disco')[0].by, 0);
  const b = duel(250); give(b, 1, 'disco'); tap(b, 1, { aim: -1 }); run(b, 60);
  assert.equal(hits(b, 0, 'disco')[0].by, 1);
});

test('disco: chi è in salto non viene colpito', () => {
  const r = duel(250);
  give(r, 0, 'disco'); tap(r, 0);
  run(r, 60, () => { const k = r.karts[1]; k.z = 40; k.vz = 0; k.onGround = false; });
  assert.equal(hits(r, 1).length, 0);
});

test('triplo dischetto: chi tocca l\'orbita va in testacoda e l\'orbita cala', () => {
  const r = duel(300);
  give(r, 0, 'disco3'); tap(r, 0);
  place(r, 1, 300, { off: 40 });
  run(r, 40);
  assert.equal(hits(r, 1, 'disco').length, 1);
  assert.equal(r.karts[0].orbit.n, 2);
});

test('orbita: ferma un disco in arrivo da dietro', () => {
  let saved = 0;
  for (let i = 0; i < 12; i++) {
    const r = duel(300, {}, 200);
    give(r, 1, 'disco3'); tap(r, 1); run(r, i);
    give(r, 0, 'cacciatore'); tap(r, 0);
    run(r, 90);
    if (!hits(r, 1).length && seen(r, 'blocked', (e) => e.k === 1).length === 1) saved++;
  }
  assert.ok(saved >= 11, `parati ${saved}/12`);
});

test('cercatore: insegue lungo la curva e colpisce il kart davanti, non altri', () => {
  const r = duel(1500);
  place(r, 0, 1700); place(r, 1, 3200); rankByPlace(r);
  give(r, 0, 'cacciatore'); tap(r, 0);
  assert.equal(ofType(r, 'cacciatore')[0].target, 1);
  run(r, 300);
  assert.equal(hits(r, 1, 'cacciatore').length, 1);
  assert.ok(seen(r, 'redWarning', (e) => e.k === 1).length > 0);
});

test('cercatore: raggiunge un kart che corre in curva', () => {
  const r = duel(300, {}, 300);
  place(r, 0, 1500, { v: 300 }); place(r, 1, 1850, { v: 300 }); rankByPlace(r);
  const k = r.karts[1];
  setInput(r, 1, { accel: true });
  give(r, 0, 'cacciatore'); tap(r, 0);
  run(r, 240, () => { // guida il bersaglio lungo la linea
    const p = r.track.path[(k.seg + 6) % r.track.path.length], a = Math.atan2(p.y - k.y, p.x - k.x) - k.ang;
    setInput(r, 1, { accel: true, steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(a), Math.cos(a)) * 3)) });
  });
  assert.equal(hits(r, 1, 'cacciatore').length, 1);
});

test('cercatore: indietro va dritto, e muore sui muri senza rimbalzare', () => {
  const r = duel(250);
  give(r, 1, 'cacciatore'); tap(r, 1, { aim: -1 });
  assert.equal(ofType(r, 'cacciatore')[0].state, 'dritto');
  run(r, 60);
  assert.equal(hits(r, 0, 'cacciatore').length, 1);
  const w = makeRace({ n: 1 }); place(w, 0, 500).ang = 1.4;
  give(w, 0, 'cacciatore'); tap(w, 0); run(w, 60);
  assert.equal(w.entities.length, 0);
  assert.equal(seen(w, 'shellBounce').length, 0);
});

test('cercatore: in volo sopra una buca segue la pista', () => {
  const r = makeRace({ n: 2, track: stadium({ outside: 'void', gap: true }) });
  const s0 = 2000 + Math.PI * 500;
  place(r, 0, s0 + 800); place(r, 1, s0 + 1700); rankByPlace(r);
  give(r, 0, 'cacciatore'); tap(r, 0); run(r, 200);
  assert.equal(hits(r, 1, 'cacciatore').length, 1);
});

test('triplo cercatore: tre colpi mirati', () => {
  const r = duel(600);
  give(r, 0, 'cacciatore3');
  tap(r, 0); tap(r, 0); tap(r, 0); tap(r, 0);
  assert.equal(r.karts[0].items[0], null);
  assert.equal(ofType(r, 'cacciatore').filter((e) => e.target === 1).length, 3);
});

test('scudo: l\'oggetto tenuto dietro assorbe un cercatore', () => {
  const r = duel(300, {}, 200);
  give(r, 1, 'buccia');
  setInput(r, 1, { item: true });
  give(r, 0, 'cacciatore'); tap(r, 0);
  run(r, 90);
  assert.equal(hits(r, 1).length, 0);
  assert.equal(seen(r, 'blocked', (e) => e.k === 1 && e.item === 'buccia').length, 1);
  assert.equal(r.karts[1].held, null);
  assert.equal(r.karts[1].items[0], null);
  assert.equal(r.entities.length, 0);
});

test('scudo: rilasciato durante un testacoda torna nello slot', () => {
  const r = duel(300);
  give(r, 1, 'disco');
  setInput(r, 1, { item: true }); r.step();
  r.karts[1].spinT = 30;
  setInput(r, 1, {}); r.step();
  assert.equal(r.karts[1].held, null);
  assert.equal(r.karts[1].items[0].id, 'disco');
  assert.equal(r.entities.length, 0);
});

test('corona: raggiunge il primo, gira, esplode; danneggia anche i vicini', () => {
  const r = duel(300);
  place(r, 0, 200); place(r, 1, 3000); place(r, 2, 2960, { off: 25 }); place(r, 3, 1200); rankByPlace(r);
  give(r, 0, 'corona'); tap(r, 0);
  const states = new Set();
  run(r, 600, () => { for (const e of ofType(r, 'corona')) states.add(e.state); });
  assert.deepEqual([...states], ['volo', 'gira', 'tuffo']);
  assert.equal(hits(r, 1, 'corona')[0].kind, 'tumble');
  assert.equal(hits(r, 2, 'corona').length, 1);
  assert.equal(hits(r, 3).length, 0);
  assert.ok(seen(r, 'blueWarning', (e) => e.k === 1).length > 0);
  assert.equal(r.entities.length, 0);
});

test('corona: il megafono lo distrugge mentre gira', () => {
  const r = duel(300);
  place(r, 0, 200); place(r, 1, 1500); rankByPlace(r);
  give(r, 0, 'corona'); give(r, 1, 'megafono'); tap(r, 0);
  run(r, 600, () => ofType(r, 'corona')[0]?.state !== 'gira');
  run(r, 20); tap(r, 1); run(r, 120);
  assert.equal(hits(r, 1).length, 0);
  assert.equal(ofType(r, 'corona').length, 0);
});

test('corona: uno scatto al momento giusto lo evita, un kart che va dritto no', () => {
  const go = (dodge) => {
    const r = duel(300, { n: 2 });
    place(r, 0, 5000); place(r, 1, 100, { v: 300 });
    r.karts[0].rank = 2; r.karts[1].rank = 1; r.karts[1].prog = 9000;
    setInput(r, 1, { accel: true });
    give(r, 0, 'corona'); give(r, 1, 'peperone'); tap(r, 0);
    // Si tiene il bersaglio sul rettilineo: interessa solo il duello finale.
    run(r, 900, () => {
      const e = ofType(r, 'corona')[0], k = r.karts[1];
      if (!e || e.state === 'tuffo') return false;
      if (k.x > 1600) place(r, 1, k.x - 1000 - 500, { v: k.speed });
      k.prog = 9000;
    });
    if (dodge) tap(r, 1);
    run(r, 80);
    return hits(r, 1, 'corona').length;
  };
  assert.equal(go(false), 1);
  assert.equal(go(true), 0);
});

test('peperoncino: turbo; triplo: tre turbo', () => {
  const r = duel();
  give(r, 0, 'peperone'); tap(r, 0);
  assert.ok(r.karts[0].boostT > 80 && r.karts[0].boostKind === 'pepper');
  give(r, 1, 'peperone3');
  tap(r, 1); assert.equal(r.karts[1].items[0].charges, 2);
  tap(r, 1); tap(r, 1); tap(r, 1);
  assert.equal(r.karts[1].items[0], null);
  assert.equal(seen(r, 'boost', (e) => e.k === 1 && e.kind === 'pepper').length, 3);
});

test("peperoncino d'oro: a ripetizione per circa 7 secondi, poi libera lo slot", () => {
  const r = duel();
  give(r, 0, 'peperoneoro'); give(r, 0, 'moneta');
  let ticks = 0;
  tap(r, 0);
  while (r.karts[0].pepperT > 0) { ticks += 10; run(r, 8); tap(r, 0); assert.ok(ticks < 600); }
  assert.ok(ticks >= 390 && ticks <= 440, `durata ${ticks}`);
  assert.ok(seen(r, 'boost', (e) => e.k === 0).length > 30);
  run(r, 2);
  assert.notEqual(r.karts[0].items[0]?.id, 'peperoneoro');
});

test('stella: 7,5 s, immune, travolge, poi finisce', () => {
  const r = duel(250);
  give(r, 1, 'stella'); tap(r, 1);
  give(r, 0, 'disco'); tap(r, 0);
  run(r, 60);
  assert.equal(hits(r, 1).length, 0);
  assert.equal(ofType(r, 'disco').length, 0, 'il disco si rompe contro la stella');
  place(r, 0, 550, { off: 30 });
  run(r, 5);
  assert.deepEqual([hits(r, 0, 'stella')[0].kind, hits(r, 0, 'stella')[0].by], ['tumble', 1]);
  const t = run(r, 600, () => r.karts[1].starT > 0);
  assert.ok(Math.abs(t + 67 - 450) < 4, `durata ${t + 67}`);
  assert.equal(seen(r, 'starEnd').length, 1);
});

test('fulmine: colpisce chi è davanti, più a lungo il primo, e toglie gli oggetti', () => {
  const r = makeRace({ n: 6 }); far(r);
  give(r, 0, 'peperone'); give(r, 1, 'disco3'); tap(r, 1);
  r.karts[2].starT = 300; give(r, 2, 'stella');
  give(r, 5, 'moneta');
  give(r, 4, 'fulmine'); tap(r, 4);
  assert.equal(r.karts[0].items[0], null);
  assert.equal(r.karts[1].orbit, null);
  assert.equal(r.karts[2].items[0].id, 'stella', 'la stella rende immuni');
  assert.equal(r.karts[2].shrinkT, 0);
  assert.ok(r.karts[0].shrinkT > r.karts[1].shrinkT && r.karts[1].shrinkT > r.karts[3].shrinkT && r.karts[3].shrinkT > 0);
  assert.equal(r.karts[5].shrinkT, 0, 'chi è dietro non è toccato');
  assert.equal(r.karts[5].items[0].id, 'moneta');
  assert.equal(hits(r, 0, 'fulmine')[0].kind, 'zap');
  run(r, 480);
  assert.equal(r.karts[0].shrinkT, 0);
});

test('razzo: guida da solo, travolge, esce sulla strada anche senza bordi', () => {
  for (const gap of [false, true]) for (const start of [400, 1500, 3300, 4300, 5000]) {
    const r = makeRace({ n: 12, track: stadium({ outside: 'void', gap }) });
    // Sul rettilineo con la buca nessuno fa da ostacolo.
    r.karts.forEach((k, i) => { place(r, i, start); k.ghostT = 9999; });
    const k = r.karts[11]; k.ghostT = 0; k.rank = 12;
    r.karts.forEach((o, i) => { if (i < 11) o.prog = 9e4; });
    place(r, 11, start); give(r, 11, 'razzo'); tap(r, 11);
    assert.ok(k.bulletT > 400);
    const from = k.prog, n = run(r, 900, () => k.bulletT > 0);
    assert.ok(n < 700, 'finisce');
    assert.ok(k.prog - from > 2500, `avanza di ${k.prog - from}`);
    assert.equal(seen(r, 'bulletEnd').length, 1);
    setInput(r, 11, { accel: true });
    run(r, 25);
    assert.equal(seen(r, 'fall', (e) => e.k === 11).length, 0, `caduto partendo da ${start}`);
  }
  const r = duel(300); give(r, 0, 'razzo'); tap(r, 0); run(r, 120);
  assert.equal(hits(r, 1, 'razzo')[0].kind, 'tumble');
});

test('razzo: vicino al vertice dura meno', () => {
  const r = duel(100, { n: 2 }); give(r, 0, 'razzo'); tap(r, 0);
  const n = run(r, 700, () => r.karts[0].bulletT > 0);
  assert.equal(r.karts[0].rank, 1);
  assert.ok(n < 240, `durata ${n}`);
});

test('calamaio: macchia chi è davanti, un turbo lo ripulisce prima', () => {
  const r = makeRace(); far(r);
  r.karts[0].starT = 100;
  place(r, 0, r.karts[0].s, { off: 60 }); // fuori corsia: col turbo e senza sterzo il kart 1 lo tamponerebbe
  give(r, 2, 'inchiostro'); tap(r, 2);
  assert.equal(r.karts[0].inkT, 0);
  assert.ok(r.karts[1].inkT > 350);
  assert.equal(r.karts[3].inkT, 0);
  give(r, 1, 'peperone'); tap(r, 1);
  const n = run(r, 400, () => r.karts[1].inkT > 0);
  assert.ok(n < 75, `pulito in ${n}`);
});

test('bomba: arco, miccia, esplosione ad area', () => {
  const r = duel(500);
  place(r, 1, 660, { off: 50 }); place(r, 2, 660, { off: -50 }); rankByPlace(r);
  give(r, 0, 'bomba'); tap(r, 0);
  let top = 0;
  run(r, 240, () => { top = Math.max(top, ofType(r, 'bomba')[0]?.z ?? 0); });
  assert.ok(top > 35);
  assert.equal(seen(r, 'explosion').length, 1);
  assert.equal(hits(r, 1, 'bomba')[0].kind, 'tumble');
  assert.equal(hits(r, 2, 'bomba').length, 1);
  assert.equal(r.entities.length, 0);
});

test('bomba: lasciata dietro scoppia al contatto', () => {
  const r = duel(130);
  give(r, 1, 'bomba'); tap(r, 1, { aim: -1 });
  setInput(r, 1, { accel: true }); setInput(r, 0, { accel: true });
  const n = run(r, 150, () => !seen(r, 'explosion').length);
  assert.ok(n < 100, 'prima della miccia');
  run(r, 20);
  assert.equal(hits(r, 0, 'bomba').length, 1);
});

test('bomba: un disco la fa esplodere', () => {
  const r = duel(700);
  place(r, 1, 420); rankByPlace(r);
  give(r, 1, 'bomba'); tap(r, 1, { aim: -1 });
  place(r, 1, 900); place(r, 0, 200);
  give(r, 0, 'disco'); tap(r, 0); run(r, 40);
  assert.equal(seen(r, 'explosion').length, 1);
  assert.equal(ofType(r, 'disco').length, 0);
});

test('fantasmino: intangibile per 5 s, ruba un oggetto', () => {
  const r = duel(300);
  give(r, 1, 'stella');
  give(r, 0, 'fantasma'); tap(r, 0);
  assert.equal(r.karts[1].items[0], null);
  assert.equal(r.karts[0].items[0].id, 'stella');
  assert.deepEqual([seen(r, 'steal')[0].from, seen(r, 'steal')[0].item], [1, 'stella']);
  give(r, 1, 'disco'); tap(r, 1, { aim: -1 }); run(r, 60);
  assert.equal(hits(r, 0).length, 0);
  const n = run(r, 400, () => r.karts[0].ghostT > 0);
  assert.ok(Math.abs(n + 63 - 300) < 5);
});

test('fantasmino: senza niente da rubare dà comunque l\'intangibilità; non strappa gli scudi', () => {
  const r = duel(300);
  give(r, 1, 'disco3'); tap(r, 1);
  give(r, 0, 'fantasma'); tap(r, 0);
  assert.equal(seen(r, 'steal').length, 0);
  assert.equal(r.karts[1].orbit.n, 3);
  assert.ok(r.karts[0].ghostT > 290);
});

test('megafono: colpisce i vicini, distrugge oggetti e scudi, non i lontani', () => {
  const r = duel(90);
  place(r, 2, 900); rankByPlace(r);
  give(r, 1, 'disco3'); tap(r, 1);
  give(r, 0, 'buccia'); tap(r, 0);
  give(r, 0, 'megafono'); tap(r, 0);
  assert.equal(r.entities.length, 0);
  assert.equal(r.karts[1].orbit, null);
  assert.equal(hits(r, 1, 'megafono').length, 1);
  assert.equal(hits(r, 2).length, 0);
  assert.equal(seen(r, 'horn').length, 1);
});

test('palle di fuoco: al massimo dieci, rimbalzano e colpiscono; tenendo premuto continuano', () => {
  const r = duel(300);
  give(r, 0, 'fuoco');
  let shots = 0;
  for (let i = 0; i < 14; i++) { tap(r, 0); run(r, 6); }
  shots = seen(r, 'itemUse', (e) => e.item === 'fuoco').length;
  assert.equal(shots, 10);
  assert.ok(hits(r, 1, 'fuoco').length >= 1);
  assert.equal(r.karts[0].items[0], null);
  const h = duel(300); give(h, 0, 'fuoco'); setInput(h, 0, { item: true }); run(h, 60);
  assert.ok(seen(h, 'itemUse').length >= 4);
  const t = duel(300); give(t, 0, 'fuoco'); tap(t, 0); run(t, 425);
  assert.equal(t.karts[0].items[0], null, 'scade dopo 7 s');
});

test('boomerang: colpisce all\'andata e al ritorno, torna, tre lanci', () => {
  const r = duel(220);
  give(r, 0, 'boomerang'); tap(r, 0);
  assert.equal(r.karts[0].items[0].charges, 2);
  tap(r, 0);
  assert.equal(ofType(r, 'boomerang').length, 1, 'uno solo in volo');
  run(r, 130, () => { r.karts[1].invT = 0; }); // senza lampeggio si vedono entrambi i passaggi
  assert.equal(hits(r, 1, 'boomerang').length, 2);
  assert.equal(ofType(r, 'boomerang').length, 0);
  tap(r, 0); run(r, 130); tap(r, 0); run(r, 130);
  assert.equal(r.karts[0].items[0], null);
  assert.equal(seen(r, 'itemUse', (e) => e.item === 'boomerang').length, 3);
});

test('acchiappamosche: morde kart e oggetti, dà piccoli turbo, dura 7 s', () => {
  const r = duel(300);
  give(r, 0, 'pianta'); tap(r, 0);
  place(r, 1, 340); run(r, 3);
  assert.equal(hits(r, 1, 'pianta')[0].by, 0);
  place(r, 1, 900).spinT = 0;
  give(r, 1, 'disco'); tap(r, 1, { aim: -1 });
  run(r, 80);
  assert.equal(hits(r, 0).length, 0, 'il disco è stato mangiato');
  assert.ok(seen(r, 'plantBite').length >= 2);
  assert.ok(seen(r, 'boost', (e) => e.k === 0 && e.kind === 'plant').length >= 2);
  run(r, 360);
  assert.equal(r.karts[0].plantT, 0);
});

test('moneta: più due, senza superare il massimo', () => {
  const r = duel();
  give(r, 0, 'moneta'); tap(r, 0);
  assert.equal(r.karts[0].coins, 2);
  r.karts[0].coins = 9; give(r, 0, 'moneta'); tap(r, 0);
  assert.equal(r.karts[0].coins, 10);
});

test('molla: il salto passa sopra una buccia', () => {
  const r = duel(300, {}, 280);
  give(r, 1, 'buccia'); tap(r, 1); place(r, 1, 1500);
  setInput(r, 0, { accel: true });
  run(r, 25); give(r, 0, 'molla'); tap(r, 0);
  let top = 0; run(r, 90, () => { top = Math.max(top, r.karts[0].z); });
  assert.ok(top > 40, `quota ${top}`);
  assert.equal(hits(r, 0).length, 0);
  assert.equal(r.karts[0].onGround, true);
});

test('molla: il balzo porta avanti, più di quanto si farebbe a terra', () => {
  const ahead = (jump) => { const r = duel(900, {}, 280), k = r.karts[0], x = k.x; setInput(r, 0, { accel: true }); if (jump) { give(r, 0, 'molla'); tap(r, 0); } else run(r, 2); run(r, 58); return k.x - x; };
  assert.ok(ahead(true) > ahead(false) + 80, `${ahead(true)} contro ${ahead(false)}`);
  const r = duel(900), k = r.karts[0]; give(r, 0, 'molla'); tap(r, 0); assert.ok(k.speed > 300, 'anche da fermi');
});

test('molla: in gara schiaccia chi si ha sotto atterrando, non chi si scavalca, e non dà palloncini', () => {
  const at = (d, set = {}) => {
    const r = duel(900, {}, 280), [a, b] = r.karts; r.karts.slice(2).forEach((k, i) => place(r, i + 2, 4200 + i * 200)); Object.assign(a, { balloons: 2 }, set.a); setInput(r, 0, { accel: true });
    Object.assign(b, { x: a.x + d, y: a.y, vx: 0, vy: 0, speed: 0 }, set.b); give(r, 0, 'molla'); tap(r, 0); run(r, 60); return r;
  };
  const far = (() => { const r = duel(900, {}, 280), x = r.karts[0].x; r.karts[1].x = 2900; setInput(r, 0, { accel: true }); give(r, 0, 'molla'); tap(r, 0); run(r, 90, () => !r.karts[0].onGround); return r.karts[0].x - x; })();
  const hit = at(far); assert.deepEqual(hits(hit, 1, 'molla').map((e) => [e.by, e.kind]), [[0, 'squash']]); assert.ok(hit.karts[1].squashT > 0); assert.equal(hit.karts[0].balloons, 2); assert.equal(seen(hit, 'balloonStolen').length, 0);
  assert.equal(hits(at(far / 2), 1).length, 0, 'a metà volo si passa sopra');
  assert.equal(hits(at(far, { b: { starT: 400 } }), 1).length, 0, 'chi è invulnerabile non lo si schiaccia'); assert.equal(hits(at(far, { b: { shieldT: 400 } }), 1).length, 0, 'lo scudo para');
});

test('molla: chi scavalcando un vuoto salta un pezzo di giro viene riportato dov\'era', () => {
  const cross = (gap) => {
    const real = stadium({ outside: 'grass' }), track = { ...real, id: `prato-${gap}`, surf: real.surf.slice() };
    if (gap) for (let y = 1115; y < 1250; y += CELL) for (let x = 2800; x < 3400; x += CELL) track.surf[Math.floor(y / CELL) * GRID + Math.floor(x / CELL)] = SURF.VOID;
    const r = makeRace({ n: 1, track }), k = place(r, 0, 2100, { v: 300 }), from = k.prog; k.ang = Math.PI / 2; k.vx = 0; k.vy = 300; setInput(r, 0, { accel: true }); give(r, 0, 'molla'); tap(r, 0);
    let top = 0; run(r, 330, () => { top = Math.max(top, k.prog); return !seen(r, 'fall').length; }); return { r, k, gain: k.prog - from };
  };
  const cut = cross(true); assert.equal(seen(cut.r, 'fall').length, 1); assert.ok(cut.gain < 100, `resta con ${cut.gain}`); run(cut.r, 80); assert.ok(Math.abs(cut.k.s - 2100) < 100, `riparte da ${cut.k.s}`);
  const dry = cross(false); assert.equal(seen(dry.r, 'fall').length, 0, 'sull\'erba si taglia come con ogni scatto');
});

/** Un volo sopra un vuoto, che scende su un altro tratto dello stesso settore. `each(r, k, i)` prima di ogni passo; rende quanta pista si è guadagnata senza farla. */
function overHole({ each = () => {}, glide = false, states = null, cc = 100, off = 0 } = {}) {
  const real = stadium({ outside: 'grass' }), track = { ...real, id: 'prato-buco', surf: real.surf.slice() }, paint = (y0, y1, s) => { for (let y = y0; y < y1; y += CELL) for (let x = 2800; x < 3400; x += CELL) track.surf[Math.floor(y / CELL) * GRID + Math.floor(x / CELL)] = s; };
  paint(1115, 1250, SURF.VOID); if (glide) { paint(1300, 1900, SURF.GLIDE); track.ramps = [{ x: 3100, y: 1300, ang: Math.PI / 2, l: 1200, w: 600, kind: 'glide' }]; }
  const r = makeRace({ n: 1, track, cc }), k = place(r, 0, 2100, { v: 300, off }), from = k.prog; k.ang = Math.PI / 2; k.vx = 0; k.vy = 300; setInput(r, 0, { accel: true });
  if (states) { r.states = [track, states(track)]; r.trackState = 1; }
  give(r, 0, 'molla'); tap(r, 0); let free = 0, far = 0;
  for (let i = 0; i < 280 && !seen(r, 'fall').length; i++) { each(r, k, i); const { x, y } = k; r.step(); far += Math.hypot(k.x - x, k.y - y); free = Math.max(free, k.prog - from - far); }
  return { r, k, free };
}

test('molla: il razzo o una planata, in volo o toccando terra, non fanno passare il pezzo di giro saltato', () => {
  for (let at = 0; at < 70; at++) {
    const { r, free } = overHole({ cc: 200, off: 80, each: (race, k, i) => { if (i === at) { give(race, 0, 'razzo'); setInput(race, 0, { accel: true, item: true }); } else if (i === at + 1) setInput(race, 0, { accel: true }); } });
    // Superata la soglia si torna indietro: resta al massimo ciò che si guadagna con un taglio qualunque.
    assert.ok(seen(r, 'fall').length === 1 || free < 420, `razzo al passo ${at}: ${free} unità in regalo`);
  }
  // In planata gira e segue il tratto nuovo: scendendo, ciò che ha saltato è ancora tutto di troppo. Tirando dritto invece ha volato più di quanto ha guadagnato.
  const bend = (race, k) => setInput(race, 0, { accel: true, steer: k.gliding && Math.abs(k.ang) < 2.9 ? 1 : 0 });
  const turned = overHole({ glide: true, cc: 200, off: 80, each: bend }), straight = overHole({ glide: true, cc: 200, off: 80 });
  assert.deepEqual([turned, straight].map(({ r }) => [seen(r, 'glideStart').length, seen(r, 'fall').length]), [[1, 1], [1, 0]]);
});

test('molla: se la pista cambia durante il volo, il pezzo saltato non vale lo stesso', () => {
  // La pista nuova è identica: conta solo che le ascisse siano di un altro stato.
  const next = (t) => { const along = new Float32Array(GRID * GRID); for (const p of t.path) along[Math.floor(p.y / CELL) * GRID + Math.floor(p.x / CELL)] = p.s; return { ...t, id: 'prato-buco-2', along }; };
  for (const at of [5, 25, 45]) {
    const { r, k } = overHole({ states: next, each: (race, _, i) => { if (i === at) { race.trackState = 2; race.track = race.states[1]; } } });
    assert.equal(seen(r, 'fall').length, 1, `cambio al passo ${at}`); run(r, 80); assert.ok(Math.abs(k.s - 2100) < 100, `riparte da ${k.s}`);
  }
});

test('molla: il razzo da terra taglia le curve quanto vuole, e un cambio di pista non annulla un salto buono', () => {
  const real = (trackId, cc, s, { ang = 0, off = 0 } = {}) => {
    const r = createRace({ trackId, mode: MODE.RACE, cc, laps: 3, items: true, players: [{ id: 'p0', name: 'P0', char: IO, body: 'classico' }] }); r.phase = PHASE.RACING;
    const go = () => { const k = place(r, 0, s, { v: 300, off }); k.ang += ang; k.vx = 300 * Math.cos(k.ang); k.vy = 300 * Math.sin(k.ang); setInput(r, 0, { accel: true }); give(r, 0, 'molla'); return k; }; return { r, go };
  };
  for (const [id, s, ang, off, at] of [['ghiaccio', 11071, -0.6, 0, 60], ['ghiaccio', 11071, -0.6, 0, 80], ['stelle', 9088, 0.6, 50, 40]]) {
    const { r, go } = real(id, 200, s, { ang, off }), k = go(), from = k.prog; give(r, 0, 'razzo'); tap(r, 0); let back = false;
    for (let i = 0; i < 340; i++) { setInput(r, 0, { accel: true, item: i === at }); r.step(); back ||= k.respawnT > 0; }
    assert.equal(back, false, `${id}, razzo al passo ${at}`); assert.ok(k.prog - from > 3000);
  }
  for (const at of [45, 60, 90]) {
    const { r, go } = real('laguna', 150, 6040); r.trackState = 2; const k = go(); tap(r, 0); let back = false;
    for (let i = 0; i < 200; i++) { if (i === at) setTrackState(r, 3); r.step(); back ||= k.respawnT > 0; }
    assert.equal(back, false, `cambio al passo ${at}`);
  }
});

test('molla: chi viene eliminato in volo non schiaccia più nessuno', () => {
  const r = duel(900, {}, 280), [a, b] = r.karts; setInput(r, 0, { accel: true }); give(r, 0, 'molla'); tap(r, 0); run(r, 90, () => a.vz > 0 || a.z > 30);
  assert.ok(a.z > 0); Object.assign(a, { out: true, vx: 0, vy: 0, vz: 0, speed: 0 }); Object.assign(b, { x: a.x, y: a.y, z: 0, vx: 0, vy: 0, speed: 0 }); run(r, 120); assert.equal(hits(r, 1).length, 0);
});

test('molla: in battaglia ruba un palloncino a chi sta sotto', () => {
  const r = makeRace({ n: 2, track: arena(), mode: MODE.BATTLE });
  const [a, b] = r.karts;
  Object.assign(a, { x: 1600, y: 1600, vx: 250, speed: 250, ang: 0, balloons: 3 });
  Object.assign(b, { x: 1740, y: 1600 });
  give(r, 0, 'molla'); tap(r, 0); run(r, 60);
  assert.deepEqual([a.balloons, b.balloons], [4, 4]);
  assert.equal(seen(r, 'balloonStolen').length, 1);
});

test('jolly: corona di otto oggetti, ogni pressione usa quello davanti, poi scade', () => {
  const r = duel(700);
  give(r, 0, 'otto'); give(r, 0, 'moneta'); tap(r, 0);
  const o = r.karts[0].orbit;
  assert.equal(o.n, 8); assert.equal(new Set(o.list).size, 8);
  tap(r, 0);
  assert.equal(o.n, 7); assert.equal(o.list.length, 7);
  assert.equal(r.karts[0].items[1].id, 'moneta', 'il secondo slot resta');
  for (let i = 0; i < 7; i++) { r.karts[0].spinT = 0; tap(r, 0); run(r, 3); }
  assert.equal(r.karts[0].orbit, null);
  assert.equal(r.karts[0].items[0].id, 'moneta', 'il secondo avanza');
  const e = duel(700); give(e, 0, 'otto'); tap(e, 0); run(e, 970);
  assert.equal(e.karts[0].orbit, null); assert.equal(e.karts[0].items[0], null);
});

test('battaglia: il cercatore cerca il più vicino di fronte', () => {
  const r = makeRace({ n: 3, track: arena(), mode: MODE.BATTLE });
  const at = (k, x, y) => Object.assign(k, { x, y, ang: 0 });
  at(r.karts[0], 1500, 2000); at(r.karts[1], 2000, 2150); at(r.karts[2], 1300, 2000);
  give(r, 0, 'cacciatore'); tap(r, 0); run(r, 90);
  assert.equal(hits(r, 1, 'cacciatore').length, 1);
  assert.equal(hits(r, 2).length, 0);
});

test('entità: cadono nel vuoto', () => {
  const r = makeRace({ n: 1, track: stadium({ outside: 'void' }) });
  place(r, 0, 500).ang = Math.PI / 2;
  give(r, 0, 'disco'); tap(r, 0); run(r, 40);
  assert.equal(r.entities.length, 0);
  give(r, 0, 'buccia'); tap(r, 0, { aim: 1 }); run(r, 60);
  assert.equal(r.entities.length, 0);
});

test('monete perse: finiscono a terra e un altro le raccoglie', () => {
  const r = duel(400);
  r.karts[1].coins = 6;
  give(r, 0, 'disco'); tap(r, 0);
  run(r, 110);
  const m = ofType(r, 'moneta');
  assert.equal(m.length, 3);
  assert.equal(r.karts[1].coins, 3);
  place(r, 0, 0); Object.assign(r.karts[0], { x: m[0].x, y: m[0].y });
  r.step();
  assert.ok(r.karts[0].coins >= 1);
});

test('monete perse: cadono dietro e ai lati, mai davanti al muso, anche ad alta velocità e in derapata', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const r = makeRace({ n: 2, seed }), v = [0, 180, 380][seed % 3];
    place(r, 0, 600 + seed * 17, { v }); place(r, 1, 4000);
    const k = r.karts[0]; k.coins = 10; k.ang += ((seed % 5) - 2) * 0.2; // muso di traverso rispetto alla corsa
    const x = k.x, y = k.y, c = Math.cos(k.ang), s = Math.sin(k.ang);
    hitKart(r, k, 'spin'); scatterCoins(r, k, 6);
    run(r, 90, () => { for (const m of ofType(r, 'moneta')) assert.ok((m.x - x) * c + (m.y - y) * s < 1, `seme ${seed}: ${(m.x - x) * c + (m.y - y) * s}`); });
    const side = ofType(r, 'moneta').map((m) => (m.y - y) * c - (m.x - x) * s);
    assert.ok(Math.min(...side) < 0 && Math.max(...side) > 0, `seme ${seed}: tutte da una parte`);
  }
});

test('monete perse: chi le ha perse ci ripassa sopra e non le prende, un altro sì appena passata la grazia', () => {
  const r = duel(400), [a, b] = r.karts;
  a.coins = 3; hitKart(r, a, 'spin'); scatterCoins(r, a, 3); r.step();
  const m = ofType(r, 'moneta');
  assert.equal(m.length, 3); assert.equal(a.coins, 0);
  const over = (k) => Object.assign(k, { x: m[0].x, y: m[0].y, z: 0, vx: 0, vy: 0, spinT: 0 });
  run(r, 400, () => { over(a); });
  assert.equal(a.coins, 0); assert.equal(ofType(r, 'moneta').length, 3, 'restano lì per gli altri');
  over(b); r.step();
  assert.equal(b.coins, 1);
  // Prima della grazia non le prende neanche l'altro.
  for (const [t, n] of [[OWNER_GRACE - 2, 0], [OWNER_GRACE, 1]]) {
    const q = duel(400), k = q.karts[1]; scatterCoins(q, q.karts[0], 1);
    const e = ofType(q, 'moneta')[0]; e.t = t; Object.assign(k, { x: e.x, y: e.y }); q.step();
    assert.equal(k.coins, n, `a ${t} tick`);
  }
});

test('non si usa niente da colpiti, in partenza o a gara finita', () => {
  const r = duel();
  give(r, 0, 'stella'); r.karts[0].spinT = 20; tap(r, 0);
  assert.equal(r.karts[0].items[0].id, 'stella');
  r.karts[0].spinT = 0; r.phase = 'countdown'; tap(r, 0);
  assert.equal(r.karts[0].starT, 0);
  r.phase = 'racing'; r.karts[0].finished = true; tap(r, 0);
  assert.equal(r.karts[0].starT, 0);
});
