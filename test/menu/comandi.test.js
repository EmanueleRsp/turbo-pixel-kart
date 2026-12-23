import './loader.mjs';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
const { createTouch } = await import('../../client/game/touch.js');
const { NO_INPUT } = await import('../../shared/constants.js');

// Il minimo di un browser: ascoltatori globali, documento, gamepad.
const on = {}, pads = [null, null, null, null];
const listen = (type, fn) => { (on[type] ||= []).push(fn); };
const fire = (type, e = {}) => { for (const fn of on[type] || []) fn({ preventDefault() {}, target: null, ...e }); };
globalThis.addEventListener = listen;
globalThis.document = { addEventListener: listen, hidden: false };
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads }, configurable: true });
const canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 540 }) };
const { createInput } = await import('../../client/game/input.js');
const { createAudioHint } = await import('../../client/game/audio-hint.js');
const pad = (o = {}) => ({ id: o.id || 'finto', connected: true, mapping: 'standard', axes: [o.x || 0, o.y || 0, 0, o.ry || 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: (o.b || []).includes(i), value: 0 })) });
let input;
beforeEach(() => { for (const k of Object.keys(on)) delete on[k]; pads.fill(null); input = createInput(canvas); });
const press = (code, e) => fire('keydown', { code, ...e });

/** Pad xpad che il browser non riconosce: mapping vuoto, grilletti e croce sugli assi. */
const raw = (o = {}) => ({
  id: o.id || 'pad grezzo', connected: true, mapping: '', axes: [o.x || 0, o.y || 0, o.lt ?? -1, 0, o.ry || 0, o.rt ?? -1, o.hx || 0, o.hy || 0],
  buttons: Array.from({ length: 11 }, (_, i) => ({ pressed: (o.b || []).includes(i), value: 0 })),
});
const seat = (...devs) => { input.seated = true; input.seats.clear(); for (const d of devs) input.seats.join(d, d[0] === 'p' ? pads[+d[1]].id : null); };
let clock = 1000;
const poll = () => input.poll((clock += 16));

test('tastiera: da soli valgono entrambe le mappe, in due ognuno la sua', () => {
  press('ArrowUp'); press('KeyD');
  const solo = input.read(0); assert.equal(solo.accel, true); assert.equal(solo.steer, 1);
  seat('k0', 'k1');
  assert.deepEqual([input.read(0).accel, input.read(1).accel], [false, true]);
  assert.deepEqual([input.read(0).steer, input.read(1).steer], [1, 0]);
  assert.deepEqual(input.read(2), NO_INPUT, 'senza posto non si guida');
});

test('le scorciatoie del browser passano oltre', () => {
  let stopped = 0; press('KeyW', { ctrlKey: true, preventDefault: () => stopped++ });
  assert.equal(stopped, 0); assert.equal(input.read(0).accel, false);
});

test('perdita del fuoco: tasti rilasciati e avviso', () => {
  let lost = 0; input.on({ blur: () => lost++ });
  press('KeyW'); fire('blur'); assert.equal(input.read(0).accel, false); assert.equal(lost, 1);
});

test('menu: un fronte solo, poi la ripetizione tenendo premuto', () => {
  press('ArrowDown'); input.poll(0); assert.equal(input.menu().down, true);
  input.poll(16); assert.equal(input.menu().down, false); input.poll(400); assert.equal(input.menu().down, true);
  seat('k0', 'k1');
  press('Enter'); input.poll(410); assert.equal(input.menu().ok, true); assert.deepEqual([input.menu(0).ok, input.menu(1).ok], [false, true]); input.poll(420); assert.equal(input.menu().ok, false);
});

test('una direzione tenuta mentre si apre un menu non lo muove finché non la si ripreme', () => {
  press('KeyW'); input.poll(0); input.poll(500); assert.equal(input.menu().up, true, 'in gara tiene premuto: ripete');
  input.flush(); for (const t of [516, 900, 2000]) { input.poll(t); assert.equal(input.menu().up, false, `a ${t} ms il menu sta fermo`); }
  fire('keyup', { code: 'KeyW' }); input.poll(2016); press('KeyW'); input.poll(2032); assert.equal(input.menu().up, true, 'ripremuta vale');
  pads[0] = pad({ y: -1 }); input.poll(2100); input.flush(); input.poll(2800); assert.equal(input.menu().up, false, 'anche con la levetta');
});

