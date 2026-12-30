// Caricamento: prepara la grafica un pezzo per volta così la barra si muove davvero.
import { C, W, H, rect, chip, kerb, checker } from './kit.js';
import { CHARACTERS, FREE_KARTS, CUPS, ITEM_IDS } from '/shared/constants.js';

export function createBoot(app) {
  const { art, save } = app;
  const steps = [
    () => art.logo(),
    ...CHARACTERS.map((c) => () => { art.portrait(c.id, 32); art.portrait(c.id, 16); }),
    ...FREE_KARTS.map((k) => () => art.kart(save.profile.picks[0].char, k.id)),
    ...CUPS.map((c) => () => art.cup(c.id)),
    () => ITEM_IDS.forEach((id) => art.icon(id, 24)),
  ];
  let i = 0, t = 0, shown = 0;
  return {
    enter() {},
    update(dt) {
      t += dt;
      const t0 = performance.now();
      // Riempie il fotogramma senza bloccarlo: qualche passo leggero o uno pesante.
      while (i < steps.length && performance.now() - t0 < 12) {
        try { steps[i](); } catch (e) { console.error('Preparazione della grafica:', e); }
        i++;
      }
      shown += (i / steps.length - shown) * Math.min(1, dt * 14);
      if (i >= steps.length && t > 0.5 && shown > 0.985) app.go('title');
    },
    draw(ctx) {
      rect(ctx, 0, 0, W, H, C.ink);
      const x = 120, y = 150, w = 240, fill = Math.round(w * Math.min(1, shown + 0.015));
      art.text(ctx, 'Caricamento…', W / 2, 118, { color: C.cream, shadow: null, align: 'center', font: 'big' });
      chip(ctx, x - 3, y - 3, w + 6, 18, C.violet, 3); chip(ctx, x - 1, y - 1, w + 2, 14, C.ink, 2);
      if (fill > 0) kerb(ctx, x, y, fill, 12, t * 40, C.orange, C.yellow);
      checker(ctx, x + w + 8, y - 4, 16, 20, 4, C.ink, C.cream);
    },
  };
}
