// Oggetti potenziati: chi ha dieci monete usa la versione potente. Ogni prova confronta lo stesso gesto con e senza monete.
import { IO } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CELL, GRID, ITEM_IDS, MAX_COINS, MODE, NO_INPUT, SURF, TRACKS } from '../../shared/constants.js';
import { groundGrip, hitKart, stepKart } from '../../shared/sim/kart.js';
import { createRace } from '../../shared/sim/race.js';
import { BLAST, HORN_R, POWER, T } from '../../shared/sim/items/tuning.js';
import { POW, POWERED, coinWorth, hasPow, isPowered, powersUp } from '../../shared/sim/items/power.js';
import { spawn } from '../../shared/sim/items/spawn.js';
import { cloudOver } from '../../shared/sim/items/burden.js';
import { mates } from '../../shared/sim/teams.js';
import { createTally } from '../../shared/progress/tally.js';
import { arena, give, makeRace, ofType, place, rankByPlace, run, seen, setInput, tap } from './helpers.js';

const hits = (r, k, item) => seen(r, 'itemHit', (e) => e.k === k && (!item || e.item === item));
/** Kart fermi in fila, 0 dietro a tutti; `coins` al kart 0. */
function line(coins, d = 200, opts = {}) {
  const r = makeRace(opts);
  r.karts.forEach((k, i) => place(r, i, 300 + i * d));
  rankByPlace(r);
  r.karts[0].coins = coins;
  return r;
}
/** Usa l'oggetto con `coins` monete e restituisce la gara. */
function use(id, coins, d, opts) { const r = line(coins, d, opts); give(r, 0, id); tap(r, 0); return r; }
const both = (id, d, opts) => [use(id, MAX_COINS - 1, d, opts), use(id, MAX_COINS, d, opts)];

test('potenziati: servono dieci monete addosso, l\'opzione accesa e una gara con gli oggetti', () => {
  assert.equal(isPowered(line(9), line(9).karts[0]), false);
  const r = line(10);
  assert.equal(isPowered(r, r.karts[0]), true);
  for (const opts of [{ power: false }, { items: false }, { mode: MODE.TRIAL }]) { const q = line(10, 200, opts); assert.equal(isPowered(q, q.karts[0]), false, JSON.stringify(opts)); }
  for (const id of ['moneta', 'fantasma', 'fuoco', 'boomerang', 'pianta', 'molla']) assert.equal(powersUp(r, r.karts[0], id), false, id);
  for (const id of POWERED) assert.ok(ITEM_IDS.includes(id), id);
});

test('potenziati: le monete non si spendono, e chi viene colpito perde anche il potere', () => {
  const r = use('stella', 10);
  assert.equal(r.karts[0].coins, 10);
  const q = line(10);
  hitKart(q, q.karts[0], 'spin');
  assert.ok(q.karts[0].coins < 10); assert.equal(isPowered(q, q.karts[0]), false);
});

test('potenziati: l\'avviso arriva una volta sola, e di nuovo solo dopo aver perso e ritrovato le monete', () => {
  const r = line(9); run(r, 5);
  assert.equal(seen(r, 'powerUp').length, 0);
  r.karts[0].coins = 10; run(r, 5);
  assert.deepEqual(seen(r, 'powerUp').map((e) => e.k), [0]);
  r.karts[0].coins = 7; run(r, 2); r.karts[0].coins = 10; run(r, 2);
  assert.equal(seen(r, 'powerUp').length, 2);
  const off = line(10, 200, { power: false }); run(off, 5);
  assert.equal(seen(off, 'powerUp').length, 0);
});

test('stella, razzo, peperoncino d\'oro e peperoncino durano di più, e il segno cade con l\'effetto', () => {
  for (const [id, field, bit, by] of [['stella', 'starT', POW.stella, POWER.stella], ['razzo', 'bulletT', POW.razzo, POWER.razzo],
    ['peperoneoro', 'pepperT', POW.peperoneoro, POWER.peperoneoro], ['peperone', 'boostT', POW.scatto, POWER.scatto], ['peperone3', 'boostT', POW.scatto, POWER.scatto]]) {
    const [a, b] = both(id), ka = a.karts[0], kb = b.karts[0];
    assert.ok(Math.abs((kb[field] + 1) / (ka[field] + 1) - by) < 0.05, `${id}: ${ka[field]} e ${kb[field]}`);
    assert.equal(hasPow(ka, bit), false); assert.equal(hasPow(kb, bit), true, id);
    assert.equal(seen(b, 'itemUse').some((e) => e.pow), true, id); assert.equal(seen(a, 'itemUse').some((e) => e.pow), false);
    kb[field] = 1; run(b, 3);
    assert.equal(hasPow(kb, bit), false, `${id}: segno rimasto`);
  }
});

