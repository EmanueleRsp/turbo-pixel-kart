// Palco: scala del canvas nella finestra, bande laterali disegnate, schermo intero, linee CRT, cursore.
import { SCREEN } from '/shared/constants.js';
import { C, kerb, checker, rect } from './kit.js';

export function createStage({ stage, canvas, bands, onLayout }) {
  let mode = 'auto', px = 1, idle = 0;
  const bctx = bands.getContext('2d');

  function layout() {
    const dpr = window.devicePixelRatio || 1, vw = window.innerWidth, vh = window.innerHeight;
    const max = Math.min((vw * dpr) / SCREEN.W, (vh * dpr) / SCREEN.H), whole = Math.max(1, Math.floor(max));
    // Pixel tutti uguali se la scala intera riempie già quasi tutto; altrimenti in automatico vince la grandezza.
    const k = max < 1 ? max : mode === 'piena' ? max : mode === 'intera' ? whole : whole / max >= 0.82 ? whole : max;
    px = k / dpr;
    const w = SCREEN.W * px, h = SCREEN.H * px;
    // Origine su un pixel fisico, o il ridimensionamento sfoca i bordi.
    const x = Math.round(((vw - w) / 2) * dpr) / dpr, y = Math.round(((vh - h) / 2) * dpr) / dpr;
    Object.assign(stage.style, { width: `${w}px`, height: `${h}px`, transform: `translate(${x}px, ${y}px)` });
    stage.style.setProperty('--px', `${Math.max(1, px)}px`);
    drawBands(vw, vh, x / px, y / px);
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

  const root = document.documentElement;
  async function toggleFullscreen() {
    try {
      const cur = document.fullscreenElement || document.webkitFullscreenElement;
      if (cur) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else {
        await (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
        await screen.orientation?.lock?.('landscape').catch(() => {});
      }
      return true;
    } catch { return false; } // iPhone non lo offre, e alcune pagine incorporate lo vietano
  }

  addEventListener('resize', layout);
  document.addEventListener('fullscreenchange', layout);
  layout();

  return {
    layout, toggleFullscreen,
    configure(o) { mode = o.scale; stage.classList.toggle('crt', o.crt); layout(); },
    /** Manina sulle zone cliccabili; il cursore sparisce se non lo si usa. */
    cursor(dt, input, hot) {
      idle = input.pointer().moved && input.device === 'mouse' ? 0 : idle + dt;
      stage.classList.toggle('mano', hot);
      stage.classList.toggle('nascosto', idle > 2.5 || (input.device !== 'mouse' && idle > 0.2));
    },
  };
}
