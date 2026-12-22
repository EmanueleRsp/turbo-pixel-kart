// Volume e lato di un suono rispetto al giocatore locale più vicino. Puro, provabile in Node.
export const HEAR_DIST = 1100;   // oltre non si sente
const NEAR = 190;                // fin qui il suono è quasi pieno

/** listeners: kart locali {x,y,ang}. → {vol 0..1, pan -1..1, dist} */
export function spatial(x, y, listeners) {
  let best = null, bd = Infinity;
  for (const l of listeners) {
    const d = Math.hypot(x - l.x, y - l.y);
    if (d < bd) { bd = d; best = l; }
  }
  if (!best) return { vol: 0.5, pan: 0, dist: 0 };     // nessun ascoltatore: spettatore
  if (bd >= HEAR_DIST) return { vol: 0, pan: 0, dist: bd };
  const fade = 1 - bd / HEAR_DIST;
  const vol = (fade * fade) / (1 + (bd / NEAR) ** 2 * 0.25);
  const side = -Math.sin(best.ang) * (x - best.x) + Math.cos(best.ang) * (y - best.y);
  // In due sullo stesso schermo il lato vale per uno solo dei due: si attenua.
  const width = listeners.length > 1 ? 0.35 : 0.85;
  return { vol, pan: (Math.max(-1, Math.min(1, side / 320)) * width * Math.min(1, bd / 60)), dist: bd };
}