test('un tocco brevissimo del tasto si legge comunque in quel fotogramma', () => {
  press('KeyE'); fire('keyup', { code: 'KeyE' }); input.poll(0); assert.equal(input.read(0).item, true); input.poll(16); assert.equal(input.read(0).item, false);
});

test('lancia indietro: la direzione vale anche al rilascio', () => {
  press('KeyC'); input.poll(0); assert.deepEqual([input.read(0).item, input.read(0).aim], [true, -1]);
  fire('keyup', { code: 'KeyC' }); input.poll(16); input.poll(32); const r = input.read(0); assert.deepEqual([r.item, r.aim], [false, -1]);
});

// Lo stesso gesto, espresso nelle due disposizioni.
const LAYOUTS = {
  standard: { make: pad, A: { b: [0] }, B: { b: [1] }, X: { b: [2] }, Y: { b: [3] }, LB: { b: [4] }, RB: { b: [5] }, LT: { b: [6] }, RT: { b: [7] }, START: { b: [9] }, R3: { b: [11] }, UP: { b: [12] }, DOWN: { b: [13] }, LEFT: { b: [14] }, RIGHT: { b: [15] } },
  'DualShock grezza': { make: (o) => ({ ...raw(o), id: 'Wireless Controller (Vendor: 0001 Product: 0001)', buttons: Array.from({ length: 13 }, (_, i) => ({ pressed: (o.b || []).includes(i), value: 0 })) }),
    A: { b: [0] }, B: { b: [1] }, Y: { b: [2] }, X: { b: [3] }, LB: { b: [4] }, RB: { b: [5] }, LT: { b: [6], lt: 1 }, RT: { b: [7], rt: 1 }, START: { b: [9] }, R3: { b: [12] }, UP: { hy: -1 }, DOWN: { hy: 1 }, LEFT: { hx: -1 }, RIGHT: { hx: 1 } },
  grezza: { make: raw, A: { b: [0] }, B: { b: [1] }, X: { b: [2] }, Y: { b: [3] }, LB: { b: [4] }, RB: { b: [5] }, LT: { lt: 1 }, RT: { rt: 0.4 }, START: { b: [7] }, R3: { b: [10] }, UP: { hy: -1 }, DOWN: { hy: 1 }, LEFT: { hx: -1 }, RIGHT: { hx: 1 } },
};
for (const [name, L] of Object.entries(LAYOUTS)) {
  const hold = (...list) => { const o = { b: [] }; for (const g of list) { const { b = [], ...rest } = typeof g === 'string' ? L[g] : g; o.b.push(...b); Object.assign(o, rest); } pads[0] = L.make(o); return input.read(0); };

  test(`gamepad ${name}: ogni comando di guida`, () => {
    assert.deepEqual(hold(), NO_INPUT, 'a riposo non fa nulla');
    for (const [btn, field] of [['A', 'accel'], ['RT', 'accel'], ['B', 'brake'], ['LT', 'brake'], ['RB', 'drift'], ['X', 'drift'], ['LB', 'item'], ['Y', 'look'], ['R3', 'look']]) {
      assert.deepEqual(hold(btn), { ...NO_INPUT, [field]: true }, btn);
    }
    assert.equal(hold({ x: 0.1 }).steer, 0); assert.equal(hold({ x: -1 }).steer, -1);
    assert.equal(hold('LEFT').steer, -1); assert.equal(hold('RIGHT').steer, 1);
    assert.equal(hold('START').accel, false);
  });

  test(`gamepad ${name}: direzione dell'oggetto e lancio diretto con lo stick destro`, () => {
    assert.deepEqual([hold('LB', { y: -1 }).aim, hold('LB', { y: 1 }).aim, hold('LB', 'UP').aim, hold('LB', 'DOWN').aim], [1, -1, 1, -1]);
    const up = hold({ ry: -1 }); assert.deepEqual([up.item, up.aim], [true, 1]);
    const dn = hold({ ry: 1 }); assert.deepEqual([dn.item, dn.aim], [true, -1]);
    const after = hold(); assert.deepEqual([after.item, after.aim], [false, -1], 'la direzione vale anche al rilascio');
    for (let i = 0; i < 6; i++) hold();
    const r3 = hold('R3', { ry: 1 }); assert.deepEqual([r3.item, r3.look], [false, true], 'premendo lo stick non si lancia');
  });

  test(`gamepad ${name}: menu a fronte singolo`, () => {
    for (const [btn, field] of [['A', 'ok'], ['B', 'back'], ['START', 'pause'], ['UP', 'up'], ['DOWN', 'down'], ['LEFT', 'left'], ['RIGHT', 'right']]) {
      hold(); poll(); hold(btn); poll();
      assert.deepEqual(Object.entries(input.menu()).filter(([, v]) => v).map(([k]) => k), [field], btn);
      poll(); assert.equal(input.menu()[field], false, `${btn} tenuto`);
    }
    hold(); poll(); hold({ y: 1 }); poll(); assert.equal(input.menu().down, true);
  });
}

