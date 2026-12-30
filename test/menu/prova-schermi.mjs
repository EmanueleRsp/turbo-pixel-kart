// Più giocatori su più schermi, con finestre vere aperte dal gioco e monitor finti di Chromium.
// uso: node test/menu/prova-schermi.mjs <due|tre|quattro|negato|bloccato|costo|guasti|attacca|forme|serata|moviola|memoria> [cartella-schermate]
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { run, root } from './browser-kit.mjs';

const part = process.argv[2] || 'due', out = process.argv[3] || join(root, '.shots/schermi', part);
const PARTS = { due, tre, quattro, negato, bloccato, costo, guasti, attacca, forme, serata, moviola, memoria };
const port = 4350 + Object.keys(PARTS).indexOf(part), monitors = part === 'tre' ? 3 : part === 'attacca' ? 1 : 2;
const SHAPES = '{0,0 1280x720}{1280,0 720x1280}{2000,0 1720x720 devicePixelRatio=1.5}';      // il solito, uno in piedi e uno largo
const options = {
  viewport: null, args: [`--screen-info=${part === 'forme' ? SHAPES : Array.from({ length: monitors }, (_, i) => `{${i * 1280},0 1280x720}`).join('')}`],
  // Il blocco delle finestre a comparsa resta acceso, come nel browser di chi gioca.
  listen: part !== 'bloccato',
  browser: { ignoreDefaultArgs: ['--disable-popup-blocking'] },
};

/** Risponde per chi gioca alla domanda del browser sugli schermi. */
async function permit(g, setting) {
  const { targetInfo } = await (await g.page.context().newCDPSession(g.page)).send('Target.getTargetInfo');
  const all = await g.page.context().browser().newBrowserCDPSession();
  await all.send('Browser.setPermission', { permission: { name: 'window-management' }, setting, origin: new URL(g.url).origin, browserContextId: targetInfo.browserContextId });
}
const press = async (page, ...codes) => { for (const c of codes) { await page.keyboard.press(c, { delay: 60 }); await page.waitForTimeout(150); } };
const state = (g) => g.page.evaluate(() => ({ on: tpk.app.screens.on, count: tpk.app.screens.count, seats: tpk.app.input.seats.list.length }));
const others = (g) => g.page.context().pages().filter((p) => p !== g.page);
/** Riquadro della vista di ogni giocatore e schermo su cui sta, dall'ultimo disegno. */
const spy = (g) => g.page.evaluate(() => { const { renderer } = tpk.app, { render } = renderer; renderer.render = (f, v, dt, o) => { globalThis.viste = v.map((w) => [w.screen ?? 0, w.x, w.y, w.w, w.h]); return render(f, v, dt, o); }; });
const views = (g) => g.page.evaluate(() => globalThis.viste);
const speeds = (g) => g.page.evaluate(() => tpk.current.session.localIdxs.map((i) => tpk.current.session.race.karts[i].speed));
const paused = (g) => g.page.evaluate(() => tpk.current.session.paused);
/** Quanto due finestre mostrano la stessa immagine: 1 se tutti i pixel sono uguali. */
const alike = (g, n = 0) => g.page.evaluate((i) => {
  const data = (c) => c.getContext('2d').getImageData(0, 0, 480, 270).data, a = data(tpk.app.canvas), b = data(tpk.app.screens.list[i].view.ctx.canvas);
  let same = 0; for (let o = 0; o < a.length; o += 4) if (a[o] === b[o] && a[o + 1] === b[o + 1] && a[o + 2] === b[o + 2]) same++;
  return same / (a.length / 4);
}, n);
/** Pixel accesi della finestra `n`: uno schermo nero ne ha zero. */
const lit = (g, n = 0) => g.page.evaluate((i) => { const d = tpk.app.screens.list[i].view.ctx.getImageData(0, 0, 480, 270).data; let k = 0; for (let o = 0; o < d.length; o += 4) if (d[o] + d[o + 1] + d[o + 2] > 150) k++; return k / (480 * 270); }, n);
async function both(g, name) { await g.shot(`${name}-principale`); for (const [i, p] of others(g).entries()) await p.screenshot({ path: join(out, `${name}-altro${i + 1}.png`) }); }

