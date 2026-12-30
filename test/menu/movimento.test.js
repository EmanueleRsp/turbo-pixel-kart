// Il telefono come volante, e il salvataggio che passa dalla pagina normale a quella sicura e ritorno.
import './loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { createMotion, leanOf } = await import('../../client/game/motion.js');
const { createTouch } = await import('../../client/game/touch.js');
const { createSave } = await import('../../client/game/save.js');
const { arrival, cross, lobbyLink, lobbyMark, remember, wantsSecure } = await import('../../client/game/crossing.js');

/** Una finestra con i sensori. `ask`: risposta al permesso, come su iPhone. */
function phone({ secure = true, angle = 90, ask = null } = {}) {
  const on = {}, E = ask ? { requestPermission: async () => ask() } : {};
  return {
    isSecureContext: secure, DeviceOrientationEvent: E, DeviceMotionEvent: E, screen: { orientation: { angle } }, on,
    addEventListener: (t, fn) => { (on[t] ||= new Set()).add(fn); }, removeEventListener: (t, fn) => on[t]?.delete(fn),
    fire(t, e = {}) { for (const fn of [...(on[t] || [])]) fn(e); },
    lean(beta, gamma = 0) { this.fire('deviceorientation', { beta, gamma }); },
    jolt(n) { this.fire('devicemotion', { acceleration: { x: 0, y: n, z: 0 } }); },
  };
}
const BOTH = { tilt: true, shake: true };

test('inclinare a destra sterza a destra, nei due versi in cui si tiene il telefono', () => {
  assert.ok(leanOf(20, 0, 90) > 19 && leanOf(-20, 0, 90) < -19); assert.ok(leanOf(20, 0, 270) < -19); assert.ok(leanOf(0, 20, 0) > 19);
  const win = phone(), m = createMotion(win, () => 0); m.want(BOTH);
  assert.equal(m.steer, 0); assert.equal(m.tilting, false);
  win.lean(2); assert.equal(m.steer, 0); win.lean(12); assert.ok(m.steer > 0.3 && m.steer < 0.6); win.lean(-60); assert.equal(m.steer, -1);
});

test('uno scossone preme il salto per un attimo, un tremolio no, e intanto lo sterzo resta dov\'era', () => {
  let t = 1000; const win = phone(), m = createMotion(win, () => t); m.want(BOTH); win.lean(10); const held = m.steer;
  win.jolt(5); assert.equal(m.hop, false);
  win.jolt(20); assert.equal(m.hop, true); win.lean(-40); assert.equal(m.steer, held);
  t += 150; assert.equal(m.hop, false); win.jolt(20); assert.equal(m.hop, false, 'lo stesso scossone non vale due volte');
  t += 400; win.lean(-40); assert.equal(m.steer, -1); win.jolt(20); assert.equal(m.hop, true);
  win.fire('devicemotion', { acceleration: null, accelerationIncludingGravity: { x: 0, y: 0, z: 9.8 } });
});

test('nel conto alla rovescia lo scossone non ingolfa il motore, e il pollice vince sull\'inclinazione', () => {
  const win = phone(), m = createMotion(win, () => 5000), touch = createTouch(m); touch.place(touchArea, { size: 'medi', ...BOTH }); win.lean(40); win.jolt(20);
  assert.deepEqual([true, false].map((w) => { const o = touch.apply({ steer: 0, aim: 0 }, w); return [!!o.accel, !!o.drift]; }), [[false, false], [true, true]]);
  assert.equal(touch.steer, 1); touch.down(1, 60, 190); assert.equal(touch.steer, 0); touch.move(1, 0, 190); assert.equal(touch.steer, -1);
});
const touchArea = { left: 0, top: 0, right: 480, bottom: 270, px: 1.44 };

