import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startServer, client, orgClient, publishedEvent, createEventVia, publishVia, signupParticipant, eventually, SEED,
} from './helpers.js';
import { query } from '../src/db.js';

let srv; let A;
before(async () => { srv = await startServer(); A = await orgClient(srv.base, 'orgA'); });
after(async () => { await srv.close(); });

const countTickets = async (eventId) =>
  (await query('SELECT count(*)::int AS n FROM tickets WHERE event_id = $1', [eventId])).rows[0].n;

/** Trecho do card do evento na vitrine (ou null). */
async function card(c, eventId) {
  const r = await c.get('/');
  assert.equal(r.status, 200);
  const m = new RegExp(`<li class="event-card" data-event-id="${eventId}">([\\s\\S]*?)</li>`).exec(r.text);
  return m ? m[1] : null;
}

/** Linha do ingresso em Meus ingressos: { status, code } por ordem de compra mais recente. */
function ticketRows(text) {
  return [...text.matchAll(/<tr class="ticket" data-ticket-id="([^"]+)">([\s\S]*?)<\/tr>/g)].map(([, id, row]) => ({
    id,
    row,
    status: /<td class="ticket-status">([^<]*)<\/td>/.exec(row)[1],
    code: /<td class="ticket-code">([^<]*)<\/td>/.exec(row)[1],
  }));
}

test('rascunho fora da vitrine e 404; publicado aparece com preço e vagas (X-F02-F04-01, F04-AC01)', async () => {
  const visitor = client(srv.base);
  const ev = await createEventVia(A, { capacity: '2', price: '100,00' });
  assert.equal(await card(visitor, ev.id), null);
  assert.doesNotMatch((await visitor.get('/')).text, new RegExp(ev.name));
  const p404 = await visitor.get(`/events/${ev.id}`);
  assert.equal(p404.status, 404);
  assert.doesNotMatch(p404.text, new RegExp(ev.name));
  assert.equal((await visitor.get('/events/evt_inexistente')).status, 404);

  await publishVia(A, ev.id);
  const c = await card(visitor, ev.id);
  assert.ok(c, 'publicado aparece na vitrine');
  assert.match(c, new RegExp(ev.name));
  assert.match(c, /Bar do Teste/);
  assert.match(c, /R\$ 100,00/);
  assert.match(c, /Vagas disponíveis: 2/);
  assert.match(c, /\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/);
  assert.match(c, new RegExp(`href="/events/${ev.id}"`));
  assert.equal((await visitor.get(`/events/${ev.id}`)).status, 200);
});

test('visitante é convidado a entrar e não compra (F04-AC05)', async () => {
  const ev = await publishedEvent(A);
  const visitor = client(srv.base);
  const page = await visitor.get(`/events/${ev.id}`);
  assert.match(page.text, /Entre para comprar/);
  assert.match(page.text, new RegExp(`/login\\?next=${encodeURIComponent(`/events/${ev.id}`)}`));
  assert.doesNotMatch(page.text, /purchase-form/);
  const r = await visitor.post(`/events/${ev.id}/purchase`, { form: { cardNumber: '4000000000000001' } });
  assert.equal(r.status, 302);
  assert.match(r.location, /^\/login/);
  assert.equal(await countTickets(ev.id), 0);
});

test('organizador não vê formulário de compra', async () => {
  const ev = await publishedEvent(A);
  const page = await A.get(`/events/${ev.id}`);
  assert.match(page.text, /Compras são feitas por participantes/);
  assert.doesNotMatch(page.text, /purchase-form/);
  assert.equal((await A.post(`/events/${ev.id}/purchase`, { form: { cardNumber: '4000000000000001' } })).status, 403);
  assert.equal(await countTickets(ev.id), 0);
});

test('participante do cadastro compra: pendente → confirmado; outro participante não vê (F04-AC02, AC03, X-F01-F04-01)', async () => {
  const ev = await publishedEvent(A, { capacity: '2' });
  const { c: u } = await signupParticipant(srv.base, 'Ana Compra');
  const page = await u.get(`/events/${ev.id}`);
  assert.match(page.text, /id="purchase-form"/);
  assert.match(page.text, /name="cardNumber"/);

  const r = await u.post(`/events/${ev.id}/purchase`, { form: { cardNumber: '4000 0000 0000 0003' } }); // lento
  assert.equal(r.status, 302);
  assert.equal(r.location, '/my/tickets');

  const mine = await u.get('/my/tickets');
  assert.equal(mine.status, 200);
  assert.match(mine.text, /id="my-tickets"/);
  const [row] = ticketRows(mine.text);
  assert.match(row.row, new RegExp(ev.name));
  assert.equal(row.status, 'pendente');
  assert.match(row.code, /^[A-Z0-9]{8}$/);

  const later = await eventually(async () => {
    const rows = ticketRows((await u.get('/my/tickets')).text);
    return rows[0]?.status === 'confirmado' ? rows[0] : null;
  });
  assert.ok(later, 'virou confirmado');
  assert.equal(later.code, row.code);
  assert.equal(later.id, row.id);

  const other = client(srv.base);
  await other.login(SEED.participant);
  const theirs = await other.get('/my/tickets');
  assert.equal(theirs.status, 200);
  assert.doesNotMatch(theirs.text, new RegExp(row.code));
  assert.doesNotMatch(theirs.text, new RegExp(row.id));
});