test('fulmine e calamaio: effetto più lungo su chi li subisce', () => {
  for (const [id, field, bit, by] of [['fulmine', 'shrinkT', POW.fulmine, POWER.fulmine], ['inchiostro', 'inkT', POW.inchiostro, POWER.inchiostro]]) {
    const [a, b] = both(id);
    for (const i of [1, 2, 3]) {
      assert.ok(Math.abs(b.karts[i][field] / a.karts[i][field] - by) < 0.05, `${id} su ${i}: ${a.karts[i][field]} e ${b.karts[i][field]}`);
      assert.equal(hasPow(b.karts[i], bit), true); assert.equal(hasPow(a.karts[i], bit), false);
    }
  }
});

test('bolla: potente aspetta il suo colpo, normale scade da sola', () => {
  const [a, b] = both('scudo');
  run(a, T.scudo + 60); run(b, T.scudo * 3);
  assert.equal(a.karts[0].shieldT, 0); assert.ok(b.karts[0].shieldT > 0);
  assert.equal(seen(b, 'shieldEnd').length, 0);
  assert.equal(hitKart(b, b.karts[0], 'spin'), false);
  run(b, 2);
  assert.equal(b.karts[0].shieldT, 0); assert.equal(hasPow(b.karts[0], POW.scudo), false);
  give(b, 0, 'scudo'); b.karts[0].coins = 0; tap(b, 0); run(b, T.scudo + 5);
  assert.equal(b.karts[0].shieldT, 0, 'la bolla dopo, senza monete, è di nuovo normale');
});

test('cassa: potente scoppia al contatto, anche addosso a chi la tiene dietro di sé senza ferirlo', () => {
  const touch = (coins) => {
    const r = line(coins); give(r, 0, 'cassa'); tap(r, 0);
    const e = ofType(r, 'cassa')[0], k = r.karts[1];
    r.karts[0].coins = 0;                      // conta chi era quando l'ha lasciata
    Object.assign(e, { x: k.x, y: k.y }); run(r, 30);
    return r;
  };
  const a = touch(9), b = touch(10);
  assert.ok(a.karts[1].crateN > 0); assert.equal(hits(a, 1).length, 0);
  assert.equal(b.karts[1].crateN, 0); assert.deepEqual(hits(b, 1, 'cassa').map((e) => [e.by, e.kind]), [[0, 'tumble']]);
  const h = line(10, 200); give(h, 0, 'cassa'); setInput(h, 0, { item: true }); h.step();
  const me = h.karts[0]; place(h, 1, me.s - 34); run(h, 30);
  assert.equal(hits(h, 1, 'cassa').length, 1); assert.equal(hits(h, 0).length, 0);
});

test('cassa potente: la bolla la para, la stella la rompe', () => {
  for (const field of ['shieldT', 'starT']) {
    const r = line(10); give(r, 0, 'cassa'); tap(r, 0);
    const e = ofType(r, 'cassa')[0], k = r.karts[1];
    k[field] = 100; Object.assign(e, { x: k.x, y: k.y }); run(r, 30);
    assert.equal(hits(r, 1).length, 0, field); assert.equal(k.crateN, 0); assert.equal(ofType(r, 'cassa').length, 0);
  }
});

test('ampolla e buccia: nuvola e testacoda più lunghi', () => {
  const drop = (id, coins) => { const r = line(coins); give(r, 0, id); tap(r, 0, { aim: -1 }); const e = ofType(r, id)[0]; Object.assign(e, { x: r.karts[1].x, y: r.karts[1].y }); r.step(); return r.karts[1]; };
  const c = [9, 10].map((n) => drop('ampolla', n)), p = [9, 10].map((n) => drop('buccia', n));
  assert.ok(Math.abs(c[1].cloudT / c[0].cloudT - POWER.nuvola) < 0.05); assert.equal(hasPow(c[1], POW.nuvola), true);
  assert.ok(Math.abs(p[1].spinT / p[0].spinT - POWER.buccia) < 0.05); assert.equal(hasPow(p[1], POW.botta), true); assert.equal(hasPow(p[0], POW.botta), false);
});

