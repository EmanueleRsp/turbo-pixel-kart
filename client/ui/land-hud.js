// Ciò che si legge mentre si guida in una terra: scheda del varco vicino, cartellini sopra i portali, mappa con le mete, conto dei premi.
import { CELL, GRID, SURF } from '/shared/constants.js';
import { C, W, H, rect, chip, board, kerb, face, ease, wrapText } from './kit.js';
import { capWidth, keycap } from './chrome.js';
import { padCap, padInk } from './pad-art.js';
import { THEME } from './track-art.js';
import { eventIcon, GRADE_COLORS, hopOf, prizeIcon, stateSign } from './prize-icons.js';
import { DOOR_COLORS } from '../game/land-guide.js';

const TAG_FAR = 1050, TAG_NEAR = 70, TAG_Z = { rivale: 134, finale: 142, porta: 116, gemma: 92, cristalli: 104, pista: 112 };
/** Il segno di un varco: quello delle sue prove, o per una porta quello del mondo di là. */
const signFor = (g) => g.state ?? g.door.state;
const MAP = 92;                       // lato della mappa
const GREET_S = 3.2, GREET_Y = 100;   // il benvenuto sta sotto alla mappa: un nome lungo le finirebbe sopra

/** Sulla mappa le Coppe Gemma stanno fitte: segni piccoli, e chi si accavalla si scosta. → [{x, y, small}] nell'ordine di `gates`. */
function spread(gates, at, size) {
  const spots = gates.map((g) => { const [x, y] = at(g.x, g.y), small = g.kind === 'gemma'; return { x, y, small, r: small ? 4 : 5, edge: g.door ? 12 : 5 }; });   // `edge`: a destra di una porta ci sta il suo segno
  for (let n = 0, moved = true; moved && n < 200; n++) {
    moved = false;
    spots.forEach((a, i) => spots.slice(0, i).forEach((b) => {
      const dx = a.x - b.x, dy = a.y - b.y, need = a.r + b.r - 0.5, ox = need - Math.abs(dx), oy = need - Math.abs(dy);
      if (ox <= 0.01 || oy <= 0.01) return;
      moved = true;
      if (ox < oy) { const s = (dx < 0 ? -1 : 1) * ox / 2; a.x += s; b.x -= s; } else { const s = (dy < 0 ? -1 : 1) * oy / 2; a.y += s; b.y -= s; }
    }));
    for (const s of spots) { s.x = Math.max(4, Math.min(size - s.edge, s.x)); s.y = Math.max(4, Math.min(size - 5, s.y)); }
  }
  return spots.map(({ x, y, small }) => ({ x: Math.round(x), y: Math.round(y), small }));
}

/** Pianta di una terra larga `size`: strade chiare sui colori delle zone, acqua e vuoto lasciati liberi. */
function buildMap(track, size) {
  let x0 = GRID, y0 = GRID, x1 = 0, y1 = 0;
  const { inside, surf, region, regions } = track, pit = (s) => s === SURF.VOID || s === SURF.WATER;
  for (let y = 0; y < GRID; y += 4) for (let x = 0; x < GRID; x += 4) { const k = y * GRID + x; if (inside[k] && !pit(surf[k])) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
  const k = Math.max(x1 - x0, y1 - y0) / (size - 6), ox = (x0 + x1) / 2 - (size / 2) * k, oy = (y0 + y1) / 2 - (size / 2) * k;
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d'), th = [track.theme, ...regions.map((r) => r.theme)].map((n) => THEME[n] ?? THEME.prato);
  canvas.width = canvas.height = size;
  const kind = (x, y) => { // la superficie più importante sotto un pixel: le strade sottili non devono sparire
    let best = -1, at = 0;
    for (let v = 0; v < 1; v += 0.34) for (let u = 0; u < 1; u += 0.34) {
      const gx = Math.floor(ox + (x + u) * k), gy = Math.floor(oy + (y + v) * k), i = gy * GRID + gx;
      if (gx < 0 || gy < 0 || gx >= GRID || gy >= GRID || !inside[i]) continue;
      const s = surf[i], r = pit(s) ? 0 : s === SURF.OFFROAD || s === SURF.WALL ? 1 : s === SURF.ROAD ? 3 : 2;
      if (r > best) { best = r; at = region[i]; }
    }
    return [best, at];
  };
  const grid = Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x) => kind(x, y)));
  const wet = surf.includes(SURF.WATER);
  const shore = (x, y) => { for (let v = -4; v <= 4; v++) for (let u = -4; u <= 4; u++) if (u * u + v * v < 20 && land(x + u, y + v)) return true; return false; };
  const land = (x, y) => (grid[y]?.[x]?.[0] ?? -1) > 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [r, z] = grid[y][x];
    if (land(x, y)) g.fillStyle = r === 3 ? C.cream : r === 2 ? '#8fd4ea' : (x + y) & 1 ? th[z].ground : th[z].dark;
    else if (land(x - 1, y) || land(x + 1, y) || land(x, y - 1) || land(x, y + 1)) g.fillStyle = r === 0 && wet ? '#8fd4ea' : C.ink;
    else if (r === 0 && wet && shore(x, y)) g.fillStyle = '#2f78b8';
    else continue;
    g.fillRect(x, y, 1, 1);
  }
  const at = (x, y) => [Math.round((x / CELL - ox) / k), Math.round((y / CELL - oy) / k)];
  return { canvas, at, spots: spread(track.gates, at, size) };
}

