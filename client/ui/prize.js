// I premi del Grande Giro, uno per scena: trofeo, reliquia, gettone, chiave, gemma, kart, articoli del Garage e titoli. Poi ciò che si è aperto.
import { CHARACTERS, GEMS, GIRO_PRIZES, KARTS, LANDS, LETTERS, RELIC_GRADES, RELIC_PRIZES, TRACKS, FINAL_NAME } from '/shared/constants.js';
import { articleOf, wear } from '/shared/garage.js';
import { trackPreview } from '/shared/track/index.js';
import { C, W, H, board, chip, rect, ride, drawKart, shadowBlob, ease, stamp, wrapText } from './kit.js';
import { standKart, tallOf } from './kart-stand.js';
import { createFocus } from './focus.js';
import { drawVeil } from './scenery.js';
import { themeOf } from './track-art.js';
import { prizeIcon, GRADE_COLORS } from './prize-icons.js';
import { arrow, bossSign } from './story.js';
import { statRow, STATS } from './pilots.js';
import { DOOR_COLORS, GEM_COLORS, denName, landName } from '../game/land-guide.js';
import { giroWords } from '../game/own.js';
import { titleName } from '/shared/progress/feats.js';
import { tokenGoal, tokenHint, trophyCount, trophyGoal } from '/shared/giro/words.js';

const OPEN_AT = 0.9;               // quando il varco si accende
const PLAIN = ['prove'];             // pagine senza varco, solo da leggere
const nameIn = (list, id) => list.find((e) => e.id === id)?.name ?? '';
const TONES = { trofeo: () => C.yellow, reliquia: (p) => GRADE_COLORS[p.n], gettone: (p) => GEM_COLORS[p.color], chiave: () => C.orange, gemma: (p) => GEM_COLORS[p.id], kart: () => C.teal, articolo: () => C.pink, titolo: () => GRADE_COLORS[3] };
/** Di chi è un articolo che non si vende. */
const ownersOf = (id) => {
  const gives = (e) => e.prize && id === `${e.prize.kind}:${e.prize.id}`, relic = RELIC_PRIZES.find(gives);
  return relic ? `porta le 12 reliquie ${relic.grade === 2 ? 'almeno a oro' : 'a platino'}` : GIRO_PRIZES.some(gives) ? "vince tutte le prove dell'Avventura" : 'vince questa gemma';
};
const HEADS = {
  trofeo: () => 'Trofeo!', reliquia: (p) => `Reliquia ${p.n === 2 ? "d'" : 'di '}${RELIC_GRADES[p.n - 1]}!`, gettone: (p) => (p.color === 'viola' ? 'Gettone viola!' : 'Gettone TPK!'), chiave: () => 'La chiave è tua!',
  gemma: (p) => `${nameIn(GEMS, p.id)}!`, kart: (p) => `${nameIn(KARTS, p.id)} è ${['tinozza', 'fornace'].includes(p.id) ? 'tua' : 'tuo'}!`, articolo: (p) => `${articleOf(p.id).name}!`,
  titolo: (p) => `${titleName(p.id)}!`,
};
const LEFT = {
  trofeo: trophyCount, reliquia: (p) => nameIn(TRACKS, p.id), chiave: (p) => giroWords.chiave(p)[0],
  gettone: tokenGoal,
  gemma: (p) => `${p.n} su ${p.total}`, kart: () => 'Lo trovi nella scelta del kart, in ogni modalità', articolo: (p) => `Non si vende: ce l'ha solo chi ${ownersOf(p.id)}`,
  titolo: (p) => (GIRO_PRIZES.some((e) => e.title?.id === p.id) ? `Hai vinto la rivincita con ${FINAL_NAME}` : 'Hai tutte e 12 le reliquie di platino'),
};

/** Le prove facoltative: simbolo, colore, nome, come si fanno, che cosa danno. */
const TRIALS = [
  ['reliquia', '#6ac8ff', 'Corse reliquia', 'Tre giri contro il tempo: rompi le casse per fermarlo', `Con 12 reliquie si apre la rivincita con ${FINAL_NAME}`],
  ['gettone', '#5bd67a', 'Sfide TPK', `Raccogli ${LETTERS.slice(0, -1).join(', ')} e ${LETTERS.at(-1)} e arriva primo`, 'Con 4 gettoni di un colore si apre una Coppa Gemma nel Mondo 1'],
  ['cristalli', '#c07cff', 'Sfida cristalli', 'Raccogli 20 cristalli in tempo ed evita le casse TNT', 'Con 3 gettoni viola si apre la Coppa Gemma viola nel Mondo 1'],
];