async function toPlayers(g) {
  await g.begin(() => g.key('Enter')); await g.page.evaluate(() => tpk.app.flow.start('single', { local: true })); await g.until('players'); await spy(g);
}
/** Accende l'opzione con un tasto e aspetta la finestra. */
async function turnOn(g) {
  const [win] = await Promise.all([g.page.context().waitForEvent('page', { timeout: 20000 }), g.key('ArrowUp')]);
  win.on('pageerror', (e) => g.problems.push(`altra finestra: ${e.message}`));
  await g.page.waitForFunction(() => tpk.app.screens.count === 2, null, { timeout: 20000 });
  return win;
}
async function toRace(g) {
  await g.page.evaluate(() => tpk.app.flow.launch()); await g.until('race:intro'); assert.equal((await views(g)).length, 1);
  await g.wait(200); assert.ok(await lit(g) > 0.2, 'il sorvolo si vede anche sull\'altro schermo');
  await g.key('Enter'); await g.until('race:run'); await g.wait(3200);
}

async function due(g) {
  await permit(g, 'granted'); await toPlayers(g);
  assert.deepEqual(await state(g), { on: false, count: 1, seats: 0 }, 'spento di partenza');
  const win = await turnOn(g);
  assert.ok(await win.evaluate(() => screenX) >= 1280, 'nasce sull\'altro schermo'); assert.equal(await g.page.evaluate(() => tpk.app.save.options.screens), true);
  await win.waitForTimeout(300); await both(g, '01-aperta');
  await g.key('Space'); await win.waitForFunction(() => !!document.fullscreenElement, null, { timeout: 10000 });   // il tasto è della principale
  await press(win, 'Enter'); assert.equal((await state(g)).seats, 2, 'un tasto premuto nell\'altra finestra fa entrare G2');
  await win.waitForTimeout(300); assert.ok(await alike(g) > 0.99, 'nei menu si vede la stessa cosa'); await both(g, '02-giocatori');

  await toRace(g);
  assert.deepEqual(await views(g), [[0, 0, 0, 480, 270], [1, 0, 0, 480, 270]], 'uno schermo intero a testa'); assert.ok(await alike(g) < 0.9, 'ognuno vede la sua gara');
  await g.page.keyboard.down('KeyW'); await win.keyboard.down('ArrowUp'); await g.wait(2500); await both(g, '03-gara');
  assert.ok((await speeds(g)).every((v) => v > 60), 'si guida ciascuno dalla sua finestra');

  // Il fuoco che passa da una finestra all'altra non è una perdita; quello che va altrove sì
  await g.page.evaluate(() => { for (const w of [window, tpk.app.screens.list[0].win]) w.document.hasFocus = () => w === globalThis.guardata; globalThis.guardata = tpk.app.screens.list[0].win; dispatchEvent(new Event('blur')); });
  await g.wait(500); assert.equal(await paused(g), false, 'il fuoco è solo passato di là');
  await g.page.evaluate(() => { const { win } = tpk.app.screens.list[0]; globalThis.guardata = null; win.dispatchEvent(new win.Event('blur')); });
  await g.wait(500); assert.equal(await paused(g), true, 'il fuoco è uscito dal gioco'); await both(g, '04-pausa');
  await g.page.keyboard.up('KeyW'); await win.keyboard.up('ArrowUp'); await press(win, 'Escape'); assert.equal(await paused(g), false, 'si riprende anche dall\'altra finestra');

  // La finestra si chiude in piena corsa
  await win.close(); await g.wait(500); assert.equal(await paused(g), true); assert.deepEqual(await views(g), [[0, 0, 0, 480, 135], [0, 0, 135, 480, 135]], 'si torna allo schermo diviso'); await both(g, '05-chiusa');
  // Dalla pausa si riaccende, e la gara riprende su due schermi
  await g.key('ArrowUp', 'ArrowUp'); const [again] = await Promise.all([g.page.context().waitForEvent('page', { timeout: 20000 }), g.key('ArrowRight')]);
  await g.page.waitForFunction(() => tpk.app.screens.count === 2); await g.key('Escape'); await g.wait(400); assert.equal((await views(g))[1][0], 1); assert.equal(await paused(g), false);
  // Ricaricata: si ripresenta da sola, a gara ferma
  await again.reload(); await g.wait(900); assert.equal((await state(g)).count, 2, 'si ripresenta'); assert.equal(await paused(g), true); await g.key('KeyZ'); await again.waitForFunction(() => !!document.fullscreenElement); await g.key('Escape');

  assert.equal(await g.fast(), 'finished'); await g.wait(700); await both(g, '06-arrivo'); assert.equal((await views(g))[1][0], 1);
  await g.until('race:results'); await g.wait(800); assert.ok(await alike(g) > 0.99, 'i risultati si leggono ovunque'); await both(g, '07-risultati');
  await Promise.all([again.waitForEvent('close', { timeout: 8000 }), g.page.reload()]);     // ricaricare il gioco chiude l'altra finestra
}

