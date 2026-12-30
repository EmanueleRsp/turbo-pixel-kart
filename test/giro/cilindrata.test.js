// La cilindrata dell'Avventura: si sceglie quando si vuole, vale in tutti i mondi e una vittoria vale uguale a ognuna. E i salvataggi di quando c'erano le difficoltà.
import '../menu/loader.mjs';
import { TERZO, BOSS, IO } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CRYSTALS, GIRO_CLASSES, LANDS, TRACKS } from '../../shared/constants.js';
import { EVENTS, eventConfig, eventOf, relicTimes } from '../../shared/giro/events.js';
import { applyEvent, cleanGiro, doneOf, honorsOf, newGiro, percent, refuseCc, setCc, suggestCc } from '../../shared/giro/rules.js';
import { articleOf, isOwned, wonHow } from '../../shared/garage.js';
import { titleName, titlesOf } from '../../shared/progress/feats.js';
import { cardOf, cleanCard } from '../../shared/net/card.js';
const { rewardsFor } = await import('../../client/game/rewards.js');
const { cleanAccount, newAccount } = await import('../../client/game/account.js');
const { cupSkill } = await import('../../client/game/setup.js');
const [B1, B2, B3, BF] = BOSS;
const CCS = [50, 100, 150, 200], STORY = EVENTS.filter((e) => ['trofeo', 'rivale', 'finale'].includes(e.kind)).map((e) => e.id);

let n = 0;
/** L'esito di una prova a una cilindrata. `grade`: quale tempo si batte nelle reliquie, 0 per perdere. */
function outcomeOf(id, cc, { grade = 1, faster = 0 } = {}) {
  const e = eventOf(id), people = [{ id: 'g1', name: 'Lia', char: IO, body: 'classico' }], c = eventConfig(id, { cc, players: people, race: 3 });
  const ticks = e.kind === 'reliquia' ? (relicTimes(e.target, c.cc)[grade - 1] ?? 99999) - faster : 6000, ok = grade > 0;
  const rows = c.players.map((p, idx) => ({ idx, id: p.id, char: p.char, body: p.body, bot: p.bot, drove: p.bot ? 0 : 1, seat: p.bot ? -1 : 0, rank: p.bot ? 5 : ok ? 1 : 6, finished: true, ticks, laps: [2000, 2000, 2000], coins: 0,
    letters: 3, crates: { ticks }, crystals: ok ? CRYSTALS : 3, cup: { place: ok ? 1 : 4, points: 60 } }));
  return { v: 1, id: `r${++n}`, kind: 'solo', mode: c.mode, rules: c.rules, trackId: c.trackId, cc: c.cc, laps: c.laps ?? 3, complete: true, ticks: 6000, skill: 'normale', context: { event: id, ...(e.kind === 'gemma' ? { cup: { id, race: 4, last: true } } : {}) }, rows };
}
/** Un account che gioca: ogni prova passa dalla ricompensa vera, monete comprese. */
const play = (account, id, cc, more) => { const o = outcomeOf(id, cc, more), row = o.rows.find((r) => r.seat === 0), { change, items } = rewardsFor(account, o, row); return { account: { ...account, ...change }, items }; };
const prizes = (items) => items.filter((i) => ['titolo', 'articolo'].includes(i.kind)).map((i) => i.id);
const all = (account, ids, cc) => ids.reduce((a, id) => play(a, id, cc).account, account);
const start = () => newAccount({ name: 'Lia' });

test('le quattro cilindrate sono aperte da subito e valgono in tutti i mondi, con gli avversari delle coppe', () => {
  assert.equal(newGiro().cc, 100); assert.deepEqual(GIRO_CLASSES.map((c) => c.cc), CCS);
  for (const cc of CCS) {
    assert.equal(setCc(newGiro(), cc).cc, cc);
    for (const e of EVENTS) assert.equal(eventConfig(e.id, { cc, players: [{ id: 'g1', char: IO }] }).cc, cc, e.id);
  }
  assert.equal(setCc(newGiro(), 125).cc, 100);
  for (const c of GIRO_CLASSES) assert.equal(c.skill, cupSkill(String(c.cc)));
});

