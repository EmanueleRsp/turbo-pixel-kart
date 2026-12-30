// Più schermi in locale: chi va dove, quali finestre si aprono e quando, che cosa succede se il browser dice di no.
import test from 'node:test';
import assert from 'node:assert/strict';
import './loader.mjs';
const { areasOn, areasFor } = await import('../../client/ui/split.js');
const { createScreens } = await import('../../client/game/screens.js');

const tick = () => new Promise((r) => setImmediate(r));
/** Una finestra finta: `live` dice se un tasto è appena stato premuto lì, e aprire o ingrandire lo consuma come nel browser. */
function fakeWin({ monitors = 2, permission = 'granted', blocked = false } = {}) {
  const on = {}, opened = [], screens = Array.from({ length: monitors }, (_, i) => ({ availLeft: i * 1920, availTop: 0, availWidth: 1920, availHeight: 1080 }));
  const make = () => {
    const l = {}, activation = { isActive: true };
    const w = { closed: false, navigator: { userActivation: activation }, l, activation, full: null, close() { w.closed = true; }, addEventListener: (t, f) => { l[t] = f; }, postMessage: (m, o) => { assert.equal(o.delegate, 'fullscreen'); w.riempi(); }, apri: (...a) => host.open(...a), ingrandisci: (o) => o.riempi() };
    const changed = () => l.fullscreenchange?.();
    w.document = { hidden: false, get fullscreenElement() { return w.full && {}; }, addEventListener: w.addEventListener, async exitFullscreen() { w.full = null; changed(); }, documentElement: { requestFullscreen: async (o) => { if (w.refuses) throw new Error('no'); w.full = o.screen ?? 'qui'; changed(); } } };
    return w;
  };
  const host = {
    ...make(), screen: { isExtended: monitors > 1 }, location: { origin: 'http://gioco' }, addEventListener: (t, f) => { on[t] = f; }, on, opened, screens, asked: 0,
    open(url, name, features) { if (blocked) return null; const w = make(); w.features = features; opened.push(w); return w; },
    async getScreenDetails() { host.asked++; if ((host.permission ?? permission) !== 'granted') throw new Error('negato'); host.details = { screens, currentScreen: screens[0], addEventListener: (t, f) => { on[t] = f; } }; return host.details; },
  };
  return host;
}
function setup(options) {
  const host = fakeWin(options), said = [], closed = [];
  const s = createScreens({ host, say: (t) => said.push(t), mount: (w) => ({ ctx: { w }, close: () => closed.push(w) }) });
  return { host, s, said, closed, load: (i = host.opened.length - 1) => host.tpkSchermo(host.opened[i]) };
}

test('i giocatori si dividono tra gli schermi, i primi ne prendono uno in più', () => {
  const where = (n, s) => areasOn(n, s).map((a) => a.screen);
  assert.deepEqual([where(2, 1), where(2, 2), where(2, 4)], [[0, 0], [0, 1], [0, 1]]);
  assert.deepEqual([where(3, 2), where(3, 3), where(4, 2), where(4, 3), where(4, 4)], [[0, 0, 1], [0, 1, 2], [0, 0, 1, 1], [0, 0, 1, 2], [0, 1, 2, 3]]);
  for (let n = 1; n <= 4; n++) assert.deepEqual(areasOn(n, 1), areasFor(n).map((a) => ({ ...a, screen: 0 })), 'con uno schermo non cambia nulla');
  for (const a of areasOn(3, 3)) assert.deepEqual([a.w, a.h], [480, 270]);
});

test('una finestra sull\'altro schermo, poi al tasto dopo lo riempie', async () => {
  const { host, s, load } = setup();
  assert.equal(host.asked, 0, 'il permesso si chiede solo accendendo');
  s.set(true); await tick(); assert.equal(host.asked, 1); assert.equal(host.opened.length, 1); assert.match(host.opened[0].features, /left=2400/); assert.equal(s.count, 1, 'finché non è pronta non ci gioca nessuno');
  load(); assert.equal(s.count, 2); assert.equal(s.hint(s.list[0]), 'tasto');
  assert.equal(s.gesture(host), false, 'il tasto vale anche nel gioco'); await tick(); assert.equal(host.opened[0].full, host.screens[1]); assert.equal(s.hint(s.list[0]), '');
  s.need(4); s.gesture(host); assert.equal(host.opened.length, 1, 'non più finestre che schermi');
  s.set(false); assert.ok(host.opened[0].closed); assert.equal(s.count, 1);
});

