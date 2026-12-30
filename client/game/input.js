// Tastiera, gamepad, mouse e tocco. `poll()` una volta a fotogramma; poi `read` per la guida e `menu`/`pointer` per i menu.
import { SCREEN, NO_INPUT } from '/shared/constants.js';
import { clamp } from '/shared/math.js';
import { mergeKeys, fixReserved } from './keymap.js';
import { createTouch } from './touch.js';
import { readPad, drivePad, padLabel, padKind, shake, PAD_BUTTONS } from './pad.js';
import { createSeats, KEYBOARDS, MAX_LOCAL } from './seats.js';

const REPEAT_FIRST = 380, REPEAT_NEXT = 95;
const DIRS = ['up', 'down', 'left', 'right'];
const MENU_KEYS = {
  k0: { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], ok: ['Space', 'KeyE'], back: ['KeyQ'] },
  k1: { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], ok: ['Enter', 'NumpadEnter', 'Period', 'Numpad0'], back: ['Backspace', 'Comma', 'NumpadDecimal'] },
  // Tasti di tutti: non appartengono a nessuno dei due giocatori alla tastiera.
  comuni: { back: ['Escape'], pause: ['Escape', 'KeyP'], help: ['KeyH', '?'], quick: ['KeyO'] },
};
const PAD_MENU = { ok: 'A', back: 'B', pause: 'START', help: 'Y', quick: 'X' };

/** Il telefono ha un motore solo e niente forza: i colpi più deboli diventano più corti. Dove non c'è, o il browser non vuole, non succede nulla. */
function buzz(strong, weak, ms) {
  try { return !!navigator.vibrate?.(Math.round(Math.max(12, Math.min(160, ms * Math.max(strong, weak * 0.6))))); } catch { return false; }
}

const emptyMenu = () => ({ up: false, down: false, left: false, right: false, ok: false, back: false, pause: false, help: false, quick: false });

