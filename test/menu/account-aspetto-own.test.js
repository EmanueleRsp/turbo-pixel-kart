// Un salvataggio di prima del Garage: qui le scelte del pilota non avevano cappelli né occhi, e non si regala niente.
import './loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { createSave } = await import('../../client/game/save.js');
const { lookFor } = await import('../../shared/garage.js');
const { cleanLook } = await import('../../shared/look.js');

const memory = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) }; };

test('le scelte di prima passano nel salvataggio nuovo senza vestito e senza articoli', () => {
  const picks = [{ char: 'volpe', body: 'moto' }, { char: 'orso', body: 'carro' }, { char: 'robot', body: 'freccia' }, { char: 'rana', body: 'bolla' }];
  const s = createSave(memory({ 'turbo-pixel-kart:v1': JSON.stringify({ v: 1, driving: 2, profile: { picks } }) }));
  assert.deepEqual(s.profile.picks, picks); assert.deepEqual(s.riderAt(0), { ...picks[0], ...cleanLook() });
  assert.deepEqual([s.active.garage.owned, s.active.garage.looks, lookFor(s.active, 'volpe')], [[], {}, cleanLook()]);
});
