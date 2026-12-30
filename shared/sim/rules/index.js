// Regole di gara aggiuntive: che cosa si gioca oltre alla gara. Contratto: docs/CONTRATTI.md, sezione 10.
//
// Una regola è un file con cinque funzioni, tutte facoltative: `init(race) → stato`, `place(race)` (ciò che posa in pista prima del via), `step(race)`, `over(race) → bool|null` (null: decide la
// gara) e `rank(race) → [idx]|null` (null: classifica normale). Il suo stato è `race.rule`: dati semplici, uno solo per gara, che così
// finisce da sé nelle istantanee. Chi ne aggiunge una mette la riga qui sotto, col nome del suo campo in `config.rules`.
import * as knockout from './knockout.js';
import * as letters from './letters.js';
import * as crates from './crates.js';
import * as crystals from './crystals.js';
import * as roam from './roam.js';
import * as teams from './teams.js';
import * as school from './school.js';

const RULES = { knockout, teams, letters, crates, crystals, roam, school };

/** La regola di questa gara, o undefined. */
export function ruleOf(race) {
  const { rules } = race.config;
  if (rules) for (const id in RULES) if (rules[id]) return RULES[id];
  return undefined;
}

export function initRules(race) { race.rule = ruleOf(race)?.init?.(race) ?? null; }
/** Dopo che gli oggetti hanno svuotato la pista: ciò che la regola ci posa. */
export function placeRules(race) { ruleOf(race)?.place?.(race); }
export function stepRules(race) { ruleOf(race)?.step?.(race); }
/** Durante il conto alla rovescia, quando `stepRules` non gira. */
export function countRules(race) { ruleOf(race)?.count?.(race); }
export const rulesOver = (race) => ruleOf(race)?.over?.(race) ?? null;
export const rulesRank = (race) => ruleOf(race)?.rank?.(race) ?? null;

/** Ciò che una regola decide della configurazione prima che la gara nasca (nell'eliminazione, i giri). */
export const shapeRules = (config) => ruleOf({ config })?.shape?.(config) ?? config;
