// Chi sta parlando in gara e lo stato del proprio microfono. Solo in rete e solo se la chat c'è.
import { C, face, chip, fitText } from '../kit.js';
import { drawMic, drawVoiceMark, VOICE_MARK } from '../../net/ui-parts.js';

const PANEL = 'rgba(21,15,43,.86)', ROW = { w: 84, h: 14 };
const small = (color, align = 'left') => ({ color, shadow: null, align, font: 'small' });

/** `voice`: app.voice. `L`: la disposizione di questa vista. `karts`: frame.karts. `touch`: si guida col tocco, e il microfono è già un pulsante. */
export function drawVoice(ctx, art, voice, L, karts, touch) {
  // Chi si sente, dal più forte: a destra tra i colpi e la mappa, col tocco a sinistra sotto a monete e giri. In uno schermo diviso non c'è posto.
  if (!L.compact) {
    const x = touch ? 8 : L.feed.x - ROW.w, y = touch ? L.chips.y + L.chips.h + 4 : L.feed.y + L.feed.rows * (L.feed.icon + 4) + 2, most = touch ? 3 : Math.max(1, Math.min(3, Math.floor((L.map.y - y) / ROW.h)));
    voice.talking.filter((v) => karts[v.seat]).slice(0, most).forEach((v, i) => {
      const top = y + i * ROW.h, k = karts[v.seat];
      chip(ctx, x, top, ROW.w, ROW.h - 1, PANEL, 2);
      ctx.drawImage(face(art, k, 16), x + 2, top + 1, 11, 11);
      art.text(ctx, fitText(art, k.name, ROW.w - 32, { font: 'small' }), x + 16, top + 1, small(C.cream));
      const mark = voice.mark(v.seat);
      if (mark) drawVoiceMark(ctx, x + ROW.w - VOICE_MARK.w - 2, top + 3, mark);
    });
  }
  if (touch) return;
  const mx = L.map.x - 18, my = L.map.y + L.map.size - 14;
  chip(ctx, mx, my, 14, 14, PANEL, 2);
  drawMic(ctx, mx + 3, my + 3, { color: voice.mic === 'acceso' ? C.cream : C.grey, off: voice.mic === 'spento', level: voice.self });
}
