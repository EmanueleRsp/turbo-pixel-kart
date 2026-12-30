// La cilindrata dell'Avventura, dal vivo: la presentazione, la prima schermata a che punto si è (all'inizio, a metà, dopo il finale, al 100%), la scelta
// da lì e dalla pausa, l'elenco delle prove, la proposta di scendere dopo tre sconfitte, un salvataggio con le vecchie difficoltà, i due premi che erano
// delle corone e quelli delle dodici reliquie.
// uso: node test/menu/prova-cilindrata.mjs [cartella-schermate]
import { BOSS, IO } from '../own.js';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { run, root } from './browser-kit.mjs';
import { LANDS, TRACKS } from '../../shared/constants.js';
import { EVENTS } from '../../shared/giro/events.js';
import { giroDiProva } from './giro-prova.js';
const [B1, B2, B3, BF] = BOSS;

const out = process.argv[2] || join(root, '.shots/cilindrata');
/** Le dodici reliquie di un grado, tranne quelle dette a parte. */
const relics = (grade, more = {}) => Object.fromEntries(TRACKS.map((t) => [t.id, { grade: more[t.id] ?? grade, ticks: 5000 }]));
const flags = (kind) => Object.fromEntries(EVENTS.filter((e) => e.kind === kind).map((e) => [e.target, true]));
const some = (ids) => Object.fromEntries(ids.map((id) => [id, true]));
const seen = ['intro', 'prove'], tracks = TRACKS.map((t) => t.id);
/** Un'Avventura col finale vinto: trofei e boss; il resto lo si aggiunge a parte. */
const done = (more) => giroDiProva({ seen, trophies: flags('trofeo'), rivals: flags('rivale'), final: 1, ...more });
const all = (more) => done({ final: 2, tokens: flags('gettone'), crystals: flags('cristalli'), gems: flags('gemma'), relics: relics(2), ...more });

