// Il percorso del Grande Giro: che cosa si racconta dopo una prova, che cosa si apre, che cosa viene dopo.
import './loader.mjs';
import { nomeDi, BOSS, IO } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
const { CUPS, LANDS, TRACKS } = await import('/shared/constants.js');
const { EVENTS, relicTimes } = await import('/shared/giro/events.js');
const { isOpen, newGiro, percent } = await import('/shared/giro/rules.js');
const { createCampaign, eventsIn, goalOf, gradesOf, headline, landShare, openings, prizesOf, totals } = await import('../../client/game/campaign.js');
const { drawGoal, goalTime } = await import('../../client/ui/relic-goals.js');
const [B1, B2, B3, BF] = BOSS;

const yes = (ids) => Object.fromEntries(ids.map((id) => [id, true]));
const giro = (more) => ({ ...newGiro(), ...more });
const relics = Object.fromEntries(TRACKS.map((t) => [t.id, { grade: 2, ticks: 1 }]));
const full = giro({ trophies: yes(TRACKS.map((t) => t.id)), rivals: yes([B1, B2, B3]), relics, tokens: yes(TRACKS.map((t) => t.id)), crystals: yes(LANDS.map((l) => l.id)), gems: yes(['rossa', 'verde', 'blu', 'viola']), final: 2 });

test('seguendo la prossima tappa si arriva al 101% senza mai trovarsi davanti a un portale chiuso', () => {
  let g = newGiro();
  const seen = [];
  for (let id; (id = goalOf(g)); ) {
    assert.ok(isOpen(g, id).open, id); assert.ok(!seen.includes(id), id); seen.push(id);
    const [kind, what] = id.split(':');
    if (kind === 'finale' || kind === 'rivincita') { g = { ...g, final: kind === 'finale' ? 1 : 2 }; continue; }
    const field = { trofeo: 'trophies', rivale: 'rivals', reliquia: 'relics', gettone: 'tokens', cristalli: 'crystals', gemma: 'gems' }[kind];
    g = { ...g, [field]: { ...g[field], [what]: kind === 'reliquia' ? { grade: 2, ticks: 1 } : true } };
  }
  assert.equal(seen.length, EVENTS.length); assert.equal(percent(g), 101);
  assert.ok(seen.indexOf(`finale:${BF}`) < seen.findIndex((id) => id.startsWith('reliquia')), 'prima si arriva in fondo alla storia');
  assert.equal(seen.at(-1).startsWith('rivincita') || seen.includes(`rivincita:${BF}`), true);
});

test('ogni prova si corre da una terra sola', () => {
  const all = LANDS.flatMap((l) => eventsIn(l.id));
  assert.equal(all.length, EVENTS.length); assert.equal(new Set(all).size, EVENTS.length);
});

test('le aperture si raccontano una volta, e solo quelle nuove', () => {
  const [a, b, c, d] = CUPS[0].tracks, kinds = (x, y) => openings(giro(x), giro(y)).map((o) => `${o.kind}:${o.id}`);
  assert.deepEqual(kinds({}, {}), []);
  assert.deepEqual(kinds({}, { trophies: yes([a]) }), [`pista:${c}`]);
  const said = (...won) => openings(giro({ trophies: yes(won.slice(0, -1)) }), giro({ trophies: yes(won) })).map((o) => o.text);
  assert.deepEqual([said(a), said(a, b), said(a, b, c), said(a, b, c, d)], [['Nuova pista! Valle Verde: 3 aperte su 4'], ['Nuova pista! Valle Verde: 4 aperte su 4'], [], [`Hai 4 trofei su 4: ora puoi sfidare ${nomeDi(B1)}`]]);
  assert.deepEqual(kinds({ trophies: yes([a, b, c]) }, { trophies: yes([a, b, c, d]) }), [`rivale:${B1}`]);
  assert.deepEqual(kinds({ trophies: yes([a, b, c, d]) }, { trophies: yes([a, b, c, d]), rivals: yes([B1]) }), ['prove:terracasa', 'porta:terraestrema']);
  assert.deepEqual(kinds({ rivals: yes([B1, B2]) }, { rivals: yes([B1, B2, B3]) }).at(-1), `finale:${BF}`);
  const last = openings({ ...full, final: 1, relics: Object.fromEntries(Object.entries(relics).slice(1)) }, { ...full, final: 1 });
  assert.ok(last.some((o) => o.kind === 'finale' && o.again));
  for (const o of openings(newGiro(), full)) assert.ok(o.text.length > 5 && o.text.length < 80, o.text);
});

