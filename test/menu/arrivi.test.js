// La tabella d'arrivo viva: i tempi compaiono man mano, i punti sono quelli di quando si va avanti, i premi si scrivono una volta.
import { IO, PILOTI } from '../own.js';
import './loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { MODE, PHASE, POINTS } from '../../shared/constants.js';
import { initBot, thinkBot } from '../../shared/sim/ai.js';
const { createLocalSession } = await import('../../client/game/local-session.js');
const { collectResults, endText, refreshResults, createResults } = await import('../../client/ui/results.js');
const { createCup, finishers, racingIds } = await import('../../client/game/cup.js');

const players = (n, humans) => Array.from({ length: n }, (_, i) => ({ id: i < humans ? `g${i + 1}` : `b${i}`, name: `P${i}`, char: PILOTI[i % 4], body: 'classico', bot: i >= humans, skill: 0.25 + i * 0.06 }));
function race(config = {}, { humans = 1, n = 8 } = {}) {
  const s = createLocalSession({ trackId: 'prato', mode: MODE.RACE, cc: 150, laps: 1, seed: 5, items: false, players: players(n, humans), ...config }, Array.from({ length: humans }, (_, i) => i));
  let t = 0; s.update(0);
  for (const i of s.localIdxs) initBot(s.race, s.race.karts[i]);
  s.run = (more, until = () => false) => { for (let i = 0; i < more * 60 && !until(); i++) { for (const j of s.localIdxs) if (!s.race.karts[j].finished) s.setInput(j, thinkBot(s.race, s.race.karts[j])); s.update((t += 1000 / 60)); } };
  s.run(300, () => s.race.isOver()); assert.ok(s.race.isOver());
  return s;
}
const rising = (rows) => { const times = rows.filter((r) => r.ticks).map((r) => r.ticks); assert.deepEqual(times, [...times].sort((a, b) => a - b), 'tempi crescenti'); assert.ok(rows.slice(times.length).every((r) => !r.ticks), 'chi non ha il tempo sta in fondo'); };

for (const humans of [1, 3]) test(`la tabella si completa da sola, con ${humans} a questo schermo`, () => {
  const s = race({}, { humans }), data = collectResults(s, {}), mine = data.rows.filter((r) => r.local).map((r) => [r.id, r.pos, r.ticks, r.points]);
  const missing = data.rows.filter((r) => r.racing).length; assert.ok(missing > 1, 'servono kart ancora in pista'); rising(data.rows);
  let came = 0;
  s.run(90, () => { const now = refreshResults(data); came += now.length; for (const r of now) assert.equal(r.ticks, s.race.karts[r.idx].lateTick - s.goTick, 'il tempo dal via'); if (now.length) rising(data.rows); return !data.rows.some((r) => r.racing); });
  assert.equal(came, missing); assert.ok(data.rows.every((r) => r.ticks)); assert.deepEqual(data.rows.map((r) => r.pos), data.rows.map((_, i) => i + 1)); assert.deepEqual(data.rows.map((r) => r.points), POINTS.slice(0, data.rows.length));
  assert.deepEqual(data.rows.filter((r) => r.local).map((r) => [r.id, r.pos, r.ticks, r.points]), mine, 'le persone non cambiano posto');
  assert.equal(refreshResults(data).length, 0, 'ognuno arriva una volta sola');
});

test('aperta tardi, la tabella ha già chi è arrivato nel frattempo; a eliminazione e in battaglia non cambia', () => {
  const s = race(), order = s.race.standings(); s.run(60, () => s.race.karts.every((k) => k.finished || k.lateTick));
  const data = collectResults(s, {}); assert.ok(data.rows.every((r) => r.ticks && !r.racing)); rising(data.rows);
  assert.deepEqual(s.race.standings(), order, 'l\'esito legge la classifica della bandiera'); assert.equal(s.outcome({ id: 'x', kind: 'solo', people: [{ idx: 0, seat: 0 }] }).rows.find((r) => r.idx === 0).rank, order.indexOf(0) + 1);
  for (const config of [{ mode: MODE.BATTLE }, { mode: MODE.RACE, rules: { knockout: true } }]) {
    const karts = [0, 1].map((idx) => ({ idx, id: `k${idx}`, name: 'K', char: IO, body: 'classico', bot: !!idx, finished: !idx, finishTick: 10, lapTimes: idx ? [] : [10] }));
    const fake = { localIdxs: [0], track: { id: 'prato' }, race: { phase: PHASE.FINISHED, config, karts, standings: () => [0, 1] } }, d = collectResults(fake, {});
    karts[1].lateTick = 20; assert.equal(refreshResults(d).length, 0); assert.equal(d.rows[1].ticks, 0);
  }
});

test('senza un tempo la riga dice perché: ritirato, eliminato, ancora in pista, o rimasto l\'ultimo in gara', () => {
  const s = race(), data = collectResults(s, {}), row = (over) => ({ ticks: 0, quit: false, out: 0, racing: false, human: true, ...over }), ko = { session: { race: { config: { rules: { knockout: true } } } } };
  for (const [i, r] of data.rows.entries()) assert.ok(endText(data, r, i).length > 0);
  assert.deepEqual([row({ quit: true }), row({ out: 2 }), row({ racing: true, human: false }), row()].map((r) => endText(data, r, 3)), ['Ritirato', 'Fuori al giro 2', 'In pista', 'Non arrivato']);
  assert.equal(endText(ko, row(), 0), 'Ultimo in gara'); assert.equal(endText(data, row(), 0), 'Non arrivato');
});

