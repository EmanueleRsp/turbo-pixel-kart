// Nascita e fine delle entità.
import { LIFE, MAX_ENTITIES, RADIUS } from './tuning.js';

const GROUND = new Set(['buccia', 'moneta', 'cassa', 'ampolla']);
const PROTECTED = new Set(['corona', 'esplosione']);

export function spawn(race, type, props) {
  const live = race.entities.reduce((n, e) => n + (e.dead ? 0 : 1), 0);
  if (live >= MAX_ENTITIES) {
    // Le più vecchie stanno in testa: si sacrifica prima ciò che giace a terra.
    const old = race.entities.find((e) => !e.dead && GROUND.has(e.type))
      || race.entities.find((e) => !e.dead && !PROTECTED.has(e.type));
    if (old) kill(race, old);
  }
  const e = {
    eid: race.nextEid++, type, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ang: 0,
    owner: -1, ttl: LIFE[type], state: '', target: -1, r: RADIUS[type], t: 0, ...props,
  };
  race.entities.push(e);
  return e;
}

/** Segna l'entità come finita; stepItems la toglie dall'elenco a fine tick. */
export function kill(race, e, quiet = false) {
  if (e.dead) return;
  e.dead = true;
  if (!quiet) race.emit('entityGone', { k: -1, etype: e.type, eid: e.eid, x: e.x, y: e.y, z: e.z });
}

/** `spare`: il kart che lo scoppio non tocca, perché la cassa potente può rompersi addosso a chi la tiene dietro di sé. */
export function explode(race, x, y, z, { owner = -1, item, r, pow = false, spare = -1 }) {
  const gold = pow ? { pow } : {};
  spawn(race, 'esplosione', { x, y, z: Math.max(0, z), owner, r, item, mask: spare >= 0 ? 1 << spare : 0, ...gold });
  race.emit('explosion', { k: -1, by: owner, item, r, x, y, z, ...gold });
}
/** Fa scoppiare una bomba, una corona o una cassa instabile al posto in cui si trova. Ciò che non è di nessuno scoppia per conto di `by`, chi l'ha fatto saltare: risparmia i suoi compagni. */
export function detonate(race, e, r, by = -1) {
  if (e.dead) return;
  if (e.owner < 0) e.owner = by;
  kill(race, e, true);
  explode(race, e.x, e.y, e.z, { owner: e.owner, item: e.type, r, pow: !!e.pow });
}
