// Dal Gamepad del browser a pulsanti e assi coi loro nomi, qualunque disposizione il browser dichiari.
const STANDARD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
// Pad del driver xpad di Linux che il browser non sa riconoscere: grilletti e croce arrivano come assi.
const XPAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, VIEW: 6, START: 7, L3: 9, R3: 10 };
// DualShock 4 e DualSense letti dal driver di Linux senza che il browser li riconosca: grilletti anche come pulsanti, □ e △ scambiati.
const PLAYSTATION = { A: 0, B: 1, X: 3, Y: 2, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, START: 9, L3: 11, R3: 12 };
export const PAD_BUTTONS = Object.freeze(Object.keys(STANDARD));

const DEAD = 0.18;
const axis = (v) => { const a = Math.abs(v || 0); return a < DEAD ? 0 : Math.sign(v) * Math.min(1, (a - DEAD) / 0.74); };

const SONY = { '05c4': 'DualShock 4', '09cc': 'DualShock 4', '0ba0': 'DualShock 4', '0ce6': 'DualSense', '0df2': 'DualSense Edge' };
/** 'ps' o 'xbox': decide simboli e nomi dei pulsanti. Il DualShock si presenta solo come «Wireless Controller». */
export const padKind = (id) => (/054c|\bsony\b|playstation|dualshock|dualsense|^wireless controller/i.test(id || '') ? 'ps' : 'xbox');

/** Disposizione dei pad che il browser non riconosce, o null se è quella standard. */
function rawMap(p) {
  if (p.mapping === 'standard' || p.axes.length < 8 || p.buttons.length < 11) return null;
  return p.buttons.length === 13 || (padKind(p.id) === 'ps' && p.buttons.length > 12) ? PLAYSTATION : XPAD;
}

/** → {x, y (stick sinistro o croce), ry (stick destro), A, B, …: true se premuto}. */
export function readPad(p) {
  const raw = rawMap(p), map = raw || STANDARD, out = {};
  for (const name of PAD_BUTTONS) {
    const b = p.buttons[map[name]];
    out[name] = !!b && (b.pressed || b.value > 0.35);
  }
  if (raw) {
    // A riposo un grilletto vale −1, ma 0 finché non lo si muove la prima volta: la soglia sta sopra a entrambi.
    out.LT ||= p.axes[2] > 0.2; out.RT ||= p.axes[5] > 0.2;
    out.LEFT = p.axes[6] < -0.5; out.RIGHT = p.axes[6] > 0.5; out.UP = p.axes[7] < -0.5; out.DOWN = p.axes[7] > 0.5;
  }
  out.x = out.LEFT ? -1 : out.RIGHT ? 1 : axis(p.axes[0]);
  out.y = out.UP ? -1 : out.DOWN ? 1 : axis(p.axes[1]);
  out.ry = axis(p.axes[raw ? 4 : 3]);
  return out;
}

/** Somma i comandi di guida del pad a quelli già letti. */
export function drivePad(s, out, flick = true) {
  if (Math.abs(s.x) > Math.abs(out.steer)) out.steer = s.x;
  out.accel ||= s.A || s.RT; out.brake ||= s.B || s.LT; out.drift ||= s.RB || s.X;
  out.item ||= s.LB; out.look ||= s.Y || s.R3;
  if (s.UP || s.DOWN || (Math.abs(s.y) > 0.65 && Math.abs(s.y) > Math.abs(s.x))) out.aim = s.y < 0 ? 1 : -1;
  // Premendo lo stick destro per guardare dietro lo si inclina facilmente: in quel caso non lancia.
  if (flick && Math.abs(s.ry) > 0.6 && !s.R3) { out.item = true; out.aim = s.ry < 0 ? 1 : -1; }
}

/** Nome da mostrare: senza codici e senza le parole che ogni pad ripete. */
export function padLabel(id) {
  if (padKind(id) === 'ps') return SONY[/(?:product: |054c-)([0-9a-f]{4})/i.exec(id)?.[1].toLowerCase()] || 'PlayStation';
  const s = String(id || '').replace(/\s*\(.*$/, '').replace(/\b(wireless|controller|gamepad)\b/gi, '').replace(/\s+/g, ' ').trim();
  return s.length > 20 ? `${s.slice(0, 19).trim()}…` : s;
}

/** Accende i motori di un pad. Chrome ha due motori, Firefox uno solo; chi non ne ha, o li nega, tace. */
export function shake(p, strong, weak, ms) {
  try {
    const two = p?.vibrationActuator, one = p?.hapticActuators?.[0];
    if (two?.playEffect) two.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {});
    else if (one?.pulse) one.pulse(Math.max(strong, weak * 0.6), ms)?.catch?.(() => {});
    else return false;
    return true;
  } catch { return false; }
}