test('i premi: solo quelli con una scena, nell\'ordine in cui arrivano', () => {
  const item = (kind, id) => ({ kind, id, n: 1, total: 12 });
  assert.deepEqual(prizesOf([{ account: 'A', seat: 0, items: [item('monete', 'x'), item('trofeo', 'prato'), item('titolo', 'campione'), item('kart', 'tinozza')] }]), [item('trofeo', 'prato'), item('kart', 'tinozza')]);
});

test('esito di gettoni e reliquie: si dice che cosa è mancato', () => {
  const row = (more) => ({ idx: 0, seat: 0, rank: 1, letters: 3, finished: true, ...more }), out = (r, more) => ({ mode: 'race', rows: [r], ...more });
  const say = (r) => headline('gettone:prato', out(row(r)), row(r), 100);
  assert.match(say({ letters: 2 }).text, /manca una lettera/); assert.match(say({ letters: 1 }).text, /mancano 2 lettere/);
  assert.match(say({ rank: 3 }).text, /serve arrivare primi/); assert.equal(say({ rank: 3, letters: 0 }), null);
  assert.equal(headline('trofeo:prato', out(row()), row(), 100), null); assert.equal(headline('trofeo:prato', out(row({ rank: 2 })), row({ rank: 2 }), 100).text, '2° posto: serve il primo');
  // Con quel premio già in tasca non serve più niente: resta il risultato.
  for (const [id, r] of [['trofeo:prato', row({ rank: 12 })], ['gettone:prato', row({ letters: 2 })], ['gettone:prato', row({ rank: 3 })]]) { assert.notEqual(headline(id, out(r), r, 'normale', 0), null); assert.equal(headline(id, out(r), r, 'normale', 1), null, id); }
  assert.match(headline('gettone:prato', { kind: 'solo', complete: true, laps: 3, cc: 100, trackId: 'prato', rules: { letters: true }, context: { event: 'gettone:prato' }, ...out(row({ drove: 1, bot: false })) }, row(), 'normale', 1).text, /Lettere e primo posto/);
  const slow = { ...row(), crates: { broken: 0, all: 18, ticks: 99999 }, ticks: 99999 };
  assert.match(headline('reliquia:prato', out(slow), slow, 100).text, /Per lo zaffiro serve \d:\d\d/);
  const grades = gradesOf('reliquia:prato', out(slow), slow, 100);
  assert.equal(grades.length, 3); assert.ok(grades.every((g) => !g.on)); assert.deepEqual(grades.map((g) => g.ticks), relicTimes('prato', 100));
});

