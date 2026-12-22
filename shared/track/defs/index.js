import prato from './prato.js';
import spiaggia from './spiaggia.js';
import fabbrica from './fabbrica.js';
import bosco from './bosco.js';
import ghiaccio from './ghiaccio.js';
import vulcano from './vulcano.js';
import neon from './neon.js';
import stelle from './stelle.js';
import cortile from './cortile.js';
import cratere from './cratere.js';
import { stretch } from './stretch.js';

// Le definizioni sono disegnate in scala 1; qui si allungano quelle che a 150cc davano giri sotto i 25 secondi.
const SCALE = { prato: 1.3, spiaggia: 1.18, fabbrica: 1.19, bosco: 1.08, ghiaccio: 1.16, vulcano: 1.06, neon: 1.115, stelle: 1 };
const scaled = (defs) => Object.fromEntries(Object.entries(defs).map(([id, d]) => [id, stretch(d, SCALE[id])]));

export const TRACK_DEFS = Object.freeze(scaled({ prato, spiaggia, fabbrica, bosco, ghiaccio, vulcano, neon, stelle }));
export const ARENA_DEFS = Object.freeze({ cortile, cratere });
