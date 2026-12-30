// L'icona della scheda del browser: un indirizzo sbagliato non dà errori, si vede solo il foglio bianco generico.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createStatic } from '../../server/static.js';

const root = new URL('../../', import.meta.url).pathname;

test('le pagine del gioco hanno un\'icona, che il server serve nella misura dichiarata', async () => {
  const server = createServer(createStatic(root)); await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    for (const page of ['index.html', 'schermo.html']) {
      const links = [...readFileSync(`${root}client/${page}`, 'utf8').matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]*>/g)].map(([l]) => l);
      assert.ok(links.length >= 2, page);
      for (const l of links) {
        const href = l.match(/href="([^"]+)"/)[1], [w, h] = l.match(/sizes="(\d+)x(\d+)"/).slice(1).map(Number);
        const res = await fetch(`http://127.0.0.1:${server.address().port}/${href}`), png = Buffer.from(await res.arrayBuffer());
        assert.equal(res.status, 200, href); assert.equal(res.headers.get('content-type'), 'image/png');
        assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [w, h], href);
      }
    }
  } finally { server.close(); }
});
