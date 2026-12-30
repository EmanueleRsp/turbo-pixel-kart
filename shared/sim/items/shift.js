// Gli oggetti in pista quando la pista cambia: chi segue il percorso lo riprende, chi resta in un muro o nel vuoto sparisce.
import { kill } from './spawn.js';
import { hasPath, isHole, nearestSeg, surfOf, wallAt } from './world.js';

const ALOFT = new Set(['corona', 'esplosione', 'boomerang']);

export function shiftEntities(race, old, now) {
  if (!hasPath(now)) return;
  for (const e of race.entities) {
    if (e.dead) continue;
    if (e.seg !== undefined) e.seg = nearestSeg(now, e.x, e.y);
    if (e.type === 'corona' && e.p !== undefined) {
      // Vola attorno alla strada con uno scarto che si riassorbe: cambia solo il punto a cui è appesa.
      const p = nearestSeg(now, e.x, e.y);
      if (e.state === 'volo') { e.p = p; e.ox = e.x - now.path[p].x; e.oy = e.y - now.path[p].y; }
    }
    if (ALOFT.has(e.type)) continue;
    if (wallAt(now, e.x, e.y) || (isHole(surfOf(now, e.x, e.y)) && !isHole(surfOf(old, e.x, e.y)))) kill(race, e);
  }
  if (race.entities.some((e) => e.dead)) race.entities = race.entities.filter((e) => !e.dead);
}
