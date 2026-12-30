// Multigiocatore locale con tastiera e gamepad finti, dall'ingresso ai risultati.
// uso: node test/menu/prova-locale.mjs <due|tre|quattro|coppa|battaglia|tocco|audio> [cartella-schermate]
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { run, root } from './browser-kit.mjs';

const part = process.argv[2] || 'due', out = process.argv[3] || join(root, '.shots/locale', part);
const PARTS = { due, tre, quattro, coppa, battaglia, tocco, audio };
const port = 4323 + Object.keys(PARTS).indexOf(part);
const options = {
  tocco: { context: { hasTouch: true, isMobile: true }, viewport: { width: 844, height: 390 } },
  audio: { listen: false, args: ['--autoplay-policy=document-user-activation-required'] },
}[part] || {};

/** Dal titolo alla schermata d'ingresso della modalità `n` (0 coppa, 1 gara, 2 eliminazione, 3 battaglia). */
async function toPlayers(g, n) {
  await g.begin(() => g.key('Enter')); await g.key('ArrowDown', 'Enter'); await g.wait(400);
  for (let i = 0; i < n; i++) await g.key('ArrowDown');
  await g.key('Enter'); await g.until('players');
}
const seats = (g) => g.page.evaluate(() => tpk.app.input.seats.list.map((s) => s.dev));
const plug = (g, ...ids) => g.page.evaluate((l) => l.forEach((id, i) => pads.plug(i, id)), ids);
const speeds = (g) => g.page.evaluate(() => tpk.current.session.localIdxs.map((i) => tpk.current.session.race.karts[i].speed));
const names = (g) => g.page.evaluate(() => tpk.current.session.localIdxs.map((i) => tpk.current.session.race.karts[i].name.slice(0, 2)));
async function start(g) { await g.until('race:intro'); await g.key('Enter'); await g.until('race:run'); await g.wait(3000); }

async function due(g) {
  await toPlayers(g, 1); await g.shot('01-ingresso');
  await g.key('Space'); assert.deepEqual(await seats(g), ['k0']); await g.key('Space'); assert.equal(await g.at(), 'players', 'da solo non si prosegue'); await g.shot('02-uno');
  await g.key('Enter'); assert.deepEqual(await seats(g), ['k0', 'k1']); await g.key('Backspace'); assert.deepEqual(await seats(g), ['k0'], 'si può uscire'); await g.key('Enter', 'Enter');
  await g.until('class'); await g.key('Escape'); await g.until('players'); assert.deepEqual(await seats(g), ['k0', 'k1'], 'tornando i posti restano'); await g.key('Space'); await g.until('class');
  await g.key('Enter'); await g.until('driver'); await g.wait(300);
  for (let i = 0; i < 20 && await g.page.evaluate(() => tpk.app.save.profile.picks[0].char !== tpk.app.save.profile.picks[1].char); i++) { await g.key('ArrowLeft'); await g.wait(150); }
  const picks = await g.page.evaluate(() => tpk.app.save.profile.picks.map((p) => p.char)); assert.equal(picks[0], picks[1], 'stesso pilota ammesso'); await g.shot('03-stesso-pilota');
  // Due righe sole, pilota e kart: G2 scende al kart e lo cambia
  const kart = () => g.page.evaluate(() => tpk.app.save.profile.picks.slice(0, 2).map((p) => p.body)), was = await kart(); await g.key('ArrowDown', 'ArrowRight'); await g.wait(300); await g.shot('03b-kart'); const now = await kart(); assert.equal(now[0], was[0]); assert.notEqual(now[1], was[1]);
  await g.key('Space', 'Enter'); await g.until('track'); await g.key('Enter'); await g.until('rules'); await g.shot('04-regole'); await g.key('Enter'); await start(g);
  await g.page.keyboard.down('KeyW'); await g.page.keyboard.down('ArrowUp'); await g.wait(2200); await g.shot('05-gara'); assert.ok((await speeds(g)).every((v) => v > 60));
  await g.page.keyboard.up('KeyW'); await g.page.keyboard.up('ArrowUp');
  assert.equal(await g.fast(), 'finished'); await g.until('race:results'); await g.wait(800); await g.shot('06-risultati'); await g.key('Enter'); await g.until('race:intro');
}

