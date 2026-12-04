import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, client, orgClient, publishedEvent, createEventVia, signupParticipant, eventually, SEED } from './helpers.js';
import { config } from '../src/config.js';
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

const LABELS = ['Confirmados', 'Pendentes', 'Check-ins', 'Vagas disponíveis', 'Receita', 'Estornados'];

/** Lê o painel da página de gestão: { confirmed, pending, checkins, available, revenue, refunded } (texto do <dd>). */
async function panel(eventId, c = A) {
  const r = await c.get(`/organizer/events/${eventId}`);
  assert.equal(r.status, 200);
  const out = {};
  for (const [, key, value] of r.text.matchAll(/<dd id="panel-([a-z]+)">([^<]*)<\/dd>/g)) out[key] = value;
  return out;
}
const expectPanel = (p, expected) => assert.deepEqual(p, expected);
const waitPanel = async (eventId, pred) => eventually(async () => { const p = await panel(eventId); return pred(p) ? p : null; });

const apiBuy = async (eventId, card, n = 1) => {
  const r = await api.post(`/api/partner/events/${eventId}/purchases`, {
    json: { buyerEmail: `painel${n}@example.com`, cardNumber: card }, headers: KEY,
  });
  assert.equal(r.status, 202, r.text);
  return r.json.ticketId ?? r.json.id;
};
const webBuy = async (u, eventId, card) => {
  const r = await u.post(`/events/${eventId}/purchase`, { form: { cardNumber: card } });
  assert.equal(r.status, 302);
  assert.equal(r.location, '/my/tickets');
};
const ticketsOf = async (eventId) =>
  (await query('SELECT id, status, channel, price_cents FROM tickets WHERE event_id = $1 ORDER BY created_at, id', [eventId])).rows;

test('evento sem vendas: rótulos, zeros, vagas = lotação e R$ 0,00; seção antes da edição (F08-AC01)', async () => {
  const ev = await publishedEvent(A, { capacity: '2', price: '100,00' });
  const r = await A.get(`/organizer/events/${ev.id}`);
  assert.match(r.text, /<dl id="panel">/);
  for (const label of LABELS) assert.match(r.text, new RegExp(`<dt>${label}</dt>`));
  assert.ok(r.text.indexOf('id="panel"') < r.text.indexOf('id="edit"'), 'painel antes do formulário de edição');
  expectPanel(await panel(ev.id), {
    confirmed: '0', pending: '0', checkins: '0', available: '2', revenue: 'R$ 0,00', refunded: '0',
  });
  // rascunho também mostra o painel (lotação cheia disponível)
  const draft = await createEventVia(A, { capacity: '4' });
  assert.equal((await panel(draft.id)).available, '4');
});

