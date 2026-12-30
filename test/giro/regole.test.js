// Le regole della campagna: che cosa si apre, chi vince, che cosa si prende una volta sola.
import '../menu/loader.mjs';
import { nomeDi, BOSS, IO } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, CHARACTERS, CRYSTALS, CUPS, FREE_KARTS, GEMS, GIRO_CLASSES, KARTS, LANDS, MODE, RIVALS, TICK, TOKENS, TRACKS } from '../../shared/constants.js';
import { fieldOf, roadOf, crystalSeconds, EVENTS, eventConfig, eventOf, gemCup, opponents, relicTimes } from '../../shared/giro/events.js';
import { applyEvent, cleanGiro, closedEvents, doneOf, isOpen, isStuck, kartsOf, keysOf, landOpen, newGiro, nextGrade, openEvents, percent, refuseCc, setCc, statusOf, suggestCc, tokensOf, won } from '../../shared/giro/rules.js';
import { botName } from '../../shared/net/roster.js';
import { LIMITS } from '../../shared/net/protocol.js';
import { giroWords } from '../../shared/giro/words.js';
const [B1, B2, B3, BF] = BOSS;

const ME = { id: 'g1', name: 'Uno', char: IO, body: 'classico' };
let n = 0;
/** L'esito di una prova come lo scriverebbe la gara. `mine`: ciò che cambia nella riga della persona. */
function outcomeOf(id, mine = {}, { last = true, ...more } = {}) {
  const e = eventOf(id), c = eventConfig(id, { players: [ME], race: 3 });
  const row = (p, idx, own) => ({ idx, id: p.id, char: p.char, body: p.body, bot: p.bot, drove: p.bot ? 0 : 1, seat: p.bot ? -1 : 0, rank: 1, finished: true, ticks: 6000, laps: [2000, 2000, 2000], coins: 0,
    letters: 0, crates: null, crystals: null, cup: null, ...own });
  const win = { trofeo: {}, gettone: { letters: 3 }, reliquia: { crates: { ticks: relicTimes(e.target, c.cc)?.[0] } }, cristalli: { crystals: CRYSTALS }, gemma: { cup: { place: 1, points: 60 } } }[e.kind] || {};
  const rows = c.players.map((p, i) => (p.bot ? row(p, i, { rank: 5 }) : row(p, i, { ...win, ...mine })));
  return { v: 1, id: `x${++n}`, kind: 'solo', mode: c.mode, rules: c.rules, trackId: c.trackId, cc: c.cc, laps: c.laps ?? 3, complete: true, ticks: 6000, skill: 'normale', context: { event: id, ...(e.kind === 'gemma' ? { cup: { id, race: last ? 4 : 2, last } } : {}) }, rows, ...more };
}
const meIn = (o) => o.rows.find((r) => r.id === 'g1').idx;
const play = (giro, id, mine, more) => { const o = outcomeOf(id, mine, more); return applyEvent(giro, o, meIn(o)); };
const win = (giro, ...ids) => ids.reduce((g, id) => play(g, id).giro, giro);
const cupTracks = (land) => CUPS.find((c) => c.id === land.cup).tracks;
const trophies = (land) => cupTracks(land).map((t) => `trofeo:${t}`);
const CCS = GIRO_CLASSES.map((c) => c.cc);
const freeze = (o) => { Object.values(o).forEach((v) => v && typeof v === 'object' && freeze(v)); return Object.freeze(o); };