test('una vittoria vale uguale a ogni cilindrata: rivincerla più forte non ripaga niente', () => {
  const a = play(start(), 'trofeo:prato', 50).account, r = play(a, 'trofeo:prato', 200);
  assert.deepEqual([prizes(r.items), r.account.giro], [[], a.giro]); assert.equal(r.items.some((i) => i.kind === 'monete' && i.id !== 'gara'), false);
  assert.equal(percent(play(start(), 'trofeo:prato', 50).account.giro), percent(play(start(), 'trofeo:prato', 200).account.giro));
});

test('reliquie: un grado solo, il migliore, e il tempo migliore di ogni cilindrata', () => {
  const id = 'reliquia:ghiaccio';
  let a = start(); a.giro = { ...newGiro(), rivals: { [B1]: true, [B2]: true } };
  a = play(a, id, 100, { grade: 3 }).account; const { grade, ticks } = a.giro.relics.ghiaccio;
  a = play(a, id, 200).account; assert.deepEqual([a.giro.relics.ghiaccio.grade, a.giro.relics.ghiaccio.ticks, doneOf(a.giro, id)], [grade, ticks, 3]);
  const at200 = a.giro.relics.ghiaccio.times[200]; a = play(a, id, 200, { faster: 60 }).account;
  assert.deepEqual(a.giro.relics.ghiaccio.times, { 100: ticks, 200: at200 - 60 });
  assert.deepEqual(cleanGiro(JSON.parse(JSON.stringify(a.giro))), a.giro);
});

test('dopo tre sconfitte di fila su una prova mai vinta si propone la cilindrata subito sotto, mai sotto 50', () => {
  const lose = (g, k = 3, id = 'trofeo:spiaggia') => { let a = { ...start(), giro: g }; for (let i = 0; i < k; i++) a = play(a, id, g.cc, { grade: 0 }).account; return a.giro; };
  assert.equal(suggestCc(lose(setCc(newGiro(), 200), 2), 'trofeo:spiaggia'), null);
  for (const [cc, below] of [[200, 150], [150, 100], [100, 50], [50, null]]) assert.equal(suggestCc(lose(setCc(newGiro(), cc)), 'trofeo:spiaggia'), below, `${cc}`);
  // Chi scende e perde ancora se la sente proporre dopo altre tre; chi rifiuta non più.
  let g = lose(setCc(newGiro(), 200)); g = setCc(g, 150); assert.equal(suggestCc(lose(g, 1), 'trofeo:spiaggia'), null); assert.equal(suggestCc(lose(g, 3), 'trofeo:spiaggia'), 100);
  assert.equal(suggestCc(refuseCc(lose(setCc(newGiro(), 200))), 'trofeo:spiaggia'), null);
  const had = play(start(), 'trofeo:prato', 200).account.giro; assert.deepEqual(lose(had, 3, 'trofeo:prato').losses, {}, 'una prova già vinta non conta');
});

test('il titolo Fuoriclasse va a chi vince la rivincita, la tinta Cangiante a chi vince tutte le prove', () => {
  let a = all(start(), STORY, 50); assert.deepEqual(honorsOf(a.giro), []); assert.equal(titlesOf(a).some((t) => t.id === 'fuoriclasse'), false);
  a = all(a, TRACKS.map((t) => `reliquia:${t.id}`), 50);
  let r = play(a, `rivincita:${BF}`, 50); a = r.account; assert.deepEqual(prizes(r.items), ['fuoriclasse']); assert.deepEqual(honorsOf(a.giro), ['rivincita']);
  assert.equal(titleName('fuoriclasse'), 'Fuoriclasse'); assert.equal(cleanAccount({ ...a, title: 'fuoriclasse' }).title, 'fuoriclasse'); assert.equal(cleanAccount({ ...start(), title: 'fuoriclasse' }).title, ''); assert.ok(!a.title, 'il titolo lo sceglie chi gioca');
  const rest = EVENTS.map((e) => e.id).filter((id) => !doneOf(a.giro, id));
  a = all(a, rest.slice(0, -1), 100); assert.equal(isOwned(a, 'paint:cangiante'), false); assert.match(wonHow(a, 'paint:cangiante'), /ne hai 47 su 48$/);
  r = play(a, rest.at(-1), 200); a = r.account; assert.ok(prizes(r.items).includes('paint:cangiante')); assert.equal(isOwned(a, 'paint:cangiante'), true);
  assert.equal(articleOf('paint:cangiante').won, 'Vinci tutte le prove dell\'Avventura');
  const card = cleanCard(cardOf({ ...a, title: 'fuoriclasse' }, { honors: honorsOf(a.giro) })); assert.deepEqual([card.title, card.honors], ['fuoriclasse', ['rivincita', 'tutto']]);
});

