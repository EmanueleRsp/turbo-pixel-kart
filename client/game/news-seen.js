// Quali novità mostrare all'avvio, e a chi. Si ricorda per computer: la versione è la stessa per tutti gli account.
import { NEWS } from '/shared/news.js';
import { isVersion, newsSince } from '/shared/version.js';

const SEEN = 'novita', INVITED = 'novita-invito';
/** Prima della 2.0.0 non si ricordava nulla: chi ha già un salvataggio viene da lì. */
const BEFORE = '1.0.0';
const isHome = (host) => /^(localhost|.+\.localhost|127(\.\d+){3}|\[?::1\]?)$/.test(host);

/** `host`: da dove si è aperta la pagina. Un indirizzo che non è questo computer è l'invito di un collega. */
export function createNewsSeen(save, { host = globalThis.location?.hostname ?? 'localhost', news = NEWS } = {}) {
  const now = news[0].version;
  let waiting = false;
  const mark = () => save.set(SEEN, now);
  if (save.fresh) mark();   // chi comincia adesso non ha perso niente
  return {
    /** Le versioni da mostrare dopo il titolo, dalla più recente; di solito nessuna. */
    pending() {
      const seen = save.get(SEEN), list = newsSince(news, isVersion(seen) ? seen : BEFORE);
      if (!list.length || waiting) return [];
      // Chi arriva dall'indirizzo di un collega deve entrare in stanza: le trova la volta dopo.
      if (!isHome(host) && save.get(INVITED) !== now) { waiting = true; save.set(INVITED, now); return []; }
      return list;
    },
    /** Viste, o saltate: non tornano da sole. */
    mark,
  };
}
