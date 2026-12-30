// Il podio che si vede a fine coppa e a fine serata, da soli e in LAN: tre gradini che salgono, i kart che ci atterrano, i coriandoli.
import { C, W, H, ride, rect, chip, checker, ease, drawKart, shadowBlob, RANK_COLORS } from './kit.js';

// Spostamenti dal centro.
const STEPS = [{ x: 0, h: 60, w: 92, at: 1.6 }, { x: -98, h: 44, w: 92, at: 1.0 }, { x: 98, h: 30, w: 92, at: 0.5 }];
const PAPER = [C.red, C.yellow, C.teal, C.pink, C.blue, C.green];
export const FLOOR = 214;
/** Da qui in poi i tre sono tutti al loro posto. */
export const PODIUM_DONE = 2.6;

export function createPodiumShow({ art, audio }) {
  let top = [], bits = [], fanfare = false, joy = false;
  const spray = (n) => { for (let i = 0; i < n; i++) bits.push({ x: Math.random() * W, y: -10 - Math.random() * 120, vx: (Math.random() - 0.5) * 20, vy: 34 + Math.random() * 46, p: Math.random() * 6, n: (Math.random() * 24) | 0 }); };

  return {
    /** `drivers`: i primi in ordine {name, char, body, color, bot, ...aspetto}; `happy`: qualcuno di questo schermo ha da festeggiare. */
    enter(drivers, happy) { top = drivers.slice(0, 3).map((d) => ({ d, set: ride(art, d, d.color) })); bits = []; fanfare = false; joy = happy; },
    update(dt, t) {
      if (!fanfare && t > 1.9) { fanfare = true; audio.jingle(joy ? 'vittoria' : 'piazzamento'); spray(joy ? 130 : 50); }
      if (joy && t > 3 && bits.length < 130 && Math.random() < dt * 40) spray(1);
      for (const b of bits) { b.x += (b.vx + Math.sin(t * 3 + b.p) * 18) * dt; b.y += b.vy * dt; }
      bits = bits.filter((b) => b.y < H + 4);
    },
    /** `tint(d)`: colore della targhetta di una persona. */
    draw(ctx, t, mid, tint) {
      rect(ctx, mid - 158, FLOOR, 316, 8, C.ink); checker(ctx, mid - 156, FLOOR, 312, 6, 6, C.ink, C.cream);
      STEPS.forEach((step, i) => {
        if (!top[i]) return;
        const { d, set } = top[i], sx = mid + step.x, up = ease.back((t - step.at) / 0.4), h = Math.round(step.h * Math.max(0, up)), y = FLOOR - h, x = sx - step.w / 2;
        if (h <= 0) return;
        rect(ctx, x - 1, y - 1, step.w + 2, h + 1, C.ink);
        rect(ctx, x, y, step.w, h, C.plum); rect(ctx, x + step.w - 5, y, 5, h, C.night);
        // Il piano del gradino si vede dall'alto: i kart ci poggiano sopra con tutte e quattro le ruote.
        for (let r = 0; r < 20; r++) { const cut = Math.max(0, Math.round((14 - r) * 0.7)); rect(ctx, x + cut - 1, y - 12 + r, step.w - cut * 2 + 2, 1, C.ink); rect(ctx, x + cut, y - 12 + r, step.w - cut * 2, 1, r === 0 ? C.cream : RANK_COLORS[i]); }
        if (h > 26) art.text(ctx, String(i + 1), sx, y + 13, { color: RANK_COLORS[i], shadow: C.ink, align: 'center', font: 'big' });
        const land = (t - step.at - 0.35) / 0.35;
        if (land <= 0) return;
        const hop = land < 1 ? (1 - land) * -90 : i === 0 && fanfare ? -Math.abs(Math.sin(t * 5)) * 7 : 0;
        shadowBlob(ctx, sx, y - 2, 60);
        drawKart(ctx, art, set, i === 0 ? t * 5 : 14 + i * 3 + Math.sin(t * 2 + i) * 1.4, sx, y - 4 + hop);
        if (land <= 1) return;
        const w = Math.ceil(art.measure(d.name, { font: 'small' })) + 10;
        chip(ctx, sx - w / 2, FLOOR + 9, w, 13, d.bot ? C.ink : tint(d), 2);
        art.text(ctx, d.name, sx, FLOOR + 12, { color: d.bot ? C.cream : C.ink, shadow: null, align: 'center', font: 'small' });
      });
      // Chi ha vinto festeggia a modo suo, se ha scelto una festa.
      const mine = top[0]?.d.party && art.party?.(top[0].d.party);
      for (const b of bits) {
        if (!mine) { rect(ctx, b.x, b.y, 2, Math.sin(t * 9 + b.p) > 0 ? 3 : 1, PAPER[b.n % 6]); continue; }
        if (b.n % 2) continue;   // i pezzi disegnati sono grandi: ne bastano la metà
        const list = mine[(b.n >> 1) % mine.length]; ctx.drawImage(art.toCanvas(list[Math.floor(t * 9 + b.p) % list.length]), Math.round(b.x), Math.round(b.y));
      }
    },
  };
}
