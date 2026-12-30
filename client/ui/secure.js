// La finestra che precede il passaggio a `https`: i browser danno microfono e sensori solo a una pagina protetta, e la nostra ha un certificato fatto in casa,
// quindi prima compare un avviso. Si dice qui a che serve e che cosa premere. Sta sopra a qualunque schermata, che resta ferma.
import { C, W, H, board, wrapText } from './kit.js';
import { createFocus } from './focus.js';
import { drawVeil } from './scenery.js';

const KEEP = 'Account, tempi e opzioni vengono con te.';
/** Come si supera l'avviso, detto coi pulsanti del browser che si sta usando. */
export function warning(agent = globalThis.navigator?.userAgent ?? '', touch = false) {
  const press = /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && (touch || !/Chrome|Firefox/.test(agent))) ? '«Mostra dettagli», poi «Visita il sito web»'
    : /Firefox/.test(agent) ? '«Avanzate», poi «Accetta il rischio e continua»' : '«Avanzate», poi «Procedi»';
  return `Il certificato l'ha creato il computer che ospita, perciò il browser mostra un avviso: scegli ${press}.`;
}
const WHY = {
  voce: { title: 'Attiva il microfono', no: 'Non ora', yes: 'Attiva', text: ['I browser danno il microfono solo a una pagina protetta: il gioco si riapre in https.', `Rientri nella stessa lobby. ${KEEP}`] },
  moto: { title: 'Sterza col telefono', no: 'Non ora', yes: 'Attiva', text: ['Inclini il telefono per sterzare e gli dai uno scossone per saltare. I comandi a tocco restano attivi. I browser danno i sensori solo a una pagina protetta: il gioco si riapre in https.', KEEP] },
  link: { title: 'Voce e movimento', no: 'Gioca senza', yes: 'Continua', text: ['Con questo link puoi parlare in chat vocale e, dal telefono, sterzare inclinandolo. I browser danno microfono e sensori solo a una pagina protetta: il gioco si riapre in https.', 'Con «Gioca senza» entri subito nella lobby: senti gli altri, ma non puoi parlare.'] },
};

export function createSecure({ art, input, audio, chrome }) {
  const nav = createFocus({ input, audio }), touch = !!globalThis.matchMedia?.('(pointer: coarse)').matches;
  let d = null;
  const small = (color) => ({ color, shadow: null, font: 'small' });
  return {
    get open() { return !!d; },
    /** La schermata cambia sotto, per esempio perché parte la gara: la domanda non vale più. */
    close() { d = null; },
    /** `kind`: 'voce', 'moto' o 'link'. `yes()`: si passa. `no()`: si resta qui. */
    ask(kind, { yes, no = () => {} }) { d = { ...WHY[kind], onYes: yes, onNo: no }; nav.sel = 'secure:yes'; input.flush(); },
    /** Prima della schermata: true se il fotogramma è suo. */
    update() {
      if (!d) return false;
      const ev = nav.update(), cur = d;
      if (ev?.type === 'back' || (ev?.type === 'ok' && ev.id === 'secure:no')) { d = null; input.flush(); cur.onNo(); }
      else if (ev?.type === 'ok' && ev.id === 'secure:yes') { d = null; input.flush(); cur.onYes(); }
      return true;
    },
    draw(ctx) {
      if (!d) return;
      const w = 300, x = (W - w) / 2, parts = [d.text[0], warning(undefined, touch), d.text[1]].map((s) => wrapText(art, s, w - 28, { font: 'small' })), h = 72 + parts.reduce((n, p) => n + p.length * 12 + 6, 0), y = Math.round((H - h) / 2);
      drawVeil(ctx, 0.55);
      nav.begin();
      board(ctx, x, y, w, h, { accent: C.teal, alpha: 1 });
      art.text(ctx, d.title, W / 2, y + 10, { color: C.yellow, shadow: null, align: 'center', font: 'big' });
      let ty = y + 32;
      parts.forEach((lines, i) => { for (const l of lines) { art.text(ctx, l, x + 14, ty, small(i === 1 ? C.sand : C.cream)); ty += 12; } ty += 6; });
      chrome.button(ctx, nav, 'secure:no', d.no, x + 14, y + h - 36, 130, 26);
      chrome.button(ctx, nav, 'secure:yes', d.yes, x + w - 144, y + h - 36, 130, 26, { color: C.orange });
      nav.end();
    },
  };
}
