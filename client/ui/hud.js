// HUD di gara sul canvas 480×270, disegnato dopo il renderer. Contratto: docs/CONTRATTI.md, sezione 6.
import { ITEMS, MODE, PHASE, RUSH, TICK } from '/shared/constants.js';
import { clamp } from '/shared/math.js';
import { POW, hasPow } from '/shared/sim/items/power.js';
import { eyesOf, seenBy } from '../game/veil.js';
import { layoutFor } from './hud/layout.js';
import { createInk } from './hud/ink.js';
import { buildMinimap, drawMinimap } from './hud/minimap.js';
import { drawRank, drawChips, drawTime, drawSlots, drawBoard, drawFeed, drawTag, drawCut, raceTicks } from './hud/widgets.js';
import { drawOverview } from './hud/overview.js';
import { drawTeamCall, drawTeamScore, teamName, teamResult } from './hud/teams.js';
import { drawDividers } from './split.js';
import { PLAYER_COLORS } from '../game/setup.js';
import { trialOn } from './hud/trials.js';
import { peopleColors } from '../game/people.js';
import { cutOf } from '/shared/sim/rules/knockout.js';
import { withItems } from '/shared/sim/rules/school.js';
import { drawSpeedLines, drawWarning, drawRivalWarning, rivalBehind, drawCrate, drawVeil, drawConfetti } from './hud/effects.js';
import { drawAway } from './hud/arrivals.js';
import { drawCountdown, drawLapNote, drawWrongWay, drawEliminated, drawFinishCard } from './hud/titles.js';
import { drawVoice } from './hud/voice.js';

const FEED_S = 3.3, CARD_S = 4.5, WARN_S = 0.42, NEW_S = 3;
const FAMOUS = ['corona', 'fulmine'];      // colpi che si raccontano anche quando riguardano altri

/** Mosse dei rivali senza un oggetto omonimo: con che icona si raccontano. */
const MOVE_ICONS = { scia: 'scia', bolla: 'bolla', carica: 'urto', gonfio: 'urto', cuscino: 'cuscino', onda: 'urto' };

const newView = () => ({
  rank: 0, rankFx: { t: 9, dir: 0 }, coins: 0, coinFx: 0, slotPop: [0, 0], balloonPop: 0, lap: null, warn: null,
  out: null, card: null, veil: 0, boost: 0, rush: 0, wrongT: 0, rows: {}, laps: [], feed: [], lapsBottom: 0, ink: createInk(), rivalAt: 0,
});

