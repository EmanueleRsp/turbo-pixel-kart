// Azioni di guida e tasti predefiniti. I codici sono fisici (KeyboardEvent.code): valgono su ogni disposizione.
// Niente Ctrl, Alt o Maiusc: Ctrl+W chiuderebbe la scheda e cinque Maiusc attivano i tasti permanenti di Windows.
export const ACTIONS = Object.freeze([
  { id: 'accel', name: 'Accelera' }, { id: 'brake', name: 'Freno e retro' },
  { id: 'left', name: 'Sinistra' }, { id: 'right', name: 'Destra' },
  { id: 'drift', name: 'Salto e derapata' }, { id: 'item', name: 'Usa oggetto' },
  { id: 'fwd', name: 'Lancia avanti' }, { id: 'back', name: 'Lancia indietro' }, { id: 'look', name: 'Guarda dietro' },
]);

export const DEFAULT_KEYS = Object.freeze([
  { accel: ['KeyW'], brake: ['KeyS'], left: ['KeyA'], right: ['KeyD'], drift: ['Space'], item: ['KeyE', 'KeyX'], fwd: ['KeyR'], back: ['KeyC'], look: ['KeyQ', 'KeyZ'] },
  { accel: ['ArrowUp'], brake: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], drift: ['Period', 'Numpad0'], item: ['Comma', 'NumpadDecimal'], fwd: ['KeyL', 'Numpad2'], back: ['KeyK', 'Numpad1'], look: ['KeyM', 'Numpad3'] },
]);

// Usati dal gioco stesso: non si possono assegnare alla guida.
// V è il microfono della chat vocale: riservato come F (schermo intero).
export const RESERVED = Object.freeze(['Escape', 'KeyF', 'KeyV', 'KeyP', 'Enter', 'NumpadEnter', 'Tab', 'MetaLeft', 'MetaRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'ContextMenu', 'CapsLock']);

export const mergeKeys = (custom) => DEFAULT_KEYS.map((d, i) => ({ ...d, ...(custom?.[i] || {}) }));

const NAMES = {
  Space: 'Spazio', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'Invio', Escape: 'Esc', Backspace: 'Backspace',
  ShiftLeft: 'Maiusc sx', ShiftRight: 'Maiusc dx', Period: 'Punto', Comma: 'Virgola', Slash: '-', NumpadDecimal: 'Num .', NumpadAdd: 'Num +',
  NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadEnter: 'Num Invio', IntlBackslash: '<', Delete: 'Canc',
};
/** Nome del tasto da mostrare al giocatore. */
export function keyName(code) {
  if (!code) return '--';
  if (NAMES[code]) return NAMES[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
  return code.slice(0, 9);
}

/** Se un salvataggio vecchio aveva assegnato un tasto riservato alla guida, quell'azione torna al suo predefinito. */
const SPARE = ['KeyZ', 'KeyX', 'KeyC', 'KeyB', 'KeyN', 'KeyM'];
export function fixReserved(custom) {
  if (!custom) return custom;
  return custom.map((m, i) => {
    if (!m) return m;
    let changed = false;
    const out = {};
    for (const [action, codes] of Object.entries(m)) {
      const clean = codes.filter((c) => !RESERVED.includes(c));
      if (clean.length !== codes.length) changed = true;
      // Senza tasti l'azione torna al predefinito: non deve restare scoperta.
      out[action] = clean.length ? clean : null;
    }
    // Il predefinito può averlo già preso un'altra azione, anche di chi usa l'altra metà: allora il primo tasto libero.
    const busy = new Set([...Object.values(out).flatMap((c) => c ?? []), ...Object.values(custom[1 - i] ?? {}).flat()]);
    for (const action of Object.keys(out)) if (!out[action]) { const usual = DEFAULT_KEYS[i]?.[action] ?? []; out[action] = usual.some((c) => busy.has(c)) ? SPARE.filter((c) => !busy.has(c)).slice(0, 1) : usual; for (const c of out[action]) busy.add(c); }
    return changed ? out : m;
  });
}

/** Assegna un tasto; se era di un'altra azione (di uno dei due giocatori) glielo toglie. */
export function assignKey(custom, player, action, code) {
  const maps = mergeKeys(custom).map((m) => Object.fromEntries(Object.entries(m).map(([a, c]) => [a, c.filter((x) => x !== code)])));
  maps[player][action] = [code];
  return maps;
}
