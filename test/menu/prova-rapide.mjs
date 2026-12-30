// Impostazioni rapide nel browser vero: si aprono da ogni testata con tasto, clic, dito e gamepad, e dalla lobby non fanno uscire.
// Uso: node test/menu/prova-rapide.mjs   (FOTO=cartella salva le schermate)
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { launch } from '../../tools/shot.mjs';
import { createGameServer } from '../../server/app.js';
import { createRace } from '../../shared/sim/race.js';
import { root } from './browser-kit.mjs';

const app = createGameServer({ root, sim: { createRace } }), port = await app.listen(0), b = await launch(['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--mute-audio']), problems = [], { FOTO } = process.env;
async function open(name, opt = {}) {
  const p = await (await b.newContext({ viewport: { width: 960, height: 540 }, ...opt })).newPage(); p.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  await p.addInitScript(() => { const pad = { index: 0, id: 'Pad di prova (Vendor: 0000 Product: 0000)', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; let on = false; Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [on ? pad : null, null, null, null] }); globalThis.press = async (i) => { on = true; pad.buttons[i] = { pressed: true, value: 1 }; await new Promise((r) => setTimeout(r, 70)); pad.buttons[i] = { pressed: false, value: 0 }; }; });
  await p.goto(`http://localhost:${port}/`); await p.waitForFunction(() => globalThis.tpk && tpk.screen !== 'boot');
  await p.evaluate((n) => { const { save } = tpk.app; save.rename(save.active.code, n); save.set('nomeChiesto', true); save.set('profiloQui', true); Object.assign(save.options, { music: 0.5, sfx: 0.5, voice: 0.5 }); save.persist(); }, name); return p;
}
const key = async (p, k) => { await p.keyboard.press(k, { delay: 50 }); await p.waitForTimeout(140); }, isOpen = (p) => p.evaluate(() => tpk.app.quick.open), shot = async (p, n) => { if (FOTO) await p.screenshot({ path: join(FOTO, `${n}.png`) }); };
const lobby = async (p) => { await p.evaluate(() => tpk.app.go('lobby', { link: { remote: null, pass: '' } })); await p.waitForFunction(() => tpk.screens.lobby.connection.status === 'dentro' && tpk.screens.lobby.room); await p.waitForTimeout(700); };
try {
  const p = await open('Anna'), q = await open('Bruno', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), o = () => p.evaluate(() => ({ ...tpk.app.save.options }));
  await lobby(p); await lobby(q); const me = await p.evaluate(() => tpk.screens.lobby.connection.me);
  await shot(p, 'rapide-lobby-testata'); await key(p, 'KeyO'); assert.equal(await isOpen(p), true, 'O le apre'); await key(p, 'ArrowDown'); await key(p, 'ArrowDown'); await key(p, 'ArrowRight'); await key(p, 'ArrowRight'); await shot(p, 'rapide-lobby');
  assert.deepEqual([(await o()).voice, (await o()).music], [0.7, 0.5], 'il volume della chat vocale è separato'); assert.equal(JSON.parse(await p.evaluate(() => JSON.stringify(tpk.app.save.options))).voice, 0.7);
  await key(p, 'KeyV'); await p.waitForFunction(() => tpk.app.voice.mic === 'acceso'); await p.waitForTimeout(400);
  // La musica che fa posto a chi parla, e quale microfono: il browser di prova ne ha tre, e manda un suono da solo.
  await key(p, 'ArrowDown'); await key(p, 'Enter'); assert.equal((await o()).duck, false); await key(p, 'Enter'); assert.equal((await o()).duck, true);
  await p.waitForFunction(() => tpk.app.voice.speaking, null, { timeout: 8000 }); assert.equal((await o()).mic, '');
  await key(p, 'ArrowDown'); await key(p, 'ArrowDown'); await key(p, 'ArrowRight'); assert.notEqual((await o()).mic, '', 'si sceglie il microfono'); await p.waitForFunction(() => tpk.app.voice.mic === 'acceso'); await shot(p, 'rapide-ingresso'); await key(p, 'ArrowLeft'); assert.equal((await o()).mic, '');
  await p.waitForFunction(() => tpk.app.voice.mic === 'acceso'); await key(p, 'ArrowUp'); await key(p, 'Enter'); assert.equal(await p.evaluate(() => tpk.app.voice.mic), 'spento', 'il microfono si spegne anche da qui');
  await key(p, 'Escape'); assert.equal(await isOpen(p), false); assert.deepEqual(await p.evaluate(() => [tpk.screen, tpk.screens.lobby.connection.me, tpk.screens.lobby.connection.status]), ['lobby', me, 'dentro'], 'si resta nella lobby');
  // Clic sull'ingranaggio, sulla barra e fuori.
  await p.mouse.click(858, 34); await p.waitForTimeout(150); assert.equal(await isOpen(p), true, 'si clicca'); await p.mouse.click(20, 500); await p.waitForTimeout(150); assert.equal(await isOpen(p), false, 'un clic fuori le chiude');
  // Gamepad: X apre e chiude.
  await p.evaluate(() => press(2)); await p.waitForTimeout(200); assert.equal(await isOpen(p), true, 'X le apre'); await shot(p, 'rapide-gamepad'); await p.evaluate(() => press(2)); await p.waitForTimeout(200); assert.equal(await isOpen(p), false);
  // Dito: l'ingranaggio e il «?» hanno aree separate.
  await q.touchscreen.tap(400, 60); await q.waitForTimeout(200); await shot(q, 'rapide-telefono-testata');
  const spot = await q.evaluate(() => { const r = tpk.app.canvas.getBoundingClientRect(), k = r.width / 480; return { x: r.left, y: r.top, k }; }), tap = async (x, y) => { await q.touchscreen.tap(spot.x + x * spot.k, spot.y + y * spot.k); await q.waitForTimeout(250); };
  await tap(462, 18); assert.deepEqual([await isOpen(q), await q.evaluate(() => tpk.app.help.open)], [false, true], 'il «?»'); await q.evaluate(() => tpk.app.help.hide()); await q.waitForTimeout(100); await tap(434, 18); assert.deepEqual([await isOpen(q), await q.evaluate(() => tpk.app.help.open)], [true, false], 'l\'ingranaggio'); await shot(q, 'rapide-telefono'); await q.evaluate(() => tpk.app.quick.hide());
  // Parte la gara con la finestra aperta: si chiude, e nella pausa ci sono gli stessi volumi.
  await key(p, 'Escape'); await p.evaluate(() => tpk.screens.lobby.connection.status === 'dentro'); if (await p.evaluate(() => tpk.screen !== 'lobby' || tpk.screens.lobby.connection.status !== 'dentro')) await lobby(p);
  await p.evaluate(() => { tpk.app.quick.hide(); }); await p.mouse.move(300, 300); await p.waitForTimeout(400); await key(q, 'KeyO'); assert.equal(await isOpen(q), true);
  await p.evaluate(() => { const c = tpk.screens.lobby.connection; c.send({ t: 'host', id: c.me }); c.send({ t: 'start', force: true }); }); await q.waitForFunction(() => tpk.screen === 'race' && tpk.current.state === 'run', null, { timeout: 40000 }); assert.equal(await isOpen(q), false, 'la gara chiude la finestra');
  await p.waitForFunction(() => tpk.screen === 'race' && tpk.current.state === 'run', null, { timeout: 40000 }); await p.waitForTimeout(500); await key(p, 'KeyO'); assert.equal(await isOpen(p), false, 'guidando O non fa niente'); await key(p, 'Escape'); await p.waitForTimeout(300); await shot(p, 'rapide-pausa');
  // In ogni testata i pulsanti non coprono titolo e scritta.
  const r = await open('Una con nome lungo'); const tight = await r.evaluate(async () => {
    const { chrome, art } = tpk.app, { header } = chrome, bad = new Set(), seen = new Set(), wide = (s, f) => Math.ceil(art.measure(s, { font: f }));
    chrome.header = (ctx, nav, title, o = {}) => { const right = header(ctx, nav, title, o), end = (o.back === false ? 8 : 36) + wide(title, 'big') + 35, start = right - (o.sub ? wide(o.sub, 'small') + 12 : 0); seen.add(title); if (start < end) bad.add(`${title} | ${o.sub ?? ''}: ${start - end}`); return right; };
    const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), go = async (to, params) => { tpk.app.go(to, params); await wait(1000); };
    for (const s of ['main', 'accounts', 'options', 'howto', 'records', 'garage', 'passport', 'extra', 'version', 'credits', 'giro']) await go(s);
    for (const mode of ['gp', 'single', 'battle', 'time']) for (const s of ['class', 'driver', 'cup', 'track', 'rules', 'players']) { try { tpk.app.flow.start?.(mode); await go(s); } catch { /* una tappa che quel modo non ha */ } }
    return { bad: [...bad], seen: [...seen] };
  }); console.log('testate:', tight.seen.join(', ')); assert.deepEqual(tight.bad, []);
  assert.deepEqual(problems, []); console.log('impostazioni rapide: tutto a posto');
} catch (e) { console.log(e.stack.split('\n').slice(0, 6).join('\n'), problems); process.exitCode = 1; } finally { await b.close(); await app.close(); process.exit(); }