test('bomba e megafono: raggio più ampio, colpiscono chi con la versione normale si salva', () => {
  const boom = (coins) => {
    const r = line(coins, 900); give(r, 0, 'bomba'); tap(r, 0, { aim: -1 });
    const e = ofType(r, 'bomba')[0], k = r.karts[1], far = (BLAST.bomba + POWER.blast) / 2 + 9;
    Object.assign(e, { x: k.x - Math.cos(k.ang) * far, y: k.y - Math.sin(k.ang) * far, ttl: 2 }); run(r, 20);
    return [hits(r, 1).length, seen(r, 'explosion')[0].r];
  };
  assert.deepEqual([boom(9), boom(10)], [[0, BLAST.bomba], [1, POWER.blast]]);
  const horn = (coins) => { const r = use('megafono', coins, (HORN_R + POWER.horn) / 2); return [hits(r, 1).length, seen(r, 'horn')[0].r]; };
  assert.deepEqual([horn(9), horn(10)], [[0, HORN_R], [1, POWER.horn]]);
});

test('dischetto e cercatore, anche a tre: partono più veloci', () => {
  for (const id of ['disco', 'cacciatore', 'disco3', 'cacciatore3']) {
    const [a, b] = [9, 10].map((n) => { const r = use(id, n, 600); if (id.endsWith('3')) tap(r, 0); const e = ofType(r, id.replace('3', ''))[0]; return [Math.hypot(e.vx, e.vy), !!e.pow]; });
    assert.ok(Math.abs(b[0] / a[0] - POWER.speed) < 0.03, `${id}: ${a[0]} e ${b[0]}`);
    assert.deepEqual([a[1], b[1]], [false, true]);
  }
});

test('corona: potente vola bassa e colpisce chi incontra, mai chi l\'ha lanciata', () => {
  const [a, b] = both('corona', 260);
  run(a, 200); run(b, 200);
  assert.equal(hits(a, 1).length + hits(a, 2).length, 0);
  assert.equal(hits(b, 1, 'corona').length, 1); assert.equal(hits(b, 2, 'corona').length, 1);
  assert.equal(hits(a, 3, 'corona').length, 1); assert.equal(hits(b, 3, 'corona').length, 1, 'il primo la riceve comunque');
  assert.equal(hits(b, 0).length, 0);
});

test('battaglia: valgono anche lì, e mai contro i compagni', () => {
  const r = makeRace({ mode: MODE.BATTLE, track: arena() }); r.karts[0].coins = 10; give(r, 0, 'inchiostro');
  r.karts[0].team = r.karts[1].team = 0; r.karts[2].team = r.karts[3].team = 1; tap(r, 0);
  assert.equal(r.karts[1].inkT, 0); assert.ok(r.karts[2].inkT > T.inchiostro); assert.equal(hasPow(r.karts[2], POW.inchiostro), true);
});

test('monete in pista: valgono tre per la seconda metà del gruppo, solo coi potenziati accesi e finché ne mancano', () => {
  const r = makeRace({ n: 6 });
  r.karts.forEach((k, i) => { k.rank = i + 1; k.coins = 5; });
  assert.deepEqual(r.karts.map((k) => coinWorth(r, k)), [1, 1, 1, 3, 3, 3]);
  r.karts[5].coins = 10; assert.equal(coinWorth(r, r.karts[5]), 1);
  r.karts[0].finished = r.karts[1].finished = true; // restano in quattro: la metà dietro sono gli ultimi due
  assert.deepEqual([2, 3, 4].map((i) => coinWorth(r, r.karts[i])), [1, 1, 3]);
  r.config.power = false; assert.equal(coinWorth(r, r.karts[4]), 1);
  const pair = makeRace({ n: 2 }); pair.karts.forEach((k, i) => { k.rank = i + 1; });
  assert.deepEqual(pair.karts.map((k) => coinWorth(pair, k)), [1, 3]);
});

