import '../menu/loader.mjs';
import { ALTRO, IO } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS, GEMS, GIRO_PRIZES, HORNS, PARTIES, PRICES, RARITIES, RELIC_PRIZES } from '../../shared/constants.js';
import { LOOK_KEYS, cleanLook } from '../../shared/look.js';
import { SHINY_TRACKS } from '../../shared/progress/shiny.js';
import { ARTICLES, KINDS, articleOf, articleFor, buy, canBuy, isOwned, lookFor, shinyOf, stateOf, wear } from '../../shared/garage.js';
const { cleanAccount, newAccount, dressed } = await import('../../client/game/account.js');
const { SFX, hornSound } = await import('../../client/audio/sfx-defs.js');

const rich = (coins = 5000, more = {}) => cleanAccount({ ...newAccount({ name: 'Lia' }), wallet: { coins, earned: coins, paid: {} }, ...more });

test('articoli: ogni pezzo ha un prezzo del listino o dice come si conquista', () => {
  assert.equal(new Set(ARTICLES.map((a) => a.id)).size, ARTICLES.length);
  assert.deepEqual([...Object.keys(KINDS), 'rarity', 'shiny'].sort(), [...LOOK_KEYS].sort());
  for (const a of ARTICLES) if (a.price === null) assert.match(a.won, /^(Vinci|Porta) /, a.id); else assert.ok(PRICES[a.price] > 0, a.id);
  assert.deepEqual(['paint:menta', 'paint:oro', 'livery:fiamme', 'charm:dado', 'horn:nave', 'party:petali', `rarity:${ALTRO}:4`].map((id) => PRICES[articleOf(id).price]), [50, 250, 250, 300, 100, 600, 900]);
  assert.deepEqual(ARTICLES.filter((a) => a.price === null).map((a) => a.id).sort(), [...GEMS, ...GIRO_PRIZES, ...RELIC_PRIZES].filter((g) => g.prize && g.prize.kind !== 'kart').map((g) => `${g.prize.kind}:${g.prize.id}`).sort());
  assert.equal(articleFor(ALTRO, 'paint', ''), null); assert.equal(articleFor(ALTRO, 'horn', ''), null); assert.equal(articleFor(ALTRO, 'rarity', 0), null);
  for (const h of HORNS) for (const c of CHARACTERS) assert.ok(SFX[hornSound(h.id, c.id)], `${h.id} ${c.id}`); assert.ok(PARTIES.length > 3);
});

test('si compra, si paga una volta e si indossa subito, senza toccare chi si passa', () => {
  const a = rich(250), b = buy(a, 'livery:fiamme', ALTRO); assert.deepEqual([b.wallet.coins, b.wallet.earned, b.garage.owned, lookFor(b, ALTRO).livery, lookFor(b, IO).livery], [0, 250, ['livery:fiamme'], 'fiamme', '']);
  assert.deepEqual([a.wallet.coins, a.garage.owned, a.garage.looks], [250, [], {}]); assert.deepEqual(cleanAccount(JSON.parse(JSON.stringify(b))), b, 'sopravvive al salvataggio');
  assert.equal(buy(b, 'livery:fiamme', ALTRO), b); assert.deepEqual(canBuy(b, 'horn:nave'), { ok: false, price: 100, why: 'Ti mancano 100 monete' }); assert.equal(canBuy(rich(99), 'horn:nave').why, 'Ti manca 1 moneta');
  assert.equal(buy(a, 'livery:inventata', ALTRO), a); assert.equal(buy(rich(), 'livery:smeraldo', ALTRO).garage.owned.length, 0);
  const c = wear(b, IO, 'livery', 'fiamme'); assert.equal(lookFor(c, IO).livery, 'fiamme'); assert.equal(lookFor(wear(c, IO, 'livery', ''), IO).livery, ''); assert.equal(lookFor(wear(c, IO, 'horn', 'nave'), IO).horn, '', 'non è suo');
});

