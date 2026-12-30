// Prova del gettone: tre lettere sulla pista, da raccogliere tutte e poi arrivare primi. Le posizioni sono uguali nei tre stati.
import { collect } from './pickup.js';

export const init = (race) => ({ got: race.track.letters.map(() => false) });

export function step(race) {
  if (race.phase !== 'racing') return;
  const { letters } = race.track;
  collect(race, letters, race.rule.got, (k, i) => race.emit('letter', { k: k.idx, ch: letters[i].ch, n: race.rule.got.filter(Boolean).length }));
}