export function createLandHud(app) {
  const { art, input, renderer, chrome, flow } = app;
  let map = null, track = null, guide = null, name = '', t = 0, first = false, shake = 0, card = { k: 0, g: null }, drove = 0;
  const small = { font: 'small', shadow: null };
  const calm = () => app.save.options.calm;
  const width = (s, font = 'small') => Math.ceil(art.measure(s, { font }));

  /** Il pulsante che apre i varchi, come lo vede chi gioca adesso. */
  function drawButton(ctx, x, y) {
    if (input.device === 'touch') return 0;
    const pad = input.device === 'pad', label = pad ? padCap('LB', input.padKind) : chrome.keyLabel(0, 'item'), color = pad && padInk('LB', input.padKind);
    keycap(ctx, art, label, x, y, color ? { color } : {});
    return capWidth(art, label);
  }

  /** Scheda del varco vicino: nome, prove con quello che si è preso, e come si entra: fermandosi, o subito col tasto. */
  function drawCard(ctx, g, dt, { k: full, spent }, time) {
    if (g) card.g = g;
    card.k = Math.max(0, Math.min(1, card.k + (g ? dt : -dt) * 7));
    shake = Math.max(0, shake - dt * 3);
    if (card.k <= 0 || !card.g) return;
    const q = card.g, rows = q.events ? (q.open ? q.events.filter((e) => e.open) : q.events.slice(0, 1)) : [], hop = hopOf(time, calm(), 1);
    const lines = rows.map((e) => ({ e, sub: e.status, w: width(e.short) + 25 })), listW = lines.reduce((a, l) => a + l.w + 8, -8);
    const verb = q.door ? 'Attraversa' : rows.length > 1 ? 'Scegli la prova' : q.events?.[0].kind === 'rivale' ? 'Sfida' : 'Entra';
    const wait = q.door ? 'Fermati per attraversare' : rows.length > 1 ? 'Fermati per scegliere' : q.events?.[0].kind === 'rivale' ? 'Fermati per la sfida' : 'Fermati per entrare';
    const touch = input.device === 'touch';
    // Da spento (si è appena tornati, o si è chiusa la scelta) resta solo il tasto.
    const lead = spent ? '' : wait, text = touch ? `${spent ? 'Tocca' : 'o tocca'} OGG${spent ? `: ${verb.toLowerCase()}` : ''}` : spent ? verb : 'subito', lw = lead ? width(lead) + 8 : 0;
    // Ai lati stanno i premi e la mappa: la scheda non li copre, e una frase lunga va a capo.
    const only = lines.length === 1 || !q.events, most = W - 264, wrap = (str, color) => wrapText(art, str, most - 16, small).map((text) => ({ text, color }));
    const more = q.state === 'done' && q.events.find((e) => e.state === 'shut');   // fatto per ora: si dice che cosa apre il resto
    const body = !q.open ? wrap(q.events ? q.gate.why : q.door.why, C.orange) : only ? [...wrap(q.door ? ({ todo: 'In questo mondo c\'è una prova nuova', part: 'In questo mondo hai ancora prove da fare' }[q.door.state] ?? 'Porta verso un altro mondo') : lines[0].sub, C.cream), ...(q.events ? wrap(more ? `Altre prove qui: ${more.why[0].toLowerCase()}${more.why.slice(1)}` : `Premio: ${rows[0].prize}`, C.lilac) : [])] : [];
    const bw = Math.min(most, Math.max(150, width(q.name, 'big') + 46, ...body.map((l) => width(l.text) + 16), q.open && !only ? listW + 14 : 0, q.open ? lw + width(text) + (touch ? 12 : 44) : 0)), listH = q.open && !only ? 15 : 0, h = 24 + body.length * 11 + listH + (q.open ? 17 : 5);
    const x = Math.round((W - bw) / 2 + Math.sin(shake * 30) * shake * 5), y = Math.round((touch ? 26 : 6) - (1 - ease.out(card.k)) * (h + 10)), accent = q.open ? q.color : C.grey;
    board(ctx, x, y, bw, h, { accent, alpha: 0.94 });
    const iw = q.events && only ? 14 : 0, nw = width(q.name, 'big') + iw + (iw && q.open ? 13 : 0), nx = Math.round(x + (bw - nw) / 2);
    if (iw) { if (q.open) eventIcon(ctx, rows[0], nx, y + 9); else prizeIcon(ctx, 'lucchetto', nx, y + 9, { color: C.lilac }); }
    art.text(ctx, q.name, nx + iw, y + 7, { color: q.open ? C.white : C.sand, shadow: C.plum, font: 'big' });
    if (iw && q.open) stateSign(ctx, rows[0].state, nx + nw - 5, y + 13, { hop });
    let by = y + 25;
    for (const l of body) { art.text(ctx, l.text, x + bw / 2, by, { ...small, color: l.color, align: 'center' }); by += 11; }
    if (listH) {
      let lx = Math.round(x + (bw - listW) / 2);
      for (const { e, w } of lines) { eventIcon(ctx, e, lx, by); art.text(ctx, e.short, lx + 13, by + 1, { ...small, color: e.done ? C.sand : C.white }); stateSign(ctx, e.state, lx + w - 5, by + 4, { hop }); lx += w + 8; }
      by += 15;
    }
    if (q.open) {
      const bx = Math.round(x + bw / 2 - (lw + width(text) + (touch ? 0 : 18)) / 2);
      if (lead) art.text(ctx, lead, bx, by + 2, { ...small, color: C.yellow });
      const kw = drawButton(ctx, bx + lw, by);
      art.text(ctx, text, bx + lw + (kw ? kw + 4 : 0), by + 2, { ...small, color: lead ? C.sand : C.yellow });
      if (g && full > 0) rect(ctx, x + 3, y + h - 3, Math.round((bw - 6) * full), 2, C.white);
    }
  }

  /** Cartellini sopra i varchi in vista: nome, e ogni prova aperta col suo segno. Prima i più vicini, ma un varco chiuso cede il posto; chi si accavalla sale sopra l'altro, e se non ci sta si salta. */
  function drawTags(ctx, gates, mine, time) {
    const tags = [];
    for (const g of gates) {
      if (g === mine) continue;
      const p = renderer.project(0, g.x, g.y, TAG_Z[g.spec.kind] ?? 110);
      if (p.dist < TAG_NEAR || p.dist > TAG_FAR || p.sx < -20 || p.sx > W + 20) continue;
      tags.push({ g, p });
    }
    const far = ({ g, p }) => p.dist + ({ todo: 0, part: 80 }[signFor(g)] ?? (g.open ? 150 : 400));
    tags.sort((a, b) => far(a) - far(b));
    // Posti già presi da mappa, conti e benvenuto: un cartellino non ci finisce né sotto né sopra.
    const placed = [{ x: W - MAP - 4, y: 0, w: MAP + 4, h: MAP + 6 }, { x: 0, y: 0, w: 136, h: 37 }];
    if (first && t < GREET_S) placed.push({ x: 0, y: GREET_Y - 6, w: W, h: 50 });
    for (const { g, p } of tags) {
      // Da lontano basta il nome; anche da vicino, sotto a un varco alto: con due righe il cartellino ne coprirebbe la cima.
      const icons = (g.events ?? []).filter((e) => e.state !== 'shut'), plain = p.dist > 620 || p.sy < 28, many = icons.length > 1, step = many ? 25 : 11, iw = plain ? 0 : icons.length * step - (many ? 4 : 0), sign = signFor(g), sw = 12, w = Math.max(width(g.name) + sw, iw) + 10, h = (iw ? 12 : 0) + 12;
      const x = Math.round(Math.max(2, Math.min(W - w - 2, p.sx - w / 2)));
      const hit = (y) => placed.find((q) => x < q.x + q.w + 2 && x + w + 2 > q.x && y < q.y + q.h + 1 && y + h + 1 > q.y);
      let y = Math.round(Math.max(2, p.sy - h - 3)), under = hit(y);
      if (under && g.open) { y = under.y - h - 2; under = y < 2 || hit(y); }
      if (under) continue;
      placed.push({ x, y, w, h });
      ctx.globalAlpha = Math.min(1, (TAG_FAR - p.dist) / 160);
      chip(ctx, x, y, w, h, 'rgba(21,15,43,.82)', 2);
      rect(ctx, x + 3, y + h - 1, w - 6, 1, g.open ? g.color : C.grey);
      const nx = Math.round(x + (w - sw - width(g.name)) / 2);
      stateSign(ctx, sign, nx + 4, y + 6, { hop: hopOf(time, calm(), 1) });
      art.text(ctx, g.name, nx + sw, y + 2, { ...small, color: g.open ? C.cream : C.grey });
      // Più prove: il segno accanto a ognuna, perché la sola tinta del premio non basta a dire se c'è già.
      if (iw) icons.forEach((e, i) => { const ix = Math.round(x + (w - iw) / 2) + i * step + 1; eventIcon(ctx, e, ix, y + 12); if (many) stateSign(ctx, e.state, ix + 15, y + 16, { small: true }); });
      ctx.globalAlpha = 1;
    }
  }

  /** Una porta sulla mappa: del colore del mondo e col varco nero se è aperta, sprangata e grigia se è chiusa; col segno accanto se di là c'è qualcosa di nuovo o che resta. */
  function drawDoor(ctx, x, y, { open, color, door }, hop) {
    const grey = '#a8a1c4';
    rect(ctx, x - 2, y - 4, 5, 8, C.ink); rect(ctx, x - 3, y - 3, 7, 7, C.ink);
    rect(ctx, x - 1, y - 3, 3, 6, open ? color : grey); rect(ctx, x - 2, y - 2, 5, 5, open ? color : grey);
    if (open) rect(ctx, x - 1, y - 1, 3, 4, C.ink); else { rect(ctx, x - 2, y - 1, 5, 1, C.ink); rect(ctx, x - 2, y + 1, 5, 1, C.ink); }
    if (door.state === 'todo' || door.state === 'part') stateSign(ctx, door.state, x + 6, y, { small: true, hop });
  }

  function drawMap(ctx, me, gates, time) {
    const x = W - MAP - 4, y = 4, hop = hopOf(time, calm());
    ctx.drawImage(map.canvas, x, y);
    // I segni stanno sopra al ritratto: chi guida non copre mai lo stato di un varco, e la punta che dice dove guarda resta davanti a tutto.
    const [a, b] = map.at(me.x, me.y), px = x + Math.max(6, Math.min(MAP - 7, a)), py = y + Math.max(6, Math.min(MAP - 7, b));
    chip(ctx, px - 7, py - 7, 15, 15, C.ink, 3); chip(ctx, px - 6, py - 6, 13, 13, C.amber, 3);
    ctx.drawImage(face(art, me, 11), px - 5, py - 5, 11, 11);
    // Prima ciò che è spento, per ultimo ciò che è nuovo: dove si toccano resta sopra lui.
    for (const state of [undefined, 'shut', 'done', 'part', 'todo']) gates.forEach((g, i) => {
      if (g.state !== state) return;
      const s = map.spots[i];
      if (g.door) drawDoor(ctx, x + s.x, y + s.y, g, hop);
      else stateSign(ctx, state, x + s.x, y + s.y, { small: s.small, hop });
    });
    const tx = Math.round(px + Math.cos(me.ang) * 10), ty = Math.round(py + Math.sin(me.ang) * 10);
    rect(ctx, tx - 1, ty - 1, 3, 3, C.ink); rect(ctx, tx, ty, 1, 1, C.white);
  }

  /** Premi presi in questa terra e percentuale del Giro. */
  function drawCounts(ctx, land) {
    const list = guide.counts(land), y = 5;
    let x = 5;
    const w = list.reduce((a, c) => a + 14 + width(c.of > 1 ? `${c.n}/${c.of}` : '') + (c.of > 1 ? 6 : 2), 6);
    chip(ctx, x, y, w, 15, 'rgba(21,15,43,.78)', 2);
    x += 5;
    for (const c of list) {
      prizeIcon(ctx, c.kind, x, y + 3, { color: { trofeo: C.yellow, reliquia: GRADE_COLORS[c.grade], gettone: '#5bd67a', chiave: C.orange }[c.kind], on: c.n > 0 });
      x += 12;
      if (c.of > 1) x += art.text(ctx, `${c.n}/${c.of}`, x, y + 4, { ...small, color: c.n === c.of ? C.yellow : C.cream }) + 6; else x += 2;
    }
    const s = `Avventura ${guide.percent}%`, pw = width(s) + 10;
    chip(ctx, 5, y + 17, pw, 13, 'rgba(21,15,43,.78)', 2);
    art.text(ctx, s, 10, y + 20, { ...small, color: C.sand });
  }

  /** All'ingresso: il nome della terra, poi come si gioca finché non ci si è mossi un po'. */
  function drawGreeting(ctx, land, busy) {
    const accent = DOOR_COLORS[land];
    if (t < GREET_S && first && !busy) {
      const k = ease.out(t / 0.4) * (1 - ease.out((t - GREET_S + 0.4) / 0.4)), w = width(name, 'big') * 2 + 40, x = Math.round((W - w) / 2), y = Math.round(GREET_Y - (1 - k) * (GREET_Y + 34));
      chip(ctx, x - 3, y - 3, w + 6, 42, C.ink, 3); kerb(ctx, x, y, w, 4, t * 30, accent, C.cream); kerb(ctx, x, y + 32, w, 4, -t * 30, accent, C.cream);
      art.text(ctx, name, W / 2, y + 7, { color: C.white, shadow: C.plum, align: 'center', font: 'big', scale: 2 });
    }
    const touch = input.device === 'touch';     // col tocco in basso ci sono i comandi: la frase va in alto, dove poi scende la scheda del varco
    if (drove < 5 && t > 1 && !(touch && busy)) {
      const lines = wrapText(art, "Fermati davanti a un portale per entrare. In pausa trovi l'elenco delle prove.", touch ? W - 270 : W, small), w = Math.max(...lines.map((l) => width(l))) + 16, y = touch ? 26 : H - 22;
      ctx.globalAlpha = Math.min(1, (t - 1) * 2, (5 - drove) * 2);
      chip(ctx, (W - w) / 2, y, w, 5 + lines.length * 11, C.ink, 2); lines.forEach((l, i) => art.text(ctx, l, W / 2, y + 4 + i * 11, { ...small, color: C.cream, align: 'center' }));
      ctx.globalAlpha = 1;
    }
  }

  return {
    set guide(g) { guide = g; },
    reset(tr, g, land, { first: f }) {
      if (tr !== track) map = buildMap(tr, MAP);
      track = tr; guide = g; name = guide.door(land).title; t = 0; first = f; drove = f ? 0 : 9; shake = 0; card = { k: 0, g: null };
    },
    /** Chi guida ha premuto davanti a un varco chiuso. */
    refuse() { shake = 1; },
    /** `mine`: il varco vicino, o null; `pull`: {k: quanto è pieno l'anello, spent: spento finché non ci si allontana}. */
    draw(ctx, { frame, gates, mine, pull, time, dt, land }) {
      const [me] = frame.karts;
      t += dt;
      if (!mine && Math.abs(me.speed) > 60) drove += dt;
      drawTags(ctx, gates, mine, time);
      drawMap(ctx, me, gates, time);
      drawCounts(ctx, land);
      drawCard(ctx, mine, dt, pull, time);
      drawGreeting(ctx, land, !!mine);
    },
  };
}
