// Il biglietto da visita in LAN: ciò che arriva non è mai ciò che si mostra. Dati malformati, enormi e falsi.
import '../menu/loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { CARD_CHAR, CHARACTERS, CUPS, GIRO_PRIZES, KARTS, TRACKS } from '../../shared/constants.js';
import { LIMITS, STAGE } from '../../shared/net/protocol.js';
import { cardOf, cleanCard, earnedLook } from '../../shared/net/card.js';
import { FEATS } from '../../shared/progress/feats.js';
import { hashCode } from '../../shared/hash.js';
import { cleanLook } from '../../shared/look.js';
import { createRace } from '../../shared/sim/race.js';
import { createGameServer } from '../../server/app.js';
import { createTestClient, stopAll } from './client.js';
import { sleep, until } from './helpers.js';
const { newAccount } = await import('../../client/game/account.js');

const root = fileURLToPath(new URL('../../', import.meta.url)), A = 'annaannaannaanna', B = 'brunobrunobruno1';
const KEYS = ['title', 'races', 'wins', 'lanRaces', 'lanWins', 'cups', 'medals', 'feats', 'karts', 'giro', 'honors', 'relics', CARD_CHAR, 'body'];
const EMPTY = { title: '', races: 0, wins: 0, lanRaces: 0, lanWins: 0, cups: [0, 0, 0], medals: [0, 0, 0, 0], feats: [], karts: [], giro: 0, honors: [], relics: 0, [CARD_CHAR]: '', body: '' };
const prizes = KARTS.filter((k) => k.unlock).map((k) => k.id);
/** Vera qualunque cosa ci sia entrata: solo campi noti, quantità possibili, niente che si contraddica. */
function sound(c) {
  assert.deepEqual(Object.keys(c), KEYS); const sum = (l) => l.reduce((a, b) => a + b, 0), ints = [c.relics, c.races, c.wins, c.lanRaces, c.lanWins, c.giro, ...c.cups, ...c.medals];
  assert.ok(ints.every((n) => Number.isInteger(n) && n >= 0 && n < 100_000)); assert.ok(c.wins <= c.races && c.lanRaces <= c.races && c.lanWins <= Math.min(c.wins, c.lanRaces)); assert.ok(c.giro <= 101);
  assert.ok(c.cups.length === 3 && sum(c.cups) <= CUPS.length * 5 && c.medals.length === 4 && sum(c.medals) <= TRACKS.length);
  assert.ok(c.feats.every((id) => FEATS.some((f) => f.id === id)) && new Set(c.feats).size === c.feats.length); assert.ok(c.karts.every((id) => prizes.includes(id))); assert.ok(c.honors.every((id) => GIRO_PRIZES.some((k) => k.id === id))); assert.ok(c.title === '' || c.feats.includes(c.title) || (c.title === 'fuoriclasse' && c.honors.includes('rivincita')) || (c.title === 'imprendibile' && c.relics === 3)); assert.ok(c.relics <= 3);
  assert.ok(JSON.stringify(c).length < 700);
}

test('la scheda di un account onesto arriva identica e ci sta sempre in un messaggio', () => {
  const a = newAccount({ name: 'Anna' }); assert.deepEqual(cardOf(a), EMPTY);
  Object.assign(a, { title: 'fulmine', feats: Object.fromEntries(FEATS.map((f) => [f.id, true])), medals: Object.fromEntries(TRACKS.map((t, i) => [t.id, (i % 4) + 1])), trophies: Object.fromEntries(CUPS.flatMap((c) => ['50', '100', '150', '200', 'specchio'].map((k) => [`${c.id}:${k}`, { rank: 1, stars: 3, points: 60 }]))) });
  a.stats = { ...a.stats, races: 90_000, wins: 80_000, lanRaces: 70_000, lanWins: 60_000, byChar: { [CHARACTERS[3].id]: { n: 5, w: 1 } }, byBody: { classico: { n: 5, w: 1 } } };
  const card = cardOf(a, { giro: 101, karts: prizes, honors: GIRO_PRIZES.map((p) => p.id), relics: 3 }); sound(card); assert.deepEqual(cleanCard(card), card); assert.deepEqual(cleanCard(JSON.parse(JSON.stringify(card))), card);
  assert.deepEqual([card.title, card.feats.length, card.giro, card[CARD_CHAR], card.karts, card.cups], ['fulmine', 12, 101, CHARACTERS[3].id, prizes, [CUPS.length * 5, 0, 0]]);
  assert.ok(JSON.stringify({ t: 'card', card }).length <= LIMITS.json, 'il messaggio più pieno possibile'); assert.ok(!JSON.stringify(card).includes(a.code), 'il codice non c\'è');
});

