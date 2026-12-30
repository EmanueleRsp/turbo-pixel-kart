// Ciò che si legge alla fine: chi ha vinto a pari punti, e classifiche più lunghe della griglia.
import '../audio/loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { teamHeadline, teamResult } = await import('../../client/ui/hud/teams.js');
const { shownRows } = await import('../../client/net/ui-room.js');

test('a pari punti il titolo non sembra un errore, e si sa che cosa ha deciso', () => {
  const kart = (team, score, balloons) => ({ team, score, balloons, out: !balloons, outTick: 9 });
  const tie = teamResult({ karts: [kart(0, 4, 0), kart(0, 6, 0), kart(1, 10, 2), kart(1, 0, 1)] });
  assert.deepEqual(tie, { win: 1, score: [10, 10], balloons: [3, 0] }); assert.equal(teamHeadline(tie), '10 pari: vince Luna');
  assert.equal(teamHeadline({ win: 0, score: [9, 4] }), 'Sole vince 9 a 4');
});

test('la classifica in rete sta sopra i pulsanti anche con chi è caduto: oltre il limite si saltano gli ultimi bot, mai una persona', () => {
  const table = Array.from({ length: 16 }, (_, i) => ({ id: i, bot: i > 2 && i < 14 }));
  const rows = shownRows(table); assert.equal(rows.length, 14); assert.deepEqual(rows.slice(-3).map(([, i]) => i), [11, 14, 15], 'ognuno col suo posto vero');
  assert.equal(shownRows(table.slice(0, 13)).length, 13);
});
