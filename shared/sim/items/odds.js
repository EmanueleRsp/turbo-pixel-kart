// Probabilità della scatola: tabella per posizione relativa, distanza dal primo e vincoli.
import { CC, ITEM_IDS, ITEMS } from '../../constants.js';
import { clamp, lerp } from '../../math.js';
import { NO_RECOVERY } from './tuning.js';
import { isActive, isBattle, itemState } from './state.js';

// Colonne: quanto si è indietro, da 0 (primo) a 1 (ultimo e staccato). Tra due colonne si interpola.
const STOPS = [0, 0.1, 0.3, 0.5, 0.7, 0.85, 1];
const RACE = {
  buccia:      [22, 10, 5, 0, 0, 0, 0],
  moneta:      [30, 14, 5, 0, 0, 0, 0],
  cassa:       [12, 9, 5, 1, 0, 0, 0],
  disco:       [17, 11, 6, 2, 0, 0, 0],
  buccia3:     [4, 6, 5, 1, 0, 0, 0],
  disco3:      [2, 5, 6, 5, 1, 0, 0],
  megafono:    [6, 5, 3, 1, 0, 0, 0],
  scudo:       [5, 8, 6, 4, 3, 2, 1],
  ampolla:     [2, 6, 6, 4, 1, 0, 0],
  molla:       [2, 4, 4, 2, 0, 0, 0],
  fuoco:       [1, 4, 6, 4, 1, 0, 0],
  cacciatore:  [0, 10, 11, 7, 2, 0, 0],
  boomerang:   [0, 3, 5, 4, 1, 0, 0],
  bomba:       [0, 3, 5, 4, 1, 0, 0],
  fantasma:    [0, 3, 4, 4, 2, 0, 0],
  pianta:      [0, 2, 4, 4, 2, 1, 0],
  inchiostro:  [0, 2, 4, 4, 2, 0, 0],
  peperone:    [0, 13, 18, 16, 5, 1, 0],
  cacciatore3: [0, 0, 3, 6, 4, 1, 0],
  otto:        [0, 0, 1, 4, 5, 5, 5],
  corona:      [0, 0, 1, 4, 3, 2, 1],
  peperone3:   [0, 0, 7, 14, 21, 16, 8],
  peperoneoro: [0, 0, 1, 6, 19.5, 25.5, 28],
  stella:      [0, 0, 1, 6, 19, 28, 28],
  fulmine:     [0, 0, 0, 0, 0.5, 2.5, 5], // colpisce tutti senza difesa: più spesso di così porta i colpi a gara oltre l'obiettivo
  razzo:       [0, 0, 0, 2, 10, 19, 24],
};
// Con pochi avversari gli oggetti che ribaltano la gara o colpiscono tutti pesano troppo.
const FEW_KARTS = 4;
const FEW = {
  corona: 0.35, fulmine: 0.3, razzo: 0.4, inchiostro: 0.4, otto: 0.6, stella: 0.7, peperoneoro: 0.7,
  cacciatore: 1.3, disco: 1.2, peperone: 1.3, fantasma: 0.6,
};
// Battaglia: primo valore per chi è in testa, secondo per chi è messo peggio. Niente oggetti da rimonta.
const BATTLE = {
  buccia: [15, 9], buccia3: [6, 7], disco: [17, 11], disco3: [6, 11], cacciatore: [9, 14], cacciatore3: [1, 6],
  bomba: [11, 13], peperone: [10, 9], peperone3: [2, 6], stella: [0, 6], fantasma: [3, 6], molla: [6, 8],
  fuoco: [7, 9], boomerang: [7, 9], pianta: [3, 6], moneta: [6, 1], megafono: [5, 3], inchiostro: [2, 3],
  cassa: [9, 9], scudo: [6, 9], ampolla: [6, 7],
  velo: [2, 6], // solo qui: in gara non c'è
};
// Distacco dal primo oltre il quale si è «in fondo» a tutti gli effetti, a 100cc: in proporzione alla velocità, così conta il tempo.
const GAP_FULL = 4200;

const inHand = (race, id) => race.karts.some((k) => k.items.some((s) => s && s.id === id));

/** La corona e il fulmine sono unici: in volo, in effetto o in mano a qualcuno, gli altri non li trovano. */
function banned(race, id) {
  const st = itemState(race);
  if (st.goTick < 0 || race.tick - st.goTick < NO_RECOVERY) return true;
  if (inHand(race, id)) return true;
  return id === 'corona' ? race.entities.some((e) => e.type === 'corona' && !e.dead) : race.tick < st.boltUntil;
}

export function itemOdds(race, rankFrac) {
  const f = clamp(Number(rankFrac) || 0, 0, 1), out = {};
  if (isBattle(race)) {
    for (const id in BATTLE) out[id] = lerp(BATTLE[id][0], BATTLE[id][1], f);
    return out;
  }
  let c = 1;
  while (c < STOPS.length - 1 && f > STOPS[c]) c++;
  const u = (f - STOPS[c - 1]) / (STOPS[c] - STOPS[c - 1]);
  const few = race.karts.filter(isActive).length <= FEW_KARTS;
  for (const id of ITEM_IDS) {
    if (ITEMS[id].battle) continue;
    // Il primo usa la sua colonna; chiunque altro parte almeno dalla seconda, senza sfumature verso il primo.
    let w = f === 0 ? RACE[id][0] : lerp(RACE[id][c - 1], RACE[id][c], c === 1 ? 1 : u);
    if (few && FEW[id] !== undefined) w *= FEW[id];
    if (w > 0 && (id === 'corona' || id === 'fulmine') && banned(race, id)) w = 0;
    if (w > 0) out[id] = w;
  }
  return out;
}

/** Quanto è indietro un kart (0 = primo): posizione tra chi corre ancora e distacco dal primo. */
export function recoveryFrac(race, kart) {
  const field = race.karts.filter((k) => isActive(k) || k === kart);
  const ahead = field.filter((k) => k !== kart && k.rank < kart.rank);
  if (!ahead.length) return 0;
  const byRank = ahead.length / (field.length - 1);
  if (isBattle(race)) return byRank;
  const lead = Math.max(...ahead.map((k) => k.prog || 0));
  const byGap = clamp((lead - (kart.prog || 0)) / (GAP_FULL * CC[race.config.cc].speed), 0, 1);
  // In pochi l'ultimo può essere a un soffio dal primo: lì conta soprattutto il distacco.
  const wr = field.length <= FEW_KARTS ? 0.35 : 0.42;
  return clamp(byRank * wr + byGap * (1 - wr), 0.05, 1);
}

export function pickItem(race, frac) {
  const odds = itemOdds(race, frac), ids = Object.keys(odds);
  let roll = race.rng.next() * ids.reduce((n, id) => n + odds[id], 0);
  for (const id of ids) if ((roll -= odds[id]) < 0) return id;
  return ids[ids.length - 1];
}