test('grilletti sugli assi: fermi a 0 prima del primo movimento, a −1 dopo', () => {
  for (const v of [0, -1, -0.4, 0.15]) { pads[0] = raw({ lt: v, rt: v }); const r = input.read(0); assert.deepEqual([r.accel, r.brake], [false, false], String(v)); }
  pads[0] = raw({ lt: 0.3 }); assert.equal(input.read(0).brake, true);
});

test('un pad senza mapping ma con pochi assi si legge con gli indici standard', () => {
  pads[0] = { ...pad({ b: [9] }), mapping: '' }; poll(); assert.equal(input.menu().pause, true);
});

test('l’ultimo dispositivo usato cambia anche mentre si guida, ma non per uno stick fermo', () => {
  press('KeyW'); assert.equal(input.device, 'keyboard');
  pads[0] = pad({ b: [7] }); poll(); assert.equal(input.device, 'pad');
  press('KeyD'); poll(); assert.equal(input.device, 'keyboard', 'grilletto tenuto: non è un uso nuovo');
  pads[0] = pad({ x: 0.9 }); poll(); assert.equal(input.device, 'pad');
});

test('posti: fino a quattro, uno per dispositivo, si può uscire', () => {
  for (let i = 0; i < 4; i++) pads[i] = pad({ id: `pad ${i}` });
  seat('k0', 'p0', 'p1', 'k1');
  assert.equal(input.seats.join('p2', 'pad 2'), -1, 'al completo'); assert.equal(input.seats.at('p1'), 2);
  input.seats.leave(1); assert.equal(input.seats.at('p1'), 1, 'gli altri scalano');
  assert.equal(input.seats.join('p1', 'pad 1'), -1, 'già preso'); assert.equal(input.seats.join('p2', 'pad 2'), 3);
  assert.deepEqual(input.devices().map((d) => d.dev), ['k0', 'k1', 'p0', 'p1', 'p2', 'p3']);
});

test('ognuno guida e sceglie solo col suo dispositivo', () => {
  pads[0] = pad({ b: [0] }); pads[2] = pad({ id: 'altro', x: -1 }); seat('p2', 'k1', 'p0'); press('ArrowRight'); poll();
  assert.deepEqual([0, 1, 2].map((n) => input.read(n).steer), [-1, 1, 0]); assert.deepEqual([0, 1, 2].map((n) => input.read(n).accel), [false, false, true]);
  assert.deepEqual([0, 1, 2].map((n) => input.menu(n).ok), [false, false, true]); assert.equal(input.menu(0).left, true);
});

test('pad scollegato: resta al suo giocatore, e tornando lo ritrova anche in un’altra posizione', () => {
  pads[0] = pad({ id: 'A' }); pads[1] = pad({ id: 'B' }); seat('k0', 'p0', 'p1'); poll(); assert.deepEqual(input.missing, []);
  pads[0] = null; poll(); assert.deepEqual(input.missing, [1]); assert.deepEqual(input.read(1), NO_INPUT);
  pads[0] = pad({ id: 'A', b: [0] }); poll(); assert.deepEqual(input.missing, []); assert.equal(input.read(1).accel, true);
  pads[0] = pads[1] = null; poll(); assert.deepEqual(input.missing, [1, 2]);
  pads[0] = pad({ id: 'B', x: 1 }); poll(); assert.deepEqual(input.missing, [1]); assert.deepEqual([input.read(1).steer, input.read(2).steer], [0, 1]);
  pads[1] = pad({ id: 'A', x: -1 }); poll(); assert.deepEqual([input.read(1).steer, input.read(2).steer], [-1, 1]);
});

