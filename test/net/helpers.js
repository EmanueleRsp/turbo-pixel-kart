import { PILOTI } from '../own.js';
import { MODE, NO_INPUT } from '../../shared/constants.js';
import { angleDiff, clamp } from '../../shared/math.js';

export const players = (n, humans = 0) => Array.from({ length: n }, (_, i) => ({
  id: i < humans ? `u${i}` : `b${i}`, name: `P${i}`, char: PILOTI[i % 8],
  body: ['classico', 'freccia', 'bolla', 'carro', 'moto', 'fuoristrada'][i % 6], hat: ['', 'crown', 'halo'][i % 3], eyes: ['dot', 'star'][i % 2], rarity: i % 5, paint: ['', 'oro'][i % 2], bot: i >= humans, skill: 0.6,
}));
export const config = (over = {}) => ({ trackId: 'prato', mode: MODE.RACE, cc: 100, seed: 7, items: true, players: players(12), ...over });

/** Guida automatica per i client di prova: segue la traiettoria, deriva, usa gli oggetti. */
export function drive(race, k, tick) {
  const line = race.track.line;
  if (!line?.length) return { ...NO_INPUT, accel: true, steer: Math.sin(tick / 50) * 0.8 };
  const p = line[(k.seg + 6) % line.length], d = angleDiff(Math.atan2(p.y - k.y, p.x - k.x), k.ang);
  return { ...NO_INPUT, accel: true, steer: clamp(d * 2.5, -1, 1), drift: Math.abs(d) > 0.42, item: tick % 240 < 4 };
}
export const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
export async function until(cond, ms = 5000, what = 'condizione') {
  const end = performance.now() + ms;
  while (performance.now() < end) { const v = cond(); if (v) return v; await sleep(10); }
  throw new Error(`Scaduta l'attesa: ${what}`);
}
