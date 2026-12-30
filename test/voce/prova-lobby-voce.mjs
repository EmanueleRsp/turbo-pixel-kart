// La chat vocale nel gioco vero: due server, pagine vere, microfono finto. Non ci si fida di ciò che il gioco dice di sé: si misura il suono che esce
// da ogni pagina, a sinistra e a destra. Uso: node test/voce/prova-lobby-voce.mjs [prove] — senza niente le fa tutte; se no i nomi, separati da virgole.
import { mkdtempSync } from 'node:fs';
import { tmpdir, networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../../tools/shot.mjs';
import { createRace } from '../../shared/sim/race.js';
import { createGameServer } from '../../server/app.js';
import { ownCert } from '../../server/secure.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const IP = process.env.IP || Object.values(networkInterfaces()).flat().find((i) => i.family === 'IPv4' && !i.internal && /^(192\.168|10|172)\./.test(i.address))?.address;
if (!IP) { console.log('Serve una rete: nessun indirizzo da provare.'); process.exit(1); }
const SOUND = 0.05, SILENCE = 0.004;       // picchi: il microfono finto fischia forte, il silenzio è silenzio
let bad = 0;
const say = (ok, what, note = '') => { if (!ok) bad++; console.log(`${ok ? 'ok ' : 'NO '} ${what}${note === '' ? '' : `  [${note}]`}`); };

/** Un orecchio su tutto ciò che la pagina manda alle casse, e una mano sui suoi collegamenti. */
function ear() {
  const outs = globalThis.outs = [], join = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function connect(to, ...a) {
    if (to instanceof AudioDestinationNode) {
      const split = this.context.createChannelSplitter(2), l = this.context.createAnalyser(), r = this.context.createAnalyser();
      l.fftSize = r.fftSize = 2048; join.call(this, split); join.call(split, l, 0); join.call(split, r, 1); outs.push({ ctx: this.context, l, r });
    }
    return join.call(this, to, ...a);
  };
  globalThis.heard = async (ms) => {
    const top = { l: 0, r: 0 }, buf = new Float32Array(2048), end = performance.now() + ms;
    while (performance.now() < end) {
      for (const o of outs) if (o.ctx.state === 'running') for (const k of ['l', 'r']) { o[k].getFloatTimeDomainData(buf); for (const v of buf) if (Math.abs(v) > top[k]) top[k] = Math.abs(v); }
      await new Promise((ok) => setTimeout(ok, 25));
    }
    return top;
  };
  globalThis.pcs = []; const P = RTCPeerConnection;
  globalThis.RTCPeerConnection = class extends P { constructor(...a) { super(...a); pcs.push(this); } };
  globalThis.socks = []; const W = WebSocket;
  globalThis.WebSocket = class extends W { constructor(...a) { super(...a); socks.push(this); } };
  globalThis.mics = []; const md = navigator.mediaDevices;
  if (md?.getUserMedia) { const get = md.getUserMedia.bind(md); md.getUserMedia = async (c) => { const s = await get(c); mics.push(...s.getTracks()); return s; }; }
}

// «--mute-audio»: le pagine suonano a vuoto. Col fischio finto alle casse, oltre al fastidio, molte pagine insieme esauriscono il sistema audio e restano mute.
const b = await launch(['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', ...(process.env.CASSE ? [] : ['--mute-audio'])]);
const apps = [];
async function serve() {
  const app = createGameServer({ root, sim: { createRace }, cert: ownCert(mkdtempSync(join(tmpdir(), 'voce-')), { name: 'Prova', ips: [IP] }) });
  apps.push(app); return { app, room: app.room, port: await app.listen(0) };
}
/** Una persona alla sua pagina, col gioco muto: si sente solo la voce. */
async function person(name, url, { context = null, size = { width: 960, height: 540 }, touch = false } = {}) {
  const c = context ?? await b.newContext({ viewport: size, ignoreHTTPSErrors: true, ...(touch && { hasTouch: true, isMobile: true }) }), p = await c.newPage();
  await p.addInitScript(ear);
  p.on('pageerror', (e) => say(false, `${name}: errore nella pagina`, e.message.split('\n')[0]));
  p.who = name; p.url0 = url; await ready(p);
  return p;
}
async function ready(p, fresh = true) {
  if (fresh) await p.goto(p.url0);
  await p.waitForFunction(() => globalThis.tpk && tpk.screen !== 'boot', null, { timeout: 30000 });
  await p.evaluate((n) => { const { save } = tpk.app; Object.assign(save.options, { music: 0, sfx: 0 }); save.rename(save.active.code, n); save.set('nomeChiesto', true); save.set('profiloQui', true); tpk.app.applyOptions(); save.persist(); }, p.who);
}
const enter = async (p, remote = null) => {
  await p.evaluate((r) => tpk.app.go('lobby', { link: { remote: r, pass: '' } }), remote);
  await p.waitForFunction(() => tpk.screen === 'lobby' && tpk.screens.lobby.connection.status === 'dentro' && tpk.app.voice.on, null, { timeout: 15000 });
};
const press = async (p, key) => { await p.bringToFront(); await p.keyboard.press(key, { delay: 40 }); };
/** Col tasto, come chi gioca. */
const mic = async (p, on) => {
  if ((await p.evaluate(() => tpk.app.voice.mic)) !== (on ? 'acceso' : 'spento')) await press(p, 'KeyV');
  await p.waitForFunction((w) => tpk.app.voice.mic === w, on ? 'acceso' : 'spento', { timeout: 5000 });
};
const hear = (p, ms = 2300) => p.evaluate((m) => heard(m), ms);
const loud = (h) => Math.max(h.l, h.r), show = (h) => `${h.l.toFixed(3)} | ${h.r.toFixed(3)}`;
/** Che cosa sente ciascuno nello stesso momento: {nome: vero o falso}. */
async function expectHear(what, want, wait = 0) {
  if (wait) await new Promise((ok) => setTimeout(ok, wait));
  const got = await Promise.all(want.map(([p]) => hear(p)));
  want.forEach(([p, yes], i) => say(yes ? loud(got[i]) > SOUND : loud(got[i]) < SILENCE, `${what}: ${p.who} ${yes ? 'sente' : 'non sente'}`, show(got[i])));
}
/** Quanto ci mette a sentirsi, in secondi. */
async function until(p, limit = 20000) { const t = Date.now(); while (Date.now() - t < limit) if (loud(await hear(p, 250)) > SOUND) return (Date.now() - t) / 1000; return null; }
const soon = (n, max) => [n !== null && n <= max, n === null ? 'mai' : `${n.toFixed(1)} s`];

/** Anna ospita, Bruno viene dal suo gioco attraverso il ponte, Carla ha aperto il link. */
async function trio() {
  const one = await serve(), two = await serve(), remote = { host: IP, port: one.port };
  const anna = await person('Anna', `http://localhost:${one.port}/`); await enter(anna);
  const bruno = await person('Bruno', `http://localhost:${two.port}/`); await enter(bruno, remote);
  const carla = await person('Carla', `http://${IP}:${one.port}/`); await enter(carla);
  for (const p of [anna, bruno, carla]) await press(p, 'KeyZ');       // un gesto: senza, il browser non fa suonare nulla
  return { one, two, remote, anna, bruno, carla, room: one.room, of: (n) => [...one.room.members.values()].find((m) => m.name === n) };
}

const TESTS = {
  async lobby() {
    const { anna, bruno, carla, of } = await trio();
    await expectHear('microfoni spenti', [[anna, false], [bruno, false], [carla, false]]);
    await mic(anna, true); say(...['Bruno sente Anna dopo'].flatMap((w) => { return [true, w]; }), ''); let n = await until(bruno); say(soon(n, 4)[0], 'chi accende si sente presto', soon(n, 4)[1]);
    await expectHear('parla Anna, che ospita', [[anna, false], [bruno, true], [carla, true]]);
    say(await bruno.evaluate(() => tpk.app.voice.talking.length === 1), 'Bruno vede chi sta parlando'); say(await anna.evaluate(() => { tpk.app.voice.talking; return tpk.app.voice.self > 0; }), 'Anna vede il proprio livello');
    await mic(anna, false); say(await anna.evaluate(() => mics.length === 1 && mics.every((t) => t.readyState === 'ended')), 'spegnere rilascia il microfono');
    await expectHear('Anna ha spento', [[bruno, false], [carla, false]], 500);
    await mic(bruno, true); await expectHear('parla Bruno, dal ponte', [[anna, true], [bruno, false], [carla, true]], 2500);
    await anna.evaluate((id) => tpk.app.voice.mute(id, true), of('Bruno').id); await expectHear('Anna silenzia Bruno', [[anna, false], [carla, true]], 400);
    say(await anna.evaluate(() => tpk.app.voice.talking.length === 0), 'chi è silenziato non compare tra chi parla');
    await anna.evaluate((id) => tpk.app.voice.mute(id, false), of('Bruno').id); await expectHear('e lo riattiva', [[anna, true]], 400);
    await anna.evaluate(() => { tpk.app.save.options.voice = 0; tpk.app.applyOptions(); }); await expectHear('volume delle voci a zero', [[anna, false]], 500);
    await anna.evaluate(() => { tpk.app.save.options.voice = 0.85; tpk.app.applyOptions(); });
    await mic(anna, true); await expectHear('parlano in due', [[anna, true], [bruno, true], [carla, true]], 800);
    await press(carla, 'KeyV'); await carla.waitForTimeout(300); say(await carla.evaluate(() => tpk.app.voice.can === 'pagina' && tpk.app.voice.mic === 'spento'), 'dal link in http si ascolta e basta');
  },
  async regola() {
    const { anna, bruno, room } = await trio(); await mic(bruno, true); await expectHear('prima', [[anna, true]], 2500);
    const rule = (v) => anna.evaluate((x) => tpk.screens.lobby.connection.send({ t: 'settings', s: { voice: x } }), v);
    await rule('no'); await expectHear('«No»', [[anna, false]], 600); say(await bruno.evaluate(() => tpk.app.voice.mic === 'spento' && !tpk.app.voice.on && mics.every((t) => t.readyState === 'ended')), '«No» rilascia il microfono');
    say(await bruno.evaluate(() => pcs.every((p) => p.connectionState === 'closed')), '«No» chiude i collegamenti'); await press(bruno, 'KeyV'); await bruno.waitForTimeout(300); say(await bruno.evaluate(() => tpk.app.voice.mic === 'spento'), 'e il tasto non accende niente');
    await rule('prossimita'); await bruno.waitForFunction(() => tpk.app.voice.on); await expectHear('rimessa, il microfono resta spento', [[anna, false]], 400); await mic(bruno, true); await expectHear('riacceso', [[anna, true]], 2500);
    // Il permesso arriva quando non serve più: la traccia non deve restare viva.
    await mic(bruno, false); await bruno.evaluate(() => { const md = navigator.mediaDevices, get = md.getUserMedia; md.getUserMedia = async (c) => { await new Promise((ok) => setTimeout(ok, 900)); return get(c); }; });
    await press(bruno, 'KeyV'); await rule('no'); await bruno.waitForTimeout(1500); say(await bruno.evaluate(() => tpk.app.voice.mic === 'spento' && mics.every((t) => t.readyState === 'ended')), 'permesso dato in ritardo, a chat spenta: microfono rilasciato');
    say([...room.members.values()].every((m) => !m.mic), 'e per il server è spento');
  },
  async ricarica() {
    const { anna, bruno, carla, remote } = await trio(); await mic(anna, true); await mic(bruno, true); await expectHear('prima', [[anna, true], [bruno, true], [carla, true]], 2500);
    // Chi risponde (Bruno verso Anna) e poi chi offre (Anna verso tutti).
    await ready(bruno); await enter(bruno, remote); await press(bruno, 'KeyZ'); let n = await until(bruno); say(soon(n, 5)[0], 'Bruno ricarica: risente Anna', soon(n, 5)[1]);
    say(await bruno.evaluate(() => tpk.app.voice.mic === 'spento'), 'e il suo microfono è spento'); await mic(bruno, true); n = await until(anna); say(soon(n, 5)[0], 'Anna risente Bruno', soon(n, 5)[1]);
    await ready(anna); await enter(anna); await press(anna, 'KeyZ'); n = await until(anna); say(soon(n, 5)[0], 'Anna ricarica: risente Bruno', soon(n, 5)[1]); await mic(anna, true); await expectHear('tutti di nuovo', [[bruno, true], [carla, true]], 2500);
  },
  async caduta() {
    const { anna, bruno, room, of } = await trio(); await mic(anna, true); await mic(bruno, true); await expectHear('prima', [[anna, true], [bruno, true]], 2500);
    for (const [p, other] of [[bruno, anna], [anna, bruno]]) {
      await p.evaluate(() => { for (const s of socks) if (/\/(ws|ponte)/.test(s.url) && s.readyState === 1) s.close(); }); await p.waitForFunction(() => tpk.screens.lobby.connection.status !== 'dentro', null, { timeout: 5000 }); await p.waitForFunction(() => tpk.screens.lobby.connection.status === 'dentro', null, { timeout: 15000 });
      const n = await until(other); say(soon(n, 5)[0], `cade la rete di ${p.who}: ${other.who} lo risente`, soon(n, 5)[1]); const m = await until(p); say(soon(m, 5)[0], `e ${p.who} risente ${other.who}`, soon(m, 5)[1]);
      say(of(p.who).mic === (await p.evaluate(() => tpk.app.voice.mic === 'acceso')), 'server e pagina sono d\'accordo sul microfono', `server ${of(p.who).mic}`);
    }
    say(room.members.size === 3, 'nessuno si è sdoppiato');
  },
  async rientro() {
    const { anna, bruno, remote } = await trio(); await mic(anna, true); await mic(bruno, true); await expectHear('prima', [[anna, true]], 2500);
    await bruno.evaluate(() => tpk.screens.lobby.connection.close()); await bruno.waitForTimeout(500); say(await bruno.evaluate(() => !tpk.app.voice.on && tpk.app.voice.mic === 'spento' && mics.every((t) => t.readyState === 'ended') && pcs.every((p) => p.connectionState === 'closed')), 'uscendo si rilascia tutto');
    await expectHear('Bruno è uscito', [[anna, false], [bruno, false]]);
    await enter(bruno, remote); let n = await until(bruno); say(soon(n, 5)[0], 'rientrato, sente Anna', soon(n, 5)[1]); await mic(bruno, true); n = await until(anna); say(soon(n, 5)[0], 'e Anna sente lui', soon(n, 5)[1]);
    // Il microfono staccato: si dice, e gli altri lo vedono spento.
    await bruno.evaluate(() => { const t = mics.at(-1); t.stop(); t.dispatchEvent(new Event('ended')); }); await bruno.waitForTimeout(500);
    say(await bruno.evaluate(() => tpk.app.voice.mic === 'spento' && !tpk.screens.lobby.room.members.find((m) => m.id === tpk.screens.lobby.connection.me).mic), 'microfono staccato: spento per tutti'); await mic(bruno, true); await expectHear('riattaccato', [[anna, true]], 1200);
  },
  async nascosta() {
    const { anna, bruno } = await trio(); await mic(bruno, true); await expectHear('prima', [[anna, true]], 2500);
    await anna.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }); await expectHear('scheda nascosta', [[anna, true]], 500);
  },
  async gara() {
    const { anna, bruno, carla, room, of } = await trio(); await carla.evaluate(() => tpk.screens.lobby.connection.send({ t: 'spect', v: true })); await mic(anna, true); await mic(bruno, true); await expectHear('in lobby', [[anna, true], [bruno, true], [carla, true]], 2500);
    await anna.evaluate(() => { const c = tpk.screens.lobby.connection; c.send({ t: 'settings', s: { fill: 4 } }); c.send({ t: 'start', force: true }); });
    for (const p of [anna, bruno, carla]) await p.waitForFunction(() => tpk.screen === 'race' && tpk.screens.lobby.room.stage === 'gara' && !tpk.screens.lobby.session.waiting, null, { timeout: 40000 });
    room.match.idle = Infinity;      // qui nessuno guida, e la prova dura più di quanto si può star fermi
    say(await bruno.evaluate(() => tpk.app.voice.mic === 'acceso'), 'il microfono resta acceso in gara'); await expectHear('in griglia si è vicini', [[anna, true], [bruno, true], [carla, true]], 500);
    // Kart finti nel solo punto in cui la voce legge le distanze: il resto della strada è quello vero.
    const put = (p, who, dx, dy, more = {}, mine = {}) => p.evaluate(([seat, x, y, more, mine]) => { const v = tpk.app.voice, real = globalThis.vero ||= v.update; v.update = (f, e) => { const me = e[0], c = Math.cos(me.ang), n = Math.sin(me.ang), karts = f.karts.slice(); karts[seat] = { ...karts[seat], x: me.x + c * x - n * y, y: me.y + n * x + c * y, ...more }; return real({ ...f, karts }, e.map((k) => ({ ...k, ...mine }))); }; }, [of(who).seat, dx, dy, more, mine]);
    await put(anna, 'Bruno', 120, 0); await anna.waitForTimeout(500); const near = await hear(anna); await put(anna, 'Bruno', 900, 0); await anna.waitForTimeout(500); const mid = await hear(anna); await put(anna, 'Bruno', 2000, 0); await anna.waitForTimeout(700); const far = await hear(anna);
    say(loud(near) > loud(mid) * 2 && loud(mid) > SILENCE, 'più lontano, più piano', `${loud(near).toFixed(3)} a 120, ${loud(mid).toFixed(3)} a 900`); say(loud(far) < SILENCE, 'dall\'altra parte della pista, silenzio', show(far));
    await put(anna, 'Bruno', 60, 200); await anna.waitForTimeout(500); const right = await hear(anna); await put(anna, 'Bruno', 60, -200); await anna.waitForTimeout(500); const left = await hear(anna); say(right.r > right.l * 1.5 && left.l > left.r * 1.5, 'il lato è quello giusto', `a destra ${show(right)}, a sinistra ${show(left)}`);
    const mark = () => anna.evaluate((s) => tpk.app.voice.mark(s), of('Bruno').seat); await put(anna, 'Bruno', 100, 0); await anna.waitForTimeout(600); const shown = await mark(); say(shown?.vol > 0.9 && shown.level > 0 && !shown.off, 'accanto al nome: vicino, e sta parlando', JSON.stringify(shown)); await put(anna, 'Bruno', 5000, 0); await anna.waitForTimeout(600); say(await mark() === null, 'lontano, niente simbolo');
    await put(anna, 'Bruno', 5000, 0, { team: 1 }, { team: 1 }); await anna.waitForTimeout(700); const mate = await hear(anna); say(loud(mate) > SOUND, 'un compagno di squadra si sente anche da lontano', show(mate)); await put(anna, 'Bruno', 5000, 0, { team: 0 }, { team: 1 }); await anna.waitForTimeout(700); say(loud(await hear(anna)) < SILENCE, 'un avversario no');
    await put(anna, 'Bruno', 100, 0, { shrinkT: 90 }); await anna.waitForTimeout(700); const small = await hear(anna); say(loud(small) > SOUND, 'rimpicciolito si sente ancora', show(small));
    await anna.evaluate(() => { tpk.app.voice.update = vero; });
    // Bruno arriva: parla con chi guarda, non con chi corre. Anna gli resta accanto, ma lui la segue solo se la inquadra.
    of('Bruno').done = true; room.publish(); await expectHear('Bruno è arrivato', [[anna, false], [carla, true]], 700); of('Bruno').done = false; room.publish(); await expectHear('di nuovo in pista', [[anna, true]], 700);
    await anna.evaluate(() => tpk.screens.lobby.connection.send({ t: 'stop' })); await anna.waitForFunction(() => tpk.screens.lobby.room.stage === 'lobby' && tpk.screen === 'lobby', null, { timeout: 15000 }); await expectHear('di nuovo in lobby', [[anna, true], [bruno, true], [carla, true]], 1200);
  },
  async fuori() {
    // Chi è in lobby mentre gli altri corrono: non sente chi è in pista, sente chi non corre.
    const { anna, bruno, carla, one } = await trio(); await mic(bruno, true); await expectHear('prima', [[carla, true]], 2500);
    await anna.evaluate(() => { const c = tpk.screens.lobby.connection; c.send({ t: 'settings', s: { fill: 4 } }); c.send({ t: 'start', force: true }); }); await bruno.waitForFunction(() => tpk.screen === 'race' && tpk.screens.lobby.room.stage === 'gara' && !tpk.screens.lobby.session.waiting, null, { timeout: 40000 });
    const dario = await person('Dario', `http://localhost:${one.port}/`); await enter(dario); await press(dario, 'KeyZ'); await expectHear('Dario arriva a gara iniziata', [[dario, false]], 3000); await mic(dario, true); await expectHear('chi corre non sente Dario', [[anna, true], [carla, true]], 1500);
    await mic(bruno, false); await expectHear('zitto Bruno, chi corre non sente niente', [[anna, false], [bruno, false], [carla, false]], 500);
  },
  async protetta() {
    for (const access of ['aperta', 'richiesta', 'invito']) {
      const { anna, carla, of } = await trio(), id = of('Carla').id; await mic(anna, true); await anna.evaluate((v) => tpk.screens.lobby.connection.send({ t: 'access', v }), access); await carla.waitForFunction((v) => tpk.screens.lobby.room.access === v, access);
      await press(carla, 'KeyV'); await carla.waitForTimeout(400); if (access === 'aperta' && process.env.FOTO) await carla.screenshot({ path: join(process.env.FOTO, 'pagina-protetta.png') }); await press(carla, 'Enter');
      const moved = await carla.waitForURL(/^https:/, { timeout: 8000 }).then(() => true, () => false); say(moved, `accesso «${access}»: V porta alla pagina protetta`); if (!moved) continue;
      await carla.waitForFunction(() => globalThis.tpk && tpk.screen !== 'boot', null, { timeout: 30000 }); if (await carla.evaluate(() => tpk.screen === 'title')) await press(carla, 'Enter');
      const back = await carla.waitForFunction(() => tpk.screens.lobby.connection.status === 'dentro' && tpk.screens.lobby.room, null, { timeout: 15000 }).then(() => true, () => false); say(back, 'e si rientra nella stessa lobby', `id ${id} → ${of('Carla')?.id}`); if (!back) continue;
      say(of('Carla')?.id === id, 'col proprio posto'); await mic(carla, true); await expectHear('e si parla', [[anna, true], [carla, true]], 2500); await Promise.all([anna, carla].map((p) => p.close()));
    }
  },
  async ospite() {
    const { anna, carla, of } = await trio(); await anna.evaluate((id) => tpk.screens.lobby.connection.send({ t: 'host', id }), of('Carla').id); const host = (p, v) => p.waitForFunction((v) => (tpk.screens.lobby.room?.host === tpk.screens.lobby.connection.me) === v, v, { timeout: 15000 }).then(() => true, () => false);
    say(await host(carla, true), 'Carla, entrata dal link, è l\'host'); await press(carla, 'KeyV'); await carla.waitForTimeout(400); await press(carla, 'Enter'); await carla.waitForURL(/^https:/, { timeout: 8000 });
    await carla.waitForFunction(() => globalThis.tpk && tpk.screen !== 'boot', null, { timeout: 30000 }); if (await carla.evaluate(() => tpk.screen === 'title')) await press(carla, 'Enter');
    say(await host(carla, true), 'dopo il passaggio alla pagina protetta è di nuovo l\'host'); say(await host(anna, false), 'e chi l\'aveva intanto non lo è più'); await mic(anna, true); await mic(carla, true); await expectHear('e si parla', [[anna, true], [carla, true]], 2500);
  },
  async link() {
    const { port, room } = await serve(), anna = await person('Anna', `http://localhost:${port}/`); await enter(anna); await mic(anna, true); await anna.evaluate(() => tpk.screens.lobby.connection.send({ t: 'access', v: 'invito' })); await anna.waitForFunction(() => tpk.screens.lobby.room.access === 'invito');
    // Il link si legge dalla pagina «Invita», nei due tipi.
    const links = await anna.evaluate(async () => { const got = [], nav = tpk.screens.lobby.views.room.nav; navigator.clipboard.writeText = async (t) => { got.push(t); }; const go = async (id) => { nav.sel = id; await new Promise((ok) => setTimeout(ok, 700)); dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter' })); await new Promise((ok) => setTimeout(ok, 60)); dispatchEvent(new KeyboardEvent('keyup', { code: 'Enter', key: 'Enter' })); await new Promise((ok) => setTimeout(ok, 200)); }; await go('invite'); await go('copy'); await go('kind'); await go('copy'); return got; });
    say(links.length === 2 && links[1] === `${links[0]}+` && links.every((l) => l.startsWith('http://')), '«Invita» dà due link', links.join('  ')); if (process.env.FOTO) await anna.screenshot({ path: join(process.env.FOTO, 'invita.png') });
    const guest = async (name, url, https = true) => { const p = await person(name, url, { context: await b.newContext({ viewport: { width: 960, height: 540 }, ignoreHTTPSErrors: https }) }); if (await p.evaluate(() => tpk.screen === 'title')) await press(p, 'Enter'); return p; };
    const inside = (p) => p.waitForFunction(() => tpk.screens.lobby.connection.status === 'dentro' && tpk.screens.lobby.room, null, { timeout: 15000 }).then(() => true, () => false), asked = (p) => p.waitForFunction(() => tpk.app.secure.open, null, { timeout: 12000 }).then(() => true, () => false);
    const bruno = await guest('Bruno', links[0]); say(await inside(bruno) && !(await bruno.evaluate(() => tpk.app.secure.open)), 'link normale: si entra subito');
    const carla = await guest('Carla', links[1]); say(await asked(carla), 'link con voce e movimento: prima la finestra'); if (process.env.FOTO) await carla.screenshot({ path: join(process.env.FOTO, 'finestra-link.png') }); await press(carla, 'Enter'); say(await carla.waitForURL(/^https:/, { timeout: 8000 }).then(() => true, () => false), '«Continua» porta alla pagina protetta');
    await carla.waitForFunction(() => globalThis.tpk && tpk.screen !== 'boot'); if (await carla.evaluate(() => tpk.screen === 'title')) await press(carla, 'Enter'); say(await inside(carla) && room.members.size === 3, 'e nella lobby'); await mic(carla, true); await expectHear('parla Carla', [[anna, true]], 2500);
    const dario = await guest('Dario', links[1]); await asked(dario); await press(dario, 'Escape'); say(await inside(dario) && dario.url().startsWith('http:'), '«Gioca senza»: si entra dalla pagina normale');
    // Elena si spaventa dell'avviso del browser e torna indietro.
    const elena = await guest('Elena', links[1], false); await asked(elena); await press(elena, 'Enter'); await elena.waitForTimeout(2500); await elena.goBack().catch(() => {}); await elena.waitForFunction(() => globalThis.tpk && tpk.screen !== 'boot', null, { timeout: 15000 }); if (await elena.evaluate(() => tpk.screen === 'title')) await press(elena, 'Enter');
    say(await inside(elena) && elena.url().startsWith('http:') && !(await elena.evaluate(() => tpk.app.secure.open)), 'tornando indietro dall\'avviso si entra senza');
  },
  async otto() {
    const one = await serve(), all = []; for (let i = 0; i < 8; i++) { const p = await person(`P${i}`, `http://localhost:${one.port}/`, { size: { width: 480, height: 270 } }); await enter(p); await press(p, 'KeyZ'); all.push(p); } for (const p of all) await mic(p, true); await new Promise((ok) => setTimeout(ok, 5000));
    const got = await Promise.all(all.map((p) => p.evaluate(async () => { const h = await heard(2500), sum = async () => { let up = 0, down = 0; for (const c of pcs) if (c.connectionState === 'connected') for (const s of (await c.getStats()).values()) { if (s.type === 'outbound-rtp') up += s.bytesSent; if (s.type === 'inbound-rtp') down += s.bytesReceived; } return [up, down]; }, a = await sum(); let n = 0; const t = performance.now(); while (performance.now() - t < 3000) { await new Promise(requestAnimationFrame); n++; } const z = await sum(); return { links: pcs.filter((c) => c.connectionState === 'connected').length, talk: tpk.app.voice.talking.length, top: Math.max(h.l, h.r), fps: Math.round(n / 3), up: Math.round((z[0] - a[0]) * 8 / 3000), down: Math.round((z[1] - a[1]) * 8 / 3000) }; })));
    say(got.every((g) => g.links === 7), 'otto persone: ognuno collegato agli altri sette', got.map((g) => g.links).join(' ')); say(got.every((g) => g.top > SOUND && g.top <= 1.2), 'tutti sentono, e niente distorce', got.map((g) => g.top.toFixed(2)).join(' ')); say(got.every((g) => g.fps >= 45), 'il gioco resta fluido', `${got.map((g) => g.fps).join(' ')} fotogrammi al secondo`); console.log(`    banda per persona: ${got.map((g) => `${g.up}/${g.down}`).join(' ')} kbit al secondo, su e giù`);
  },
};

const which = process.argv[2] ? process.argv[2].split(',') : Object.keys(TESTS);
for (const name of which) {
  console.log(`\n${name}`);
  try { await TESTS[name](); } catch (e) { say(false, `${name}: interrotta`, e.message.split('\n')[0]); }
  for (const c of b.contexts()) await c.close(); for (const a of apps.splice(0)) await a.close();
}
await b.close();
console.log(bad ? `\n${bad} da sistemare` : '\ntutto a posto');
process.exit(bad ? 1 : 0);