test('fluxo: vitrine + API, pendente e recusado, troca de preço e lotação → R$ 350,00; check-in (F08-AC01, F08-AC02, X-F03/F04/F05-F08-01)', async () => {
  const ev = await publishedEvent(A, { capacity: '2', price: '100,00' });
  const { c: u } = await signupParticipant(srv.base, 'Painel Web');

  // vitrine (F04), aprovado lento → pendente primeiro
  await webBuy(u, ev.id, '4000000000000003');
  let p = await panel(ev.id);
  assert.equal(p.pending, '1');
  assert.equal(p.available, '1');
  assert.equal(p.confirmed, '0');
  p = await waitPanel(ev.id, (x) => x.confirmed === '1');
  expectPanel(p, { confirmed: '1', pending: '0', checkins: '0', available: '1', revenue: 'R$ 100,00', refunded: '0' });

  // API (F05), recusado lento: pendente ocupa vaga; depois da recusa não conta em nada
  await apiBuy(ev.id, '4000000000000004', 1);
  p = await panel(ev.id);
  assert.equal(p.pending, '1');
  assert.equal(p.available, '0');
  assert.equal(p.confirmed, '1');
  p = await waitPanel(ev.id, (x) => x.pending === '0');
  expectPanel(p, { confirmed: '1', pending: '0', checkins: '0', available: '1', revenue: 'R$ 100,00', refunded: '0' });

  // API, aprovado: 2 confirmados a R$ 100,00
  await apiBuy(ev.id, '4000000000000001', 2);
  p = await waitPanel(ev.id, (x) => x.confirmed === '2');
  expectPanel(p, { confirmed: '2', pending: '0', checkins: '0', available: '0', revenue: 'R$ 200,00', refunded: '0' });

  // gestão: preço R$ 150,00 e lotação 3
  const edit = await A.post(`/organizer/events/${ev.id}`, { form: { ...ev.form, capacity: '3', price: '150,00' } });
  assert.equal(edit.status, 302);
  assert.equal((await panel(ev.id)).available, '1');

  // mais um confirmado pela API, já a R$ 150,00
  await apiBuy(ev.id, '4000000000000001', 3);
  p = await waitPanel(ev.id, (x) => x.confirmed === '3' && x.pending === '0');
  expectPanel(p, { confirmed: '3', pending: '0', checkins: '0', available: '0', revenue: 'R$ 350,00', refunded: '0' });

  const tickets = await ticketsOf(ev.id);
  assert.deepEqual(tickets.map((t) => t.channel), ['web', 'partner', 'partner', 'partner']);
  assert.deepEqual(tickets.map((t) => t.status), ['confirmed', 'declined', 'confirmed', 'confirmed']);
  assert.deepEqual(tickets.map((t) => t.price_cents), [10000, 10000, 10000, 15000]);

  // check-in (F06 em paralelo: simulado via SQL) conta em Check-ins e continua em Confirmados
  await query('UPDATE tickets SET checked_in_at = now() WHERE id = $1', [tickets[0].id]);
  expectPanel(await panel(ev.id), {
    confirmed: '3', pending: '0', checkins: '1', available: '0', revenue: 'R$ 350,00', refunded: '0',
  });
});

test('estornado e cancelado fora de Confirmados e da Receita; estornado em Estornados (X-F03-F08-01)', async () => {
  const ev = await publishedEvent(A, { capacity: '5', price: '100,00' });
  for (let i = 1; i <= 3; i += 1) await apiBuy(ev.id, '4000000000000001', 10 + i);
  await waitPanel(ev.id, (x) => x.confirmed === '3');
  const [t1, t2] = await ticketsOf(ev.id);
  // F07 em paralelo: estorno/cancelamento simulados via SQL; check-in num estornado não conta
  await query(`UPDATE tickets SET status = 'refunded', checked_in_at = now() WHERE id = $1`, [t1.id]);
  await query(`UPDATE tickets SET status = 'cancelled' WHERE id = $1`, [t2.id]);
  expectPanel(await panel(ev.id), {
    confirmed: '1', pending: '0', checkins: '0', available: '4', revenue: 'R$ 100,00', refunded: '1',
  });
});

test('evento cancelado: vagas disponíveis 0 (R05)', async () => {
  const ev = await publishedEvent(A, { capacity: '3' });
  await query(`UPDATE events SET status = 'cancelled' WHERE id = $1`, [ev.id]);
  assert.equal((await panel(ev.id)).available, '0');
});

test('painel só para o dono: B recebe 404 sem números; participante e visitante não acessam (X-F02-F08-01)', async () => {
  const ev = await publishedEvent(A, { capacity: '2' });
  await apiBuy(ev.id, '4000000000000001', 20);
  const rb = await B.get(`/organizer/events/${ev.id}`);
  assert.equal(rb.status, 404);
  assert.doesNotMatch(rb.text, /panel-/);
  assert.doesNotMatch(rb.text, /id="panel"/);

  const visitor = await client(srv.base).get(`/organizer/events/${ev.id}`);
  assert.equal(visitor.status, 302);
  assert.doesNotMatch(visitor.text, /panel-/);

  const participant = client(srv.base);
  await participant.login(SEED.participant);
  const rp = await participant.get(`/organizer/events/${ev.id}`);
  assert.notEqual(rp.status, 200);
  assert.doesNotMatch(rp.text, /panel-/);

  // vitrine pública não mostra o painel
  assert.doesNotMatch((await client(srv.base).get(`/events/${ev.id}`)).text, /panel-/);
});
