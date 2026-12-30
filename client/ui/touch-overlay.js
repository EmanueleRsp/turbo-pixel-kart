// I comandi a tocco disegnati sul foglio sopra al gioco: leggeri finché non li si preme.
import { C } from './kit.js';

function ring(ctx, cx, cy, r, color, fill, alpha) {
  cx = Math.round(cx); cy = Math.round(cy); r = Math.round(r);
  ctx.globalAlpha = alpha;
  for (let y = -r; y <= r; y++) {
    const hw = Math.round(Math.sqrt(r * r - y * y)), inner = Math.abs(y) < r - 1 ? Math.round(Math.sqrt((r - 2) ** 2 - y * y) || 0) : 0;
    ctx.fillStyle = color; ctx.fillRect(cx - hw, cy + y, hw - inner, 1); ctx.fillRect(cx + inner, cy + y, hw - inner, 1);
    if (inner) { ctx.fillStyle = fill; ctx.fillRect(cx - inner, cy + y, inner * 2, 1); }
  }
  ctx.globalAlpha = 1;
}

/** Microfono in pixel: un ovale con l'asta sotto. */
function micIcon(ctx, x, y, color) {
  ctx.fillStyle = color;
  // capsula (ovale 5×7)
  for (const [dy, w] of [[-4, 3], [-3, 5], [-2, 5], [-1, 5], [0, 5], [1, 3]]) ctx.fillRect(x - (w >> 1), y + dy, w, 1);
  // asta e base
  ctx.fillRect(x, y + 2, 1, 3);
  ctx.fillRect(x - 2, y + 5, 5, 1);
}

/**
 * I comandi di `spots` (da `touchLayout`). `held(id)`: è premuto? `steer`: il dito sullo sterzo, {x0, y0, value} o null.
 * `label(id)`: una scritta al posto delle solite, anche sullo sterzo. `icon`: l'oggetto in mano, null a mani vuote; `aim`: 1 se si sta lanciando avanti, -1 indietro.
 * `micState`: 'acceso' | 'spento' | 'chiedo' | null; se presente il pulsante mic si disegna. Lo usa anche il manuale, dentro a un telefono finto.
 */
export function drawControls(ctx, art, spots, { held = () => false, steer = null, icon, aim = 0, label = null, micState = null } = {}) {
  for (const b of spots.buttons) {
    const on = held(b.id), x = Math.round(b.x), y = Math.round(b.y);
    if (label) { ring(ctx, x, y, Math.max(7, b.r), C.cream, C.plum, 0.9); art.text(ctx, label(b.id), x, y - 4, { color: C.white, shadow: null, align: 'center', font: 'small' }); continue; }
    if (b.id === 'pause') {
      ring(ctx, x, y, Math.min(9, b.r), C.cream, C.ink, 0.6);
      ctx.fillStyle = C.cream; ctx.fillRect(x - 3, y - 3, 2, 7); ctx.fillRect(x + 2, y - 3, 2, 7);
      continue;
    }
    if (b.id === 'mic') {
      const live = micState === 'acceso', r = Math.min(9, b.r);
      ring(ctx, x, y, r, live ? C.green : C.cream, C.ink, live ? 0.75 : 0.6);
      micIcon(ctx, x, y, live ? C.white : C.cream);
      // Microfono spento: una riga diagonale sopra
      if (micState === 'spento') { ctx.fillStyle = C.red; for (let i = -3; i <= 3; i++) ctx.fillRect(x + i, y + i, 2, 1); }
      continue;
    }
    // OGG mostra che cosa si ha in mano; a mani vuote è spento, e mentre si trascina dice da che parte parte.
    if (b.id === 'item' && icon !== undefined) {
      ring(ctx, x, y, b.r, on ? C.yellow : icon ? C.cream : C.grey, on ? C.amber : C.ink, on ? 0.75 : icon ? 0.55 : 0.3);
      if (icon) ctx.drawImage(icon, x - (icon.width >> 1), y - (icon.height >> 1));
      else art.text(ctx, b.label, x, y - 4, { color: on ? C.white : C.sand, shadow: C.ink, align: 'center', font: 'small' });
      for (let i = 0; aim && i < 7; i++) { ctx.fillStyle = C.yellow; ctx.fillRect(x - i, y - aim * Math.round(b.r + 12 - i), i * 2 + 1, 1); }
      continue;
    }
    ring(ctx, x, y, b.r, on ? C.yellow : C.cream, on ? C.amber : C.ink, on ? 0.75 : 0.42);
    art.text(ctx, b.label, x, y - 4, { color: C.cream, shadow: C.ink, align: 'center', font: 'small' });
  }
  const { r } = spots.steer, hub = r * 0.4;
  if (steer) {
    ring(ctx, steer.x0, steer.y0, r, C.cream, C.ink, 0.35);
    ring(ctx, steer.x0 + steer.value * r, steer.y0, hub, C.yellow, C.amber, 0.8);
  } else {
    ring(ctx, spots.steer.x, spots.steer.y, r, C.cream, label ? C.plum : C.ink, label ? 0.9 : 0.28);
    art.text(ctx, label ? label('steer') : '←  →', Math.round(spots.steer.x), Math.round(spots.steer.y) - 4, { color: C.cream, shadow: C.ink, align: 'center', font: 'small' });
  }
}

/** Chi li disegna in gara. Le schermate chiedono `draw()` a ogni fotogramma in cui servono; a fine giro `settle()` pulisce il foglio se nessuno li ha chiesti. */
export function createTouchView({ art, input, stage }) {
  let asked = false, shown = false, ctx = null;
  return {
    /** `kart`: il kart di chi gioca, per mostrare l'oggetto dentro al pulsante OGG. `voice`: app.voice o null, per il pulsante del microfono. */
    draw(kart, voice) {
      const { touch } = input, finger = [...touch.fingers.values()].find((f) => f.kind === 'steer');
      const slot = kart?.items?.[0], full = slot && !(kart.roulette?.[0] > 0), size = touch.spots.buttons.find((b) => b.id === 'item').r > 24 ? 32 : 24;
      ctx = stage.sheet(); asked = shown = true;
      drawControls(ctx, art, touch.spots, { held: (id) => touch.held(id), steer: finger ? { x0: finger.x0, y0: finger.y0, value: touch.steer } : touch.motion.tilting ? { x0: touch.spots.steer.x, y0: touch.spots.steer.y, value: touch.steer } : undefined, icon: full ? art.icon(slot.id, size) : null, aim: touch.aiming, micState: voice?.on ? voice.mic : null });
    },
    /** Dopo `draw`: accende un comando, per indicarlo. `id`: un pulsante, o 'steer'. */
    mark(id, beat) {
      if (!asked) return;
      const { spots } = input.touch, b = spots.buttons.find((o) => o.id === id) ?? spots.steer;
      ctx.strokeStyle = beat ? C.yellow : C.cream; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(Math.round(b.x) + 0.5, Math.round(b.y) + 0.5, b.r + (beat ? 5 : 3), 0, Math.PI * 2); ctx.stroke();
    },
    /** `hidden`: qualcosa sta coprendo il gioco, e deve coprire anche loro. */
    settle(hidden = false) {
      if (shown && (hidden || !asked)) { stage.sheet(); shown = false; }
      asked = false;
    },
  };
}
