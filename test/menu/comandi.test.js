import { IO } from '../own.js';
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
const { assignKey } = await import('../../client/game/keymap.js');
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

test('dove i lanci diretti non valgono, lo stick destro e «lancia avanti» non premono il pulsante degli oggetti', () => {
  pads[0] = pad({ ry: -1 }); assert.deepEqual([input.read(0).item, input.read(0, { flick: false }).item], [true, false]);
  pads[0] = pad({ b: [4] }); assert.equal(input.read(0, { flick: false }).item, true);
  pads[0] = null; press('KeyC'); input.poll(0); assert.deepEqual([input.read(0).item, input.read(0, { flick: false }).item], [true, false]);
  press('KeyE'); input.poll(16); assert.equal(input.read(0, { flick: false }).item, true);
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
  const t = createTouch(), read = (w) => t.apply({ ...NO_INPUT }, w), at = (id) => { const b = t.spots.buttons.find((o) => o.id === id); return [b.x, b.y]; };
  assert.equal(read(false).accel, true); assert.equal(read(true).accel, false);
  t.down(1, 60, 190); t.move(1, 60 + t.spots.steer.r * 0.55, 190); assert.ok(Math.abs(read(false).steer - 0.5) < 0.01); t.move(1, 200, 190); assert.equal(read(false).steer, 1);
  t.move(1, 180, 190); assert.ok(read(false).steer < 0.5, 'il centro segue il dito');
  t.down(2, ...at('drift')); assert.equal(read(true).accel, true); assert.equal(read(true).drift, false); assert.equal(read(false).drift, true);
  t.up(2); t.down(3, ...at('item')); t.move(3, at('item')[0], at('item')[1] + 32); assert.deepEqual([read(false).item, read(false).aim], [true, -1]);
  t.up(3); const r = read(false); assert.deepEqual([r.item, r.aim], [false, -1]);
  t.down(4, ...at('brake')); assert.deepEqual([read(false).brake, read(false).accel], [true, false]);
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
  for (let i = 0; i < 6; i++) tap('ArrowDown');     // tutto il giro: Riprendi, Ricomincia, Come si gioca, i due volumi, Esci
  assert.deepEqual(app.save.options, { music: 0.7, sfx: 0.8 });
  for (let i = 0; i < 3; i++) tap('ArrowDown'); tap('ArrowLeft'); assert.deepEqual(app.save.options, { music: 0.6, sfx: 0.8 });
  assert.equal(tap('Escape'), 'resume');
});

test('pausa col telefono, in gara e nell\'Avventura: «Comandi del telefono» apre il pannello, e Indietro riporta alla pausa', async () => {
  const { createPauseMenu } = await import('../../client/ui/pause.js'), { createLandMenu } = await import('../../client/ui/land-menu.js'), { createChrome } = await import('../../client/ui/chrome.js');
  const ctx = new Proxy({}, { get: (o, k) => o[k] ?? (() => ({})), set: (o, k, v) => { o[k] = v; return true; } });
  globalThis.document.createElement = () => ({ getContext: () => ctx, width: 0, height: 0 });
  const seen = {}, art = { text: (c, label, x, y) => { seen[label] = [x, y]; return 0; }, measure: () => 0 };
  const app = { art, input, audio: { sfx() {} }, touch: { draw() {} }, save: { options: { music: 0.7, sfx: 0.8, touch: { size: 'medi', lefty: false } }, persist() {} }, applyOptions() {} };
  app.chrome = createChrome(app);
  for (const [make, open] of [[createPauseMenu, { canRestart: true, players: 1 }], [createLandMenu, { guide: { cc: 100 }, land: 'valle' }]]) {
    app.save.options.touch = { size: 'medi', lefty: false };
    const menu = make(app), step = () => { poll(); const act = menu.update(0.2); for (const k of Object.keys(seen)) delete seen[k]; menu.draw(ctx); return act; };
    const finger = (label) => { const [x, y] = seen[label], e = { pointerType: 'touch', pointerId: 1, clientX: x * 2, clientY: (y + 4) * 2 }; fire('pointerdown', e); step(); fire('pointerup', { ...e, type: 'pointerup' }); return step(); };
    fire('pointerdown', { pointerType: 'touch', pointerId: 1, clientX: 2, clientY: 2 }); fire('pointercancel', { pointerType: 'touch', pointerId: 1, clientX: 2, clientY: 2 }); poll();
    menu.show(open); step(); step();
    assert.equal(finger('Comandi del telefono'), null); assert.ok(seen.Grandezza && !seen.Riprendi, 'il pannello prende il posto della pausa');
    finger('Grandezza'); assert.equal(app.save.options.touch.size, 'grandi');
    finger('Fatto'); assert.ok(seen.Riprendi, 'Fatto riporta alla pausa'); step();     // il riquadro finisce di scendere
    finger('Comandi del telefono'); assert.ok(seen.Grandezza); input.back(); assert.equal(step(), null); assert.ok(seen.Riprendi, 'e anche Indietro');
    input.back(); const act = step(); assert.equal(act?.type ?? act, 'resume');
  }
});

