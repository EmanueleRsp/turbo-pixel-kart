// Extra nel browser: novità dopo il titolo, versione e aggiornamenti con un server finto, crediti. Con tastiera, gamepad, mouse e tocco.
// uso: node test/menu/prova-extra.mjs [cartella-schermate]
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { run, root } from './browser-kit.mjs';
import { NEWS } from '../../shared/news.js';
import { GAME } from '../../shared/constants.js';

const out = process.argv[2] || join(root, '.shots/extra'), now = NEWS[0].version, next = `${+now.split('.')[0] + 1}.0.0`;
const NEW = [{ version: next, date: '2027-02-01', title: 'Prova', cards: [{ figure: 'mai-vista:x', title: '<b>Scheda</b> da fuori', text: 'Testo della versione nuova, che resta testo anche se contiene <img src=x onerror=alert(1)>.' }, ...NEWS[0].cards.slice(1, 4)] }];
const base = { version: now, host: true, latest: now, news: [], canUpdate: false, reason: '', code: 'latest', commands: [], checkedAt: Date.now() - 6e5, checking: false, failed: false, auto: true };

await run('Extra', { port: 4323, out, context: { hasTouch: true } }, async (g) => {
  const { page } = g, key = (...k) => g.key(...k), pad = (...b) => g.pad(0, ...b);
  const card = () => page.evaluate(() => tpk.current.index), scale = () => page.evaluate(() => document.querySelector('#gioco').getBoundingClientRect().toJSON());
  const at = async (x, y) => { const r = await scale(); return [r.x + (x * r.width) / 480, r.y + (y * r.height) / 270]; };
  const click = async (x, y) => { await page.mouse.move(...await at(x, y)); await g.wait(60); await page.mouse.click(...await at(x, y)); await g.wait(150); };

  // Il server finto: `api` è la risposta del momento, `calls` ciò che la pagina ha mandato.
  let api = { ...base }, step = 'idle', failure = '', token = 0;
  const calls = [];
  await page.route('**/api/**', async (route) => {
    const req = route.request(), url = new URL(req.url()).pathname, json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (req.method() === 'GET') return url === '/api/version' ? json(200, { ...api, ...(api.host ? { token: `g${++token}` } : {}) }) : json(200, { step, error: failure, version: now });
    const body = req.postDataJSON(); calls.push([url, body]);
    if (body.token !== `g${token}`) return json(403, { error: 'gettone' });
    if (url === '/api/check') { if ('auto' in body) api.auto = body.auto; api.checkedAt = Date.now(); return json(202, { checking: true }); }
    step = 'download';
    return json(202, { step, error: '' });
  });

  // Chi gioca per la prima volta va dritto al menu.
  await g.begin(() => key('Enter'));

  // Un salvataggio di prima le trova dopo il titolo: tastiera, poi si salta e non tornano.
  const old = async () => { await page.evaluate(() => { const k = Object.keys(localStorage).find((n) => n.endsWith(':v2')), s = JSON.parse(localStorage.getItem(k)); delete s.machine.extra.novita; delete s.machine.extra['novita-invito']; localStorage.setItem(k, JSON.stringify(s)); }); };
  const enter = async (press, want) => { await g.until('title', 60000); for (let i = 0; i < 12 && (await g.at()) === 'title'; i++) { await press(); await g.wait(500); } await g.until(want); };
  await old(); await page.reload(); await enter(() => key('Enter'), 'news');
  assert.equal(await page.evaluate(() => tpk.current.count), NEWS[0].cards.length, 'solo la versione nuova');
  await g.shot('01-novita');
  await key('ArrowRight'); assert.equal(await card(), 1); await key('Enter'); assert.equal(await card(), 2); await key('ArrowLeft', 'ArrowLeft', 'ArrowLeft'); assert.equal(await card(), 0, 'prima della prima si resta');
  await page.mouse.wheel(0, 100); await g.wait(150); assert.equal(await card(), 1, 'rotella');
  await key('Escape'); await g.until('main');
  await page.reload(); await enter(() => key('Enter'), 'main');

  // Gamepad: in fondo si entra nel gioco.
  await old(); await page.reload(); await g.until('title', 60000); await page.evaluate(() => pads.plug(0)); await enter(() => pad('START'), 'news');
  await pad('RIGHT', 'LEFT'); assert.equal(await card(), 0);
  for (let i = 1; i < NEWS[0].cards.length; i++) { await pad('A'); assert.equal(await card(), i); }
  await pad('RIGHT'); assert.equal(await card(), NEWS[0].cards.length - 1, 'a destra dell\'ultima non si esce per sbaglio'); await g.shot('02-ultima');
  await pad('A'); await g.until('main'); await page.evaluate(() => pads.unplug(0));

  // Tocco: strisciata, poi il pulsante «Salta».
  await old(); await page.reload(); await g.until('title', 60000);
  await enter(async () => page.touchscreen.tap(...await at(240, 200)), 'news');
  const swipe = (x0, x1) => page.evaluate(async ([a, b]) => {
    const c = document.querySelector('#gioco'), fire = (type, [x, y]) => c.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, clientX: x, clientY: y }));
    fire('pointerdown', a);
    for (let i = 1; i <= 6; i++) { await new Promise(requestAnimationFrame); fire('pointermove', [a[0] + ((b[0] - a[0]) * i) / 6, a[1]]); }
    await new Promise(requestAnimationFrame); fire('pointerup', b);
  }, [x0, x1]);
  await swipe(await at(300, 90), await at(180, 90)); await g.wait(300); assert.equal(await card(), 1, 'il dito verso sinistra va avanti');
  await swipe(await at(180, 90), await at(300, 90)); await g.wait(300); assert.equal(await card(), 0);
  await g.wait(300); await g.shot('03-tocco');
  await page.touchscreen.tap(...await at(78, 233)); await g.until('main');

  // Dall'indirizzo di un collega non si mettono in mezzo; la volta dopo sì.
  await page.evaluate(async () => {
    const { createNewsSeen } = await import('./game/news-seen.js'), { save } = tpk.app;
    save.set('novita', null);
    const ask = () => createNewsSeen(save, { host: '192.168.1.20' });
    const first = ask(); if (first.pending().length || first.pending().length) throw new Error('coprono l\'invito');
    if (!ask().pending().length) throw new Error('la volta dopo devono esserci');
    save.set('novita', '9.0.0');
  });

  // Extra dal menu con la tastiera, e dentro ogni voce.
  await page.evaluate(() => tpk.app.go('main', { sel: 'extra' })); await g.wait(700); await key('Enter'); await g.until('extra'); await g.wait(400); await g.shot('04-extra');
  await key('Enter'); await g.until('news'); assert.equal(await page.evaluate(() => tpk.current.count), NEWS.reduce((s, n) => s + n.cards.length, 0), 'da Extra tutte le versioni');
  if (NEWS.length > 1) { await key('ArrowDown'); assert.equal(await card(), NEWS[0].cards.length, 'giù: la versione prima'); await key('ArrowUp'); assert.equal(await card(), 0); }
  await key('Escape'); await g.until('extra');

  // Versione: aggiornato, spento, senza rete, ospite, non si può, si può, in corso, fallito.
  await key('ArrowRight', 'Enter'); await g.until('version'); await g.wait(300); await g.shot('05-aggiornato');
  await key('ArrowDown', 'ArrowRight'); await g.wait(400); assert.deepEqual(calls.at(-1)[1].auto, false, 'il controllo da solo si spegne'); assert.equal(await page.evaluate(() => tpk.app.updates.info.auto), false); await g.shot('06-spento');
  await key('ArrowUp', 'Enter'); await g.wait(400); assert.equal(calls.at(-1)[0], '/api/check'); assert.ok(!('auto' in calls.at(-1)[1]));
  const show = async (over, name) => { api = { ...base, ...over }; await page.evaluate(() => { tpk.app.updates.info = null; return tpk.app.updates.load().then(() => tpk.current.enter()); }); await g.wait(350); await g.shot(name); };
  await show({ latest: null, failed: true, checkedAt: null }, '07-senza-rete');
  await show({ host: false, latest: next }, '08-ospite-nuova');
  await show({ host: false, latest: now }, '09-ospite');
  const manual = { latest: next, news: NEW, code: 'dirty', reason: 'In questa cartella ci sono file modificati a mano: mettili da parte, poi aggiorna dal terminale con questi comandi.', commands: ['git stash', 'git pull --ff-only', 'npm install', 'npm start'] };
  await show(manual, '10-a-mano');
  await page.evaluate(() => { document.addEventListener('copy', () => { globalThis.copied = document.activeElement.value; }); });
  await page.evaluate(() => { tpk.current.enter({ sel: 'copy' }); }); await g.wait(200); await key('Enter'); await g.wait(250);
  assert.equal(await page.evaluate(() => globalThis.copied), manual.commands.join('\n')); await g.shot('11-copiati');
  await page.evaluate(() => { tpk.current.enter({ sel: 'news' }); }); await g.wait(200); await key('Enter'); await g.until('news'); await g.shot('12-scheda-da-fuori'); await key('Escape'); await g.until('version');
  await key('Escape'); await g.until('extra'); await g.wait(300); await g.shot('13-extra-segno'); await key('Escape'); await g.until('main'); await g.wait(200); await g.shot('14-menu-segno');
  await key('Enter'); await g.until('extra'); await key('ArrowRight', 'Enter'); await g.until('version');
  await show({ latest: next, news: NEW, canUpdate: true, code: '' }, '15-si-puo');
  const sent = calls.length;
  await click(330, 193); await g.wait(200); assert.equal(calls.length, sent, 'la prima pressione chiede conferma'); await g.shot('16-sicuro');
  await click(330, 193); await g.wait(900); assert.equal(calls.at(-1)[0], '/api/update'); await g.shot('17-in-corso');
  await key('Escape'); await g.wait(300); assert.equal(await g.at(), 'version', 'mentre aggiorna si aspetta');
  step = 'failed'; failure = 'La versione nuova non si è avviata: ho rimesso quella di prima.'; await g.wait(1500); assert.equal(await page.evaluate(() => tpk.app.updates.step), ''); await g.shot('18-fallito');
  step = 'idle'; failure = '';
  await page.evaluate(() => { tpk.current.enter({ sel: 'update' }); }); await g.wait(200); await key('Enter', 'Enter'); await g.wait(900);
  step = 'restart'; await g.wait(900); await g.shot('19-riavvio');
  step = 'done'; api = { ...base }; await page.waitForFunction(() => !globalThis.tpk || tpk.screen !== 'version', null, { timeout: 10000 }); await g.until('title', 60000);

  // Crediti col gamepad: più svelti, un collegamento, poi si chiudono.
  await page.evaluate(() => pads.plug(0)); await enter(() => pad('START'), 'main');
  await page.evaluate(() => tpk.app.go('credits')); await g.until('credits'); await g.wait(500); await g.shot('20-crediti');
  await g.hold(0, 'DOWN'); await page.waitForFunction(() => tpk.current.done, null, { timeout: 20000 }); await g.hold(0, 'DOWN', false); await g.wait(200); await g.shot('21-crediti-fine');
  await page.evaluate(() => { globalThis.open = (u) => { globalThis.opened = u; return null; }; }); await pad('RIGHT', 'A'); await g.wait(300);
  assert.equal(await page.evaluate(() => globalThis.opened), `https://github.com/EmanueleRsp/turbo-${GAME}-kart/issues`); await g.shot('22-indirizzo');
  await pad('B'); await g.until('extra'); await pad('B'); await g.until('main');

  // Schermo piccolo: si legge ancora.
  await page.setViewportSize({ width: 568, height: 320 }); await page.evaluate(() => tpk.app.go('extra')); await g.until('extra'); await g.shot('23-piccolo-extra'); await click(80, 120); await g.until('news'); await g.wait(400); await g.shot('24-piccolo-novita');
  await page.setViewportSize({ width: 1920, height: 1080 }); await g.wait(400); await click(406, 233); await g.wait(400); assert.equal(await card(), 1); await g.shot('25-grande');
});