test('tre schermi: la terza finestra solo se serve, anche da un tasto premuto nella seconda', async () => {
  const { host, s, load } = setup({ monitors: 3 });
  s.set(true); await tick(); load(); s.gesture(host.opened[0]); await tick(); s.gesture(host); assert.equal(host.opened.length, 1);
  s.need(3); s.gesture(host.opened[0]); assert.equal(host.opened.length, 2); load(); s.gesture(host.opened[0]); await tick(); assert.equal(host.opened[1].full, host.screens[2]); assert.equal(s.count, 3);
});

test('senza permesso, o dove il browser non sa degli schermi, la finestra si trascina', async () => {
  for (const none of [false, true]) {
    const { host, s, load } = setup({ permission: 'denied' });
    if (none) { delete host.getScreenDetails; host.screen.isExtended = undefined; }
    assert.equal(s.possible, true); s.set(true); await tick(); load(); assert.equal(s.hint(s.list[0]), 'trascina');
    s.gesture(host); await tick(); assert.equal(host.opened[0].full, null, 'da qui non si ingrandisce: non si sa se è già stata spostata');
    assert.equal(s.gesture(host.opened[0]), true, 'quel tasto serve solo a ingrandire'); await tick(); assert.equal(host.opened[0].full, 'qui'); assert.equal(s.gesture(host.opened[0]), false);
  }
});

test('un solo schermo o un telefono: non si offre', () => {
  assert.equal(setup({ monitors: 1 }).s.possible, false);
  const phone = setup(); phone.host.matchMedia = () => ({ matches: true }); assert.equal(phone.s.possible, false);
});

test('senza un gesto si aspetta il prossimo; bloccata, lo si dice e si resta su uno', async () => {
  const a = setup(); a.host.activation.isActive = false; assert.equal(a.s.set(true), false); await tick(); assert.equal(a.host.opened.length + a.host.asked, 0);
  a.host.activation.isActive = true; a.s.gesture(a.host); await tick(); assert.equal(a.host.opened.length, 1);
  const b = setup({ blocked: true }); b.s.set(true); await tick(); assert.equal(b.s.on, false); assert.match(b.said[0], /bloccato/); assert.equal(b.s.count, 1);
});

test('chiusa, nascosta, ricaricata: si gioca sempre su ciò che si vede', async () => {
  const { host, s, load, said, closed } = setup();
  s.set(true); await tick(); load(); const [w] = host.opened;
  w.document.hidden = true; assert.equal(s.count, 1); w.document.hidden = false; assert.equal(s.count, 2);
  w.l.pagehide(); assert.equal(s.count, 1); s.update(); assert.equal(said.length, 0, 'forse si sta solo ricaricando'); load(); s.update(); assert.equal(s.count, 1, 'anche se è tornata subito, la gara deve accorgersene'); s.update(); assert.equal(s.count, 2);
  w.closed = true; s.update(); assert.equal(s.count, 1); assert.equal(s.on, false); assert.match(said[0], /si è chiuso/); assert.ok(closed.includes(w), 'i suoi tasti non si ascoltano più');
  s.set(true); await tick(); load(); host.on.pagehide(); assert.ok(host.opened[1].closed, 'chi chiude il gioco chiude anche le altre');
});

test('se lo schermo intero viene rifiutato resta scritto che cosa fare', async () => {
  const { host, s, load } = setup(); s.set(true); await tick(); load(); const [w] = host.opened; w.refuses = true;
  s.gesture(host); await tick(); assert.equal(s.hint(s.list[0]), 'tasto'); w.refuses = false; s.gesture(w); await tick(); assert.equal(s.hint(s.list[0]), '');
});

