// HUD di gara sul canvas 480×270, disegnato dopo il renderer. Contratto: docs/CONTRATTI.md, sezione 6.
import { ITEMS, MODE, PHASE, RUSH } from '/shared/constants.js';
import { clamp } from '/shared/math.js';
import { layoutFor } from './hud/layout.js';
import { createInk } from './hud/ink.js';
import { buildMinimap, drawMinimap } from './hud/minimap.js';
import { drawRank, drawChips, drawTime, drawSlots, drawBoard, drawFeed, drawTag } from './hud/widgets.js';
import { drawOverview } from './hud/overview.js';
import { drawDividers } from './split.js';
import { PLAYER_COLORS } from '../game/setup.js';
import { drawSpeedLines, drawWarning, drawConfetti } from './hud/effects.js';
import { drawCountdown, drawLapFlash, drawWrongWay, drawEliminated, drawFinishCard } from './hud/titles.js';

const FEED_S = 3.3, CARD_S = 4.5, WARN_S = 0.42;
const FAMOUS = ['corona', 'fulmine'];      // colpi che si raccontano anche quando riguardano altri

const newView = () => ({
  rank: 0, rankFx: { t: 9, dir: 0 }, coins: 0, coinFx: 0, slotPop: [0, 0], balloonPop: 0, lap: null, warn: null,
  out: null, card: null, boost: 0, rush: 0, wrongT: 0, rows: {}, laps: [], feed: [], lapsBottom: 0, ink: createInk(),
});

