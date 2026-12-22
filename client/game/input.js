// Tastiera, gamepad, mouse e tocco. `poll()` una volta a fotogramma; poi `read` per la guida e `menu`/`pointer` per i menu.
import { SCREEN, NO_INPUT } from '/shared/constants.js';
import { clamp } from '/shared/math.js';
import { mergeKeys } from './keymap.js';
import { createTouch } from './touch.js';
import { readPad, drivePad, padLabel, padKind, PAD_BUTTONS } from './pad.js';
import { createSeats, KEYBOARDS, MAX_LOCAL } from './seats.js';

const REPEAT_FIRST = 380, REPEAT_NEXT = 95;
const DIRS = ['up', 'down', 'left', 'right'];
const MENU_KEYS = {
  k0: { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], ok: ['Space', 'KeyE'], back: ['KeyQ'] },
  k1: { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], ok: ['Enter', 'NumpadEnter', 'Period', 'Numpad0'], back: ['Backspace', 'Comma', 'NumpadDecimal'] },
  // Tasti di tutti: non appartengono a nessuno dei due giocatori alla tastiera.
  comuni: { back: ['Escape'], pause: ['Escape', 'KeyP'] },
};
const PAD_MENU = { ok: 'A', back: 'B', pause: 'START' };

const emptyMenu = () => ({ up: false, down: false, left: false, right: false, ok: false, back: false, pause: false });

