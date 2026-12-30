// Esito di una reliquia: il tempo col cronometro fermato dalle casse, quante se ne sono rotte e i tre gradi col tempo da battere.
import { RELIC, TICK } from '/shared/constants.js';
import { fmtTime } from '../game/format.js';
import { C, W, board, rect, ease } from './kit.js';
import { prizeIcon, GRADE_COLORS } from './prize-icons.js';

const small = { shadow: null, font: 'small' };
/** `data.grades`: [{name, ticks, on, mine}] dal più facile. Un grado già tuo resta acceso anche dopo un tempo peggiore. */
export function drawRelicCard(ctx, art, data, t) {
  const row = data.outcome.rows.find((r) => r.seat === 0), { broken, all, ticks } = row.crates, of = data.session.track.crates.length, x = 110, w = 260, y = Math.round(34 - (1 - ease.out(t / 0.3)) * 180);
  board(ctx, x, y, w, 158, { accent: '#6ac8ff', alpha: 0.95 });
  art.text(ctx, 'Tempo della reliquia', W / 2, y + 10, { ...small, color: C.lilac, align: 'center' });
  art.text(ctx, fmtTime(ticks), W / 2, y + 25, { color: C.white, shadow: C.plum, align: 'center', font: 'big', scale: 2 });
  art.text(ctx, all ? `Tutte le ${of} casse: ${RELIC.allBonus / TICK} secondi in meno!` : `Casse rotte: ${broken} su ${of}. Con tutte, ${RELIC.allBonus / TICK} s in meno`, W / 2, y + 60, { ...small, color: all ? C.green : C.sand, align: 'center' });
  data.grades.forEach((g, i) => {
    const ly = y + 80 + i * 24, lit = g.on || g.mine;
    rect(ctx, x + 16, ly + 19, w - 32, 1, C.violet);
    prizeIcon(ctx, 'reliquia', x + 24, ly + 4, { color: GRADE_COLORS[i + 1], on: lit });
    art.text(ctx, g.name[0].toUpperCase() + g.name.slice(1), x + 44, ly + 4, { ...small, color: lit ? C.white : C.lilac });
    art.text(ctx, g.on ? 'Preso' : g.mine ? 'Già tuo' : `${((ticks - g.ticks) / TICK).toFixed(2).replace('.', ',')} s di troppo`, x + 143, ly + 4, { ...small, color: g.on ? C.green : g.mine ? C.yellow : C.pink, align: 'center' });
    art.text(ctx, fmtTime(g.ticks), x + w - 22, ly + 4, { ...small, color: lit ? C.white : C.lilac, align: 'right' });
  });
}