/** Un salvataggio di quando c'erano le difficoltà: le vittorie di `ids` annotate a quella andatura. */
const before = (pace, ids, c, more = {}) => ({ v: 1, pace, land: LANDS[0].id, by: { [pace]: Object.fromEntries(ids.map((id) => [id, { n: 1, c, ...(id.startsWith('reliquia') && { t: 5000 }) }])) }, ...more });

test('un salvataggio di prima: la difficoltà diventa cilindrata, le vittorie restano e i premi avuti anche', () => {
  for (const [pace, cc] of [['tranquilla', 50], ['normale', 100], ['svelta', 150], ['duecento', 200]]) assert.equal(cleanGiro({ pace }).cc, cc);
  const trophies = Object.fromEntries(TRACKS.map((t) => [t.id, true]));
  const hard = cleanGiro(before('svelta', STORY, 150, { trophies, final: 1, relics: { prato: { grade: 1, ticks: 5000 } } }));
  assert.deepEqual([hard.kept, honorsOf(hard), hard.trophies, 'by' in hard, 'pace' in hard], [{ rivincita: true }, ['rivincita'], trophies, false, false]);
  const top = cleanGiro(before('duecento', STORY, 200, { trophies, final: 1 })); assert.deepEqual(honorsOf(top), ['rivincita', 'tutto']);
  assert.equal(isOwned({ ...start(), giro: top }, 'paint:cangiante'), true); assert.deepEqual(cleanGiro(JSON.parse(JSON.stringify(top))), top, 'il premio resta anche alla lettura dopo');
  // La rivincita a Difficile valeva per il boss finale.
  assert.deepEqual(cleanGiro(before('svelta', [...STORY.slice(0, -1), `rivincita:${BF}`], 150, { final: 2 })).kept, { rivincita: true });
  assert.deepEqual(cleanGiro(before('svelta', STORY.slice(1), 150)).kept, {});
  const relics = cleanGiro(before('normale', ['reliquia:prato'], 100, { relics: { prato: { grade: 2, ticks: 4000 } } })).relics.prato;
  assert.deepEqual(relics, { grade: 2, ticks: 4000, times: { 100: 5000 } });
});

test('le vecchie ripartenze: si continua alla difficoltà che si stava giocando', () => {
  const old = { pace: 'tranquilla', run: 'svelta', runs: { svelta: { land: LANDS[1].id } }, final: 1, trophies: { prato: true } };
  const read = cleanGiro(old); assert.deepEqual([read.cc, 'run' in read, 'runs' in read, read.trophies], [150, false, false, { prato: true }]);
  assert.equal(cleanGiro({ ...old, run: '' }).cc, 50);
});

test('un salvataggio di una versione più nuova non perde niente; quello rovinato si ripulisce', () => {
  const a = { ...all(start(), STORY, 100), nuovo: { x: 1 } }; a.giro = { ...a.giro, domani: [1, 2] };
  const b = cleanAccount(JSON.parse(JSON.stringify(a))); assert.deepEqual(b, cleanAccount(b)); assert.deepEqual([b.nuovo, b.giro.domani], [{ x: 1 }, [1, 2]]);
  const bad = cleanGiro(JSON.parse(`{"cc":"tanta","pace":"x","land":"luna","kept":{"boh":true,"tutto":1},"relics":{"prato":{"grade":1,"ticks":9,"times":{"125":3,"100":"no","150":8}}},"by":{"svelta":{"trofeo:prato":5,"reliquia:prato":{"n":1,"c":"x"}},"normale":3}}`));
  assert.deepEqual([bad.cc, bad.land, bad.kept, bad.relics], [100, LANDS[0].id, {}, { prato: { grade: 1, ticks: 9, times: { 150: 8 } } }]);
  assert.deepEqual(honorsOf({ v: 1, gems: { verde: true } }), []); assert.deepEqual(honorsOf(null), []);
  // Il salvataggio più pieno possibile sta largo nel file che si porta via.
  const full = Object.fromEntries(TRACKS.map((t) => [t.id, { grade: 3, ticks: 123456, times: Object.fromEntries(CCS.map((cc) => [cc, 123456])) }]));
  assert.ok(JSON.stringify(full).length < 2000 && TERZO);
});
