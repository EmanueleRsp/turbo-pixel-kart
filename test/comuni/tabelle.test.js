// Le tabelle che più moduli si dividono: identificatori unici, riferimenti validi, niente di incompiuto in vista.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../../shared/constants.js';

const ids = (list) => list.map((e) => e.id ?? e);
const LISTS = [['tracks', K.TRACKS], ['arenas', K.ARENAS], ['cups', K.CUPS], ['themes', K.THEMES], ['karts', K.KARTS]];

test('ciò che non è ancora costruito non sta nelle tabelle dei menu, e gli identificatori sono unici', () => {
  for (const [key, live] of LISTS) {
    const all = [...ids(live), ...ids(K.PLANNED[key])];
    assert.equal(new Set(all).size, all.length, `${key}: identificatore ripetuto`);
    for (const id of all) assert.match(id, /^[a-z]+$/, `${key}: ${id}`);
  }
  const maps = [...K.TRACKS, ...K.ARENAS, ...K.PLANNED.tracks, ...K.PLANNED.arenas, ...K.LANDS].map((t) => t.id);
  assert.equal(new Set(maps).size, maps.length, 'getTrack cerca piste, arene e terre per lo stesso id');
});

test('coppe, piste e arene citano solo cose che esistono al loro stesso stadio', () => {
  const tracks = ids(K.TRACKS), every = [...tracks, ...ids(K.PLANNED.tracks)], themes = [...K.THEMES, ...K.PLANNED.themes];
  for (const c of K.CUPS) { assert.equal(c.tracks.length, 4); for (const t of c.tracks) assert.ok(tracks.includes(t), `${c.id}: ${t} non è pronta`); }
  for (const c of K.PLANNED.cups) { assert.equal(c.tracks.length, 4); for (const t of c.tracks) assert.ok(every.includes(t), `${c.id}: ${t}`); }
  for (const t of [...K.TRACKS, ...K.ARENAS]) assert.ok(K.THEMES.includes(t.theme), `${t.id}: tema ${t.theme}`);
  for (const t of [...K.PLANNED.tracks, ...K.PLANNED.arenas]) assert.ok(themes.includes(t.theme), `${t.id}: tema ${t.theme}`);
  const cupped = [...K.CUPS, ...K.PLANNED.cups].flatMap((c) => c.tracks);
  assert.equal(new Set(cupped).size, cupped.length, 'una pista sta in una coppa sola');
});

test('kart: cinque statistiche da 1 a 5, e ai bot vanno solo quelli di tutti', () => {
  for (const k of [...K.KARTS, ...K.PLANNED.karts]) {
    assert.deepEqual(Object.keys(k.stats), ['speed', 'accel', 'weight', 'handling', 'traction'], k.id);
    for (const v of Object.values(k.stats)) assert.ok(Number.isInteger(v) && v >= 1 && v <= 5, k.id);
  }
  assert.ok(K.FREE_KARTS.length >= 6 && K.FREE_KARTS.every((k) => !k.unlock));
  for (const k of K.PLANNED.karts) assert.ok(k.unlock?.kind, `${k.id}: come si vince?`);
});

test('monete: i premi scendono con la posizione, una pista vuota rende meno della metà, ogni rarità ha un prezzo', () => {
  const { byRank, cap, aloneCap } = K.COIN_PAY;
  assert.equal(byRank[0], 10); assert.equal(byRank.at(-1), 5); assert.equal(cap, 20);
  for (let i = 1; i < byRank.length; i++) assert.ok(byRank[i] < byRank[i - 1]);
  assert.ok(aloneCap < (cap + byRank.at(-1)) / 2);
  const costs = K.RARITIES.slice(1).map((r) => K.PRICES[r.id]);
  assert.deepEqual(costs, [80, 200, 400, 900]);
  for (const v of Object.values(K.PRICES)) assert.ok(Number.isInteger(v) && v > 0);
  for (const c of K.SHINY.cups) assert.ok(K.CUPS.some((k) => k.id === c));
  assert.equal(K.SHINY.cups.flatMap((c) => K.CUPS.find((k) => k.id === c).tracks).length, K.TRACKS.length, 'una casella per ogni pista');
});
