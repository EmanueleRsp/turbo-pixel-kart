// Prova del gioco vero in Chromium: percorre tutte le schermate e chiude gare in ogni modalità.
// uso: node test/menu/prova-browser.mjs [cartella-schermate]
import { ALTRO, SAVE_BASE, VESTITO } from '../own.js';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { launch } from '../../tools/shot.mjs';
import { ARENAS } from '../../shared/constants.js';

const root = new URL('../../', import.meta.url).pathname, out = process.argv[2] || join(root, '.shots/menu/prova');
const port = Number(process.env.PORT) || 4316, base = `http://127.0.0.1:${port}`;
mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, [join(root, 'tools/static.mjs'), String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((r) => server.stdout.once('data', r));
const browser = await launch();
const problems = [];

try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', (e) => problems.push(e.stack || e.message));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/\/rete' failed/.test(m.text())) problems.push(`${m.type()}: ${m.text()}`); });
  // Un gamepad vero lasciato collegato sposterebbe i menu durante la prova.
  await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [null, null, null, null] }));
  await page.goto(`${base}/`);
  const at = () => page.evaluate(() => (tpk.screen === 'race' ? `race:${tpk.current.state}` : tpk.screen));
  const until = async (want, ms = 30000) => {
    await page.waitForFunction((w) => globalThis.tpk && (tpk.screen === 'race' ? `race:${tpk.current.state}` : tpk.screen) === w, want, { timeout: ms }).catch(async () => { throw new Error(`attesa ${want}, si è su ${await at()}`); });
    await page.waitForTimeout(620);   // la tendina deve essersi riaperta
  };
  const key = async (...codes) => { for (const c of codes) { await page.keyboard.press(c, { delay: 50 }); await page.waitForTimeout(110); } };
  const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) });
  // Il computer guida al posto dei giocatori e il tempo corre: la gara si chiude in pochi istanti ma passo per passo.
  const fast = (seconds = 900) => page.evaluate((sec) => {
    const s = tpk.current.session, r = s.race, me = s.localIdxs.map((i) => r.karts[i]);
    let t = performance.now(); s.update(t);
    me.forEach((k) => r.setBot(k.idx, true));
    for (let n = 0; n < sec * 10 && !r.isOver(); n++) { t += 100; s.update(t); if (me.every((k) => k.finished || k.out)) me.forEach((k) => { k.bot = false; }); }
    if (!r.isOver()) me.forEach((k) => r.setBot(k.idx, false));
    s.drainEvents();
    return r.phase;
  }, seconds);

  await until('title', 60000); await page.waitForTimeout(3500); await shot('01-titolo');
  await key('Enter'); await until('main'); await page.evaluate(() => tpk.current.invite.skip()); await shot('02-menu');
  // Dove il Grande Giro è aperto sta in cima al menu: «Un giocatore» è la voce dopo.
  if (await page.evaluate(async () => (await import('/shared/constants.js')).GIRO_OPEN)) await key('ArrowDown');
  await key('Enter'); await page.waitForTimeout(400);

  // Gran Premio completo
  await key('Enter'); await until('class'); await shot('03-cilindrata');
  await key('Enter'); await until('driver'); await shot('04-pilota');
  await key('ArrowRight', 'Enter', 'ArrowRight', 'Enter'); await shot('05-kart');
  // Dal pulsante si risale al Garage, ci si veste e si torna giù (il negozio per intero lo percorre prova-garage)
  await page.evaluate(([who, look]) => { const { save } = tpk.app, [, ...rest] = Object.entries(look); save.update(save.active.code, (a) => ({ garage: { ...a.garage, owned: Object.entries(look).map(([k, v]) => `${k}:${v}`), looks: { [who]: Object.fromEntries(rest) } } })); }, [ALTRO, VESTITO]);
  await key('ArrowLeft', 'Enter'); await until('garage'); await key('ArrowDown', 'ArrowRight', 'ArrowRight', 'Enter', 'Escape'); await until('driver'); await page.waitForTimeout(300); await shot('05b-aspetto'); await key('ArrowRight');
  assert.deepEqual(await page.evaluate((keys) => Object.fromEntries(keys.map((k) => [k, tpk.app.flow.rider(0)[k]])), ['char', 'body', ...Object.keys(VESTITO)]), { char: ALTRO, body: 'freccia', ...VESTITO });
  await key('Enter'); await until('cup'); await shot('06-coppa');
  await key('Enter'); await page.waitForFunction(() => tpk.screen === 'race'); await page.waitForTimeout(500); await shot('07-caricamento');
  for (let race = 0; race < 4; race++) {
    await until('race:intro'); await page.waitForTimeout(900); if (race < 2) await shot(`08-sorvolo-${race + 1}`);
    await key('Enter'); await until('race:run');
    await page.waitForTimeout(1500); await page.keyboard.down('KeyW'); await page.waitForTimeout(2600); await shot(`09-gara-${race + 1}`); await page.keyboard.up('KeyW');
    if (race === 0) {
      await key('KeyP'); await page.waitForTimeout(300); await shot('10-pausa');
      assert.equal(await page.evaluate(() => tpk.current.session.paused), true);
      await key('Enter'); assert.equal(await page.evaluate(() => tpk.current.session.paused), false);
    }
    assert.equal(await fast(), 'finished');
    if (race === 0) { await page.waitForTimeout(700); await shot('11-arrivo'); }
    await until('race:results'); await page.waitForTimeout(900); await shot(`12-risultati-${race + 1}`);
    await key('Enter'); await until('standings');
    if (race === 1) { await page.waitForTimeout(500); await shot('13-classifica-punti'); }
    await page.waitForTimeout(2400); await shot(`14-classifica-${race + 1}`);
    assert.equal(await page.evaluate(() => tpk.app.flow.cup.raceN), race + 1);
    await key('Enter');
  }
  await until('podium'); await page.waitForTimeout(3600); await shot('15-podio');
  await key('Enter'); await until('cup'); await shot('16-coppa-dopo');

  // Prova a tempo, due volte: la seconda col fantasma
  await page.evaluate(() => { tpk.app.save.profile.trackId = 'spiaggia'; tpk.app.flow.start('trial'); });
  await until('class'); await shot('17-prova-cilindrata');
  await key('Enter'); await until('driver'); await page.evaluate(() => tpk.app.go('track'));
  await until('track'); await shot('18-pista');
  await key('Enter'); await until('race:intro'); await key('Enter'); await until('race:run');
  assert.equal(await fast(), 'finished'); await until('race:results'); await shot('19-prova-risultato');
  assert.ok(await page.evaluate(() => tpk.app.save.ghost('spiaggia', tpk.app.save.profile.cc)?.data.length > 1000));
  await key('Enter'); await until('race:run'); await page.waitForTimeout(3400);
  await page.keyboard.down('KeyW'); await page.waitForTimeout(1600); await shot('20-fantasma'); await page.keyboard.up('KeyW');
  assert.deepEqual(await page.evaluate((keys) => { const f = tpk.current.session.frame().karts; return f.length === 2 && [f[1].isGhost, f[1].char, ...keys.map((k) => f[1][k])]; }, Object.keys(VESTITO)), [true, ALTRO, ...Object.values(VESTITO)]);
  assert.equal(await fast(), 'finished'); await until('race:results'); await shot('21-prova-seconda');

  // Due giocatori sullo stesso schermo
  await page.evaluate(() => tpk.app.flow.start('single', { local: true }));
  await until('players'); await key('Space', 'Enter', 'Enter'); await until('class'); await shot('22-due-cilindrata'); await key('Enter'); await until('driver');
  await key('KeyD', 'ArrowLeft', 'Space'); await shot('23-due-piloti'); await key('Enter');
  await until('track'); await key('Enter'); await until('rules'); await shot('24-regole'); await key('Enter');
  await until('race:intro'); await key('Enter'); await until('race:run'); await page.waitForTimeout(3300);
  await page.keyboard.down('KeyW'); await page.keyboard.down('ArrowUp'); await page.waitForTimeout(1800); await shot('25-due-gara');
  const speeds = await page.evaluate(() => tpk.current.session.localIdxs.map((i) => tpk.current.session.race.karts[i].speed));
  assert.ok(speeds.every((v) => v > 60), `entrambi i kart si muovono: ${speeds}`);
  await page.keyboard.up('KeyW'); await page.keyboard.up('ArrowUp');
  assert.equal(await fast(), 'finished'); await until('race:results'); await shot('26-due-risultati');

  // Battaglia in ogni arena
  for (const [i, arena] of ARENAS.map((a) => a.id).entries()) {
    await page.evaluate((a) => { tpk.app.save.profile.arenaId = a; Object.assign(tpk.app.flow, { mode: 'battle', local: false }); tpk.app.input.seated = false; tpk.app.go('track'); }, arena);
    await until('track'); await shot(`27-arena-${i + 1}`); await key('Enter'); await until('rules'); if (!i) await shot('28-regole-battaglia'); await key('Enter');
    await until('race:run'); await page.waitForTimeout(3600); await fast(12); await page.waitForTimeout(500); await shot(`29-battaglia-${i + 1}`);
    assert.equal(await fast(), 'finished'); await until('race:results'); await shot(`30-battaglia-fine-${i + 1}`);
  }

  // Schermate di servizio
  await page.evaluate(() => tpk.app.go('records')); await until('records'); await shot('31-trofei'); await key('ArrowRight'); await page.waitForTimeout(400); await shot('32-tempi');
  await page.evaluate(() => tpk.app.go('howto')); await until('howto');
  for (let i = 0; i < 5; i++) { await page.waitForTimeout(300); await shot(`33-guida-${i + 1}`); await key('ArrowRight'); }
  await page.evaluate(() => tpk.app.go('options')); await until('options'); await shot('34-opzioni');
  await key('ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowRight'); await page.waitForTimeout(200); await shot('35-crt');
  assert.equal(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).machine.options.crt, `${SAVE_BASE}:v2`), true);
  await key('ArrowLeft');
  await page.mouse.click(720, 338); await page.waitForTimeout(300); await key('Enter'); await page.waitForTimeout(150); await shot('36-tasti-attesa');
  await key('KeyU'); await shot('37-tasti');
  assert.deepEqual(await page.evaluate(() => tpk.app.input.keys[0].accel), ['KeyU']);
  await key('Escape'); await key('Escape'); await until('main');

  // La scelta sopravvive al ricaricamento
  await page.reload(); await until('title', 60000);
  assert.deepEqual(await page.evaluate(() => [tpk.app.input.keys[0].accel, tpk.app.save.options.crt, Object.keys(tpk.app.save.trophies).length <= 1]), [['KeyU'], false, true]);
  assert.deepEqual(problems, []);
  console.log(`Prova riuscita. Schermate in ${out}`);
} catch (e) {
  console.error('Prova fallita:', e.message, '\nProblemi della pagina:', problems.slice(0, 6));
  process.exitCode = 1;
} finally {
  await browser.close();
  server.kill();
}
