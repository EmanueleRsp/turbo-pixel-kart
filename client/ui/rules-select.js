// Regole della gara singola, dell'eliminazione, delle battaglie e della serata.
import { C, board, chip, ease, rect } from './kit.js';
import { createFocus } from './focus.js';
import { drawMap, themeOf, nameOf } from './track-art.js';
import { knockoutLaps } from '/shared/sim/rules/knockout.js';
import { TEAMS } from '/shared/constants.js';
import { NIGHT } from '/shared/night.js';
import { TEAM_MAX } from '/shared/net/teams.js';
import { teamMark } from './hud/teams.js';
import { shinyNote, drawShinyNote } from './shiny.js';
import { SKILLS, classOf, battleBots, knockoutBots, nightBots, teamSize } from '../game/setup.js';

const TITLES = { battle: 'Regole della battaglia', teams: 'Regole della battaglia', knockout: 'Regole dell\'eliminazione', night: 'Programma del torneo' };

export function createRulesSelect(app) {
  const { art, input, audio, chrome, scene, save, flow } = app;
  const nav = createFocus({ input, audio });
  let t = 0;
  const wrap = (v, a, b) => (v < a ? b : v > b ? a : v);
  const sides = () => flow.sides.slice(0, flow.players);

  function change(id, d) {
    const p = save.profile, max = 12 - flow.players;
    if (id === 'bots' && flow.mode === 'knockout') p.bots = wrap(knockoutBots(p.bots, flow.players) + d, 4 - flow.players, max);
    else if (id === 'bots' && flow.mode === 'night') p.bots = wrap(nightBots(p.bots, flow.players) + d * 2, nightBots(0, flow.players), max);
    else if (id === 'bots') p.bots = wrap(Math.min(p.bots, max) + d, 0, max);
    else if (id === 'battleBots') p.battleBots = wrap(battleBots(p.battleBots, flow.players) + d, battleBots(0, flow.players), max);
    else if (id === 'teamSize') p.teamSize = wrap(teamSize(p.teamSize, sides()) + d, teamSize(0, sides()), TEAM_MAX);
    else if (id.startsWith('side')) flow.sides[+id.slice(4)] ^= 1;
    else if (id === 'skill') p.skill = SKILLS[wrap(SKILLS.findIndex((s) => s.id === p.skill) + d, 0, SKILLS.length - 1)].id;
    else if (id === 'items') p.items = !p.items;
    else if (id === 'laps') p.laps = wrap(p.laps + d, 1, 7);
  }

  /** Le righe di ogni modalità: [id, etichetta, valore, spenta]. */
  function rowsOf() {
    const p = save.profile, { mode, players } = flow, skill = (off) => ['skill', 'Livello CPU', SKILLS.find((s) => s.id === p.skill).name, off], count = (n) => (n === 0 ? 'Nessuno' : String(n));
    if (mode === 'battle') { const n = battleBots(p.battleBots, players); return [['battleBots', 'Avversari', count(n)], skill(n === 0)]; }
    if (mode === 'night') return [['bots', 'Avversari', count(nightBots(p.bots, players))], skill(nightBots(p.bots, players) === 0)];
    if (mode === 'teams') {
      const n = teamSize(p.teamSize, sides());
      return [['teamSize', 'Squadre', `${n} contro ${n}`], skill(n * 2 === players), ...sides().map((s, i) => [`side${i}`, players > 1 ? `Squadra di G${i + 1}` : 'La tua squadra', TEAMS[s].name])];
    }
    const knockout = mode === 'knockout', bots = knockout ? knockoutBots(p.bots, players) : Math.min(p.bots, 12 - players);
    return [['bots', 'Avversari', count(bots)], skill(bots === 0), ['items', 'Oggetti', p.items ? 'Sì' : 'No'],
      knockout ? ['laps', 'Giri', String(knockoutLaps(bots + players)), true] : ['laps', 'Giri', String(p.laps)]];
  }

  /** Le quattro prove, in ordine: le piste restano una sorpresa. */
  function programme(ctx) {
    board(ctx, 280, 40, 190, 176, { accent: C.yellow });
    NIGHT.forEach((e, i) => {
      const y = 50 + i * 41, inn = ease.out((t - 0.1 - i * 0.07) / 0.25);
      ctx.globalAlpha = Math.max(0, inn);
      chip(ctx, 288, y, 17, 17, C.yellow, 2); art.text(ctx, String(i + 1), 297, y + 3, { color: C.ink, shadow: null, align: 'center', font: 'big' });
      art.text(ctx, e.name, 311, y + 1, { color: C.yellow, shadow: null, font: 'small' });
      e.brief.forEach((l, j) => art.text(ctx, l, 311, y + 12 + j * 10, { color: C.cream, shadow: null, font: 'small' }));
      if (i) rect(ctx, 288, y - 6, 174, 1, C.violet);
      ctx.globalAlpha = 1;
    });
  }

  return {
    music: 'menu',
    enter() { t = 0; nav.sel = 'go'; },
    update(dt) {
      t += dt;
      const ev = nav.update();
      if (!ev) return;
      if (ev.type === 'back') { save.persist(); return app.go(flow.mode === 'night' ? 'driver' : 'track'); }
      if (ev.id === 'go' && ev.type === 'ok') { save.persist(); return flow.launch(); }
      if (ev.type === 'left' || ev.type === 'right') change(ev.id, ev.type === 'left' ? -1 : 1);
    },
    draw(ctx) {
      scene.draw(ctx);
      nav.begin();
      const p = save.profile, { arena } = flow, id = arena ? p.arenaId : p.trackId, cls = classOf(p.cc);
      chrome.header(ctx, nav, TITLES[flow.mode] || 'Regole della gara', { accent: flow.accent, t, help: 'rules', sub: `${flow.title}  ${cls.name}` });
      const x = Math.round(12 - (1 - ease.out(t / 0.25)) * 260), rows = rowsOf(), step = rows.length > 5 ? 25 : 28;
      rows.forEach(([rid, label, value, off], i) => {
        const y = 42 + i * step;
        chrome.row(ctx, nav, rid, label, value, x, y, 250, { off, h: 22 });
        if (rid.startsWith('side')) teamMark(ctx, flow.sides[+rid.slice(4)], x + 169 + (nav.sel === rid ? 3 : 0), y + 7, 9);
      });
      chrome.button(ctx, nav, 'go', 'Via!', x + 60, 42 + rows.length * step + 10, 130, 28, { font: 'big', color: C.orange });
      if (flow.mode === 'night') programme(ctx);
      else {
        const th = themeOf(id);
        board(ctx, 280, 40, 190, 150, { accent: th.accent });
        drawMap(ctx, id, 288, 50, 174, 110, { mirror: cls.mirror && !arena, t });
        art.text(ctx, nameOf(id), 375, 170, { color: th.accent, shadow: C.ink, align: 'center', font: 'small' });
        // Da soli si sa chi corre; in compagnia ognuno ha il suo pilota, e la casella la prende chi vince.
        const note = flow.mode !== 'single' || flow.players > 1 ? '' : shinyNote(save.active, flow.pick(0).char, [id], { cc: cls.cc, laps: p.laps, people: 1, bots: Math.min(p.bots, 12 - flow.players), skill: p.skill });
        // Con un nome lungo la targhetta cresce verso sinistra: il conto delle caselle si legge sempre.
        if (note) { const w = Math.max(190, Math.ceil(art.measure(note, { font: 'small' })) + 20); rect(ctx, 470 - w, 194, w, 14, C.ink); drawShinyNote(ctx, art, note, 474 - w, 197, w - 6); }
      }
      chrome.footer(ctx, [['move', 'Riga'], ['side', 'Cambia'], ['ok', 'Conferma'], ['back', 'Indietro']]);
      nav.end();
    },
  };
}