/** Tre giocatori: 2+1 finché gli schermi sono due, poi uno a testa. */
async function tre(g) {
  await permit(g, 'granted'); await toPlayers(g); await g.page.evaluate(() => { pads.plug(0, 'Pad A'); });
  await turnOn(g); await g.key('Space', 'Enter'); await g.pad(0, 'A'); assert.equal((await state(g)).seats, 3);
  await g.key('KeyZ'); await g.page.waitForFunction(() => tpk.app.screens.count === 3, null, { timeout: 15000 }); await g.key('KeyZ'); await g.wait(500);
  assert.deepEqual((await Promise.all(others(g).map((p) => p.evaluate(() => [Math.floor(screenX / 1280), !!document.fullscreenElement])))).sort((a, b) => a[0] - b[0]), [[1, true], [2, true]]);
  await toRace(g); assert.deepEqual((await views(g)).map((v) => [v[0], v[4]]), [[0, 270], [1, 270], [2, 270]]); await both(g, '01-uno-a-testa');
  await g.hold(0, 'A'); await g.wait(2000); assert.ok((await speeds(g))[2] > 60, 'il gamepad risponde ancora'); await g.hold(0, 'A', false);
}
async function quattro(g) {
  await permit(g, 'granted'); await toPlayers(g); await g.page.evaluate(() => { pads.plug(0, 'Pad A'); pads.plug(1, 'Pad B'); });
  await turnOn(g); await g.key('Space', 'Enter'); await g.pad(0, 'A'); await g.wait(200); await toRace(g);
  assert.deepEqual(await views(g), [[0, 0, 0, 480, 135], [0, 0, 135, 480, 135], [1, 0, 0, 480, 270]], 'in tre: due e uno'); await both(g, '01-in-tre');
  await g.key('Escape'); await g.wait(300); await g.page.evaluate(() => tpk.app.go('players')); await g.until('players'); await g.pad(1, 'A'); assert.equal((await state(g)).seats, 4); await toRace(g);
  assert.deepEqual(await views(g), [[0, 0, 0, 480, 135], [0, 0, 135, 480, 135], [1, 0, 0, 480, 135], [1, 0, 135, 480, 135]], 'in quattro: due e due'); await both(g, '02-in-quattro');
  await g.pad(1, 'START'); await g.wait(300); await both(g, '03-pausa');
}

