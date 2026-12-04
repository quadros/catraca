import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, client, orgClient, publishedEvent, signupParticipant, eventually } from './helpers.js';
import { config } from '../src/config.js';
import { query } from '../src/db.js';
import { checkIn } from '../src/checkin/service.js';

let srv; let A; let B; let api;
const KEY = { 'X-Api-Key': config.partnerApiKey };
before(async () => {
  srv = await startServer();
  A = await orgClient(srv.base, 'orgA');
  B = await orgClient(srv.base, 'orgB');
  api = client(srv.base);
});
after(async () => { await srv.close(); });

const MSG = {
  invalid: 'Ingresso inválido para este evento',
  event_cancelled: 'Evento cancelado',
  not_confirmed: 'Ingresso não confirmado',
  already_used: 'Ingresso já utilizado',
  ok: 'Entrada liberada',
};

/** POST de check-in como o organizador `c`; devolve { status, result, message, text }. */
async function ci(c, eventId, code) {
  const r = await c.post(`/organizer/events/${eventId}/checkin`, { form: { code } });
  const m = /<p id="checkin-result" data-result="([^"]*)">([^<]*)<\/p>/.exec(r.text);
  return { status: r.status, result: m?.[1], message: m?.[2], text: r.text };
}

async function expectCheckin(c, eventId, code, result) {
  const r = await ci(c, eventId, code);
  assert.equal(r.status, 200, `check-in ${code}`);
  assert.equal(r.result, result, `check-in ${code}`);
  assert.equal(r.message, MSG[result], `check-in ${code}`);
  return r;
}

const getTicket = (id) => api.get(`/api/partner/tickets/${id}`, { headers: KEY });

/** Compra pela API de parceiros (F05). Retorna { ticketId, code, status }. */
async function apiBuy(eventId, card = '4000000000000001') {
  const r = await api.post(`/api/partner/events/${eventId}/purchases`, {
    json: { buyerEmail: 'parceiro@example.com', cardNumber: card }, headers: KEY,
  });
  assert.equal(r.status, 202);
  return r.json;
}

/** Compra pela API e espera a confirmação do gateway. */
async function apiConfirmed(eventId) {
  const t = await apiBuy(eventId, '4000000000000001');
  const done = await eventually(async () => (await getTicket(t.ticketId)).json.status === 'confirmed');
  assert.ok(done, 'ingresso da API confirmado');
  return t;
}

/** Compra pela API com 0004 e adia a resposta do gateway: fica pendente de forma determinística. */
async function apiPending(eventId) {
  const t = await apiBuy(eventId, '4000000000000004');
  await query(`UPDATE gateway_charges SET respond_at = now() + interval '1 hour' WHERE ticket_id = $1`, [t.ticketId]);
  assert.equal((await getTicket(t.ticketId)).json.status, 'pending');
  return t;
}

test('página de gestão do dono tem a seção de check-in, sem resultado antes do envio (X-F02-F06-01)', async () => {
  const ev = await publishedEvent(A);
  const r = await A.get(`/organizer/events/${ev.id}`);
  assert.equal(r.status, 200);
  assert.match(r.text, /<section id="checkin">/);
  assert.match(r.text, new RegExp(`<form id="checkin-form" method="post" action="/organizer/events/${ev.id}/checkin">`));
  assert.match(r.text, /name="code"/);
  assert.doesNotMatch(r.text, /checkin-result/);
});

test('vitrine: confirmado → Entrada liberada; de novo → Ingresso já utilizado (F06-AC02, X-F04-F06-01)', async () => {
  const ev = await publishedEvent(A, { capacity: '3' });
  const { c: u } = await signupParticipant(srv.base);
  const buy = await u.post(`/events/${ev.id}/purchase`, { form: { cardNumber: '4000 0000 0000 0001' } });
  assert.equal(buy.status, 302);
  const code = await eventually(async () => {
    const { rows } = await query(`SELECT code FROM tickets WHERE event_id = $1 AND status = 'confirmed' AND channel = 'web'`, [ev.id]);
    return rows[0]?.code;
  });
  assert.ok(code, 'ingresso da vitrine confirmado');
  assert.match((await u.get('/my/tickets')).text, new RegExp(code));

  const first = await expectCheckin(A, ev.id, code, 'ok');
  assert.match(first.text, /id="checkin-form"/, 'o formulário continua disponível');
  const { rows } = await query('SELECT checked_in_at FROM tickets WHERE code = $1', [code]);
  assert.ok(rows[0].checked_in_at, 'check-in registrado');
  await expectCheckin(A, ev.id, code, 'already_used');
  await expectCheckin(A, ev.id, code, 'already_used');
});

test('API: pendente → Ingresso não confirmado; confirmado com código minúsculo e espaços → Entrada liberada e checkedIn (X-F05-F06-01)', async () => {
  const ev = await publishedEvent(A, { capacity: '3' });
  const pending = await apiPending(ev.id);
  await expectCheckin(A, ev.id, pending.code, 'not_confirmed');
  assert.equal((await getTicket(pending.ticketId)).json.checkedIn, false);

  const t = await apiConfirmed(ev.id);
  assert.equal((await getTicket(t.ticketId)).json.checkedIn, false);
  await expectCheckin(A, ev.id, `  ${t.code.toLowerCase()}  `, 'ok');
  const after = await getTicket(t.ticketId);
  assert.equal(after.json.checkedIn, true);
  assert.equal(after.json.status, 'confirmed');
  await expectCheckin(A, ev.id, t.code, 'already_used');
});