test('lobby: al via si arriva con le sole direzioni, di lato e scendendo dalle regole', async () => {
  const ctx = new Proxy({}, { get: (o, k) => o[k] ?? (() => ({ data: new Uint8ClampedArray(4) })), set: (o, k, v) => { o[k] = v; return true; } });
  globalThis.document.createElement = () => ({ getContext: () => ctx, width: 0, height: 0 });
  globalThis.location = { hostname: '192.168.1.7', host: '192.168.1.7:4242', port: '4242' };
  const { createRoomView } = await import('../../client/net/ui-room.js'), { createChrome } = await import('../../client/ui/chrome.js');
  const art = { text: () => 0, measure: () => 0, portrait: () => ({}) }, audio = { sfx() {} };
  const view = createRoomView({ art, input, audio, chrome: createChrome({ art, input, audio }), act: {}, net: { lan: { people: [], lobbies: [], invites: [] } } });
  const base = { track: 'prato', cup: 'x', arena: 'x', cc: 100, fill: 4, skill: 'x', items: true, mirror: false, lend: true };
  const { NET_MODES, NET_SKILLS, STAGE } = await import('../../shared/net/protocol.js'), { ARENAS, CUPS, KARTS } = await import('../../shared/constants.js');
  for (const { id: mode } of NET_MODES) for (const fill of [0, 4]) {
    const room = { stage: STAGE.LOBBY, host: 1, members: [{ id: 1, name: 'Io', char: IO, on: true, ping: 1 }], settings: { ...base, mode, fill, cup: CUPS[0].id, arena: ARENAS[0].id, skill: NET_SKILLS[0].id }, access: 'aperta', invited: [] };
    const go = (from, code) => { view.nav.sel = from; view.draw(ctx, room, 1, {}); press(code); poll(); view.update(0.02, room, 1); view.draw(ctx, room, 1, {}); fire('keyup', { code }); poll(); return view.nav.sel; };
    go('start', 'KeyX');
    const last = 'voice';
    assert.equal(go('start', 'ArrowLeft'), 'race', `${mode}/${fill}: di lato`); assert.equal(go('race', 'ArrowRight'), 'start');
    if (mode === 'squadre') assert.equal(go('profile', 'ArrowRight'), 'team', 'a squadre c\'è un pulsante in più');
    assert.equal(go(mode === 'squadre' ? 'team' : 'profile', 'ArrowRight'), 'spect');
    assert.equal(go('m:1', 'ArrowRight'), 'invite'); assert.equal(go('invite', 'ArrowRight'), 'm:1', 'di lato si resta sulla fila');
    // La pagina delle regole: dall'ultima si scende su «Fatto», e da lì si torna in stanza col via sotto le dita.
    assert.equal(go('race', 'Enter'), 'mode'); assert.equal(go(last, 'ArrowDown'), 'done', `${mode}/${fill}: scendendo`); assert.equal(go('done', 'ArrowUp'), last); assert.equal(go('done', 'Enter'), 'start');
    assert.equal(go('invite', 'Enter'), 'copy'); assert.equal(go('copy', 'ArrowDown'), 'done'); assert.equal(go('done', 'Escape'), 'invite');
  }
});

