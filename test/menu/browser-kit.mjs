// Attrezzi comuni alle prove nel browser: server, pagina, gamepad finti e gara portata in fondo passo per passo.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { launch } from '../../tools/shot.mjs';

export const root = new URL('../../', import.meta.url).pathname;

/** Pad finti al posto di quelli veri: `pads.press(i, pulsante)` ecc. Quattro posizioni, disposizione standard o xpad grezza. */
function installPads() {
  const list = [null, null, null, null];
  const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
  const RAW = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, VIEW: 6, START: 7, L3: 9, R3: 10 }, HAT = { UP: [7, -1], DOWN: [7, 1], LEFT: [6, -1], RIGHT: [6, 1], LT: [2, 1], RT: [5, 1] };
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => list });
  globalThis.pads = {
    plug(i, id = 'Pad di prova (Vendor: 0000 Product: 0000)', raw = false) {
      list[i] = { index: i, id, connected: true, mapping: raw ? '' : 'standard', axes: Array(raw ? 8 : 4).fill(0), buttons: Array.from({ length: raw ? 11 : 17 }, () => ({ pressed: false, value: 0 })) };
    },
    unplug(i) { list[i] = null; },
    set(i, name, on) {
      const p = list[i];
      if (p.mapping === '' && HAT[name]) { const [a, v] = HAT[name]; p.axes[a] = on ? v : a < 6 ? -1 : 0; return; }
      Object.assign(p.buttons[(p.mapping === '' ? RAW : BTN)[name]], { pressed: on, value: on ? 1 : 0 });
    },
    axis(i, a, v) { list[i].axes[a] = v; },
  };
}

export async function openGame({ port, out, save = null, viewport = { width: 960, height: 540 }, context = {}, args }) {
  mkdirSync(out, { recursive: true });
  const server = spawn(process.execPath, [join(root, 'tools/static.mjs'), String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((r) => server.stdout.once('data', r));
  const browser = await launch(args), problems = [];
  const page = await (await browser.newContext({ viewport, ...context })).newPage();
  page.on('pageerror', (e) => problems.push(e.stack || e.message));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/AudioContext was not allowed/.test(m.text())) problems.push(`${m.type()}: ${m.text()}`); });
  await page.addInitScript(installPads);
  if (save) await page.addInitScript((s) => { if (!localStorage.getItem('turbo-pixel-kart:v1')) localStorage.setItem('turbo-pixel-kart:v1', s); }, JSON.stringify(save));
  await page.goto(`http://127.0.0.1:${port}/`);

  const g = {
    page, problems,
    at: () => page.evaluate(() => (tpk.screen === 'race' ? `race:${tpk.current.state}` : tpk.screen)),
    async until(want, ms = 45000) {
      await page.waitForFunction((w) => globalThis.tpk && (tpk.screen === 'race' ? `race:${tpk.current.state}` : tpk.screen) === w, want, { timeout: ms }).catch(async () => { throw new Error(`attesa ${want}, si è su ${await g.at()}`); });
      await page.waitForTimeout(620);   // la tendina deve essersi riaperta
    },
    /** Dal titolo al menu: mentre carica la gara dimostrativa una pressione breve può cadere in un fotogramma lungo, quindi si insiste. */
    async begin(press) {
      await g.until('title', 60000);
      for (let i = 0; i < 20 && (await g.at()) !== 'main'; i++) { await press(); await page.waitForTimeout(700); }
      await g.until('main');
    },
    wait: (ms) => page.waitForTimeout(ms),
    async key(...codes) { for (const c of codes) { await page.keyboard.press(c, { delay: 50 }); await page.waitForTimeout(110); } },
    /** Pulsanti del pad `i`, uno dopo l'altro. */
    async pad(i, ...names) {
      for (const n of names) {
        await page.evaluate(([p, b]) => pads.set(p, b, true), [i, n]); await page.waitForTimeout(70);
        await page.evaluate(([p, b]) => pads.set(p, b, false), [i, n]); await page.waitForTimeout(110);
      }
    },
    hold: (i, n, on = true) => page.evaluate(([p, b, v]) => pads.set(p, b, v), [i, n, on]),
    shot: (name) => page.screenshot({ path: join(out, `${name}.png`) }),
    /**
     * Il computer guida al posto dei giocatori e il tempo corre, un passo per volta. `players` limita a chi guida il computer;
     * `one`: ci si ferma quando il primo di loro ha finito.
     */
    fast: (seconds = 900, { one = false } = {}) => page.evaluate(([sec, first]) => {
      const s = tpk.current.session, r = s.race, me = s.localIdxs.map((i) => r.karts[i]);
      let t = performance.now(); s.update(t);
      me.forEach((k) => r.setBot(k.idx, true));   // anche chi è già arrivato, o la gara non aspetterebbe gli altri
      for (let n = 0; n < sec * 10 && !r.isOver(); n++) {
        t += 100; s.update(t);
        // La fine la decide la gara vera: a ogni passo chi è arrivato torna umano, come se l'avesse guidata lui.
        if (first ? me.some((k) => k.finished || k.out) : me.every((k) => k.finished || k.out)) { me.forEach((k) => { k.bot = false; }); if (first) break; }
      }
      if (!r.isOver()) me.forEach((k) => { if (!k.finished) r.setBot(k.idx, false); });
      s.update(performance.now());
      return r.phase;
    }, [seconds, one]),
    async close() { await browser.close(); server.kill(); },
  };
  return g;
}

/** Esegue una prova e la chiude sempre; esce con 1 se qualcosa non torna. */
export async function run(name, options, fn) {
  const t0 = Date.now(), g = await openGame(options);
  try {
    await fn(g);
    if (g.problems.length) throw new Error('la pagina ha segnalato problemi');
    console.log(`${name}: riuscita in ${Math.round((Date.now() - t0) / 1000)} s. Schermate in ${options.out}`);
  } catch (e) {
    await g.shot('errore').catch(() => {});
    console.error(`${name}: fallita.`, e.stack, '\nProblemi della pagina:', g.problems.slice(0, 6));
    process.exitCode = 1;
  } finally { await g.close(); }
}