async function tre(g) {
  await toPlayers(g, 1); await plug(g, 'Pad A', 'Pad B'); await g.pad(1, 'A'); await g.pad(0, 'A'); await g.key('Enter'); assert.deepEqual(await seats(g), ['p1', 'p0', 'k1']); await g.shot('01-ingresso');
  await g.pad(0, 'A'); await g.until('class'); await g.pad(0, 'A'); await g.until('driver'); await g.pad(1, 'RIGHT'); await g.pad(0, 'DOWN', 'RIGHT'); await g.key('ArrowLeft', 'Enter'); await g.shot('02-piloti'); await g.pad(1, 'A'); await g.pad(0, 'A');
  await g.until('track'); await g.pad(0, 'A'); await g.until('rules'); await g.pad(0, 'A'); await start(g); assert.deepEqual(await names(g), ['G1', 'G2', 'G3']);
  await g.hold(1, 'RT'); await g.wait(2000); const v = await speeds(g); assert.ok(v[0] > 60 && v[1] < 30 && v[2] < 30, `corre solo chi accelera: ${v}`); await g.shot('03-gara');

  // Il pad di G1 si scollega in piena corsa e torna in un'altra posizione
  await g.page.evaluate(() => pads.unplug(1)); await g.wait(400); await g.shot('04-scollegato'); assert.deepEqual(await g.page.evaluate(() => [tpk.current.session.paused, tpk.app.input.missing]), [true, [0]]);
  await g.page.evaluate(() => pads.plug(3, 'Pad B')); await g.wait(400); await g.shot('05-tornato'); assert.deepEqual(await seats(g), ['p3', 'p0', 'k1']);
  await g.pad(3, 'A'); await g.wait(200); assert.equal(await g.page.evaluate(() => tpk.current.session.paused), false); await g.hold(3, 'RT'); await g.wait(1500); assert.ok((await speeds(g))[0] > 60, 'G1 guida di nuovo'); await g.hold(3, 'RT', false);

  assert.equal(await g.fast(900, { one: true }), 'racing'); await g.wait(900); await g.shot('06-primo-arrivo'); await g.wait(4700); await g.shot('07-attesa');
  // Un minuto di gara dopo il primo arrivo, con gli altri fermi: si aspetta ancora
  assert.equal(await g.page.evaluate(() => { const s = tpk.current.session; let t = performance.now(); s.update(t); for (let i = 0; i < 700; i++) s.update((t += 100)); s.update(performance.now()); return s.race.phase; }), 'racing');
  assert.equal(await g.fast(), 'finished'); await g.until('race:results'); await g.wait(800); await g.shot('08-risultati');
}

