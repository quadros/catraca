import { test } from 'node:test';
import assert from 'node:assert/strict';
import { profileFor, delayFor } from '../src/sales/gateway.js';

test('perfil do gateway pelo final do cartão (brief)', () => {
  assert.deepEqual(profileFor('4000000000000001'), { outcome: 'approved', range: [2000, 5000] });
  assert.deepEqual(profileFor('4000000000000002'), { outcome: 'declined', range: [2000, 5000] });
  assert.deepEqual(profileFor('4000000000000003'), { outcome: 'approved', range: [30000, 40000] });
  assert.deepEqual(profileFor('4000000000000004'), { outcome: 'declined', range: [30000, 40000] });
  assert.deepEqual(profileFor('4000000000000009'), { outcome: 'declined', range: [2000, 5000] });
  assert.deepEqual(profileFor('4111111111111111'), { outcome: 'declined', range: [2000, 5000] });
});

test('atrasos com escala 1 ficam dentro das faixas do brief', () => {
  for (const [card, min, max] of [['4000000000000001', 2000, 5000], ['4000000000000004', 30000, 40000]]) {
    for (const r of [0, 0.5, 0.999999]) {
      const d = delayFor(card, { scale: 1, random: () => r });
      assert.ok(d >= min && d <= max, `${card} ${d}`);
    }
  }
  assert.equal(delayFor('4000000000000001', { scale: 0.01, random: () => 0 }), 20);
});
