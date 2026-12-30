// Sedici piloti bastano per dodici posti: qui nessuno corre due volte, nemmeno nell'Avventura, dove i boss non gareggiano.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS, RIVALS } from '../../shared/constants.js';
import { opponents } from '../../shared/giro/events.js';
import { makeBots } from '../../shared/net/roster.js';

test('nessun pilota ripetuto in griglia, chiunque si scelga', () => {
  for (const { id } of CHARACTERS) for (let seed = 1; seed < 20; seed++) {
    const me = { id: 'g1', name: 'Io', char: id, body: 'classico' };
    for (const [where, bots] of [['Avventura', opponents({ cc: 200, players: [me], seed })], ['gara', makeBots({ humans: [me], fill: 12, skill: 'normale', seed })]]) {
      assert.equal(new Set([me, ...bots].map((p) => p.char)).size, 12, `${where}, ${id}`);
      if (where === 'Avventura') assert.ok(!bots.some((b) => RIVALS.some((r) => r.char === b.char)), 'i boss solo nei loro duelli');
    }
  }
});
