// Cappelli e occhi nel Garage, che ha solo questo gioco.
import '../menu/loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { EYES, HATS, PRICES } from '../../shared/constants.js';
import { ARTICLES, articleOf, articleFor } from '../../shared/garage.js';
const { adoptLooks } = await import('../../client/game/own.js');

test('cappelli e occhi si vendono, ognuno al suo prezzo', () => {
  assert.deepEqual(['hat:crown', 'hat:torta', 'eyes:star'].map((id) => PRICES[articleOf(id).price]), [150, 400, 100]);
  assert.equal(articleFor('rana', 'hat', ''), null); assert.equal(articleFor('rana', 'eyes', 'dot'), null);
  assert.equal(HATS.length + EYES.length - 2, ARTICLES.filter((a) => a.kind === 'hat' || a.kind === 'eyes').length);
});

test('prima del Garage non c\'erano cappelli né occhi: non c\'è niente da adottare', () => {
  const none = { owned: [], rarity: {}, looks: {} };
  assert.equal(adoptLooks(none, [{ char: 'rana', body: 'moto' }, null]), none); assert.equal(adoptLooks(none, undefined), none);
});
