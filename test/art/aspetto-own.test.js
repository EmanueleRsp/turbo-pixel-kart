// Cappelli e occhi nella grafica, che ha solo questo gioco.
import './loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS, HATS, EYES } from '../../shared/constants.js';

const { createArt } = await import('../../client/art/index.js');
const { portraitBmp } = await import('../../client/art/extras.js');
const art = createArt();

const filled = (px) => px.reduce((n, c) => n + (c ? 1 : 0), 0);
function sane(s, name, min = 8) {
  assert.ok(s.w > 0 && s.h > 0 && s.px.length === s.w * s.h, `${name}: dimensioni`);
  for (const c of s.px) if (c !== 0 && c >>> 24 !== 255) assert.fail(`${name}: alfa diverso da 0 o 255`);
  assert.ok(filled(s.px) >= min, `${name}: vuoto`);
}
const sprite = (s, name, min) => { sane(s, name, min); for (const k of ['ax', 'ay', 'ppu']) assert.ok(Number.isFinite(s[k]), `${name}: ${k}`); };
/** Il contenuto non deve toccare i bordi dell'area di resa: vorrebbe dire tagliato. */
const border = (b) => { let n = 0; for (let x = 0; x < b.w; x++) n += !!b.px[x] + !!b.px[(b.h - 1) * b.w + x]; return n; };

test('aspetto: ogni cappello e ogni paio di occhi su ogni pilota, senza tagli e tutti diversi', async () => {
  const { KART_FRAME, kartModel } = await import('../../client/art/karts.js'), { bake, render } = await import('../../client/art/solid.js');
  // Sul kart più alto e nel giro intero: il cappello non deve mai toccare il riquadro di resa.
  for (const c of CHARACTERS) for (const h of HATS) {
    const { m } = kartModel(c.id, 'moto', undefined, { hat: h.id }), prims = bake(m);
    for (const yaw of [0, 90, 200]) { const f = render(prims, { ...KART_FRAME, yaw }); sprite(f, `${c.id}/${h.id}`, 900); assert.equal(border(f), 0, `${c.id}/${h.id}: tagliato`); }
  }
  for (const c of CHARACTERS) {
    const hats = new Set(HATS.map((h) => portraitBmp(c.id, 32, { hat: h.id }).px.join())), eyes = new Set(EYES.map((e) => portraitBmp(c.id, 64, { eyes: e.id }).px.join()));
    assert.equal(hats.size, HATS.length, `${c.id}: cappelli uguali`); assert.equal(eyes.size, EYES.length, `${c.id}: occhi uguali`);
  }
});
test('aspetto: mancante o sconosciuto vale nessun cappello e occhi normali, e la cache ne tiene conto', () => {
  const plain = art.kart('rana', 'moto');
  assert.equal(art.kart('rana', 'moto', undefined, { hat: '', eyes: 'dot', rarity: 0, shiny: false }), plain); assert.equal(art.kart('rana', 'moto', undefined, null), plain);
  assert.equal(art.kart('rana', 'moto', undefined, { hat: 'constructor', eyes: 'boh', paint: '__proto__', livery: 7, charm: {}, rarity: 'toString', shiny: 'sì' }), plain);
  for (const rarity of [-1, 5, 1.5, NaN]) assert.equal(art.kart('rana', 'moto', undefined, { rarity }), plain, `rarità ${rarity}`);
  const crown = art.kart('rana', 'moto', undefined, { hat: 'crown' });
  assert.notEqual(crown, plain); assert.notEqual(art.kart('rana', 'moto', undefined, { hat: 'crown', eyes: 'star' }), crown);
  assert.equal(art.rocket('rana', { hat: 'boh', paint: 'oro' }), art.rocket('rana')); assert.notEqual(art.rocket('rana', { hat: 'crown' }), art.rocket('rana'));
});