test('gare: gli avversari crescono coi trofei e calano a ogni sconfitta di fila, a ogni cilindrata', () => {
  const mean = (id, cc, more) => { const a = Array.from({ length: 40 }, (_, seed) => fieldOf(id, { cc, players: [ME], seed: seed + 1, ...more })).flat(); return a.reduce((n, p) => n + p.skill, 0) / a.length; };
  for (const cc of CCS) {
    const road = [0, 4, 8, 11].map((trophies) => mean('trofeo:crinale', cc, { trophies })), sad = [0, 1, 3, 6].map((losses) => mean('trofeo:crinale', cc, { trophies: 11, losses }));
    assert.ok(road.every((s, i) => !i || s > road[i - 1]), `${cc} ${road}`); assert.ok(sad.every((s, i) => !i || s < sad[i - 1]), `${cc} ${sad}`);
    assert.ok(mean('trofeo:crinale', cc, { trophies: 11, losses: 99 }) >= 0.05);
  }
  assert.ok(mean('trofeo:crinale', 100, { trophies: 11 }) > mean('trofeo:prato', 100, { trophies: 0 }) + 0.2, 'a 100cc la salita si sente');
  // Chi torna indietro coi trofei di tutti i mondi trova la gara dura quanto l'ultima di quel mondo, non di più.
  for (const cc of [150, 200]) for (const losses of [0, 3, 10, 99]) for (const trophies of [0, 6, 11]) assert.ok(fieldOf('trofeo:crinale', { cc, players: [ME], seed: 5, trophies, losses }).every((b) => b.skill >= 0.72), 'a 150cc e 200cc restano avversari Difficili: valgono per le caselle shiny');
  // Una coppa pesa meno dell'ultima gara, e perderla conta doppio.
  assert.equal(roadOf('trofeo:prato', 12), roadOf('trofeo:crinale', 3)); assert.equal(roadOf('gettone:prato', 12), roadOf('trofeo:crinale', 4)); assert.equal(roadOf('trofeo:prato', 0), 0); assert.equal(roadOf('trofeo:crinale', 11), 1); assert.ok(roadOf('gemma:rossa', 12) < 1);
  assert.deepEqual(fieldOf('gemma:rossa', { cc: 100, players: [ME], seed: 3, losses: 2 }), opponents({ cc: 100, players: [ME], seed: 3, road: roadOf('gemma:rossa'), losses: 4 }));
});

test('boss: più duri salendo di cilindrata, più morbidi a ogni sconfitta di fila, fino a dieci', () => {
  const rule = (id, cc, losses) => eventConfig(id, { cc, players: [ME], losses }).rules.duel, duels = EVENTS.filter((e) => ['rivale', 'finale', 'rivincita'].includes(e.kind)).map((e) => e.id);
  assert.equal(duels.length, 5);
  for (const id of duels) {
    const fury = CCS.map((cc) => rule(id, cc, 0).fury); assert.ok(fury.every((f, i) => !i || f > fury[i - 1]), id);
    for (const cc of CCS) for (let n = 0; n < 10; n++) { const a = rule(id, cc, n), b = rule(id, cc, n + 1); assert.ok(b.fury < a.fury && b.push < a.push && b.hold <= a.hold && b.hold >= 0, `${id} ${cc} ${n}`); }
    for (const cc of CCS) assert.ok(rule(id, cc, 0).push - rule(id, cc, 10).push >= 0.08, `${id} ${cc}: cala abbastanza`);
    assert.deepEqual(rule(id, 100, 10), rule(id, 100, 99));
  }
});

test('le prove sono 48, coi nomi del contratto', () => {
  assert.equal(EVENTS.length, 48);
  assert.equal(new Set(EVENTS.map((e) => e.id)).size, 48);
  const count = (k) => EVENTS.filter((e) => e.kind === k).length;
  assert.deepEqual(['trofeo', 'rivale', 'reliquia', 'gettone', 'cristalli', 'gemma', 'finale', 'rivincita'].map(count), [12, 3, 12, 12, 3, 4, 1, 1]);
  assert.equal(eventOf('trofeo:inventata'), null);
  assert.deepEqual(isOpen(newGiro(), 'boh'), { open: false, why: 'Questa prova non esiste' });
});

