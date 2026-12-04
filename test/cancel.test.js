import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startServer, client, orgClient, publishedEvent, createEventVia, eventually, signupParticipant,
} from './helpers.js';
import { config } from '../src/config.js';
import { purchase, getTicket, seatsFor } from '../src/sales/engine.js';
import { listOnSale } from '../src/events/repo.js';
import { cancelEvent } from '../src/cancel/service.js';
import { query } from '../src/db.js';

let srv; let A; let B; let api;
const KEY = { 'X-Api-Key': config.partnerApiKey };
before(async () => {
  srv = await startServer();
  A = await orgClient(srv.base, 'orgA');
  B = await orgClient(srv.base, 'orgB');
  api = client(srv.base);
});
after(async () => { await srv.close(); });

const buy = (eventId, cardNumber = '4000000000000001') =>
  purchase({ eventId, buyerEmail: 'comprador@example.com', cardNumber, channel: 'partner' });
const status = async (id) => (await getTicket(id)).status;
const cancel = (c, id) => c.post(`/organizer/events/${id}/cancel`);
const managedStatus = (text) => text.match(/<strong id="event-status">([^<]*)<\/strong>/)?.[1];

test('gestão de evento publicado oferece cancel-form; rascunho não (X-F02-F07-01)', async () => {
  const ev = await publishedEvent(A);
  const page = await A.get(`/organizer/events/${ev.id}`);
  assert.match(page.text, /id="cancel-form"/);
  assert.match(page.text, new RegExp(`action="/organizer/events/${ev.id}/cancel"`));
  assert.match(page.text, /Cancelar evento/);
  const draft = await createEventVia(A);
  assert.doesNotMatch((await A.get(`/organizer/events/${draft.id}`)).text, /cancel-form/);
});

test('cancelar: confirmados → refunded, pendentes → cancelled, declined intocado (F07-AC01, F07-AC02)', async () => {
  const ev = await publishedEvent(A, { capacity: '5' });
  const ok = await buy(ev.id, '4000000000000001');
  const no = await buy(ev.id, '4000000000000002');
  assert.ok(await eventually(async () => (await status(ok.ticket.id)) === 'confirmed'));
  assert.ok(await eventually(async () => (await status(no.ticket.id)) === 'declined'));
  const slow = await buy(ev.id, '4000000000000003'); // pendente por 300–400 ms
  assert.equal(await status(slow.ticket.id), 'pending');

  const r = await cancel(A, ev.id);
  assert.equal(r.status, 302);
  assert.equal(r.location, `/organizer/events/${ev.id}`);
  // transição imediata, na mesma transação
  assert.equal(await status(ok.ticket.id), 'refunded');
  assert.equal(await status(slow.ticket.id), 'cancelled');
  assert.equal(await status(no.ticket.id), 'declined');

  const { rows } = await query('SELECT status, cancelled_at FROM events WHERE id = $1', [ev.id]);
  assert.equal(rows[0].status, 'cancelled');
  assert.ok(rows[0].cancelled_at);
});

test('resposta tardia do gateway não muda o ingresso cancelado (F07-AC03)', async () => {
  const ev = await publishedEvent(A, { capacity: '3' });
  const late = await buy(ev.id, '4000000000000003'); // aprovaria em 300–400 ms
  assert.equal(await status(late.ticket.id), 'pending');
  assert.equal((await cancel(A, ev.id)).status, 302);
  assert.equal(await status(late.ticket.id), 'cancelled');
  // espera o worker entregar a resposta (aprovada) do gateway
  const delivered = await eventually(async () => {
    const { rows } = await query('SELECT delivered_at FROM gateway_charges WHERE ticket_id = $1', [late.ticket.id]);
    return rows[0].delivered_at !== null;
  }, { timeout: 5000 });
  assert.ok(delivered, 'a resposta do gateway foi entregue');
  assert.equal(await status(late.ticket.id), 'cancelled');
});

test('cancelamento é irreversível: edição 422, publicação 409, novo cancelamento 409 (F07-AC01, X-F02-F07-01)', async () => {
  const ev = await publishedEvent(A);
  assert.equal((await cancel(A, ev.id)).status, 302);

  const page = await A.get(`/organizer/events/${ev.id}`);
  assert.equal(page.status, 200);
  assert.equal(managedStatus(page.text), 'Cancelado');
  assert.doesNotMatch(page.text, /id="edit-form"/);
  assert.doesNotMatch(page.text, /id="publish-form"/);
  assert.doesNotMatch(page.text, /id="cancel-form"/);
  assert.match(page.text, /<p id="cancelled-notice">Evento cancelado<\/p>/);

  const edit = await A.post(`/organizer/events/${ev.id}`, { form: { ...ev.form, name: 'Novo nome' } });
  assert.equal(edit.status, 422);
  assert.match(edit.text, /Evento cancelado não pode ser editado/);
  assert.equal((await A.post(`/organizer/events/${ev.id}/publish`)).status, 409);
  const again = await cancel(A, ev.id);
  assert.equal(again.status, 409);
  assert.match(again.text, /Somente eventos publicados podem ser cancelados/);

  const after2 = await A.get(`/organizer/events/${ev.id}`);
  assert.equal(managedStatus(after2.text), 'Cancelado');
  assert.match(after2.text, new RegExp(`id="event-name">${ev.name}<`));
});

