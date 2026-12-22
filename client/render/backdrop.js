// Fondale: cielo e strati in parallasse, ancorati alla riga dell'orizzonte.
import { TAU } from '/shared/math.js';

/** `cam.turn` è l'angolo accumulato senza riavvolgimento: così nessuno strato salta al giro completo. */
export function drawBackdrop(target, view, cam, bd, time) {
  const { px, stride } = target, { sky, layers } = bd;
  const hor = Math.min(view.y + view.h, Math.floor(view.y + cam.hy) + 1), W = view.w;
  const strip = (img, offset, y0, y1, bottom, fillTop) => {
    const shift = ((Math.floor(offset) % img.w) + img.w) % img.w;
    for (let y = y0; y < y1; y++) {
      let v = img.h - (bottom - y);
      if (v < 0) { if (!fillTop) continue; v = 0; }
      if (v >= img.h) { if (!fillTop) continue; v = img.h - 1; }
      const src = v * img.w, dst = y * stride + view.x;
      for (let x = 0, u = shift; x < W; x++) {
        const c = img.px[src + u];
        if (c) px[dst + x] = c;
        if (++u === img.w) u = 0;
      }
    }
  };
  const turn = cam.turn / TAU;
  strip(sky, turn * sky.w * (sky.parallax ?? 1) + (sky.drift || 0) * time, view.y, hor, hor, true);
  for (const l of layers) strip(l, turn * l.w * (l.parallax ?? 1) + (l.drift || 0) * time, view.y, hor, hor + (l.y ?? -l.h) + l.h, false);
}
