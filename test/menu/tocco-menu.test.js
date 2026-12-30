import './loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { createFocus, createTouchScroll } = await import('../../client/ui/focus.js');
const { createInput } = await import('../../client/game/input.js');

/** Un input finto che risponde come un telefono: il tocco ha sempre `type: 'touch'`. */
function fakeInput({ cssPx = 1.44 } = {}) {
  let p = { x: -1, y: -1, down: false, pressed: false, released: false, moved: false, right: false, wheel: 0, type: 'mouse', touchDown: false };
  const m = { up: false, down: false, left: false, right: false, ok: false, back: false, pause: false, help: false };
  return {
    pointer() { return p; },
    menu() { return { ...m }; },
    device: 'touch',
    cssPx,
    touch(x, y) { p = { ...p, x, y, down: true, touchDown: true, type: 'touch', moved: true }; },
    move(x, y) { p = { ...p, x, y, moved: true, touchDown: false }; },
    release(x, y) { p = { ...p, x: x ?? p.x, y: y ?? p.y, down: false, released: true, pressed: false, touchDown: false }; },
    releaseOk(x, y) { p = { ...p, x: x ?? p.x, y: y ?? p.y, down: false, released: true, pressed: true, touchDown: false }; },
    mouseClick(x, y) { p = { ...p, x, y, pressed: true, type: 'mouse', touchDown: false }; },
    reset() { p = { ...p, pressed: false, released: false, moved: false, touchDown: false }; },
    setDevice(d) { this.device = d; },
  };
}
const noop = () => {};
const fakeAudio = { sfx: noop };

test('mira del tocco: col dito, se il punto è poco fuori dalla zona, si arriva lo stesso', () => {
  const input = fakeInput({ cssPx: 1.5 });
  const nav = createFocus({ input, audio: fakeAudio });
  // 14 CSS = 14/1.5 ≈ 9.3 punti logici di tolleranza
  nav.begin();
  nav.zone('a', 100, 100, 50, 30);
  nav.end();
  // Tocco 8 punti logici fuori dalla zona: entro la tolleranza
  input.touch(98, 92);
  const ev = nav.update();
  assert.equal(nav.sel, 'a', 'il fuoco deve finire sulla zona vicina');
});

test('mira del tocco: col dito, oltre la tolleranza non si sposta il fuoco', () => {
  const input = fakeInput({ cssPx: 1.5 });
  const nav = createFocus({ input, audio: fakeAudio });
  nav.begin();
  nav.zone('a', 100, 100, 50, 30);
  nav.zone('b', 200, 100, 50, 30);
  nav.end();
  nav.sel = 'b';
  // Tocco 20 punti logici fuori da 'a': oltre la tolleranza di 14/1.5 ≈ 9.3; non arriva neanche a 'b'
  input.touch(70, 100);
  nav.update();
  assert.equal(nav.sel, 'b', 'il fuoco non si sposta su una zona troppo lontana');
});

test('mira del tocco: col mouse la tolleranza non si applica', () => {
  const input = fakeInput({ cssPx: 1.5 });
  input.setDevice('mouse');
  const nav = createFocus({ input, audio: fakeAudio });
  nav.begin();
  nav.zone('a', 100, 100, 50, 30);
  nav.zone('b', 200, 100, 50, 30);
  nav.end();
  nav.sel = 'b';
  // Clic del mouse 5 punti fuori dalla zona: col mouse non c'è tolleranza
  input.mouseClick(94, 110);
  const ev = nav.update();
  // Non deve selezionare 'a' perché col mouse non c'è reach
  assert.ok(!ev || ev.id !== 'a', 'col mouse non scatta la tolleranza');
});

test('tocco: la voce si accende al dito giù e vale al rilascio', () => {
  const input = fakeInput();
  const nav = createFocus({ input, audio: fakeAudio });
  nav.begin();
  nav.zone('voce1', 10, 10, 60, 30);
  nav.zone('voce2', 10, 50, 60, 30);
  nav.end();
  nav.sel = 'voce2';
  // Tocco sulla voce1: si accende subito
  input.touch(30, 25);
  nav.update();
  assert.equal(nav.sel, 'voce1', 'il fuoco si sposta appena si appoggia il dito');
  // Rilascio sulla stessa zona: vale
  input.reset();
  input.releaseOk(30, 25);
  const ev = nav.update();
  assert.equal(ev?.type, 'ok');
  assert.equal(ev?.id, 'voce1');
});