test('un tempo peggiore non toglie la reliquia che si ha, e la schermata lo dice', () => {
  const [blue, gold, plat] = relicTimes('prato', 100), id = 'reliquia:prato';
  const run = (ticks, had) => {
    const r = { idx: 0, seat: 0, rank: 1, letters: 0, finished: true, drove: 1, bot: false, crates: { broken: 18, all: true, ticks }, ticks };
    const o = { kind: 'solo', mode: 'race', rules: { crates: true }, trackId: 'prato', cc: 100, laps: 3, complete: true, context: { event: id }, rows: [r] };
    return [headline(id, o, r, 100, had), gradesOf(id, o, r, 100, had).map((g) => [g.on, g.mine])];
  };
  const mine = { grade: 3, ticks: plat - 30 };
  let [title, grades] = run(gold - 10, mine);
  assert.equal(title.text, 'Ti resta il platino'); assert.ok(title.good);
  assert.deepEqual(grades, [[true, true], [true, true], [false, true]]);
  [title, grades] = run(blue + 600, mine);
  assert.match(title.text, /Ti resta il platino/); assert.deepEqual(grades, [[false, true], [false, true], [false, true]]);
  assert.equal(run(plat - 60, mine)[0].text, 'Reliquia di platino!');
  assert.equal(run(gold - 10, { grade: 1, ticks: blue })[0].text, "Reliquia d'oro!");
  assert.equal(run(gold - 10, null)[0].text, "Reliquia d'oro!");
});

test('riassunto: zero da nuovo, tutto pieno alla fine', () => {
  assert.ok(totals(newGiro()).every((c) => c.n === 0 && c.of >= 3)); assert.ok(totals(full).every((c) => c.n === c.of));
  const grades = (relics) => totals({ ...newGiro(), relics }).find((c) => c.grades).grades;
  assert.deepEqual(grades({ prato: { grade: 1 }, bosco: { grade: 2 }, neon: { grade: 2 }, stelle: { grade: 3 } }), [1, 2, 1], 'ogni reliquia conta solo nel suo grado'); assert.deepEqual(grades({}), [0, 0, 0]);
  assert.equal(landShare(newGiro(), 'terracasa'), 0); assert.equal(landShare(full, 'terracasa'), 1); assert.equal(goalOf(full), null);
});

test('da «Cambia pilota e kart» si torna indietro da dove si è arrivati', () => {
  const went = [], account = { giro: giro({ seen: ['intro'] }) };
  const app = { go: (to, params) => went.push({ to, params }), save: { active: { code: 'uno' }, account: () => account, update: (_, fn) => Object.assign(account, fn(account)) }, input: {} };
  const camp = createCampaign({ app, flow: {}, people: () => [], about: null, local: null, seed: () => 1 });
  const back = () => { camp.backFromDrivers(); return went.at(-1).to; };
  camp.begin({ choose: true }); assert.equal(went.at(-1).to, 'driver'); assert.equal(back(), 'giro', 'dalla schermata iniziale');
  camp.begin(); assert.equal(went.at(-1).to, 'land'); went.at(-1).params.change(); assert.equal(went.at(-1).to, 'driver'); assert.equal(back(), 'land', 'dalla pausa di una terra');
  camp.begin({ choose: true }); assert.equal(back(), 'giro');
});

/** Una campagna finta: dove si va, e il salvataggio dell'account `one`. */
function fake(one) {
  const went = [], app = { go: (to, params) => went.push({ to, params }), save: { active: { code: one.code ?? 'uno' }, account: () => one, update: (_, fn) => Object.assign(one, fn(one)) }, input: {} };
  return { went, last: () => went.at(-1), camp: createCampaign({ app, flow: {}, people: () => [{ id: 'g1', name: 'Lia', char: IO, body: 'classico' }], about: null, local: () => ({}), seed: () => 1 }) };
}

test('le prove facoltative si spiegano una volta per account, anche a chi aveva già battuto il boss', () => {
  const one = { giro: giro({ seen: ['intro'], rivals: yes([B1]) }) }, { camp, last } = fake(one);
  camp.land(); assert.equal(last().to, 'prize');
  const { opened: [page], prizes, next } = last().params; assert.deepEqual([page.kind, page.first, prizes], ['prove', true, []]); assert.deepEqual(one.giro.seen, ['intro'], 'si segna quando si vede');
  page.shown(); page.shown(); assert.deepEqual(one.giro.seen, ['intro', 'prove']); next(); assert.equal(last().to, 'land'); camp.land(); assert.equal(last().to, 'land');
  for (const g of [giro({ seen: ['intro'] }), { ...full, seen: ['intro'] }]) { const f = fake({ giro: g }); f.camp.land(); assert.equal(f.last().to, 'land', 'niente boss battuti, o niente più da prendere'); }
});