test('lobby: se una richiesta scade o cambia mentre si preme, il tasto non fa partire la gara né accetta un altro', async () => {
  const ctx = new Proxy({}, { get: (o, k) => o[k] ?? (() => ({ data: new Uint8ClampedArray(4) })), set: (o, k, v) => { o[k] = v; return true; } });
  globalThis.document.createElement = () => ({ getContext: () => ctx, width: 0, height: 0 });
  const { createRoomView } = await import('../../client/net/ui-room.js'), { createChrome } = await import('../../client/ui/chrome.js'), { DEFAULT_SETTINGS, STAGE } = await import('../../shared/net/protocol.js');
  const art = { text: () => 0, measure: () => 0, portrait: () => ({}) }, audio = { sfx() {} }, did = [], act = { start: () => did.push('via'), answer: (id, yes) => did.push([id, yes]) };
  const view = createRoomView({ art, input, audio, chrome: createChrome({ art, input, audio }), act, net: { lan: { people: [], lobbies: [], invites: [] } } });
  const room = { stage: STAGE.LOBBY, host: 1, access: 'richiesta', invited: [], members: [{ id: 1, name: 'Io', char: IO, on: true, ping: 1 }], settings: { ...DEFAULT_SETTINGS } }, ask = (id) => ({ id, name: `N${id}`, char: IO, left: 60 });
  const step = (dt = 0.02) => { poll(); view.update(dt, room, 1); view.draw(ctx, room, 1, {}); }, ok = () => { press('Enter'); step(); fire('keyup', { code: 'Enter' }); step(); };
  step(); view.desk({ asks: [ask(7)], link: '' }); step(); step(0.6); view.nav.sel = 'ask:yes'; step();
  view.desk({ asks: [], link: '' }); ok(); assert.deepEqual(did, [], 'scaduta: non parte'); step(0.6); ok(); assert.deepEqual(did, ['via'], 'poi il via risponde'); did.length = 0;
  view.desk({ asks: [ask(8), ask(9)], link: '' }); step(); step(0.6); view.nav.sel = 'ask:yes'; step(); view.desk({ asks: [ask(9)], link: '' }); ok(); assert.deepEqual(did, [], 'non è quella che si stava accettando'); step(0.6); ok(); assert.deepEqual(did, [[9, true]]);
});

test('lobby: tornando dalla gara i pulsanti rispondono subito, anche se prima del via era arrivata una richiesta', async () => {
  const ctx = new Proxy({}, { get: (o, k) => o[k] ?? (() => ({ data: new Uint8ClampedArray(4) })), set: (o, k, v) => { o[k] = v; return true; } });
  globalThis.document.createElement = () => ({ getContext: () => ctx, width: 0, height: 0 });
  const { createRoomView } = await import('../../client/net/ui-room.js'), { createChrome } = await import('../../client/ui/chrome.js'), { DEFAULT_SETTINGS, STAGE } = await import('../../shared/net/protocol.js');
  const art = { text: () => 0, measure: () => 0, portrait: () => ({}) }, audio = { sfx() {} }, did = [], act = { start: () => did.push('via') };
  const view = createRoomView({ art, input, audio, chrome: createChrome({ art, input, audio }), act, net: { lan: { people: [], lobbies: [], invites: [] } } });
  const room = { stage: STAGE.LOBBY, host: 1, access: 'richiesta', invited: [], members: [{ id: 1, name: 'Io', char: IO, on: true, ping: 1 }], settings: { ...DEFAULT_SETTINGS } };
  const step = (dt = 0.02) => { poll(); view.update(dt, room, 1); view.draw(ctx, room, 1, {}); }, ok = (id) => { view.nav.sel = id; press('Enter'); step(); fire('keyup', { code: 'Enter' }); step(); return view.nav.sel; };
  // Dieci minuti in lobby, poi una richiesta: da qui la schermata ignora le conferme per mezzo secondo.
  step(600); view.desk({ asks: [{ id: 7, name: 'N7', char: IO, left: 60 }], link: '' }); step(); view.desk({ asks: [], link: '' }); step();
  view.enter(); step(); step(0.6);
  assert.equal(ok('invite'), 'copy', 'Invita si apre'); assert.equal(ok('done'), 'invite'); assert.equal(ok('race'), 'mode', 'le regole si aprono'); ok('done');
  ok('start'); assert.deepEqual(did, ['via']);
});

test('vibrazione: solo sul pad di chi gioca, spenta dalle opzioni, e tace dove non c\'è', () => {
  const felt = [], motor = (n) => ({ playEffect: (kind, o) => { felt.push([n, kind, o.duration, o.strongMagnitude]); return Promise.reject(new Error('negato')); } });
  pads[0] = pad({ id: 'uno' }); pads[1] = { ...pad({ id: 'due' }), vibrationActuator: motor(1) }; poll();
  seat('k0', 'p1', 'p0');
  assert.equal(input.rumble(0, { strong: 1, ms: 90 }), false, 'chi usa la tastiera non sente nulla'); assert.equal(input.rumble(2, { strong: 1 }), false, 'pad senza motori');
  assert.equal(input.rumble(1, { strong: 0.8, weak: 0.2, ms: 90 }), true); assert.deepEqual(felt, [[1, 'dual-rumble', 90, 0.8]]);
  input.configure({ rumble: false }); assert.equal(input.rumble(1, { strong: 1 }), false); assert.equal(felt.length, 1);
  input.configure({ rumble: true }); pads[1] = { ...pad({ id: 'due' }), hapticActuators: [{ pulse: (v, ms) => { felt.push(['uno solo', v, ms]); } }] };
  assert.equal(input.rumble(1, { strong: 0.5, ms: 60 }), true); assert.deepEqual(felt[1], ['uno solo', 0.5, 60]);
});

