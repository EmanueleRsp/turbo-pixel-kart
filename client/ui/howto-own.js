// Ciò che il manuale, i «?» e i consigli del caricamento dicono in più, e ciò che cambia da un gioco all'altro. Così la parte comune resta uguale nei due giochi.
// Contratto: docs/CONTRATTI.md, «Il manuale e i «?»».
import { GIRO_HELP, GIRO_PAGES } from './howto-giro.js';
import { PILOT } from './words-own.js';

/** Schede in più del manuale, dopo «Modalità», come PAGES di howto.js. */
export const PAGES_OWN = GIRO_PAGES;
/** Nomi delle schede comuni che qui si chiamano in un altro modo: {id: nome}. */
export const NAMES_OWN = { stats: `${PILOT} e kart` };
/** Voci in più nelle schede comuni: {tech, stats, modes: [voce]}, nella forma di howto-text.js. */
export const ENTRIES_OWN = {};
/** Schede del «?»: un argomento che c'è già in help-cards.js qui si sostituisce. */
export const HELP_OWN = GIRO_HELP;
/** Consigli del caricamento in più: [{text, when(contesto)}], come in tips.js. */
export const TIPS_OWN = [
  { text: 'Cappelli, tinte e rarità cambiano solo l\'aspetto, non la guida.' },
];