test('recusado e inexistentes → mensagens de R10', async () => {
  const ev = await publishedEvent(A, { capacity: '3' });
  const t = await apiBuy(ev.id, '4000000000000002');
  assert.ok(await eventually(async () => (await getTicket(t.ticketId)).json.status === 'declined'));
  await expectCheckin(A, ev.id, t.code, 'not_confirmed');
  await expectCheckin(A, ev.id, 'ZZZZZZZZ', 'invalid');
  await expectCheckin(A, ev.id, '   ', 'invalid');
  await expectCheckin(A, ev.id, '', 'invalid');
});

test('código existente de outro evento → Ingresso inválido para este evento (X-F03-F06-01)', async () => {
  const e1 = await publishedEvent(A);
  const otherOwn = await publishedEvent(A);
  const ofB = await publishedEvent(B);
  const tOwn = await apiConfirmed(otherOwn.id);
  const tB = await apiConfirmed(ofB.id);
  await expectCheckin(A, e1.id, tOwn.code, 'invalid');
  await expectCheckin(A, e1.id, tB.code, 'invalid');
  // nada foi registrado nos ingressos dos outros eventos
  assert.equal((await getTicket(tOwn.ticketId)).json.checkedIn, false);
  assert.equal((await getTicket(tB.ticketId)).json.checkedIn, false);
  // e no evento certo o código funciona
  await expectCheckin(A, otherOwn.id, tOwn.code, 'ok');
});

test('cancelled event takes precedence over status and usage', async () => {
  const ev = await publishedEvent(A, { capacity: '5' });
  const other = await publishedEvent(A);
  const confirmed = await apiConfirmed(ev.id);
  const used = await apiConfirmed(ev.id);
  await expectCheckin(A, ev.id, used.code, 'ok');
  const pending = await apiPending(ev.id);
  const declined = await apiBuy(ev.id, '4000000000000002');
  assert.ok(await eventually(async () => (await getTicket(declined.ticketId)).json.status === 'declined'));
  const foreign = await apiConfirmed(other.id);

  // cancelamento é da F07: aqui, direto no banco (status dos ingressos intocado)
  await query(`UPDATE events SET status = 'cancelled', cancelled_at = now() WHERE id = $1`, [ev.id]);

  // 1. inválido continua inválido
  await expectCheckin(A, ev.id, 'ZZZZZZZZ', 'invalid');
  await expectCheckin(A, ev.id, foreign.code, 'invalid');
  // 2. evento cancelado vence não confirmado / já utilizado / liberado
  await expectCheckin(A, ev.id, confirmed.code, 'event_cancelled');
  await expectCheckin(A, ev.id, pending.code, 'event_cancelled');
  await expectCheckin(A, ev.id, declined.code, 'event_cancelled');
  await expectCheckin(A, ev.id, used.code, 'event_cancelled');
  // nenhum check-in novo foi gravado
  assert.equal((await getTicket(confirmed.ticketId)).json.checkedIn, false);
  // o campo continua disponível na página do evento cancelado
  assert.match((await A.get(`/organizer/events/${ev.id}`)).text, /id="checkin-form"/);
});

test('organizador B não opera check-in de evento de A: 404 sem dados (X-F02-F06-01)', async () => {
  const ev = await publishedEvent(A);
  const t = await apiConfirmed(ev.id);
  const r = await B.post(`/organizer/events/${ev.id}/checkin`, { form: { code: t.code } });
  assert.equal(r.status, 404);
  assert.doesNotMatch(r.text, new RegExp(ev.id));
  assert.doesNotMatch(r.text, new RegExp(ev.name));
  assert.doesNotMatch(r.text, /checkin-result/);
  for (const m of Object.values(MSG)) assert.doesNotMatch(r.text, new RegExp(m));
  assert.equal((await getTicket(t.ticketId)).json.checkedIn, false, 'nada registrado');
  // inexistente também 404; visitante e participante não operam
  assert.equal((await B.post('/organizer/events/evt_inexistente/checkin', { form: { code: t.code } })).status, 404);
  const visitor = await client(srv.base).post(`/organizer/events/${ev.id}/checkin`, { form: { code: t.code } });
  assert.notEqual(visitor.status, 200);
  const { c: u } = await signupParticipant(srv.base);
  const asParticipant = await u.post(`/organizer/events/${ev.id}/checkin`, { form: { code: t.code } });
  assert.notEqual(asParticipant.status, 200);
  assert.equal((await getTicket(t.ticketId)).json.checkedIn, false);
  // o dono ainda consegue
  await expectCheckin(A, ev.id, t.code, 'ok');
});

test('check-ins simultâneos do mesmo código liberam uma única entrada (FOR UPDATE)', async () => {
  const ev = await publishedEvent(A);
  const t = await apiConfirmed(ev.id);
  const results = await Promise.all(Array.from({ length: 8 }, () => checkIn(ev.id, t.code)));
  assert.equal(results.filter((r) => r.result === 'ok').length, 1);
  assert.equal(results.filter((r) => r.result === 'already_used').length, 7);
  for (const r of results) assert.equal(r.message, MSG[r.result]);
});
