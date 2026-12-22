// Podio della coppa: i primi tre salgono sui gradini, coriandoli e trofeo.
import { C, W, H, rect, chip, board, checker, kerb, ease, star, drawKart, shadowBlob, RANK_COLORS } from './kit.js';
import { createFocus } from './focus.js';
import { classOf, PLAYER_COLORS } from '../game/setup.js';

// Spostamenti dal centro: col trofeo il podio si fa da parte per lasciargli posto a sinistra.
const STEPS = [{ x: 0, h: 60, w: 92, at: 1.6 }, { x: -98, h: 44, w: 92, at: 1.0 }, { x: 98, h: 30, w: 92, at: 0.5 }];
const FLOOR = 214;

export function createPodium(app) {
  const { art, input, audio, chrome, scene, flow } = app;
  const nav = createFocus({ input, audio });
  let t = 0, cup = null, top = [], trophy = null, isBest = false, bits = [], fanfare = false, others = [], many = false;

  const spray = (n) => {
    for (let i = 0; i < n; i++) bits.push({
      x: Math.random() * W, y: -10 - Math.random() * 120, vx: (Math.random() - 0.5) * 20, vy: 34 + Math.random() * 46, p: Math.random() * 6,
      c: [C.red, C.yellow, C.teal, C.pink, C.blue, C.green][i % 6],
    });
  };

  const tint = (d) => (many ? PLAYER_COLORS[+d.id.slice(1) - 1] : C.yellow);

  return {
    music: 'podio',
    enter() {
      t = 0; fanfare = false; bits = [];
      scene.set('tramonto');
      cup = flow.cup;   // la tendina disegna ancora il podio quando il flusso ha già chiuso la coppa
      top = cup.standings().slice(0, 3).map((r) => ({ ...r, set: art.kart(r.driver.char, r.driver.body, r.driver.color) }));
      trophy = flow.trophy; isBest = flow.trophyIsBest;
      many = cup.standings().filter((r) => !r.driver.bot).length > 1;
      others = cup.standings().map((r, i) => ({ r, i })).filter((e) => !e.r.driver.bot && e.i > 2);
      nav.sel = 'end';
    },
    update(dt) {
      t += dt;
      if (!fanfare && t > 1.9) { fanfare = true; audio.jingle(trophy ? 'vittoria' : 'piazzamento'); spray(trophy ? 130 : 50); }
      if (trophy && t > 3 && bits.length < 130 && Math.random() < dt * 40) spray(1);
      for (const b of bits) { b.x += (b.vx + Math.sin(t * 3 + b.p) * 18) * dt; b.y += b.vy * dt; }
      bits = bits.filter((b) => b.y < H + 4);
      const ev = nav.update();
      if (ev?.type === 'ok' && t > 1) { if (t < 2.6) t = 2.6; else flow.endCup(); }
    },
    draw(ctx) {
      scene.draw(ctx);
      nav.begin();
      chrome.header(ctx, nav, cup.cup.name, { accent: C.yellow, back: false, t, sub: classOf(cup.cls).name });
      const mid = trophy ? 292 : W / 2;
      rect(ctx, mid - 158, FLOOR, 316, 8, C.ink); checker(ctx, mid - 156, FLOOR, 312, 6, 6, C.ink, C.cream);
      STEPS.forEach((step, i) => {
        if (!top[i]) return;
        const s = { ...step, x: mid + step.x };
        const up = ease.back((t - s.at) / 0.4), h = Math.round(s.h * Math.max(0, up)), y = FLOOR - h, x = s.x - s.w / 2;
        if (h <= 0) return;
        rect(ctx, x - 1, y - 1, s.w + 2, h + 1, C.ink);
        rect(ctx, x, y, s.w, h, C.plum); rect(ctx, x + s.w - 5, y, 5, h, C.night);
        // Il piano del gradino si vede dall'alto: i kart ci poggiano sopra con tutte e quattro le ruote.
        for (let r = 0; r < 20; r++) { const cut = Math.max(0, Math.round((14 - r) * 0.7)); rect(ctx, x + cut - 1, y - 12 + r, s.w - cut * 2 + 2, 1, C.ink); rect(ctx, x + cut, y - 12 + r, s.w - cut * 2, 1, r === 0 ? C.cream : RANK_COLORS[i]); }
        if (h > 26) art.text(ctx, String(i + 1), s.x, y + 13, { color: RANK_COLORS[i], shadow: C.ink, align: 'center', font: 'big' });
        const land = (t - s.at - 0.35) / 0.35;
        if (land > 0) {
          const hop = land < 1 ? (1 - land) * -90 : i === 0 && fanfare ? -Math.abs(Math.sin(t * 5)) * 7 : 0;
          shadowBlob(ctx, s.x, y - 2, 60);
          drawKart(ctx, art, top[i].set, i === 0 ? t * 5 : 14 + i * 3 + Math.sin(t * 2 + i) * 1.4, s.x, y - 4 + hop);
          if (land > 1) {
            const name = top[i].driver.name, w = Math.ceil(art.measure(name, { font: 'small' })) + 10;
            chip(ctx, s.x - w / 2, FLOOR + 9 , w, 13, top[i].driver.bot ? C.ink : tint(top[i].driver), 2);
            art.text(ctx, name, s.x, FLOOR + 12, { color: top[i].driver.bot ? C.cream : C.ink, shadow: null, align: 'center', font: 'small' });
          }
        }
      });
      for (const b of bits) rect(ctx, b.x, b.y, 2, Math.sin(t * 9 + b.p) > 0 ? 3 : 1, b.c);

      if (t > 2.6) {
        const inn = ease.out((t - 2.6) / 0.3), y = Math.round(34 - (1 - inn) * 90);
        if (trophy) {
          board(ctx, 12, y, 122, 92, { accent: RANK_COLORS[trophy.rank - 1], alpha: 0.95 });
          const img = art.cup(cup.cup.id, trophy.rank), k = Math.max(1, Math.floor(50 / img.height));
          ctx.drawImage(img, Math.round(73 - (img.width * k) / 2), y + 57 - img.height * k, img.width * k, img.height * k);
          for (let s = 0; s < 3; s++) star(ctx, 58 + s * 12, y + 61, s < trophy.stars);
          art.text(ctx, `Trofeo ${['d\'oro', 'd\'argento', 'di bronzo'][trophy.rank - 1]}`, 73, y + 70, { color: RANK_COLORS[trophy.rank - 1], shadow: null, align: 'center', font: 'small' });
          if (many) {
            const who = `Lo vince ${trophy.driver.name}`, w = Math.ceil(art.measure(who, { font: 'small' })) + 10;
            chip(ctx, 12, y + 96, Math.max(122, w), 14, tint(trophy.driver), 2);
            art.text(ctx, who, 12 + Math.max(122, w) / 2, y + 99, { color: C.ink, shadow: null, align: 'center', font: 'small' });
            others.forEach((o, i) => {
              chip(ctx, 12, y + 114 + i * 16, 122, 14, C.ink, 2); rect(ctx, 14, y + 116 + i * 16, 3, 10, tint(o.r.driver));
              art.text(ctx, o.r.driver.name, 22, y + 117 + i * 16, { color: C.cream, shadow: null, font: 'small' });
              art.text(ctx, `${o.i + 1}°`, 128, y + 117 + i * 16, { color: C.lilac, shadow: null, align: 'right', font: 'small' });
            });
          }
          art.text(ctx, isBest ? `Nuovo! ${trophy.points} punti` : `${trophy.points} punti`, 73, y + 81, { color: C.cream, shadow: null, align: 'center', font: 'small' });
        } else {
          kerb(ctx, 0, y + 4, W, 24, 0, C.ink, C.ink);
          const me = others[0];
          art.text(ctx, many ? others.map((o) => `G${o.r.driver.id.slice(1)}: ${o.i + 1}° con ${o.r.points} punti`).join('    ') : me ? `${me.i + 1}° con ${me.r.points} punti: ${me.i < 5 ? 'il podio era a un passo, riprova!' : 'ci vuole una rivincita!'}` : 'Coppa conclusa', W / 2, y + 12, { color: C.cream, shadow: null, align: 'center', font: 'small' });
        }
        chrome.button(ctx, nav, 'end', 'Continua', W / 2 - 60, 244, 120, 21, { color: C.orange });
      } else nav.zone('end', 0, 0, 0, 0);
      nav.end();
    },
  };
}
