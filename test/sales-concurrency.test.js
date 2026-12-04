import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, orgClient, publishedEvent } from './helpers.js';
import { purchase, seatsFor } from '../src/sales/engine.js';
import { query } from '../src/db.js';

let srv; let A;
before(async () => { srv = await startServer(); A = await orgClient(srv.base, 'orgA'); });
after(async () => { await srv.close(); });

// R07: 30 compras simultâneas em evento de lotação 5 → exatamente 5 sucessos. Repetido em eventos novos.
test('30 compras simultâneas em lotação 5 vendem exatamente 5 (5 rodadas)', async () => {
  for (let round = 1; round <= 5; round += 1) {
    const ev = await publishedEvent(A, { capacity: '5', price: '10,00' });
    const results = await Promise.all(Array.from({ length: 30 }, (_, i) => purchase({
      eventId: ev.id, buyerEmail: `carga${i}@example.com`, cardNumber: '4000000000000001', channel: 'partner',
    })));
    const ok = results.filter((r) => r.ok).length;
    const soldOut = results.filter((r) => r.error === 'sold_out').length;
    assert.equal(ok, 5, `rodada ${round}: sucessos`);
    assert.equal(soldOut, 25, `rodada ${round}: sold_out`);
    const { rows } = await query('SELECT count(*)::int AS n FROM tickets WHERE event_id = $1', [ev.id]);
    assert.equal(rows[0].n, 5, `rodada ${round}: ingressos no banco`);
    assert.equal((await seatsFor(ev.id)).available, 0);
  }
});

test('edição de lotação concorrente com compras nunca deixa ocupadas > lotação', async () => {
  const ev = await publishedEvent(A, { capacity: '10' });
  const buys = Array.from({ length: 20 }, (_, i) => purchase({
    eventId: ev.id, buyerEmail: `c${i}@example.com`, cardNumber: '4000000000000003', channel: 'partner',
  }));
  const edit = A.post(`/organizer/events/${ev.id}`, { form: { ...ev.form, capacity: '4' } });
  await Promise.all([...buys, edit]);
  const s = await seatsFor(ev.id);
  assert.ok(s.occupied <= s.capacity, JSON.stringify(s));
});
