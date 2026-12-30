// Lo shiny fuori dal Garage: dire prima del via se la gara vale una casella, e festeggiarla quando arriva.
import { TRACKS, MAX_KARTS } from '/shared/constants.js';
import { shinyWorth, SHINY_TRACKS } from '/shared/progress/shiny.js';
import { shinyOf, wear, lookFor } from '/shared/garage.js';
import { C, W, H, face, rect, chip, board, ease, star, drawKart, shadowBlob, fitText } from './kit.js';
import { drawVeil } from './scenery.js';
import { standKart, tallOf } from './kart-stand.js';
import { createFocus } from './focus.js';
import { pilotOf } from './pilots.js';

export const SHINY_INK = '#7fe9ff';
const small = { shadow: null, font: 'small' };
/** Stella centrata su (cx, cy), a pixel doppi se `big`. */
function spark(ctx, cx, cy, color, big = false) {
  const k = big ? 2 : 1;
  ctx.save(); ctx.translate(Math.round(cx - 3.5 * k), Math.round(cy - 3.5 * k)); ctx.scale(k, k); star(ctx, 0, 0, true, color); ctx.restore();
}
const trackName = (id) => TRACKS.find((t) => t.id === id)?.name || '';

/**
 * La frase da mostrare prima del via, '' se la gara non vale. `tracks`: la pista, o le quattro di una coppa; `setup`: il resto
 * delle condizioni di shinyWorth. Conta solo ciò che manca a quel pilota: una casella già presa non si riprende. `brief`: senza il nome del pilota.
 */
export function shinyNote(account, char, tracks, setup, brief = false) {
  const worth = tracks.filter((trackId) => shinyWorth({ ...setup, trackId }));
  if (!account || !worth.length) return '';
  const { done, total } = shinyOf(account, char), name = brief ? '' : ` di ${pilotOf(char).name}`;
  if (done.length === total) return '';
  return worth.some((id) => !done.includes(id)) ? `Vale per lo shiny${name}: ${done.length} su ${total}` : `Casella shiny${name} già presa`;
}

/** Le condizioni di una stanza LAN: chi c'è adesso, più i bot che riempiono la griglia. */
export function roomSetup(settings, people) {
  return { cc: settings.cc, people, bots: Math.max(0, Math.min(MAX_KARTS, settings.fill) - people), skill: settings.skill };
}

/** Riga con la stellina azzurra; `x` è il bordo sinistro. */
export function drawShinyNote(ctx, art, text, x, y, w) {
  star(ctx, x, y, true, SHINY_INK);
  art.text(ctx, fitText(art, text, w - 12, { font: 'small' }), x + 11, y, { color: SHINY_INK, shadow: C.ink, font: 'small' });
}

/** Le caselle in fila; `fresh`: quella appena presa, che si accende con `k` da 0 a 1. `split`: posto lasciato in mezzo alla fila. */
function drawTiles(ctx, done, fresh, cx, y, k, split = 0) {
  const s = 18, gap = 5, n = SHINY_TRACKS.length, x0 = Math.round(cx - (n * (s + gap) - gap + split) / 2);
  SHINY_TRACKS.forEach((id, i) => {
    const x = x0 + i * (s + gap) + (i < n / 2 ? 0 : split), on = done.includes(id), now = id === fresh, grow = now ? Math.round((1 - k) * 7) : 0;
    chip(ctx, x - 1, y - 1, s + 2, s + 2, C.ink, 2); chip(ctx, x, y, s, s, C.plum, 2);
    if (!on || (now && k <= 0)) return;
    chip(ctx, x - grow, y - grow, s + grow * 2, s + grow * 2, now && k < 1 ? C.white : SHINY_INK, 2);
    spark(ctx, x + s / 2, y + s / 2, now && k < 1 ? SHINY_INK : C.white, true);
  });
}

const CARD_S = 4.2;
/**
 * Festa sopra alla tabella d'arrivo. Una casella: una scheda che si chiude da sola. L'ultima: il pilota cambia colore a tutto
 * schermo, e si può accendere subito. `watch(rewards)` va chiamata a ogni fotogramma: in LAN i premi arrivano dopo la tabella.
 */
