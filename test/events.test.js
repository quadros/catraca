import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startServer, client, SEED, orgClient, createEventVia, publishVia, futureLocal, pastLocal,
} from './helpers.js';
import { listOnSale, getOnSale, validateEventInput } from '../src/events/repo.js';

let srv; let A; let B;
before(async () => {
  srv = await startServer();
  A = await orgClient(srv.base, 'orgA');
  B = await orgClient(srv.base, 'orgB');
});
after(async () => { await srv.close(); });

const statusOf = (html) => /id="event-status">([^<]*)</.exec(html)?.[1];

test('evento nasce rascunho com página de gestão própria (R01, R02, R04)', async () => {
  const ev = await createEventVia(A, { capacity: '2', price: '100,00' });
  assert.match(ev.id, /^evt_/);
  const r = await A.get(`/organizer/events/${ev.id}`);
  assert.equal(r.status, 200);
  assert.equal(statusOf(r.text), 'Rascunho');
  assert.match(r.text, new RegExp(ev.name));
  assert.match(r.text, /id="edit-form"/);
  assert.match(r.text, /id="publish-form"/);
  assert.match(r.text, /R\$ 100,00/);
});

test('data no passado é rejeitada ao criar e ao editar (R01)', async () => {
  const bad = await A.post('/organizer/events', { form: { name: 'Passado', venue: 'X', startsAt: pastLocal(), capacity: '2', price: '10' } });
  assert.equal(bad.status, 422);
  assert.match(bad.text, /A data de início precisa estar no futuro/);
  const ev = await createEventVia(A);
  const edit = await A.post(`/organizer/events/${ev.id}`, { form: { ...ev.form, startsAt: pastLocal() } });
  assert.equal(edit.status, 422);
  assert.match(edit.text, /A data de início precisa estar no futuro/);
});

test('lotação, preço e campos obrigatórios são validados (R01)', async () => {
  const base = { name: 'X', venue: 'Y', startsAt: futureLocal(), capacity: '2', price: '10' };
  const cases = [
    [{ capacity: '0' }, /A lotação deve ser um número inteiro maior ou igual a 1/],
    [{ capacity: '1.5' }, /A lotação deve ser um número inteiro/],
    [{ price: '0' }, /O preço deve ser maior que zero/],
    [{ price: '-3' }, /O preço deve ser maior que zero/],
    [{ name: '' }, /Informe o nome do evento/],
    [{ venue: '' }, /Informe o local/],
    [{ startsAt: 'amanhã' }, /Informe uma data de início válida/],
  ];
  for (const [override, msg] of cases) {
    const r = await A.post('/organizer/events', { form: { ...base, ...override } });
    assert.equal(r.status, 422, JSON.stringify(override));
    assert.match(r.text, msg);
  }
  assert.deepEqual(validateEventInput({ ...base, capacity: '1' }).errors, []);
});

test('publicar muda o status e só publicados entram em listOnSale (R02)', async () => {
  const ev = await createEventVia(A);
  assert.ok(!(await listOnSale()).some((e) => e.id === ev.id));
  assert.equal(await getOnSale(ev.id), null);
  await publishVia(A, ev.id);
  assert.equal(statusOf((await A.get(`/organizer/events/${ev.id}`)).text), 'Publicado');
  assert.ok((await listOnSale()).some((e) => e.id === ev.id));
  assert.equal((await getOnSale(ev.id)).id, ev.id);
  const again = await A.post(`/organizer/events/${ev.id}/publish`);
  assert.equal(again.status, 409);
});

test('evento publicado aceita aumento de lotação e mudança de preço (R03)', async () => {
  const ev = await createEventVia(A, { capacity: '2', price: '100,00' });
  await publishVia(A, ev.id);
  const r = await A.post(`/organizer/events/${ev.id}`, { form: { ...ev.form, capacity: '3', price: '150,00' } });
  assert.equal(r.status, 302);
  const page = (await A.get(`/organizer/events/${ev.id}`)).text;
  assert.match(page, /id="event-capacity">3</);
  assert.match(page, /id="event-price">R\$ 150,00</);
});

test('organizador só vê e opera os próprios eventos (R13)', async () => {
  const ev = await createEventVia(A);
  const listB = await B.get('/organizer');
  assert.equal(listB.status, 200);
  assert.doesNotMatch(listB.text, new RegExp(ev.name));
  assert.match((await A.get('/organizer')).text, new RegExp(ev.name));

  const direct = await B.get(`/organizer/events/${ev.id}`);
  assert.equal(direct.status, 404);
  assert.doesNotMatch(direct.text, new RegExp(ev.name));
  assert.doesNotMatch(direct.text, /event-capacity|event-price/);

  const edit = await B.post(`/organizer/events/${ev.id}`, { form: { ...ev.form, name: 'Hackeado' } });
  assert.equal(edit.status, 404);
  const pub = await B.post(`/organizer/events/${ev.id}/publish`);
  assert.equal(pub.status, 404);
  const pageA = (await A.get(`/organizer/events/${ev.id}`)).text;
  assert.equal(statusOf(pageA), 'Rascunho');
  assert.doesNotMatch(pageA, /Hackeado/);
});

test('participante e visitante não acessam a gestão de nenhum evento (R13)', async () => {
  const ev = await createEventVia(A);
  const visitor = await client(srv.base).get(`/organizer/events/${ev.id}`);
  assert.equal(visitor.status, 302);
  assert.match(visitor.location, /^\/login/);
  const p = client(srv.base);
  await p.login(SEED.participant);
  for (const path of ['/organizer', `/organizer/events/${ev.id}`]) {
    const r = await p.get(path);
    assert.equal(r.status, 403);
    assert.doesNotMatch(r.text, new RegExp(ev.name));
  }
});

test('id inexistente responde 404', async () => {
  assert.equal((await A.get('/organizer/events/evt_naoexiste')).status, 404);
});