/** Come la terra disegna quel varco: stesse figure, già pronte se ci si è appena passati. */
function gateSpec({ kind, id, again }, open) {
  if (kind === 'porta') return { kind, id, color: DOOR_COLORS[id], open };
  const color = kind === 'pista' ? themeOf(id).accent : kind === 'gemma' ? GEM_COLORS[id] : kind === 'rivale' ? '#ff7a6a' : '#ff9a4a';
  return { kind, id, theme: kind === 'pista' ? id : undefined, color, open, state: !open ? 'shut' : again ? 'part' : 'todo', won: kind === 'finale' && again, keys: kind === 'finale' ? LANDS.length - (open || again ? 0 : 1) : undefined, shape: kind === 'pista' ? trackPreview(id).pts : undefined };
}


export function createPrizeScreen(app) {
  const { art, input, audio, chrome, scene, save, flow } = app;
  const nav = createFocus({ input, audio });
  let t = 0, job = null, pages = [], n = 0, beat = 0, sprite = null, bits = null, earned = '';

  /** `prizes` e `opened` da client/game/campaign.js; `next()`: dove si va alla fine; `again`: rifare subito la prova, o null. */
  function enter(params) {
    // Tornando dal giro di prova si riprende dalla stessa scena.
    if (params) { job = params; pages = [...job.prizes.map((p) => ({ prize: p })), ...job.opened.map((o) => ({ gate: o }))]; n = 0; }
    scene.set('notte'); show(n);
  }
  function show(i) {
    n = i; t = 0; beat = 0; sprite = null; bits = null;
    const { prize: p, gate: g } = pages[n];
    earned = p?.kind === 'titolo' ? `Il titolo «${titleName(p.id)}» è tuo: lo scegli dal Profilo` : '';
    if (p?.kind === 'kart') sprite = ride(art, { ...flow.rider(0), body: p.id });
    if (p?.kind === 'articolo') { const a = articleOf(p.id); sprite = ride(art, { ...flow.rider(0), [a.kind]: a.value }); if (a.kind === 'party') bits = art.party(a.value); }
    if (g && !PLAIN.includes(g.kind)) { art.gate(gateSpec(g, false)); art.gate(gateSpec(g, true)); }
    g?.shown?.();
    nav.sel = actions()[0].id;
    input.flush();
  }
  const forward = () => { if (n + 1 < pages.length) show(n + 1); else job.next(); };

  function use() {
    const { prize: p } = pages[n], code = flow.giro.code;
    if (p.kind === 'kart') { flow.pick(0).body = p.id; save.persist(); app.toast(`Da adesso corri con ${nameIn(KARTS, p.id)}`); }
    else { const a = articleOf(p.id); save.update(code, (acc) => wear(acc, flow.pick(0).char, a.kind, a.value)); app.toast(`${nameIn(CHARACTERS, flow.pick(0).char)} ora usa «${a.name}»`); }
    forward();
  }
  function actions() {
    const { prize: p } = pages[n], next = { id: 'next', label: 'Avanti', go: forward };
    if (p?.kind === 'kart') return [{ id: 'try', label: 'Provalo ora', go: () => flow.tryOut({ ...flow.rider(0), body: p.id }, () => app.go('prize')) }, { id: 'use', label: 'Corri con questo', go: use }, next];
    if (p?.kind === 'articolo') return [{ id: 'use', label: 'Mettilo subito', go: use }, next];
    // Riprovare subito farebbe perdere le scene dopo: si offre solo se non ce ne sono.
    if (p?.kind === 'reliquia' && job.again && n + 1 === pages.length) return [next, { id: 'again', label: `Riprova per ${p.n === 1 ? "l'oro" : 'il platino'}`, go: job.again }];
    return [next];
  }

  /** Raggi lenti dietro al premio. */
  function rays(ctx, cx, cy, color, k) {
    ctx.fillStyle = color;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + t * 0.2, r = 300 * k;
      ctx.globalAlpha = i % 2 ? 0.16 : 0.08;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.lineTo(cx + Math.cos(a + 0.28) * r, cy + Math.sin(a + 0.28) * r); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function bigIcon(ctx, kind, cx, cy, color, scale) {
    ctx.save(); ctx.translate(Math.round(cx - 4.5 * scale), Math.round(cy - 4.5 * scale)); ctx.scale(scale, scale); prizeIcon(ctx, kind, 0, 0, { color }); ctx.restore();
  }
  const title = (ctx, text, color, y = 34) => art.text(ctx, text, W / 2, Math.round(y - (1 - ease.back(Math.min(1, t / 0.35))) * 60), { color, shadow: C.ink, align: 'center', font: 'big', scale: 2 });
  const below = (ctx, text, y = 208, color = C.cream) => { const w = Math.ceil(art.measure(text, small)) + 20; chip(ctx, (W - w) / 2, y - 4, w, 16, C.ink, 2); art.text(ctx, text, W / 2, y, { ...small, color, align: 'center' }); };
  const small = { shadow: null, font: 'small' };

  function drawPrize(ctx, p) {
    const tone = TONES[p.kind](p), cy = 134, land = ease.back(Math.min(1, t / 0.45));
    rays(ctx, W / 2, cy, tone, ease.out((t - 0.3) / 0.5));
    let top = sprite ? 34 : 18;
    if (sprite) {
      const body = p.kind === 'kart' ? p.id : flow.rider(0).body, tall = tallOf(sprite.frames), { scale, by } = standKart(body, tall, { by: 186, top: 30, drop: 3 });
      if (by - tall * scale < 58) top = 6;                 // arriva in alto: sale il titolo
      shadowBlob(ctx, W / 2, by - 2, 48 * scale);
      drawKart(ctx, art, sprite, t * 6, W / 2, by - (1 - land) * 160, scale);
      if (bits) for (let i = 0; i < 30; i++) { const list = bits[i % bits.length], f = (t * (0.22 + (i % 5) * 0.03) + i * 0.377) % 1; ctx.drawImage(art.toCanvas(list[Math.floor(t * 9 + i) % list.length]), Math.round((i * 83) % W + Math.sin(t * 2 + i) * 8), Math.round(-12 + f * (H + 20))); }
      if (p.kind === 'kart') {
        const k = KARTS.find((e) => e.id === p.id), c = CHARACTERS.find((e) => e.id === flow.pick(0).char).stats;
        board(ctx, 88, 224 - 24, 304, 22, { alpha: 0.9 }); statRow(ctx, art, Object.fromEntries(STATS.map(([id]) => [id, c[id] + k.stats[id]])), 104, 203, 56, C.teal);
      } else below(ctx, LEFT[p.kind](p), 210);
    } else {
      const sp = art.prize(p.kind === 'titolo' ? (GIRO_PRIZES.some((e) => e.title?.id === p.id) ? 'trofeo' : 'reliquia') : p.kind, tone, t);
      const hint = p.kind === 'trofeo' ? trophyGoal(p) : p.kind === 'gettone' ? tokenHint(p) : earned, up = hint ? 10 : 0;   // con due righe si sale, per non toccare il pulsante
      const lift = p.kind === 'trofeo' ? up + 4 : 0, y = Math.round(180 - lift - (1 - land) * 160 + Math.sin(t * 2.2) * 2);   // la coppa è la più alta: lascia posto alla fila sotto
      shadowBlob(ctx, W / 2, 184 - lift, 76);
      ctx.drawImage(art.toCanvas(sp), Math.round(W / 2 - sp.ax), y - sp.ay);
      below(ctx, LEFT[p.kind](p), 208 - up);
      if (hint) below(ctx, hint, 214, C.sand);
      // Quanti ne mancano, in fila: il prossimo si vede già.
      if (p.total > 1 && p.kind !== 'reliquia') {
        const boss = p.kind === 'trofeo' ? 44 : 0, step = Math.min(22, 220 / p.total), x0 = W / 2 - ((p.total - 1) * step + boss) / 2 - 4, y1 = 192 - up;   // coi trofei di un mondo si arriva al suo boss
        for (let i = 0; i < p.total; i++) prizeIcon(ctx, p.kind, x0 + i * step, y1 - (i === p.n - 1 ? Math.abs(Math.sin(t * 4)) * 4 : 0), { color: tone, on: i < p.n });
        if (boss) { const x = x0 + (p.total - 1) * step + 16; arrow(ctx, x, y1 + 4, 14, p.n < p.total ? '#5a5278' : tone); bossSign(ctx, art, x + 20, y1 - 5, p.n >= p.total); }
      }
      if (p.kind === 'reliquia') RELIC_GRADES.forEach((_, i) => prizeIcon(ctx, 'reliquia', W / 2 - 34 + i * 30, 192, { color: GRADE_COLORS[i + 1], on: i < p.n }));
    }
    title(ctx, HEADS[p.kind](p), tone, top);
  }

  function drawGate(ctx, g) {
    const open = t > OPEN_AT, flash = Math.max(0, 1 - Math.abs(t - OPEN_AT) / 0.25);
    if (g.kind === 'prove') {
      title(ctx, 'Nuove prove!', C.yellow, g.first ? 22 : 34);
      // La prima volta si dice anche a che cosa servono; poi basta ricordare quali sono.
      const w = g.first ? 400 : 320, h = g.first ? 44 : 36, step = g.first ? 46 : 42, top = g.first ? 54 : 74;
      TRIALS.forEach(([kind, color, name, text, gives], i) => {
        const k = ease.back((t - 0.2 - i * 0.18) / 0.35), y = top + i * step, x = Math.round((W - w) / 2 + (1 - k) * 420);
        if (k <= 0) return;
        board(ctx, x, y, w, h, { accent: color, alpha: 0.95 }); bigIcon(ctx, kind, x + 24, y + h / 2 + 1, color, 2);
        art.text(ctx, name, x + 46, y + (g.first ? 6 : 7), { color: C.white, shadow: C.plum, font: 'big' }); art.text(ctx, text, x + 46, y + (g.first ? 21 : 22), { ...small, color: C.sand });
        if (g.first) art.text(ctx, gives, x + 46, y + 32, { ...small, color });
      });
      if (g.first) { below(ctx, 'Sono facoltative: la storia va avanti anche senza.', 197, C.yellow); below(ctx, 'Le trovi ai portali dei mondi di cui hai battuto il boss.', 213); } else below(ctx, `Ai portali del ${landName(g.id)}`);
      return;
    }
    const spec = gateSpec(g, open), color = spec.color, name = g.kind === 'pista' ? nameIn(TRACKS, g.id) : g.kind === 'porta' ? landName(g.id) : g.kind === 'gemma' ? `Coppa ${nameIn(GEMS, g.id)}` : g.again ? 'La rivincita' : denName(g.id);
    if (open) rays(ctx, W / 2, 130, color, ease.out((t - OPEN_AT) / 0.4));
    title(ctx, name, open ? color : C.lilac);
    const shake = open ? 0 : Math.sin(t * 50) * Math.max(0, t - 0.4) * 5, sp = art.gate(spec, t), img = art.toCanvas(sp), k = Math.min(1, 130 / art.gate(spec, 0).h);   // il segno che saltella sporge: la scala resta quella del primo fotogramma
    rect(ctx, 0, 198, W, 3, C.ink);
    ctx.drawImage(img, Math.round(W / 2 - (sp.ax ?? img.width / 2) * k + shake), Math.round(200 - img.height * k), Math.round(img.width * k), Math.round(img.height * k));
    if (flash > 0 && open && !save.options.calm) { ctx.globalAlpha = flash * 0.7; rect(ctx, 0, 0, W, H, C.white); ctx.globalAlpha = 1; }
    if (open) wrapText(art, g.text, 400, small).forEach((l, i) => below(ctx, l, 208 + i * 12));
  }

  return {
    music: 'podio',
    enter, get page() { return pages[n]; }, get left() { return pages.length - n - 1; },
    update(dt) {
      t += dt;
      const { gate: g } = pages[n], at = g ? (PLAIN.includes(g.kind) ? 0.2 : OPEN_AT) : 0.35;
      if (!beat && t > at) { beat = 1; audio.jingle(g ? (PLAIN.includes(g.kind) ? 'premio' : 'varco') : ['gemma', 'chiave', 'kart', 'titolo'].includes(pages[n].prize.kind) ? 'tesoro' : 'premio'); }
      // La prima pressione porta alla fine dell'animazione, così nessuno salta un premio senza averlo visto.
      const ev = nav.update();
      if (ev?.type !== 'ok') return;
      if (t < at + 0.35) { t = at + 0.35; return; }
      actions().find((a) => a.id === ev.id)?.go();
    },
    draw(ctx) {
      if (!pages.length) return;
      scene.draw(ctx); drawVeil(ctx, 0.45);
      const { prize, gate } = pages[n], acts = actions(), bw = acts.length > 1 ? 136 : 130, x0 = Math.round((W - (bw + 8) * acts.length + 8) / 2);
      if (prize) drawPrize(ctx, prize); else drawGate(ctx, gate);
      nav.begin();
      acts.forEach((a, i) => chrome.button(ctx, nav, a.id, a.label, x0 + i * (bw + 8), 229, bw, 21, i ? {} : { color: C.orange }));
      nav.end();
    },
  };
}
