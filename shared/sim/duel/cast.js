// I rivali del Grande Giro: ciascuno ha il repertorio di mosse che dice la sua `voice` in RIVALS. La forma di una voce è in docs/CONTRATTI.md, sezione 14.
import { RIVALS } from '../../constants.js';
import { banane } from './banane.js';
import { bolle } from './bolle.js';
import { fuoco } from './fuoco.js';
import { rullo } from './rullo.js';

const VOICES = { banane, fuoco, bolle, rullo };
export const CAST = Object.fromEntries(RIVALS.map((r) => [r.id, VOICES[r.voice]]));