test('spento, o su una pagina non sicura, non ascolta niente; senza letture lo dice', () => {
  let t = 0; const count = (w) => ['deviceorientation', 'devicemotion', 'touchend'].reduce((n, k) => n + (w.on[k]?.size || 0), 0);
  const plain = phone({ secure: false }), a = createMotion(plain, () => t); a.want(BOTH); assert.equal(a.can, false); assert.equal(count(plain), 0);
  const win = phone(), b = createMotion(win, () => t); b.want(BOTH); b.want(BOTH); assert.equal(count(win), 2); assert.equal(b.state, 'attesa');
  t = 2000; assert.equal(b.state, 'muto'); win.lean(5); assert.equal(b.state, 'va'); b.want({}); assert.equal(count(win), 0); assert.equal(b.steer, 0);
});

test('su iPhone il permesso si chiede toccando, e un no si vede', async () => {
  const wait = () => new Promise((ok) => setTimeout(ok, 5));
  for (const [answer, state] of [['granted', 'va'], ['denied', 'negato']]) {
    let asked = 0; const win = phone({ ask: () => { asked++; return answer; } }), m = createMotion(win, () => 0); m.want(BOTH); win.lean(20); assert.equal(m.steer, 0); assert.equal(asked, 0);
    win.fire('touchend'); await wait(); assert.equal(asked, 2); win.lean(20); assert.equal(m.state, state); win.fire('touchend'); await wait(); assert.equal(asked, 2);
  }
});

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) }; };
const race = (s) => s.update(s.active.code, (a) => ({ stats: { ...a.stats, races: a.stats.races + 1 } }));
const names = (s) => s.accounts.map((a) => a.name);

test('la prima volta passa tutto: account, tempi, opzioni', () => {
  const here = createSave(memory()); here.rename(here.active.code, 'Emma'); race(here); here.options.music = 0.2;
  here.addTime('prato', '150', { total: 5000, lap: 1600, char: here.profile.picks[0].char, body: 'classico' });
  const there = createSave(memory(), here.carry({ touch: { size: 'grandi', lefty: true, ...BOTH } }));
  assert.equal(there.active.code, here.active.code); assert.equal(there.active.stats.races, 1); assert.equal(there.options.music, 0.2); assert.equal(there.fresh, false);
  assert.deepEqual(there.options.touch, { size: 'grandi', lefty: true, ...BOTH }); assert.equal(there.record('prato', '150').total.ticks, 5000);
});

test('andando e tornando si tiene chi è andato avanti, e nessun progresso sparisce', () => {
  const A = memory(), B = memory(), a = () => createSave(A), b = () => createSave(B);
  let here = a(); here.rename(here.active.code, 'Emma'); createSave(B, here.carry());
  let there = b(); race(there); race(there);
  there = createSave(B, a().carry()); assert.equal(there.active.stats.races, 2); assert.deepEqual(names(there), ['Emma']);        // di qua niente di nuovo
  here = createSave(A, there.carry()); assert.equal(here.active.stats.races, 2); assert.deepEqual(names(here), ['Emma']);         // ritorno
  race(here); there = createSave(B, here.carry()); assert.equal(there.active.stats.races, 3); assert.deepEqual(names(there), ['Emma']);
  here = a(); race(here); race(here); race(there);                                                                                 // avanti da tutte e due le parti
  there = createSave(B, here.carry()); assert.deepEqual(there.accounts.map((x) => [x.name, x.stats.races]), [['Emma', 4], ['Emma 2', 5]]);
  assert.deepEqual(there.met.doubled, ['Emma']); assert.equal(there.active.name, 'Emma 2');
  there = createSave(B, a().carry()); assert.equal(there.accounts.length, 2, 'la stessa copia non arriva due volte');
});

test('se non c\'è posto lo dice e non tocca niente; un arrivo rovinato non fa danni', () => {
  const B = memory(), there = createSave(B); while (there.create({ name: `P${there.accounts.length}` })); const before = names(there);
  const here = createSave(memory()); here.rename(here.active.code, 'Emma');
  const after = createSave(B, here.carry()); assert.deepEqual(after.met.full, ['Emma']); assert.deepEqual(names(after), before);
  for (const bad of ['{', '{"v":9}', 'null']) assert.deepEqual(names(createSave(B, bad)), before);
});

