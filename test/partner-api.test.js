import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, client, orgClient, publishedEvent, createEventVia, eventually } from './helpers.js';
import { config } from '../src/config.js';
import { purchase } from '../src/sales/engine.js';
import { query } from '../src/db.js';

let srv; let A; let api;
const KEY = { 'X-Api-Key': config.partnerApiKey };
before(async () => { srv = await startServer(); A = await orgClient(srv.base, 'orgA'); api = client(srv.base); });
after(async () => { await srv.close(); });

const listEvents = () => api.get('/api/partner/events', { headers: KEY });
const findEvent = async (id) => (await listEvents()).json.find((e) => e.id === id);
const buy = (eventId, json, headers = KEY) => api.post(`/api/partner/events/${eventId}/purchases`, { json, headers });
const getTicket = (id) => api.get(`/api/partner/tickets/${id}`, { headers: KEY });
const body = (n = 1, card = '4000000000000001') => ({ buyerEmail: `parceiro${n}@example.com`, cardNumber: card });

test('sem chave ou com chave errada: 401 unauthorized nas três rotas (F05-AC01)', async () => {
  const ev = await publishedEvent(A);
  const calls = [
    (h) => api.get('/api/partner/events', { headers: h }),
    (h) => api.post(`/api/partner/events/${ev.id}/purchases`, { json: body(), headers: h }),
    (h) => api.get('/api/partner/tickets/x', { headers: h }),
  ];
  for (const call of calls) {
    for (const h of [{}, { 'X-Api-Key': 'errada' }, { 'X-Api-Key': '' }]) {
      const r = await call(h);
      assert.equal(r.status, 401);
      assert.equal(r.text, '{"error":"unauthorized"}');
      assert.match(r.headers.get('content-type'), /application\/json/);
    }
  }
  // chave verificada antes do corpo e da rota
  assert.equal((await api.post(`/api/partner/events/${ev.id}/purchases`, { json: '{malformado', headers: {} })).status, 401);
  assert.equal((await api.get('/api/partner/nada')).status, 401);
  const { rows } = await query('SELECT count(*)::int AS n FROM tickets WHERE event_id = $1', [ev.id]);
  assert.equal(rows[0].n, 0);
});

test('listagem: rascunho fora; publicado com campos do contrato (F05-AC02, X-F02-F05-01)', async () => {
  const draft = await createEventVia(A, { capacity: '2', price: '100,00', startsAt: '2030-12-05T21:00' });
  assert.equal(await findEvent(draft.id), undefined);
  await A.post(`/organizer/events/${draft.id}/publish`);
  const r = await listEvents();
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.json));
  const item = r.json.find((e) => e.id === draft.id);
  assert.deepEqual(item, {
    id: draft.id, name: draft.name, startsAt: '2030-12-05T21:00:00-03:00', priceCents: 10000, availableSeats: 2,
  });
  // ordenada por data
  const dates = r.json.map((e) => e.startsAt);
  assert.deepEqual(dates, [...dates].sort());
  for (const e of r.json) assert.match(e.startsAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}-03:00$/);
});

test('compra: 422 → 404 → 409 e 202 (F05-AC03, X-F02-F05-01)', async () => {
  const draft = await createEventVia(A);
  const ev = await publishedEvent(A, { capacity: '1' });
  const invalid = [
    { buyerEmail: 'a@example.com', cardNumber: '123' },
    { cardNumber: '4000000000000001' },
    { buyerEmail: 'x', cardNumber: '4000000000000001' },
    { buyerEmail: 'a@example.com' },
    { buyerEmail: 'a@example.com', cardNumber: 4000000000000001 },
    { buyerEmail: 'a@example.com', cardNumber: '400000000000000a' },
    { buyerEmail: 'a@example.com', cardNumber: '40000000000000011' },
    '{"buyerEmail":',
    '[]',
    'null',
    '"texto"',
  ];
  for (const target of [ev.id, draft.id, 'evt_inexistente']) {
    for (const json of invalid) {
      const r = await buy(target, json);
      assert.equal(r.status, 422, `${target} ${JSON.stringify(json)}`);
      assert.equal(r.text, '{"error":"invalid_request"}');
    }
  }
  // corpo sem Content-Type JSON também é inválido
  const form = await api.post(`/api/partner/events/${ev.id}/purchases`, { form: body(), headers: KEY });
  assert.equal(form.status, 422);

  for (const target of [draft.id, 'evt_inexistente']) {
    const r = await buy(target, body());
    assert.equal(r.status, 404);
    assert.equal(r.text, '{"error":"event_not_available"}');
  }

  const ok = await buy(ev.id, body(1, '4000000000000003'));
  assert.equal(ok.status, 202);
  assert.deepEqual(Object.keys(ok.json).sort(), ['code', 'status', 'ticketId']);
  assert.match(ok.json.ticketId, /^tkt_/);
  assert.match(ok.json.code, /^[A-Z0-9]{8}$/);
  assert.equal(ok.json.status, 'pending');

  const sold = await buy(ev.id, body(2));
  assert.equal(sold.status, 409);
  assert.equal(sold.text, '{"error":"sold_out"}');
  assert.equal((await buy(ev.id, { buyerEmail: 'a@example.com', cardNumber: '1' })).status, 422);
  assert.equal((await findEvent(ev.id)).availableSeats, 0);

  const { rows } = await query('SELECT channel, user_id FROM tickets WHERE event_id = $1', [ev.id]);
  assert.deepEqual(rows, [{ channel: 'partner', user_id: null }]);
  const drafts = await query('SELECT count(*)::int AS n FROM tickets WHERE event_id = $1', [draft.id]);
  assert.equal(drafts.rows[0].n, 0);
});

