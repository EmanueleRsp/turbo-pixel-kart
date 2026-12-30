// Ciò che la gara dice di un duello del Grande Giro. Funzioni pure, provate in Node.
import { adviceOf, linesOf, moveNames } from '/shared/giro/lines.js';

/** Ciò che la gara mostra di un duello: battute, consiglio, nomi delle mosse (`job.duel`, contratto sezione 14). */
export const duelTalk = (rival, level = 1) => ({
  rival, level, before: linesOf(rival, 'prima', level), won: linesOf(rival, 'vinto', level), lost: linesOf(rival, 'perso', level), advice: adviceOf(rival), names: moveNames(rival),
});
