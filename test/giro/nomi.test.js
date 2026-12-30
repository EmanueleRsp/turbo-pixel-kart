// I nomi dell'Avventura come si leggono davvero, anche quando la frase si compone a pezzi: prove, premi, portali chiusi, mondi, cilindrate.
import '../menu/loader.mjs';
import { BOSS } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { oldNames } from '../comuni/testi.js';
const { CHARACTERS, GEMS, GIRO_CLASSES, KARTS, LANDS, RIVALS, TOKENS, TRACKS } = await import('/shared/constants.js');
const { EVENTS, crystalSeconds, gemCup, relicTimes } = await import('/shared/giro/events.js');
const { isOpen, newGiro } = await import('/shared/giro/rules.js');
const { classText, giroWords, slowerText, tokenGoal, tokenHint } = await import('/shared/giro/words.js');
const { linesOf, adviceOf, moveNames } = await import('/shared/giro/lines.js');
const { ARTICLES } = await import('/shared/garage.js');
const { describe, landName } = await import('../../client/game/land-guide.js');
const { openings } = await import('../../client/game/campaign.js');
const [B1, B2, B3, BF] = BOSS;

const yes = (ids) => Object.fromEntries(ids.map((id) => [id, true]));
const full = { ...newGiro(), trophies: yes(Object.keys(TOKENS)), rivals: yes(LANDS.map((l) => l.rival)), tokens: yes(Object.keys(TOKENS)), crystals: yes(LANDS.map((l) => l.id)), relics: Object.fromEntries(Object.keys(TOKENS).map((t) => [t, { grade: 1, ticks: 1 }])), final: 1 };

test('mondi, cilindrate e prove si chiamano così', () => {
  assert.deepEqual(LANDS.map((l) => landName(l.id)), ['Mondo 1, Valle Verde', 'Mondo 2, Isole Estreme', 'Mondo 3, Terre Mutanti']);
  assert.deepEqual(GIRO_CLASSES.map((c) => classText(c.cc)), ['50cc: avversari facili', '100cc: avversari normali', '150cc: avversari difficili', '200cc: avversari difficili']);
  const label = (id) => describe(id).label;
  assert.deepEqual(['trofeo:prato', 'reliquia:prato', 'gettone:prato', `rivale:${B1}`, 'cristalli:terracasa', 'gemma:rossa', `finale:${BF}`].map(label), ['Trofeo', 'Corsa reliquia', 'Sfida TPK rossa', 'Boss', 'Sfida cristalli', 'Coppa Gemma rossa', 'Boss finale']);
  assert.equal(describe('gettone:prato').prize, 'un gettone TPK rosso'); assert.equal(describe('cristalli:terracasa').prize, 'un gettone viola'); assert.equal(gemCup('blu').name, 'Coppa Gemma blu');
});

test('le righe della cilindrata stanno nel loro spazio', async () => {
  const { measure } = await import('../../client/art/font.js'), small = (s) => measure(s, { font: 'small' });
  // Sotto alla riga nella prima schermata, nel fumetto in pausa, in cima all'esito e alla classifica.
  for (const { cc } of GIRO_CLASSES) {
    assert.ok(small(classText(cc)) <= 176, classText(cc));
    assert.ok(small(`${classText(cc)}. I premi sono gli stessi a ogni cilindrata.`) <= 460, classText(cc));
  }
  // La proposta di scendere non si fa dalla più alta: per ogni prova, in cima all'esito.
  for (const { cc } of GIRO_CLASSES.slice(0, -1)) for (const { id } of EVENTS) assert.ok(measure(slowerText(cc, id), { font: 'big' }) <= 468, `${slowerText(cc, id)}: ${measure(slowerText(cc, id), { font: 'big' })}`);
});

test('la proposta di scendere dice che cosa cambia in quella prova', () => {
  const said = (cc, id) => slowerText(cc, id).replace(`A ${cc}cc: kart più lenti, `, '');
  assert.deepEqual([said(50, 'trofeo:prato'), said(150, 'trofeo:prato'), said(150, 'gemma:rossa'), said(150, `rivale:${B1}`), said(50, 'reliquia:prato'), said(150, 'cristalli:terraestrema')],
    ['avversari facili', 'avversari ancora difficili', 'avversari ancora difficili', 'boss più facile', 'tempi da battere più alti', `${crystalSeconds('terraestrema', 150)} secondi invece di ${crystalSeconds('terraestrema', 200)}`]);
  // «Più larghi» e «secondi invece di» restano veri solo se scendendo il tempo concesso cresce, per ogni pista e ogni mondo.
  GIRO_CLASSES.slice(1).forEach(({ cc }, i) => {
    const low = GIRO_CLASSES[i].cc;
    for (const t of TRACKS) assert.ok(relicTimes(t.id, low).every((ticks, g) => ticks > relicTimes(t.id, cc)[g]), `${t.id} ${low}`);
    for (const l of LANDS) assert.ok(crystalSeconds(l.id, low) > crystalSeconds(l.id, cc), `${l.id} ${low}`);
  });
});