test('premio di fine gara: una moneta di pista vale una anche se in gara ne dava tre; l\'oggetto moneta ne dà due', () => {
  const race = createRace({ trackId: TRACKS[0].id, mode: MODE.RACE, cc: 100, laps: 1, seed: 1, players: [0, 1].map((i) => ({ id: `p${i}`, name: 'P', char: IO, body: 'classico' })) }), tally = createTally(race);
  race.phase = 'racing'; race.goTick = 0;
  race.events = [{ type: 'coin', k: 0, coin: 4, n: 3 }, { type: 'coin', k: 0, coin: 5 }, { type: 'coin', k: 1, n: 2 }]; tally.step();
  const rows = tally.outcome({ id: 'x', kind: 'gara' }).rows;
  assert.deepEqual([0, 1].map((i) => rows.find((r) => r.idx === i).coins), [2, 2]);
});

test('gara vera: stesso seme, stesso stato; un\'istantanea coi potenziati prosegue identica; spenti, nessuno è potente', () => {
  const make = (power) => createRace({ trackId: TRACKS[0].id, mode: MODE.RACE, cc: 150, laps: 2, seed: 5, power, players: Array.from({ length: 12 }, (_, i) => ({ id: `b${i}`, name: 'B', char: IO, body: 'classico', bot: true, skill: 0.4 + i * 0.05 })) });
  const a = make(true), b = make(true), off = make(false);
  let pow = 0, offPow = 0, mid = null;
  const sum = (r) => JSON.stringify(r.snapshot());
  for (let i = 0; i < 4200; i++) {
    a.step(); b.step(); off.step();
    pow += a.events.filter((e) => e.type === 'itemUse' && e.pow).length; offPow += off.events.filter((e) => e.type === 'powerUp' || e.pow === true).length + off.karts.filter((k) => k.pow).length;
    if (!mid && a.karts.some((k) => k.pow)) mid = { at: i, snap: JSON.parse(sum(a)) };
  }
  assert.ok(pow > 3, `usi potenziati: ${pow}`); assert.equal(offPow, 0);
  assert.equal(sum(a), sum(b));
  const c = make(true); c.applySnapshot(mid.snap);
  for (let i = mid.at + 1; i < 4200; i++) c.step();
  assert.equal(sum(c), sum(a));
});

test('cassa potente: chi ripassa sulla propria la fa scoppiare anche addosso a sé', () => {
  for (const pow of [false, true]) {
    const r = line(0), k = r.karts[0];
    spawn(r, 'cassa', { x: k.x, y: k.y, state: 'terra', owner: 0, t: 200, ...(pow ? { pow } : {}) });
    run(r, T.cassa + 30);
    assert.equal(hits(r, 0, 'cassa').length, 1, `potente ${pow}`);
  }
});

test('nuvola e inchiostro: il secondo, normale, non accorcia quello potente; il contrario lo allunga', () => {
  const r = line(0), k = r.karts[1];
  cloudOver(r, k, 0, true); const long = k.cloudT;
  cloudOver(r, k, 0, false); assert.equal(k.cloudT, long); assert.equal(hasPow(k, POW.nuvola), true);
  const q = use('inchiostro', MAX_COINS), v = q.karts[1], ink = v.inkT;
  q.karts[0].coins = 0; give(q, 0, 'inchiostro'); tap(q, 0);
  assert.ok(v.inkT >= ink - 4 && hasPow(v, POW.inchiostro), `${ink} poi ${v.inkT}`);
  const w = use('inchiostro', 0), before = w.karts[1].inkT;
  w.karts[0].coins = MAX_COINS; give(w, 0, 'inchiostro'); tap(w, 0);
  assert.ok(w.karts[1].inkT > before * 1.3 && hasPow(w.karts[1], POW.inchiostro));
});

/** Dischetto a un passo dal kart `i`, in corsa verso +x sul rettilineo di sopra; lanciato da 0. */
function disc(r, i, pow = true, extra = {}) {
  const k = r.karts[i];
  return spawn(r, 'disco', { x: k.x - 30, y: k.y, vx: 560, vy: 0, owner: 0, t: 60, n: 0, ...(pow ? { pow } : {}), ...extra });
}
/** Il lanciatore lontano, 1 colpito per primo a 1000, gli altri dove dice `spots` ([ascissa, scarto laterale]). */
function chain(spots, opts = {}) {
  const r = makeRace({ n: 2 + spots.length, ...opts });
  place(r, 0, 300); place(r, 1, 1000); spots.forEach(([s, off = 0], i) => place(r, i + 2, s, { off }));
  rankByPlace(r);
  return r;
}