async function quattro(g) {
  await toPlayers(g, 1); await plug(g, 'Pad A', 'Pad B'); await g.key('Space', 'Enter'); await g.pad(0, 'A'); await g.pad(1, 'A'); assert.deepEqual(await seats(g), ['k0', 'k1', 'p0', 'p1']);
  await g.pad(1, 'START'); await g.until('class'); await g.key('Enter'); await g.until('driver'); await g.shot('01-piloti'); await g.key('Space', 'Enter'); await g.pad(0, 'A'); await g.pad(1, 'A');
  await g.until('track'); await g.key('Enter'); await g.until('rules'); await g.key('Enter'); await start(g);
  await g.page.keyboard.down('KeyW'); await g.page.keyboard.down('ArrowUp'); await g.hold(0, 'A'); await g.hold(1, 'RT'); await g.wait(2200); await g.shot('02-gara'); assert.ok((await speeds(g)).every((v) => v > 60), 'corrono tutti e quattro');
  await g.hold(1, 'RT', false); await g.pad(1, 'START'); await g.wait(300); await g.shot('03-pausa-di-g4'); assert.equal(await g.page.evaluate(() => tpk.current.session.paused), true); await g.pad(0, 'B'); await g.wait(200);
  assert.equal(await g.page.evaluate(() => tpk.current.session.paused), false);
  await g.page.keyboard.up('KeyW'); await g.page.keyboard.up('ArrowUp'); await g.hold(0, 'A', false);

  // Costo del disegno: kart mossi dal computer, dodici in pista, quattro viste
  const cost = await g.page.evaluate(async () => {
    const s = tpk.current.session, { app } = tpk, list = [];
    s.localIdxs.forEach((i) => s.race.setBot(i, true));
    for (let n = 0; n < 420; n++) {
      await new Promise(requestAnimationFrame);
      const c = app.ctx, t0 = performance.now(); tpk.current.draw(c, 1 / 60); list.push([performance.now() - t0, app.renderer.stats.ms]);
    }
    s.localIdxs.forEach((i) => s.race.setBot(i, false));
    const q = (k, p) => list.map((v) => v[k]).sort((a, b) => a - b)[Math.floor(list.length * p)];
    return { mediana: q(0, 0.5), p95: q(0, 0.95), massimo: q(0, 0.999), renderer: q(1, 0.5), kart: s.race.karts.length };
  });
  console.log('disegno con quattro viste, ms:', JSON.stringify(cost, (_, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)));
  assert.equal(cost.kart, 12); assert.ok(cost.mediana < 12, `mediana ${cost.mediana} ms`);
  assert.equal(await g.fast(), 'finished'); await g.wait(700); await g.shot('04-arrivo'); await g.until('race:results'); await g.wait(800); await g.shot('05-risultati');
}

async function coppa(g) {
  await toPlayers(g, 0); await plug(g, 'Pad A', 'Pad B'); await g.key('Space'); await g.pad(0, 'A'); await g.pad(1, 'A'); await g.key('Enter', 'Enter'); await g.until('class'); await g.key('Enter'); await g.until('driver');
  await g.key('Space', 'Enter'); await g.pad(0, 'A'); await g.pad(1, 'A'); await g.until('cup'); await g.key('Enter');
  for (let r = 0; r < 4; r++) {
    await g.until('race:intro'); await g.pad(1, 'A'); await g.until('race:run'); assert.equal(await g.fast(), 'finished'); await g.until('race:results'); await g.pad(0, 'A'); await g.until('standings'); await g.wait(2600); if (r % 3 === 0) await g.shot(`0${r + 1}-classifica`); await g.key('Enter');
  }
  await g.until('podium'); await g.wait(3600); await g.shot('05-podio');
  assert.equal(await g.page.evaluate(() => { const { cup } = tpk.app.flow; return cup.standings().filter((r) => !r.driver.bot && r.places.length === 4).length; }), 4);
  // Le due forme del podio con più umani: col trofeo e senza
  for (const [i, order] of [['g3', 'b1', 'g1', 'g2', 'b2', 'g4'], ['b1', 'b2', 'b3', 'g4', 'g1', 'g3', 'g2']].entries()) {
    await g.page.evaluate((ids) => {
      const { cup } = tpk.app.flow, all = [...ids, ...cup.standings().map((r) => r.driver.id).filter((d) => !ids.includes(d))];
      for (let n = 0; n < 40; n++) cup.addResults(all);
      tpk.app.flow.trophy = cup.trophy(); tpk.app.go('podium');
    }, order.concat()); await g.wait(4300); await g.shot(`06-podio-${i ? 'senza' : 'con'}-trofeo`);
    if (!i) await g.page.evaluate(() => { for (const r of tpk.app.flow.cup.standings()) { r.points = 0; r.places.length = 0; } });
  }
  await g.key('Enter'); await g.until('cup');
}

