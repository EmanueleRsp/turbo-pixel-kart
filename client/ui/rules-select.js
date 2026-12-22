// Regole della gara singola e della battaglia.
import { C, board, ease } from './kit.js';
import { createFocus } from './focus.js';
import { drawMap, themeOf, nameOf } from './track-art.js';
import { SKILLS, classOf, battleBots } from '../game/setup.js';

export function createRulesSelect(app) {
  const { art, input, audio, chrome, scene, save, flow } = app;
  const nav = createFocus({ input, audio });
  let t = 0;
  const wrap = (v, a, b) => (v < a ? b : v > b ? a : v);

  function change(id, d) {
    const p = save.profile, max = 12 - flow.players;
    if (id === 'bots') p.bots = wrap(Math.min(p.bots, max) + d, 0, max);
    else if (id === 'battleBots') p.battleBots = wrap(battleBots(p.battleBots, flow.players) + d, battleBots(0, flow.players), max);
    else if (id === 'skill') p.skill = SKILLS[wrap(SKILLS.findIndex((s) => s.id === p.skill) + d, 0, SKILLS.length - 1)].id;
    else if (id === 'items') p.items = !p.items;
    else if (id === 'laps') p.laps = wrap(p.laps + d, 1, 7);
  }

  return {
    music: 'menu',
    enter() { t = 0; nav.sel = 'go'; },
    update(dt) {
      t += dt;
      const ev = nav.update();
      if (!ev) return;
      if (ev.type === 'back') { save.persist(); return app.go('track'); }
      if (ev.id === 'go' && ev.type === 'ok') { save.persist(); return flow.launch(); }
      if (ev.type === 'left' || ev.type === 'right') change(ev.id, ev.type === 'left' ? -1 : 1);
    },
    draw(ctx) {
      scene.draw(ctx);
      nav.begin();
      const p = save.profile, battle = flow.mode === 'battle', id = battle ? p.arenaId : p.trackId, max = 12 - flow.players, cls = classOf(p.cc);
      chrome.header(ctx, nav, battle ? 'Regole della battaglia' : 'Regole della gara', { accent: flow.accent, t, sub: `${flow.title}  ${cls.name}` });
      const x = Math.round(12 - (1 - ease.out(t / 0.25)) * 260), bots = battle ? battleBots(p.battleBots, flow.players) : Math.min(p.bots, max);
      const rows = [
        [battle ? 'battleBots' : 'bots', 'Avversari', bots === 0 ? 'Nessuno' : String(bots)],
        ['skill', 'Bravura', SKILLS.find((s) => s.id === p.skill).name, bots === 0],
        ...(battle ? [] : [['items', 'Oggetti', p.items ? 'Sì' : 'No'], ['laps', 'Giri', String(p.laps)]]),
      ];
      rows.forEach(([rid, label, value, off], i) => chrome.row(ctx, nav, rid, label, value, x, 42 + i * 28, 250, { off, h: 22 }));
      chrome.button(ctx, nav, 'go', 'Via!', x + 60, 42 + rows.length * 28 + 10, 130, 28, { font: 'big', color: C.orange });
      const th = themeOf(id);
      board(ctx, 280, 40, 190, 150, { accent: th.accent });
      drawMap(ctx, id, 288, 50, 174, 110, { mirror: cls.mirror && !battle, t });
      art.text(ctx, nameOf(id), 375, 170, { color: th.accent, shadow: C.ink, align: 'center', font: 'small' });
      chrome.footer(ctx, [['move', 'Riga'], ['side', 'Cambia'], ['ok', 'Conferma'], ['back', 'Indietro']]);
      nav.end();
    },
  };
}
