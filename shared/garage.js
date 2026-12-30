// Il Garage: che cosa si può indossare, quanto costa e di chi è. Funzioni pure sull'account; nessuna tocca il salvataggio.
// L'aspetto è per pilota: chi cambia pilota cambia vestito. Contratto: docs/CONTRATTI.md, sezione 24.
import { CHARACTERS, CHARMS, EYES, GEMS, GIRO_PRIZES, HATS, HORNS, LIVERIES, PAINTS, PARTIES, PRICES, RARITIES, RELIC_PRIZES } from './constants.js';
import { LOOK_KEYS, cleanLook, plainLook } from './look.js';
import { doneOf, honorsOf, newGiro, relicsAt, relicsGrade } from './giro/rules.js';
import { EVENTS } from './giro/events.js';
import { SHINY_TRACKS } from './progress/shiny.js';

/** Campo dell'aspetto → etichetta, elenco e voce del listino di ogni pezzo. Ci sono solo i campi che il gioco ha. */
export const KINDS = Object.freeze(Object.fromEntries(Object.entries({
  hat: { name: 'Cappello', list: HATS, price: (e) => (e.fancy ? 'elaborato' : 'cappello') },
  eyes: { name: 'Occhi', list: EYES, price: () => 'occhi' },
  paint: { name: 'Tinta', list: PAINTS, price: (e) => (e.metal ? 'metallizzata' : 'tinta') },
  livery: { name: 'Livrea', list: LIVERIES, price: () => 'livrea' },
  charm: { name: 'Portafortuna', list: CHARMS, price: () => 'portafortuna' },
  horn: { name: 'Clacson', list: HORNS, price: () => 'clacson' },
  party: { name: 'Festa', list: PARTIES, price: () => 'festa' },
}).filter(([kind]) => LOOK_KEYS.includes(kind))));
const givenBy = (list, kind, id) => list.find((e) => e.prize?.kind === kind && e.prize.id === id);
const gemOf = (kind, id) => givenBy(GEMS, kind, id), honorOf = (kind, id) => givenBy(GIRO_PRIZES, kind, id), relicOf = (kind, id) => givenBy(RELIC_PRIZES, kind, id);
const howWon = (kind, id) => {
  const gem = gemOf(kind, id), relic = relicOf(kind, id);
  return gem ? `Vinci la Coppa ${gem.name} nell'Avventura` : relic ? `Porta le 12 reliquie ${relic.grade === 2 ? 'almeno a oro' : 'a platino'}, a qualunque cilindrata` : "Vinci tutte le prove dell'Avventura";
};

/** Tutto ciò che si può avere. `price`: chiave di PRICES, null se non si vende; allora `won` dice come si conquista. */
export const ARTICLES = Object.freeze([
  ...Object.entries(KINDS).flatMap(([kind, k]) => k.list.filter((e) => e.id !== plainLook(kind)).map((e) => Object.freeze({
    id: `${kind}:${e.id}`, kind, value: e.id, name: e.name, price: e.won ? null : k.price(e), ...(e.won ? { won: howWon(kind, e.id) } : {}),
  }))),
  ...CHARACTERS.flatMap((c) => RARITIES.slice(1).map((r, i) => Object.freeze({ id: `rarity:${c.id}:${i + 1}`, kind: 'rarity', char: c.id, value: i + 1, name: r.name, price: r.id }))),
]);
const BY_ID = new Map(ARTICLES.map((a) => [a.id, a]));
export const articleOf = (id) => BY_ID.get(id) || null;
/** L'articolo dietro a un valore del vestito di `char`; null per ciò che hanno tutti. */
export const articleFor = (char, kind, value) => articleOf(kind === 'rarity' ? `rarity:${char}:${value}` : `${kind}:${value}`);

