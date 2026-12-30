// A parità di kart tutti i piloti si mostrano alla stessa scala, con qualunque cosa in testa, e nessuna punta esce dal posto che ha.
import './loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as shared from '../../shared/constants.js';

const { createArt } = await import('../../client/art/index.js');
const { TALLEST } = await import('../../client/art/pilots-own.js');
const { kartScale, standKart, tallOf } = await import('../../client/ui/kart-stand.js');
const { CHARACTERS, KARTS, KART_ANGLES, HATS = [{ id: '' }] } = shared;

test('l\'altezza segnata per ogni kart è quella del pilota più alto, col cappello più alto', () => {
  const art = createArt(), height = (char, hat, body, step) => tallOf(Array.from({ length: KART_ANGLES / step }, (_, i) => art.kartAt(char, body, i * step, { hat })));
  // Chi sta più in alto su un kart ci sta anche sugli altri: si misurano per bene solo i primi.
  const first = CHARACTERS.flatMap((c) => HATS.map((h) => ({ char: c.id, hat: h.id, tall: height(c.id, h.id, 'classico', 4) }))).sort((a, b) => b.tall - a.tall).slice(0, 5);
  assert.deepEqual(TALLEST, Object.fromEntries(KARTS.map((k) => [k.id, Math.max(...first.map((e) => height(e.char, e.hat, k.id, 1)))])));
  for (const k of KARTS) for (const c of CHARACTERS) assert.ok(height(c.id, '', k.id, 6) <= TALLEST[k.id], `${c.id}/${k.id}`);
});

test('la scala dipende solo dal kart e dal posto; scende a poggiare più in basso solo chi ne ha bisogno', () => {
  for (const room of [{ by: 156, drop: 18 }, { by: 122, drop: 14, max: 1 }, { by: 200, top: 40, drop: 6, max: 1.5 }]) for (const k of KARTS) {
    const { by, top = 0, drop = 0, max = 2 } = room, scale = kartScale(k.id, by + drop - top, max);
    assert.ok(scale >= 1 && scale <= max && Number.isInteger(scale * 8), `${k.id}: ${scale}`);
    for (let tall = 40; tall <= TALLEST[k.id]; tall++) {
      const s = standKart(k.id, tall, room);
      assert.equal(s.scale, scale, 'uguale per tutti');
      assert.ok(s.by >= by && s.by <= by + drop && (s.by === by || s.by - tall * scale < top + 1), `${k.id}/${tall}: poggia a ${s.by}`);
      if (scale > 1) assert.ok(s.by - tall * scale >= top, `${k.id}/${tall}: esce di sopra`);
    }
  }
  assert.equal(kartScale('classico', 10), 1, 'mai sotto la misura vera');
});
