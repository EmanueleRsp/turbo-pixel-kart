// Il manuale e i «?» nel browser: ogni voce si apre coi comandi veri, si fotografa e riporta dov'era.
// uso: node test/menu/prova-manuale.mjs <voci|aiuti|gara|tocco|lan> [cartella-schermate]
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { run, root } from './browser-kit.mjs';

const part = process.argv[2] || 'voci', out = process.argv[3] || join(root, '.shots/manuale', part);
const PARTS = { voci, aiuti, gara, tocco, lan };
const port = 4670 + Object.keys(PARTS).indexOf(part);
const options = { tocco: { context: { hasTouch: true, isMobile: true }, viewport: { width: 844, height: 390 } } }[part] || {};
const manual = (g) => g.page.evaluate(() => { const m = tpk.screen === 'race' ? tpk.current.pause.manual : tpk.current; return m && [m.page, m.entry]; });
const go = async (g, name, params) => { await g.page.evaluate(([n, p]) => tpk.app.go(n, p), [name, params]); await g.until(name); };

/** Tutte le schede, voce per voce; poi mouse, rotella e gamepad. */
async function voci(g) {
  await g.begin(() => g.key('Enter')); await go(g, 'howto'); await g.shot('comandi-tastiera');
  await g.key('ArrowDown', 'ArrowRight'); await g.shot('comandi-gamepad'); await g.key('ArrowUp', 'ArrowRight');
  assert.deepEqual(await manual(g), ['tech', 'partenza']);
  const pages = await g.page.evaluate(async () => (await import('/ui/howto.js')).PAGES.slice(1).map((p) => p.id));   // anche quelle di un gioco solo
  for (const page of pages) {
    await g.wait(300); await g.key('ArrowDown');
    const seen = [];
    for (let n = 0; n < 40; n++) {
      const [at, id] = await manual(g);
      assert.equal(at, page); if (seen.includes(id)) break;
      seen.push(id); await g.wait(page === 'items' ? 60 : 900); await g.shot(`${page}-${String(n + 1).padStart(2, '0')}-${id}`);
      await g.key(page === 'items' ? 'ArrowRight' : 'ArrowDown');
    }
    console.log(page, seen.length, 'voci');
    if (page === 'items') assert.equal(seen.length, await g.page.evaluate(async () => (await import('/shared/constants.js')).ITEM_IDS.length), 'tutti gli oggetti, tripli compresi');
    while ((await g.page.evaluate(() => tpk.current.deep))) await g.key('ArrowUp');
    if (page !== pages.at(-1)) await g.key('ArrowRight');
  }
  // Le lezioni stanno sopra alle schede: ci si arriva con le frecce, e uscendo si torna al manuale.
  await go(g, 'howto', { page: 'tech' }); await g.key('ArrowUp'); await g.wait(300); await g.shot('lezioni'); await g.key('Enter'); await g.until('school'); await g.page.waitForFunction(() => tpk.current.state === 'run'); await g.wait(400); await g.key('Escape'); await g.wait(300); await g.key('ArrowUp', 'Enter'); await g.until('howto');
  // Mouse: un clic sceglie, la rotella scorre.
  await go(g, 'howto', { page: 'items' }); await g.page.mouse.click(20 + 33 * 2 * 2 + 20, 60 * 2 + 36 * 2 + 40); await g.wait(200); const [, before] = await manual(g); assert.notEqual(before, 'buccia', 'il clic sceglie'); await g.page.mouse.wheel(0, 100); await g.wait(200); assert.notEqual((await manual(g))[1], before, 'la rotella passa alla voce dopo');
  await g.page.evaluate(() => pads.plug(0)); await g.pad(0, 'UP'); await g.wait(200); await g.shot('oggetto-gamepad'); await go(g, 'howto', { page: 'tech', entry: 'planata' }); await g.wait(900); await g.shot('planata-gamepad');
  await g.pad(0, 'B'); await g.until('main');
}

/** Il «?» della schermata aperta: si apre, si legge e la schermata è rimasta dov'era. */
async function help(g, name, key = 'KeyH') {
  await g.wait(300); await g.shot(`${name}-0`);
  await (key === 'pad' ? g.pad(0, 'Y') : g.key(key)); assert.equal(await g.page.evaluate(() => tpk.app.help.open), true, name);
  const n = await g.page.evaluate(() => tpk.app.help.deck.count); assert.ok(n >= 1 && n <= 4, `${name}: ${n} schede`);
  for (let i = 0; i < n; i++) { await g.wait(1000); await g.shot(`${name}-${i + 1}`); if (i < n - 1) await g.key('ArrowRight'); }
  const was = await g.at(); await g.key(key === 'pad' ? 'Escape' : key); await g.wait(100);
  assert.equal(await g.page.evaluate(() => tpk.app.help.open), false, 'lo stesso tasto lo chiude'); assert.equal(await g.at(), was, 'si resta dov\'era');
  console.log(name, n, 'schede');
}