test('all\'inizio due sole gare; di ogni altra si sa che cosa manca', () => {
  const g = newGiro(), [a, b] = cupTracks(LANDS[0]);
  assert.deepEqual(openEvents(g), [`trofeo:${a}`, `trofeo:${b}`]);
  assert.equal(closedEvents(g).length, 46);
  for (const e of closedEvents(g)) assert.ok(e.why.length > 8 && e.why.length < 40, `${e.id}: ${e.why}`);
  assert.equal(statusOf(g).length, 48);
  assert.equal(isOpen(g, `trofeo:${cupTracks(LANDS[0])[3]}`).why, 'Mancano 2 trofei di questo mondo');
  assert.equal(isOpen(g, `rivale:${B1}`).why, 'Mancano 4 trofei di questo mondo');
  assert.equal(isOpen(g, `trofeo:${cupTracks(LANDS[1])[0]}`).why, `Serve la chiave di ${nomeDi(B1)}`);
  assert.equal(isOpen(g, 'gettone:prato').why, `Prima batti ${nomeDi(B1)}`);
  assert.equal(isOpen(g, 'gemma:rossa').why, 'Mancano 4 gettoni TPK rossi');
  assert.equal(isOpen(g, 'gemma:viola').why, 'Mancano 3 gettoni viola');
  assert.equal(isOpen(g, `finale:${BF}`).why, 'Mancano 3 chiavi');
  assert.equal(isOpen(g, `rivincita:${BF}`).why, `Prima batti ${nomeDi(BF)}`);
});

test('le gare di una terra si aprono una alla volta, poi il rivale, poi il resto e la terra dopo', () => {
  const [land, next] = LANDS, [t1, t2, t3, t4] = trophies(land);
  let g = win(newGiro(), t2);
  assert.ok(isOpen(g, t3).open); assert.equal(isOpen(g, t4).why, 'Manca 1 trofeo di questo mondo');
  const third = play(g, t1);
  assert.deepEqual(third.opened, [t4]);
  g = win(third.giro, t3); assert.equal(isOpen(g, `rivale:${B1}`).open, false);
  const all = play(g, t4); assert.deepEqual(all.opened, [`rivale:${B1}`]); assert.deepEqual(all.gained, [{ kind: 'trofeo', id: t4.slice(7), n: 4, total: 4 }]);
  assert.equal(landOpen(all.giro, next.id).open, false);
  const beat = play(all.giro, `rivale:${B1}`);
  assert.deepEqual(beat.gained, [{ kind: 'chiave', id: B1, n: 1, total: 3 }, { kind: 'kart', id: 'tinozza', n: 1, total: 1 }]);
  assert.deepEqual(keysOf(beat.giro), [B1]); assert.ok(landOpen(beat.giro, next.id).open);
  assert.equal(beat.opened.length, 4 + 4 + 1 + 2, 'reliquie, gettoni, cristalli e le prime due della terra dopo');
});

test('giocando sempre una prova aperta si arriva in fondo, e ogni premio arriva una volta', () => {
  let g = newGiro(), last = -1; const seen = [], did = [];
  for (let guard = 0; guard < 60; guard++) {
    const id = openEvents(g).find((e) => !doneOf(g, e));
    if (!id) break;
    const r = play(freeze(g), id);
    assert.ok(r.gained.length, id); assert.ok(percent(r.giro) >= last);
    did.push(id); seen.push(...r.gained); last = percent(r.giro); g = r.giro;
    for (const i of r.gained.filter((q) => q.kind !== 'kart')) { const [long, short] = giroWords[i.kind](i); assert.ok(long.length > 6 && long.length < 52 && short.length < 20 && !/undefined/.test(long + short), long); }
    const again = play(g, id); assert.deepEqual([again.gained, again.giro], [[], g], `${id} due volte`);
  }
  assert.equal(did.length, 48); assert.equal(percent(g), 100); assert.equal(closedEvents(g).length, 0);
  assert.equal(new Set(seen.map((i) => `${i.kind}:${i.id}`)).size, seen.length);
  assert.deepEqual(seen.filter((i) => i.kind === 'kart').map((i) => i.id).sort(), KARTS.filter((k) => k.unlock && k.unlock.kind !== 'lan').map((k) => k.id).sort());
  assert.deepEqual(seen.filter((i) => i.kind === 'articolo').map((i) => i.id).sort(), ['paint:cangiante', ...GEMS.filter((e) => e.prize.kind !== 'kart').map((e) => `${e.prize.kind}:${e.prize.id}`)].sort());
  // Il di più: tutte le reliquie almeno d'oro.
  for (const t of TRACKS) { assert.equal(percent(g), 100); g = play(g, `reliquia:${t.id}`, { crates: { ticks: relicTimes(t.id, 100)[1] } }).giro; }
  assert.equal(percent(g), 101);
});

