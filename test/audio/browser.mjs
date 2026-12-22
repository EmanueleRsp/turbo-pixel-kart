// Apre in Chromium una pagina di prova senza server: le richieste si servono da disco. Null se Chromium manca.
import { readFile } from 'node:fs/promises';
import { launch } from '../../tools/shot.mjs';
const root = new URL('../../', import.meta.url).pathname;
const types = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript' };

export async function openPage(path) {
  let browser;
  try { browser = await launch(); } catch { return null; }
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.stack || e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.route('**/*', async (r) => {
    const u = new URL(r.request().url()).pathname, f = /^\/(shared|test)\//.test(u) ? root + u : root + 'client' + u;
    try { await r.fulfill({ body: await readFile(f), contentType: types[f.split('.').pop()] }); } catch { await r.fulfill({ status: 404 }); }
  });
  await page.goto('http://prova.local' + path);
  return { page, errors, close: () => browser.close() };
}
