// Coda dei cartelloni di una vista: si raccolgono, si ordinano dal fondo e si disegnano.
import { haloOf } from './aura.js';
import { blit, blitAura, blitRot } from './blit.js';
import { fogLevel } from './ground.js';
import { FOG_LEVELS } from './palette.js';

/** Quanti pixel su 16 togliere a chi sta per attraversare la telecamera: sfuma invece di riempire lo schermo e sparire. */
export const nearFade = (f, from = 48) => (f >= from ? 0 : Math.min(16, Math.ceil(((from - f) / (from - 18)) * 16)));

export function createQueue() {
  const pool = [], order = [];
  let n = 0, cam = null, view = null, tgt = null, fog = null, fogColor = 0, maxFog = 256, cs = 1, sn = 0, mx = 0, my = 0;
  const opt = { fog: 0, fogColor: 0, fx: 0, color: 0, amount: 256, time: 0, flip: false, below: 0, bias: 1, fade: 0, glass: false };
  const FADE_IN = 0.12;       // ultima parte della portata in cui un cartellone affiora a retino invece di comparire di colpo

  const q = {
    begin(target, v, c, f, pal, time) {
      n = 0; order.length = 0; tgt = target; view = v; cam = c; fog = f; fogColor = pal.fog; maxFog = pal.maxFog;
      cs = Math.cos(c.ang); sn = Math.sin(c.ang); mx = v.x + v.w / 2; my = v.y + c.hy; opt.time = time; opt.fogColor = fogColor;
    },
    fwd: (x, y) => (x - cam.x) * cs + (y - cam.y) * sn,
    lat: (x, y) => -(x - cam.x) * sn + (y - cam.y) * cs,
    /** Mette in coda uno sprite ancorato a (x,y,z). Restituisce la voce (da rifinire) o null se fuori vista. */
    add(sp, x, y, z, scale = 1, reach = fog.end) {
      const f = q.fwd(x, y);
      if (f < 14 || f > reach || !sp) return null;
      const k = cam.focal / f, u = (k * scale) / sp.ppu, sx = mx + q.lat(x, y) * k, w = sp.w * u;
      if (sx + w < view.x || sx - w > view.x + view.w) return null;
      const e = pool[n] || (pool[n] = {});
      n++;
      e.d = f; e.sp = sp; e.sx = sx; e.sy = my + (cam.z - z) * k; e.w = w; e.h = sp.h * u; e.fx = 0; e.rot = 0; e.color = 0; e.amount = 256;
      e.flip = false; e.fog = f; e.below = z < -1.5 ? my + (Math.max(6, cam.z) * cam.focal) / f : 0; e.bias = 1; e.fade = Math.max(nearFade(f), 16 - Math.ceil(((reach - f) / (reach * FADE_IN)) * 16)); e.draw = null; e.ref = null; e.aura = null; e.glass = false;
      order.push(e);
      return e;
    },
    /** Voce con disegno proprio (particelle), solo per l'ordinamento. */
    addCustom(f, draw, ref) {
      const e = pool[n] || (pool[n] = {});
      n++;
      e.d = f; e.draw = draw; e.ref = ref;
      order.push(e);
      return e;
    },
    flush() {
      order.sort((a, b) => b.d - a.d);
      for (const e of order) {
        if (e.draw) { e.draw(e.ref, e.d); continue; }
        opt.fog = e.fog < 0 ? 0 : Math.round((fogLevel(e.fog, fog) / (FOG_LEVELS - 1)) * maxFog);
        opt.fx = e.fx; opt.color = e.color; opt.amount = e.amount; opt.flip = e.flip; opt.below = e.below; opt.bias = e.bias; opt.fade = e.fade; opt.glass = e.glass;
        const s = e.sp, ax = s.ax / s.w, ay = s.ay / s.h, iz = 1 / e.d;
        if (e.aura) blitAura(tgt, view, s, haloOf(s), e.aura, e.sx, e.sy, e.w, e.h, e.rot, iz * e.bias, opt);
        if (e.rot) blitRot(tgt, view, s, e.sx, e.sy, e.w, e.h, ax, ay, iz, e.rot, opt);
        else blit(tgt, view, s, e.sx, e.sy, e.w, e.h, ax, ay, iz, opt);
      }
    },
    get count() { return n; },
    /** Tutto ciò che è entrato in coda dalla voce `from` si vede in trasparenza: un kart invisibile con ciò che porta. */
    glass(from) { for (let i = from; i < order.length; i++) { order[i].glass = true; order[i].aura = null; } },
  };
  return q;
}