test('consulta de ingresso dos dois canais; inexistente 404 (F05-AC04, X-F03-F05-01)', async () => {
  const ev = await publishedEvent(A, { capacity: '3' });
  const viaApi = await buy(ev.id, body(1, '4000000000000003'));
  const r = await getTicket(viaApi.json.ticketId);
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, {
    ticketId: viaApi.json.ticketId, code: viaApi.json.code, eventId: ev.id, status: 'pending', checkedIn: false,
  });

  const { rows } = await query("SELECT id FROM users WHERE email = 'participante@catraca.dev'");
  const web = await purchase({
    eventId: ev.id, userId: rows[0].id, buyerEmail: 'participante@catraca.dev', cardNumber: '4000000000000001', channel: 'web',
  });
  const confirmed = await eventually(async () => {
    const t = await getTicket(web.ticket.id);
    return t.json.status === 'confirmed' && t;
  });
  assert.ok(confirmed, 'ingresso web confirmado');
  assert.deepEqual(confirmed.json, {
    ticketId: web.ticket.id, code: web.ticket.code, eventId: ev.id, status: 'confirmed', checkedIn: false,
  });

  await query('UPDATE tickets SET checked_in_at = now() WHERE id = $1', [web.ticket.id]);
  assert.equal((await getTicket(web.ticket.id)).json.checkedIn, true);

  const missing = await getTicket('tkt_nao_existe');
  assert.equal(missing.status, 404);
  assert.equal(missing.text, '{"error":"ticket_not_found"}');
});

test('pendente ocupa vaga e a recusa (cartão 0004) a devolve (X-F03-F05-01)', async () => {
  const ev = await publishedEvent(A, { capacity: '2' });
  assert.equal((await findEvent(ev.id)).availableSeats, 2);
  const r = await buy(ev.id, body(1, '4000000000000004'));
  assert.equal(r.status, 202);
  assert.equal((await getTicket(r.json.ticketId)).json.status, 'pending');
  assert.equal((await findEvent(ev.id)).availableSeats, 1);
  const declined = await eventually(async () => (await getTicket(r.json.ticketId)).json.status === 'declined');
  assert.ok(declined, 'ingresso recusado');
  assert.equal((await findEvent(ev.id)).availableSeats, 2);
});

test('rota desconhecida com chave válida: 404 not_found', async () => {
  for (const [method, path] of [['GET', '/api/partner/nada'], ['GET', '/api/partner/events/x/purchases'], ['POST', '/api/partner/events']]) {
    const r = method === 'GET' ? await api.get(path, { headers: KEY }) : await api.post(path, { json: {}, headers: KEY });
    assert.equal(r.status, 404, `${method} ${path}`);
    assert.equal(r.text, '{"error":"not_found"}');
  }
});

test('30 compras HTTP simultâneas em lotação 5: 5×202 e 25×409 (F05-AC05, 3 rodadas)', async () => {
  for (let round = 1; round <= 3; round += 1) {
    const ev = await publishedEvent(A, { capacity: '5', price: '10,00' });
    const results = await Promise.all(Array.from({ length: 30 }, (_, i) => buy(ev.id, body(`${round}-${i}`))));
    const counts = {};
    for (const r of results) counts[r.status] = (counts[r.status] ?? 0) + 1;
    assert.deepEqual(counts, { 202: 5, 409: 25 }, `rodada ${round}`);
    for (const r of results.filter((x) => x.status === 409)) assert.deepEqual(r.json, { error: 'sold_out' });
    const { rows } = await query('SELECT count(*)::int AS n FROM tickets WHERE event_id = $1', [ev.id]);
    assert.equal(rows[0].n, 5, `rodada ${round}: ingressos no banco`);
    assert.equal((await findEvent(ev.id)).availableSeats, 0);
  }
});
