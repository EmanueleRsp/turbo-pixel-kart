// Scatta schermate di una pagina con Chromium senza finestra.
// uso: node tools/shot.mjs <url> <uscita.png> [passo ...]
// passi in ordine: wait:MS · key:Enter (premi e rilascia) · down:KeyW · up:KeyW · click:x,y · eval:JS · shot:file.png · size:LxA
// Stampa errori di pagina e console. Exit 1 se ci sono errori di pagina.
import { chromium } from 'playwright-core';
import { readdirSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export async function launch(args = [], options = {}) {
  const base = join(homedir(), '.cache/ms-playwright');
  const dir = existsSync(base) ? readdirSync(base).filter((d) => /^chromium-\d+$/.test(d)).sort().pop() : null;
  const executablePath = process.env.CHROME || (dir ? join(base, dir, 'chrome-linux64/chrome') : undefined);
  return isolate(await chromium.launch({ executablePath, headless: true, args: ['--autoplay-policy=no-user-gesture-required', ...args], ...options }));
}

/** Nella pagina: i controller collegati a questo computer non esistono. Una prova può metterne di finti ridefinendo getGamepads. */
function senzaControllerVeri() {
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [] });
  for (const type of ['gamepadconnected', 'gamepaddisconnected']) addEventListener(type, (e) => { if (e.isTrusted) e.stopImmediatePropagation(); }, true);
}
/** Senza questo, chi gioca sullo stesso computer sente vibrare il controller per le gare delle prove, e i suoi tasti finiscono nelle prove. */
function isolate(browser) {
  const open = browser.newContext.bind(browser);
  browser.newContext = async (options) => { const context = await open(options); await context.addInitScript(senzaControllerVeri); return context; };
  browser.newPage = async (options) => {
    const context = await browser.newContext(options), page = await context.newPage();
    page.once('close', () => context.close().catch(() => {}));
    return page;
  };
  return browser;
}

if (process.argv[1]?.endsWith('shot.mjs')) {
  const [url, out, ...steps] = process.argv.slice(2);
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  let bad = 0;
  page.on('pageerror', (e) => { bad++; console.log('PAGEERROR', e.stack || e.message); });
  page.on('console', (m) => { if (['error', 'warning', 'log'].includes(m.type())) console.log(m.type().toUpperCase(), m.text()); });
  page.on('requestfailed', (r) => console.log('REQFAILED', r.url()));
  page.on('response', (r) => { if (r.status() >= 400) console.log('HTTP', r.status(), r.url()); });
  await page.goto(url);
  for (const st of steps) {
    const i = st.indexOf(':'), k = st.slice(0, i), v = st.slice(i + 1);
    if (k === 'wait') await page.waitForTimeout(+v);
    else if (k === 'key') await page.keyboard.press(v, { delay: 60 });
    else if (k === 'down') await page.keyboard.down(v);
    else if (k === 'up') await page.keyboard.up(v);
    else if (k === 'click') { const [x, y] = v.split(',').map(Number); await page.mouse.click(x, y); }
    else if (k === 'eval') console.log('EVAL', JSON.stringify(await page.evaluate(v)));
    else if (k === 'shot') await page.screenshot({ path: v });
    else if (k === 'size') { const [w, h] = v.split('x').map(Number); await page.setViewportSize({ width: w, height: h }); }
  }
  if (out && out !== '-') await page.screenshot({ path: out });
  await browser.close();
  process.exit(bad ? 1 : 0);
}
