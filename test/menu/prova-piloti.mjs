// Tutti i piloti su tutti i kart nelle schermate vere, a testa nuda e col cappello più alto: a parità di kart la scala è una sola e
// nessuna punta esce dallo schermo. Lascia una griglia per schermata, da guardare.
// uso: node test/menu/prova-piloti.mjs [cartella-schermate]
import { IO } from '../own.js';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { run, root } from './browser-kit.mjs';
import { HATS } from '../../shared/constants.js';

const out = process.argv[2] || join(root, '.shots/piloti'), port = 4337;
const save = { v: 1, driving: 2, options: { music: 0, sfx: 0 }, profile: { picks: [{ char: IO, body: 'classico' }] } };

await run('Piloti grandi uguali', { port, out, save }, async (g) => {
  const { page } = g;
  await g.begin(() => g.key('Enter'));
  await page.evaluate(async () => {
    const { articleFor } = await import('/shared/garage.js'), { CHARACTERS, KARTS, KART_ANGLES } = await import('/shared/constants.js'), { createShinyParty } = await import('/ui/shiny.js'), { createCardView } = await import('/net/ui-card.js');
    const { app, screens } = tpk, { flow, input, art, save, ctx } = app, me = () => save.active, W = 480, H = 270;
    // Ogni disegno di un kart intero si annota: di chi è la tela lo dice lo sprite.
    const whole = new Map(), toCanvas = art.toCanvas, blit = ctx.drawImage.bind(ctx); let seen = [];
    art.toCanvas = (sp) => { const c = toCanvas(sp); if (sp.angle !== undefined || sp.ppu === 2.4) whole.set(c, sp); return c; };
    ctx.drawImage = (img, ...r) => { if (whole.has(img) && r.length === 4) seen.push({ scale: r[2] / img.width, y: r[1], sp: whole.get(img) }); blit(img, ...r); };
    const tip = ({ sp, y, scale }) => y + Math.floor(sp.px.findIndex((v) => v) / sp.w) * scale;
    const party = createShinyParty(app), card = createCardView({ ...app, stats: () => me().stats, onKick() {} });
    const seat = (n, char, body) => {
      input.seats.clear(); if (n > 1) ['k0', 'k1', 'p0', 'p1'].slice(0, n).forEach((d) => input.seats.join(d, 'Pad'));
      input.seated = flow.local = n > 1; flow.mode = 'single';
      for (let i = 0; i < 4; i++) Object.assign(flow.pick(i), { char, body });
    };
    const drive = (n) => (c, k) => { seat(n, c, k); screens.driver.enter(); for (let i = 0; i < 4; i++) flow.pick(i).body = k; screens.driver.update(0.4); screens.driver.draw(ctx); };
    const views = {
      scelta: drive(1), 'scelta-due': drive(2), 'scelta-quattro': drive(4),
      garage: () => { screens.garage.enter({ from: 'main' }); screens.garage.draw(ctx); },
      profilo: () => { screens.passport.enter(); screens.passport.draw(ctx); },
      premio: (c, k) => { screens.prize.enter({ prizes: [{ kind: 'kart', id: k }], opened: [], next() {}, again: null }); screens.prize.update(0.1); screens.prize.update(1); screens.prize.draw(ctx); },
      shiny: (c) => { party.reset(); party.watch([{ account: me().code, seat: 0, items: [{ kind: 'shiny', char: c, id: 'crinale', n: 12, total: 12 }] }]); party.update(0.6); party.update(1.4); party.draw(ctx); },
      account: () => { screens.accounts.enter(); screens.accounts.draw(ctx); },
      giro: () => { screens.giro.enter(); screens.giro.draw(ctx); },
      menu: () => { screens.main.enter(); screens.main.draw(ctx); },
      scheda: (c, k) => { card.show({ id: 1, name: 'Mariasofia', ...flow.rider(0), body: k }, { mine: true }); card.update(1); card.draw(ctx); },
    };
    globalThis.pilotGrid = (view, hat, crop) => {
      const [x, y, w, h] = crop, z = 0.5, sheet = document.createElement('canvas'), q = sheet.getContext('2d'), rows = [];
      sheet.width = CHARACTERS.length * w * z; sheet.height = KARTS.length * h * z;
      KARTS.forEach((k, r) => CHARACTERS.forEach((c, i) => {
        save.update(me().code, (a) => ({ garage: { ...a.garage, owned: hat ? [articleFor(c.id, 'hat', hat).id] : [], looks: { [c.id]: { hat } } } }));
        seat(1, c.id, k.id); seen = []; views[view](c.id, k.id);
        const list = seen.filter((e) => e.sp.h > 45); seat(1, c.id, k.id);
        rows.push({ kart: k.id, pilot: c.id, scale: list.map((e) => e.scale), top: Math.min(...list.map(tip)) });
        q.drawImage(ctx.canvas, x, y, w, h, i * w * z, r * h * z, w * z, h * z);
      }));
      return { rows, png: sheet.toDataURL().split(',')[1] };
    };
  });
  const views = { scelta: [224, 0, 256, 256], 'scelta-due': [0, 0, 240, 256], 'scelta-quattro': [0, 0, 240, 270], garage: [4, 30, 190, 224], profilo: [4, 50, 182, 204], premio: [120, 0, 240, 256], shiny: [100, 0, 280, 256], account: [222, 0, 250, 200], giro: [290, 0, 184, 190], menu: [240, 0, 240, 256], scheda: [36, 30, 150, 208] };
  for (const [view, crop] of Object.entries(views)) for (const hat of HATS.length ? ['', 'wizard'] : ['']) {
    const { rows, png } = await page.evaluate(([v, h, c]) => pilotGrid(v, h, c), [view, hat, crop]);
    writeFileSync(join(out, `${view}${hat ? '-cappello' : ''}.png`), Buffer.from(png, 'base64'));
    const scales = {};
    for (const e of rows) {
      assert.ok(e.scale.length, `${view}: ${e.pilot} su ${e.kart} non si vede`);
      for (const s of e.scale) { scales[e.kart] ??= s; assert.ok(Math.abs(scales[e.kart] - s) < 0.02, `${view}: ${e.pilot} su ${e.kart} a scala ${s}, gli altri ${scales[e.kart]}`); }
      assert.ok(e.top >= 0, `${view}${hat && ' col cappello'}: ${e.pilot} su ${e.kart} esce dallo schermo (${e.top})`);
    }
    if (!hat) console.log(view.padEnd(15), Object.entries(scales).map(([k, s]) => `${k} ${s.toFixed(3).replace(/0+$/, '')}`).join('  '));
  }
});