export function createShinyParty(app) {
  const { art, input, audio, save, chrome } = app, nav = createFocus({ input, audio });
  let seen = null, now = null, t = 0, beats = 0;

  function open(reward, item) {
    const account = save.account(reward.account);
    now = { item, code: reward.account, seat: reward.seat, char: item.char, track: item.id, n: item.n, total: item.total, full: item.n >= item.total, done: shinyOf(account, item.char).done, body: account.profile.picks[Math.max(0, reward.seat)]?.body || account.profile.picks[0].body, look: { ...lookFor(account, item.char), shiny: false } };
    t = 0; beats = 0; nav.sel = 'wear';
  }
  const close = () => { now = null; input.flush(); };

  function drawCard(ctx) {
    const inn = ease.back(Math.min(1, t / 0.3)) - ease.out((t - CARD_S + 0.25) / 0.25), w = 296, h = 92, x = (W - w) / 2, y = Math.round(-h + (h + 84) * inn);
    board(ctx, x, y, w, h, { accent: SHINY_INK, alpha: 1 });
    ctx.drawImage(face(art, { char: now.char, ...now.look }, 32), x + 12, y + 13, 32, 32);
    art.text(ctx, 'Casella shiny!', x + 54, y + 13, { color: SHINY_INK, shadow: C.ink, font: 'big' });
    art.text(ctx, `${trackName(now.track)}: ${pilotOf(now.char).name} è a ${now.n} su ${now.total}`, x + 54, y + 32, { ...small, color: C.cream });
    drawTiles(ctx, now.done, now.track, W / 2, y + 60, Math.min(1, Math.max(0, (t - 0.55) / 0.25)));
  }

  function drawFull(ctx) {
    const cx = W / 2, turned = t > 1.5, flash = Math.max(0, 1 - Math.abs(t - 1.5) / 0.35);
    drawVeil(ctx, Math.min(0.9, t * 3));
    // Raggi a fasce, larghi e lenti: la luce arriva quando il pilota cambia colore.
    if (turned) for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + t * 0.25, len = 330 * ease.out((t - 1.5) / 0.5);
      ctx.fillStyle = i % 2 ? 'rgba(127,233,255,.20)' : 'rgba(255,255,255,.10)';
      ctx.beginPath(); ctx.moveTo(cx, 140); ctx.lineTo(cx + Math.cos(a) * len, 140 + Math.sin(a) * len); ctx.lineTo(cx + Math.cos(a + 0.26) * len, 140 + Math.sin(a + 0.26) * len); ctx.fill();
    }
    drawTiles(ctx, now.done, now.track, cx, 40, Math.min(1, Math.max(0, (t - 0.5) / 0.25)), 72);
    // Orecchie e cappelli alti salgono in mezzo alle due file di caselle, fin sotto al titolo.
    const { scale, by } = standKart(now.body, tallOf([0, 4, 8, 12, 16, 20].map((i) => art.kartAt(now.char, now.body, i, now.look))), { by: 196, top: 36, drop: 2 });
    shadowBlob(ctx, cx, by, 46 * scale);
    // Prima di dorso, com'è adesso; poi un giro intero coi colori nuovi.
    drawKart(ctx, art, { frames: [art.kartAt(now.char, now.body, turned ? 12 + (t - 1.5) * 7 : 12, { ...now.look, shiny: turned })] }, 0, cx, by, scale);
    if (turned) for (let i = 0; i < 14; i++) {
      const p = (t * 0.7 + i * 0.37) % 1, a = i * 2.4, r = 40 + p * 62;
      spark(ctx, cx + Math.cos(a) * r, 136 + Math.sin(a) * r * 0.7, i % 3 ? SHINY_INK : C.white, i % 4 === 0 && p < 0.6);
    }
    if (flash > 0 && !save.options.calm) { ctx.globalAlpha = flash * 0.8; rect(ctx, 0, 0, W, H, C.white); ctx.globalAlpha = 1; }
    const title = turned ? `${pilotOf(now.char).name} shiny!` : 'Hai vinto su tutte le piste…', drop = turned ? ease.back(Math.min(1, (t - 1.5) / 0.3)) : 1;
    art.text(ctx, title, cx, Math.round(-20 + 30 * drop), { color: turned ? SHINY_INK : C.cream, shadow: C.ink, align: 'center', font: 'big', scale: turned ? 2 : 1 });
    nav.begin();
    if (t > 2.4) {
      art.text(ctx, 'Puoi attivarlo e disattivarlo quando vuoi nel Garage.', cx, 219, { color: C.cream, shadow: C.ink, align: 'center', font: 'small' });
      chrome.button(ctx, nav, 'wear', 'Attiva adesso', cx - 146, 230, 140, 22, { color: SHINY_INK });
      chrome.button(ctx, nav, 'later', 'Più tardi', cx + 6, 230, 140, 22);
    }
    nav.end();
  }

  return {
    get open() { return !!now; },
    reset() { seen = null; now = null; },
    watch(rewards) {
      if (!rewards?.length || rewards === seen) return;
      seen = rewards;
      // Una gara la vince uno solo: di caselle ce n'è al massimo una. Un ospite non ne tiene.
      for (const r of rewards) { const item = r.account && r.items.find((i) => i.kind === 'shiny'); if (item) { open(r, item); return; } }
    },
    update(dt) {
      t += dt;
      const beat = (at, fn) => { if (t >= at && beats < at) { beats = at; fn(); } };
      if (!now.full) {
        beat(0.55, () => audio.sfx('stellainizio'));
        const m = input.menu(), p = input.pointer();
        if (t > CARD_S || (t > 0.9 && (m.ok || m.back || p.pressed))) close();
        return;
      }
      beat(0.5, () => audio.sfx('oggetto')); beat(1.5, () => { audio.sfx('stellainizio'); audio.sfx(`verso_${now.char}`); });
      if (t < 2.5) return;
      const ev = nav.update();
      if (!ev || (ev.type !== 'ok' && ev.type !== 'back')) return;
      if (ev.type === 'ok' && ev.id === 'wear') { save.update(now.code, (a) => wear(a, now.char, 'shiny', true)); audio.sfx('oggetto'); now.item.lit = true; }
      close();
    },
    draw(ctx) { if (now) (now.full ? drawFull : drawCard)(ctx); },
  };
}