test('dischetto potente: dopo il colpo prosegue sul più vicino davanti a sé, una volta sola; quello normale si ferma', () => {
  const r = chain([[1200, 60], [1290, -50], [1420, 0]]), e = disc(r, 1);
  run(r, 90);
  assert.deepEqual(seen(r, 'itemHit').map((x) => [x.k, x.by, x.item]), [[1, 0, 'disco'], [2, 0, 'disco']]);
  assert.equal(e.pow, false); assert.equal(ofType(r, 'disco').length, 0, 'il secondo colpo lo ferma');
  assert.equal(seen(r, 'shellBounce').length, 1);
  const q = chain([[1200, 60]]); disc(q, 1, false); run(q, 90);
  assert.deepEqual(seen(q, 'itemHit').map((x) => x.k), [1]); assert.equal(ofType(q, 'disco').length, 0);
});

test('dischetto potente: punta dove il secondo sarà, anche se corre', () => {
  const r = chain([[1220, 50]]); Object.assign(r.karts[2], { vx: 250, speed: 250 }); r.inputs[2] = { ...NO_INPUT, accel: true };
  disc(r, 1); run(r, 120);
  assert.deepEqual(seen(r, 'itemHit').map((x) => x.k), [1, 2]);
});

test('dischetto potente: senza nessuno a portata prosegue dritto, senza potere', () => {
  for (const spots of [[], [[800]], [[1000 + POWER.leap + 60, 70]]]) { // nessuno, uno dietro, uno troppo lontano
    const r = chain(spots), e = disc(r, 1); run(r, 12);
    assert.equal(hits(r, 1).length, 1); assert.equal(e.dead, undefined, JSON.stringify(spots));
    assert.equal(e.vy, 0); assert.equal(e.vx, 560); assert.equal(e.pow, false);
  }
});

test('dischetto potente: non cerca chi l\'ha lanciato, i compagni, chi è invulnerabile o chi sta dietro un muro', () => {
  const own = chain([]); place(own, 0, 1200, { off: 30 }); const e = disc(own, 1); run(own, 8);
  assert.equal(e.vy, 0); run(own, 60); assert.equal(hits(own, 0).length, 0, 'e gli passa oltre');
  const team = chain([[1200, 40]]); team.karts[0].team = team.karts[2].team = 0; team.karts[1].team = 1;
  assert.ok(mates(team.karts[0], team.karts[2])); const f = disc(team, 1); run(team, 8); assert.equal(f.vy, 0);
  const inv = chain([[1200, 40]]); inv.karts[2].invT = 200; const g = disc(inv, 1); run(inv, 8); assert.equal(g.vy, 0);
  const wall = chain([[1200, 40]]), real = wall.track; wall.track = { ...real, surf: real.surf.slice() };
  for (let y = 1000; y < 1090; y += 4) wall.track.surf[Math.floor(y / CELL) * GRID + Math.floor((wall.karts[2].x - 60) / CELL)] = y > 1004 ? SURF.WALL : SURF.ROAD;
  const h = disc(wall, 1); run(wall, 4); assert.equal(hits(wall, 1).length, 1); assert.equal(h.vy, 0);
});

test('dischetto potente: mai due volte lo stesso kart, nemmeno tornando da un muro; dal muro può colpire chi l\'ha lanciato, come sempre', () => {
  const r = chain([]), k = r.karts[1], e = disc(r, 1); run(r, 4);
  assert.equal(hits(r, 1).length, 1);
  k.invT = 0; Object.assign(e, { x: k.x - 60, y: k.y, vx: 560, vy: 0 }); run(r, 20);
  assert.equal(hits(r, 1).length, 1); assert.equal(e.dead, undefined);
  give(r, 1, 'buccia'); setInput(r, 1, { item: true }); r.step(); Object.assign(e, { x: k.x - 60, y: k.y }); run(r, 20);
  assert.equal(seen(r, 'blocked').length, 0, 'nemmeno la sua difesa lo tocca'); assert.equal(e.dead, undefined);
  const me = r.karts[0];
  Object.assign(e, { x: me.x - 60, y: me.y }); run(r, 20); assert.equal(hits(r, 0).length, 0);
  Object.assign(e, { x: 1500, y: 1085, vx: 0, vy: 560 }); run(r, 8); assert.equal(e.n, 1, 'ha toccato il muro');
  Object.assign(e, { x: me.x - 60, y: me.y, vx: 560, vy: 0 }); run(r, 20); assert.equal(hits(r, 0).length, 1);
});

