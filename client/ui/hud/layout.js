// Dove sta ogni cosa, per vista intera, vista bassa (due giocatori) e quarto di schermo. Coordinate relative alla vista.
import { CHARACTERS } from '/shared/constants.js';

/** `touch`: si guida col tocco. La metà bassa è dei pollici, da una parte e dall'altra (i lati si scambiano per i mancini), e tutto sta in alto. */
export function layoutFor(view, { touch = false } = {}) {
  const { w, h } = view, compact = h < 200 || w < 400, narrow = w < 400;
  if (!compact) {
    if (touch) {
      return {
        compact, narrow, w, h,
        slots: { x: 8, y: 8, main: 32, icon: 24, sub: 22, subIcon: 16 },
        rank: { x: 74, y: 8, h: 31 },
        chips: { x: 8, y: 60, h: 14 },
        // Sotto al tempo, in `side`, vanno il traguardo da battere, il distacco e i giri; col tocco lì c'è la mappa, e stanno alla sua sinistra.
        time: { x: w - 8, y: 8, h: 15, laps: true, side: { x: w - 82, y: 8 } },
        feed: { x: w - 82, y: 28, rows: 3, icon: 16 },
        map: { x: w - 74, y: 28, size: 66 },
        // Col tocco la classifica diventa una fila di ritratti sotto gli oggetti.
        board: { x: 8, y: 42, row: 14 },
        title: { y: Math.round(h * 0.2), h: 30 }, warn: { y: h - 46 }, card: { y: 58 },
      };
    }
    return {
      compact, narrow, w, h,
      slots: { x: 8, y: 8, main: 32, icon: 24, sub: 22, subIcon: 16 },
      rank: { x: 9, y: h - 50, h: 40 },
      chips: { x: 100, y: h - 22, h: 15 },
      time: { x: w - 8, y: 8, h: 15, laps: true, side: { x: w - 8, y: 26 } },
      feed: { x: w - 8, y: 62, rows: 4, icon: 16 },
      map: { x: w - 98, y: h - 98, size: 90 },
      board: { x: 8, y: 47, bottom: h - 56 },
      title: { y: Math.round(h * 0.2), h: 30 }, warn: { y: h - 46 }, card: { y: 58 },
    };
  }
  return {
    compact, narrow, w, h,
    slots: { x: 6, y: 5, main: 26, icon: 20, sub: 18, subIcon: 14 },
    // In alto, sul cielo: in basso a sinistra coprirebbe i kart affiancati.
    rank: { x: 58, y: 6, h: narrow ? 22 : 25 },
    chips: { x: 6, y: h - 18, h: 13 },
    time: { x: w - 6, y: 5, h: 13, laps: false, side: { x: w - 6, y: 21 } },
    feed: { x: w - 6, y: 22, rows: narrow ? 1 : 2, icon: 14 },
    map: { x: w - (narrow ? 50 : 66), y: h - (narrow ? 50 : 66), size: narrow ? 44 : 60 },
    board: null,
    title: { y: narrow ? 36 : Math.round(h * 0.17), h: narrow ? 14 : 20 }, warn: { y: h - 32 }, card: { y: 22 },
  };
}

/** Colore del pilota per puntini e palloncini; se è troppo scuro per leggersi si usa quello d'accento. */
export function colorOf(char) {
  const c = CHARACTERS.find((k) => k.id === char)?.colors;
  if (!c) return '#9d8bd8';
  const n = parseInt(c[0].slice(1), 16), light = ((n >> 16) * 3 + ((n >> 8) & 255) * 6 + (n & 255)) / 10;
  return light > 75 ? c[0] : c[2];
}
export const rankPaint = (r) => (r === 1 ? 'gold' : r === 2 ? 'silver' : r === 3 ? 'bronze' : r <= 6 ? 'teal' : r <= 9 ? 'blue' : 'violet');
