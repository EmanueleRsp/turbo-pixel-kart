// La tinta che cambia colore: si riscrive solo la vernice, il giro si chiude, e chi non ce l'ha non se ne accorge.
import './loader.mjs';
import { ALTRO, IO } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { KARTS } from '../../shared/constants.js';
const { createArt } = await import('../../client/art/index.js');
const { buildKart, kartTurn } = await import('../../client/art/karts.js');
const { HUES, LAP_S, SLOW_S, dyeNow, hueAt, turnHue } = await import('../../client/art/cangiante.js');
const { toLch } = await import('../../client/art/pix.js');
const { mipOf } = await import('../../client/render/blit.js');

const step = () => turnHue(LAP_S / HUES + 1e-9), all = (k) => [...k.frames, ...k.lean.l, ...k.lean.r];

test('cambiano solo i pixel della vernice: dove il kart tinto e quello di serie sono uguali non si tocca niente', () => {
  for (const { id } of KARTS) {
    // Due vernici ferme, metallizzate come questa: dove differiscono c'è carrozzeria, dove sono uguali c'è tutto il resto (pilota, gomme, fari, livrea).
    const [red, blue] = ['rame', 'petrolio'].map((paint) => kartTurn(IO, id, { paint, livery: 'fiamme', charm: 'dado', rarity: 4 })(14)), sp = kartTurn(IO, id, { paint: 'cangiante', livery: 'fiamme', charm: 'dado', rarity: 4 })(14);
    assert.deepEqual([sp.w, sp.h, sp.ax, sp.ay, sp.aura], [red.w, red.h, red.ax, red.ay, 4], id); const painted = new Set(sp.dye.at), seen = new Map(), first = sp.px.slice();
    for (let s = 0; s < HUES; s++) { dyeNow(sp); sp.px.forEach((c, o) => { if (painted.has(o)) (seen.get(o) ?? seen.set(o, new Set()).get(o)).add(c); else assert.equal(c, first[o], `${id}: cambia un pixel che non è vernice`); }); step(); }
    let body = 0; red.px.forEach((c, o) => { if (c !== blue.px[o]) { body++; assert.ok(painted.has(o), `${id}: carrozzeria ferma in ${o}`); } else if (!painted.has(o)) assert.equal(first[o], c, `${id}: pixel diverso fuori dalla vernice`); });
    assert.ok(body > 60, `${id}: ${body}`); for (const colors of seen.values()) assert.ok(colors.size > HUES / 2, `${id}: un pixel quasi fermo`);
    dyeNow(sp); assert.deepEqual(sp.px, first, 'il giro si chiude'); assert.ok(sp.px.every((c) => c === 0 || c >>> 24 === 255), 'nessun segno rimasto');
  }
});

test('a tinta normale niente è segnato, e la gemma verde copre anche questa', () => {
  for (const look of [null, { paint: 'oro' }, { paint: 'zecchino' }, { paint: 'cangiante', livery: 'smeraldo' }]) for (const s of all(buildKart(ALTRO, 'moto', null, look))) assert.equal(s.dye, undefined);
  assert.deepEqual(kartTurn(ALTRO, 'moto', { paint: 'cangiante', livery: 'smeraldo' })(3).px, kartTurn(ALTRO, 'moto', { livery: 'smeraldo' })(3).px);
  for (const s of all(buildKart(ALTRO, 'moto', null, { paint: 'cangiante' }))) assert.ok(s.dye.at.length > 20 && s.dye.at.length === s.dye.tone.length);
});

test('si riscrive solo quando il passo cambia, e le copie ridotte lo seguono', () => {
  const [sp] = createArt().kart(IO, 'classico', undefined, { paint: 'cangiante' }).frames; dyeNow(sp);
  const small = mipOf(sp, 0.5), px = sp.px.slice(); dyeNow(sp); assert.equal(mipOf(sp, 0.5), small, 'stesso passo, stessa copia'); assert.deepEqual(sp.px, px);
  step(); dyeNow(sp); const next = mipOf(sp, 0.5); assert.notEqual(next, small); assert.notDeepEqual(next.px, small.px); assert.deepEqual([next.w, next.h], [small.w, small.h]); assert.equal(mipOf(sp, 0.9), sp);
});

test('con meno scosse e lampi il giro è molto più lento', () => {
  const [sp] = [kartTurn(IO, 'classico', { paint: 'cangiante' })(0)]; let n = 0, was = sp.dye.step;
  const run = (calm) => { n = 0; for (let i = 0; i < 60 * LAP_S; i++) { turnHue(1 / 60, calm); dyeNow(sp); if (sp.dye.step !== was) n++; was = sp.dye.step; } return n; };
  assert.ok(Math.abs(run(false) - HUES) <= 1); assert.ok(run(true) <= Math.ceil((HUES * LAP_S) / SLOW_S)); assert.ok(LAP_S >= 6 && LAP_S <= 8 && SLOW_S > LAP_S * 5);
});

test('il giro dei colori ha luce simile, è sempre vivo e non fa salti', () => {
  const list = Array.from({ length: HUES }, (_, s) => toLch(hueAt(s))), gap = (a, b) => Math.hypot(a[0] - b[0], a[1] * Math.cos(a[2]) - b[1] * Math.cos(b[2]), a[1] * Math.sin(a[2]) - b[1] * Math.sin(b[2]));
  for (const [L, C] of list) assert.ok(L > 0.58 && L < 0.84 && C > 0.1, `${L} ${C}`);
  list.forEach((c, i) => assert.ok(gap(c, list[(i + 1) % HUES]) < 0.07, `salto al passo ${i}: ${gap(c, list[(i + 1) % HUES])}`));
});