test('dischetto potente: parato si ferma, che sia una difesa, la bolla, la stella o la tregua', () => {
  const setups = { difesa: (r) => { give(r, 1, 'buccia'); setInput(r, 1, { item: true }); r.step(); }, bolla: (r) => { r.karts[1].shieldT = 200; }, stella: (r) => { r.karts[1].starT = 200; }, tregua: (r) => { r.karts[1].invT = 200; } };
  for (const [name, set] of Object.entries(setups)) {
    const r = chain([[1200, 40]]); set(r);
    const e = disc(r, 1, true, { x: r.karts[1].x - 60 }); run(r, 60);
    assert.equal(hits(r, 1).length + hits(r, 2).length, 0, name); assert.equal(e.dead, true, name);
  }
});

test('dischetto potente in battaglia: due colpi, due punti a chi l\'ha lanciato', () => {
  const r = makeRace({ n: 3, mode: MODE.BATTLE, track: arena() });
  Object.assign(r.karts[0], { x: 1400, y: 2600 }); Object.assign(r.karts[1], { x: 1600, y: 2000 }); Object.assign(r.karts[2], { x: 1780, y: 2080 });
  disc(r, 1); run(r, 60);
  assert.deepEqual(seen(r, 'itemHit').map((x) => x.k), [1, 2]);
  assert.equal(r.karts[0].score, 2); assert.deepEqual([1, 2].map((i) => r.karts[i].balloons), [4, 4]);
});

/** Cercatore di 0 alle spalle di 1, che ha addosso ciò che dice `set`. */
function hunt(set, pow = true) {
  const r = chain([]), k = r.karts[1]; set(r, k); r.step();
  const e = spawn(r, 'cacciatore', { x: k.x - 90, y: k.y, vx: 540, vy: 0, owner: 0, target: 1, state: 'via', seg: Math.max(0, k.seg - 5), t: 60, ...(pow ? { pow } : {}) });
  run(r, 60);
  return { r, e };
}
const hold = (id) => (r) => { give(r, 1, id); setInput(r, 1, { item: true }); };

test('cercatore potente: la difesa tenuta dietro non basta, una sola; quello normale si ferma lì', () => {
  for (const id of ['buccia', 'disco', 'cacciatore', 'cassa', 'ampolla']) {
    const a = hunt(hold(id), false), b = hunt(hold(id));
    assert.equal(hits(a.r, 1).length, 0, id); assert.equal(seen(a.r, 'blocked').length, 1, id);
    assert.deepEqual(hits(b.r, 1).map((x) => [x.by, x.item]), [[0, 'cacciatore']], id);
    assert.equal(seen(b.r, 'blocked').length, 1); assert.equal(b.e.pow, false); assert.equal(b.e.dead, true); assert.equal(b.r.karts[1].items[0], null, 'la difesa è andata');
  }
  // Con una bomba dietro scoppia quella: il colpo lo dà lei, ed è uno solo.
  const c = hunt(hold('bomba')); assert.equal(hits(c.r, 1).length, 1); assert.equal(c.e.dead, true);
});