/** Permesso negato, o browser che non sa degli schermi: la finestra la sposta chi gioca, e il primo tasto lì la ingrandisce. */
async function negato(g) {
  await permit(g, 'denied'); await toPlayers(g); await g.key('Space'); const win = await turnOn(g); await win.waitForTimeout(400); await both(g, '01-da-trascinare');
  assert.equal(await g.page.evaluate(() => tpk.app.screens.hint(tpk.app.screens.list[0])), 'trascina');
  await press(win, 'Enter'); await win.waitForFunction(() => !!document.fullscreenElement, null, { timeout: 10000 }); assert.equal((await state(g)).seats, 1, 'quel tasto serve solo a ingrandire');
  await press(win, 'Enter'); assert.equal((await state(g)).seats, 2); await toRace(g); assert.equal((await views(g))[1][0], 1); await both(g, '02-gara');
  // La principale sparisce: chi guarda l'altra lo legge
  await g.page.evaluate(() => new Promise((done) => {
    const raf = globalThis.requestAnimationFrame;
    // Come nel browser vero: i fotogrammi si fermano, e poco dopo riprendono.
    globalThis.requestAnimationFrame = (f) => {
      globalThis.riparti = () => { globalThis.requestAnimationFrame = raf; delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); raf(f); };
      setTimeout(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); setTimeout(done, 100); }, 60);
      return 0;
    };
  }));
  assert.equal(await paused(g), true); await win.screenshot({ path: join(out, '03-coperta.png') }); await g.page.evaluate(() => riparti()); await g.wait(400);
  await g.page.evaluate(() => { tpk.app.flow.start('single'); }); await g.wait(600); assert.equal(others(g).length, 0, 'da soli non resta niente di aperto');
}

/**
 * Senza un gesto non si prova nemmeno; bloccata dal browser, lo si dice e si gioca su uno schermo. Si parla alla pagina col protocollo
 * nudo, perché per il browser `page.evaluate` vale come un gesto di chi gioca.
 */
async function bloccato(g) {
  await permit(g, 'granted'); await toPlayers(g);
  const cdp = await g.page.context().newCDPSession(g.page), ask = async (expression) => (await cdp.send('Runtime.evaluate', { expression, returnByValue: true, userGesture: false })).result.value;
  const until = async (expression) => { for (let i = 0; i < 60; i++) { if (await ask(expression)) return; await g.wait(250); } throw new Error(`mai vero: ${expression}`); };
  await ask("{ globalThis.avvisi = []; const { app } = tpk, { toast } = app; app.toast = (s) => { avvisi.push(s); toast(s); }; pads.plug(0, 'Pad A'); }");
  await g.wait(5500); assert.equal(await ask('navigator.userActivation.isActive'), false);
  await ask("pads.set(0, 'UP', true)"); await g.wait(150); await ask("pads.set(0, 'UP', false)"); await g.wait(500);
  assert.match(await ask('avvisi[0]'), /premi un tasto della tastiera o clicca/); assert.equal(others(g).length, 0); await g.shot('01-col-gamepad');
  await g.key('KeyZ'); await until('tpk.app.screens.count === 2'); await g.wait(5500);
  assert.equal(await ask('!!tpk.app.screens.list[0].filled'), false); await g.key('KeyZ'); await until('tpk.app.screens.list[0].filled');    // il gesto passa davvero all'altra finestra
  await g.key('ArrowUp'); await g.wait(500); assert.equal(others(g).length, 0, 'spegnendo si chiude');
  await ask('void (globalThis.open = () => null)'); await g.key('ArrowUp'); await g.wait(400); assert.match(await ask('avvisi.at(-1)'), /ha bloccato la finestra/); assert.equal((await state(g)).on, false); await g.shot('02-bloccata');
  await g.key('Space', 'Enter'); await g.page.evaluate(() => tpk.app.flow.launch()); await g.until('race:intro'); await g.key('Enter'); await g.until('race:run'); await g.wait(400); assert.deepEqual((await views(g)).map((v) => v[0]), [0, 0]);
}