test('Meus ingressos vazio e acesso restrito', async () => {
  const { c } = await signupParticipant(srv.base);
  const r = await c.get('/my/tickets');
  assert.match(r.text, /Você ainda não tem ingressos/);
  assert.match(r.text, /href="\/my\/tickets">Meus ingressos/);
  const visitor = await client(srv.base).get('/my/tickets');
  assert.equal(visitor.status, 302);
  assert.match(visitor.location, /^\/login/);
  assert.equal((await A.get('/my/tickets')).status, 403);
});

test('cartão sem 16 dígitos: 422 com mensagem e nada criado (F04-AC05)', async () => {
  const ev = await publishedEvent(A);
  const { c } = await signupParticipant(srv.base);
  for (const cardNumber of ['123', '400000000000000a', '40000000000000011', '']) {
    const r = await c.post(`/events/${ev.id}/purchase`, { form: { cardNumber } });
    assert.equal(r.status, 422);
    assert.match(r.text, /O número do cartão deve ter 16 dígitos/);
    assert.match(r.text, /purchase-form/);
  }
  assert.equal(await countTickets(ev.id), 0);
  assert.match((await c.get('/my/tickets')).text, /Você ainda não tem ingressos/);
});

test('compra de rascunho ou inexistente responde 404', async () => {
  const draft = await createEventVia(A);
  const { c } = await signupParticipant(srv.base);
  assert.equal((await c.post(`/events/${draft.id}/purchase`, { form: { cardNumber: '4000000000000001' } })).status, 404);
  assert.equal((await c.post('/events/evt_inexistente/purchase', { form: { cardNumber: '4000000000000001' } })).status, 404);
  assert.equal(await countTickets(draft.id), 0);
});

test('pendente reduz vagas na vitrine e a recusa devolve (X-F03-F04-01)', async () => {
  const ev = await publishedEvent(A, { capacity: '2' });
  const { c } = await signupParticipant(srv.base);
  const visitor = client(srv.base);
  assert.match(await card(visitor, ev.id), /Vagas disponíveis: 2/);
  const r = await c.post(`/events/${ev.id}/purchase`, { form: { cardNumber: '4000000000000004' } }); // recusa lenta
  assert.equal(r.status, 302);
  assert.match(await card(visitor, ev.id), /Vagas disponíveis: 1/);
  assert.match((await visitor.get(`/events/${ev.id}`)).text, /Vagas disponíveis: 1/);
  assert.ok(await eventually(async () => /Vagas disponíveis: 2/.test(await card(visitor, ev.id))), 'vaga devolvida');
  const [row] = ticketRows((await c.get('/my/tickets')).text);
  assert.equal(row.status, 'recusado');
});

test('esgotado: página sem formulário, vitrine e tentativa com Ingressos esgotados (F04-AC04)', async () => {
  const ev = await publishedEvent(A, { capacity: '2' });
  const { c } = await signupParticipant(srv.base);
  for (let i = 0; i < 2; i += 1) {
    assert.equal((await c.post(`/events/${ev.id}/purchase`, { form: { cardNumber: '4000000000000003' } })).status, 302);
  }
  const page = await c.get(`/events/${ev.id}`);
  assert.match(page.text, /<p id="sold-out">Ingressos esgotados<\/p>/);
  assert.doesNotMatch(page.text, /purchase-form/);
  assert.match(await card(client(srv.base), ev.id), /Ingressos esgotados/);
  assert.match((await client(srv.base).get(`/events/${ev.id}`)).text, /Ingressos esgotados/);

  const r = await c.post(`/events/${ev.id}/purchase`, { form: { cardNumber: '4000000000000001' } });
  assert.equal(r.status, 409);
  assert.match(r.text, /Ingressos esgotados/);
  assert.doesNotMatch(r.text, /purchase-form/);
  assert.equal(await countTickets(ev.id), 2);
});

test('conteúdo do evento é escapado na vitrine e na página', async () => {
  const ev = await publishedEvent(A, { name: '<script>alert(1)</script> Show' });
  const v = client(srv.base);
  assert.doesNotMatch((await v.get('/')).text, /<script>alert/);
  assert.match((await v.get(`/events/${ev.id}`)).text, /&lt;script&gt;alert\(1\)&lt;\/script&gt; Show/);
});
