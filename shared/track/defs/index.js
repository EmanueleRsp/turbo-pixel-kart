import prato from './prato.js';
import spiaggia from './spiaggia.js';
import fabbrica from './fabbrica.js';
import bosco from './bosco.js';
import ghiaccio from './ghiaccio.js';
import vulcano from './vulcano.js';
import neon from './neon.js';
import stelle from './stelle.js';
import rovine from './rovine.js';
import laguna from './laguna.js';
import scalo from './scalo.js';
import crinale from './crinale.js';
import cortile from './cortile.js';
import cratere from './cratere.js';
import darsena from './darsena.js';
import scuola from './scuola.js';

export const TRACK_DEFS = Object.freeze({ prato, spiaggia, fabbrica, bosco, ghiaccio, vulcano, neon, stelle, rovine, laguna, scalo, crinale });
export const ARENA_DEFS = Object.freeze({ cortile, cratere, darsena });
/** Piste che nessun menu elenca, con nome e tema loro: getTrack le conosce, TRACKS no. */
export const SPARE_DEFS = Object.freeze({ scuola });
