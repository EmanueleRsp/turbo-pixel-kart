// I piloti montati sul modello: busto, testa e ciò che si mettono addosso. Chi sono e come sono fatti sta in pilots-own.js.
// Origine del pilota = seduta; y avanti. Gruppi: 'pilot' (busto e braccia) e 'head' (testa e ciò che le sta attaccato).
import { addHat, dressOf } from './looks.js';
import { makeShiny } from './dress.js';
import { PILOTS } from './pilots-own.js';
import { CHARACTERS } from '/shared/constants.js';

export const charOf = (id) => CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];

/** Altezza del centro della testa sulla seduta. */
export const headZ = (id) => PILOTS[charOf(id).id].z;
const headHat = (id, d, tilt) => ({ ...PILOTS[id].hat, ...(d.hat === 'halo' && tilt) });
function head(m, c, d, halo) {
  const from = m.prims.length;
  PILOTS[c.id].head(m, c.colors, d);
  if (d.shiny) makeShiny(m.prims, from, c.id);
  addHat(m, d.hat, headHat(c.id, d, halo));
}
/** look: {hat, eyes, shiny}. halo (facoltativo) = {tilt, halo} per presentare l'aureola in modo diverso, come nei ritratti. */
export function addPilot(m, id, x, y, z, look, halo) {
  const c = charOf(id), d = dressOf(look), from = m.prims.length;
  m.group('pilot', [x, y, z]);
  PILOTS[c.id].body(m, c.colors);
  if (d.shiny) makeShiny(m.prims, from, c.id);
  m.group('head', [x, y + 0.6, z + PILOTS[c.id].z]);
  head(m, c, d, halo);
  return m;
}
/** Solo la testa, col centro all'altezza data: razzo e ritratti piccoli. */
export function addHead(m, id, look, z = 0, halo) { m.group('head', [0, 0, z]); head(m, charOf(id), dressOf(look), halo); return m; }
