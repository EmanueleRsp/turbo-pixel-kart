// Ciò che danno le dodici reliquie: Oro puro quando sono tutte almeno d'oro, Platino e il titolo quando sono tutte di platino. Ogni premio arriva
// una volta sola, quando scatta, e il possesso si ricava dalle reliquie: nel salvataggio non c'è scritto altro.
import '../menu/loader.mjs';
import { BOSS, IO } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { RELIC_PRIZES, TRACKS } from '../../shared/constants.js';
import { EVENTS, eventConfig, eventOf, relicTimes } from '../../shared/giro/events.js';
import { applyEvent, newGiro, percent, relicsAt, relicsGrade } from '../../shared/giro/rules.js';
import { giroWords, relicsLeft } from '../../shared/giro/words.js';
import { canBuy, isOwned, lookFor, wear, wonHow } from '../../shared/garage.js';
import { titleName, titlesOf } from '../../shared/progress/feats.js';
import { cardOf } from '../../shared/net/card.js';
const { rewardsFor } = await import('../../client/game/rewards.js');
const { cleanAccount, newAccount } = await import('../../client/game/account.js');
const { giroFor } = await import('../../client/game/own.js');
const { prizesOf } = await import('../../client/game/campaign.js');
const [B1, B2, B3, BF] = BOSS;

const LAST = 'prato', ORO = { kind: 'articolo', id: 'paint:zecchino', n: 1, total: 1 }, PLATINO = { kind: 'articolo', id: 'paint:platino', n: 1, total: 1 }, TITOLO = { kind: 'titolo', id: 'imprendibile', n: 1, total: 1 };
/** Un account con tutte le reliquie di grado `grade`, e quella di prato di grado `last` (0: manca). */
function owner(grade, last, more = {}) {
  const relics = Object.fromEntries(TRACKS.map((t) => [t.id, { grade: t.id === LAST ? last : grade, ticks: 9000 - 1000 * grade }]).filter(([, r]) => r.grade));
  return cleanAccount({ ...newAccount({ name: 'Lia' }), giro: { ...newGiro(), rivals: { [B1]: true, [B2]: true, [B3]: true }, final: 1, relics, ...more } });
}
/** La Corsa reliquia di prato col tempo che dà quel grado. */
function relic(grade, { cc = 100, faster = 0, target = LAST } = {}) {
  const event = `reliquia:${target}`, c = eventConfig(event, { cc, players: [{ id: 'g1', name: 'Lia', char: IO, body: 'classico' }] }), ticks = (relicTimes(target, c.cc)[grade - 1] ?? 99999) - faster;
  return { v: 1, id: `r${Math.random()}`, kind: 'solo', mode: c.mode, rules: c.rules, trackId: c.trackId, cc: c.cc, laps: c.laps ?? 3, complete: true, ticks, context: { event },
    rows: [{ idx: 0, id: 'g1', char: IO, body: 'classico', drove: 1, seat: 0, rank: 1, finished: true, ticks, laps: [1, 1, 1], coins: 0, letters: 0, crates: { ticks }, crystals: 0 }] };
}
const play = (a, o) => { const { change, items } = rewardsFor(a, o, o.rows[0]); return { a: { ...a, ...change }, won: items.filter((i) => ['articolo', 'titolo'].includes(i.kind)), items }; };

