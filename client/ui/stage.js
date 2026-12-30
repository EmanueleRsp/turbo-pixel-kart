// Palco: scala del canvas nella finestra, bande laterali disegnate, schermo intero, linee CRT, cursore. Uno per finestra del gioco.
import { SCREEN } from '/shared/constants.js';
import { C, kerb, checker, rect } from './kit.js';

export function createStage({ stage, canvas, bands, onLayout, onPortrait, win = window }) {
  let mode = 'auto', px = 1, idle = 0, area = null, over = null, shift = [0, 0];
  const bctx = bands.getContext('2d'), { document } = win;

  /** Quanto la tacca e la barra in basso tolgono a ogni lato, in punti CSS. */
  function insets() {
    const css = win.getComputedStyle(document.documentElement);
    return ['top', 'right', 'bottom', 'left'].map((side) => parseFloat(css.getPropertyValue(`--safe-${side}`)) || 0);
  }

  const coarse = win.matchMedia?.('(pointer: coarse)');
  function layout() {
    // La tastiera del telefono riduce la finestra: mentre si scrive non rimpicciolire il gioco.
    if (area && coarse?.matches && document.activeElement?.tagName === 'INPUT') return;
    const dpr = win.devicePixelRatio || 1, vw = win.innerWidth, vh = win.innerHeight;
    // Su un telefono i pixel sono così fitti che una scala non intera non si vede, e lo spazio serve tutto.
    const fine = dpr >= 2 && coarse?.matches;
    const max = Math.min((vw * dpr) / SCREEN.W, (vh * dpr) / SCREEN.H), whole = Math.max(1, Math.floor(max));
    // Pixel tutti uguali se la scala intera riempie già quasi tutto; altrimenti in automatico vince la grandezza.
    const k = max < 1 ? max : mode === 'piena' ? max : mode === 'intera' ? whole : whole / max >= (fine ? 0.96 : 0.82) ? whole : max;
    px = k / dpr;
    const w = SCREEN.W * px, h = SCREEN.H * px;
    // Origine su un pixel fisico, o il ridimensionamento sfoca i bordi.
    const x = Math.round(((vw - w) / 2) * dpr) / dpr, y = Math.round(((vh - h) / 2) * dpr) / dpr;
    Object.assign(stage.style, { width: `${w}px`, height: `${h}px`, transform: `translate(${x}px, ${y}px)` });
    stage.style.setProperty('--px', `${Math.max(1, px)}px`);
    const [st, sr, sb, sl] = insets();
    area = { left: (sl - x) / px, top: (st - y) / px, right: (vw - sr - x) / px, bottom: (vh - sb - y) / px, px };
    drawBands(vw, vh, x / px, y / px);
    if (over) fitOver();
    onLayout();
  }

  /** Bande alla stessa grana del gioco: asfalto a scacchi e un cordolo lungo il quadro. */
  function drawBands(vw, vh, ox, oy) {
    const w = Math.ceil(vw / px), h = Math.ceil(vh / px);
    bands.width = w; bands.height = h;
    checker(bctx, 0, 0, w, h, 16, '#1b1436', '#1f173e');
    const x = Math.round(ox), y = Math.round(oy);
    if (x > 6) for (const s of [x - 9, x + SCREEN.W + 1]) {
      rect(bctx, s - 1, 0, 10, h, C.ink);
      // Cordolo verticale: la stessa fascia inclinata, ruotata di un quarto.
      for (let r = 0; r < h; r++) for (let c = 0; c < 8; c++) if (Math.floor((r + c) / 12) % 2) { bctx.fillStyle = '#7a2440'; bctx.fillRect(s + c, r, 1, 1); } else { bctx.fillStyle = '#8f86a8'; bctx.fillRect(s + c, r, 1, 1); }
    }
    if (y > 6) for (const s of [y - 9, y + SCREEN.H + 1]) { rect(bctx, 0, s - 1, w, 10, C.ink); kerb(bctx, 0, s, w, 8, 0, '#7a2440', '#8f86a8'); }
  }

  /** Un foglio trasparente grande quanto la finestra, alla stessa grana del gioco e coi suoi pixel in fila: ci stanno i comandi a tocco. */
  function fitOver() {
    const c = over.canvas, left = Math.ceil(-area.left + 8), top = Math.ceil(-area.top + 8), w = left + Math.ceil(area.right) + 8, h = top + Math.ceil(area.bottom) + 8, box = stage.getBoundingClientRect();
    shift = [Math.max(0, left), Math.max(0, top)];
    c.width = Math.max(1, w); c.height = Math.max(1, h);
    Object.assign(c.style, { left: `${box.left - shift[0] * px}px`, top: `${box.top - shift[1] * px}px`, width: `${c.width * px}px`, height: `${c.height * px}px` });
  }

  const root = document.documentElement;
  async function toggleFullscreen() {
    try {
      const cur = document.fullscreenElement || document.webkitFullscreenElement;
      if (cur) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else {
        await (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
        await win.screen.orientation?.lock?.('landscape').catch(() => {});
      }
      return true;
    } catch { return false; } // iPhone non lo offre, e alcune pagine incorporate lo vietano
  }

  // L'avviso «Gira il telefono»: un disegno di un telefono che gira, a tutto schermo.
  const gira = document.getElementById('gira');
  if (gira && !gira.querySelector('.gira-tel')) {
    gira.textContent = '';
    const tel = document.createElement('div'); tel.className = 'gira-tel'; gira.appendChild(tel);
    const msg = document.createElement('div'); msg.textContent = 'Gira il telefono'; gira.appendChild(msg);
  }
  // In verticale il gioco è coperto, e si ferma come quando la finestra perde il fuoco.
  const upright = win.matchMedia?.('(orientation: portrait) and (pointer: coarse)');
  upright?.addEventListener?.('change', () => { if (upright.matches) onPortrait?.(); layout(); });
  // Finito di scrivere si rimette a posto ciò che è cambiato nel frattempo.
  document.addEventListener('focusout', () => win.setTimeout(layout, 250));

  win.addEventListener('resize', layout);
  // La barra degli indirizzi che scende o sale non sempre avvisa la finestra.
  win.visualViewport?.addEventListener('resize', layout);
  document.addEventListener('fullscreenchange', layout);
  layout();

  return {
    layout, toggleFullscreen,
    /** La parte utile della finestra in punti logici: {left, top, right, bottom, px}. */
    get area() { return area; },
    /** Il contesto del foglio sopra al gioco, pulito e in punti logici. Nasce la prima volta che serve. */
    sheet() {
      if (!over) {
        const c = document.createElement('canvas'); c.className = 'foglio'; c.setAttribute('aria-hidden', 'true'); stage.after(c);
        over = c.getContext('2d'); fitOver();
      }
      over.setTransform(1, 0, 0, 1, 0, 0); over.clearRect(0, 0, over.canvas.width, over.canvas.height); over.translate(...shift);
      return over;
    },
    configure(o) { mode = o.scale; stage.classList.toggle('crt', o.crt); layout(); },
    /** Manina sulle zone cliccabili; il cursore sparisce se non lo si usa. */
    cursor(dt, input, hot) {
      idle = input.pointer().moved && input.device === 'mouse' ? 0 : idle + dt;
      stage.classList.toggle('mano', hot);
      stage.classList.toggle('nascosto', idle > 2.5 || (input.device !== 'mouse' && idle > 0.2));
    },
  };
}
