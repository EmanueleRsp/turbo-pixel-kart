import { C } from './kit.js';
import { TOUCH_BUTTONS } from '../game/touch.js';

function ring(ctx, cx, cy, r, color, fill, alpha) {
  ctx.globalAlpha = alpha;
  for (let y = -r; y <= r; y++) {
    const hw = Math.round(Math.sqrt(r * r - y * y)), inner = Math.abs(y) < r - 1 ? Math.round(Math.sqrt((r - 2) ** 2 - y * y) || 0) : 0;
    ctx.fillStyle = color; ctx.fillRect(cx - hw, cy + y, hw - inner, 1); ctx.fillRect(cx + inner, cy + y, hw - inner, 1);
    if (inner) { ctx.fillStyle = fill; ctx.fillRect(cx - inner, cy + y, inner * 2, 1); }
  }
  ctx.globalAlpha = 1;
}

/** Comandi a tocco sopra la gara: leggeri finché non li si preme. */
export function drawTouch(ctx, art, touch) {
  for (const b of TOUCH_BUTTONS) {
    const on = touch.held(b.id);
    if (b.id === 'pause') {
      ring(ctx, b.x, b.y, 9, C.cream, C.ink, 0.6);
      ctx.fillStyle = C.cream; ctx.fillRect(b.x - 3, b.y - 3, 2, 7); ctx.fillRect(b.x + 2, b.y - 3, 2, 7);
      continue;
    }
    ring(ctx, b.x, b.y, b.r, on ? C.yellow : C.cream, on ? C.amber : C.ink, on ? 0.75 : 0.42);
    if (b.r > 15) art.text(ctx, b.label, b.x, b.y - 4, { color: C.cream, shadow: C.ink, align: 'center', font: 'small' });
    else art.text(ctx, '↓', b.x, b.y - 4, { color: C.cream, shadow: C.ink, align: 'center', font: 'small' });
  }
  const steer = [...touch.fingers.values()].find((f) => f.kind === 'steer');
  if (steer) {
    ring(ctx, Math.round(steer.x0), Math.round(steer.y0), 30, C.cream, C.ink, 0.35);
    ring(ctx, Math.round(steer.x0 + touch.steer * 30), Math.round(steer.y0), 12, C.yellow, C.amber, 0.8);
  } else {
    ring(ctx, 92, 178, 30, C.cream, C.ink, 0.28);
    art.text(ctx, '←  →', 92, 174, { color: C.cream, shadow: C.ink, align: 'center', font: 'small' });
  }
}
