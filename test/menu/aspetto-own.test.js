// Cappelli e occhi, che ha solo questo gioco: nel salvataggio, nei record e addosso ai bot.
import './loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanLook } from '../../shared/look.js';
const { createSave } = await import('../../client/game/save.js');
const { buildDrivers } = await import('../../client/game/setup.js');
const { HATS, EYES } = await import('../../shared/constants.js');

const memory = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) }; };
const KEY = 'turbo-pixel-kart:v1';
const four = [{ char: 'gatto', body: 'classico' }, { char: 'volpe', body: 'bolla' }, { char: 'robot', body: 'freccia' }, { char: 'pinguino', body: 'moto' }];

test('cappello e occhi: valori sconosciuti tornano normali, i record li conservano', () => {
  const s = createSave(memory({ [KEY]: JSON.stringify({ v: 1, profile: { picks: [{ char: 'rana', body: 'moto', hat: 'fez', eyes: 7 }] } }) }));
  assert.deepEqual(s.profile.picks[0], { char: 'rana', body: 'moto' }); assert.deepEqual(s.riderAt(0), { char: 'rana', body: 'moto', ...cleanLook() }); assert.deepEqual(s.active.garage.owned, []);
  s.addTime('neon', '50', { total: 900, lap: 280, char: 'rana', body: 'moto', hat: 'halo', eyes: 'star' });
  assert.deepEqual([s.record('neon', '50').total.hat, s.record('neon', '50').lap.eyes], ['halo', 'star']);
});

test('bot: aspetto quasi sempre sobrio', () => {
  let plain = 0, dots = 0, n = 0;
  for (let seed = 1; seed < 200; seed++) for (const b of buildDrivers({ picks: four, players: 1 + (seed % 4), bots: 11, seed }).filter((x) => x.bot)) {
    assert.ok(HATS.some((h) => h.id === b.hat) && EYES.some((e) => e.id === b.eyes)); n++; plain += b.hat === ''; dots += b.eyes === 'dot';
  }
  assert.ok(plain / n > 0.55 && plain / n < 0.75 && dots / n > 0.65 && dots / n < 0.85, `${plain} e ${dots} su ${n}`);
});