/** Tutte le schermate dei menu, ognuna col suo «?». */
async function aiuti(g) {
  const flow = (mode, local = false) => g.page.evaluate(([m, l]) => { tpk.app.flow.mode = m; tpk.app.flow.local = l; }, [mode, local]);
  await g.begin(() => g.key('Enter')); assert.equal((await g.key('KeyH'), await g.page.evaluate(() => tpk.app.help.open)), false, 'nel menu principale non c\'è niente da spiegare');
  await flow('gp'); await go(g, 'class'); await g.key('ArrowRight'); await help(g, 'cilindrata-gp');
  await go(g, 'driver'); await help(g, 'pilota'); await go(g, 'cup'); await help(g, 'coppa');
  await flow('single'); await go(g, 'track'); await help(g, 'pista'); await go(g, 'rules'); await g.key('ArrowDown'); await help(g, 'regole-gara');
  await flow('trial'); await go(g, 'track'); await help(g, 'pista-prova');
  await flow('battle'); await go(g, 'class'); await help(g, 'cilindrata-battaglia'); await go(g, 'rules'); await help(g, 'regole-battaglia');
  await flow('teams'); await go(g, 'rules'); await help(g, 'regole-squadre'); await flow('knockout'); await go(g, 'rules'); await help(g, 'regole-eliminazione');
  await flow('night'); await go(g, 'rules'); await help(g, 'regole-torneo'); await go(g, 'records'); await g.key('ArrowRight');
  await g.page.evaluate(() => pads.plug(0)); await g.pad(0, 'UP'); await help(g, 'record', 'pad');
  // Le schermate di un gioco solo.
  for (const name of await g.page.evaluate(async () => { const { HELP_OWN } = await import('/ui/howto-own.js'); return ['garage', 'passport', 'giro'].filter((n) => HELP_OWN[n]); })) { await go(g, name); await help(g, name); }
  // Col mouse, dal pulsante.
  await go(g, 'driver'); await g.page.mouse.click(930, 34); await g.wait(200); assert.equal(await g.page.evaluate(() => tpk.app.help.open), true, 'il «?» si clicca');
  await g.key('Escape'); assert.equal(await g.at(), 'driver');
}

/** Dalla pausa: il manuale si apre sull'oggetto in mano e riporta alla pausa, da soli e a schermo diviso; intanto la gara è ferma. */
async function gara(g) {
  await g.begin(() => g.key('Enter'));
  const start = (local) => g.page.evaluate((l) => {
    const { app } = tpk, f = app.flow; app.input.seated = false; if (l) { app.input.seats.list.splice(0); app.input.seated = true; for (const dev of l) app.input.seats.join(dev, dev === 'p0' ? navigator.getGamepads()[0].id : null); }
    Object.assign(app.save.profile, { trackId: 'prato', bots: 5, laps: 3, items: true }); f.mode = 'single'; f.local = !!l; f.launch();
  }, local);
  await start(null); await g.wait(500); await g.shot('caricamento'); await g.until('race:intro'); await g.key('Enter'); await g.until('race:run');
  await g.wait(5000);
  await g.key('Escape'); await g.wait(300); await g.shot('pausa'); await g.key('ArrowDown', 'ArrowDown', 'Enter'); assert.deepEqual(await manual(g), ['keys', null]); await g.shot('manuale-in-pausa');
  await g.key('Escape'); assert.equal(await g.page.evaluate(() => tpk.current.pause.open && !tpk.current.pause.manual), true, 'si torna alla pausa'); await g.key('Escape');
  await g.page.evaluate(() => { const s = tpk.current.session, k = s.race.karts[s.localIdxs[0]]; k.items[0] = { id: 'scudo', charges: 1 }; k.roulette[0] = 0; });
  await g.key('KeyH'); assert.equal(await g.page.evaluate(() => tpk.app.help.open), false, 'in gara niente «?»');
  await g.key('Escape', 'ArrowDown', 'ArrowDown', 'Enter'); const tick = await g.page.evaluate(() => tpk.current.session.race.tick);
  assert.deepEqual(await manual(g), ['items', 'scudo']); await g.shot('oggetto-in-mano'); await g.wait(500);
  assert.equal(await g.page.evaluate(() => tpk.current.session.race.tick), tick, 'la gara è ferma');
  // In due: il manuale prende tutto lo schermo. Con due persone alla tastiera Esc non dice chi è stato: si parte dai comandi, e nei testi ci sono i tasti di tutti e due.
  await g.key('Escape', 'Escape'); await g.page.evaluate(() => tpk.app.go('main')); await g.until('main');
  const arm = () => g.page.evaluate(() => { const s = tpk.current.session; s.localIdxs.forEach((i, n) => { const k = s.race.karts[i]; k.items[0] = { id: ['bomba', 'molla'][n], charges: 1 }; k.roulette[0] = 0; }); });
  await start(['k0', 'k1']); await g.until('race:intro'); await g.key('Enter'); await g.until('race:run'); await g.wait(4500); await arm();
  await g.wait(200); await g.shot('in-due'); await g.key('Escape'); await g.wait(200); await g.shot('in-due-pausa'); await g.key('ArrowDown', 'ArrowDown', 'Enter');
  assert.deepEqual(await manual(g), ['keys', null]); await g.wait(300); await g.shot('in-due-manuale'); await g.key('ArrowRight', 'ArrowRight', 'ArrowDown'); await g.wait(300); await g.shot('in-due-tasti'); await g.key('Backspace', 'Escape'); await g.wait(200);
  assert.equal(await g.page.evaluate(() => tpk.current.pause.open), false, 'e si torna in gara');
  // Un gamepad e le frecce: Esc è di chi sta alla tastiera, Start di chi ha il gamepad.
  await g.page.evaluate(() => { tpk.app.go('main'); pads.plug(0); }); await g.until('main'); await g.wait(200);
  await start(['p0', 'k1']); await g.until('race:intro'); await g.key('Enter'); await g.until('race:run'); await g.wait(4500); await arm();
  await g.key('Escape'); await g.wait(200); await g.key('ArrowDown', 'ArrowDown', 'Enter'); assert.deepEqual(await manual(g), ['items', 'molla'], 'l\'oggetto di G2'); await g.wait(300); await g.shot('in-due-frecce'); await g.key('Backspace', 'Escape'); await g.wait(200);
  await g.pad(0, 'START'); await g.wait(200); await g.pad(0, 'DOWN', 'DOWN', 'A'); assert.deepEqual(await manual(g), ['items', 'bomba'], 'l\'oggetto di G1'); await g.wait(300); await g.shot('in-due-gamepad');
}

