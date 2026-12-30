// Chi manca all'arrivo: il conto alla rovescia per gli ultimi e l'avviso a chi sta per essere ritirato.
import { TICK } from '/shared/constants.js';
import { lastCall } from '/shared/sim/arrival.js';
import { C, chip } from '../kit.js';
import { drawLettering, INK } from './lettering.js';

const small = (color, align = 'left') => ({ color, shadow: null, align, font: 'small' });
const HURRY = 10;               // secondi sotto i quali il conto lampeggia

/** Secondi agli ultimi per tagliare il traguardo, o null. */
export const callLeft = (race) => { const left = lastCall(race); return left === null ? null : Math.ceil(left / TICK); };
/** Secondi che restano a un kart fermo prima di essere ritirato, o 0. */
export const awayLeft = (k) => Math.ceil((k.awayT || 0) / TICK);

/** Sotto al tempo, per tutti: chi corre sa quanto gli resta, chi è arrivato quanto aspetta. Ritorna l'altezza usata. */
export function drawLastCall(ctx, art, x, y, race, time) {
  const left = callLeft(race);
  if (left === null) return 0;
  const s = `Si chiude tra ${left} s`, w = Math.ceil(art.measure(s.replace(/\d/g, '0'), { font: 'small' })) + 12, on = left <= HURRY && Math.floor(time * 4) % 2;
  chip(ctx, x - w - 1, y - 1, w + 2, 15, INK, 2); chip(ctx, x - w, y, w, 13, on ? C.yellow : C.red, 2);
  art.text(ctx, s, x - 6, y + 3, small(on ? INK : C.white, 'right'));
  return 17;
}

/** A chi è fermo da troppo: muoversi basta a restare in gara. */
export function drawAway(ctx, art, L, kart, time) {
  const left = awayLeft(kart);
  if (!left) return;
  drawLettering(ctx, 'RIPARTI!', L.w / 2, L.title.y, { h: L.title.h, paint: Math.floor(time * 3) % 2 ? 'red' : 'gold', border: L.compact ? 1 : 2, depth: 2, align: 'center' });
  const s = `Ancora fermo ${left} s e sei fuori`, w = Math.ceil(art.measure(s, { font: 'small' })) + 16, y = L.title.y + L.title.h + 7;
  chip(ctx, Math.round((L.w - w) / 2), y, w, 15, INK, 3); art.text(ctx, s, L.w / 2, y + 4, small(C.cream, 'center'));
}