test('i tempi si uniscono tenendo il migliore', () => {
  const B = memory(), t = (s, total, lap) => s.addTime('prato', '100', { total, lap, char: s.profile.picks[0].char, body: 'classico' });
  const there = createSave(B), here = createSave(memory()); t(there, 5000, 1700); t(here, 5200, 1600);
  const times = (s) => { const r = s.record('prato', '100'); return [r.total.ticks, r.lap.ticks]; }, text = here.carry();
  assert.deepEqual(times(createSave(B, text)), [5000, 1700], 'un link scritto da altri non cambia i tempi'); assert.deepEqual(times(createSave(B, text)), [5000, 1700], 'nemmeno la seconda volta');
  assert.deepEqual(times(createSave(B, text, true)), [5000, 1600]);
});

test('il link di una lobby: normale o con voce e movimento; dall\'avviso si torna alla stessa lobby', () => {
  const page = (hash) => { const w = { went: '', location: { protocol: 'http:', hostname: '192.168.1.20', port: '4243', pathname: '/', hash, assign: (to) => { w.went = to; } }, document: { cookie: '' }, sessionStorage: memory(), history: { state: null, replaceState: (_, __, p) => { w.location.hash = p.includes('#') ? p.slice(p.indexOf('#')) : ''; } } }; return w; };
  const pass = '0123456789abcdef';
  for (const link of [{ remote: null, pass: '', secure: false }, { remote: null, pass, secure: true }, { remote: { host: '192.168.1.9', port: 4242 }, pass, secure: true }, { remote: null, pass: '', secure: true }]) assert.deepEqual(lobbyLink(page(`#${lobbyMark(link)}`)), link);
  assert.equal(lobbyMark({ remote: null, pass: '', secure: true }), 'lobby+'); assert.equal(lobbyLink(page('#lobby++')), null);
  const w = page('#lobby+'), link = lobbyLink(w); assert.equal(w.location.hash, ''); cross('{}', true, { link }, w); assert.match(w.went, /^https:.*&lobby$/); assert.equal(w.location.hash, '#lobby', 'tornando indietro si entra dalla pagina normale, senza richiedere');
});

test('l\'indirizzo porta tutto, torna pulito, e da soli si passa una volta per scheda', () => {
  const jar = { cookie: '' }, tab = () => { const s = memory(); return s; };
  const win = (href, session) => { const u = new URL(href), w = { isSecureContext: u.protocol === 'https:', document: jar, sessionStorage: session, went: '', clean: '', location: { protocol: u.protocol, hostname: u.hostname, port: u.port, pathname: u.pathname, hash: u.hash, assign: (to) => { w.went = to; } }, history: { replaceState: (_, __, p) => { w.clean = p; } } }; return w; };
  const text = JSON.stringify({ nome: 'Zoë 🐸', pieno: 'x'.repeat(9000) }), one = tab(), plain = win('http://192.168.1.20:4243/', one);
  assert.equal(wantsSecure(plain), false); cross(text, true, {}, plain); assert.ok(plain.went.startsWith('https://192.168.1.20:4243/#porta='));
  const secure = win(plain.went, tab()); assert.deepEqual(arrival(secure), { text, own: true }); assert.equal(secure.clean, '/'); assert.deepEqual(arrival(win(plain.went, tab())), { text, own: false }, 'lo stesso indirizzo dato ad altri'); remember(true, secure);
  assert.equal(wantsSecure(win('http://192.168.1.20:4243/', one)), false, 'tornando indietro dall\'avviso si resta'); assert.equal(wantsSecure(win('http://192.168.1.20:4243/', tab())), true);
  assert.equal(wantsSecure(win('http://192.168.1.20:4242/', tab())), false, 'un\'altra porta è un altro gioco');
  for (const end of ['#porta=%%%', '']) assert.deepEqual(arrival(win(`http://192.168.1.20:4243/${end}`, tab())), { text: '', own: false });
});
