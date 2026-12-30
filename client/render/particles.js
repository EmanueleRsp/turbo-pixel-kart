// Particelle con pool fisso, simulate nel mondo una volta sola e disegnate in ogni vista.
/** Dodici Leggendarie insieme ne tengono accese circa cinquecento: il resto serve a scintille, spruzzi e scoppi. */
export const POOL = 1000;
export const DOT = 0, SPRITE = 1, GLOW = 2;

export function createParticles() {
  const all = Array.from({ length: POOL }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, life: 0, max: 1, by: -1, kind: DOT, color: 0, color2: 0, size: 1, grow: 0, frames: null, bounce: 0, f: 0, r: 0 }));
  let next = 0, live = 0;
  const parts = {
    all,
    /** Di quale kart invisibile sono le prossime particelle (−1: di nessuno): chi non lo vede non vede nemmeno queste. */
    by: -1,
    get live() { return live; },
    /** Accende la prossima particella; a pool pieno ricicla la più vecchia. */
    spawn(o) {
      const p = all[next];
      next = (next + 1) % POOL;
      p.on = true; p.by = parts.by;
      p.x = o.x; p.y = o.y; p.z = o.z || 0; p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0;
      p.g = o.g ?? 0; p.drag = o.drag || 0; p.life = p.max = o.life || 0.4;
      p.kind = o.kind || DOT; p.color = o.color || 0xffffffff; p.color2 = o.color2 || 0; p.size = o.size || 1; p.grow = o.grow || 0;
      p.frames = o.frames || null; p.bounce = o.bounce || 0;
      if (p.kind === SPRITE && !p.frames?.length) p.on = false;
      return p;
    },
    update(dt) {
      live = 0;
      for (const p of all) {
        if (!p.on) continue;
        p.life -= dt;
        if (p.life <= 0) { p.on = false; continue; }
        live++;
        p.vz -= p.g * dt;
        if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.z < 0 && p.g > 0) { if (p.bounce) { p.z = 0; p.vz = -p.vz * p.bounce; p.vx *= 0.7; p.vy *= 0.7; } else p.on = false; }
      }
    },
    clear() { for (const p of all) p.on = false; },
  };
  return parts;
}
