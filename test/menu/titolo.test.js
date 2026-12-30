// Il titolo: mentre si prepara la gara dimostrativa i fotogrammi sono lunghi, e un tasto premuto lì non deve andare perso.
import './loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { createTitleScreen } = await import('../../client/ui/title.js');

function title() {
  const went = [], menu = { ok: false, pause: false }, app = {
    art: { logo: () => ({}) }, audio: { sfx() {} }, renderer: {}, input: { menu: () => menu, pointer: () => ({ pressed: false }) },
    nextFrame: () => new Promise(() => {}), save: { accounts: [{}] }, newsSeen: { pending: () => [] }, go: (to) => went.push(to), autoFullscreen() {},
  };
  const s = createTitleScreen(app);
  s.enter();
  return { went, frame(dt, ok = false) { menu.ok = ok; s.update(dt); } };
}

test('un tasto premuto appena compare il titolo vale: si entra appena si può, una volta sola', () => {
  const { went, frame } = title();
  frame(0.1, true); assert.deepEqual(went, [], 'non subito: il titolo deve almeno vedersi');
  frame(0.1); frame(0.1); frame(0.1);
  assert.deepEqual(went, ['main']);
  frame(0.1); frame(0.1); assert.deepEqual(went, ['main']);
});

test('senza tasti si resta sul titolo; dopo, si entra al primo', () => {
  const { went, frame } = title();
  for (let i = 0; i < 20; i++) frame(0.1);
  assert.deepEqual(went, []); frame(0.016, true); assert.deepEqual(went, ['main']);
});
