// Guida delle terre: parole, premi e stato delle prove ricavati dal Giro.
import './loader.mjs';
import { BOSS, nomeDi } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { giroDiProva, regoleDiProva } from './giro-prova.js';
const { LANDS, CUPS } = await import('../../shared/constants.js');
const { getTrack } = await import('../../shared/track/index.js');
const { createGuide, describe, eventsOf, taken } = await import('../../client/game/land-guide.js');
const { signOf } = await import('../../client/art/signs.js');
const rules = await import('../../shared/giro/rules.js');
const [B1, B2, B3, BF] = BOSS;
const guide = (more) => createGuide(giroDiProva(more), regoleDiProva);

test('ogni prova di ogni terra ha titolo, obiettivo e premio', () => {
  let n = 0;
  for (const { id } of LANDS) for (const g of getTrack(id).portals) for (const e of g.events) {
    const d = describe(e); n++;
    for (const k of ['title', 'label', 'goal', 'prize', 'color']) assert.ok(d[k] && !/undefined|null/.test(d[k]), `${e}: ${k} = ${d[k]}`);
    assert.equal(d.land, id, e);
  }
  assert.equal(n, 48);
  for (const { id } of LANDS) { const e = eventsOf(id), all = [...e.tracks.flat(), ...e.others, ...e.hall].sort(); assert.deepEqual(all, getTrack(id).portals.flatMap((g) => g.events).sort(), 'elenco e portali dicono le stesse prove'); }
});

test('una partita nuova ha qualcosa da fare e il resto dice che cosa manca', () => {
  const g = guide(), open = getTrack('terracasa').portals.map((p) => g.gate(p)).filter((q) => q.open);
  assert.ok(open.length >= 1);
  assert.equal(open[0].best.id, 'trofeo:prato');
  for (const { id } of LANDS) for (const p of getTrack(id).portals) { const q = g.gate(p); if (!q.open) assert.ok(q.why, p.id); }
  assert.deepEqual(LANDS.map((l) => g.door(l.id).open), [true, false, false]);
  assert.match(g.door('terraestrema').why, new RegExp(nomeDi(B1)));
});

test('porte, conti e scelta seguono ciò che si è preso', () => {
  const trophies = Object.fromEntries(CUPS.find((c) => c.id === LANDS[0].cup).tracks.map((t) => [t, true])), g = guide({ trophies, rivals: { [B1]: true }, relics: { prato: { grade: 2 } } });
  assert.equal(g.door('terraestrema').open, true);
  assert.deepEqual(g.counts('terracasa').map((c) => [c.n, c.of]), [[4, 4], [1, 4], [0, 4], [1, 1]]);
  const lowest = (relics) => guide({ trophies, rivals: { [B1]: true }, relics }).counts('terracasa').find((c) => c.kind === 'reliquia').grade;
  assert.equal(lowest({ prato: { grade: 3 }, bosco: { grade: 2 } }), 2, 'la clessidra della terra ha il colore del grado più basso'); assert.equal(lowest({ prato: { grade: 3 } }), 3);
  assert.equal(g.gate({ events: ['trofeo:prato', 'reliquia:prato', 'gettone:prato'] }).best, null, 'con più prove aperte si sceglie');
  assert.equal(taken(g.giro, 'reliquia:prato'), 2);
  assert.match(g.event('reliquia:prato').status, /oro/);
  assert.deepEqual(['trofeo:prato', 'reliquia:prato', `rivale:${B1}`, 'cristalli:terracasa'].map((id) => g.event(id).mark), ['preso', 'oro', 'battuto', '']);
  assert.equal(g.event('trofeo:prato').status, 'Già fatta: si può rifare'); assert.match(g.event(`rivale:${B1}`).status, /^Già battut[oa]: puoi sfidarl[oa] ancora$/);
  assert.deepEqual([`finale:${BF}`, `rivincita:${BF}`, 'gemma:rossa'].map((id) => guide({ rivals: { [B1]: true, [B2]: true, [B3]: true }, final: 2, gems: { rossa: true } }).event(id).mark), ['battuto', 'vinta', 'vinta']);
});

