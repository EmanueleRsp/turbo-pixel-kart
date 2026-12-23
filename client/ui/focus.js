// Fuoco e zone cliccabili per i menu disegnati sul canvas. Le zone si registrano mentre si disegna
// e si consultano nell'aggiornamento successivo: un solo posto decide dove stanno le cose.
export function createFocus({ input, audio, wrap = true }) {
  let zones = [], building = [], sel = null, enabled = true;
  const inside = (z, p) => p.x >= z.x && p.x < z.x + z.w && p.y >= z.y && p.y < z.y + z.h;

  function neighbor(cur, dir) {
    const set = cur.to?.[dir] && zones.find((z) => z.id === cur.to[dir] && !z.off);
    if (set) return set;
    const cx = cur.x + cur.w / 2, cy = cur.y + cur.h / 2;
    const list = zones.filter((z) => !z.chrome && !z.off && z !== cur);
    const vert = dir === 'up' || dir === 'down', s = dir === 'up' || dir === 'left' ? -1 : 1;
    // Di lato vince chi sta sulla stessa riga: una voce più vicina ma di un'altra riga renderebbe irraggiungibile quella accanto.
    const aside = (z) => (vert || Math.min(cur.y + cur.h, z.y + z.h) - Math.max(cur.y, z.y) >= Math.min(cur.h, z.h) / 2 ? 0 : 1000);
    let best = null, score = Infinity, far = null, farScore = -Infinity;
    for (const z of list) {
      const dx = z.x + z.w / 2 - cx, dy = z.y + z.h / 2 - cy;
      const along = (vert ? dy : dx) * s, off = Math.abs(vert ? dx : dy) + aside(z);
      // Una riga accanto di poco sfalsata non conta come «sotto».
      const min = (vert ? cur.h : cur.w) * 0.3;
      if (along > min) { const v = along + off * 2; if (v < score) { score = v; best = z; } }
      else if (wrap && along < -min) { const v = -along - off * 2; if (v > farScore) { farScore = v; far = z; } }
    }
    return best || far;
  }

  const nav = {
    get sel() { return sel; },
    set sel(id) { sel = id; },
    set enabled(v) { enabled = v; },
    begin() { building = []; },
    /** Registra una zona; ritorna true se ha il fuoco. `adjust`: x del centro del valore, che sinistra/destra cambiano. `to`: {su o giù: id} dove il percorso non è il più vicino. */
    zone(id, x, y, w, h, { adjust = false, chrome = false, off = false, to = null } = {}) {
      building.push({ id, x, y, w, h, adjust, chrome, off, to });
      return sel === id;
    },
    end() {
      zones = building;
      const usable = zones.filter((z) => !z.chrome && !z.off);
      if (usable.length && !usable.some((z) => z.id === sel)) sel = usable[0].id;
    },
    /** Ritorna {type:'ok'|'back'|'move'|'left'|'right', id} o null. */
    update(menu = input.menu()) {
      if (!enabled) return null;
      const p = input.pointer(), hit = [...zones].reverse().find((z) => !z.off && inside(z, p));
      if (p.moved && input.device === 'mouse' && hit && !hit.chrome && hit.id !== sel) { sel = hit.id; audio.sfx('menuMove'); }
      if (p.right || menu.back) { audio.sfx('menuBack'); return { type: 'back', id: sel }; }
      if (p.pressed && hit) {
        if (hit.id === 'back') { audio.sfx('menuBack'); return { type: 'back', id: sel }; }
        if (!hit.chrome) sel = hit.id;
        if (hit.adjust) {
          audio.sfx('menuMove');
          // Un clic sull'etichetta, lontano dalle frecce, vale come «avanti».
          return { type: p.x < hit.adjust && p.x > hit.adjust - 60 ? 'left' : 'right', id: hit.id, px: p.x };
        }
        audio.sfx('menuOk');
        return { type: 'ok', id: hit.id };
      }
      const cur = zones.find((z) => z.id === sel);
      if (!cur) return null;
      if (menu.ok) {
        audio.sfx('menuOk');
        return { type: cur.adjust ? 'right' : 'ok', id: sel };
      }
      for (const dir of ['up', 'down', 'left', 'right']) {
        if (!menu[dir]) continue;
        if (cur.adjust && (dir === 'left' || dir === 'right')) { audio.sfx('menuMove'); return { type: dir, id: sel }; }
        const z = neighbor(cur, dir);
        if (z) { sel = z.id; audio.sfx('menuMove'); return { type: 'move', id: sel }; }
      }
      return null;
    },
    hovering() { const p = input.pointer(); return input.device === 'mouse' && zones.some((z) => !z.off && inside(z, p)); },
  };
  return nav;
}
