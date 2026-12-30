// Effetti dei rivali: id → { cue(t, k, e), move(t, k, e), hit(t, k, e), live(t, k, dt) } ed entities: tipo → (t, e, dt).
// Gli effetti sono per genere di mossa; quale spetta a un rivale lo dice il suo `fx` in RIVALS.
// `t` sono gli attrezzi di effects.js (parts, puff, burst, ring, glow, kick…). Tutto facoltativo.
import { pack } from './color.js';
import { RIVALS } from '/shared/constants.js';

const ahead = (k, f, r = 0) => [k.x + Math.cos(k.ang) * f - Math.sin(k.ang) * r, k.y + Math.sin(k.ang) * f + Math.cos(k.ang) * r];
const often = (dt, n) => Math.random() < dt * n;
const SKY = pack(150, 226, 255), HONK = [pack(255, 255, 255), pack(255, 214, 72), pack(255, 140, 60)];

const FX = {
  clacson: {
    move(t, k, e) {
      if (e.move === 'front') { for (let j = 0; j < 3; j++) t.ring(k.x, k.y, 8 + j * 9, 32, HONK[j], 230 + j * 60, 3, k); t.kickNear(k.x, k.y, 7, 420); } else for (let i = 0; i < 8; i++) t.puff('polvere', ...ahead(k, -16, t.rnd(-12, 12)), 3, { vz: 20, life: 0.5, size: 1.1, grow: 1.4 });
    },
    live(t, k, dt) {
      const d = k.duel;
      if (d.cueT > 0 && often(dt, 9)) t.puff('nota', ...ahead(k, 6, t.rnd(-14, 14)), k.z + 34, { vx: k.vx * 0.9, vy: k.vy * 0.9, vz: 30, life: 0.5, size: 0.9 });
      if (d.move === 'back' && d.runT > 0 && often(dt, 40)) t.puff('polvere', ...ahead(k, -18, t.rnd(-12, 12)), 2, { vz: 14, life: 0.4, size: 0.9, grow: 1.4 });
    },
  },
  fuoco: {
    move(t, k, e) { if (e.move === 'front') t.burst(...ahead(k, -20), 4, 16, { color: t.FIRE, v1: 110, life: 0.5, size: 2.4 }); },
    live(t, k, dt) {
      const d = k.duel;
      // Il naso fuma mentre prende fiato; a corto di fiato lo sbuffo diventa grigio e lento.
      if (d.cueT > 0 && often(dt, 34)) { const p = ahead(k, 16, t.rnd(-6, 6)); t.puff('fumo', p[0], p[1], k.z + 26, { vx: k.vx, vy: k.vy, vz: 34, life: 0.5, size: 0.75, grow: 1.5 }); if (Math.random() < 0.6) t.parts.spawn({ x: p[0], y: p[1], z: k.z + 24, vx: k.vx, vy: k.vy, vz: t.rnd(20, 70), life: 0.35, color: t.pick(t.FIRE), size: 2 }); }
      if (d.move === 'back' && d.runT > 0 && often(dt, 50)) t.parts.spawn({ x: ahead(k, 22)[0], y: ahead(k, 22)[1], z: k.z + 14, vx: k.vx * 1.2 + t.rnd(-40, 40), vy: k.vy * 1.2 + t.rnd(-40, 40), vz: t.rnd(0, 50), life: 0.3, color: t.pick(t.FIRE), size: 2.6 });
      if (d.weakT > 0 && often(dt, 7)) t.puff('fumo', ...ahead(k, 12), k.z + 24, { vx: k.vx * 0.8, vy: k.vy * 0.8, vz: 10, life: 0.8, size: 0.6, grow: 1.3 });
    },
  },
  acqua: {
    move(t, k, e) { if (e.move === 'front') for (let i = 0; i < 7; i++) t.puff('inchiostro', ...ahead(k, t.rnd(-30, 0), t.rnd(-18, 18)), k.z + t.rnd(12, 34), { vx: k.vx * 0.6, vy: k.vy * 0.6, vz: 10, life: 0.6, size: 1 }); },
    hit(t, k) { t.burst(k.x, k.y, 14, 16, { color: [SKY, t.WHITE], v1: 110, life: 0.5, size: 2 }); },
    live(t, k, dt) {
      const d = k.duel;
      if (d.cueT > 0 && often(dt, 26)) t.parts.spawn({ x: k.x + t.rnd(-16, 16), y: k.y + t.rnd(-16, 16), z: k.z + t.rnd(20, 40), vx: k.vx * 0.95, vy: k.vy * 0.95, vz: t.rnd(30, 70), life: 0.6, color: Math.random() < 0.4 ? t.WHITE : SKY, size: t.rnd(1.6, 3.2) });
    },
  },
  stazza: {
    move(t, k) { if (!(k.duel.size > 1)) return; t.ring(k.x, k.y, 6, 30, t.WHITE, 190, 3, k); t.kickNear(k.x, k.y, 8, 420); },
    hit(t, k) { t.burst(k.x, k.y, 10, 14, { color: [t.WHITE, t.GOLD], v1: 140, life: 0.4, size: 2.2 }); },
    live(t, k, dt) {
      const d = k.duel;
      if (d.cueT > 0 && often(dt, 26)) { const a = Math.random() * Math.PI * 2; t.parts.spawn({ x: k.x + Math.cos(a) * 44, y: k.y + Math.sin(a) * 44, z: k.z + t.rnd(8, 30), vx: k.vx - Math.cos(a) * 130, vy: k.vy - Math.sin(a) * 130, life: 0.32, color: t.WHITE, size: 1.8 }); }
      if (d.weakT > 0 && often(dt, 16)) t.puff('vento', ...ahead(k, -14, t.rnd(-10, 10)), k.z + 14, { vz: 16, life: 0.4, size: 0.9 });
    },
  },
};

export const RIVAL_FX = Object.freeze({
  ...Object.fromEntries(RIVALS.map((r) => [r.id, FX[r.fx]])),
  entities: {
    scia(t, e, dt) { if (often(dt, 9)) t.parts.spawn({ x: e.x + t.rnd(-9, 9), y: e.y + t.rnd(-9, 9), z: 8, vz: t.rnd(24, 60), life: 0.4, color: t.pick(t.FIRE), size: 1.8 }); },
    bolla(t, e, dt) { if (often(dt, 3)) t.parts.spawn({ x: e.x + t.rnd(-9, 9), y: e.y + t.rnd(-9, 9), z: (e.z || 0) + 18, vz: 14, life: 0.4, color: t.WHITE, size: 1.4 }); },
    onda(t, e, dt) {
      if (e.t < 3) t.kickNear(e.x, e.y, 9, 520);
      for (let n = Math.min(12, e.r / 8); n > 0; n--) if (often(dt, 34)) { const a = Math.random() * Math.PI * 2; t.puff('polvere', e.x + Math.cos(a) * e.r, e.y + Math.sin(a) * e.r, 3, { vz: 26, life: 0.35, size: 0.9, grow: 1.3 }); }
    },
  },
});