test('due pad uguali: il posto si decide per posizione, senza scambi', () => {
  pads[0] = pad(); pads[1] = pad(); seat('p0', 'p1'); poll();
  pads[1] = null; poll(); assert.deepEqual(input.missing, [1]); pads[1] = pad({ x: 1 }); poll();
  assert.deepEqual(input.missing, []); assert.deepEqual([0, 1].map((n) => input.read(n).steer), [0, 1]);
});

test('un pad diverso sostituisce quello perso solo quando qualcuno lo usa', () => {
  pads[0] = pad({ id: 'A' }); seat('p0', 'k0'); poll(); pads[0] = pad({ id: 'nuovo' }); poll(); assert.deepEqual(input.missing, [0]);
  pads[0] = pad({ id: 'nuovo', b: [0] }); poll(); assert.deepEqual(input.missing, []); assert.equal(input.read(0).accel, true);
});

test('da soli: manca il pad solo se era lui a guidare, finché non torna o si passa alla tastiera', () => {
  pads[0] = pad(); poll(); pads[0] = null; poll(); assert.deepEqual(input.missing, [], 'collegato ma mai usato');
  pads[0] = pad({ b: [0] }); poll(); pads[0] = null; poll(); assert.deepEqual(input.missing, [0]);
  pads[0] = pad(); poll(); assert.deepEqual(input.missing, []); pads[0] = pad({ b: [0] }); poll(); pads[0] = null; poll();
  press('KeyW'); assert.deepEqual(input.missing, []);
});

test('nome del gamepad senza codici', () => {
  pads[0] = pad({ id: '8BitDo Ultimate 2C Wireless Controller (STANDARD GAMEPAD Vendor: 2dc8 Product: 310a)' });
  assert.equal(input.padName(0), '8BitDo Ultimate 2C');
});

test('audio muto col pad: si avvisa una volta, e non se il suono parte', () => {
  const audio = { ready: false, unlock() { this.asked = true; } }, said = [], h = createAudioHint({ audio, show: (s) => said.push(s) });
  h.pad(0); assert.ok(audio.asked); h.update(500); assert.equal(said.length, 0); h.update(1600); assert.deepEqual(said, ['Premi un tasto o clicca per l\'audio']);
  h.pad(2000); h.update(4000); assert.equal(said.length, 1); h.pad(50000); h.update(52000); assert.equal(said.length, 2);
  h.pad(200000); audio.ready = true; h.update(202000); assert.equal(said.length, 2);
});

test('senza Gamepad API non ci sono errori', () => {
  navigator.getGamepads = undefined; assert.equal(input.read(0).accel, false); input.poll(0); assert.equal(input.padCount, 0);
  navigator.getGamepads = () => pads;
});

test('tocco: sterzo relativo, accelerazione automatica, partenza e direzione del lancio', () => {
  const t = createTouch(), read = (w) => t.apply({ ...NO_INPUT }, w);
  assert.equal(read(false).accel, true); assert.equal(read(true).accel, false);
  t.down(1, 60, 190); t.move(1, 77, 190); assert.equal(read(false).steer, 0.5); t.move(1, 200, 190); assert.equal(read(false).steer, 1);
  t.move(1, 180, 190); assert.ok(read(false).steer < 0.5, 'il centro segue il dito');
  t.down(2, 436, 216); assert.equal(read(true).accel, true); assert.equal(read(true).drift, false); assert.equal(read(false).drift, true);
  t.up(2); t.down(3, 378, 178); t.move(3, 378, 210); assert.deepEqual([read(false).item, read(false).aim], [true, -1]);
  t.up(3); const r = read(false); assert.deepEqual([r.item, r.aim], [false, -1]);
  t.down(4, 372, 242); assert.deepEqual([read(false).brake, read(false).accel], [true, false]);
  t.clear(); assert.equal(read(false).steer, 0);
});