test('il primo gettone di un colore dice a che cosa serve, gli altri danno il conto', () => {
  assert.equal(tokenGoal({ color: 'rossa', n: 1, total: 4 }), '1 su 4: con quattro rossi si apre la Coppa Gemma rossa, nel Mondo 1');
  assert.equal(tokenGoal({ color: 'viola', n: 1, total: 3 }), '1 su 3: con tre viola si apre la Coppa Gemma viola, nel Mondo 1');
  for (const g of GEMS) {
    const said = Array.from({ length: g.need }, (_, i) => tokenGoal({ color: g.id, n: i + 1, total: g.need }));
    assert.doesNotMatch(said.join(), /undefined/); assert.equal(said[1], `2 su ${g.need}`); assert.equal(said.at(-1), `${g.need} su ${g.need}: ci sono tutti!`);
    // Dove si cercano gli altri: con quel nome ai portali, e sempre anche fuori dal mondo in cui si è preso il primo.
    const where = tokenHint({ color: g.id, n: 1 }), ids = g.id === 'viola' ? LANDS.map((l) => `cristalli:${l.id}`) : Object.keys(TOKENS).filter((t) => TOKENS[t] === g.id).map((t) => `gettone:${t}`);
    assert.equal(ids.length, g.need); for (const id of ids) assert.ok(where.includes(describe(id).label), `${id}: ${where}`);
    assert.ok(new Set(ids.map((id) => describe(id).land)).size > 1); if (g.id === 'viola') assert.equal(new Set(ids.map((id) => describe(id).land)).size, g.need); assert.equal(tokenHint({ color: g.id, n: 2 }), '');
    // È vero ciò che si legge in «Come si gioca»: senza il Mondo 3 nessuna Coppa Gemma si apre.
    const early = { ...full, tokens: yes(Object.keys(TOKENS).filter((t) => describe(`gettone:${t}`).land !== LANDS[2].id)), crystals: yes(LANDS.slice(0, 2).map((l) => l.id)), gems: {} };
    assert.equal(isOpen(early, `gemma:${g.id}`).open, false, g.id);
  }
});

test('nessun nome di prima, nemmeno nelle frasi composte', () => {
  const said = [];
  for (const e of EVENTS) { const d = describe(e.id); said.push(d.title, d.label, d.goal, d.prize, isOpen(newGiro(), e.id).why, isOpen({ ...full, relics: {}, gems: {}, crystals: {}, tokens: {} }, e.id).why); }
  for (const color of [...GEMS.map((g) => g.id)]) said.push(...giroWords.gettone({ color, n: 1, total: 4 }), ...giroWords.gemma({ id: color, n: 1, total: 4 }));
  said.push(...giroWords.trofeo({ id: 'prato', n: 1, total: 12 }), ...giroWords.reliquia({ id: 'prato', n: 1 }), ...giroWords.chiave({ id: B1, n: 1, total: 3 }), ...['campione', 'imprendibile', 'fuoriclasse'].flatMap((id) => giroWords.titolo({ id })), ...giroWords.finale({ id: BF }));
  said.push(...openings(newGiro(), full).map((o) => o.text), ...KARTS.map((k) => k.hint ?? ''), ...ARTICLES.flatMap((a) => [a.name, a.won ?? '']), ...CHARACTERS.flatMap((c) => [c.desc, c.quip]));
  for (const { id } of RIVALS) said.push(adviceOf(id), ...Object.values(moveNames(id)), ...['prima', 'vinto', 'perso'].flatMap((w) => [1, 2].flatMap((n) => linesOf(id, w, n))));
  assert.ok(said.length > 300); assert.ok(said.every((s) => typeof s === 'string' && !/undefined|null/.test(s)));
  assert.deepEqual(said.flatMap((s) => oldNames(s).map((why) => `${why}, in «${s}»`)), []);
});
