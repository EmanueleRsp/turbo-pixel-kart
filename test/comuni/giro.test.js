// Le tabelle del Grande Giro si incastrano: ogni pista ha una terra e un gettone, ogni kart un modo per vincerlo.
import { BOSS } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, CC, CHARACTERS, CUPS, GEMS, KARTS, GIRO_CLASSES, LANDS, PLANNED, RIVALS, THEMES, TOKENS, TRACKS } from '../../shared/constants.js';
const [B1, B2, B3, BF] = BOSS;

const ids = (list) => list.map((e) => e.id);
const tracks = [...TRACKS, ...PLANNED.tracks], cups = [...CUPS, ...PLANNED.cups], karts = [...KARTS, ...PLANNED.karts], arenas = [...ARENAS, ...PLANNED.arenas];

test('terre: tre coppe diverse che coprono tutte le piste, un\'arena e un rivale ciascuna', () => {
  assert.equal(LANDS.length, 3);
  assert.deepEqual(LANDS.flatMap((l) => cups.find((c) => c.id === l.cup).tracks).sort(), ids(tracks).sort());
  assert.equal(new Set(LANDS.map((l) => l.arena)).size, 3);
  for (const l of LANDS) {
    assert.ok(ids(arenas).includes(l.arena), l.arena); assert.ok([...THEMES, ...PLANNED.themes].includes(l.theme), l.theme);
    assert.equal(RIVALS.find((r) => r.id === l.rival).land, l.id);
  }
});

test('rivali: pilota, kart e pista esistono, e la pista sta nella loro terra', () => {
  assert.deepEqual(ids(RIVALS), [B1, B2, B3, BF]);
  for (const r of RIVALS) {
    assert.ok(ids(CHARACTERS).includes(r.char)); assert.ok(ids(karts).includes(r.body)); assert.ok(ids(tracks).includes(r.track));
    const land = LANDS.find((l) => l.id === r.land);
    if (land) assert.ok(cups.find((c) => c.id === land.cup).tracks.includes(r.track), r.id);
    assert.deepEqual(karts.find((k) => k.id === r.body).unlock, { kind: r.land ? 'rivale' : 'finale', id: r.id });
  }
});

test('gettoni: uno per pista, quattro per colore, ogni colore preso da tutte e tre le terre; le gemme si corrono sulle piste del colore', () => {
  assert.deepEqual(Object.keys(TOKENS).sort(), ids(tracks).sort());
  for (const g of GEMS) {
    assert.equal(g.tracks.length, 4); assert.equal(new Set(g.tracks).size, 4);
    for (const t of g.tracks) assert.ok(ids(tracks).includes(t));
    const mine = Object.keys(TOKENS).filter((t) => TOKENS[t] === g.id);
    if (g.id === 'viola') { assert.equal(mine.length, 0); assert.equal(g.need, LANDS.length); continue; }
    assert.equal(mine.length, g.need); assert.deepEqual(mine.sort(), [...g.tracks].sort());
    for (const l of LANDS) assert.ok(cups.find((c) => c.id === l.cup).tracks.some((t) => mine.includes(t)), `${g.id}: niente in ${l.id}`);
  }
});

test('kart da vincere: sei, ognuno con una strada sola che esiste davvero', () => {
  const won = karts.filter((k) => k.unlock);
  assert.equal(won.length, 6);
  assert.equal(new Set(won.map((k) => JSON.stringify(k.unlock))).size, 6);
  for (const k of won) {
    assert.ok(k.hint.length > 8);
    if (k.unlock.kind === 'gemma') assert.deepEqual(GEMS.find((g) => g.id === k.unlock.id).prize, { kind: 'kart', id: k.id });
    if (k.unlock.kind === 'lan') assert.equal(k.unlock.n, 30);
  }
});

test('andature: una cilindrata valida per terra, dalla più facile alla più dura', () => {
  assert.deepEqual(GIRO_CLASSES.map((c) => c.cc), [50, 100, 150, 200]);
  for (const c of GIRO_CLASSES) assert.ok(CC[c.cc]);
  for (let i = 1; i < 3; i++) assert.ok(GIRO_CLASSES[i].field.every((s, j) => s > GIRO_CLASSES[i - 1].field[j]) && GIRO_CLASSES[i].rival > GIRO_CLASSES[i - 1].rival);
});