test('chi vince: primi tra tutti, lettere, cristalli, gemme; e chi non ha guidato non prende niente', () => {
  const ok = (id, mine, more) => { const o = outcomeOf(id, mine, more); return won(o, meIn(o)).ok; };
  assert.equal(ok('trofeo:prato'), true); assert.equal(ok('trofeo:prato', { rank: 2 }), false);
  assert.equal(ok('gettone:prato'), true); assert.equal(ok('gettone:prato', { letters: 2 }), false); assert.equal(ok('gettone:prato', { rank: 2 }), false);
  assert.equal(ok('cristalli:terracasa'), true); assert.equal(ok('cristalli:terracasa', { crystals: 19 }), false);
  assert.equal(ok('gemma:blu'), true); assert.equal(ok('gemma:blu', { cup: { place: 2, points: 50 } }), false); assert.equal(ok('gemma:blu', {}, { last: false }), false);
  assert.equal(ok(`rivale:${B2}`), true); assert.equal(ok(`rivale:${B2}`, { rank: 2 }), false); assert.equal(ok(`rivincita:${BF}`), true);
  assert.equal(ok('trofeo:prato', { drove: 0.4 }), false); assert.equal(ok('trofeo:prato', {}, { complete: false }), false);
  // Un esito che non è quello della prova: altra pista, altre regole, in rete, la finale al posto della rivincita.
  assert.equal(ok('trofeo:prato', {}, { trackId: 'neon' }), false); assert.equal(ok('trofeo:prato', {}, { rules: { letters: true } }), false);
  assert.equal(ok('gettone:prato', {}, { rules: null }), false); assert.equal(ok('trofeo:prato', {}, { kind: 'lan' }), false); assert.equal(ok('trofeo:prato', {}, { laps: 1 }), false);
  assert.equal(ok(`rivincita:${BF}`, {}, { rules: { duel: { rival: BF, level: 1 } } }), false);
  assert.deepEqual(won({}, 0), { ok: false, grade: 0, ticks: null }); assert.deepEqual(won(null, 0), { ok: false, grade: 0, ticks: null });
});

test('reliquie: il grado dal tempo, si migliora e non si peggiora', () => {
  const id = 'reliquia:neon', [blue, gold, plat] = relicTimes('neon', 100), run = (g, ticks) => play(g, id, { crates: { ticks } });
  let r = run(newGiro(), blue + 1); assert.deepEqual([r.gained, r.giro.relics], [[], {}]);
  assert.equal(nextGrade(r.giro, 'neon', 150).name, 'zaffiro');
  r = run(r.giro, gold); assert.deepEqual(r.giro.relics.neon, { grade: 2, ticks: gold, times: { 100: gold } }); assert.equal(r.gained[0].n, 2);
  r = run(r.giro, gold - 5); assert.deepEqual([r.gained, r.giro.relics.neon.ticks], [[], gold - 5], 'stesso grado, tempo migliore');
  r = run(r.giro, blue); assert.deepEqual([r.gained, r.giro.relics.neon], [[], { grade: 2, ticks: gold - 5, times: { 100: gold - 5 } }]);
  r = run(r.giro, plat); assert.equal(r.giro.relics.neon.grade, 3); assert.equal(nextGrade(r.giro, 'neon', 150), null);
});