export function createInput(canvas) {
  const down = new Set(), fresh = new Set();
  const held = {};                // ripetizione delle direzioni, per dispositivo
  const menus = {};               // fronti dei menu, per dispositivo
  const prevPad = [null, null, null, null];
  const touch = createTouch(), seats = createSeats();
  let keys = mergeKeys(null), seated = false, rumbles = true;
  let lastPad = -1, padGone = false;   // ultimo gamepad usato, e se si è scollegato mentre era lui a guidare
  let freshNow = new Set(), device = 'keyboard', capture = null, touchGame = false;
  const halves = {};              // per azione, quale metà della tastiera l'ha comandata per ultima
  let onGesture = () => {}, onBlur = () => {}, onHotkey = () => {}, onPad = () => {}, onMic = () => {};
  const ptr = { x: -1, y: -1, down: false, pressed: false, released: false, moved: false, right: false, wheel: 0, type: 'mouse', touchDown: false };
  const next = { pressed: false, released: false, moved: false, right: false, wheel: 0, touchDown: false };
  let goBack = false;             // il gesto Indietro del telefono, fino alla prossima lettura

  const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '');
  const wins = [];                // finestre del gioco: la principale e, con più schermi, le altre

  const release = () => { down.clear(); fresh.clear(); touch.clear(); ptr.down = false; onBlur(); };
  const focused = () => wins.some((w) => { try { return !w.win.closed && w.win.document.hasFocus(); } catch { return false; } });
  /** Con più finestre il fuoco può essere passato a un'altra delle nostre, e lo si sa solo un attimo dopo. I tasti si lasciano comunque: il rilascio potrebbe non arrivare. */
  function blurred() {
    if (wins.length < 2) { release(); return; }
    down.clear(); ptr.down = false;
    setTimeout(() => { if (!focused()) release(); }, 150);
  }

  /** Ascolta una finestra del gioco, il cui quadro è `canvas`: tasti e puntatore valgono allo stesso modo da tutte. Ritorna come smettere. */
  function listen(win, canvas) {
    const own = { win, rect: null }, off = [];
    const on = (type, fn, options, target = win) => { target.addEventListener(type, fn, options); off.push(() => { try { target.removeEventListener(type, fn, options); } catch { /* finestra già chiusa */ } }); };
    const toLogical = (e) => {
      own.rect ||= canvas.getBoundingClientRect();
      return [((e.clientX - own.rect.left) * SCREEN.W) / own.rect.width, ((e.clientY - own.rect.top) * SCREEN.H) / own.rect.height];
    };
    wins.push(own);

    on('keydown', (e) => {
      if (onGesture(win, e)) { e.preventDefault(); return; }
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (!e.repeat) { device = 'keyboard'; padGone = false; }
      if (capture) { e.preventDefault(); const c = capture; capture = null; c(e.code); return; }
      if (!/^F\d+$/.test(e.code)) e.preventDefault();
      if (e.repeat) return;
      down.add(e.code); fresh.add(e.code);
      // Solo mentre si guida: le frecce che scelgono in un menu o in pausa non dicono con che tasti si corre.
      if (touchGame) keys.forEach((map, i) => { for (const [action, codes] of Object.entries(map)) if (codes.includes(e.code)) halves[action] = i; });
      if (e.key === '?') fresh.add('?');     // il segno sta su tasti diversi secondo la tastiera
      if (e.code === 'KeyV') onMic();
      onHotkey(e.code, win);
    });
    on('keyup', (e) => { down.delete(e.code); });
    on('blur', blurred);
    on('resize', () => { own.rect = null; });
    on('scroll', () => { own.rect = null; });

    on('pointerdown', (e) => {
      if (onGesture(win, e)) { e.preventDefault(); return; }
      if (typing(e) || e.target?.id === 'gira') return;     // in verticale il gioco è coperto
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
      else { ptr.downX = x; ptr.downY = y; next.touchDown = true; }
    }, { passive: false });
    on('pointermove', (e) => {
      const [x, y] = toLogical(e);
      if (e.pointerType === 'touch') { if (touchGame) touch.move(e.pointerId, x, y); }
      else if (Math.hypot(x - ptr.x, y - ptr.y) > 0.5) device = 'mouse';
      if (x !== ptr.x || y !== ptr.y) next.moved = true;
      ptr.x = x; ptr.y = y;
    });
    const up = (e) => {
      onGesture(win, e);
      if (e.pointerType === 'touch') {
        if (typing(e)) return;                                // il dito era sul campo di testo, non sul gioco
        touch.up(e.pointerId);
        const [x, y] = toLogical(e);
        if (e.type === 'pointerup' && Math.hypot(x - ptr.downX, y - ptr.downY) < 14) next.pressed = true;
      }
      ptr.down = false; next.released = true;
    };
    on('pointerup', up);
    on('pointercancel', up);
    on('contextmenu', (e) => { if (!typing(e)) e.preventDefault(); });
    on('wheel', (e) => { next.wheel += Math.sign(e.deltaY); }, { passive: true });
    // Safari su iOS ingrandisce col doppio tocco anche con touch-action: none.
    on('gesturestart', (e) => e.preventDefault(), undefined, win.document);
    // Un tasto ancora giù in una finestra che si chiude non verrà mai rilasciato: guiderebbe da solo.
    return () => { const i = wins.indexOf(own); if (i >= 0) wins.splice(i, 1); for (const f of off) f(); down.clear(); ptr.down = false; };
  }
  listen(globalThis, canvas);
  document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });

  function rawPads() {
    // Certi browser danno i gamepad solo alla finestra col fuoco: se la principale non ne vede, si chiede alle altre.
    let none = [];           // anche senza gamepad restano le posizioni vuote: da lì si capisce chi si è scollegato
    for (const { win } of wins) {
      try { const list = [...(win.navigator.getGamepads?.() || [])].slice(0, 4).map((p) => (p?.connected ? p : null)); if (wins.length < 2 || list.some(Boolean)) return list; if (list.length > none.length) none = list; } catch { /* finestra chiusa o senza gamepad */ }
    }
    return none;
  }

  const keyHeld = (codes) => codes.some((c) => down.has(c) || freshNow.has(c));

  function keyInput(map, out, flick) {
    const steer = (keyHeld(map.right) ? 1 : 0) - (keyHeld(map.left) ? 1 : 0);
    if (steer) out.steer = steer;
    out.accel ||= keyHeld(map.accel); out.brake ||= keyHeld(map.brake); out.drift ||= keyHeld(map.drift); out.look ||= keyHeld(map.look);
    const fwd = keyHeld(map.fwd), back = keyHeld(map.back);
    out.item ||= keyHeld(map.item) || (flick && (fwd || back));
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
    // Un elenco più corto di prima: chi manca è scollegato, e i suoi comandi vanno lasciati.
    while (pads.length < prevPad.length) pads.push(null);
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
      if (edge('VIEW')) onMic();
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
    /** Con quale metà della tastiera si è data per ultima quell'azione (0 WASD, 1 frecce): da soli valgono entrambe, e si mostra il tasto che si usa davvero. Una metà rimasta senza tasti per quell'azione cede all'altra. */
    keyHalf(action) { const h = halves[action] ?? 0; return keys[h][action]?.length || !keys[1 - h][action]?.length ? h : 1 - h; },
    /** Chi comincia le lezioni riparte da WASD, finché non si vede con che tasti guida. */
    forgetHalves() { for (const a of Object.keys(halves)) delete halves[a]; },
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

    on({ gesture, blur, hotkey, pad, mic }) { if (gesture) onGesture = gesture; if (blur) onBlur = blur; if (hotkey) onHotkey = hotkey; if (pad) onPad = pad; if (mic) onMic = mic; },
    configure(options) { keys = mergeKeys(fixReserved(options.keys)); rumbles = options.rumble !== false; },
    /** Fa vibrare il controller del giocatore `n`, o il telefono con cui guida: `strong` e `weak` 0..1. Senza controller, motori o permesso non fa nulla. */
    rumble(n, { strong = 0, weak = 0, ms = 120 }) {
      if (!rumbles) return false;
      const s = seated ? seats.list[n] : null, i = seated ? (s?.dev[0] === 'p' && !s.missing ? +s.dev[1] : -1) : device === 'pad' ? lastPad : -1;
      return i >= 0 ? shake(rawPads()[i], strong, weak, ms) : device === 'touch' && !seated && buzz(strong, weak, ms);
    },
    /** Il prossimo tasto premuto va a `cb` invece che al gioco. */
    captureKey(cb) { capture = cb; },
    get capturing() { return !!capture; },
    cancelCapture() { capture = null; },
    setTouchGame(on) { touchGame = on; touch.clear(); },
    layoutChanged() { for (const w of wins) w.rect = null; },
    /** Una finestra in più da cui si comanda lo stesso gioco. Ritorna come staccarla. */
    attach: listen,
    /** Il fuoco è su una delle finestre del gioco? */
    get focused() { return focused(); },
    /** Quanti punti CSS vale un punto logico: serve al fuoco per la mira del tocco. */
    get cssPx() { return touch.px; },
    /** Il gesto Indietro del telefono: vale come Esc. */
    back() { goBack = true; },
    /** Azzera i comandi in sospeso. Una direzione ancora tenuta (la guida, quando si apre la pausa) non sposta il menu finché non la si ripreme. */
    flush() { for (const h of Object.values(held)) for (const d of DIRS) if (h[d]) h[d] = Infinity; fresh.clear(); freshNow = new Set(); for (const dev of Object.keys(menus)) menus[dev] = emptyMenu(); Object.assign(ptr, { pressed: false, released: false, right: false }); },

    poll(now = performance.now()) {
      pollPads(now);
      pollKeys(now);
      freshNow = new Set(fresh);
      fresh.clear();
      Object.assign(ptr, next);
      Object.assign(next, { pressed: false, released: false, moved: false, right: false, wheel: 0, touchDown: false });
      menus.tocco = { ...emptyMenu(), back: goBack, pause: goBack || (touchGame && touch.takePause()) };
      if (touchGame && touch.takeMic()) onMic();
      goBack = false;
    },

    /**
     * Comandi di guida del giocatore `n`. `waiting`: conto alla rovescia in corso (conta per il tocco). `flick: false`: i lanci avanti e indietro
     * non valgono come pulsante degli oggetti, dove quel pulsante fa altro e lo stick destro si muove per guardarsi attorno.
     */
    read(n = 0, { waiting = false, flick = true } = {}) {
      const out = { ...NO_INPUT };
      if (!seated) {
        keyInput(keys[1], out, flick); keyInput(keys[0], out, flick);
        for (const p of rawPads()) if (p) drivePad(readPad(p), out, flick);
      } else {
        const s = seats.list[n], i = s ? +s.dev[1] : 0, p = s?.dev[0] === 'p' && !s.missing && rawPads()[i];
        if (s?.dev[0] === 'k') keyInput(keys[i], out, flick);
        if (p) drivePad(readPad(p), out, flick);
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