await run('La cilindrata', { port: 4471, out }, async (g) => {
  const { page } = g, saved = () => page.evaluate(() => tpk.app.save.active.giro), choices = () => page.evaluate(() => tpk.current.choices);
  const setGiro = (v) => page.evaluate((giro) => { tpk.app.save.update(tpk.app.save.active.code, () => ({ giro })); }, v);
  const landed = async () => { await page.waitForFunction(() => tpk.screen === 'land' && tpk.current.state === 'run', null, { timeout: 60000 }); await g.wait(600); };
  const texts = () => page.evaluate(() => new Promise((ok) => {
    const { art } = tpk.app, { text } = art, all = [];
    art.text = (ctx, s, x, y, o = {}) => { const w = art.measure(String(s), o), l = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x; all.push({ s: String(s), l, r: l + w, y }); return text(ctx, s, x, y, o); };
    requestAnimationFrame(() => { all.length = 0; requestAnimationFrame(() => requestAnimationFrame(() => { art.text = text; ok(all); })); });
  }));
  const read = async () => { const all = await texts(); for (const e of all) assert.ok(e.l >= 0 && e.r <= 480, `esce dallo schermo: «${e.s}» (${e.l}, ${e.r})`); return all.map((e) => e.s); };
  const says = async (re) => { const all = await read(); assert.ok(all.some((s) => re.test(s)), `manca ${re}: ${all.join(' | ')}`); };
  const home = async () => { await page.evaluate(() => tpk.app.flow.giro.home()); await g.until('giro'); await g.wait(900); };
  /** Una gara finita subito: guida il computer, con gli avversari fermi ai blocchi (`win`) o con chi gioca fermo. */
  const race = async (win) => {
    await page.waitForFunction(() => tpk.screen === 'race' && ['intro', 'run'].includes(tpk.current.state), null, { timeout: 60000 }); await g.wait(500);
    for (let i = 0; i < 10 && await g.at() !== 'race:run'; i++) { await g.key('Enter'); await g.wait(400); }
    await g.until('race:run');
    await page.evaluate((ok) => { const s = tpk.current.session, r = s.race; if (ok) for (const k of r.karts) if (!s.localIdxs.includes(k.idx)) r.setBot(k.idx, false); }, win);
    if (win) await page.evaluate(() => pilota.driveRace('bravo'));
    else await page.evaluate(() => { const s = tpk.current.session, r = s.race; let t = performance.now(); s.update(t); for (let n = 0; n < 9000 && !r.isOver() && r.karts.filter((k) => k.finished).length < 11; n++) s.update(t += 100); pilota.driveRace('principiante'); });
    for (let i = 0; i < 20 && await g.at() !== 'race:results'; i++) { await g.key('Enter'); await g.wait(300); }
    await g.until('race:results'); await g.wait(900);
  };
  const prize = async (prizes, opened = []) => { await page.evaluate((p) => tpk.app.go('prize', { ...p, next: () => tpk.app.go('main') }), { prizes, opened }); await g.until('prize'); await g.wait(1300); await clear(); };
  /** Niente finisce sotto ai pulsanti di una scena, a parte l'avviso di passaggio di chi si è appena vestito. */
  const clear = async () => { for (const e of await texts()) assert.ok(e.y <= 221 || /^(Avanti|Mettilo subito|.* ora usa «.*»)$/.test(e.s), `sotto al pulsante: «${e.s}»`); };
  /** La prima schermata con quel Giro: la percentuale scritta, le prove rimaste e l'elenco tornano tra loro. */
  const look = async (giro, name, check = []) => {
    await setGiro(giro); await home(); for (const re of check) await says(re);
    const said = await read(), pct = Number(said.map((t) => /^(\d+)%$/.exec(t)?.[1]).find(Boolean) ?? NaN), rest = Number(said.map((t) => /(?:Restano|Resta) (\d+) prov/.exec(t)?.[1]).find(Boolean) ?? -1);
    assert.ok(!said.some((t) => /Avventura finita|corona|Difficoltà/i.test(t)), said.join(' | '));
    if (rest >= 0) assert.equal(pct, Math.floor(((48 - rest) / 48) * 100), 'percentuale e prove rimaste');
    await g.shot(name);
  };

  await page.evaluate(async () => { globalThis.pilota = await import('/test/menu/giro-pilota.js'); globalThis.campagna = await import('/game/campaign.js'); });
  await g.begin(() => g.key('Enter'));

  // 1) La prima volta: l'ultima scheda della presentazione fa scegliere tra le quattro cilindrate.
  await page.evaluate(() => tpk.app.go('giro-intro')); await g.until('giro-intro'); await g.key('Enter'); await g.wait(300); await g.key('Enter'); await g.wait(500);
  await says(/^Scegli la cilindrata$/); for (const n of [50, 100, 150, 200]) await says(new RegExp(`^${n}cc$`)); await g.shot('00-presentazione');

  // 2) La prima schermata, dall'inizio al 100%. La cilindrata si cambia da lì, in tutti e due i versi, con le quattro scelte subito.
  await look(giroDiProva(), '01-inizio', [/^Inizia$/, /^Chiavi per il finale: 0 su 3$/, /^Prossima prova$/, /^100cc: avversari normali$/]);
  await g.key('ArrowRight', 'ArrowRight'); await g.wait(200); assert.equal((await saved()).cc, 150); await says(/^150cc: avversari difficili$/);
  await g.key('ArrowRight'); assert.equal((await saved()).cc, 200); await g.key('ArrowRight'); assert.equal((await saved()).cc, 50); await g.key('ArrowLeft'); assert.equal((await saved()).cc, 200);
  const half = giroDiProva({ cc: 150, seen, trophies: some(tracks.slice(0, 6)), rivals: some([B1]), relics: { prato: { grade: 2, ticks: 5000 }, bosco: { grade: 1, ticks: 5000 } }, tokens: some(tracks.slice(0, 3)), crystals: some([LANDS[0].id]) });
  await look(half, '02-a-meta', [/^Continua$/, /^Chiavi per il finale: 1 su 3$/, /^Prossima prova$/]);
  await look(done({ relics: { prato: { grade: 2, ticks: 5000 } }, tokens: some(tracks.slice(0, 4)) }), '03-dopo-il-finale', [/ Restano 27 prove$/, /^Da vincere ancora$/, /^11 reliquie, 8 gettoni/]);
  await look(all({ relics: relics(2, { prato: 1, neon: 1 }) }), '04-al-100', [/^100%$/, /^Hai vinto tutte le prove!$/, /^Per il 101%$/, /^Reliquie almeno d'oro: 10 su 12$/]);
  await look(all({ relics: relics(3) }), '05-tutto-preso', [/^101%$/, /^Avventura al 101%$/, /^Hai preso tutto$/]);

  await setGiro(giroDiProva()); await home(); await g.key('KeyH'); await g.wait(600); assert.equal(await page.evaluate(() => tpk.app.help.open), true); await g.key('ArrowRight', 'ArrowRight'); await g.wait(600); await g.shot('05b-aiuto'); await g.key('KeyH'); await g.wait(300);

  // 3) In pausa si cambia. L'elenco delle prove dice solo fatta, da fare, chiusa.
  await setGiro(half); await page.evaluate(() => { tpk.app.flow.giro.begin(); }); await landed(); await g.wait(1500);
  await g.key('Escape'); await g.wait(400); await g.key('ArrowDown', 'ArrowDown', 'ArrowDown'); await g.wait(200); await says(/I premi sono gli stessi a ogni cilindrata/); await says(/^150cc$/); await g.shot('06-pausa');
  await g.key('ArrowRight'); await g.wait(200); assert.equal((await saved()).cc, 200); await g.key('ArrowLeft'); assert.equal((await saved()).cc, 150);
  await g.key('ArrowUp', 'ArrowUp', 'Enter'); await g.wait(500); await says(/^fatta$/); assert.doesNotMatch((await read()).join(' '), /difficoltà|corona|Vinta a/i);
  await page.mouse.move(340, 142); await g.wait(300); await says(/^Già fatta: si può rifare$/); await g.shot('07-elenco-prove'); await g.key('Escape'); await g.wait(300); await g.key('Escape'); await g.wait(400);
  await home();

  // 4) Tre sconfitte di fila a 200cc su una prova mai vinta: si propone di scendere di una.
  await setGiro(giroDiProva({ cc: 200, seen })); await page.evaluate(() => { tpk.app.flow.giro.begin(); }); await landed(); await page.evaluate(() => tpk.app.flow.giro.play('trofeo:prato'));
  for (let n = 1; n <= 3; n++) { await race(false); assert.deepEqual(await choices(), n < 3 ? ['again', 'land'] : ['again', 'slow', 'land'], `sconfitta ${n}`); if (n < 3) await g.key('Enter'); }
  await says(/^A 150cc: kart più lenti, avversari ancora difficili$/); await says(/^Scendi a 150cc$/); await g.shot('08-scendi');
  await g.key('ArrowRight', 'Enter'); await page.waitForFunction(() => tpk.screen === 'race' && ['intro', 'run'].includes(tpk.current.state), null, { timeout: 60000 });
  assert.equal(await page.evaluate(() => tpk.current.session.race.config.cc), 150); assert.equal((await saved()).cc, 150);
  await race(true); assert.ok((await saved()).trophies.prato);
  // Dove si corre da soli la proposta parla dei tempi, non di avversari: la terza sconfitta di una reliquia a 100cc.
  await home(); await setGiro(giroDiProva({ cc: 100, seen, trophies: some(tracks.slice(0, 4)), rivals: some([B1]), losses: { 'reliquia:prato': 2 } }));
  await page.evaluate(() => { tpk.app.flow.giro.begin(); }); await landed(); await page.evaluate(() => tpk.app.flow.giro.play('reliquia:prato')); await race(false);
  assert.deepEqual(await choices(), ['again', 'slow', 'land']); await says(/^A 50cc: kart più lenti, tempi da battere più alti$/); await g.shot('08b-scendi-reliquia'); await home();

  // 5) Un salvataggio di quando c'erano le difficoltà: le vittorie restano, la difficoltà diventa cilindrata e i premi avuti anche.
  const wins = (ids, c) => Object.fromEntries(ids.map((id) => [id, { n: 1, c }])), story = EVENTS.filter((e) => ['trofeo', 'rivale', 'finale'].includes(e.kind)).map((e) => e.id);
  const old = { ...done(), cc: undefined, pace: 'duecento', by: { duecento: wins(story, 200) } };
  await page.evaluate((giro) => { const { code } = tpk.app.save.active, key = Object.keys(localStorage).find((k) => k.endsWith(':v2')), book = JSON.parse(localStorage.getItem(key)); book.accounts.find((a) => a.code === code).giro = giro; localStorage.setItem(key, JSON.stringify(book)); }, old);
  await page.reload(); await page.waitForFunction(() => globalThis.tpk?.screen === 'title', null, { timeout: 60000 });
  await page.evaluate(async () => { globalThis.pilota = await import('/test/menu/giro-pilota.js'); globalThis.campagna = await import('/game/campaign.js'); });
  await g.begin(() => g.key('Enter')); await home(); await says(/^200cc$/); await g.shot('09-salvataggio-di-prima');
  let now = await saved(); assert.deepEqual([now.cc, now.kept, 'pace' in now, 'by' in now, Object.keys(now.trophies).length], [200, { rivincita: true, tutto: true }, false, false, 12]);

  // 6) I due premi: il titolo alla rivincita col boss finale, la tinta a chi vince l'ultima prova rimasta.
  const win = async (giro, id, heads, name) => {
    await setGiro(giro); await page.evaluate(() => { tpk.app.flow.giro.begin(); }); await landed(); await page.evaluate((e) => tpk.app.flow.giro.play(e), id); await race(true);
    for (let i = 0; i < 30 && await page.evaluate(() => tpk.screen) !== 'prize'; i++) { await g.key('Enter'); await g.wait(700); }
    await g.until('prize'); let found = false;
    for (let i = 0; i < 6 && !found; i++) { await g.wait(1500); const said = await read(); found = heads.every((re) => said.some((s) => re.test(s))); if (!found) await g.key('Enter'); }
    assert.ok(found, `${id}: manca il premio`); await clear(); await g.shot(name);
  };
  await win(done({ relics: relics(1) }), `rivincita:${BF}`, [/^Fuoriclasse!$/, /è tuo: lo scegli dal Profilo$/], '10-titolo-fuoriclasse');
  assert.equal(await page.evaluate(() => tpk.app.save.active.title || ''), '', 'il titolo lo sceglie chi gioca');
  await page.reload(); await page.waitForFunction(() => globalThis.tpk?.screen === 'title', null, { timeout: 60000 });
  await page.evaluate(async () => { globalThis.pilota = await import('/test/menu/giro-pilota.js'); globalThis.campagna = await import('/game/campaign.js'); });
  await g.begin(() => g.key('Enter'));
  await win(all({ cc: 50, crystals: some([LANDS[0].id, LANDS[1].id]) }), `cristalli:${LANDS[2].id}`, [/^Cangiante!$/], '11-tinta-cangiante');

  // 7) Profilo, scheda LAN, Garage.
  await setGiro(all()); await page.evaluate(() => tpk.app.save.update(tpk.app.save.active.code, () => ({ title: 'fuoriclasse' })));
  await page.evaluate(() => tpk.app.go('passport')); await g.until('passport'); await g.wait(700); await says(/^Fuoriclasse$/); await g.shot('12-profilo');
  await page.evaluate(async (io) => {
    const { createCardView } = await import('/net/ui-card.js'), { cardOf } = await import('/shared/net/card.js'), { giroFor } = await import('/game/own.js'), { app } = tpk, a = app.save.active;
    const view = createCardView({ ...app, stats: () => null, onKick() {} }), { draw } = tpk.current; view.show({ id: 1, name: 'Lia', char: io, body: 'carrello', paint: 'cangiante', title: a.title }); view.fill({ id: 1, card: cardOf(a, giroFor(a)) });
    const page = tpk.current; globalThis.closeCard = () => { page.draw = draw; };
    page.draw = (ctx, dt) => { draw(ctx, dt); view.update(dt); view.draw(ctx); };
  }, IO); await g.wait(400); await says(/^Fuoriclasse$/); await g.shot('13-scheda-lan'); await page.evaluate(() => closeCard());

  // I nomi delle tinte non toccano il lucchetto, e di ognuna si legge come si vince e a che punto si è.
  const paints = async () => { await page.evaluate((char) => tpk.app.go('garage', { from: 'main', char }), IO); await g.until('garage'); await g.key('ArrowDown', 'ArrowDown', 'ArrowDown'); for (let i = 0; i < 9 && !(await read()).includes('Oro puro'); i++) await g.key('ArrowDown'); await says(/^Oro puro$/); await g.key('ArrowRight'); };
  /** Dalla prima casella: su c'è l'ultima riga, con la cangiante da sola, e sopra di lei le tinte delle reliquie. */
  const lands = async (name, key) => { await g.key(key); await g.wait(250); assert.equal(await page.evaluate(() => tpk.current.trying), name); };
  await setGiro(done({ final: 1, relics: relics(1, { prato: 2, neon: 3, bosco: 2, laguna: 2, scalo: 2 }) })); await paints(); for (const e of await texts()) if (['Oro puro', 'Platino', 'Cangiante'].includes(e.s) && e.l > 282 && e.y < 190) assert.ok(e.r <= (e.l < 370 ? 358 : 452), `${e.s} tocca il lucchetto: ${e.r}`);
  for (const [name, key, how] of [['cangiante', 'ArrowUp', /^Vinci tutte le prove dell'Avventura: ne hai/], ['zecchino', 'ArrowUp', /^Porta le 12 reliquie almeno a oro/], ['platino', 'ArrowRight', /^Porta le 12 reliquie a platino/]]) { await lands(name, key); await says(how); await g.shot(`15-da-vincere-${name}`); }

  await page.evaluate(() => tpk.app.go('accounts', { from: 'main' })); await g.until('accounts'); await g.wait(500); await says(/^Avventura al \d+%$/); await g.shot('14-chi-gioca');

  // 8) Le dodici reliquie. Dal 101% in poi l'Avventura conta il platino; con l'ultima di platino, presa correndo, arrivano tinte e titolo.
  const full = (grade, more) => all({ relics: relics(grade, more) });
  await page.evaluate(() => tpk.app.save.update(tpk.app.save.active.code, () => ({ title: '' })));
  await setGiro(full(2, { prato: 1 })); await home(); await says(/^Reliquie almeno d'oro: 11 su 12$/); await g.shot('16-al-100');
  await setGiro(full(2, { prato: 3, neon: 3, bosco: 3 })); await home(); await says(/^101%$/); await says(/^Reliquie di platino: 3 su 12$/); await g.shot('17-al-101');
  await setGiro(full(3, { prato: 1 })); await home(); await page.evaluate(() => { tpk.app.flow.giro.begin(); }); await landed();
  /** Una Corsa reliquia vera, col cronometro fermato abbastanza da valere il platino. */
  const relicRace = async () => {
    await page.evaluate(() => tpk.app.flow.giro.play('reliquia:prato')); await page.waitForFunction(() => tpk.screen === 'race' && ['intro', 'run'].includes(tpk.current.state), null, { timeout: 60000 }); await g.wait(500);
    for (let i = 0; i < 10 && await g.at() !== 'race:run'; i++) { await g.key('Enter'); await g.wait(400); }
    await g.until('race:run'); await page.evaluate(() => { tpk.current.session.race.rule.frozen += 2400; }); await page.evaluate(() => pilota.driveRace('bravo'));
    for (let i = 0; i < 20 && await g.at() !== 'race:results'; i++) { await g.key('Enter'); await g.wait(300); }
    await g.until('race:results'); await g.wait(900);
  };
  await relicRace(); now = await saved(); assert.equal(now.relics.prato.grade, 3); await g.shot('18-ricevuta'); await g.key('Enter'); await g.until('prize');
  for (const [head, name, more] of [[/^Reliquia di platino!$/, '19-reliquia'], [/^Oro puro!$/, '20-oro-puro', /almeno a oro$/], [/^Platino!$/, '21-platino', /a platino$/], [/^Imprendibile!$/, '22-titolo', /è tuo: lo scegli dal Profilo$/]]) {
    await g.wait(1500); await clear(); await says(head); if (more) await says(more); await g.shot(name);
    if (name === '20-oro-puro') await g.key('ArrowRight'); if (name === '21-platino') await says(/^Mettilo subito$/); await g.key('Enter');
  }
  await landed(); assert.deepEqual(await page.evaluate(() => { const { active: a, profile } = tpk.app.save; return [a.title || '', a.garage.looks[profile.picks[0].char].paint, a.garage.owned]; }), ['', 'platino', []]);
  await relicRace(); assert.deepEqual(await choices(), ['land', 'again'], 'rifacendola non si ritira niente'); await home(); await says(/^Hai tutte le reliquie di platino$/); await says(/^Hai preso tutto$/); await g.shot('23-tutto-preso');
  const finale = async (name) => { await page.evaluate(() => tpk.app.go('finale', { level: 2, next: () => tpk.app.go('main') })); await page.waitForFunction(() => tpk.screen === 'finale' && tpk.current.ready, null, { timeout: 60000 }); for (let i = 0; i < 20 && await page.evaluate(() => tpk.current.step) < 5; i++) { await g.key('Enter'); await g.wait(500); } await g.wait(700); const said = (await read()).join(' '); await g.shot(name); await page.evaluate(() => tpk.app.go('main')); await g.until('main'); return said; };
  await setGiro(full(3, { prato: 2 })); assert.match(await finale('24-finale-11-platini'), /Reliquie di platino: 11 su 12\. Con 12 vinci una tinta e un titolo\./);
  await setGiro(full(3)); assert.match(await finale('25-finale-tutto-preso'), /Hai tutte le reliquie di platino\. Hai preso tutto\./);
  await page.evaluate(() => { tpk.app.save.update(tpk.app.save.active.code, () => ({ title: 'imprendibile' })); tpk.app.go('passport'); }); await g.until('passport'); await g.wait(700); await says(/^Imprendibile$/); await g.shot('26-profilo');
});