test('tocco: se il dito scivola via prima del rilascio, non vale', () => {
  const input = fakeInput();
  const nav = createFocus({ input, audio: fakeAudio });
  nav.begin();
  nav.zone('voce1', 10, 10, 60, 30);
  nav.zone('voce2', 10, 50, 60, 30);
  nav.end();
  // Tocco sulla voce1
  input.touch(30, 25);
  nav.update();
  assert.equal(nav.sel, 'voce1');
  // Sposto il dito lontano
  input.reset();
  input.move(30, 200);
  nav.update();
  // Rilascio fuori dalla zona
  input.reset();
  input.release(30, 200);
  const ev = nav.update();
  assert.ok(!ev || ev.type !== 'ok', 'se il dito scivola via, non deve valere');
});

test('scorrimento col dito: il delta segue il dito dopo la soglia', () => {
  const scroll = createTouchScroll({ threshold: 10 });
  const p = { x: 100, y: 100, down: true, touchDown: true, type: 'touch' };
  // Primo tocco: niente delta
  assert.equal(scroll.update(p), 0);
  assert.ok(!scroll.scrolled);
  // Muovo sotto la soglia: ancora niente
  p.touchDown = false; p.y = 105;
  assert.equal(scroll.update(p), 0);
  assert.ok(!scroll.scrolled);
  // Muovo oltre la soglia: ora scorre
  p.y = 115;
  const d1 = scroll.update(p);
  assert.ok(scroll.scrolled);
  assert.ok(d1 !== 0, 'dopo la soglia il delta non è zero');
  // Rilascio: si azzera
  p.down = false;
  scroll.update(p);
  assert.ok(!scroll.scrolled);
});

test('un tocco interrotto dal telefono non preme niente, e un dito che trascina una barra la sposta senza alzarsi', () => {
  const input = fakeInput(), nav = createFocus({ input, audio: fakeAudio }), draw = () => { nav.begin(); nav.zone('voce', 10, 10, 60, 30); nav.zone('musica', 10, 60, 200, 24, { adjust: 150, drag: true }); nav.end(); };
  draw(); input.touch(30, 25); nav.update(); input.reset(); input.release(30, 25); assert.equal(nav.update(), null, 'annullato: su, ma non premuto');
  input.reset(); input.touch(130, 70); assert.equal(nav.update(), null); input.reset(); input.move(160, 72);
  assert.deepEqual(nav.update(), { type: 'right', id: 'musica', px: 160 }); input.reset(); assert.equal(nav.update(), null, 'fermo non cambia niente');
});

test('mentre si scrive un nome, un dito su un pulsante chiude la tastiera e lo preme al primo colpo', async () => {
  const el = { style: {}, listeners: {}, setAttribute() {}, addEventListener(t, f) { this.listeners[t] = f; }, focus() { doc.activeElement = this; }, setSelectionRange() {}, value: '', blur() { doc.activeElement = null; this.listeners.blur(); } };
  const before = globalThis.document, doc = { createElement: () => el, body: { appendChild() {} }, activeElement: null, addEventListener() {} };
  globalThis.document = doc;
  try {
    const { createTextField } = await import('../../client/net/ui-parts.js'); let name = '';
    const field = createTextField({ onChange: (v) => { name = v; }, onDone() {}, max: 12, label: 'Nome', clean: (v) => v.trim() });
    const input = fakeInput(), nav = createFocus({ input, audio: fakeAudio }), step = () => (field.typing(input.pointer()) ? 'scrive' : nav.update()?.type ?? null);
    nav.begin(); nav.zone('go', 10, 10, 60, 30); nav.end(); field.focus(); el.value = 'Emma ';
    assert.equal(step(), 'scrive'); input.touch(30, 25); assert.equal(step(), null); assert.ok(field.focused, 'la tastiera resta finché il dito è giù');
    input.reset(); input.releaseOk(30, 25); assert.equal(step(), 'ok'); assert.ok(!field.focused); assert.equal(name, 'Emma');
  } finally { globalThis.document = before; }
});