test('cercatore potente: sfonda un pezzo in orbita, il secondo lo ferma', () => {
  const orbit = (phases) => (r, k) => { k.orbit = { id: 'buccia3', n: phases, phase: Math.PI }; k.items[0] = { id: 'buccia3', charges: phases }; };
  const r = chain([]), k = r.karts[1]; orbit(1)(r, k);
  const e = spawn(r, 'cacciatore', { x: k.x - 42, y: k.y, vx: 540, vy: 0, owner: 0, target: 1, state: 'mira', t: 60, pow: true });
  r.step(); assert.equal(seen(r, 'blocked').length, 1); assert.equal(e.pow, false); assert.equal(e.dead, undefined);
  run(r, 10); assert.equal(hits(r, 1, 'cacciatore').length, 1); assert.equal(k.orbit, null);
  const q = chain([]), p = q.karts[1]; give(q, 1, 'buccia'); setInput(q, 1, { item: true }); q.step();
  const f = spawn(q, 'cacciatore', { x: p.x - 60, y: p.y, vx: 540, vy: 0, owner: 0, target: 1, state: 'mira', t: 60, pow: true });
  while (f.pow) q.step();
  p.held = null; p.items[0] = null; give(q, 1, 'buccia'); p.held = { id: 'buccia' }; run(q, 10);
  assert.equal(hits(q, 1).length, 0); assert.equal(f.dead, true); assert.equal(seen(q, 'blocked').length, 2);
});

test('cercatore potente: bolla, stella e megafono lo fermano come sempre', () => {
  for (const set of [(r, k) => { k.shieldT = 300; }, (r, k) => { k.starT = 300; }]) {
    const { r, e } = hunt(set); assert.equal(hits(r, 1).length, 0); assert.equal(e.dead, true);
  }
  const r = chain([]), k = r.karts[1], e = spawn(r, 'cacciatore', { x: k.x - 90, y: k.y, vx: 300, vy: 0, owner: 0, target: 1, state: 'via', seg: k.seg - 5, t: 60, pow: true });
  give(r, 1, 'megafono'); tap(r, 1); run(r, 30);
  assert.equal(hits(r, 1).length, 0); assert.equal(e.dead, true);
});

test('buccia potente: sei monete invece di tre, tutte a terra; anche tenuta dietro o in orbita', () => {
  const lost = (pow, coins, touch) => { const r = chain([]), [a, b] = r.karts; b.coins = coins; touch(r, a, b, pow); run(r, 2); return [coins - b.coins, ofType(r, 'moneta').length]; };
  const ground = (r, a, b, pow) => spawn(r, 'buccia', { x: b.x, y: b.y, state: 'terra', owner: 0, t: 200, ...(pow ? { pow } : {}) });
  const near = (r, a, b, pow) => { a.coins = pow ? MAX_COINS : 0; place(r, 0, 1034); };
  const held = (...args) => { near(...args); hold0(args[0]); }, orbit = (...args) => { near(...args); args[1].orbit = { id: 'buccia3', n: 3, phase: Math.PI }; args[1].items[0] = { id: 'buccia3', charges: 3 }; };
  const hold0 = (r) => { give(r, 0, 'buccia'); setInput(r, 0, { item: true }); };
  for (const [name, touch] of Object.entries({ ground, held, orbit })) {
    assert.deepEqual(lost(false, 10, touch), [3, 3], name); assert.deepEqual(lost(true, 10, touch), [6, 6], name);
  }
  assert.deepEqual(lost(true, 4, ground), [4, 4], 'mai più di quelle che ha');
  assert.deepEqual(lost(true, 0, ground), [0, 0]);
});

test('inchiostro potente: meno tenuta, a ruota libera e in derapata, solo finché dura e solo se è potente', () => {
  const [a, b] = both('inchiostro'), ka = a.karts[1], kb = b.karts[1];
  for (const drift of [false, true]) assert.ok(Math.abs(groundGrip(kb, drift) / groundGrip(ka, drift) - POWER.slick) < 1e-9);
  kb.inkT = 0; assert.equal(groundGrip(kb, false), groundGrip(ka, false), 'il segno senza inchiostro non conta');
  // Una curva a 90 gradi si allarga, ma meno della larghezza di un kart.
  const wide = (pow) => {
    const r = makeRace({ n: 1, mode: MODE.BATTLE, track: arena(), cc: 150 }), k = r.karts[0]; Object.assign(k, { x: 1300, y: 1500, ang: 0, vx: 380, vy: 0, speed: 380, inkT: 999, pow: pow ? POW.inchiostro : 0 });
    let far = 0; while (Math.atan2(k.vy, k.vx) < Math.PI / 2) { stepKart(r, k, { ...NO_INPUT, accel: true, steer: 1 }); far = Math.max(far, k.x - 1300); }
    return far;
  };
  const more = wide(true) - wide(false);
  assert.ok(more > 8 && more < 28, `si allarga di ${more}`);
});
