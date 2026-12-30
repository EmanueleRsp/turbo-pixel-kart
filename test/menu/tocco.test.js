import './loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { createTouch, touchLayout, TOUCH_SIZES } = await import('../../client/game/touch.js');

const at = (id) => { const { x, y } = touchLayout().buttons.find((b) => b.id === id); return [x, y]; };
const read = (touch) => touch.apply({ steer: 0, aim: 0 }, false);

test('un colpetto più corto di un fotogramma arriva lo stesso, una volta sola', () => {
  const touch = createTouch();
  touch.down(1, ...at('item')); touch.up(1);
  assert.equal(read(touch).item, true); assert.ok(!read(touch).item);
  touch.down(2, ...at('drift')); touch.up(2);
  assert.equal(read(touch).drift, true); assert.ok(!read(touch).drift);
});

test('un dito già letto si lascia subito, e il lancio in avanti si legge anche dopo il rilascio', () => {
  const touch = createTouch(), [x, y] = at('item');
  touch.down(1, x, y); assert.equal(read(touch).item, true); assert.equal(read(touch).item, true);
  touch.move(1, x, y - 30); touch.up(1);
  const out = read(touch); assert.ok(!out.item); assert.equal(out.aim, 1);
});

test('uscendo dalla gara non resta premuto niente', () => {
  const touch = createTouch();
  touch.down(1, ...at('item')); touch.up(1); touch.clear();
  assert.ok(!read(touch).item);
});

/** Telefoni veri, in orizzontale: finestra, tacca (sinistra e destra) e barra in basso, in punti CSS. */
const PHONES = [[844, 390, 47, 21], [932, 430, 59, 21], [915, 412, 0, 0], [800, 360, 0, 0], [667, 375, 0, 0], [780, 330, 0, 0]];
const areaOf = ([w, h, notch, bar]) => { const px = Math.min(w / 480, h / 270), x = (w - 480 * px) / 2, y = (h - 270 * px) / 2; return { left: (notch - x) / px, top: -y / px, right: (w - notch - x) / px, bottom: (h - bar - y) / px, px }; };

test('su ogni telefono i pulsanti sono grandi quanto un dito, staccati tra loro e dentro allo schermo', () => {
  for (const phone of PHONES) for (const size of Object.keys(TOUCH_SIZES)) for (const lefty of [false, true]) {
    const area = areaOf(phone), { buttons, steer } = touchLayout(area, { size, lefty }), who = `${phone.slice(0, 2).join('×')} ${size}${lefty ? ' mancini' : ''}`, all = [...buttons, { id: 'steer', ...steer }];
    for (const b of all) {
      assert.ok(b.r * 2 * area.px >= 40, `${who}: ${b.id} è ${Math.round(b.r * 2 * area.px)} punti`);
      assert.ok(b.x - b.r >= area.left - 1 && b.x + b.r <= area.right + 1 && b.y - b.r >= area.top - 1 && b.y + b.r <= area.bottom + 1, `${who}: ${b.id} esce`);
    }
    for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) assert.ok((Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r) * area.px >= 6, `${who}: ${a.id} e ${b.id} si toccano`);
  }
});

test('per i mancini lo sterzo passa a destra e i pulsanti a sinistra', () => {
  const touch = createTouch(); touch.place(areaOf(PHONES[0]), { lefty: true });
  touch.down(1, 400, 200); touch.move(1, 440, 200); assert.ok(read(touch).steer > 0.9); assert.ok(!read(touch).drift);
  touch.down(2, 20, 200); assert.equal(read(touch).drift, true);
});

test('lo sterzo parte da zero appena fuori dalla zona morta, e tra due pulsanti vince il più vicino', () => {
  const touch = createTouch(), r = touch.spots.steer.r; touch.down(1, 60, 190);
  touch.move(1, 60 + r * 0.09, 190); assert.equal(read(touch).steer, 0); touch.move(1, 60 + r * 0.15, 190); assert.ok(read(touch).steer > 0 && read(touch).steer < 0.1);
  const [a, b] = ['item', 'brake'].map((id) => touch.spots.buttons.find((o) => o.id === id)), t = (a.r + 1) / Math.hypot(b.x - a.x, b.y - a.y);
  touch.down(2, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t); assert.equal(read(touch).item, true); assert.ok(!read(touch).brake);
});