test('battuto il boss la spiegazione sta tra le aperture, ed è segnata quando si vede; ai boss dopo resta la pagina breve', () => {
  const a = { giro: giro({ seen: ['intro'], trophies: yes(CUPS[0].tracks) }) }, { camp, last } = fake(a);
  camp.begin(); camp.play(`rivale:${B1}`);
  const { actions } = last().params; a.giro = { ...a.giro, rivals: yes([B1]) };
  const [next] = actions({ outcome: { rows: [{ idx: 1, seat: 0, rank: 1 }] }, rewards: [{ account: 'uno', seat: 0, items: [{ kind: 'chiave', id: B1, n: 1, total: 3 }] }] });
  next.go(); const page = last().params.opened.find((o) => o.kind === 'prove'); assert.ok(page.first); page.shown();
  assert.deepEqual(a.giro.seen, ['intro', 'prove']);
  camp.play(`rivale:${B2}`); const later = last().params.actions; a.giro = { ...a.giro, rivals: yes([B1, B2]) };
  later({ outcome: { rows: [{ idx: 1, seat: 0, rank: 1 }] }, rewards: [] })[0].go(); assert.equal(last().params.opened.find((o) => o.kind === 'prove').first, undefined);
});

test('il consiglio sul boss si può chiedere dalla terza sconfitta di fila, e solo nei duelli', () => {
  const after = (id, more) => { const f = fake({ giro: giro({ seen: ['intro', 'prove'], ...more }) }); f.camp.play(id); return f.last().params.actions({ outcome: { rows: [{ idx: 1, seat: 0, rank: 2 }] }, rewards: [] }).map((x) => x.id); };
  assert.deepEqual(after(`rivale:${B1}`, { losses: { [`rivale:${B1}`]: 1 } }), ['again', 'land']); assert.deepEqual(after(`rivale:${B1}`, { losses: { [`rivale:${B1}`]: 2 } }), ['again', 'land']);
  assert.deepEqual(after(`rivale:${B1}`, { losses: { [`rivale:${B1}`]: 3 } }), ['again', 'slow', 'land', 'advice']);
  for (const id of [`rivale:${B1}`, `finale:${BF}`, `rivincita:${BF}`]) for (const more of [{ hinted: true }, { cc: 50 }]) assert.deepEqual(after(id, { ...more, losses: { [id]: 5 } }), ['again', 'land', 'advice'], id);
  assert.deepEqual(after('trofeo:prato', { losses: { 'trofeo:prato': 3 } }), ['again', 'slow', 'land']);
  // Rifacendo un boss già battuto il Giro non conta le sconfitte: valgono quelle di fila da quando si è entrati.
  const f = fake({ giro: giro({ seen: ['intro', 'prove'], rivals: yes([B1]) }) }), end = (rank) => { f.camp.play(`rivale:${B1}`, true); return f.last().params.actions({ outcome: { rows: [{ idx: 1, seat: 0, rank }] }, rewards: [] }).map((x) => x.id); };
  assert.deepEqual([end(2), end(2), end(2)], [['again', 'land'], ['again', 'land'], ['again', 'land', 'advice']]);
  f.camp.begin(); assert.deepEqual(end(2), ['again', 'land'], 'rientrando si riparte da zero');
});

