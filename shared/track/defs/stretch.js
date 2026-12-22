// Ingrandisce una definizione attorno al centro del mondo: la strada si allunga, larghezza, salti, muri e oggetti restano uguali.
import { WORLD } from '../../constants.js';

const C = WORLD / 2;

export function stretch(def, f) {
  if (f === 1) return def;
  const at = (v) => C + (v - C) * f;
  const pt = (p) => (Array.isArray(p) ? [at(p[0]), at(p[1]), ...p.slice(2)] : p?.x !== undefined ? { ...p, x: at(p.x), y: at(p.y) } : p);
  const pts = (list) => list.map(pt);
  const each = (list, fn) => (list ?? []).map(fn);
  return {
    ...def,
    points: pts(def.points),
    terrain: each(def.terrain, (t) => ({
      ...t, ...(t.poly && { poly: pts(t.poly) }), ...(t.river && { river: pts(t.river) }), ...(t.circle && { circle: [at(t.circle[0]), at(t.circle[1]), t.circle[2] * f] }),
    })),
    walls: each(def.walls, (w) => (w.pts ? { ...w, pts: pts(w.pts) } : w)),
    streets: each(def.streets, (q) => ({ ...q, pts: pts(q.pts) })),
    shortcuts: each(def.shortcuts, (c) => ({ ...c, pts: pts(c.pts) })),
    pads: each(def.pads, pt), ramps: each(def.ramps, pt),
    coins: each(def.coins, (c) => (c.at ? { ...c, at: pts(c.at) } : c)),
    scenery: each(def.scenery, (o) => ({ ...o, at: pt(o.at) })),
    hazards: each(def.hazards, (h) => ({ ...pt(h), ...(h.pts && { pts: pts(h.pts) }), ...(h.a && { a: pt(h.a), b: pt(h.b) }) })),
  };
}
