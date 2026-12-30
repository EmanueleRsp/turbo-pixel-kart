// Prepara un duello del Grande Giro: chi sfida, dove e con che aspetto. Le mosse stanno nei file dei rivali.
import { CHARACTERS, DUEL_PUSH, MODE, RIVALS } from '../../constants.js';
import { lerp } from '../../math.js';

/**
 * Quanto è duro un duello a ogni cilindrata. `fury`: attacchi più fitti, e dai 150cc una mossa in più per serie. L'andatura in più di ogni rivale (`push`) è
 * di ciascun gioco: DUEL_PUSH in constants-own.js. `hold`: all'ultimo giro il rivale smette quasi di aspettare, e chi è rimasto indietro non lo riprende solo con una scorciatoia.
 * Si tara con tools/duelli.mjs e tools/giro-sim.mjs: chi gioca bene a 150cc e 200cc batte al primo colpo un boss circa una volta su due.
 */
const HARD = Object.freeze({
  50: { fury: 0, hold: 0 }, 100: { fury: 0.15, hold: 700 }, 150: { fury: 0.3, hold: 900 }, 200: { fury: 0.4, hold: 900 },
});
/** Verso dove si va a forza di perdere, e quanto ci si è avvicinati dopo 0, 1, 2… sconfitte di fila: poco all'inizio, poi di più, e oltre, finché non si passa. Chi parte già più piano cala di altrettanto. */
const SOFT = Object.freeze({ fury: -0.3, hold: 0, push: -0.05 }), EASE = Object.freeze([0, 0.12, 0.26, 0.42, 0.6, 0.8, 1, 1.2, 1.4, 1.6, 1.8]);
/** Quanto si è calato dopo `losses` sconfitte di fila: 0 niente, 1 alla sesta, e ancora fino alla decima. Vale per i boss e per gli avversari delle gare. */
export const easeOf = (losses) => EASE[Math.min(losses, EASE.length - 1)];
/** Quanto è forte un rivale a questa cilindrata dopo `losses` sconfitte di fila contro di lui → {push, hold, fury} per `rules.duel`. Una vittoria azzera il conto. */
export function strengthOf({ rival, level = 1, cc, losses = 0 }) {
  const { fury, hold } = HARD[cc], push = DUEL_PUSH[cc], t = easeOf(losses), at = level === 2 ? 4 : RIVALS.findIndex((r) => r.id === rival);
  return { push: lerp(push[at], Math.min(SOFT.push, push[at] + SOFT.push), t), hold: Math.max(0, Math.round(lerp(hold, SOFT.hold, t))), fury: lerp(fury, SOFT.fury, t) };
}
export const rivalOf = (id) => RIVALS.find((r) => r.id === id) || null;

/** Il pilota di un rivale, per un duello o per una gara qualunque. */
export function rivalPlayer(id, { skill = 0.6, as = 'rivale' } = {}) {
  const r = rivalOf(id);
  return { id: as, name: CHARACTERS.find((c) => c.id === r.char).name, char: r.char, body: r.body, ...r.dress, bot: true, skill, rival: id };
}

/**
 * Configurazione di createRace per un duello. `players`: la persona. `level` 2 è la rivincita. Il rivale parte in prima fila,
 * accanto a lei: al verde scattano insieme.
 */
export function duelConfig({ rival, level = 1, cc = 100, skill = 0.6, players, seed = 1, mirror = false, push = 0, hold = 0, fury = 0 }) {
  return {
    trackId: rivalOf(rival).track, mode: MODE.RACE, cc, mirror, seed: seed >>> 0 || 1, items: true, rules: { duel: { rival, level, ...(push && { push }), ...(hold && { hold }), ...(fury && { fury }) } },
    players: [rivalPlayer(rival, { skill }), ...players.map((p) => ({ ...p }))],
  };
}