export function createHud(art) {
  let people = new Map(), track = null, states = [], turn = null, maps = new Map(), views = new Map(), feed = [], goT = null, time = 0, calm = false, touch = false, sawCountdown = false, voice = null;

  const aged = new Set();   // kart già fatti invecchiare in questo fotogramma
  const parties = new Map();
  const partyOf = (id) => { if (!parties.has(id)) parties.set(id, art.party?.(id).map((f) => f.map(art.toCanvas)) ?? null); return parties.get(id); };
  const stateOf = (idx) => { let v = views.get(idx); if (!v) views.set(idx, (v = newView())); return v; };
  /** Una mappa per versione della pista e per misura: al cambio è già pronta. */
  const mapOf = (size) => {
    for (const t of states) if (!maps.has(t) || !maps.get(t).has(size)) maps.set(t, (maps.get(t) || new Map()).set(size, buildMinimap(t, size, states)));
    return maps.get(track).get(size);
  };

  function useTrack(session) {
    const t = session.track;
    if (t === track) return;
    if (!states.includes(t)) { maps = new Map(); states = [...new Set([t, ...(session.states || [])])]; turn = null; }
    track = t;
  }
  /** Segni da far lampeggiare sulla mappa: quelli del cambio in arrivo o, per poco, di quello appena avvenuto. */
  const signalOf = (frame) => (frame.stateWarn > 0 && track.marks?.length ? { marks: track.marks, warn: true } : turn && turn.t < NEW_S && turn.marks.length ? { marks: turn.marks, warn: false } : null);

  function pushFeed(by, item, k, icon = item) {
    if (!ITEMS[icon] && icon === item && item !== 'fuori') return;             // urti con ostacoli e scenario: niente da raccontare
    // Lo stesso colpo può arrivare due volte (urto e fiammata dell'esplosione): una riga sola.
    if (feed.some((f) => f.by === by && f.k === k && f.item === icon && f.t < 0.5)) return;
    feed.push({ by, item: icon, k, t: 0 });
    if (feed.length > 6) feed.shift();
  }

  function onEvent(e, session) {
    const karts = session.race.karts, mine = (i) => session.localIdxs.includes(i), watching = !session.localIdxs.length;
    const st = e.k >= 0 ? stateOf(e.k) : null;
    switch (e.type) {
      case 'go': goT = 0; break;
      // Dall'evento e non dalla pista diversa: a chi entra a gara iniziata non deve lampeggiare sulla mappa un cambio di minuti prima.
      case 'trackChange': turn = { t: 0, marks: session.states?.[e.state - 2]?.marks || [] }; break;
      case 'itemHit':
        if (watching || mine(e.k) || mine(e.by) || FAMOUS.includes(e.item)) {
          // Il fulmine colpisce tutti insieme: una riga sola, per chi lo subisce da questo schermo.
          if (e.item !== 'fulmine' || mine(e.k)) pushFeed(e.by === e.k ? -1 : e.by, e.item, e.k, MOVE_ICONS[e.item]);
        }
        break;
      case 'rivalHit': if (watching || mine(e.k)) pushFeed(e.by, e.item, e.k, MOVE_ICONS[e.item] || (ITEMS[e.item] ? e.item : 'urto')); break;
      case 'steal': if (watching || mine(e.k) || mine(e.from)) pushFeed(e.k, 'fantasma', e.from); break;
      case 'ink': if (mine(e.k) && e.by >= 0) pushFeed(e.by, 'inchiostro', e.k); break;
      case 'crateOn': if (watching || mine(e.k) || mine(e.by)) pushFeed(e.by === e.k ? -1 : e.by, 'cassa', e.k); break;
      case 'cloudOn': if (watching || mine(e.k) || mine(e.by)) pushFeed(e.by === e.k ? -1 : e.by, 'ampolla', e.k); break;
      case 'lap': {
        if (trialOn(session.race) === 'crates') break;   // il tempo del giro non torna col cronometro che si ferma, e a che giro si è lo dice la bandierina
        st.laps.push(e.time);
        const others = st.laps.slice(0, -1), old = others.length ? Math.min(...others) : null;
        st.lap = { t: 0, n: e.lap, time: e.time, delta: old === null ? null : e.time - old, best: old !== null && e.time < old, final: false };
        break;
      }
      case 'finalLap': st.lap = { ...(st.lap || { n: 0, time: 0, delta: null, best: false }), t: 0, final: true }; break;
      case 'finish': st.card = { t: 0 }; st.lap = null; st.warn = null; break;
      case 'raceOver': if ([MODE.BATTLE, MODE.CRYSTALS].includes(session.race.config.mode)) for (const k of karts) { const v = stateOf(k.idx); v.card = { t: 0 }; v.out = null; } break;
      case 'eliminated': st.out = { t: 0, quit: !!e.quit, text: e.quit ? 'Fermo troppo a lungo' : karts[e.k].team != null ? `Ora tifa per la ${teamName(karts[e.k].team)}` : karts[e.k].rank ? `${karts[e.k].rank}° posto` : '' }; if (e.round || e.quit) pushFeed(-1, 'fuori', e.k); break;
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

  function drawView(ctx, frame, session, view, seconds) {
    const kart = frame.karts[view.kartIdx], mode = view.mode || 'chase';
    if (!kart || mode === 'flyover' || mode === 'podium') return;
    // Chi è fuori guarda gli altri: lo stesso kart può stare in più riquadri, e le sue scritte invecchiano una volta sola.
    const dt = aged.has(kart.idx) ? 0 : seconds;
    aged.add(kart.idx);
    const race = session.race, knockout = !!race.config.rules?.knockout, cut = knockout && frame.phase !== PHASE.FINISHED ? cutOf(race) : [], st = stateOf(view.kartIdx), L = layoutFor(view, { touch }), locals = session.localIdxs;
    advance(st, kart, dt);
    st.feed = feed; st.lapsBottom = 0;
    const order = orderOf(race, frame), battle = race.config.mode === MODE.BATTLE, trial = race.config.mode === MODE.TRIAL;
    const driving = !kart.finished && !kart.out && frame.phase !== PHASE.FINISHED;
    ctx.save();
    ctx.beginPath(); ctx.rect(view.x, view.y, view.w, view.h); ctx.clip();
    ctx.translate(view.x, view.y);
    ctx.imageSmoothingEnabled = false;

    if (!calm && driving) drawSpeedLines(ctx, L.w, L.h, Math.max(st.boost, st.rush * RUSH.lines), time);
    if (driving) st.ink.draw(ctx, L.w, L.h, kart.inkT || 0, dt, frame.tick + kart.idx * 131, hasPow(kart, POW.inchiostro)); else st.ink.clear();

    const school = !!race.config.rules?.school;      // imparando si vede solo ciò che serve alla lezione
    if (track && !school) drawMinimap(ctx, art, mapOf(L.map.size), L, frame, order, locals, kart.idx, time, PLAYER_COLORS, signalOf(frame), people, (k) => seenBy(eyesOf(frame.karts, view), k));
    if (!trial && !school && order.length > 1 && trialOn(race) !== 'crystals') {   // i cristalli si raccolgono insieme: nessuna classifica
      if (kart.team != null) drawTeamScore(ctx, art, L, race, kart.team, st, dt); else if (!(L.compact && st.card && st.card.t < CARD_S && !view.guest)) drawRank(ctx, L, kart.rank, st.rankFx);   // nei riquadri piccoli il cartello d'arrivo lo copre a metà, e la posizione la dice già lui
      drawBoard(ctx, art, L, frame, order, locals.length ? locals : [kart.idx], st, dt, { cut, people, voice, blink: Math.floor(time * 5) % 2 });
    } else L.chips.x = L.compact ? 6 : 8;
    if (view.player !== undefined) L.chips.x += drawTag(ctx, art, L, view.player, PLAYER_COLORS);
    const chipsEnd = school ? 0 : drawChips(ctx, art, L, kart, st, race);
    if (cut.length && driving && frame.phase === PHASE.RACING) drawCut(ctx, art, L, chipsEnd, race, cut.includes(kart.idx), time);
    if (!school) drawTime(ctx, art, L, kart, frame, race, session, st);
    if (driving && !school && st.lap && !(view.guest && view.player !== undefined)) drawLapNote(ctx, art, L, st, calm);
    if (driving && (school ? withItems(race) : race.config.items !== false || trial || race.rule?.gifts?.length)) drawSlots(ctx, art, L, kart, st, race, time);
    drawFeed(ctx, art, L, frame, st, kart.idx, locals);

    if (driving) {
      const disc = st.warn ? drawWarning(ctx, art, L, st, kart, frame, !!view.lookBack, time) : null, rival = view.lookBack ? null : rivalBehind(kart, frame.karts, frame.entities);
      if (rival) drawRivalWarning(ctx, art, L, st, kart, rival, time, calm, disc); else st.rivalAt = 0;
      if (kart.crateN > 0) { drawCrate(ctx, art, L, kart, L.title.y, time); L.title.y += L.compact ? 24 : 32; }
      st.veil = kart.veilT > 0 ? Math.max(st.veil, kart.veilT) : 0;
      if (st.veil) { drawVeil(ctx, art, L, kart, L.title.y, st.veil, time, calm); L.title.y += L.compact ? 19 : 24; }
      if (kart.awayT > 0 && kart.idx === view.own) drawAway(ctx, art, L, kart, time); else if (st.wrongT > 0.5) drawWrongWay(ctx, L, time);
    }
    if (kart.team != null && frame.phase === PHASE.COUNTDOWN) drawTeamCall(ctx, art, L, kart.team, frame.countdown / TICK);
    if (st.out && (battle || knockout || st.out.quit)) drawEliminated(ctx, art, L, st.out);
    if (st.card && st.card.t < CARD_S) {
      // A squadre chi era già fuori vince o perde coi suoi: il cartello è il proprio, anche se si guarda un altro.
      const mine = kart.team != null ? frame.karts[view.own] ?? kart : kart, won = mine.team != null ? teamResult(race).win === mine.team : kart.rank === 1;
      if (won && !(trialOn(race) === 'crystals' && race.rule.left > 0) && !calm) drawConfetti(ctx, L.w, L.h, st.card.t, mine.party ? partyOf(mine.party) : null);
      if (!view.guest || mine !== kart) drawFinishCard(ctx, art, L, mine, frame, session, st);
    }
    if (voice) drawVoice(ctx, art, voice, L, frame.karts, touch);
    ctx.restore();
  }

  return {
    /** Mappa e classifica nel riquadro `area` che in tre giocatori resta libero. */
    drawOverview(ctx, frame, session, area) {
      useTrack(session);
      ctx.save();
      ctx.beginPath(); ctx.rect(area.x, area.y, area.w, area.h); ctx.clip();
      ctx.translate(area.x, area.y); ctx.imageSmoothingEnabled = false;
      drawOverview(ctx, art, mapOf(112), area, frame, orderOf(session.race, frame), session.localIdxs, PLAYER_COLORS, session.race, time, signalOf(frame), session.race.config.rules?.knockout && frame.phase !== PHASE.FINISHED ? cutOf(session.race) : []);
      ctx.restore();
    },
    /** `again`: un altro schermo dello stesso fotogramma, per cui il tempo è già passato. */
    draw(ctx, frame, session, viewList, dt, again = false) {
      if (!frame || !session) return;
      useTrack(session);
      if (!again) {
        time += dt;
        if (turn) turn.t += dt;
        for (const f of feed) f.t += dt;
        feed = feed.filter((f) => f.t < FEED_S);
        aged.clear();
      }
      for (const v of viewList) drawView(ctx, frame, session, v, dt);
      drawDividers(ctx, viewList.length);

      // Semaforo e «VIA!» una volta sola, a cavallo delle viste.
      const plain = viewList.some((v) => !v.mode || v.mode === 'chase');
      if (frame.phase === PHASE.COUNTDOWN) { sawCountdown = true; goT = null; if (plain) drawCountdown(ctx, bottomOf(viewList), frame.countdown, null); }
      else if (sawCountdown && goT === null && raceTicks({}, frame) > 90) sawCountdown = false;   // rientrato a gara iniziata: il via è passato
      else if (sawCountdown || goT !== null) {
        goT = (goT ?? 0) + (again ? 0 : dt);
        if (goT < 1.2 && plain) drawCountdown(ctx, bottomOf(viewList), 0, goT);
        if (goT > 1.2 && !again) sawCountdown = false;
      }
    },
    handleEvents(events, session) { for (const e of events || []) onEvent(e, session); },
    reset(newTrack, session = { track: newTrack }) {
      track = null; states = []; turn = null; useTrack(session);
      people = peopleColors(session.race?.config.players || []);
      views = new Map(); feed = []; goT = null; time = 0; sawCountdown = false;
    },
    /** Meno movimento: niente linee di velocità né coriandoli, e il rivale alle spalle non lampeggia. */
    setCalm(on) { calm = !!on; },
    /** Con i comandi a tocco tutto sale in alto, lontano dai pollici. */
    setTouch(on) { touch = !!on; },
    /** La chat vocale, se c'è: chi parla e lo stato del microfono si mostrano nell'HUD. */
    setVoice(v) { voice = v; },
  };
}
const orderOf = (race, frame) => (race.standings?.() ?? frame.karts.map((k) => k.idx).sort((a, b) => frame.karts[a].rank - frame.karts[b].rank)).filter((i) => frame.karts[i] && !frame.karts[i].isGhost);
const bottomOf = (list) => Math.max(...list.map((v) => v.y + v.h));
