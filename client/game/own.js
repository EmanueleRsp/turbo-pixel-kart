// Ciò che il salvataggio chiede al gioco: piloti di partenza, aspetto e campagna. Il resto del salvataggio è comune.
import { lookFor } from '/shared/garage.js';
import { applyEvent, honorsOf, kartsOf, newGiro, percent, relicsGrade } from '/shared/giro/rules.js';
export { lookFor };
export { DEFAULT_PICKS, MASTER_LOOK, adoptLooks } from './picks-own.js';

/** Quanto si è visto della campagna, per il biglietto da visita e il Passaporto: {giro: percentuale, karts: [kart vinti], honors: [premi d'onore], relics: grado che hanno tutte le reliquie, 0..3}. */
export const giroFor = (account) => ({ giro: percent(account.giro ?? newGiro()), karts: kartsOf(account), honors: honorsOf(account.giro), relics: relicsGrade(account.giro) });

/** `kartsOf`: i kart da vincere che un account ha già vinto; un ospite (null) non ne ha. */
export { cleanGiro, kartsOf } from '/shared/giro/rules.js';
/** Come la ricevuta racconta i premi della campagna. */
export { giroWords } from '/shared/giro/words.js';
/** Passo di rewards.js che registra una prova della campagna. In LAN non se ne corrono: gli avversari li decide chi ospita. */
export function campaign(account, outcome, row) {
  if (!outcome.context?.event || outcome.kind === 'lan') return null;
  const { giro, gained } = applyEvent(account.giro ?? newGiro(), outcome, row.idx);
  return { change: { giro }, items: gained };
}
