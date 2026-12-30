// Più schermi in locale: una finestra in più per ogni schermo, disegnata e ascoltata da questa pagina. La gara resta una sola.
// Il browser apre finestre e le ingrandisce solo in risposta a un tasto o a un clic, una cosa per volta: `gesture` fa ogni volta
// il passo che manca. Contratto: docs/CONTRATTI.md, sezione 21.
const PAGE = 'schermo.html', LOAD_MS = 8000, OPEN_W = 960, OPEN_H = 540;

/**
 * `mount(win)`: prepara la finestra e ritorna { ctx, close, ... }; `say(testo)`: avviso breve;
 * `main`: { get full, fill() } della finestra principale; `host`: la finestra del gioco (le prove ne danno una finta).
 */
export function createScreens({ mount, say = () => {}, main = null, host = globalThis }) {
  let on = false, players = 2, details, asking = false, refill = false, last = host, serial = 0;
  const kids = [];
  const live = () => kids.filter((k) => k.ready && !k.away && !k.hidden());
  const total = () => details?.screens?.length || 2;       // senza permesso non si sa quanti sono: se ne usa uno in più
  const wanted = () => Math.min(Math.max(2, players), total()) - 1;
  const active = (win) => win.navigator?.userActivation?.isActive ?? true;
  const isFull = (win) => { const d = win.document; return !!(d.fullscreenElement || d.webkitFullscreenElement); };
  /** Lo schermo che una finestra deve riempire, o null se è quello su cui l'ha messa chi gioca. */
  const goal = (kid) => (kid.moved ? null : kid.screen);

  /** Lo schermo su cui sta una finestra spostata a mano: lo dice lei. Dell'altra si sa dove la si è messa. */
  function spot(kid) {
    let on = null;
    if (kid.moved) { try { on = details.screens.find((s) => s.availLeft === kid.win.screen.availLeft && s.availTop === kid.win.screen.availTop); } catch { /* finestra chiusa */ } }
    return on || kid.screen;
  }

  /** Gli altri schermi, liberi da finestre nostre. */
  function freeScreen() {
    if (!details) return null;
    const used = [details.currentScreen, ...kids.map((k) => k.at)];
    return details.screens.find((s) => !used.includes(s)) || null;
  }

  /** Dove sono gli schermi: il permesso si chiede una volta, solo quando servono. Negato o assente, la finestra la sposta chi gioca. */
  async function ask() {
    asking = true;
    try {
      details = await host.getScreenDetails();
      details.addEventListener?.('screenschange', unplugged);
    } catch { details = null; }
    asking = false;
    if (details && total() < 2) { off(); say('Qui c\'è un solo schermo: collegane un altro e riprova'); return; }
    if (on) step(last);
  }

  /** Uno schermo in meno: se ne va la finestra che ci stava sopra. Se c'era la principale, se ne va quella dello schermo su cui la principale è finita. */
  function unplugged() {
    const lost = kids.filter((k) => k.at && !details.screens.includes(k.at));
    while (kids.length - lost.length > Math.max(0, total() - 1)) { const left = kids.filter((k) => !lost.includes(k)); lost.push(left.find((k) => k.at === details.currentScreen) ?? left.at(-1)); }
    for (const k of lost) drop(k, true);
    if (lost.length) say('Uno schermo è stato scollegato');
  }

  function open(from) {
    const screen = freeScreen(), name = `tpk-schermo-${++serial}`;
    // Al centro del suo schermo ma piccola: su certi sistemi la posizione non vale, e grande coprirebbe questa. La riempie il gesto dopo.
    const left = screen ? screen.availLeft + (screen.availWidth - OPEN_W) / 2 : (host.screenX || 0) + 60, top = screen ? screen.availTop + (screen.availHeight - OPEN_H) / 2 : (host.screenY || 0) + 60;
    const args = [PAGE, name, `popup,left=${Math.round(left)},top=${Math.round(top)},width=${OPEN_W},height=${OPEN_H}`];
    if (main?.full) refill = true;         // aprire una finestra può togliere lo schermo intero a questa: lo si rimette dopo
    let win = null;
    try { win = from === host ? host.open(...args) : from.apri(...args); } catch { /* come se fosse stata bloccata */ }
    if (!win) {
      off();
      say('Il browser ha bloccato la finestra: consenti le finestre a comparsa e riprova');
      return;
    }
    const kid = { win, screen, at: screen, ready: false, filled: false, tried: false, refused: false, moved: false, away: 0, view: null, since: Date.now(), hidden: () => { try { return win.document.hidden; } catch { return true; } } };
    kids.push(kid);
  }

  /** Riempie lo schermo: il suo, se si sa qual è; altrimenti quello su cui è stata trascinata. */
  async function fill(kid) {
    const { win } = kid, root = win.document.documentElement, go = root.requestFullscreen || root.webkitRequestFullscreen;
    kid.tried = true;
    try { await go.call(root, goal(kid) ? { screen: goal(kid) } : {}); kid.filled = true; kid.refused = false; } catch { kid.refused = true; /* resta il cartello: basta un tasto in quella finestra */ }
  }

  /** F in una delle altre: la riempie, o la rimpicciolisce per spostarla a mano; da lì in poi vale lo schermo su cui la si mette. */
  async function flip(kid) {
    if (!isFull(kid.win)) { await fill(kid); return; }
    const { document } = kid.win;
    kid.moved = true;
    try { await (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch { /* ne è già uscita */ }
  }

  /** Il prossimo passo che manca, se un tasto o un clic in `from` lo concede. Ritorna true se il gesto è servito solo a questo. */
  function step(from, code = '') {
    if (!on || asking || !active(from)) return false;
    // F chiede lo schermo intero per la finestra in cui la si preme: spenderla per un'altra glielo farebbe negare.
    if (code === 'KeyF' && from === host) { refill = false; return false; }
    if (details === undefined) {
      if (host.getScreenDetails) { ask(); return false; }
      details = null;
    }
    const here = kids.find((k) => k.win === from);
    if (here && !here.filled) { const only = !goal(here) && !here.refused; fill(here); return only || code === 'KeyF'; }   // rifiutata una volta, il tasto vale anche nel gioco
    const far = kids.find((k) => k.ready && goal(k) && !k.filled && !k.tried);
    if (far) {
      far.tried = true;
      // Dove il gesto non si può passare a un'altra finestra non succede nulla, e resta il cartello.
      try { if (from === host) far.win.postMessage('ingrandisci', { targetOrigin: host.location.origin, delegate: 'fullscreen' }); else from.ingrandisci(far.win); } catch { /* idem */ }
    } else if (kids.length < wanted()) open(from);
    else if (refill && from === host) { refill = false; if (main && !main.full) main.fill(); }
    return false;
  }

  function drop(kid, close = false) {
    const i = kids.indexOf(kid);
    if (i < 0) return;
    kids.splice(i, 1);
    kid.ready = false; kid.view?.close();
    if (last === kid.win) last = host;
    if (close) { try { kid.win.close(); } catch { /* già chiusa */ } }
  }
  function off() { on = false; refill = false; for (const k of [...kids]) drop(k, true); }

  /** Ogni finestra, appena caricata, si presenta: vale anche per una ricaricata. */
  host.tpkSchermo = (win) => {
    const kid = kids.find((k) => k.win === win);
    if (!kid) { win.close(); return; }
    kid.view?.close();
    Object.assign(kid, { ready: true, filled: false, tried: false, view: mount(win) });
    win.riempi = () => fill(kid);
    // Il browser ne esce anche da sé, per esempio con Esc: il cartello torna e il gesto dopo la riempie di nuovo.
    win.document.addEventListener?.('fullscreenchange', () => { kid.filled = isFull(win); if (!kid.filled) kid.tried = false; });
    win.addEventListener('pagehide', () => { kid.ready = false; kid.away = 2; kid.gone = Date.now(); });
  };
  host.addEventListener?.('pagehide', () => { for (const k of [...kids]) drop(k, true); });

  return {
    /** Ha senso offrirlo qui? Dove il browser non dice quanti schermi ci sono si offre lo stesso, tranne su telefoni e tablet. */
    get possible() { return typeof host.open === 'function' && host.screen?.isExtended !== false && !host.matchMedia?.('(pointer: coarse)').matches; },
    get on() { return on; },
    /** Schermi su cui si può disegnare adesso, compreso il principale. */
    get count() { return 1 + live().length; },
    /** Accende o spegne; accendendo prova subito, col gesto che ha portato fin qui. Ritorna false se ne serve un altro. */
    set(v) {
      if (!v) { off(); return true; }
      if (on) return true;
      on = true;
      details ??= undefined;        // un permesso negato può essere stato dato nel frattempo
      const ready = active(last);
      step(last);
      return ready;
    },
    /** Quanti giocano: più di uno schermo a testa non serve. */
    need(n) { players = n; },
    gesture(win, code) { last = win; return step(win, code); },
    /** Le altre finestre vive, con `ctx`; `take` le segna come già disegnate in questo fotogramma. */
    get list() { return live(); },
    take(n) { const some = live().slice(0, n); for (const k of some) k.drawn = true; return some.map((k) => k.view.ctx); },
    /** A inizio fotogramma: si accorge delle finestre chiuse. */
    update() {
      for (const k of [...kids]) {
        k.drawn = false;
        if (details && k.ready) k.at = spot(k);   // si guarda adesso: staccato un cavo, le finestre sono già altrove
        if (k.ready && k.away) k.away--;       // ricaricata in un lampo, manca comunque per un fotogramma: in gara si va sempre in pausa
        if (k.win.closed || (!k.ready && Date.now() - (k.gone ?? k.since) > LOAD_MS)) {
          drop(k, !k.win.closed);
          // Chiuderne una vuol dire non volerla: finché non si riaccende si gioca qui.
          off();
          say('L\'altro schermo si è chiuso: si gioca su questo');
          return;
        }
      }
    },
    /** Che cosa dire su una finestra non ancora ingrandita, o ''. */
    hint: (k) => (k.filled ? '' : goal(k) ? 'tasto' : 'trascina'),
    flip,
    kid: (win) => kids.find((k) => k.win === win) || null,
    close: off,
  };
}
