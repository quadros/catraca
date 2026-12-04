import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, orgClient, publishedEvent, createEventVia, eventually, sleep } from './helpers.js';
import { purchase, getTicket, seatsFor, listTicketsByUser, applyGatewayResult, getTicketByCode } from '../src/sales/engine.js';
import { query } from '../src/db.js';

let srv; let A;
before(async () => { srv = await startServer(); A = await orgClient(srv.base, 'orgA'); });
after(async () => { await srv.close(); });

const buy = (eventId, cardNumber = '4000000000000001', extra = {}) =>
  purchase({ eventId, buyerEmail: 'comprador@example.com', cardNumber, channel: 'partner', ...extra });

test('compra nasce pendente com código único e não espera o gateway (R06, R09)', async () => {
  const ev = await publishedEvent(A, { capacity: '3' });
  const t0 = Date.now();
  const r = await buy(ev.id, '4000000000000003'); // lento: 300–400 ms com escala 0.01
  assert.ok(Date.now() - t0 < 250, 'respondeu sem esperar o gateway');
  assert.equal(r.ok, true);
  assert.equal(r.ticket.status, 'pending');
  assert.match(r.ticket.code, /^[A-Z0-9]{8}$/);
  assert.match(r.ticket.id, /^tkt_/);
  const r2 = await buy(ev.id);
  assert.notEqual(r2.ticket.code, r.ticket.code);
  assert.equal((await getTicketByCode(r.ticket.code.toLowerCase())).id, r.ticket.id);
});

test('aprovação confirma; recusa recusa e libera a vaga (R05, R08)', async () => {
  const ev = await publishedEvent(A, { capacity: '2' });
  const ok = await buy(ev.id, '4000000000000001');
  const no = await buy(ev.id, '4000000000000002');
  assert.equal((await seatsFor(ev.id)).occupied, 2);
  assert.equal((await seatsFor(ev.id)).available, 0);
  assert.ok(await eventually(async () => (await getTicket(ok.ticket.id)).status === 'confirmed'));
  assert.ok(await eventually(async () => (await getTicket(no.ticket.id)).status === 'declined'));
  assert.deepEqual(await seatsFor(ev.id), { capacity: 2, occupied: 1, available: 1 });
});

test('qualquer outro final é recusado', async () => {
  const ev = await publishedEvent(A);
  const r = await buy(ev.id, '4111111111111111');
  assert.ok(await eventually(async () => (await getTicket(r.ticket.id)).status === 'declined'));
});

test('ordem de erros: invalid_request → event_not_available → sold_out', async () => {
  const draft = await createEventVia(A);
  assert.equal((await buy('evt_inexistente', '123')).error, 'invalid_request');
  assert.equal((await buy(draft.id, '4000000000000001', { buyerEmail: 'nao-e-email' })).error, 'invalid_request');
  assert.equal((await buy(draft.id, '400000000000000a')).error, 'invalid_request');
  assert.equal((await buy(draft.id, '40000000000000011')).error, 'invalid_request');
  assert.equal((await buy(draft.id)).error, 'event_not_available');
  assert.equal((await buy('evt_inexistente')).error, 'event_not_available');
  const full = await publishedEvent(A, { capacity: '1' });
  assert.equal((await buy(full.id, '4000000000000003')).ok, true);
  assert.equal((await buy(full.id)).error, 'sold_out');
  assert.equal((await buy(full.id, '12')).error, 'invalid_request');
  const { rows } = await query('SELECT count(*)::int AS n FROM tickets WHERE event_id = $1', [draft.id]);
  assert.equal(rows[0].n, 0);
});

test('preço congelado no ingresso (R03)', async () => {
  const ev = await publishedEvent(A, { capacity: '5', price: '100,00' });
  const t1 = await buy(ev.id);
  const edit = await A.post(`/organizer/events/${ev.id}`, { form: { ...ev.form, price: '150,00' } });
  assert.equal(edit.status, 302);
  const t2 = await buy(ev.id);
  assert.equal((await getTicket(t1.ticket.id)).priceCents, 10000);
  assert.equal((await getTicket(t2.ticket.id)).priceCents, 15000);
});

test('lotação não pode ficar abaixo das vagas ocupadas (R03, via página de gestão)', async () => {
  const ev = await publishedEvent(A, { capacity: '3' });
  await buy(ev.id, '4000000000000003');
  await buy(ev.id, '4000000000000001');
  const low = await A.post(`/organizer/events/${ev.id}`, { form: { ...ev.form, capacity: '1' } });
  assert.equal(low.status, 422);
  assert.match(low.text, /A lotação não pode ser menor que as vagas ocupadas \(2\)/);
  assert.equal((await A.post(`/organizer/events/${ev.id}`, { form: { ...ev.form, capacity: '2' } })).status, 302);
  assert.equal((await A.post(`/organizer/events/${ev.id}`, { form: { ...ev.form, capacity: '4' } })).status, 302);
});

test('late gateway response does not change a non-pending ticket', async () => {
  const ev = await publishedEvent(A, { capacity: '2' });
  const slow = await buy(ev.id, '4000000000000003'); // aprovaria em 300–400 ms
  await query("UPDATE tickets SET status = 'cancelled' WHERE id = $1", [slow.ticket.id]);
  await sleep(600);
  const { rows } = await query('SELECT delivered_at FROM gateway_charges WHERE ticket_id = $1', [slow.ticket.id]);
  assert.ok(rows[0].delivered_at, 'resposta foi entregue');
  assert.equal((await getTicket(slow.ticket.id)).status, 'cancelled');
  assert.equal(await applyGatewayResult(slow.ticket.id, 'approved'), false);
});

test('ingressos do participante com dados do evento', async () => {
  const ev = await publishedEvent(A);
  const { rows } = await query("SELECT id FROM users WHERE email = 'participante@catraca.dev'");
  const r = await purchase({ eventId: ev.id, userId: rows[0].id, buyerEmail: 'participante@catraca.dev', cardNumber: '4000000000000001', channel: 'web' });
  const list = await listTicketsByUser(rows[0].id);
  const mine = list.find((t) => t.id === r.ticket.id);
  assert.equal(mine.eventName, ev.name);
  assert.equal(mine.channel, 'web');
});