/** Le caselle shiny di un pilota → {done: [piste vinte], total, ready}. */
export function shinyOf(account, char) {
  const done = SHINY_TRACKS.filter((t) => account.shiny?.[char]?.includes(t));
  return { done, total: SHINY_TRACKS.length, ready: done.length === SHINY_TRACKS.length };
}

export function isOwned(account, id) {
  const a = articleOf(id);
  if (!a) return false;
  if (a.kind === 'rarity') return (account.garage.rarity[a.char] || 0) >= a.value;
  if (a.price === null) {
    const gem = gemOf(a.kind, a.value), relic = relicOf(a.kind, a.value);
    return gem ? !!account.giro?.gems?.[gem.id] : relic ? relicsGrade(account.giro) >= relic.grade : honorsOf(account.giro).includes(honorOf(a.kind, a.value).id);
  }
  return account.garage.owned.includes(id);
}

/** Come si conquista un articolo che non si vende e, dove si conta qualcosa, a che punto si è. */
export function wonHow(account, id) {
  const { kind, value, won } = articleOf(id), relic = relicOf(kind, value), honor = honorOf(kind, value), giro = { ...newGiro(), ...account.giro };
  return relic ? `${won}: ne hai ${relicsAt(account.giro, relic.grade)}` : honor ? `${won}: ne hai ${EVENTS.filter((e) => doneOf(giro, e.id)).length} su ${EVENTS.length}` : won;
}

/** 'mio', 'vendita' o 'premio' (non si vende e ancora non c'è). */
export const stateOf = (account, id) => (isOwned(account, id) ? 'mio' : articleOf(id).price === null ? 'premio' : 'vendita');

/** → {ok, price, why}: `why` è la frase da mostrare quando non si può. */
export function canBuy(account, id) {
  const a = articleOf(id), price = PRICES[a?.price] ?? 0, no = (why) => ({ ok: false, price, why });
  if (!a) return no('Questo articolo non esiste');
  if (isOwned(account, id)) return no('È già tuo');
  if (a.price === null) return no(wonHow(account, id));
  if (a.kind === 'rarity' && !isOwned(account, `rarity:${a.char}:${a.value - 1}`) && a.value > 1) return no(`Prima si compra ${RARITIES[a.value - 1].name}`);
  const short = price - account.wallet.coins;
  if (short > 0) return no(short === 1 ? 'Ti manca 1 moneta' : `Ti mancano ${short} monete`);
  return { ok: true, price, why: '' };
}

/** Il vestito scelto per `char`, qualunque cosa ci sia nel salvataggio, senza ciò che non si possiede. `account` null: un ospite, che non ne ha. */
export function lookFor(account, char) {
  const look = cleanLook(account?.garage.looks[char]);
  if (!account) return look;
  for (const kind of Object.keys(KINDS)) if (look[kind] !== plainLook(kind) && !isOwned(account, `${kind}:${look[kind]}`)) look[kind] = plainLook(kind);
  look.rarity = Math.min(look.rarity, account.garage.rarity[char] || 0);
  look.shiny &&= shinyOf(account, char).ready;
  return look;
}

/** Mette addosso a `char` un valore; ciò che non si possiede non si indossa. → account. */
export function wear(account, char, key, value) {
  const garage = { ...account.garage, looks: { ...account.garage.looks, [char]: { ...lookFor(account, char), [key]: value } } }, next = { ...account, garage };
  garage.looks[char] = lookFor(next, char);
  return next;
}

/** Compra e indossa. → account; lo stesso, intatto, se non si può. */
export function buy(account, id, char) {
  const can = canBuy(account, id), a = articleOf(id);
  if (!can.ok) return account;
  const garage = a.kind === 'rarity' ? { ...account.garage, rarity: { ...account.garage.rarity, [a.char]: a.value } } : { ...account.garage, owned: [...account.garage.owned, id] };
  return wear({ ...account, garage, wallet: { ...account.wallet, coins: account.wallet.coins - can.price } }, a.char || char, a.kind, a.value);
}
