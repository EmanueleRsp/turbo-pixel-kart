// Quarto riquadro nelle gare in tre: mappa grande e classifica completa.
import { BATTLE } from '/shared/constants.js';
import { C, chip, rect, checker, RANK_COLORS } from '../kit.js';
import { drawMinimap } from './minimap.js';
import { colorOf } from './layout.js';
import { INK } from './lettering.js';
import { teamMark } from './teams.js';
import { seenByAll } from '../../game/veil.js';

const small = (color, align = 'left') => ({ color, shadow: null, align, font: 'small' });

export function drawOverview(ctx, art, map, area, frame, order, locals, colors, race, time, signal, cut = []) {
  const { w, h } = area, battle = race.config.mode === 'battle';
  rect(ctx, 0, 0, w, h, C.night);
  checker(ctx, 0, 0, w, h, 8, '#251b49', null);
  const my = Math.round((h - map.size) / 2) + 1;
  chip(ctx, 5, my - 2, map.size + 4, map.size + 4, INK, 3);
  drawMinimap(ctx, art, map, { map: { x: 7, y: my, size: map.size }, compact: true }, frame, order, locals, -1, time, colors, signal, null, (k) => seenByAll(frame.karts, locals, k));

  const x = map.size + 14, rw = w - x - 5, pitch = Math.min(12, Math.floor((h - 10) / order.length)), y0 = Math.round((h - pitch * order.length) / 2) + 1;
  order.forEach((idx, i) => {
    const k = frame.karts[idx], n = locals.indexOf(idx), y = y0 + i * pitch;
    if (!k) return;
    if (k.out) ctx.globalAlpha = 0.45;
    chip(ctx, x, y, rw, pitch - 1, n >= 0 ? colors[n] : i % 2 ? C.plum : INK, 1);
    const ink = n >= 0 ? INK : C.cream, ty = y + ((pitch - 9) >> 1);
    if (k.team != null) teamMark(ctx, k.team, x + 5, y + ((pitch - 8) >> 1), 7);
    else art.text(ctx, String(i + 1), x + 8, ty, small(n >= 0 ? INK : RANK_COLORS[i] || C.lilac, 'center'));
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, rw - 4, pitch); ctx.clip();
    art.text(ctx, k.name, x + 17, ty, small(ink));
    ctx.restore();
    if (battle && !k.out) for (let b = 0; b < Math.min(BATTLE.balloons, k.balloons); b++) rect(ctx, x + rw - 5 - b * 4, y + (pitch >> 1) - 2, 3, 4, n >= 0 ? INK : k.color || colorOf(k.char));
    else if (k.finished) checker(ctx, x + rw - 9, y + (pitch >> 1) - 3, 6, 6, 2, INK, C.white);
    ctx.globalAlpha = 1;
    if (idx === cut[0] && i) rect(ctx, x - 3, y - 1, rw + 4, 1, C.red);
  });
}