/** Un'altra finestra del gioco, coi suoi ascoltatori. */
function otherWindow() {
  const l = {}, own = [null, null, null, null], win = { closed: false, focus: true, l, own, addEventListener: (t, f) => { l[t] = f; }, removeEventListener: (t) => { delete l[t]; }, navigator: { getGamepads: () => own } };
  win.document = { hasFocus: () => win.focus, addEventListener() {}, removeEventListener() {} };
  return { win, detach: input.attach(win, canvas), press: (code) => l.keydown({ code, target: null, preventDefault() {} }) };
}

test('più finestre: un tasto ancora giù in quella che si chiude non guida da solo', () => {
  const { win, detach, press: there } = otherWindow(); seat('k0', 'k1');
  there('ArrowUp'); assert.equal(input.read(1).accel, true); detach(); poll(); poll(); assert.equal(input.read(1).accel, false); assert.deepEqual(Object.keys(win.l), []);
});

test('più finestre: il gamepad scollegato si nota, e il suo ultimo comando non resta premuto', () => {
  const { win } = otherWindow(); pads[0] = pad({ x: 1, b: [0] }); seat('p0', 'k1'); poll(); assert.equal(input.menu().right, true); assert.equal(input.menu().ok, true);
  pads[0] = null; for (let i = 0; i < 3; i++) { poll(); assert.deepEqual([input.menu().right, input.menu().ok], [false, false]); } assert.deepEqual(input.missing, [0]);
  win.own[0] = pad(); poll(); assert.deepEqual(input.missing, [], 'visto solo dall\'altra finestra, vale lo stesso');
});

test('più finestre: chiusa quella che vedeva il gamepad, i suoi comandi si lasciano anche se il browser non dà più nessun posto', () => {
  const { win, detach } = otherWindow(); pads[0] = win.own[0] = pad({ x: 1, b: [0] }); seat('p0', 'k1'); pads[0] = null; poll(); assert.equal(input.menu().right, true);
  detach(); const { getGamepads } = navigator; navigator.getGamepads = () => []; for (let i = 0; i < 3; i++) { poll(); assert.deepEqual([input.menu().right, input.menu().ok], [false, false]); } assert.deepEqual(input.missing, [0]); navigator.getGamepads = getGamepads;
});

test('più finestre: il fuoco che passa dall\'una all\'altra non è perso, quello che esce sì', async () => {
  let lost = 0; const { win } = otherWindow(), wait = () => new Promise((r) => setTimeout(r, 200)); document.hasFocus = () => false; globalThis.document.hidden = false; input.on({ blur: () => lost++ });
  press('KeyW'); fire('blur'); await wait(); assert.equal(lost, 0); assert.equal(input.read(0).accel, false, 'il rilascio potrebbe non arrivare'); win.focus = false; win.l.blur(); await wait(); assert.equal(lost, 1); delete document.hasFocus;
});

test('il tasto da mostrare: la metà con cui si guida, e mai una senza tasti', () => {
  input.setTouchGame(true); press('ArrowUp'); assert.equal(input.keyHalf('accel'), 1); assert.equal(input.keyHalf('drift'), 0);
  input.setTouchGame(false); press('KeyW'); press('KeyA'); assert.equal(input.keyHalf('accel'), 1, 'nei menu e in pausa si sceglie, non si guida'); assert.equal(input.keyHalf('left'), 0);
  // Spazio e E passati alle frecce: la metà WASD resta senza.
  input.configure({ keys: assignKey(assignKey(null, 1, 'drift', 'Space'), 1, 'item', 'KeyE') });
  assert.equal(input.keyHalf('drift'), 1); assert.equal(input.keyHalf('look'), 0);
  input.configure({ keys: assignKey(null, 0, 'accel', 'ArrowUp') }); input.forgetHalves(); assert.equal(input.keyHalf('accel'), 0);
});

test('il gesto Indietro vale come Esc, una volta sola', () => {
  input.poll(0); input.back(); assert.equal(input.menu().back, false, 'dal prossimo fotogramma'); input.poll(16);
  assert.deepEqual([input.menu().back, input.menu().pause, input.menu().back], [true, true, true], 'lo leggono tutti quelli che chiedono'); input.poll(32); assert.equal(input.menu().back, false);
});
