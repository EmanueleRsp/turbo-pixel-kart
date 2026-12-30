// Fuoco e zone cliccabili per i menu disegnati sul canvas. Le zone si registrano mentre si disegna
// e si consultano nell'aggiornamento successivo: un solo posto decide dove stanno le cose.
export function createFocus({ input, audio, wrap = true }) {
  let zones = [], building = [], sel = null, enabled = true;
  let touchTarget = null; // la zona premuta col dito: vale al rilascio, non vale se il dito scivola via
  const inside = (z, p) => p.x >= z.x && p.x < z.x + z.w && p.y >= z.y && p.y < z.y + z.h;

  /** Col tocco, se nessuna zona contiene il punto, vince la più vicina entro `reach` punti logici. */
  function nearest(p, reach) {
    let best = null, dist = reach;
    for (const z of zones) {
      if (z.off) continue;
      const dx = Math.max(0, z.x - p.x, p.x - (z.x + z.w));
      const dy = Math.max(0, z.y - p.y, p.y - (z.y + z.h));
      const d = Math.hypot(dx, dy);
      if (d < dist) { dist = d; best = z; }
    }
    return best;
  }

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

  /** Trova la zona sotto al puntatore, con la tolleranza del tocco. */
  function hitAt(p, isTouch, reach) {
    let hit = [...zones].reverse().find((z) => !z.off && inside(z, p));
    if (isTouch && !hit && reach > 0) hit = nearest(p, reach);
    return hit || null;
  }

  const nav = {
    get sel() { return sel; },
    set sel(id) { sel = id; },
    set enabled(v) { enabled = v; },
    begin() { building = []; },
    /** Registra una zona; ritorna true se ha il fuoco. `adjust`: x del centro del valore, che sinistra/destra cambiano; `reach`: fin dove arriva la freccia di sinistra. `drag`: col dito si trascina. `to`: {su o giù: id} dove il percorso non è il più vicino. */
    zone(id, x, y, w, h, { adjust = false, reach = 60, drag = false, chrome = false, off = false, to = null } = {}) {
      building.push({ id, x, y, w, h, adjust, reach, drag, chrome, off, to });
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
      const p = input.pointer();
      const isTouch = p.type === 'touch';
      // 14 punti CSS di tolleranza col tocco, convertiti in punti logici
      const px = isTouch ? (input.cssPx || 1.44) : 0;
      const reach = isTouch ? 14 / px : 0;
      const hit = hitAt(p, isTouch, reach);

      // Col mouse il fuoco segue il movimento
      if (p.moved && input.device === 'mouse' && hit && !hit.chrome && hit.id !== sel) { sel = hit.id; audio.sfx('menuMove'); }
      if (p.right || menu.back) { audio.sfx('menuBack'); touchTarget = null; return { type: 'back', id: sel }; }

      if (isTouch) {
        // Appena il dito si appoggia, la voce sotto si accende
        if (p.touchDown && hit) {
          touchTarget = hit;
          if (!hit.chrome && hit.id !== sel) { sel = hit.id; audio.sfx('menuMove'); }
        }
        // Vale al rilascio, se il dito non è scivolato via: `pressed` col tocco è proprio questo.
        if (p.pressed && touchTarget) {
          const target = touchTarget;
          touchTarget = null;
          // La zona potrebbe essere stata ricostruita: si cerca per id
          const still = hitAt(p, true, reach);
          if (still && still.id === target.id) {
            if (target.id === 'back') { audio.sfx('menuBack'); return { type: 'back', id: sel }; }
            if (!target.chrome) sel = target.id;
            if (target.adjust) {
              audio.sfx('menuMove');
              return { type: p.x < target.adjust && p.x > target.adjust - target.reach ? 'left' : 'right', id: target.id, px: p.x };
            }
            audio.sfx('menuOk');
            return { type: 'ok', id: target.id };
          }
        }
        // Una barra segue il dito finché la si tiene.
        if (touchTarget?.drag && p.down && p.moved && !p.touchDown) return { type: 'right', id: touchTarget.id, px: p.x };
        if (!p.down) touchTarget = null;
      } else if (p.pressed && hit) {
        if (hit.id === 'back') { audio.sfx('menuBack'); return { type: 'back', id: sel }; }
        if (!hit.chrome) sel = hit.id;
        if (hit.adjust) {
          audio.sfx('menuMove');
          // Un clic sull'etichetta, lontano dalle frecce, vale come «avanti».
          return { type: p.x < hit.adjust && p.x > hit.adjust - hit.reach ? 'left' : 'right', id: hit.id, px: p.x };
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

/**
 * Trascinamento col dito: lo usano gli elenchi che scorrono e le barre da spostare. `update(p)` a ogni fotogramma: ritorna il delta verticale in punti
 * logici (positivo = il contenuto sale), 0 finché il dito non ha mosso abbastanza. `scrolled`: il dito sta trascinando, non è più un tocco.
 */
export function createTouchScroll({ threshold = 8, horizontal = false } = {}) {
  let start = null, last = null, scrolled = false;
  return {
    get scrolled() { return scrolled; },
    update(p) {
      if (p.touchDown) { start = { x: p.x, y: p.y }; last = { x: p.x, y: p.y }; scrolled = false; }
      if (!p.down || !start) { start = null; last = null; const was = scrolled; scrolled = false; return 0; }
      const d = horizontal ? p.x - start.x : p.y - start.y;
      if (!scrolled && Math.abs(d) > threshold) scrolled = true;
      if (scrolled) {
        const delta = horizontal ? -(p.x - last.x) : -(p.y - last.y);
        last = { x: p.x, y: p.y };
        return delta;
      }
      last = { x: p.x, y: p.y };
      return 0;
    },
    reset() { start = null; last = null; scrolled = false; },
  };
}
