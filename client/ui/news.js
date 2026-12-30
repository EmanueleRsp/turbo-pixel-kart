// Le schede delle novità: una figura, un titolo, due righe. Compaiono dopo il titolo la prima volta che si apre una versione
// nuova, e si rileggono da Extra. Contratto: docs/CONTRATTI.md, sezione «Extra».
import { dateWords } from '/shared/version.js';
import { drawVeil } from './scenery.js';
import { createDeck } from './deck.js';

export function createNews(app) {
  const { scene } = app;
  const deck = createDeck(app, { head: (v) => [`Novità ${v.version}`, [v.title, dateWords(v.date)].filter(Boolean).join(', ')], again: 'Altra versione' });

  return {
    music: 'menu',
    get index() { return deck.index; }, get count() { return deck.count; },
    skip: () => deck.skip(),
    /** `news`: versioni da mostrare, nella forma di NEWS; `first`: dopo il titolo, da saltare; `next()`: dove si va chiudendo. */
    enter({ news, first = false, next }) { deck.show(news, { first, go: first ? 'Si gioca!' : 'Fine', next }); scene.set('tramonto'); },
    update(dt) { deck.update(dt); },
    draw(ctx) { scene.draw(ctx); drawVeil(ctx, 0.35); deck.draw(ctx); },
  };
}
