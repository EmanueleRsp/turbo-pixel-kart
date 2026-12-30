// I tempi di una reliquia da battere: in gara solo il prossimo, sotto al cronometro; nella presentazione tutti e tre. Una clessidra e un tempo, senza frasi.
import { TICK } from '/shared/constants.js';
import { C, chip } from './kit.js';
import { prizeIcon, GRADE_COLORS } from './prize-icons.js';

const small = { shadow: null, font: 'small' }, PANEL = 'rgba(21,15,43,.86)';
/** Tick → «1:16,5»: i tempi delle reliquie vanno di mezzo secondo in mezzo secondo. */
export function goalTime(ticks) {
  const tenths = Math.round((ticks * 10) / TICK), s = Math.floor(tenths / 10);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')},${tenths % 10}`;
}

/** `goal`: {grade, ticks} o null; `ticks`: il cronometro. Con l'angolo in alto a destra in (right, y); passato quel tempo si spegne. Ritorna lo spazio occupato. */
export function drawGoal(ctx, art, right, y, goal, ticks) {
  if (!goal) return 0;
  const on = ticks <= goal.ticks, s = goalTime(goal.ticks), w = Math.ceil(art.measure(s, small)) + 22;
  chip(ctx, right - w, y, w, 15, PANEL, 2);
  prizeIcon(ctx, 'reliquia', right - w + 4, y + 3, { color: GRADE_COLORS[goal.grade], on });
  art.text(ctx, s, right - 4, y + 4, { ...small, color: on ? C.cream : '#7a6ba6', align: 'right' });
  return 18;
}

/** I tre tempi in fila da `x`, su un fondo alto 20: [{grade, ticks}] dal più facile. */
export function drawGoals(ctx, art, x, y, goals) {
  const step = Math.max(...goals.map((g) => Math.ceil(art.measure(goalTime(g.ticks), small)))) + 24;
  chip(ctx, x, y, step * goals.length + 6, 20, C.ink, 3);
  goals.forEach((g, i) => {
    prizeIcon(ctx, 'reliquia', x + 9 + i * step, y + 5, { color: GRADE_COLORS[g.grade] });
    art.text(ctx, goalTime(g.ticks), x + 22 + i * step, y + 6, { ...small, color: C.cream });
  });
}