test('reliquia: in gara solo il prossimo tempo da battere, che si spegne quando è passato', () => {
  const goals = (relics, id = 'reliquia:prato') => { const { camp, last } = fake({ giro: giro({ seen: ['intro', 'prove'], rivals: yes([B1]), relics }) }); camp.play(id); const { goals: all, make } = last().params; return [all, make().goal]; }, times = relicTimes('prato', 100);
  const [all, first] = goals({}); assert.deepEqual(all, times.map((ticks, i) => ({ grade: i + 1, ticks }))); assert.deepEqual([first.grade, first.ticks], [1, times[0]]);
  assert.equal(goals({ prato: { grade: 2, ticks: 9 } })[1].ticks, times[2]); assert.equal(goals({ prato: { grade: 3, ticks: 9 } })[1], null, 'col platino non resta niente da battere');
  assert.deepEqual(goals({}, 'trofeo:prato'), [undefined, null]);
  assert.deepEqual([goalTime(4590), goalTime(3300), goalTime(9780)], ['1:16,5', '0:55,0', '2:43,0']);
  const ink = (ticks, goal = first) => { let color = ''; const ctx = { fillRect() {}, drawImage() {} }, art = { measure: () => 30, text: (_, s, x, y, o) => { color = o.color; } }; globalThis.document = { createElement: () => ({ getContext: () => ctx }) }; try { return [drawGoal(ctx, art, 470, 26, goal, ticks), color]; } finally { delete globalThis.document; } };
  assert.equal(ink(first.ticks)[1], ink(0)[1], 'arrivare in quel tempo esatto basta'); assert.notEqual(ink(first.ticks + 1)[1], ink(0)[1]); assert.deepEqual(ink(0, null), [0, '']);
});

test('dopo tre sconfitte si propone di scendere di una cilindrata, e in cima si dice che cosa cambia', () => {
  const { camp, last } = fake({ giro: giro({ seen: ['intro', 'prove'], losses: { 'trofeo:prato': 3 } }) }), out = { outcome: { rows: [{ idx: 1, seat: 0, rank: 2 }] }, rewards: [] };
  camp.play('trofeo:prato'); const list = last().params.actions(out); assert.deepEqual(out.headline, { text: 'A 50cc: kart più lenti, avversari facili', good: false }); assert.equal(list.find((a) => a.id === 'slow').label, 'Scendi a 50cc');
  const again = fake({ giro: giro({ seen: ['intro', 'prove'], trophies: yes(['prato']) }) }); again.camp.play('trofeo:prato'); again.last().params.actions(out); assert.equal(out.headline, null, 'il trofeo c\'è già: il primo posto non serve');
  camp.play(`rivale:${B1}`); last().params.actions(out); assert.equal(out.headline, null, 'nei duelli il titolo lo dice la scheda');
});

test('la cilindrata si cambia quando si vuole, scendere dalla proposta vale da subito e rivincere non dice niente di nuovo', () => {
  const one = { giro: giro({ seen: ['intro', 'prove'], cc: 200, losses: { 'trofeo:prato': 3 } }) }, { camp, last } = fake(one), out = { outcome: { rows: [{ idx: 1, seat: 0, rank: 2 }] }, rewards: [] };
  camp.setCc(125); assert.equal(one.giro.cc, 200);
  camp.play('trofeo:prato'); assert.equal(last().params.config.cc, 200);
  last().params.actions(out).find((a) => a.id === 'slow').go(); assert.equal(one.giro.cc, 150); assert.equal(last().params.config.cc, 150); assert.ok(!one.giro.hinted);
  one.giro = { ...one.giro, trophies: yes(['prato']), losses: {} }; camp.play('trofeo:prato'); const won = { outcome: { rows: [{ idx: 1, seat: 0, rank: 1 }] }, rewards: [] };
  last().params.actions(won); assert.equal(won.headline, null);
});

test('chi rifiuta di scendere non se lo sente più chiedere', () => {
  const one = { giro: giro({ seen: ['intro', 'prove'], losses: { 'trofeo:prato': 3 } }) }, { camp, last } = fake(one);
  camp.play('trofeo:prato'); last().params.actions({ outcome: { rows: [{ idx: 1, seat: 0, rank: 2 }] }, rewards: [] }).find((a) => a.id === 'again').go();
  assert.deepEqual([one.giro.cc, one.giro.hinted], [100, true]);
});
