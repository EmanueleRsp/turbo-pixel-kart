// Le spiegazioni dell'Avventura dal vivo: lo schema di «Come si gioca», il primo gettone di ogni colore, le prove facoltative una volta sola
// (anche per chi aveva già battuto un boss) e il consiglio sul boss, che si apre solo a chiederlo: tastiera, controller, mouse, tocco.
// uso: node test/menu/prova-spiegazioni.mjs [cartella-schermate]
import { BOSS } from '../own.js';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { run, root } from './browser-kit.mjs';
import { giroDiProva } from './giro-prova.js';
const [B1, B2, B3, BF] = BOSS;

const out = process.argv[2] || join(root, '.shots/spiegazioni');
const four = { prato: true, spiaggia: true, fabbrica: true, bosco: true };

await run('Le spiegazioni dell\'Avventura', { port: 4411, out, context: { hasTouch: true } }, async (g) => {
  const { page } = g, giro = () => page.evaluate(() => tpk.app.flow.giro.giro), choices = () => page.evaluate(() => tpk.current.choices);
  const setGiro = (more) => page.evaluate((v) => { tpk.app.save.update(tpk.app.save.active.code, () => ({ giro: v })); }, giroDiProva({ seen: ['intro'], ...more }));
  const landed = async () => { await page.waitForFunction(() => tpk.screen === 'land' && tpk.current.state === 'run', null, { timeout: 60000 }); await g.wait(500); };
  /** Ogni scritta di questo fotogramma, coi bordi: niente esce dallo schermo. Ritorna i testi. */
  const texts = () => page.evaluate(() => new Promise((ok) => {
    const { art } = tpk.app, { text } = art, all = [];
    art.text = (ctx, s, x, y, o = {}) => { const w = art.measure(String(s), o) * (o.scale || 1), l = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x; all.push({ s: String(s), l, r: l + w }); return text(ctx, s, x, y, o); };
    requestAnimationFrame(() => { all.length = 0; requestAnimationFrame(() => requestAnimationFrame(() => { art.text = text; ok(all); })); });
  }));
  const read = async () => { const all = await texts(); for (const e of all) assert.ok(e.l >= 0 && e.r <= 480, `esce dallo schermo: «${e.s}» (${e.l}, ${e.r})`); return all.map((e) => e.s); };

  await page.evaluate(async () => { globalThis.pilota = await import('/test/menu/giro-pilota.js'); pads.plug(0); });
  await g.begin(() => g.key('Enter'));

  // 1) Lo schema.
  await page.evaluate(() => tpk.app.go('howto', { page: 'giro' })); await g.until('howto'); await g.wait(500); await g.shot('1-schema');
  const map = await read(); for (const s of ['La storia', 'Corsa reliquia', 'Coppa Gemma']) assert.ok(map.includes(s), s);

  // 2) Il primo gettone di ogni colore dice a che cosa serve, dal secondo c'è il conto.
  for (const [color, n, total] of [['rossa', 1, 4], ['verde', 1, 4], ['blu', 1, 4], ['viola', 1, 3], ['rossa', 2, 4], ['viola', 3, 3]]) {
    await page.evaluate((p) => tpk.app.go('prize', { prizes: [{ kind: 'gettone', id: p.color === 'viola' ? 'terracasa' : 'prato', ...p }], opened: [], next: () => tpk.app.go('main') }), { color, n, total });
    await g.until('prize'); await g.wait(500); await g.shot(`2-gettone-${color}-${n}`);
    const said = await read(), line = said.find((s) => s.startsWith(`${n} su ${total}`)); assert.equal(/Coppa Gemma/.test(line), n === 1, line); assert.equal(said.some((s) => s.startsWith('Gli altri: ')), n === 1);
    await g.key('Enter'); await g.wait(700); if (await g.at() === 'prize') await g.key('Enter'); await g.until('main');
  }

  // 3) Chi aveva già battuto il boss trova la spiegazione prima del mondo, una volta sola.
  await setGiro({ trophies: four, rivals: { [B1]: true } });
  await page.evaluate(() => tpk.app.flow.giro.begin()); await g.until('prize'); await g.wait(1200); await g.shot('3-prove-spiegate');
  assert.ok((await read()).some((s) => /facoltative/.test(s))); assert.ok((await giro()).seen.includes('prove'));
  await g.key('Enter'); await landed(); await page.evaluate(() => tpk.app.flow.giro.home()); await g.until('giro'); await page.evaluate(() => tpk.app.flow.giro.begin()); await landed();

  // Battendolo adesso: la spiegazione sta tra le cose che si sono aperte, e tornando nel mondo non c'è più.
  /** Un duello finito subito: `win` decide chi arriva primo. L'esito passa dalle regole vere. */
  const duel = async (win, name) => {
    await page.waitForFunction(() => tpk.screen === 'race' && ['intro', 'run'].includes(tpk.current.state), null, { timeout: 60000 }); await g.wait(500);
    for (let i = 0; i < 10 && await g.at() !== 'race:run'; i++) { await g.key('Enter'); await g.wait(400); }
    await g.until('race:run');
    // Chi deve perdere resta fermo finché il boss non ha finito; chi deve vincere guida come una persona, col boss fermo ai blocchi.
    if (win) { await page.evaluate(() => { const s = tpk.current.session, r = s.race; r.setBot(r.karts.find((k) => !s.localIdxs.includes(k.idx)).idx, false); }); await page.evaluate(() => pilota.driveRace('bravo')); }
    else await page.evaluate(() => {
      const s = tpk.current.session, r = s.race, his = r.karts.find((k) => !s.localIdxs.includes(k.idx)); let t = performance.now(); s.update(t);
      for (let n = 0; n < 9000 && !r.isOver() && !his.finished; n++) s.update(t += 100);
      pilota.driveRace('principiante');
    });
    for (let i = 0; i < 20 && await g.at() !== 'race:results'; i++) { await g.key('Enter'); await g.wait(300); }
    await g.until('race:results'); await g.wait(900); if (name) await g.shot(name);
  };
  const LABEL = 'Vuoi un consiglio?', shown = async () => (await read()).includes('Come si batte'), went = async () => (await read()).some((s) => s.startsWith('Com\'è andata'));

  // 4) Il consiglio: niente per due sconfitte, alla terza lo si può chiedere.
  await setGiro({ trophies: four }); await page.evaluate((id) => tpk.app.flow.giro.play(id), `rivale:${B1}`);
  for (let n = 1; n <= 3; n++) {
    await duel(false, `4-sconfitta-${n}`); assert.equal((await giro()).losses[`rivale:${B1}`], n);
    assert.deepEqual(await choices(), n < 3 ? ['again', 'land'] : ['again', 'slow', 'land', 'advice']); assert.equal(await shown(), false); assert.ok(await went());
    if (n < 3) await g.key('Enter');
  }
  await g.key('ArrowRight', 'ArrowRight', 'ArrowRight', 'Enter'); await g.wait(200); assert.ok(await shown(), 'tastiera'); assert.ok(await went()); await g.shot('4-consiglio-aperto');
  await g.key('Enter'); await g.wait(200); assert.equal(await shown(), false, 'si richiude');
  await g.pad(0, 'A'); await g.wait(200); assert.ok(await shown(), 'controller'); await g.pad(0, 'LEFT', 'RIGHT', 'A'); await g.wait(200); assert.equal(await shown(), false);
  const spot = async () => { const e = (await texts()).find((x) => x.s === LABEL || x.s === 'Chiudi il consiglio'), box = await page.locator('canvas').first().boundingBox(); return [box.x + ((e.l + e.r) / 2) * box.width / 480, box.y + 255 * box.height / 270]; };
  await page.mouse.click(...await spot()); await g.wait(250); assert.ok(await shown(), 'mouse'); await page.touchscreen.tap(...await spot()); await g.wait(250); assert.equal(await shown(), false, 'tocco');
  await page.touchscreen.tap(...await spot()); await g.wait(250); assert.ok(await shown(), 'tocco');
  // Rifiutata la proposta di andare più piano, il consiglio resta a disposizione.
  await g.key('ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'Enter'); await duel(false, '4-sconfitta-4'); assert.equal((await giro()).hinted, true); assert.deepEqual(await choices(), ['again', 'land', 'advice']); assert.equal(await shown(), false);

  // Vinto: chiave, kart, prove spiegate, porta; poi il mondo, senza ripetere niente.
  await g.key('Enter'); await duel(true); assert.deepEqual(await choices(), ['next']); await g.key('Enter'); await g.until('prize');
  let told = 0;
  for (let i = 0; i < 24 && await page.evaluate(() => tpk.screen) === 'prize'; i++) { await g.wait(1300); if (await page.evaluate(() => tpk.current.page?.gate?.first && tpk.screen === 'prize')) { if (!told) { await read(); await g.shot('3-prove-dopo-il-boss'); } told = 1; } if (await page.evaluate(() => tpk.screen === 'prize' && tpk.current.page?.prize?.kind === 'kart')) await g.key('ArrowRight', 'ArrowRight'); await g.key('Enter'); await g.wait(500); }
  assert.equal(told, 1); await landed();

  // Rifacendo un boss già battuto il consiglio arriva lo stesso alla terza di fila.
  await page.evaluate(() => { tpk.app.flow.giro.begin(); }); await landed(); await page.evaluate((id) => tpk.app.flow.giro.play(id), `rivale:${B1}`);
  for (let n = 1; n <= 3; n++) { await duel(false); assert.deepEqual(await choices(), n < 3 ? ['again', 'land'] : ['again', 'land', 'advice']); assert.equal(await shown(), false); if (n < 3) await g.key('Enter'); }

});