test('tre sconfitte di fila: si propone la cilindrata sotto, finché non si rifiuta', () => {
  const lose = (g, id = 'trofeo:prato') => play(g, id, { rank: 5 }).giro;
  let g = lose(lose(newGiro())); assert.equal(suggestCc(g, 'trofeo:prato'), null);
  assert.deepEqual(win(g, 'trofeo:prato').losses, {}, 'vincere azzera');
  g = lose(g); assert.equal(suggestCc(g, 'trofeo:prato'), 50); assert.equal(suggestCc(g, 'trofeo:spiaggia'), null);
  assert.equal(suggestCc(setCc(g, 50), 'trofeo:prato'), null); assert.equal(suggestCc(refuseCc(g), 'trofeo:prato'), null);
  assert.equal(setCc(g, 125), g);
  assert.deepEqual(play(newGiro(), 'gemma:rossa', { cup: null }, { last: false }).giro.losses, {}, 'le prime gare di una coppa non sono sconfitte');
  assert.equal(play(newGiro(), 'gemma:rossa', { cup: { place: 2 } }).giro.losses['gemma:rossa'], 1);
  const had = win(newGiro(), 'trofeo:prato'); assert.deepEqual(lose(had).losses, {}, 'rifare una prova già vinta non conta');
});

test('chi è fermo a una prova: vale dalla terza sconfitta appena presa, anche a 50cc e dopo la proposta, finché non vince', () => {
  const id = `rivale:${B1}`, lose = (g) => play(g, id, { rank: 2 }).giro;
  let g = lose(lose(newGiro())); assert.equal(isStuck(g, id), false);
  g = lose(g); assert.equal(isStuck(g, id), true); assert.equal(isStuck(g, `finale:${BF}`), false);
  assert.equal(isStuck(refuseCc(g), id), true); assert.equal(isStuck(setCc(g, 50), id), true); assert.equal(isStuck(lose(refuseCc(g)), id), true);
  assert.equal(isStuck(win(g, id), id), false);
  assert.deepEqual(cleanGiro({ ...g, seen: ['intro', 'prove'] }).seen, ['intro', 'prove']);
});

test('kart vinti: quelli dei rivali, della gemma rossa e delle trenta gare in LAN', () => {
  const has = (giro, lanRaces = 0) => kartsOf({ giro, stats: { lanRaces } });
  assert.deepEqual(has(null), []); assert.deepEqual(kartsOf(null), []); assert.deepEqual(has(null, 30), ['girevole']); assert.deepEqual(has(null, 29), []);
  assert.deepEqual(has({ ...newGiro(), rivals: { [B2]: true }, gems: { rossa: true }, final: 1 }), ['fornace', 'rullo', 'carrello']);
});

test('gettoni: ogni pista il suo colore, il viola dai cristalli', () => {
  const g = win(newGiro(), 'gettone:prato', 'gettone:spiaggia', 'cristalli:terracasa');
  assert.deepEqual(['rossa', 'verde', 'blu', 'viola'].map((c) => tokensOf(g, c)), [1, 1, 0, 1]);
  assert.equal(TOKENS.prato, 'rossa');
});

test('il Giro si legge da qualunque cosa', () => {
  const clean = newGiro(), full = win(newGiro(), 'trofeo:prato', 'reliquia:neon', 'gemma:rossa', `finale:${BF}`);
  for (const v of [null, 3, 'x', [], {}, { trophies: [], relics: { neon: 3 }, losses: 'x', seen: 'x', at: 4, final: -1, cc: 125 }]) assert.deepEqual(cleanGiro(v), clean);
  assert.deepEqual(cleanGiro(full), full); assert.equal(cleanGiro({ ...full, final: 3 }).final, 2, 'un finale di una versione più nuova vale come l\'ultimo di oggi');
  assert.deepEqual(cleanGiro(JSON.parse(JSON.stringify(full))), full);
  const odd = cleanGiro(JSON.parse(`{"trophies":{"prato":true,"__proto__":{"neon":true},"inventata":true,"neon":1},"relics":{"neon":{"grade":4,"ticks":10},"prato":{"grade":1,"ticks":99.6}},"rivals":{"${BF}":true,"${B1}":true},"losses":{"trofeo:prato":2,"x":3,"trofeo:neon":-1},"at":{"land":"terracasa","x":1,"y":2,"ang":0,"z":3},"seen":["a","a",3,"<b>"]}`));
  assert.deepEqual([odd.trophies, odd.relics, odd.rivals, odd.losses, odd.at, odd.seen], [{ prato: true }, { prato: { grade: 1, ticks: 100 }, neon: { grade: 4, ticks: 10 } }, { [B1]: true }, { 'trofeo:prato': 2, x: 3 }, { land: 'terracasa', x: 1, y: 2, ang: 0, z: 3 }, ['a']]);
  // Un grado che qui non esiste ancora vale come il migliore di oggi, e un platino di oggi non lo cancella.
  assert.equal(doneOf(odd, 'reliquia:neon'), 3); const { grade, ticks } = win(odd, 'reliquia:neon').relics.neon; assert.deepEqual([grade, ticks], [4, 10]);
});