async function battaglia(g) {
  await toPlayers(g, 3); await plug(g, 'Pad A'); await g.key('Space', 'Enter'); await g.pad(0, 'A'); await g.pad(0, 'A'); await g.until('class'); await g.key('Enter'); await g.until('driver'); await g.key('Space', 'Enter'); await g.pad(0, 'A'); await g.until('track'); await g.key('Enter'); await g.until('rules');
  await g.page.evaluate(() => { tpk.app.save.profile.battleBots = 1; }); await g.key('ArrowUp', 'ArrowUp', 'ArrowLeft'); await g.wait(200); await g.shot('01-regole-senza-bot');
  assert.equal(await g.page.evaluate(() => tpk.app.save.profile.battleBots), 0); await g.key('ArrowUp', 'Enter'); await g.until('race:run'); await g.wait(3500);
  assert.equal(await g.page.evaluate(() => tpk.current.session.race.karts.length), 3, 'solo gli umani'); await g.fast(25); await g.wait(500); await g.shot('02-battaglia');
  await g.page.evaluate(() => { const s = tpk.current.session, k = s.race.karts[s.localIdxs[1]]; k.balloons = 0; k.out = true; }); await g.wait(3600); await g.shot('03-g2-fuori');
  assert.equal(await g.fast(), 'finished'); await g.until('race:results'); await g.wait(800); await g.shot('04-risultati');
}

/**
 * Un gamepad può non bastare al browser per concedere l'audio: lo si dice, e un tasto lo accende.
 * Si parla alla pagina col protocollo nudo, perché `page.evaluate` di Playwright vale come gesto dell'utente e sbloccherebbe l'audio da sé.
 */
async function audio(g) {
  const cdp = await g.page.context().newCDPSession(g.page);
  const { url } = g; await g.page.goto('about:blank'); await g.page.goto(url);
  const ask = async (expression) => (await cdp.send('Runtime.evaluate', { expression, returnByValue: true, userGesture: false })).result.value;
  const press = async (b) => { await ask(`pads.set(0, '${b}', true)`); await g.wait(120); await ask(`pads.set(0, '${b}', false)`); await g.wait(500); };
  const wait = async (expression) => { for (let i = 0; i < 100; i++) { if (await ask(expression)) return; await g.wait(300); } throw new Error(`mai vero: ${expression}`); };
  await wait("globalThis.tpk?.screen === 'title'"); await g.wait(800);
  await ask("{ globalThis.seen = 0; const { art } = tpk.app, { text } = art; let last = 0; art.text = (c, s, ...r) => { if (/^Premi un tasto o clicca/.test(s)) { if (performance.now() - last > 500) seen++; last = performance.now(); } return text(c, s, ...r); }; pads.plug(0); }");
  for (let i = 0; i < 20 && (await ask('tpk.screen')) !== 'main'; i++) await press('A');
  assert.equal(await ask('tpk.app.audio.ready'), false, 'senza un gesto vero il browser tiene muto');
  await wait('seen === 1'); await g.wait(300); await g.shot('01-avviso');
  await g.wait(5000); await press('DOWN'); await press('UP'); await g.wait(2500); assert.equal(await ask('seen'), 1, 'non insiste');
  await g.key('ArrowDown'); await g.wait(600); assert.equal(await ask('tpk.app.audio.ready'), true, 'un tasto accende l\'audio');
}

async function tocco(g) {
  const tap = async (x, y) => { await g.page.touchscreen.tap((x * 844) / 480 * (693.3 / 844) + 75.3, (y * 390) / 270); await g.wait(250); };
  await g.begin(() => tap(240, 200)); await g.page.evaluate(() => tpk.app.flow.start('single', { local: true })); await g.until('players'); await g.shot('01-ingresso-telefono');
  await g.page.evaluate(() => { const { flow } = tpk.app; tpk.app.input.seated = false; Object.assign(flow, { mode: 'single', local: false }); flow.launch(); }); await g.until('race:intro'); await tap(240, 150); await g.until('race:run'); await g.wait(4200);
  assert.equal(await g.page.evaluate(() => tpk.app.input.device), 'touch');
  await g.page.evaluate(() => { const { touch } = tpk.app.input; touch.down(1, 48, 190); touch.move(1, 60, 190); }); await g.wait(300); await g.shot('02-leva-a-sinistra');
}

await run(`Locale, ${part}`, { port, out, ...options }, (g) => PARTS[part](g));