test('cancelar rascunho → 409 com a mensagem; continua rascunho', async () => {
  const draft = await createEventVia(A);
  const r = await cancel(A, draft.id);
  assert.equal(r.status, 409);
  assert.match(r.text, /Somente eventos publicados podem ser cancelados/);
  assert.equal(managedStatus((await A.get(`/organizer/events/${draft.id}`)).text), 'Rascunho');
  const { rows } = await query('SELECT organizer_id FROM events WHERE id = $1', [draft.id]);
  assert.deepEqual(await cancelEvent(rows[0].organizer_id, draft.id),
    { ok: false, error: 'Somente eventos publicados podem ser cancelados' });
  assert.deepEqual(await cancelEvent('usr_outro', draft.id), { ok: false, notFound: true });
});

test('organizador B não cancela evento de A: 404 sem dados, evento inalterado (R13)', async () => {
  const ev = await publishedEvent(A);
  const r = await cancel(B, ev.id);
  assert.equal(r.status, 404);
  assert.doesNotMatch(r.text, new RegExp(ev.name));
  assert.equal((await cancel(B, 'evt_inexistente')).status, 404);
  const { rows } = await query('SELECT status FROM events WHERE id = $1', [ev.id]);
  assert.equal(rows[0].status, 'published');
  // sem login: não cancela
  const anon = await cancel(client(srv.base), ev.id);
  assert.notEqual(anon.location, `/organizer/events/${ev.id}`);
  assert.equal((await query('SELECT status FROM events WHERE id = $1', [ev.id])).rows[0].status, 'published');
});

test('motor: vagas zero, purchase recusa, fora de listOnSale (X-F03-F07-01)', async () => {
  const ev = await publishedEvent(A, { capacity: '4' });
  await buy(ev.id);
  assert.equal((await cancel(A, ev.id)).status, 302);
  assert.equal((await seatsFor(ev.id)).available, 0);
  assert.equal((await buy(ev.id)).error, 'event_not_available');
  assert.equal((await listOnSale()).some((e) => e.id === ev.id), false);
});

test('API de parceiros: some da listagem, compra 404, ingressos refunded/cancelled (X-F05-F07-01)', async () => {
  const ev = await publishedEvent(A, { capacity: '5', price: '50,00' });
  const listed = await api.get('/api/partner/events', { headers: KEY });
  assert.ok(listed.json.some((e) => e.id === ev.id));
  const body = (card) => ({ buyerEmail: 'parceiro@example.com', cardNumber: card });
  const t5 = await api.post(`/api/partner/events/${ev.id}/purchases`, { json: body('4000000000000003'), headers: KEY });
  const t6 = await api.post(`/api/partner/events/${ev.id}/purchases`, { json: body('4000000000000001'), headers: KEY });
  assert.equal(t5.status, 202);
  assert.equal(t6.status, 202);
  const ticket = async (id) => (await api.get(`/api/partner/tickets/${id}`, { headers: KEY })).json;
  assert.ok(await eventually(async () => (await ticket(t6.json.ticketId)).status === 'confirmed'));
  assert.equal((await ticket(t5.json.ticketId)).status, 'pending');

  assert.equal((await cancel(A, ev.id)).status, 302);
  assert.equal((await ticket(t6.json.ticketId)).status, 'refunded');
  assert.equal((await ticket(t5.json.ticketId)).status, 'cancelled');

  const after2 = await api.get('/api/partner/events', { headers: KEY });
  assert.equal(after2.json.some((e) => e.id === ev.id), false);
  const p = await api.post(`/api/partner/events/${ev.id}/purchases`, { json: body('4000000000000001'), headers: KEY });
  assert.equal(p.status, 404);
  assert.equal(p.text, '{"error":"event_not_available"}');

  // resposta tardia de T5 entregue: continua cancelled
  assert.ok(await eventually(async () => {
    const { rows } = await query('SELECT delivered_at FROM gateway_charges WHERE ticket_id = $1', [t5.json.ticketId]);
    return rows[0].delivered_at !== null;
  }));
  assert.equal((await ticket(t5.json.ticketId)).status, 'cancelled');
});

test('vitrine: evento some da lista, página 404 sem purchase-form, POST de compra recusado (X-F04-F07-01)', async () => {
  const ev = await publishedEvent(A);
  const { c: P } = await signupParticipant(srv.base);
  assert.match((await P.get('/')).text, new RegExp(`data-event-id="${ev.id}"`));
  assert.match((await P.get(`/events/${ev.id}`)).text, /id="purchase-form"/);

  assert.equal((await cancel(A, ev.id)).status, 302);
  assert.doesNotMatch((await P.get('/')).text, new RegExp(ev.id));
  const pageAfter = await P.get(`/events/${ev.id}`);
  assert.equal(pageAfter.status, 404);
  assert.doesNotMatch(pageAfter.text, /purchase-form/);
  const post = await P.post(`/events/${ev.id}/purchase`, { form: { cardNumber: '4000000000000001' } });
  assert.equal(post.status, 404);
  const { rows } = await query('SELECT count(*)::int AS n FROM tickets WHERE event_id = $1', [ev.id]);
  assert.equal(rows[0].n, 0);
});