test('la dodicesima passa da zaffiro a oro: Oro puro, una volta sola', () => {
  let r = play(owner(2, 1), relic(2)); assert.deepEqual(r.won, [ORO]); assert.equal(isOwned(r.a, 'paint:zecchino'), true); assert.equal(isOwned(r.a, 'paint:platino'), false);
  assert.deepEqual(r.items.filter((i) => ['reliquia', 'articolo'].includes(i.kind)).map((i) => i.kind), ['reliquia', 'articolo'], 'prima la reliquia, poi ciò che ha fatto scattare');
  r = play(r.a, relic(2, { faster: 60 })); assert.deepEqual(r.won, [], 'migliorando il tempo non si ripete');
  r = play(r.a, relic(3)); assert.deepEqual(r.won, [], 'una sola di platino non basta'); assert.equal(relicsAt(r.a.giro, 3), 1); assert.deepEqual(play(r.a, relic(1)).won, [], 'rifarla peggio non cambia niente');
  assert.deepEqual(play(owner(2, 0), relic(1)).won, [], 'la dodicesima di zaffiro non basta'); assert.deepEqual(play(owner(1, 1), relic(2)).won, []);
});

test('la dodicesima di platino: tinta e titolo, e chi salta l\'oro prende tutto insieme', () => {
  let r = play(owner(3, 2), relic(3)); assert.deepEqual(r.won, [PLATINO, TITOLO], 'Oro puro lo aveva già'); assert.deepEqual(play(r.a, relic(3, { faster: 60 })).won, []);
  for (const last of [0, 1]) { r = play(owner(3, last), relic(3)); assert.deepEqual(r.won, [ORO, PLATINO, TITOLO]); }
  assert.deepEqual(prizesOf([{ account: 'x', seat: 0, items: r.items }]).map((p) => [p.kind, p.id]).slice(-3), [['articolo', 'paint:zecchino'], ['articolo', 'paint:platino'], ['titolo', 'imprendibile']], 'una scena per premio');
  assert.deepEqual(prizesOf([{ account: 'x', seat: 0, items: [{ kind: 'titolo', id: 'campione', n: 1, total: 1 }] }]), [], 'il titolo di chi vince il mondiale lo racconta il podio');
  assert.equal(titleName('imprendibile'), 'Imprendibile'); assert.ok(titlesOf(r.a).some((t) => t.id === 'imprendibile')); assert.ok(!titlesOf(owner(3, 2)).some((t) => t.id === 'imprendibile'));
  assert.equal(cleanAccount({ ...r.a, title: 'imprendibile' }).title, 'imprendibile'); assert.equal(cleanAccount({ ...owner(3, 2), title: 'imprendibile' }).title, '', 'senza le reliquie il titolo cade');
  const card = cardOf({ ...r.a, title: 'imprendibile' }, giroFor(r.a)); assert.deepEqual([card.relics, card.title], [3, 'imprendibile']);
  for (const i of [ORO, PLATINO, TITOLO]) { const [long, short] = giroWords[i.kind](i); assert.ok(long.length < 52 && short.length < 24, long); } assert.match(giroWords.titolo(TITOLO)[0], /Imprendibile/); assert.match(giroWords.titolo({ id: 'campione' })[0], /Giramondo/);
});

test('chi ha già le reliquie possiede le tinte subito, senza che nel salvataggio ci sia scritto', () => {
  const has = (a) => RELIC_PRIZES.map((p) => isOwned(a, `paint:${p.prize.id}`));
  assert.deepEqual([owner(1, 1), owner(3, 1), owner(2, 2), owner(3, 2), owner(3, 3), newAccount({ name: 'x' })].map(has), [[false, false], [false, false], [true, false], [true, false], [true, true], [false, false]]);
  const a = wear(owner(3, 3), IO, 'paint', 'platino'); assert.equal(lookFor(a, IO).paint, 'platino'); assert.deepEqual(a.garage.owned, []); assert.equal(lookFor({ ...a, giro: owner(3, 2).giro }, IO).paint, '');
  assert.equal(lookFor(wear(owner(3, 3), IO, 'paint', 'cangiante'), IO).paint, '', 'quella di chi vince tutto no');
  const b = owner(1, 1); for (const t of TRACKS.slice(0, 5)) b.giro.relics[t.id].grade = 2; b.giro.relics[TRACKS[0].id].grade = 3;
  assert.equal(wonHow(b, 'paint:zecchino'), 'Porta le 12 reliquie almeno a oro, a qualunque cilindrata: ne hai 5'); assert.equal(wonHow(b, 'paint:platino'), 'Porta le 12 reliquie a platino, a qualunque cilindrata: ne hai 1'); assert.equal(wonHow(b, 'paint:cangiante'), 'Vinci tutte le prove dell\'Avventura: ne hai 16 su 48');
  assert.deepEqual(canBuy({ ...b, wallet: { ...b.wallet, coins: 9999 } }, 'paint:zecchino'), { ok: false, price: 0, why: 'Porta le 12 reliquie almeno a oro, a qualunque cilindrata: ne hai 5' }); assert.equal(wonHow(newAccount({ name: 'x' }), 'paint:platino'), 'Porta le 12 reliquie a platino, a qualunque cilindrata: ne hai 0');
});

