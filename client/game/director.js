// La regia per chi è fuori: segue il duello che conta di più e dice perché. Si può sempre scegliere da sé chi guardare.
import { cutOf } from '/shared/sim/rules/knockout.js';

const HOLD = 4, LONG = 11;           // secondi minimi su un duello, e oltre i quali se ne preferisce un altro
const MANUAL = 14;                   // dopo una scelta a mano la regia aspetta prima di riprendere
const NEAR = 130, LOST = 700;        // distacco che dimezza l'interesse, e oltre il quale non è più un duello

/** Coppie di kart vicini in classifica, con quanto vale guardarle. */
export function duels(race) {
  const { karts, config } = race, order = race.standings().filter((i) => !karts[i].out && !karts[i].finished), cut = config.rules?.knockout ? cutOf(race) : [];
  const person = (i) => !config.players[i].bot;
  return order.slice(1).map((back, n) => {
    const front = order[n], gap = Math.max(0, karts[front].prog - karts[back].prog), edge = cut.includes(back) && !cut.includes(front);
    const kind = edge ? 'taglio' : n === 0 ? 'testa' : 'duello';
    return { front, back, gap, kind, score: 1 / (1 + gap / NEAR) + (person(front) ? 0.45 : 0) + (person(back) ? 0.45 : 0) + (edge ? 0.6 : n === 0 ? 0.15 : 0) };
  });
}

export function createDirector() {
  let cur = null, t = 0, manual = 0, idx = -1;
  const same = (d) => cur && ((d.front === cur.front && d.back === cur.back) || (d.front === cur.back && d.back === cur.front));

  return {
    /** Kart da inquadrare, o −1 se non ce n'è nessuno. */
    get idx() { return idx; },
    /** Chi si guarda e perché: {kind: 'taglio'|'testa'|'duello'|'uno', a, b}; `b` è null se è uno solo. */
    get shot() { return idx < 0 ? null : manual > 0 || !cur ? { kind: 'uno', a: idx, b: null } : { kind: cur.kind, a: cur.front, b: cur.back }; },

    update(race, dt) {
      t += dt; manual = Math.max(0, manual - dt);
      const { karts } = race, here = idx >= 0 && !karts[idx].out;
      if (manual > 0 && here) return idx;
      const list = duels(race), now = list.find(same);
      if (!list.length) { cur = null; idx = race.standings().find((i) => !karts[i].out) ?? -1; return idx; }
      if (now && here) Object.assign(cur, now);      // si sono sorpassati: è lo stesso duello, e la telecamera non salta
      const best = list.reduce((a, b) => (b.score > a.score ? b : a)), over = !now || !here || manual > 0;
      const worth = now && (now.gap > LOST ? t > 1 : t > LONG ? best.score > now.score - 0.3 : t > HOLD && best.score > now.score + 0.3);
      if (over || (worth && !same(best))) { cur = { ...best }; idx = best.back; t = 0; manual = 0; }   // da dietro si vedono tutti e due
      return idx;
    },
    /** Un kart avanti o indietro in classifica, a mano. */
    turn(race, dir) {
      const order = race.standings().filter((i) => !race.karts[i].out);
      if (!order.length) return;
      idx = order[(Math.max(0, order.indexOf(idx)) + dir + order.length) % order.length];
      manual = MANUAL; t = 0;
    },
    reset() { cur = null; idx = -1; t = 0; manual = 0; },
  };
}

/** La frase della regia. `name(idx)`: come si chiama. */
export function shotText(shot, name) {
  if (!shot) return '';
  if (!shot.b && shot.b !== 0) return `Guardi ${name(shot.a)}`;
  return `${{ taglio: 'Per restare in gara', testa: 'Per il primo posto', duello: 'Duello' }[shot.kind]}: ${name(shot.a)} e ${name(shot.b)}`;
}
