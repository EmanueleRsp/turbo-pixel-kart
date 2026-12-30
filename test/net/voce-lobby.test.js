// Prove dell'interfaccia della voce nella lobby: pulsante del microfono, scheda, opzioni,
// finestra della pagina protetta, e save con voice e talk.
import '../net/browser-paths.js';
import test from 'node:test';
import assert from 'node:assert/strict';

// --- save: opzioni voice e talk ----------------------------------------------------------------------------------

test('save: le opzioni hanno voice e talk con i valori giusti', async () => {
  const { DEFAULT_OPTIONS, createSave } = await import('../../client/game/save.js');
  assert.equal(typeof DEFAULT_OPTIONS.voice, 'number', 'voice è un numero');
  assert.equal(DEFAULT_OPTIONS.voice, 0.85);
  assert.equal(DEFAULT_OPTIONS.talk, false);
  assert.equal(DEFAULT_OPTIONS.duck, true, 'la musica fa posto a chi parla');
  assert.equal(DEFAULT_OPTIONS.mic, '');

  // createSave con un localStorage finto
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  const save = createSave(storage);
  assert.equal(typeof save.options.voice, 'number');
  assert.equal(save.options.talk, false);

  // cambiare e persistere
  save.options.voice = 0.5;
  save.options.talk = true;
  save.persist();
  const save2 = createSave(storage);
  assert.equal(save2.options.voice, 0.5);
  assert.equal(save2.options.talk, true);
});

// --- crossing: remember accetta talk nel motivo ------------------------------------------------------------------

test('crossing: remember non esplode fuori da https', async () => {
  const { remember } = await import('../../client/game/crossing.js');
  // non esplode: fuori da https non scrive, e va bene così
  const fakeWin = { location: { protocol: 'http:', port: '4243' }, document: { cookie: '' }, isSecureContext: false };
  remember(true, fakeWin);
  assert.equal(fakeWin.document.cookie, '');
});

// --- drawMic: si disegna senza errori ----------------------------------------------------------------------------

test('drawMic: disegna senza errori con ogni combinazione di parametri', async () => {
  const { drawMic } = await import('../../client/net/ui-parts.js');
  // un finto ctx che non esplode
  const ctx = { fillStyle: '', fillRect() {} };
  drawMic(ctx, 0, 0);
  drawMic(ctx, 10, 20, { off: true });
  drawMic(ctx, 10, 20, { level: 0.8 });
  drawMic(ctx, 10, 20, { color: '#fff', off: true, level: 0.5 });
});

// --- cardGrid: invarianti con la voce (non rotto) ----------------------------------------------------------------

test('cardGrid: le tre grandezze coprono 1-24 persone', async () => {
  const { cardGrid } = await import('../../client/net/ui-room.js');
  for (let n = 1; n <= 24; n++) {
    const g = cardGrid(n);
    assert.ok(g.w > 0 && g.h > 0, `griglia per ${n}: w=${g.w} h=${g.h}`);
    assert.ok(g.cols >= Math.min(n, 6), `griglia per ${n}: cols=${g.cols}`);
  }
});

// --- shownRows: invarianti ---------------------------------------------------------------------------------------

test('shownRows: le persone non si tagliano mai', async () => {
  const { shownRows } = await import('../../client/net/ui-room.js');
  const table = Array.from({ length: 16 }, (_, i) => ({ name: `P${i}`, bot: i >= 8, id: `u${i}` }));
  const rows = shownRows(table, 14);
  // le persone sono tutte lì
  assert.equal(rows.filter(([d]) => !d.bot).length, 8);
  // le righe non superano il massimo
  assert.ok(rows.length <= 14);
});
