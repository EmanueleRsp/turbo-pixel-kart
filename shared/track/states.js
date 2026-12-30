// Piste che cambiano da un giro all'altro: dalla definizione base e dai suoi `states` alla definizione di uno stato.
// Ogni cambio parte dalla base, non dallo stato prima. Guida per chi disegna: docs/CONTRATTI.md, sezione 9.
import { TRACK_STATES } from '../constants.js';

/** Stato davvero costruito per il giro `n`: chi non dichiara un cambio resta com'era allo stato prima. */
export function stateKey(def, n) {
  let k = Math.max(1, Math.min(TRACK_STATES, n | 0));
  while (k > 1 && !def.states?.[k]) k--;
  return k;
}

const hasId = (ids) => (o) => o.id !== undefined && ids.includes(o.id);
/** Voci con quell'`id`; un nome che non esiste è un errore di chi disegna e si dice subito. */
function check(def, key, ids, what) {
  for (const id of ids) if (!(def[key] ?? []).some((o) => o.id === id)) throw new Error(`${def.id ?? 'pista'}: ${what}.${key} cita «${id}», che nella base non c'è`);
}

/** Definizione completa di uno stato, pronta per buildTrack. `marks` annuncia ciò che cambierà passando al prossimo; `detour` segnala ciò che in questo è cambiato. */
export function stateDef(def, n) {
  const { states, ...base } = def, k = stateKey(def, n), change = k > 1 ? states[k] : null, out = { ...base, state: k, marks: [] };
  for (let next = k + 1; next <= TRACK_STATES; next++) if (states?.[next]) { out.marks = states[next].marks ?? []; break; }
  if (!change) return out;
  if (change.detour) out.detour = change.detour;
  const { set = {}, add = {}, drop = {}, off = {}, on = {} } = change;
  if (set.points && set.points.length !== base.points.length) throw new Error(`${def.id ?? 'pista'}: set.points deve avere gli stessi ${base.points.length} punti della base, o gli «u» si spostano`);
  for (const key of ['boxes', 'coins']) if (set[key] || add[key] || drop[key]) throw new Error(`${def.id ?? 'pista'}: ${key} non si aggiungono né si tolgono in uno stato; si spengono e riaccendono con off.${key} e on.${key}`);
  Object.assign(out, set);
  for (const [key, ids] of Object.entries(drop)) { check(out, key, ids, 'drop'); const gone = hasId(ids); out[key] = (out[key] ?? []).filter((o) => !gone(o)); }
  for (const [key, list] of Object.entries(add)) out[key] = [...(out[key] ?? []), ...list];
  for (const [what, table] of [['off', off], ['on', on]]) for (const [key, ids] of Object.entries(table)) {
    check(out, key, ids, what);
    const named = hasId(ids);
    out[key] = out[key].map((o) => (named(o) ? { ...o, off: what === 'off' } : o));
  }
  return out;
}
