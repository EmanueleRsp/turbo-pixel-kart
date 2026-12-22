// Gli oggetti che seguono la pista, provati su tutte le piste vere con race.js escluso (fisica e oggetti soltanto).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, MODE, SURF, TRACKS } from '../../shared/constants.js';
import { getTrack, surfAt } from '../../shared/track/index.js';
import { give, makeRace, ofType, place, run, seen, setInput, tap } from './helpers.js';

for (const { id } of TRACKS) {
  for (const mirror of [false, true]) {
    test(`${id}${mirror ? ' allo specchio' : ''}: cercatore, corona e razzo da ogni punto`, () => {
      const track = getTrack(id, { mirror }), L = track.length;
      let reds = 0, tries = 0;
      for (let s = 0; s < L; s += L / 24) {
        const on = track.path[Math.round((s / L) * track.path.length) % track.path.length];
        // Sopra un vuoto (tratti in planata) un kart appoggiato lì cadrebbe prima di usare l'oggetto.
        if ([SURF.VOID, SURF.WATER].includes(surfAt(track, on.x, on.y))) continue;
        // Rosso: bersaglio fermo più avanti sulla linea centrale.
        const r = makeRace({ n: 2, track, cc: 150 });
        place(r, 0, s); place(r, 1, (s + 700) % L);
        r.karts[0].rank = 2; r.karts[1].rank = 1; r.karts[0].prog = 0; r.karts[1].prog = 1e5;
        give(r, 0, 'cacciatore'); tap(r, 0);
        const hold = { ...r.karts[1] };
        run(r, 200, () => { if (!r.karts[1].spinT) Object.assign(r.karts[1], { x: hold.x, y: hold.y, z: 0, vz: 0, respawnT: 0, onGround: true, seg: hold.seg }); });
        tries++;
        if (seen(r, 'itemHit', (e) => e.k === 1 && e.item === 'cacciatore').length) reds++;

        const b = makeRace({ n: 2, track, cc: 150 });
        place(b, 0, s); place(b, 1, (s + L * 0.6) % L);
        b.karts[0].rank = 2; b.karts[1].rank = 1; b.karts[0].prog = 0; b.karts[1].prog = 1e5;
        give(b, 0, 'corona'); tap(b, 0);
        const n = run(b, 1500, () => ofType(b, 'corona').length > 0);
        assert.ok(seen(b, 'explosion', (e) => e.item === 'corona').length === 1, `corona partita da ${s | 0} mai arrivato (${n})`);

        const z = makeRace({ n: 2, track, cc: 200 });
        place(z, 0, s); place(z, 1, s); z.karts[1].prog = 1e5; z.karts[1].ghostT = 9999;
        z.karts[0].rank = 2; z.karts[1].rank = 1;
        give(z, 0, 'razzo'); tap(z, 0);
        const from = z.karts[0].prog, t = run(z, 1000, () => z.karts[0].bulletT > 0);
        assert.ok(t < 900, `il razzo da ${s | 0} non finisce`);
        assert.ok(z.karts[0].prog - from > 1200, `il razzo da ${s | 0} avanza solo di ${z.karts[0].prog - from | 0}`);
        run(z, 20);
        assert.equal(seen(z, 'fall', (e) => e.k === 0).length, 0, `caduto uscendo dal razzo partito da ${s | 0}`);
      }
      assert.ok(tries >= 18);
      assert.ok(reds >= tries * 0.9, `cercatore a segno ${reds}/${tries}`);
    });
  }
}

test('dischi verdi: su piste e arene vere non attraversano i muri e si esauriscono', () => {
  for (const { id } of [...TRACKS, ...ARENAS]) {
    const track = getTrack(id), arena = !!track.arena;
    const r = makeRace({ n: 1, track, mode: arena ? MODE.BATTLE : MODE.RACE, cc: 200 }), k = r.karts[0];
    for (let i = 0; i < 40; i++) {
      if (!arena) place(r, 0, (i / 40) * track.length);
      k.spinT = 0; k.ang = i * 0.61; k.ghostT = 9999; k.respawnT = 0; k.z = 0;
      k.items = [null, null]; give(r, 0, 'disco'); setInput(r, 0, {}); tap(r, 0);
    }
    run(r, 750, () => {
      for (const e of ofType(r, 'disco')) {
        assert.ok(e.z > 30 || track.surf[Math.floor(e.y / 4) * 1024 + Math.floor(e.x / 4)] !== 2, `${id}: disco dentro un muro`);
      }
    });
    assert.equal(ofType(r, 'disco').length, 0);
  }
});
