// Podio della coppa: i primi tre salgono sui gradini, coriandoli e trofeo.
import { GIRO_OPEN } from '/shared/constants.js';
import { C, W, rect, chip, board, kerb, ease, star, RANK_COLORS } from './kit.js';
import { createPodiumShow, PODIUM_DONE } from './podium-art.js';
import { createFocus } from './focus.js';
import { classOf, PLAYER_COLORS } from '../game/setup.js';

export function createPodium(app) {
  const { art, input, audio, chrome, scene, flow } = app;
  const nav = createFocus({ input, audio });
  const show = createPodiumShow(app);
  let t = 0, cup = null, night = false, trophy = null, isBest = false, pays = {}, pay = null, people = [], others = [], many = false;

  const seatOf = (d) => +d.id.slice(1) - 1;
  const tint = (d) => (many ? PLAYER_COLORS[seatOf(d)] : C.yellow);

  return {
    music: 'podio',
    enter() {
      t = 0; night = flow.night;
      scene.set('tramonto');
      cup = flow.cup;   // la tendina disegna ancora il podio quando il flusso ha già chiuso la coppa
      trophy = flow.trophy; isBest = flow.trophyIsBest; pays = GIRO_OPEN ? flow.cupPays : {}; pay = trophy && pays[seatOf(trophy.driver)];
      people = cup.standings().map((r, i) => ({ r, i })).filter((e) => !e.r.driver.bot);
      many = people.length > 1; others = people.filter((e) => e.i > 2 || (e.r.driver !== trophy?.driver && pays[seatOf(e.r.driver)]));
      show.enter(cup.standings().map((r) => r.driver), !!trophy || (night && people[0].i < 3));
      nav.sel = 'end';
    },
    update(dt) {
      t += dt;
      show.update(dt, t);
      const ev = nav.update();
      if (ev?.type === 'ok' && t > 1) { if (t < PODIUM_DONE) t = PODIUM_DONE; else flow.endCup(); }
    },
    draw(ctx) {
      scene.draw(ctx);
      nav.begin();
      chrome.header(ctx, nav, cup.cup.name, { accent: C.yellow, back: false, t, sub: classOf(cup.cls).name });
      const mid = trophy ? 292 : W / 2;   // col trofeo il podio si fa da parte per lasciargli posto a sinistra
      show.draw(ctx, t, mid, tint);
      if (t > 2.6) {
        const inn = ease.out((t - 2.6) / 0.3), y = Math.round(34 - (1 - inn) * 90), foot = pay ? 110 : 96;
        if (trophy) {
          board(ctx, 12, y, 122, pay ? 106 : 92, { accent: RANK_COLORS[trophy.rank - 1], alpha: 0.95 });
          const img = art.cup(cup.cup.id, trophy.rank), k = Math.max(1, Math.floor(50 / img.height));
          ctx.drawImage(img, Math.round(73 - (img.width * k) / 2), y + 57 - img.height * k, img.width * k, img.height * k);
          for (let s = 0; s < 3; s++) star(ctx, 58 + s * 12, y + 61, s < trophy.stars);
          art.text(ctx, `Trofeo ${['d\'oro', 'd\'argento', 'di bronzo'][trophy.rank - 1]}`, 73, y + 70, { color: RANK_COLORS[trophy.rank - 1], shadow: null, align: 'center', font: 'small' });
          if (many) {
            const who = `Lo vince ${trophy.driver.name}`, w = Math.ceil(art.measure(who, { font: 'small' })) + 10;
            chip(ctx, 12, y + foot, Math.max(122, w), 14, tint(trophy.driver), 2);
            art.text(ctx, who, 12 + Math.max(122, w) / 2, y + foot + 3, { color: C.ink, shadow: null, align: 'center', font: 'small' });
            const low = { shadow: null, font: 'small' };
            let top = y + foot + 18;
            for (const o of others) {
              // Chi prende monete ha una riga in più: quante ne entrano e quante ne ha adesso.
              const got = pays[seatOf(o.r.driver)], h = got ? 27 : 14;
              chip(ctx, 12, top, 122, h, C.ink, 2); rect(ctx, 14, top + 2, 3, h - 4, tint(o.r.driver));
              art.text(ctx, o.r.driver.name, 22, top + 3, { ...low, color: C.cream });
              art.text(ctx, `${o.i + 1}°`, 128, top + 3, { ...low, color: C.lilac, align: 'right' });
              if (got) {
                ctx.drawImage(art.icon('moneta', 12), 21, top + 13, 12, 12); art.text(ctx, `+${got.n}`, 35, top + 15, { ...low, color: C.yellow });
                art.text(ctx, `Monete: ${got.total}`, 128, top + 15, { ...low, color: C.lilac, align: 'right' });
              }
              top += h + 2;
            }
          }
          art.text(ctx, isBest ? `Nuovo! ${trophy.points} punti` : `${trophy.points} punti`, 73, y + 81, { color: C.cream, shadow: null, align: 'center', font: 'small' });
          if (pay) {
            const small = { shadow: null, font: 'small' }, plus = `+${pay.n}`, sum = `Monete: ${pay.total}`, w = Math.ceil(art.measure(plus, small)), lx = Math.round(73 - (w + 23 + art.measure(sum, small)) / 2);
            ctx.drawImage(art.icon('moneta', 12), lx, y + 91, 12, 12); art.text(ctx, plus, lx + 15, y + 93, { ...small, color: C.yellow }); art.text(ctx, sum, lx + w + 23, y + 93, { ...small, color: C.lilac });
          }
        } else {
          kerb(ctx, 0, y + 4, W, 24, 0, C.ink, C.ink);
          const me = others[0];
          const line = night && !me && !many ? (people[0].i === 0 ? `Torneo vinto con ${people[0].r.points} punti!` : `Sul podio: ${people[0].i + 1}° con ${people[0].r.points} punti`) : '';
          art.text(ctx, line || (many ? (night ? people : others).map((o) => `G${o.r.driver.id.slice(1)}: ${o.i + 1}° con ${o.r.points} punti`).join('    ') : me ? `${me.i + 1}° con ${me.r.points} punti: ${me.i < 5 ? 'il podio era vicino, riprova!' : 'ci vuole una rivincita!'}` : 'Coppa conclusa'), W / 2, y + 12, { color: C.cream, shadow: null, align: 'center', font: 'small' });
        }
        chrome.button(ctx, nav, 'end', 'Continua', W / 2 - 60, 244, 120, 21, { color: C.orange });
      } else nav.zone('end', 0, 0, 0, 0);
      nav.end();
    },
  };
}