test('a schermo: il tempo nuovo resta in evidenza un attimo e la riga scivola al suo posto', () => {
  const s = race(), data = collectResults(s, {}), sounds = [], keys = { ok: false };
  const input = { menu: () => ({ ok: keys.ok }), pointer: () => ({}), flush() {}, device: 'keyboard' }, app = new Proxy({ art: {}, input, audio: { sfx: (n) => sounds.push(n) }, chrome: {} }, { get: (o, k) => o[k] });
  const ui = createResults(app); ui.show(data, [{ id: 'next', go() {} }]);
  let seen = null;
  s.run(90, () => { ui.update(1 / 60); seen ||= data.rows.find((r) => r.fresh > 0) || null; return !!seen; });
  assert.ok(seen); assert.ok(seen.ticks > 0); assert.ok(sounds.length > 0);
  s.run(90, () => { ui.update(1 / 60); return !data.rows.some((r) => r.racing); });
  for (let i = 0; i < 200; i++) ui.update(1 / 60);
  assert.ok(data.rows.every((r, i) => r.fresh === 0 && r.at === i));
  // Andati avanti con la coppa in bilico: la tabella si ferma, si leggono i premi e poi si prosegue da soli.
  const two = race(), held = collectResults(two, {}), names = held.rows.map((r) => r.id), go = () => {}; ui.show(held, [{ id: 'next', go() {} }]); ui.part(go);
  let left = null, n = 0; two.run(30, () => { n++; left = ui.update(1 / 60); return !!left; });
  assert.equal(left, go); for (let i = 0; i < 30; i++) assert.equal(ui.update(1 / 60), null, 'si prosegue una volta sola'); assert.ok(n > 60 && n < 150, `${n} passi`); assert.deepEqual(held.rows.map((r) => r.id), names); assert.ok(held.rows.some((r) => r.racing));
});

test('coppa: contano i posti di quando si va avanti, e l\'esito li vede uguali', () => {
  const drivers = players(6, 1), cup = createCup({ cupId: 'saetta', cls: '150', drivers }), out = (ids, racing = []) => ({ rows: ids.map((id) => ({ id, racing: racing.includes(id) })) });
  const flag = out(['b1', 'g1', 'b2', 'b3', 'b4', 'b5'], ['b2', 'b3', 'b4', 'b5']);
  assert.deepEqual([finishers(flag).length, racingIds(flag)], [6, ['b2', 'b3', 'b4', 'b5']]);
  assert.equal(cup.undecided(finishers(flag), racingIds(flag)), false, 'il trofeo si dà solo all\'ultima gara'); assert.deepEqual(cup.closing(finishers(flag)), { cup: { id: 'saetta', cls: '150', race: 1, last: false }, table: null });
  assert.equal(cup.raceN, 0, 'chiudere l\'esito non somma i punti');
  cup.addResults(['b1', 'g1', 'b4', 'b2', 'b3', 'b5']); assert.equal(cup.standings().find((r) => r.driver.id === 'b4').points, POINTS[2]);
  cup.addResults(['g1', 'b1', 'b4', 'b2', 'b3', 'b5']); cup.addResults(['b4', 'g1', 'b1', 'b2', 'b3', 'b5']);
  // g1 39, b1 37, b4 35: arrivato quarto g1 ne ha 48, e chi è ancora in pista non può raggiungerlo.
  const last = ['b2', 'b3', 'b5', 'g1', 'b1', 'b4']; assert.equal(cup.undecided(last, ['b1', 'b4']), false);
  const { table, cup: about } = cup.closing(last); assert.deepEqual([about.race, about.last], [4, true]);
  cup.addResults(last); assert.deepEqual(table, cup.table(), 'l\'esito e il podio dicono la stessa cosa'); assert.ok(cup.done);
  // b1 42, g1 39: g1 arriva secondo e ne ha 51. Se b1 è terzo la coppa è sua, se è ultimo no.
  const close = createCup({ cupId: 'saetta', cls: '150', drivers }); for (const [a, b] of [['b1', 'g1'], ['b1', 'g1'], ['g1', 'b1']]) close.addResults([a, b, 'b2', 'b3', 'b4', 'b5']);
  assert.equal(close.undecided(['b2', 'g1', 'b1', 'b3', 'b4', 'b5'], ['b1', 'b3', 'b4', 'b5']), true); assert.equal(close.undecided(['b2', 'g1', 'b1', 'b3', 'b4', 'b5'], ['b3', 'b4', 'b5']), false, 'arrivato b1 è deciso');
  assert.deepEqual([close.closing(['b2', 'g1', 'b1', 'b3', 'b4', 'b5']).table.g1.place, close.closing(['b2', 'g1', 'b3', 'b4', 'b5', 'b1']).table.g1.place], [2, 1]);
});
