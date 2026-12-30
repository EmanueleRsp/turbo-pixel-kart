// Account nel gioco vero: migrazione, la scelta dell'account, creazione, modifica, file, cancellazione, posti dello schermo diviso e registrazione delle gare.
// uso: node test/menu/prova-account.mjs [cartella-schermate]
import { IO } from '../own.js';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { run, root } from './browser-kit.mjs';

const out = process.argv[2] || join(root, '.shots/account'), port = 4329;
const old = {
  v: 1, driving: 2, options: { music: 0 }, extra: { nomeLan: 'Lia' }, profile: { cc: '150', skill: 'difficile' },
  records: { 'prato:150': { total: { ticks: 4300, char: IO, body: 'moto' }, lap: { ticks: 1400, char: IO, body: 'moto' } } }, trophies: { 'saetta:150': { rank: 1, stars: 3, points: 60 } },
};

/** La gara in corso va in fondo guidata dai comandi delle persone, non dal bot: solo così conta come giocata. `win`: chi deve arrivare primo. */
const drive = (g, win = null) => g.page.evaluate(async (first) => {
  const { initBot, thinkBot } = await import('/shared/sim/ai.js');
  const s = tpk.current.session, r = s.race, me = s.localIdxs.map((i) => r.karts[i]);
  for (const k of me) initBot(r, k);
  const step = r.step.bind(r);
  r.step = () => {
    for (const k of me) if (!k.finished) r.setInput(k.idx, thinkBot(r, k));
    // Gli altri restano fermi: serve chi vince, non come.
    if (first !== null) for (const k of r.karts) if (k !== me[first] && !k.finished) { k.vx = k.vy = 0; }
    step();
    if (first !== null && me[first].finished) for (const k of me) if (!k.finished) { k.lap = 3; k.lapTimes = [1500, 1500, 1500]; k.finished = true; k.finishTick = r.tick; r.finishOrder.push(k.idx); }
  };
  let t = performance.now(); s.update(t);
  for (let n = 0; n < 6000 && !r.isOver(); n++) s.update((t += 100));
  s.update(performance.now());
  return r.phase;
}, win);