/** Millisecondi di un fotogramma: due mezze viste contro due intere, e quattro contro due e due. */
async function costo(g) {
  await permit(g, 'granted'); await toPlayers(g); await g.page.evaluate(() => { pads.plug(0, 'Pad A'); pads.plug(1, 'Pad B'); }); await turnOn(g); await g.key('Space', 'Enter');
  for (const n of [2, 4]) {
    if (n === 4) { await g.page.evaluate(() => tpk.app.go('players')); await g.until('players'); await g.pad(0, 'A'); await g.pad(1, 'A'); assert.equal((await state(g)).seats, 4); }
    await toRace(g);
    const r = await g.page.evaluate(async () => {
      const s = tpk.current.session, { app } = tpk, q = (l, p) => +[...l].sort((a, b) => a - b)[Math.floor(l.length * p)].toFixed(2), res = {};
      s.localIdxs.forEach((i) => s.race.setBot(i, true));
      const real = Object.getOwnPropertyDescriptor(app.screens, 'count'), { draw } = tpk.current, lists = { 'uno schermo': [], 'due schermi': [] }, gaps = { 'uno schermo': [], 'due schermi': [] };
      let mine = [];
      tpk.current.draw = (...a) => { const t0 = performance.now(); draw(...a); mine.push(performance.now() - t0); };
      // A blocchi alternati, così il carico del computer pesa uguale su tutti e due. Dopo ogni cambio la pausa si toglie e i primi fotogrammi non contano.
      for (let b = 0; b < 12; b++) {
        const name = b % 2 ? 'due schermi' : 'uno schermo'; Object.defineProperty(app.screens, 'count', b % 2 ? real : { configurable: true, get: () => 1 });
        await new Promise((r) => setTimeout(r, 200)); if (s.paused) { dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape' })); }
        await new Promise((r) => setTimeout(r, 300)); if (s.paused) throw new Error('ancora in pausa');
        mine = []; let last = null;
        for (let i = 0; i < 90; i++) { const now = await new Promise(requestAnimationFrame); if (last !== null) gaps[name].push(now - last); last = now; }
        lists[name].push(...mine);
      }
      Object.defineProperty(app.screens, 'count', real); tpk.current.draw = draw;
      for (const k of Object.keys(lists)) res[k] = { mediana: q(lists[k], 0.5), p95: q(lists[k], 0.95), 'fotogramma p50': q(gaps[k], 0.5), 'fotogramma p95': q(gaps[k], 0.95) };
      return res;
    });
    console.log(`in ${n}, ms di disegno:`, JSON.stringify(r)); assert.ok(r['due schermi'].mediana < 14, 'si sta nei 60 fotogrammi al secondo');
    await both(g, `in-${n}`);
  }
}

const full = (page) => page.evaluate(() => !!document.fullscreenElement);
/** Il computer guida e la gara finisce, fino ai risultati. */
async function toResults(g, name) {
  await g.fast(); await g.until('race:finish'); await g.key('Enter'); await g.page.waitForFunction(() => ['replay', 'results'].includes(tpk.current.state), null, { timeout: 20000 }); if (await g.at() === 'race:replay') await g.key('Enter');
  await g.until('race:results'); await g.wait(1200); assert.ok(await alike(g) > 0.99); await both(g, `${name}-risultati`);
}

/** Tasti rimasti giù, F, Esc del browser, gamepad staccato, finestra ricaricata mentre si guida, finestra chiusa tra due battaglie. */
async function guasti(g) {
  await permit(g, 'granted'); await toPlayers(g); let win = await turnOn(g);
  await g.wait(5200); await g.key('KeyF'); await g.wait(500); assert.deepEqual([await full(g.page), await full(win)], [true, false], 'F è della finestra in cui la si preme'); await g.key('KeyF');
  await g.key('KeyZ'); await win.waitForFunction(() => !!document.fullscreenElement); await win.evaluate(() => document.exitFullscreen()); await g.wait(300); assert.equal(await g.page.evaluate(() => tpk.app.screens.hint(tpk.app.screens.list[0])), 'tasto');
  await g.key('KeyZ'); await win.waitForFunction(() => !!document.fullscreenElement);
  await press(win, 'KeyF'); await g.wait(300); assert.equal(await full(win), false, 'con F si rimpicciolisce per spostarla'); assert.equal(await g.page.evaluate(() => tpk.app.screens.hint(tpk.app.screens.list[0])), 'trascina'); await press(win, 'KeyF'); await win.waitForFunction(() => !!document.fullscreenElement);
  // Si spegne con un tasto dell'altra finestra: lei si chiude prima che lo si rilasci
  await press(win, 'Enter'); win.keyboard.down('ArrowUp').catch(() => {}); await g.wait(500); assert.equal(others(g).length, 0); await g.wait(200); assert.equal(await g.page.evaluate(() => tpk.app.input.read(0).accel), false, 'nessuno guida da solo');

  await g.page.evaluate(() => { pads.plug(0, 'Pad A'); }); win = await turnOn(g); await g.key('KeyZ'); await g.pad(0, 'A'); assert.equal((await state(g)).seats, 2); await toRace(g);
  await g.hold(0, 'RT'); await g.wait(1200); await g.page.evaluate(() => pads.unplug(0)); await g.wait(400); assert.equal(await paused(g), true, 'il gamepad staccato ferma la gara'); await both(g, '01-gamepad-staccato');
  await g.page.evaluate(() => pads.plug(0, 'Pad A')); await g.wait(200); await g.key('Escape'); assert.equal(await paused(g), false);
  await win.keyboard.down('ArrowUp'); await g.wait(300); await win.reload(); await g.wait(900); assert.equal(await paused(g), true, 'ricaricata a metà gara: pausa'); assert.equal((await state(g)).count, 2);
  assert.equal(await g.page.evaluate(() => tpk.app.input.read(0).accel), false); await g.key('KeyZ'); await win.waitForFunction(() => !!document.fullscreenElement, null, { timeout: 5000 }); await g.key('Escape'); await g.wait(300);
  assert.equal(await paused(g), false); assert.equal((await views(g))[1][0], 1); await press(win, 'KeyP'); assert.equal(await paused(g), true, 'i suoi tasti valgono ancora'); await win.keyboard.up('ArrowUp');

  // Due battaglie, e tra l'una e l'altra la finestra si chiude: la seconda non deve partire in pausa
  await g.page.evaluate(() => { tpk.app.flow.start('battle', { local: true }); }); await g.until('players'); assert.equal((await state(g)).count, 2); await g.page.evaluate(() => tpk.app.flow.launch()); await g.until('race:run'); await g.wait(2500); assert.equal((await views(g))[1][0], 1); await both(g, '02-battaglia');
  await g.page.evaluate(() => tpk.app.go('class')); await g.until('class'); await win.close(); await g.wait(400); await g.page.evaluate(() => tpk.app.flow.launch()); await g.until('race:run'); assert.equal(await paused(g), false); assert.equal((await views(g))[1][0], 0);
}

/** Opzione già accesa ma uno schermo solo; poi se ne collega un altro, lo si stacca a metà gara e lo si riattacca. */
async function attacca(g) {
  const cdp = await g.page.context().newCDPSession(g.page), plug = async () => (await cdp.send('Emulation.addScreen', { left: 1280, top: 0, width: 1280, height: 720 })).screenInfo.id;
  await permit(g, 'granted'); await g.begin(() => g.key('Enter')); await g.page.evaluate(() => { tpk.app.save.options.screens = true; tpk.app.flow.start('single', { local: true }); }); await g.until('players'); await spy(g);
  assert.equal(await g.page.evaluate(() => tpk.app.screens.possible), false); await g.key('ArrowUp', 'Space', 'Enter'); await g.wait(400); assert.deepEqual(await state(g), { on: false, count: 1, seats: 2 }); assert.equal(others(g).length, 0); await g.shot('01-uno-solo');
  await toRaceAlone(g); assert.deepEqual((await views(g)).map((v) => v[0]), [0, 0]); await g.key('Escape'); await g.shot('02-pausa-uno-solo');
  let id = await plug(); await g.wait(300); assert.equal(await g.page.evaluate(() => tpk.app.screens.possible), true); await g.page.evaluate(() => tpk.app.flow.start('single', { local: true })); await g.until('players');
  if (!(await state(g)).on) await g.key('ArrowUp'); else await g.key('KeyZ');
  await g.page.waitForFunction(() => tpk.app.screens.count === 2, null, { timeout: 20000 }); await g.key('KeyZ'); await toRace(g); assert.equal((await views(g))[1][0], 1);
  await cdp.send('Emulation.removeScreen', { screenId: id }); await g.wait(700); assert.equal(await paused(g), true); assert.equal(others(g).length, 0, 'senza schermo la sua finestra non serve'); assert.deepEqual((await views(g)).map((v) => v[0]), [0, 0]); await g.shot('03-staccato');
  id = await plug(); await g.wait(300); await g.key('KeyZ'); await g.page.waitForFunction(() => tpk.app.screens.count === 2, null, { timeout: 20000 }); await g.key('KeyZ', 'Escape'); await g.wait(400); assert.equal((await views(g))[1][0], 1); assert.equal(await paused(g), false);
}
async function toRaceAlone(g) { await g.page.evaluate(() => tpk.app.flow.launch()); await g.until('race:intro'); await g.key('Enter'); await g.until('race:run'); await g.wait(400); }

/** Schermi di forma e densità diverse: il quadro resta intero e i clic cadono dove si vedono. */
async function forme(g) {
  await permit(g, 'granted'); await toPlayers(g); await g.page.evaluate(() => { pads.plug(0, 'Pad A'); }); await turnOn(g); await g.key('KeyZ', 'Space', 'Enter'); await g.pad(0, 'A'); await g.key('KeyZ');
  await g.page.waitForFunction(() => tpk.app.screens.count === 3, null, { timeout: 15000 }); await g.key('KeyZ'); await g.wait(600);
  // Senza finestra lo schermo intero non cambia le misure: quelle vere si danno a mano.
  for (const p of others(g)) await p.setViewportSize(await p.evaluate(() => ({ width: screen.width, height: screen.height })));
  await toRace(g); await both(g, '01-gara');
  for (const p of others(g)) {
    const [box, vw, vh] = await p.evaluate(() => { const r = document.getElementById('gioco').getBoundingClientRect(); return [{ x: r.x, y: r.y, w: r.width, h: r.height }, innerWidth, innerHeight]; });
    console.log('finestra', vw, vh, 'quadro', JSON.stringify(box)); assert.ok(box.x >= -1 && box.y >= -1 && box.x + box.w <= vw + 1 && box.y + box.h <= vh + 1); assert.ok(Math.abs(box.w / box.h - 16 / 9) < 0.02);
    await g.key('Escape'); await g.wait(400); assert.equal(await paused(g), true); await p.mouse.click(box.x + box.w * 0.5, box.y + box.h * ((await resumeY(g)) / 270)); await g.wait(400); assert.equal(await paused(g), false, 'il clic su «Riprendi» vale da ogni schermo');
  }
  await g.key('Escape'); await g.wait(400); await both(g, '02-pausa');
}
/** Dove sta «Riprendi»: cinque righe più quella degli schermi. */
const resumeY = async () => (270 - (38 + 6 * 26)) / 2 - 4 + 30 + 10;

/** Torneo intero in due su due schermi, dal primo caricamento al podio. */
async function serata(g) {
  await permit(g, 'granted'); await toPlayers(g); await g.page.evaluate(() => tpk.app.flow.start('night', { local: true })); await g.wait(700); await g.until('players'); await turnOn(g); await g.key('Space', 'Enter'); await g.page.evaluate(() => tpk.app.flow.launch());
  for (let i = 0; i < 4; i++) {
    await g.page.waitForFunction(() => tpk.screen === 'race' && ['intro', 'run'].includes(tpk.current.state), null, { timeout: 60000 }); await g.wait(500); if (await g.at() === 'race:intro') await g.key('Enter');
    await g.until('race:run'); await g.wait(3500); assert.equal(await paused(g), false); assert.deepEqual(await views(g), [[0, 0, 0, 480, 270], [1, 0, 0, 480, 270]]); await both(g, `prova${i + 1}-gara`);
    if (i % 2) {   // eliminazione e squadre: G2 esce, e il suo schermo segue qualcun altro
      await g.page.evaluate(() => { const { session: s } = tpk.current, k = s.race.karts[s.localIdxs[1]]; Object.assign(k, { balloons: 0, out: true, outTick: s.race.tick }); }); await g.wait(4200); await both(g, `prova${i + 1}-fuori`);
    }
    await toResults(g, `prova${i + 1}`); await g.key('Enter'); await g.until('standings'); await g.wait(2500); assert.ok(await alike(g) > 0.99); if (i === 3) await both(g, 'classifica'); await g.key('Enter');
  }
  await g.until('podium'); await g.wait(3000); assert.ok(await alike(g) > 0.99); await both(g, 'podio'); assert.equal(others(g).length, 1);
}

/** La moviola: l'ultimo tratto si corre a velocità normale, o la pellicola resterebbe vuota. A metà l'altra finestra si ricarica. */
async function moviola(g) {
  await permit(g, 'granted'); await toPlayers(g); const win = await turnOn(g); await g.key('Space', 'Enter', 'KeyZ'); await g.page.evaluate(() => { tpk.app.save.profile.laps = 1; }); await toRace(g);
  const left = () => g.page.evaluate(() => { const { race } = tpk.current.session; return race.config.laps - Math.max(...race.karts.map((k) => k.prog)) / race.track.lapUnit; });
  for (let i = 0; i < 60 && await left() > 0.12; i++) await g.fast(2);
  // Guida il computer fin quasi alla linea: la pellicola segue l'arrivo delle persone, quindi l'ultimo pezzo è loro.
  await g.page.evaluate(() => {
    const { race, localIdxs } = tpk.current.session, bot = {}, left = (i) => race.config.laps - race.karts[i].prog / race.track.lapUnit;
    const id = setInterval(() => { if (tpk.current.state !== 'run') { clearInterval(id); return; } for (const i of localIdxs) { const on = left(i) > 0.02; if (bot[i] !== on) race.setBot(i, bot[i] = on); } }, 8);
  });
  await g.page.keyboard.down('KeyW'); await g.page.keyboard.down('ArrowUp');
  await g.until('race:finish', 90000); await g.page.keyboard.up('KeyW'); await g.page.keyboard.up('ArrowUp'); await both(g, '01-arrivo'); await g.until('race:replay', 15000); assert.ok(await alike(g) > 0.99, 'si vede uguale su tutti'); await both(g, '02-moviola');
  await win.reload(); await g.page.waitForFunction(() => tpk.app.screens.count === 2); await g.wait(300); assert.equal(await g.at(), 'race:replay'); assert.ok(await alike(g) > 0.99); await both(g, '04-ricaricata'); await press(win, 'Enter'); await g.until('race:results'); await both(g, '03-risultati');
}

/** Aprire e chiudere molte volte, e molte gare: ascoltatori, finestre e memoria tornano dov'erano. */
async function memoria(g) {
  await permit(g, 'granted'); await toPlayers(g); await turnOn(g); await g.key('Space', 'Enter', 'ArrowUp'); await g.wait(500);
  const cdp = await g.page.context().newCDPSession(g.page);
  const measure = async () => { for (let i = 0; i < 3; i++) { await cdp.send('HeapProfiler.collectGarbage'); await g.wait(200); } const { nodes, documents, jsEventListeners } = await cdp.send('Memory.getDOMCounters'), { usedSize } = await cdp.send('Runtime.getHeapUsage'); return { MB: +(usedSize / 1048576).toFixed(1), nodes, documents, jsEventListeners }; };
  const toggle = async (n) => { for (let i = 0; i < n; i++) { await turnOn(g); await g.key('KeyZ', 'ArrowUp'); await g.page.waitForFunction(() => tpk.app.screens.count === 1); await g.wait(150); } };
  await toggle(3); const a = await measure(); await toggle(15); const b = await measure(); console.log('finestre, prima e dopo 15 aperture:', JSON.stringify([a, b])); assert.ok(b.documents - a.documents <= 2 && b.MB - a.MB < 6);
  await turnOn(g); await g.key('KeyZ'); const race = async () => { await toRace(g); await g.fast(12); await g.wait(400); await g.page.evaluate(() => tpk.app.go('players')); await g.until('players'); };
  for (let i = 0; i < 2; i++) await race(); const c = await measure(); for (let i = 0; i < 6; i++) await race(); const d = await measure(); console.log('gare, prima e dopo altre 6:', JSON.stringify([c, d])); assert.ok(d.documents === c.documents && d.jsEventListeners - c.jsEventListeners < 5 && d.MB - c.MB < 12);
}

await run(`Schermi, ${part}`, { port, out, ...options }, (g) => PARTS[part](g));