test('dati malformati: si ricostruisce ciò che si può, il resto è vuoto', () => {
  for (const v of [null, undefined, 3, 'x', true, [], [1, 2]]) assert.equal(cleanCard(v), null, String(v));
  for (const v of [{}, { wins: '12', races: null, cups: 'oro', medals: { 0: 3 }, feats: 'fulmine', karts: 7, giro: 'tutto', [CARD_CHAR]: {}, body: [] }, { races: NaN, wins: Infinity, cups: [NaN, null, {}], medals: [[], 'x'], feats: [null, {}, 3], title: {} }]) { const c = cleanCard(v); sound(c); assert.deepEqual(c, EMPTY); }
  const c = cleanCard({ races: 10.9, wins: 3.2, lanRaces: -4, cups: [1], medals: [0, 2, 0, 0, 9, 9], feats: ['fulmine', 'fulmine', 'inventata'], title: 'fulmine' }); sound(c);
  assert.deepEqual([c.races, c.wins, c.lanRaces, c.cups, c.medals, c.feats, c.title], [10, 3, 0, [1, 0, 0], [0, 2, 0, 0], ['fulmine'], 'fulmine']);
  // Il titolo dell'Avventura passa solo col suo premio.
  assert.deepEqual(['rivincita', 'tutto'].map((id) => cleanCard({ honors: [id, 'inventato'], title: 'fuoriclasse' })).map((k) => [k.honors, k.title]), [[['rivincita'], 'fuoriclasse'], [['tutto'], '']]);
});

test('titolo e tinte delle reliquie: valgono solo se la scheda li giustifica, e chi non manda il campo non perde altro', () => {
  assert.deepEqual([3, 2, 0, undefined, '3', NaN, 99].map((relics) => cleanCard({ relics, title: 'imprendibile', races: 4 })).map((k) => [k.relics, k.title, k.races]), [[3, 'imprendibile', 4], [2, '', 4], [0, '', 4], [0, '', 4], [0, '', 4], [0, '', 4], [3, 'imprendibile', 4]]);
  const old = cleanCard({ races: 9, crowns: ['svelta'], title: 'fuoriclasse', giro: 101 }); assert.deepEqual([old.title, old.honors, old.relics, old.races], ['', [], 0, 9], 'la scheda di una versione di prima si legge lo stesso');
  const paint = (id, card) => earnedLook(cleanLook({ paint: id, livery: 'fiamme' }), card && cleanCard(card)), worn = (id, card) => paint(id, card).paint;
  assert.deepEqual([worn('zecchino', { relics: 2 }), worn('zecchino', { relics: 1 }), worn('platino', { relics: 2 }), worn('platino', { relics: 3 }), worn('zecchino', { relics: 3 })], ['zecchino', '', '', 'platino', 'zecchino']);
  assert.deepEqual([worn('cangiante', { honors: ['tutto'] }), worn('cangiante', { honors: ['rivincita'], relics: 3 }), worn('cangiante', null), worn('oro', null), worn('', null)], ['cangiante', '', '', 'oro', '']);
  assert.equal(paint('cangiante', null).livery, 'fiamme', 'il resto del vestito resta');
});

test('dati falsi o enormi: numeri impossibili tagliati, contraddizioni tolte, campi estranei perduti', () => {
  const c = cleanCard({ races: 5, wins: 900, lanRaces: 50, lanWins: 50, cups: [9999, 9999, 9999], medals: [1e9, 1e9, 1e9, 1e9], giro: 5000, feats: [], title: 'campione', karts: ['classico', 'astronave', ...prizes], [CARD_CHAR]: 'fenice', body: '__proto__', name: 'Un altro', code: A, admin: true, duels: { [A]: [9, 9] } });
  sound(c); assert.deepEqual([c.wins, c.lanRaces, c.giro, c.title, c[CARD_CHAR], c.body, c.karts], [5, 5, 101, '', '', '', prizes]);
  const huge = { races: 1e300, feats: Array.from({ length: 1e5 }, () => 'x'.repeat(50)).concat('fulmine'), medals: Array(1e5).fill(1), karts: Array(1e5).fill(prizes[0] || 'x') }, t0 = performance.now(), big = cleanCard(huge);
  sound(big); assert.deepEqual(big.feats, []); assert.equal(big.races, 99_999); assert.ok(performance.now() - t0 < 60);
  const evil = cleanCard(JSON.parse('{"__proto__":{"races":9,"admin":true},"constructor":1,"toString":2,"feats":["__proto__","constructor"],"title":"constructor"}')); sound(evil); assert.equal({}.admin, undefined); assert.equal(Object.getPrototypeOf(evil), Object.prototype);
});

async function start(t) {
  const app = createGameServer({ root, sim: { createRace }, times: { after: 200 } }), port = await app.listen(0, '127.0.0.1');
  t.after(() => { stopAll(); return app.close(); });
  return { port, room: app.room };
}
/** Tutti i messaggi di un tipo che un client ha ricevuto. */
const got = (c, type) => c.raw.filter((r) => typeof r === 'string' && r[0] === '{').map((r) => JSON.parse(r)).filter((m) => m.t === type);