test('a 200cc una reliquia vale come alle altre cilindrate: il grado si migliora una volta sola', () => {
  const trophies = Object.fromEntries(TRACKS.map((t) => [t.id, true])), a = owner(2, 1, { trophies, final: 2 });
  const o = relic(2, { cc: 200 }), r = play(a, o); assert.equal(o.cc, 200); assert.deepEqual(r.won, [ORO]);
  assert.deepEqual(play(owner(2, 2, { trophies, final: 2 }), relic(2, { cc: 200 })).won, []);
});

test('la percentuale resta ferma a 101, e da lì si conta il platino', () => {
  const all = (grade, last) => ({ ...newGiro(), trophies: flags('trofeo'), rivals: flags('rivale'), tokens: flags('gettone'), crystals: flags('cristalli'), gems: flags('gemma'), final: 2, relics: owner(grade, last).giro.relics });
  const flags = (kind) => Object.fromEntries(EVENTS.filter((e) => e.kind === kind).map((e) => [eventOf(e.id).target, true]));
  assert.deepEqual([[2, 1], [2, 2], [3, 2], [3, 3]].map((g) => percent(all(...g))), [100, 101, 101, 101]); assert.deepEqual([0, 1, 2, 3].map((g) => relicsGrade(owner(g, g).giro)), [0, 1, 2, 3]); assert.deepEqual([relicsGrade(null), relicsAt(null, 1)], [0, 0]);
  assert.match(relicsLeft(3)[0], /3 su 12/); assert.equal(relicsLeft(12)[1], 'Hai preso tutto');
  assert.deepEqual(applyEvent(all(3, 3), { ...relic(3), complete: false }, 0).gained, []);
});

test('valgono anche a 50cc, e rifarla peggio non toglie né il grado né il premio', () => {
  const o = relic(2, { cc: 50 }); assert.equal(o.cc, 50); let r = play(owner(2, 1), o); assert.deepEqual(r.won, [ORO]);
  for (const worse of [relic(1), relic(1, { cc: 50 }), { ...relic(1), ticks: 1e6, rows: relic(1).rows.map((e) => ({ ...e, ticks: 1e6, crates: { ticks: 1e6 } })) }]) { r = play(r.a, worse); assert.deepEqual([r.won, r.a.giro.relics[LAST].grade, isOwned(r.a, 'paint:zecchino')], [[], 2, true]); }
});

test('un salvataggio con la tinta addosso ma senza le reliquie si apre lo stesso: la tinta non si vede e torna quando la si vince', () => {
  const old = cleanAccount(JSON.parse(JSON.stringify({ ...owner(2, 1), title: 'imprendibile', garage: { owned: ['paint:zecchino'], rarity: {}, looks: { [IO]: { paint: 'zecchino', hat: '' } } } })));
  assert.equal(old.title, ''); assert.equal(isOwned(old, 'paint:zecchino'), false); assert.equal(lookFor(old, IO).paint, '');
  assert.equal(lookFor(play(old, relic(2)).a, IO).paint, 'zecchino'); assert.equal(lookFor(old, B1).paint, '');
});
