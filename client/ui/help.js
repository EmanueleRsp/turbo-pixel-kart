// Il «?» delle schermate: un pulsante nella testata, un tasto (H) e un pulsante del gamepad (Y) che aprono poche schede sopra alla schermata.
// Sotto resta tutto com'era, perché la schermata non si lascia: sta solo ferma. In gara non c'è, lì nessuno disegna la testata.
import { drawVeil } from './scenery.js';
import { C } from './kit.js';
import { createDeck } from './deck.js';
import { helpCards } from './help-cards.js';

export function createHelp(app) {
  const { input, audio } = app;
  const deck = createDeck(app, { head: () => ['Come funziona', ''], color: C.teal });
  let open = false, offered = null;

  function show(topic) {
    open = true; input.flush(); audio.sfx('menuOk');
    deck.show([{ cards: helpCards(topic, app) }], { go: 'Ho capito', next: () => { open = false; input.flush(); } });
  }

  return {
    get open() { return open; }, get deck() { return deck; },
    /** La testata in disegno ha un argomento: ritorna true se c'è qualcosa da spiegare. `box`: dove sta il pulsante. */
    offer(topic, box) { if (!topic || !helpCards(topic, app).length) return false; offered = { topic, box }; return true; },
    /** Prima di ogni disegno, e quando sopra alla schermata si apre una finestra: vale solo ciò che si offre dopo. */
    clear() { offered = null; },
    hide() { open = false; offered = null; },
    /** Prima della schermata: true se il fotogramma è suo, e la schermata resta ferma. */
    update(dt) {
      if (open) { if (input.menu().help) deck.close(); else deck.update(dt); return true; }
      if (!offered) return false;
      const { topic, box: b } = offered, p = input.pointer();
      if (!input.menu().help && !(p.pressed && p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h)) return false;
      show(topic);
      return true;
    },
    draw(ctx) { if (!open) return; drawVeil(ctx, 0.55); deck.draw(ctx); },
  };
}