test('ogni prova si sa come si corre, a ogni cilindrata', () => {
  const rivals = RIVALS.map((r) => r.char);
  for (const cc of CCS) for (const e of EVENTS) {
    const c = eventConfig(e.id, { cc, players: [ME], seed: 77 }), bots = c.players.filter((q) => q.bot), arena = c.mode === MODE.CRYSTALS;
    assert.ok([...TRACKS, ...ARENAS].some((t) => t.id === c.trackId), e.id); assert.equal(c.cc, cc);
    assert.equal(new Set(c.players.map((q) => q.id)).size, c.players.length);
    const n = { trofeo: 12, gettone: 12, gemma: 12 }[e.kind] ?? (e.kind === 'reliquia' || arena ? 1 : 2);
    assert.equal(c.players.length, n, e.id); assert.equal(c.players.at(-1).id, 'g1', 'la persona parte in fondo');
    if (n === 12) assert.ok(bots.every((b) => !rivals.includes(b.char) && FREE_KARTS.some((k) => k.id === b.body)), 'i rivali si incontrano solo nei duelli');
  }
  assert.deepEqual(opponents({ cc: 100, players: [ME], seed: 4 }), opponents({ cc: 100, players: [ME], seed: 4 }));
  assert.ok(CHARACTERS.length > rivals.length);
});

test('bot con lo stesso nome: si numerano per copia, e il nome sta nella lunghezza ammessa', () => {
  const names = new Set(), lunghi = [];
  for (let i = 0; i < 12; i++) { const n = botName(IO, names); names.add(n); lunghi.push(n); }
  assert.equal(lunghi[0], nomeDi(IO));
  assert.equal(new Set(lunghi).size, 12);
  assert.ok(lunghi.every((n) => n.length <= LIMITS.name), lunghi.join(', '));
  assert.match(lunghi.at(-1), / (11|12)$/);
});

test('tempi: per ogni pista, arena e cilindrata del Giro; più si va forte meno ce n\'è', () => {
  for (const t of TRACKS) for (const cc of CCS) { const [a, b, c] = relicTimes(t.id, cc); assert.ok(a > b && b > c && c > 25 * TICK && a < 210 * TICK, `${t.id} ${cc}`); if (cc > 50) assert.ok(a < relicTimes(t.id, cc - 50)[0]); }
  for (const l of LANDS) CCS.forEach((cc, i) => { const s = crystalSeconds(l.id, cc); assert.ok(s >= 40 && s <= 180); if (i) assert.ok(s < crystalSeconds(l.id, CCS[i - 1]), `${l.id}: a ${cc}cc deve chiedere di più`); });
  assert.equal(eventConfig('cristalli:terracasa', { players: [ME] }).rules.crystals.seconds, crystalSeconds('terracasa', 100));
  assert.deepEqual(gemCup('viola').tracks.length, 4);
});

test('a forza di perdere gli avversari calano, ma dai 100cc in su resta un limite: per vincere bisogna guidare meglio o scendere di cilindrata', () => {
  const field = (cc, losses, road) => opponents({ cc, players: [ME], seed: 3, road, losses }).map((b) => b.skill), low = (list) => Math.min(...list);
  for (const { cc } of GIRO_CLASSES.slice(1)) for (const road of [0, 0.5, 1]) {
    assert.ok(low(field(cc, 99, road)) >= (cc === 100 ? 0.5 : 0.72), `${cc}cc: ${low(field(cc, 99, road))}`);
    assert.ok(low(field(cc, 6, road)) < Math.max(...field(cc, 0, road)));
  }
});
