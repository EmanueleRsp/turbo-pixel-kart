// Ogni modulo del gioco si apre: un nome importato due volte, o che non c'è più, qui si vede subito, mentre nel browser lascia lo schermo nero.
import '../menu/loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
/** `main.js` accende il gioco appena lo si apre: di lui si leggono solo gli import, che sono gli altri file. */
const files = ['client', 'shared'].flatMap((d) => readdirSync(new URL(d, root), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => `${d}/${f.replaceAll('\\', '/')}`)).filter((f) => f !== 'client/main.js');

test('ogni modulo si apre, coi nomi che importa', async () => {
  const broken = [];
  for (const f of files) await import(new URL(f, root)).catch((e) => broken.push(`${f}: ${e.message}`));
  assert.ok(files.length > 100); assert.deepEqual(broken, []);
});