export function createHud(art) {
  let track = null, maps = new Map(), views = new Map(), feed = [], goT = null, time = 0, calm = false, touch = false, sawCountdown = false;

  const stateOf = (idx) => { let v = views.get(idx); if (!v) views.set(idx, (v = newView())); return v; };
  const mapOf = (size) => { let m = maps.get(size); if (!m) maps.set(size, (m = buildMinimap(track, size))); return m; };

  function useTrack(t) { if (t !== track) { track = t; maps = new Map(); } }

  function pushFeed(by, item, k) {
    if (!ITEMS[item]) return;             // urti con ostacoli e scenario: niente da raccontare
    // Lo stesso colpo può arrivare due volte (urto e fiammata dell'esplosione): una riga sola.
    if (feed.some((f) => f.by === by && f.k === k && f.item === item && f.t < 0.5)) return;
    feed.push({ by, item, k, t: 0 });
    if (feed.length > 6) feed.shift();
  }

  function onEvent(e, session) {
    const karts = session.race.karts, mine = (i) => session.localIdxs.includes(i), watching = !session.localIdxs.length;
    const st = e.k >= 0 ? stateOf(e.k) : null;
    switch (e.type) {
      case 'go': goT = 0; break;
      case 'itemHit':
        if (watching || mine(e.k) || mine(e.by) || FAMOUS.includes(e.item)) {
          // Il fulmine colpisce tutti insieme: una riga sola, per chi lo subisce da questo schermo.
          if (e.item !== 'fulmine' || mine(e.k)) pushFeed(e.by === e.k ? -1 : e.by, e.item, e.k);
        }
        break;
      case 'steal': if (watching || mine(e.k) || mine(e.from)) pushFeed(e.k, 'fantasma', e.from); break;
      case 'ink': if (mine(e.k) && e.by >= 0) pushFeed(e.by, 'inchiostro', e.k); break;
      case 'lap': {
        st.laps.push(e.time);
        const others = st.laps.slice(0, -1), old = others.length ? Math.min(...others) : null;
        st.lap = { t: 0, n: e.lap, time: e.time, delta: old === null ? null : e.time - old, best: old !== null && e.time < old, final: false };
        break;
      }
      case 'finalLap': st.lap = { ...(st.lap || { n: 0, time: 0, delta: null, best: false }), t: 0, final: true }; break;
      case 'finish': st.card = { t: 0 }; st.lap = null; st.warn = null; break;
      case 'raceOver': if (session.race.config.mode === MODE.BATTLE) for (const k of karts) { const v = stateOf(k.idx); v.card = { t: 0 }; v.out = null; } break;
      case 'eliminated': st.out = { t: 0 }; break;
      case 'balloonLost': st.balloonPop = 0.35; break;
      case 'itemGot': st.slotPop[e.slot ?? (karts[e.k]?.items[0]?.id === e.item ? 0 : 1)] = 0.45; break;
      case 'redWarning': if (st.warn?.kind !== 'blue' || st.warn.t > WARN_S) st.warn = { kind: 'red', t: 0, dist: e.dist }; break;
      case 'blueWarning': st.warn = { kind: 'blue', t: 0, dist: e.dist }; break;
      default:
    }
  }

  /** Invecchia le animazioni e raccoglie i cambi che si leggono dallo stato, così valgono anche senza eventi. */
  function advance(st, kart, dt) {
    if (st.rank !== kart.rank) { st.rankFx = { t: st.rank ? 0 : 9, dir: st.rank ? st.rank - kart.rank : 0 }; st.rank = kart.rank; } else st.rankFx.t += dt;
    if (kart.coins !== st.coins) { st.coinFx = kart.coins > st.coins ? 0.6 : -0.6; st.coins = kart.coins; }
    st.coinFx = st.coinFx > 0 ? Math.max(0, st.coinFx - dt) : Math.min(0, st.coinFx + dt);
    st.slotPop = st.slotPop.map((v) => Math.max(0, v - dt));
    st.balloonPop = Math.max(0, st.balloonPop - dt);
    for (const key of ['lap', 'warn', 'out', 'card']) if (st[key]) st[key].t += dt;
    if (st.lap && st.lap.t > 3) st.lap = null;
    if (st.warn && st.warn.t > WARN_S) st.warn = null;
    if (st.card && st.card.t > CARD_S) st.card = { t: CARD_S + 1 };
    // Il contromano si mostra solo se dura: un testacoda non deve far lampeggiare il cartello.
    st.wrongT = kart.wrongWay && !kart.finished ? st.wrongT + dt : 0;
    const target = kart.boostT > 0 || kart.bulletT > 0 ? 1 : 0;
    st.boost += (target - st.boost) * (1 - Math.exp(-dt * (target ? 18 : 7)));
    const rush = clamp((Math.abs(kart.speed || 0) - RUSH.from) / (RUSH.full - RUSH.from), 0, 1);
    st.rush += (rush - st.rush) * (1 - Math.exp(-dt * 4));
  }

  function drawView(ctx, frame, session, view, dt) {
    const kart = frame.karts[view.kartIdx], mode = view.mode || 'chase';
    if (!kart || mode === 'flyover' || mode === 'podium') return;
    const race = session.race, st = stateOf(view.kartIdx), L = layoutFor(view, { touch }), locals = session.localIdxs;
    advance(st, kart, dt);
    st.feed = feed; st.lapsBottom = 0;
    const order = orderOf(race, frame), battle = race.config.mode === MODE.BATTLE, trial = race.config.mode === MODE.TRIAL;
    const driving = !kart.finished && !kart.out && frame.phase !== PHASE.FINISHED;
    ctx.save();
    ctx.beginPath(); ctx.rect(view.x, view.y, view.w, view.h); ctx.clip();
    ctx.translate(view.x, view.y);
    ctx.imageSmoothingEnabled = false;

    if (!calm && driving) drawSpeedLines(ctx, L.w, L.h, Math.max(st.boost, st.rush * RUSH.lines), time);
    if (driving) st.ink.draw(ctx, L.w, L.h, kart.inkT || 0, dt, frame.tick + kart.idx * 131); else st.ink.clear();

    if (track) drawMinimap(ctx, art, mapOf(L.map.size), L, frame, order, locals, kart.idx, time, PLAYER_COLORS);
    if (!trial && order.length > 1) {
      drawRank(ctx, L, kart.rank, st.rankFx);
      drawBoard(ctx, art, L, frame, order, locals.length ? locals : [kart.idx], st, dt);
    } else L.chips.x = L.compact ? 6 : 8;
    if (view.player !== undefined) L.chips.x += drawTag(ctx, art, L, view.player, PLAYER_COLORS);
    drawChips(ctx, art, L, kart, st, race);
    drawTime(ctx, art, L, kart, frame, race, session, st);
    if (driving && (race.config.items !== false || trial)) drawSlots(ctx, art, L, kart, st);
    drawFeed(ctx, art, L, frame, st, kart.idx, locals);

    if (driving) {
      if (st.warn) drawWarning(ctx, art, L, st, kart, frame, !!view.lookBack, time);
      if (st.wrongT > 0.5) drawWrongWay(ctx, L, time);
      else if (st.lap) drawLapFlash(ctx, art, L, st);
    }
    if (st.out && battle) drawEliminated(ctx, L, st.out.t);
    if (st.card && st.card.t < CARD_S) {
      if (kart.rank === 1 && !calm) drawConfetti(ctx, L.w, L.h, st.card.t);
      drawFinishCard(ctx, art, L, kart, frame, session, st);
    }
    ctx.restore();
  }

  return {
    /** Mappa e classifica nel riquadro `area` che in tre giocatori resta libero. */
    drawOverview(ctx, frame, session, area) {
      useTrack(session.track);
      ctx.save();
      ctx.beginPath(); ctx.rect(area.x, area.y, area.w, area.h); ctx.clip();
      ctx.translate(area.x, area.y); ctx.imageSmoothingEnabled = false;
      drawOverview(ctx, art, mapOf(112), area, frame, orderOf(session.race, frame), session.localIdxs, PLAYER_COLORS, session.race, time);
      ctx.restore();
    },
    draw(ctx, frame, session, viewList, dt) {
      if (!frame || !session) return;
      useTrack(session.track);
      time += dt;
      for (const f of feed) f.t += dt;
      feed = feed.filter((f) => f.t < FEED_S);
      for (const v of viewList) drawView(ctx, frame, session, v, dt);
      drawDividers(ctx, viewList.length);

      // Semaforo e «VIA!» una volta sola, a cavallo delle viste.
      const plain = viewList.some((v) => !v.mode || v.mode === 'chase');
      if (frame.phase === PHASE.COUNTDOWN) { sawCountdown = true; goT = null; if (plain) drawCountdown(ctx, bottomOf(viewList), frame.countdown, null); }
      else if (sawCountdown || goT !== null) {
        goT = (goT ?? 0) + dt;
        if (goT < 1.2 && plain) drawCountdown(ctx, bottomOf(viewList), 0, goT);
        if (goT > 1.2) sawCountdown = false;
      }
    },
    handleEvents(events, session) { for (const e of events || []) onEvent(e, session); },
    reset(newTrack) {
      track = null; useTrack(newTrack);
      views = new Map(); feed = []; goT = null; time = 0; sawCountdown = false;
    },
    /** Meno movimento: niente linee di velocità né coriandoli. */
    setCalm(on) { calm = !!on; },
    /** Con i comandi a tocco la minimappa sale in alto a destra, lontano dai pulsanti. */
    setTouch(on) { touch = !!on; },

  };
}
const orderOf = (race, frame) => (race.standings?.() ?? frame.karts.map((k) => k.idx).sort((a, b) => frame.karts[a].rank - frame.karts[b].rank)).filter((i) => frame.karts[i] && !frame.karts[i].isGhost);
const bottomOf = (list) => Math.max(...list.map((v) => v.y + v.h));
