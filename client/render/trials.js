// Ciò che una prova sparge in pista e non è ancora stato preso: lo leggono il disegno della scena e la minimappa.
import { rampTo } from '/shared/track/arena.js';

const KINDS = [
  { rule: 'letters', gone: 'got', names: ['lettera_T', 'lettera_P', 'lettera_K'], name: (p) => `lettera_${p.ch}`, r: 12, float: true },
  { rule: 'crates', gone: 'broken', names: ['cassa_1', 'cassa_2', 'cassa_3'], name: (p) => `cassa_${p.s}`, r: 15, float: false },
  { rule: 'crystals', gone: 'got', names: ['cristallo', 'cristallo_alto', 'puntino', 'peperone', 'instabile'], name: (p) => (p.z ? 'cristallo_alto' : 'cristallo'), r: 8, float: true },
];
const NONE = [], DOTS = 5;
/** Gli sprite di una gara con queste regole, da preparare durante il caricamento. */
export const trialSprites = (rules) => KINDS.filter((q) => rules?.[q.rule]).flatMap((q) => q.names);

const arcs = new WeakMap();
/** Puntini dal bordo della rampa al cristallo in aria: dicono da dove si salta e quanto sta in alto. */
function arcOf(track, p) {
  let of = arcs.get(track);
  if (!of) arcs.set(track, of = new Map());
  if (!of.has(p)) {
    const r = rampTo(track, p);
    of.set(p, r ? Array.from({ length: DOTS }, (_, i) => { const u = (i + 0.6) / (DOTS + 0.4); return { x: r.x + (p.x - r.x) * u, y: r.y + (p.y - r.y) * u, z: 8 + (p.z + 6) * (1 - (1 - u) ** 2) }; }) : NONE);
  }
  return of.get(p);
}

/** → [{x, y, i, sprite, r, float, z?: quota, arc?: [{x, y, z}]}] */
export function trialProps(race, track = race?.track) {
  const q = race?.rule && KINDS.find((e) => race.config.rules?.[e.rule]);
  if (!q) return NONE;
  const gone = race.rule[q.gone] || NONE;
  return (track?.[q.rule] || NONE).flatMap((p, i) => (gone[i] ? NONE : [{ x: p.x, y: p.y, i, sprite: q.name(p), r: q.r, float: q.float, ...(p.z ? { z: p.z, arc: arcOf(track, p) } : {}) }]));
}
/** Scatole della prova dei cristalli: [{x, y, item, back: tick che mancano al ritorno, 0 se c'è}]. */
export const trialGifts = (race, track = race?.track) => (race?.rule?.gifts ? (track?.gifts || NONE).map((g, i) => ({ ...g, back: race.rule.gifts[i] ? Math.max(0, race.rule.gifts[i] - race.tick) : 0 })) : NONE);
/** Casse ancora in piedi, per la mappa. */
export const trialHazards = (race) => (race?.rule && race.config.rules?.crystals ? race.entities.filter((e) => !e.dead && (e.type === 'cassa' || e.type === 'instabile')) : NONE);