test('rarità: per pilota, in ordine, e se ne può portare una più bassa', () => {
  let a = rich(); assert.equal(canBuy(a, `rarity:${ALTRO}:3`).why, 'Prima si compra Rara'); assert.equal(buy(a, `rarity:${ALTRO}:2`, ALTRO), a);
  for (let i = 1; i < RARITIES.length; i++) { a = buy(a, `rarity:${ALTRO}:${i}`, IO); assert.equal(lookFor(a, ALTRO).rarity, i, 'veste il suo pilota, non quello in mostra'); }
  assert.equal(a.wallet.coins, 5000 - 80 - 200 - 400 - 900); assert.equal(isOwned(a, `rarity:${IO}:1`), false); assert.equal(lookFor(a, IO).rarity, 0);
  a = wear(a, ALTRO, 'rarity', 1); assert.equal(lookFor(a, ALTRO).rarity, 1); assert.equal(isOwned(a, `rarity:${ALTRO}:4`), true); assert.equal(lookFor(wear(a, IO, 'rarity', 4), IO).rarity, 0);
});

test('ciò che non si vende: le gemme danno il loro pezzo, le dodici caselle lo shiny', () => {
  let a = rich(); assert.equal(stateOf(a, 'livery:smeraldo'), 'premio'); assert.equal(canBuy(a, 'livery:smeraldo').why, 'Vinci la Coppa Gemma verde nell\'Avventura'); assert.equal(stateOf(a, 'livery:fiamme'), 'vendita');
  a = rich(0, { giro: { v: 1, gems: { verde: true } } }); assert.equal(stateOf(a, 'livery:smeraldo'), 'mio'); assert.equal(stateOf(a, 'charm:zaffiro'), 'premio'); assert.equal(lookFor(wear(a, ALTRO, 'livery', 'smeraldo'), ALTRO).livery, 'smeraldo');
  const most = rich(0, { shiny: { [ALTRO]: SHINY_TRACKS.slice(1) } }), all = rich(0, { shiny: { [ALTRO]: [...SHINY_TRACKS] } });
  assert.deepEqual([shinyOf(most, ALTRO).done.length, shinyOf(most, ALTRO).ready, shinyOf(all, ALTRO).ready, shinyOf(all, IO).ready], [11, false, true, false]);
  const old = rich(0, { shiny: { [ALTRO]: SHINY_TRACKS.slice(0, 8) } });   // quando le caselle erano otto: restano, e si spegne finché non ci sono tutte
  assert.deepEqual([shinyOf(old, ALTRO).done.length, lookFor(wear(old, ALTRO, 'shiny', true), ALTRO).shiny], [8, false]);
  assert.equal(lookFor(wear(most, ALTRO, 'shiny', true), ALTRO).shiny, false); assert.equal(lookFor(wear(all, ALTRO, 'shiny', true), ALTRO).shiny, true); assert.equal(lookFor(wear(all, IO, 'shiny', true), IO).shiny, false);
});

test('un salvataggio ritoccato non veste ciò che non c\'è, e un ospite corre senza vestito', () => {
  const a = rich(0, { garage: { owned: ['livery:fiamme'], rarity: { [ALTRO]: 1 }, looks: { [ALTRO]: { livery: 'fiamme', horn: 'nave', paint: 'boh', rarity: 4, shiny: true, party: 'ametista' } } } });
  assert.deepEqual(lookFor(a, ALTRO), { ...cleanLook(), livery: 'fiamme', rarity: 1 }); assert.deepEqual(lookFor(null, ALTRO), cleanLook()); assert.deepEqual(dressed(a, { char: ALTRO, body: 'moto' }), { char: ALTRO, body: 'moto', ...cleanLook(), livery: 'fiamme', rarity: 1 });
});

test('un ospite ha un vestito per ogni pilota', () => { assert.ok(CHARACTERS.every((c) => lookFor(null, c.id))); });
