import './loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { SEASONS, seasonOf, easter } = await import('../../client/game/season.js');
const { SEASON_IDS, seasonBits } = await import('../../client/art/season.js');
const { createArt } = await import('../../client/art/index.js');
const { createSave } = await import('../../client/game/save.js');
const day = (s, h = 12) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, h, 30); };

test('Pasqua cade nel giorno giusto', () => {
  for (const [y, m, d] of [[2024, 3, 31], [2025, 4, 20], [2026, 4, 5], [2027, 3, 28], [2028, 4, 16], [2035, 3, 25], [2038, 4, 25], [2076, 4, 19]]) assert.deepEqual(easter(y), [m, d], String(y));
});

test('ogni festa comincia e finisce nel suo giorno', () => {
  const cases = {
    '2026-12-07': '', '2026-12-08': 'natale', '2026-12-25': 'natale', '2026-12-30': 'natale', '2026-12-31': 'capodanno', '2027-01-01': 'capodanno', '2027-01-02': 'natale', '2027-01-06': 'natale', '2027-01-07': '',
    '2027-02-03': '', '2027-02-04': 'carnevale', '2027-02-09': 'carnevale', '2027-02-10': '', '2027-02-13': '', '2027-02-14': 'sanvalentino', '2027-02-15': '',
    '2026-02-14': 'sanvalentino', '2026-02-13': 'carnevale', '2026-02-17': 'carnevale', '2026-02-18': '',              // San Valentino dentro al Carnevale
    '2027-03-25': '', '2027-03-26': 'pasqua', '2027-03-28': 'pasqua', '2027-03-29': 'pasqua', '2027-03-30': '', '2025-04-21': 'pasqua', '2024-04-01': 'pasqua',
    '2027-08-09': '', '2027-08-10': 'ferragosto', '2027-08-16': 'ferragosto', '2027-08-17': '', '2027-10-24': '', '2027-10-25': 'halloween', '2027-11-01': 'halloween', '2027-11-02': '', '2027-06-15': '',
  };
  for (const [d, id] of Object.entries(cases)) for (const h of [0, 12, 23]) assert.equal(seasonOf(day(d, h)), id, `${d} alle ${h}`);
});

test('una data senza senso non rompe nulla e ogni anno le feste ci sono tutte', () => {
  for (const v of [null, undefined, new Date(NaN), {}, 'oggi']) assert.equal(seasonOf(v), '');
  for (let y = 2025; y < 2060; y++) {
    const seen = new Set(); let days = 0;
    for (let d = new Date(y, 0, 1, 12); d.getFullYear() === y; d.setDate(d.getDate() + 1)) { const s = seasonOf(d); if (s) { seen.add(s); days++; } }
    assert.equal(seen.size, SEASONS.length, String(y)); assert.ok(days < 75, `${y}: ${days} giorni di festa`);
  }
});

test('ogni festa veste i menu, e in gara non cambia nulla', () => {
  assert.deepEqual([...SEASON_IDS].sort(), SEASONS.map((s) => s.id).sort());
  const art = createArt(), arch = art.scenery('arco'), box = art.entity('scatola', 0);
  for (const { id } of SEASONS) {
    art.setSeason(id);
    assert.equal(art.scenery('arco'), arch, id); assert.equal(art.entity('scatola', 0), box, id);
    assert.ok(art.seasonBits().length >= 3 && art.seasonBits().every((l) => l.length && l.every((s) => s.px.some(Boolean))), id);
  }
  art.setSeason(''); assert.deepEqual(art.seasonBits(), []); assert.deepEqual(seasonBits('boh'), []);
});

test('i temi delle feste sono accesi finché non li si spegne', () => {
  const m = new Map(), st = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) };
  const s = createSave(st); assert.equal(s.options.parties, true); s.options.parties = false; s.persist(); assert.equal(createSave(st).options.parties, false);
});