test('uscita dallo schermo intero, la finestra lo riempie di nuovo; con F si sposta a mano', async () => {
  const { host, s, load } = setup(); s.set(true); await tick(); load(); const [w] = host.opened, [kid] = s.list;
  s.gesture(host); await tick(); await w.document.exitFullscreen(); assert.equal(s.hint(kid), 'tasto', 'con Esc ne esce il browser da solo');
  s.gesture(host); await tick(); assert.equal(w.full, host.screens[1]); assert.equal(s.hint(kid), '');
  await s.flip(kid); assert.equal(w.full, null); assert.equal(s.hint(kid), 'trascina'); s.gesture(host); await tick(); assert.equal(w.full, null, 'la sta spostando: da qui non si tocca');
  await s.flip(kid); assert.equal(w.full, 'qui', 'vale lo schermo su cui è finita');
});

test('F nella principale è per lei, non per l\'altra finestra', async () => {
  const { host, s, load } = setup(); s.set(true); await tick(); load();
  assert.equal(s.gesture(host, 'KeyF'), false); await tick(); assert.equal(host.opened[0].full, null); s.gesture(host, 'KeyZ'); await tick(); assert.equal(host.opened[0].full, host.screens[1]);
});

test('uno schermo scollegato si porta via la sua finestra, le altre restano; ricollegato, torna', async () => {
  const { host, s, load, said } = setup({ monitors: 3 }), [, gone, stays] = host.screens;
  s.need(3); s.set(true); await tick(); load(); s.gesture(host); await tick(); s.gesture(host); load(); s.gesture(host); await tick(); assert.equal(s.count, 3);
  host.screens.splice(1, 1); host.on.screenschange(); assert.deepEqual(host.opened.map((w) => w.closed), [true, false]); assert.equal(host.opened[1].full, stays); assert.equal(s.count, 2); assert.match(said[0], /scollegato/);
  host.screens.splice(1, 0, gone); host.on.screenschange(); s.gesture(host); load(); s.gesture(host); await tick(); assert.equal(host.opened[2].full, gone); assert.equal(s.count, 3);
});

test('scollegato lo schermo principale, resta la finestra che sta sull\'altro; una spostata a mano conta dove sta davvero', async () => {
  const three = async () => { const a = setup({ monitors: 3 }); a.s.need(3); a.s.set(true); await tick(); a.load(); a.s.gesture(a.host); await tick(); a.s.gesture(a.host); a.load(); a.s.gesture(a.host); await tick(); assert.equal(a.s.count, 3); return a; };
  const a = await three(), [, second] = a.host.screens; a.host.details.currentScreen = second; a.host.screens.splice(0, 1); a.host.on.screenschange();
  assert.deepEqual(a.host.opened.map((w) => w.closed), [true, false], 'la principale è finita sul secondo schermo');
  const b = await three(), [, s2, s3] = b.host.screens, [w2, w3] = b.host.opened;
  for (const [w, to] of [[w2, s3], [w3, s2]]) { await b.s.flip(b.s.kid(w)); w.screen = to; await b.s.flip(b.s.kid(w)); }
  b.s.update(); b.host.screens.splice(1, 1); b.host.on.screenschange(); assert.deepEqual([w2.closed, w3.closed], [false, true]);
});

test('se lo schermo intero viene rifiutato a una finestra spostata, dal tasto dopo si comanda di nuovo il gioco', async () => {
  const { host, s, load } = setup({ permission: 'denied' }); s.set(true); await tick(); load(); const [w] = host.opened; w.refuses = true;
  assert.equal(s.gesture(w), true); await tick(); assert.equal(s.gesture(w), false); await tick(); w.refuses = false; s.gesture(w); await tick(); assert.equal(w.full, 'qui');
});

test('un permesso prima negato e poi dato vale alla riaccensione, anche se l\'ultimo tasto era di una finestra chiusa', async () => {
  const { host, s, load } = setup({ permission: 'denied' }); s.set(true); await tick(); load(); s.gesture(host.opened[0]); await tick(); host.opened[0].closed = true; host.opened[0].apri = undefined; s.update(); assert.equal(s.on, false);
  host.permission = 'granted'; s.set(true); await tick(); assert.equal(host.asked, 2); assert.equal(host.opened.length, 2); load(); assert.equal(s.hint(s.list[0]), 'tasto');
});