await run('Account', { port, out, save: old, context: { acceptDownloads: true } }, async (g) => {
  const { page } = g, ev = (f, a) => page.evaluate(f, a), names = () => ev(() => tpk.app.save.accounts.map((a) => a.name));
  await g.begin(() => g.key('Enter')); assert.deepEqual(await names(), ['Lia']); await g.shot('01-menu');
  await g.key('ArrowRight'); await g.wait(200); await g.shot('02-menu-targhetta'); await g.key('Enter'); await g.until('accounts'); await g.wait(300); await g.shot('03-uno-solo');

  // Nuovo account, col nome scritto a tastiera
  await g.key('ArrowDown', 'Enter'); await g.wait(300); await page.keyboard.type('Bea'); await g.wait(200); await g.shot('04-nuovo'); await g.key('Enter'); await g.key('ArrowRight'); await g.wait(200);
  await ev(() => { tpk.app.input.flush(); }); await page.mouse.click(700, 472); await g.wait(400); assert.deepEqual(await names(), ['Lia', 'Bea']); await g.shot('05-due');
  await g.key('Enter'); await g.until('main'); assert.equal(await ev(() => tpk.app.save.active.name), 'Bea');

  // Riaprendo il gioco si chiede chi gioca
  await page.reload(); await g.until('title', 60000); for (let i = 0; i < 20 && (await g.at()) !== 'accounts'; i++) { await g.key('Enter'); await g.wait(700); } await g.until('accounts'); await g.shot('06-chi-gioca');
  await g.key('Escape'); await g.until('title'); for (let i = 0; i < 20 && (await g.at()) !== 'accounts'; i++) { await g.key('Enter'); await g.wait(700); } await g.until('accounts');
  await g.key('ArrowUp', 'Enter'); await g.until('main'); assert.equal(await ev(() => tpk.app.save.active.name), 'Lia');
  // Il tempo della guida di prima resta in archivio e la bacheca riparte da quelli nuovi
  assert.equal(await ev(() => tpk.app.save.books[2]['prato:150'].total.ticks), 4300); assert.equal(await ev(() => tpk.app.save.record('prato', '150').total), null);
  await ev(() => { const { save } = tpk.app; save.addTime('neon', '150', { total: 4100, lap: 1350, ...save.profile.picks[0] }); });
  await ev(() => tpk.app.go('records')); await g.until('records'); await g.key('ArrowRight'); await g.wait(400); await g.shot('07-record-coi-nomi'); await ev(() => tpk.app.go('options')); await g.until('options'); await g.shot('08-opzioni');

  // Porta con te: si scarica, si cambia qualcosa, si ricarica e si sceglie
  await ev(() => tpk.app.go('accounts', { from: 'main' })); await g.until('accounts');
  const got = page.waitForEvent('download'); await page.mouse.click(690, 356); const file = join(out, 'lia.json'), d = await got; await d.saveAs(file); assert.equal(d.suggestedFilename().endsWith('-kart-lia.json'), true); await g.wait(400); await g.shot('09-scaricato');
  await ev(() => { const { save } = tpk.app; save.update(save.active.code, (a) => ({ stats: { ...a.stats, races: 12, wins: 5 } })); });
  const pick = async (path) => { const c = page.waitForEvent('filechooser'); await page.mouse.click(322, 436); await (await c).setFiles(path); await g.wait(500); };
  await pick(file); await g.shot('10-quale-tieni'); await g.key('Escape'); await g.wait(200); assert.equal(await ev(() => tpk.app.save.active.stats.races), 12, 'annullare non cambia nulla');
  await pick(file); await g.key('ArrowRight', 'Enter'); await g.wait(300); assert.equal(await ev(() => tpk.app.save.active.stats.races), 0); assert.equal((await names()).length, 2);
  const text = readFileSync(file, 'utf8'); writeFileSync(join(out, 'rotto.json'), text.replace('"Lia"', '"Leo"')); await pick(join(out, 'rotto.json')); await g.shot('11-file-rovinato'); assert.equal((await names()).length, 2);
  // Col gamepad la finestra del browser non si può aprire: lo si dice, e il resto si comanda
  await ev(() => pads.plug(0)); await g.pad(0, 'DOWN'); await g.wait(200);

  // Cancellare chiede conferma, e il pulsante già scelto è «Annulla»
  await g.key('ArrowUp', 'ArrowUp', 'ArrowDown'); await page.mouse.click(860, 356); await g.wait(300); await g.shot('12-cancellare'); await g.key('Enter'); await g.wait(200); assert.equal((await names()).length, 2);

  // Schermo diviso: il primo cambia account, il secondo entra da ospite e poi sceglie
  await ev(() => tpk.app.flow.start('single', { local: true })); await g.until('players'); await g.key('Space', 'Enter'); await g.wait(300); await g.shot('13-posti');
  const seats = () => ev(() => [0, 1].map((n) => tpk.app.save.account(tpk.app.save.placeAt(n)).name)); assert.deepEqual(await seats(), ['Lia', 'Ospite']);
  await g.key('ArrowRight'); assert.deepEqual(await seats(), ['Lia', 'Bea']); await g.key('KeyD'); assert.deepEqual(await seats(), ['Ospite', 'Bea']); await g.key('KeyD'); assert.deepEqual(await seats(), ['Lia', 'Bea']); await g.shot('14-ognuno-il-suo');
  await g.key('Space'); await g.until('class'); await g.key('Enter'); await g.until('driver'); await g.shot('15-piloti'); await ev(() => { Object.assign(tpk.app.save.profile, { trackId: 'neon', cc: '150', skill: 'difficile', laps: 3, bots: 10 }); tpk.app.flow.launch(); });
  await g.until('race:intro'); await g.key('Enter'); await g.until('race:run'); await g.wait(1500); await g.shot('16-gara'); assert.equal(await drive(g, 1), 'finished'); await g.until('race:results'); await g.wait(700); await g.shot('17-risultati');
  const after = await ev(() => tpk.app.save.accounts.map((a) => [a.name, a.stats.races, a.stats.wins, a.shiny, Object.values(a.stats.duels)]));
  const bea = await ev(() => tpk.app.save.accounts[1].profile.picks[0].char);
  assert.deepEqual(after, [['Lia', 1, 0, {}, [{ name: 'Bea', w: 0, l: 1 }]], ['Bea', 1, 1, { [bea]: ['neon'] }, [{ name: 'Lia', w: 1, l: 0 }]]]);

  // Una coppa in due: ognuno si porta via il suo trofeo
  await ev(() => { Object.assign(tpk.app.save.profile, { cup: 'peperoncino', cc: '100' }); tpk.app.flow.mode = 'gp'; tpk.app.flow.launch(); });
  for (let r = 0; r < 4; r++) { await g.until('race:intro'); await g.key('Enter'); await g.until('race:run'); assert.equal(await drive(g, 0), 'finished'); await g.until('race:results'); await g.key('Enter'); await g.until('standings'); await g.wait(2600); await g.key('Enter'); }
  await g.until('podium'); await g.wait(3600); await g.shot('18-podio');
  assert.deepEqual(await ev(() => tpk.app.save.accounts.map((a) => a.trophies['peperoncino:100']?.rank)), [1, 2]); assert.equal(await ev(() => tpk.app.flow.trophyIsBest), true);

  // Tutto resta dopo aver riaperto, e il salvataggio di prima è ancora lì
  await page.reload(); await g.until('title', 60000); assert.deepEqual(await ev(() => tpk.app.save.accounts.map((a) => a.stats.races)), [5, 5]);
  assert.deepEqual(await ev(() => { const k = Object.keys(localStorage).find((e) => e.endsWith(':v1')); return JSON.parse(localStorage.getItem(k)); }), old);

  // In otto non se ne aggiungono altri
  await ev(() => { while (tpk.app.save.create({ name: 'Nomelunghiss' })); tpk.app.go('accounts', { from: 'main' }); }); await g.until('accounts'); await g.wait(400); await g.shot('19-otto'); assert.equal((await names()).length, 8);
});