export function createInput(canvas) {
  const down = new Set(), fresh = new Set();
  const held = {};                // ripetizione delle direzioni, per dispositivo
  const menus = {};               // fronti dei menu, per dispositivo
  const prevPad = [null, null, null, null];
  const touch = createTouch(), seats = createSeats();
  let keys = mergeKeys(null), seated = false;
  let lastPad = -1, padGone = false;   // ultimo gamepad usato, e se si è scollegato mentre era lui a guidare
  let freshNow = new Set(), device = 'keyboard', capture = null, touchGame = false;
  let rect = null, onGesture = () => {}, onBlur = () => {}, onHotkey = () => {}, onPad = () => {};
  const ptr = { x: -1, y: -1, down: false, pressed: false, released: false, moved: false, right: false, wheel: 0, type: 'mouse' };
  const next = { pressed: false, released: false, moved: false, right: false, wheel: 0 };

  const toLogical = (e) => {
    rect ||= canvas.getBoundingClientRect();
    return [((e.clientX - rect.left) * SCREEN.W) / rect.width, ((e.clientY - rect.top) * SCREEN.H) / rect.height];
  };
  const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '');

  addEventListener('keydown', (e) => {
    onGesture();
    if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!e.repeat) { device = 'keyboard'; padGone = false; }
    if (capture) { e.preventDefault(); const c = capture; capture = null; c(e.code); return; }
    if (!/^F\d+$/.test(e.code)) e.preventDefault();
    if (e.repeat) return;
    down.add(e.code); fresh.add(e.code);
    onHotkey(e.code);
  });
  addEventListener('keyup', (e) => { down.delete(e.code); });
  const release = () => { down.clear(); fresh.clear(); touch.clear(); ptr.down = false; onBlur(); };
  addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
  addEventListener('resize', () => { rect = null; });
  addEventListener('scroll', () => { rect = null; });

  addEventListener('pointerdown', (e) => {
    onGesture();
    if (typing(e)) return;
    const [x, y] = toLogical(e);
    device = e.pointerType === 'touch' ? 'touch' : 'mouse';
    ptr.type = device;
    if (device === 'touch') {
      e.preventDefault();
      touch.active = true;
      if (touchGame) touch.down(e.pointerId, x, y);
    }
    ptr.x = x; ptr.y = y; ptr.down = true; next.moved = true;
    if (e.button === 2) next.right = true;
    // Col tocco il «clic» vale al rilascio: solo lì il browser concede audio e schermo intero.
    else if (device === 'mouse') next.pressed = true;
    else { ptr.downX = x; ptr.downY = y; }
  }, { passive: false });
  addEventListener('pointermove', (e) => {
    const [x, y] = toLogical(e);
    if (e.pointerType === 'touch') { if (touchGame) touch.move(e.pointerId, x, y); }
    else if (Math.hypot(x - ptr.x, y - ptr.y) > 0.5) device = 'mouse';
    if (x !== ptr.x || y !== ptr.y) next.moved = true;
    ptr.x = x; ptr.y = y;
  });
  const up = (e) => {
    onGesture();
    if (e.pointerType === 'touch') {
      touch.up(e.pointerId);
      const [x, y] = toLogical(e);
      if (e.type === 'pointerup' && Math.hypot(x - ptr.downX, y - ptr.downY) < 14) next.pressed = true;
    }
    ptr.down = false; next.released = true;
  };
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
  addEventListener('contextmenu', (e) => { if (!typing(e)) e.preventDefault(); });
  addEventListener('wheel', (e) => { next.wheel += Math.sign(e.deltaY); }, { passive: true });
  // Safari su iOS ingrandisce col doppio tocco anche con touch-action: none.
  document.addEventListener('gesturestart', (e) => e.preventDefault());

  function rawPads() {
    try { return [...(navigator.getGamepads?.() || [])].slice(0, 4).map((p) => (p?.connected ? p : null)); } catch { return []; }
  }

  const keyHeld = (codes) => codes.some((c) => down.has(c) || freshNow.has(c));

  function keyInput(map, out) {
    const steer = (keyHeld(map.right) ? 1 : 0) - (keyHeld(map.left) ? 1 : 0);
    if (steer) out.steer = steer;
    out.accel ||= keyHeld(map.accel); out.brake ||= keyHeld(map.brake); out.drift ||= keyHeld(map.drift); out.look ||= keyHeld(map.look);
    const fwd = keyHeld(map.fwd), back = keyHeld(map.back);
    out.item ||= keyHeld(map.item) || fwd || back;
    if (fwd) out.aim = 1; else if (back) out.aim = -1;
  }

  // «Lancia avanti/indietro» tiene l'oggetto finché il tasto è premuto: la direzione va ricordata anche al rilascio.
  const aimMemory = Array.from({ length: MAX_LOCAL }, () => ({ aim: 0, t: 0 }));

  /** Direzioni con ripetizione: un fronte subito, poi a cadenza finché resta premuto. */
  function repeat(dev, state, m, now) {
    const h = (held[dev] ||= {});
    for (const d of DIRS) {
      if (!state[d]) h[d] = 0;
      else if (!h[d]) { m[d] = true; h[d] = now + REPEAT_FIRST; }
      else if (now >= h[d]) { m[d] = true; h[d] = now + REPEAT_NEXT; }
    }
  }

  function pollPads(now) {
    const pads = rawPads(), pressed = [];
    pads.forEach((p, i) => {
      const s = p && readPad(p), was = prevPad[i], m = menus[`p${i}`] = emptyMenu();
      prevPad[i] = s;
      if (!s) {
        if (was && i === lastPad && device === 'pad') padGone = true;
        delete held[`p${i}`];
        return;
      }
      const edge = (k) => s[k] && !was?.[k], far = (v) => !!v && Math.abs(v.x) + Math.abs(v.y) + Math.abs(v.ry) > 0.5;
      for (const [a, k] of Object.entries(PAD_MENU)) m[a] = edge(k);
      repeat(`p${i}`, { up: s.y < -0.55, down: s.y > 0.55, left: s.x < -0.55, right: s.x > 0.55 }, m, now);
      if (PAD_BUTTONS.some(edge)) pressed.push(i);
      if (!was) padGone = false;
      if (pressed.includes(i) || (far(s) && !far(was))) { device = 'pad'; lastPad = i; padGone = false; onPad(); }
    });
    seats.settle(pads, pressed);
  }

  function pollKeys(now) {
    for (const [dev, map] of Object.entries(MENU_KEYS)) {
      const m = menus[dev] = emptyMenu(), state = {};
      for (const [a, codes] of Object.entries(map)) {
        if (DIRS.includes(a)) state[a] = codes.some((c) => down.has(c) || fresh.has(c));
        else m[a] = codes.some((c) => fresh.has(c));
      }
      repeat(dev, state, m, now);
    }
  }

  const input = {
    touch,
    get device() { return device; },
    get keys() { return keys; },
    get padCount() { return rawPads().filter(Boolean).length; },
    padName(i) { return padLabel(rawPads()[i]?.id) || null; },
    /** Stato letto dell'ultimo gamepad usato, o del primo collegato: per lo schema dei comandi. */
    get padState() { const pads = rawPads(), p = pads[lastPad] || pads.find(Boolean); return p ? { ...readPad(p), name: padLabel(p.id) } : null; },
    /** Famiglia dell'ultimo gamepad usato: 'xbox' o 'ps'. */
    get padKind() { const pads = rawPads(); return padKind((pads[lastPad] || pads.find(Boolean))?.id); },

    /** Posti dei giocatori su questo schermo. Senza `seated` ogni dispositivo comanda il giocatore unico. */
    seats,
    get seated() { return seated; },
    set seated(on) { seated = !!on; },
    /** Dispositivi presenti: [{dev, menu, padId, name}]. */
    devices() {
      const pads = rawPads();
      return [...KEYBOARDS.map((dev) => ({ dev, menu: menus[dev] || emptyMenu(), padId: null, name: dev === 'k0' ? 'WASD' : 'Frecce' })),
        ...pads.map((p, i) => p && { dev: `p${i}`, menu: menus[`p${i}`] || emptyMenu(), padId: p.id, name: padLabel(p.id) || `Gamepad ${i + 1}` }).filter(Boolean)];
    },
    /** Giocatori rimasti senza il loro gamepad. */
    get missing() { return seated ? seats.list.map((s, n) => (s.missing ? n : -1)).filter((n) => n >= 0) : padGone ? [0] : []; },

    on({ gesture, blur, hotkey, pad }) { if (gesture) onGesture = gesture; if (blur) onBlur = blur; if (hotkey) onHotkey = hotkey; if (pad) onPad = pad; },
    configure(options) { keys = mergeKeys(options.keys); },
    /** Il prossimo tasto premuto va a `cb` invece che al gioco. */
    captureKey(cb) { capture = cb; },
    get capturing() { return !!capture; },
    cancelCapture() { capture = null; },
    setTouchGame(on) { touchGame = on; touch.clear(); },
    layoutChanged() { rect = null; },
    /** Azzera i comandi in sospeso. Una direzione ancora tenuta (la guida, quando si apre la pausa) non sposta il menu finché non la si ripreme. */
    flush() { for (const h of Object.values(held)) for (const d of DIRS) if (h[d]) h[d] = Infinity; fresh.clear(); freshNow = new Set(); for (const dev of Object.keys(menus)) menus[dev] = emptyMenu(); Object.assign(ptr, { pressed: false, released: false, right: false }); },

    poll(now = performance.now()) {
      pollPads(now);
      pollKeys(now);
      freshNow = new Set(fresh);
      fresh.clear();
      Object.assign(ptr, next);
      Object.assign(next, { pressed: false, released: false, moved: false, right: false, wheel: 0 });
      menus.tocco = { ...emptyMenu(), pause: touchGame && touch.takePause() };
    },

    /** Comandi di guida del giocatore `n`. `waiting`: conto alla rovescia in corso (conta per il tocco). */
    read(n = 0, { waiting = false } = {}) {
      const out = { ...NO_INPUT };
      if (!seated) {
        keyInput(keys[1], out); keyInput(keys[0], out);
        for (const p of rawPads()) if (p) drivePad(readPad(p), out);
      } else {
        const s = seats.list[n], i = s ? +s.dev[1] : 0, p = s?.dev[0] === 'p' && !s.missing && rawPads()[i];
        if (s?.dev[0] === 'k') keyInput(keys[i], out);
        if (p) drivePad(readPad(p), out);
      }
      const mem = aimMemory[n];
      if (out.item) { mem.aim = out.aim; mem.t = 4; }
      else if (mem.t > 0) { mem.t--; out.aim ||= mem.aim; }
      if (n === 0 && !seated && touch.active && device === 'touch') touch.apply(out, waiting);
      out.steer = clamp(out.steer, -1, 1);
      return out;
    },

    /** Fronti dei comandi di menu: di tutti, o del solo giocatore `n` al suo posto. */
    menu(n) {
      if (n !== undefined && seated) { const s = seats.list[n]; return (s && !s.missing && menus[s.dev]) || emptyMenu(); }
      const out = emptyMenu();
      for (const m of Object.values(menus)) for (const a of Object.keys(out)) out[a] ||= m[a];
      return out;
    },
    pointer() { return ptr; },
  };
  return input;
}