test('in stanza: la scheda si chiede, arriva ripulita, e nello stato di tutti va solo il titolo', async (t) => {
  const { port, room } = await start(t), a = await createTestClient(port, { name: 'Anna', code: A }).join(), b = await createTestClient(port, { name: 'Bruno', code: B }).join();
  const id = (name) => [...room.members.values()].find((m) => m.name === name).id;
  b.send({ t: 'card?', id: id('Anna') }); await until(() => got(b, 'card').length, 2000, 'risposta senza scheda'); assert.deepEqual(got(b, 'card')[0], { t: 'card', id: id('Anna'), card: null, tag: hashCode(A) });
  a.send({ t: 'card', card: { races: 9, wins: 4, feats: ['fulmine'], title: 'fulmine', code: A, segreto: 'x', medals: [99, 0, 0, 0] } }); await until(() => room.state().members[0].title === 'fulmine', 2000, 'titolo in stanza');
  await until(() => got(b, 'room').some((m) => m.members.some((x) => x.title === 'fulmine')), 2000, 'titolo a tutti');
  b.send({ t: 'card?', id: id('Anna') }); await until(() => got(b, 'card').length === 2, 2000, 'risposta'); const { card } = got(b, 'card')[1]; sound(card); assert.deepEqual([card.races, card.wins, card.medals[0], card.title], [9, 4, TRACKS.length, 'fulmine']);
  const text = b.raw.filter((r) => typeof r === 'string').join(); assert.ok(!text.includes(A) && !text.includes('segreto'), 'niente codice e niente campi estranei'); assert.ok(!got(b, 'room').some((m) => JSON.stringify(m).includes('"feats"')), 'la scheda non sta nello stato');
  assert.equal(got(a, 'card').length, 0, 'solo a chi l\'ha chiesta');
});

test('in stanza e in gara: una tinta vinta si vede quando arriva la scheda che la giustifica, a chi non ce l\'ha no', async (t) => {
  const { port, room } = await start(t), look = cleanLook({ paint: 'cangiante' }), a = await createTestClient(port, { name: 'Anna', code: A, look }).join(), b = await createTestClient(port, { name: 'Bruno', code: B, look }).join(), paints = () => room.state().members.map((m) => m.paint);
  assert.deepEqual(paints(), ['', '']); a.send({ t: 'card', card: { honors: ['tutto'] } }); b.send({ t: 'card', card: { honors: ['rivincita'], relics: 3 } }); await until(() => paints()[0] === 'cangiante', 2000, 'tinta in stanza'); await sleep(100); assert.deepEqual(paints(), ['cangiante', '']);
  a.send({ t: 'start', force: true }); await until(() => room.stage !== STAGE.LOBBY, 9000, 'partenza'); assert.deepEqual(room.match.race.config.players.filter((p) => !p.bot).map((p) => [p.name, p.paint]).sort(), [['Anna', 'cangiante'], ['Bruno', '']]);
});

test('in stanza: spazzatura, richieste di chi non c\'è e messaggi enormi non fanno cadere nessuno', async (t) => {
  const { port, room } = await start(t), a = await createTestClient(port, { name: 'Anna', code: A }).join(), b = await createTestClient(port, { name: 'Bruno', code: B }).join();
  for (const card of [null, 'x', 7, [], { feats: { length: 1e9 } }, { cups: [{}, [], 'x'] }]) a.send({ t: 'card', card });
  for (const id of [999, -1, null, 'x', {}, '__proto__']) a.send({ t: 'card?', id });
  // Oltre il limite di un messaggio non lo si legge nemmeno: si chiude il collegamento di chi l'ha mandato, e solo quello.
  const c = await createTestClient(port, { name: 'Carlo' }).join(), of = (name) => [...room.members.values()].find((x) => x.name === name); c.send({ t: 'card', card: { feats: Array(5000).fill('fulmine'), title: 'fulmine' } });
  await until(() => !of('Carlo')?.conn, 2000, 'chiusura'); assert.equal(of('Carlo')?.card ?? null, null); c.stop();
  await sleep(200); assert.equal(got(a, 'card').length, 0); const m = of('Anna'); assert.ok(m.conn, 'Anna è ancora dentro'); sound(m.card); assert.deepEqual(m.card, EMPTY);
  // La gara parte lo stesso, col titolo di chi ce l'ha e senza lasciare in giro altro.
  a.send({ t: 'card', card: { feats: ['fulmine'], title: 'fulmine' } }); await sleep(150); a.send({ t: 'start', force: true }); await until(() => room.stage !== STAGE.LOBBY, 9000, 'partenza');
  assert.deepEqual(room.match.race.config.players.filter((p) => !p.bot).map((p) => [p.name, p.title]).sort(), [['Anna', 'fulmine'], ['Bruno', '']]);
});