test('il «!» sta solo dove non si è mai vinto; col boss battuto una pista già vinta ha ancora qualcosa da fare', () => {
  const yes = (...ids) => Object.fromEntries(ids.map((k) => [k, true])), portals = getTrack('terracasa').portals, tracks = CUPS.find((c) => c.id === LANDS[0].cup).tracks, all = CUPS.flatMap((c) => c.tracks);
  const of = (more) => { const g = createGuide({ ...rules.newGiro(), ...more }, rules); return (id) => { const { state, won } = g.gate(portals.find((p) => p.id === id)); return state + (won ? '+' : ''); }; };
  let s = of({}); assert.deepEqual([...tracks, B1, 'cristalli', 'rossa', BF].map(s), ['todo', 'todo', 'shut', 'shut', 'shut', 'shut', 'shut', 'shut']);
  s = of({ trophies: yes(...tracks.slice(0, 2)) }); assert.deepEqual([...tracks, B1].map(s), ['done+', 'done+', 'todo', 'todo', 'shut'], 'le prove ancora chiuse non contano');
  s = of({ trophies: yes(...tracks) }); assert.deepEqual([...tracks, B1, 'cristalli'].map(s), ['done+', 'done+', 'done+', 'done+', 'todo', 'shut']);
  const boss = { trophies: yes(...tracks), rivals: yes(B1) };
  s = of({ ...boss, relics: { prato: { grade: 1, ticks: 1 } }, tokens: yes('prato') }); assert.deepEqual([...tracks, B1, 'cristalli'].map(s), ['done+', 'part+', 'part+', 'part+', 'done+', 'todo'], 'dove si è già vinto resta un segno discreto');
  s = of({ ...boss, tokens: yes('prato') }); assert.equal(s('prato'), 'part+', 'manca la reliquia');
  const relics = Object.fromEntries(all.map((k) => [k, { grade: 1, ticks: 1 }])), end = { trophies: yes(...all), rivals: yes(B1, B2, B3), relics, tokens: yes(...all), crystals: yes(...LANDS.map((l) => l.id)), gems: yes('rossa', 'verde', 'blu', 'viola'), final: 2 };
  s = of({ ...end, final: 1, relics: {}, gems: yes('rossa') }); assert.deepEqual([BF, 'rossa', 'verde'].map(s), ['done+', 'done+', 'todo'], 'la rivincita è ancora chiusa');
  assert.equal(of({ ...end, final: 1 })(BF), 'part+'); assert.equal(of({ ...end, final: 0 })(BF), 'todo');
  s = of(end); for (const p of portals) assert.equal(s(p.id), 'done+', p.id);
});

test('una porta dice se di là c\'è da fare', () => {
  const yes = (...ids) => Object.fromEntries(ids.map((k) => [k, true])), tracks = (n) => CUPS.find((c) => c.id === LANDS[n].cup).tracks, relics = (l) => Object.fromEntries(l.map((k) => [k, { grade: 1, ticks: 1 }]));
  const doors = (more) => { const g = createGuide({ ...rules.newGiro(), ...more }, rules); return LANDS.map((l) => g.door(l.id).state); };
  assert.deepEqual(doors({}), ['todo', 'shut', 'shut']);
  assert.deepEqual(doors({ trophies: yes(...tracks(0)), rivals: yes(B1) }), ['todo', 'todo', 'shut']);
  const first = { trophies: yes(...tracks(0)), relics: relics(tracks(0)), tokens: yes(...tracks(0)), crystals: yes(LANDS[0].id) };
  assert.deepEqual(doors({ ...first, rivals: yes(B1) }), ['done', 'todo', 'shut'], 'il primo mondo è finito per ora');
  assert.deepEqual(doors({ ...first, relics: {}, rivals: yes(B1) }), ['part', 'todo', 'shut'], 'restano solo prove su piste già vinte');
});

test('lo stato di un portale è quello delle sue prove, e i segni hanno sagome diverse', () => {
  for (const giro of [{}, { trophies: { prato: true } }, { rivals: { [B1]: true } }]) {
    const g = createGuide({ ...rules.newGiro(), ...giro }, rules);
    for (const { id } of LANDS) for (const p of getTrack(id).portals) { const { state, open, events } = g.gate(p); assert.equal(open, state !== 'shut', p.id); assert.equal(state === 'todo', events.some((e) => e.state === 'todo'), p.id); assert.equal(state === 'done', open && events.every((e) => !e.open || e.done), p.id); }
  }
  const shape = (...a) => signOf(...a).rows.map((r) => r.replace(/[^.]/g, '#')).join('\n');
  const all = ['todo', 'left', 'part', 'done', 'shut'], drawn = (k) => signOf(k).rows.map((r) => r.replace(/[+\-]/g, '#')).join('\n');
  assert.equal(new Set(all.map(drawn)).size, all.length); assert.notEqual(shape('todo'), shape('part'), 'ciò che è nuovo si riconosce dalla sagoma');
  for (const k of all) for (const small of [false, true]) { const { rows, ink } = signOf(k, small); assert.ok(rows.every((r) => r.length === rows[0].length && [...r].every((ch) => ch === '.' || ink[ch])), k); }
});

test('una prova già vinta si dice e basta, a qualunque cilindrata', async () => {
  const { guideOf } = await import('../../client/game/campaign.js'), { newGiro } = await import('../../shared/giro/rules.js');
  const g = guideOf({ ...newGiro(), cc: 200, trophies: { prato: true }, rivals: { [B1]: true } });
  const t = g.event('trofeo:prato'), r = g.event(`rivale:${B1}`);
  assert.deepEqual([g.cc, t.status, t.mark], [200, 'Già fatta: si può rifare', 'preso']);
  assert.match(r.status, /^Già battut[oa]: puoi sfidarl[oa] ancora$/); assert.match(r.mark, /^battut[oa]$/);
});