test('nome e famiglia del pad: DualShock 4 riconosciuto in Chromium e Firefox, gli altri restano Xbox', () => {
  for (const [id, name, kind] of [
    ['Sony Interactive Entertainment Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)', 'DualShock 4', 'ps'],
    ['Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 05c4)', 'DualShock 4', 'ps'],
    ['054c-05c4-Wireless Controller', 'DualShock 4', 'ps'],
    ['DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'DualSense', 'ps'],
    ['8BitDo 8BitDo Ultimate 2C Wired Controller (STANDARD GAMEPAD Vendor: 2dc8 Product: 310a)', '8BitDo 8BitDo Ultim…', 'xbox'],
  ]) {
    pads[0] = { ...pad(), id };
    assert.equal(input.padKind, kind, id);
    if (kind === 'ps') assert.equal(input.padName(0), name, id); else assert.match(input.padName(0), /^8BitDo/);
  }
});

test('pausa: scendere lungo le voci non tocca i volumi, sinistra e destra sì', async () => {
  const { createPauseMenu } = await import('../../client/ui/pause.js'), { createChrome } = await import('../../client/ui/chrome.js');
  const ctx = new Proxy({}, { get: (o, k) => o[k] ?? (() => ({})), set: (o, k, v) => { o[k] = v; return true; } });
  globalThis.document.createElement = () => ({ getContext: () => ctx, width: 0, height: 0 });
  const app = { art: { text: () => 0, measure: () => 0 }, input, audio: { sfx() {} }, save: { options: { music: 0.7, sfx: 0.8 }, persist() {} }, applyOptions() {} };
  app.chrome = createChrome(app);
  const menu = createPauseMenu(app), tap = (code) => { press(code); poll(); const act = menu.update(0.2); menu.draw(ctx); fire('keyup', { code }); poll(); return act; };
  menu.show({ canRestart: true, players: 1 }); menu.draw(ctx);
  for (let i = 0; i < 5; i++) tap('ArrowDown');
  assert.deepEqual(app.save.options, { music: 0.7, sfx: 0.8 });
  tap('ArrowDown'); tap('ArrowDown'); tap('ArrowLeft'); assert.deepEqual(app.save.options, { music: 0.6, sfx: 0.8 });
  assert.equal(tap('Escape'), 'resume');
});

test('stanza LAN: al via si arriva con le sole direzioni, di lato e scendendo dalle regole', async () => {
  const ctx = new Proxy({}, { get: (o, k) => o[k] ?? (() => ({ data: new Uint8ClampedArray(4) })), set: (o, k, v) => { o[k] = v; return true; } });
  globalThis.document.createElement = () => ({ getContext: () => ctx, width: 0, height: 0 });
  globalThis.location = { hostname: '192.168.1.7', host: '192.168.1.7:4242', port: '4242' };
  const { createRoomView } = await import('../../client/net/ui-room.js'), { createChrome } = await import('../../client/ui/chrome.js');
  const art = { text: () => 0, measure: () => 0, portrait: () => ({}) }, audio = { sfx() {} };
  const view = createRoomView({ art, input, audio, chrome: createChrome({ art, input, audio }), act: {} });
  const base = { track: 'prato', cup: 'x', arena: 'x', cc: 100, fill: 4, skill: 'x', items: true, mirror: false };
  const { NET_MODES, NET_SKILLS, STAGE } = await import('../../shared/net/protocol.js'), { ARENAS, CUPS } = await import('../../shared/constants.js');
  for (const { id: mode } of NET_MODES) for (const fill of [0, 4]) {
    const room = { stage: STAGE.LOBBY, host: 1, members: [{ id: 1, name: 'Io', char: 'gatto', on: true, ping: 1 }], settings: { ...base, mode, fill, cup: CUPS[0].id, arena: ARENAS[0].id, skill: NET_SKILLS[0].id } };
    const go = (from, code) => { view.nav.sel = from; view.draw(ctx, room, 1, {}); press(code); poll(); view.update(0.02, room, 1); view.draw(ctx, room, 1, {}); fire('keyup', { code }); poll(); return view.nav.sel; };
    go('mode', 'KeyX');
    const last = mode === 'battaglia' ? (fill < 2 ? 'fill' : 'skill') : 'mirror';
    assert.equal(go('spect', 'ArrowRight'), 'start', `${mode}/${fill}: di lato`);
    assert.equal(go('start', 'ArrowLeft'), 'spect'); assert.equal(go(last, 'ArrowDown'), 'start', `${mode}/${fill}: scendendo`); assert.equal(go('start', 'ArrowUp'), last);
  }
});
