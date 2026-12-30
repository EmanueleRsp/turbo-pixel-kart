// Quanto si vede bene una gara in rete: errore di previsione, distanza tra ciò che si mostra e il vero, fluidità.
import { PILOTI } from '../own.js';
import { fileURLToPath } from 'node:url';
import { createRace } from '../../shared/sim/race.js';
import { createGameServer } from '../../server/app.js';
import { STAGE } from '../../shared/net/protocol.js';
import { createLagProxy } from '../../tools/net-lag-proxy.mjs';
import { createTestClient } from './client.js';
import { sleep, until } from './helpers.js';

const pct = (list, p) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };
const mean = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);

export async function measureRace({ net = null, clients = 2, fill = 8, seconds = 10, track = 'prato', mode = 'gara', settings = {}, port = 0 }) {
  const app = createGameServer({ root: fileURLToPath(new URL('../../', import.meta.url)), sim: { createRace } });
  const at = await app.listen(port, '127.0.0.1');
  const proxy = net ? createLagProxy({ target: at, ...net }) : null;
  const door = proxy ? await proxy.listen() : at;
  const list = [];
  try {
    for (let i = 0; i < clients; i++) list.push(await createTestClient(door, { name: `G${i}`, char: PILOTI[[0, 1, 3, 4][i % 4]] }).join());
    list[0].send({ t: 'settings', s: { fill, track, mode, ...settings } });
    await sleep(150 + (net?.delay || 0) * 2);
    list[0].send({ t: 'start', force: true });
    await until(() => app.room.stage === STAGE.RACE, 25000, 'via');
    const { match } = app.room, truth = new Map(), step = match.step.bind(match);
    match.step = () => { step(); truth.set(match.race.tick, match.race.karts.map((k) => ({ x: k.x, y: k.y, vx: k.vx, vy: k.vy, r: k.respawnT }))); };
    const own = [], others = [], jumps = [], ownJumps = [], lag = [];
    let last = null, frames = 0, stale = 0;
    const c = list[0];
    const me = c.session.localIdxs[0];
    c.onFrame = (f, s) => {
      frames++;
      if (s.race.phase === 'countdown') return;
      if (/lenta/.test(s.notice)) stale++;
      const t = f.time * 60, now = performance.now();
      lag.push(match.race.tick - t);
      const pose = f.karts.map((k) => ({ x: k.x, y: k.y }));
      setTimeout(() => { // la verità di quel tick può non esistere ancora: il client è avanti
        const a = truth.get(Math.floor(t)), b = truth.get(Math.floor(t) + 1), q = t - Math.floor(t);
        if (!a || !b) return;
        pose.forEach((p, i) => {
          if (a[i].r > 0 || Math.hypot(a[i].x - b[i].x, a[i].y - b[i].y) > 40) return;
          (i === me ? own : others).push(Math.hypot(p.x - (a[i].x + (b[i].x - a[i].x) * q), p.y - (a[i].y + (b[i].y - a[i].y) * q)));
        });
      }, 600);
      if (last && now - last.now < 60) f.karts.forEach((k, i) => {
        // Uno scatto è uno spostamento che la velocità non spiega.
        const dt = (now - last.now) / 1000, d = Math.hypot(k.x - last.pose[i].x - k.vx * dt, k.y - last.pose[i].y - k.vy * dt);
        if (!k.respawnT) (i === me ? ownJumps : jumps).push(d);
      });
      last = { now, pose };
    };
    await until(() => match.race.phase === 'racing', 9000 + (net?.delay || 0) * 10, 'verde');
    const b0 = c.bytesIn, s0 = c.session.predictor.stats, n0 = { ...s0 }, t0 = performance.now(), ev0 = c.events.length;
    Object.assign(s0, { n: 0, sum: 0, max: 0, over2: 0 });
    Object.assign(app.room.ticker.stats, { ticks: 0, busy: 0, worst: 0, dropped: 0 });
    const cpu0 = process.cpuUsage();
    await sleep(seconds * 1000);
    const secs = (performance.now() - t0) / 1000, cpu = process.cpuUsage(cpu0), st = { ...app.room.ticker.stats };
    const out = {
      n0, frames, stale, bytesPerSec: (c.bytesIn - b0) / secs, events: c.events.slice(ev0),
      tickMs: st.busy / st.ticks, worstMs: st.worst, dropped: st.dropped, ticksPerSec: st.ticks / secs, processCpu: (cpu.user + cpu.system) / 1e6 / secs,
      rtt: c.session.rtt, delay: c.session.clock.delay, lead: c.session.clock.lead,
      predict: { mean: s0.sum / s0.n, max: s0.max, over2: s0.over2 / s0.n, n: s0.n },
    };
    await sleep(700);
    out.own = { p50: pct(own, 0.5), p95: pct(own, 0.95), max: pct(own, 1), n: own.length };
    out.others = { mean: mean(others), p50: pct(others, 0.5), p95: pct(others, 0.95), max: pct(others, 1), n: others.length };
    out.ownJump = { p95: pct(ownJumps, 0.95), p99: pct(ownJumps, 0.99), max: pct(ownJumps, 1) };
    out.jump = { p95: pct(jumps, 0.95), p99: pct(jumps, 0.99), max: pct(jumps, 1) };
    out.behind = mean(lag);
    out.clients = list; out.match = match;
    return out;
  } finally { for (const c of list) c.stop(); await proxy?.close(); await app.close(); }
}
const f1 = (o) => Object.entries(o).map(([k, v]) => `${k} ${typeof v === 'number' ? +v.toFixed(2) : v}`).join(', ');
export function report(name, m) {
  console.log(`${name}: RTT ${m.rtt.toFixed(0)} ms, anticipo ${m.lead.toFixed(1)} tick, ${(m.bytesPerSec / 1024).toFixed(1)} KiB/s per client, tick ${m.tickMs.toFixed(3)} ms (max ${m.worstMs.toFixed(1)}), ${m.ticksPerSec.toFixed(1)} tick/s, persi ${m.dropped}
   previsione {${f1(m.predict)}}  a video: proprio {${f1(m.own)}} altri {${f1(m.others)}}
   scatti: proprio {${f1(m.ownJump)}} altri {${f1(m.jump)}}  mostrato indietro di ${m.behind.toFixed(1)} tick, fermo ${m.stale}/${m.frames}`);
}