/** In LAN, col server vero: il «?» della stanza e del profilo; in gara, dove la pausa non ferma nessuno, il manuale non si apre. */
async function lan(g) {
  const server = spawn(process.execPath, [join(root, 'server/index.js'), '--port', String(port + 5)], { stdio: 'ignore' });
  try {
    await g.wait(1500); await g.page.goto(`http://127.0.0.1:${port + 5}/`);
    await g.begin(() => g.key('Enter')); await g.page.evaluate(() => tpk.app.go('lobby', { link: { remote: null, pass: '' } })); await g.until('lobby'); await g.wait(1200);
    if (await g.page.evaluate(() => document.activeElement?.tagName === 'INPUT')) { await g.page.keyboard.type('hh?'); assert.equal(await g.page.evaluate(() => tpk.app.help.open), false, 'scrivere il nome non apre il «?»'); await g.shot('nome'); await g.page.evaluate(() => document.activeElement.blur()); await help(g, 'profilo'); await g.key('Escape'); await g.wait(400); }
    await help(g, 'stanza');
    await g.page.evaluate(() => tpk.current.connection.send({ t: 'start', force: true })); await g.until('race:run', 60000); await g.wait(4500); await g.key('Escape'); await g.wait(300); await g.shot('menu-in-rete');
    assert.equal(await g.page.evaluate(() => tpk.current.pause.open), true); await g.key('ArrowDown'); await g.key('Enter'); assert.equal(await g.page.evaluate(() => tpk.current.pause.manual), null);
  } finally { server.kill(); }
}

/** Sul telefono: si tocca una voce, si trascina, si apre il «?» col dito. */
async function tocco(g) {
  const at = async (x, y) => { const b = await g.page.locator('#gioco').boundingBox(); return [b.x + (x * b.width) / 480, b.y + (y * b.height) / 270]; };
  const tap = async (x, y) => { await g.page.touchscreen.tap(...await at(x, y)); await g.wait(250); };
  await g.begin(() => tap(240, 200)); await go(g, 'howto', { page: 'items' }); await tap(30 + 33 * 3, 60 + 36 * 2 + 20); await g.shot('oggetto'); const one = await manual(g);
  await tap(30, 60 + 20); assert.notDeepEqual(await manual(g), one);
  await tap(150, 45); assert.equal((await manual(g))[0], 'tech'); await g.shot('partenza'); await tap(60, 100); await g.wait(500); await g.shot('tecnica');
  await go(g, 'driver'); await g.shot('pilota'); await tap(461, 18); assert.equal(await g.page.evaluate(() => tpk.app.help.open), true); await g.wait(500); await g.shot('aiuto');
}

await run(`manuale (${part})`, { port, out, ...options }, PARTS[part]);
