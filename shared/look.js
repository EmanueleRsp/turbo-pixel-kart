// L'aspetto a scelta di chi corre: un solo elenco di campi per salvataggio, stanza LAN, kart, codificatore e grafica. I campi
// stanno piatti su giocatore e kart, come `char` e `body`, e non toccano mai fisica, urti o classifica.
// Quali siano lo dice LOOK_FIELDS, che è di ciascun gioco. Contratto: docs/CONTRATTI.md, sezione 13.
import { LOOK_FIELDS } from './constants.js';

export const LOOK_KEYS = Object.freeze(Object.keys(LOOK_FIELDS));
/** Il valore di chi non ha scelto nulla. */
export const plainLook = (key) => LOOK_FIELDS[key][0];
/** Solo i campi dell'aspetto di un oggetto qualunque (scelta, kart, riga di classifica); ciò che manca o non si conosce torna al valore di partenza. */
export const cleanLook = (v) => Object.fromEntries(LOOK_KEYS.map((k) => [k, LOOK_FIELDS[k].includes(v?.[k]) ? v[k] : plainLook(k)]));
