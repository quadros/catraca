import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, client, uniqueEmail, SEED } from './helpers.js';
import { seed } from '../src/seed.js';
import { query } from '../src/db.js';
import { formatBRL, parseReais, parseDatetimeLocal, toIsoBR, formatDateTime } from '../src/format.js';

let srv;
before(async () => { srv = await startServer(); });
after(async () => { await srv.close(); });

test('health responde 200', async () => {
  const r = await client(srv.base).get('/health');
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { ok: true });
});

test('participante cria conta, entra e sai', async () => {
  const c = client(srv.base);
  const email = uniqueEmail();
  const r = await c.post('/signup', { form: { name: 'Ana Teste', email, password: 'segredo1' } });
  assert.equal(r.status, 302);
  assert.match((await c.get('/')).text, /Ana Teste/);
  await c.post('/logout');
  assert.doesNotMatch((await c.get('/')).text, /Ana Teste/);
  const again = client(srv.base);
  const l = await again.post('/login', { form: { email, password: 'segredo1' } });
  assert.equal(l.status, 302);
  assert.equal(l.location, '/');
  const { rows } = await query('SELECT role FROM users WHERE email = $1', [email]);
  assert.equal(rows[0].role, 'participant');
});

test('cadastro rejeita e-mail repetido e campos vazios', async () => {
  const email = uniqueEmail();
  const c = client(srv.base);
  await c.post('/signup', { form: { name: 'X', email, password: 'segredo1' } });
  const dup = await client(srv.base).post('/signup', { form: { name: 'Y', email: email.toUpperCase(), password: 'segredo1' } });
  assert.equal(dup.status, 422);
  assert.match(dup.text, /E-mail já cadastrado/);
  const empty = await client(srv.base).post('/signup', { form: { name: '', email: '', password: '' } });
  assert.equal(empty.status, 422);
  assert.match(empty.text, /Informe nome, e-mail e senha/);
});

test('login com senha errada é rejeitado', async () => {
  const r = await client(srv.base).post('/login', { form: { email: SEED.orgA.email, password: 'errada' } });
  assert.equal(r.status, 422);
  assert.match(r.text, /E-mail ou senha inválidos/);
});

test('contas da seed entram com o destino certo', async () => {
  for (const [acc, dest] of [[SEED.orgA, '/organizer'], [SEED.orgB, '/organizer'], [SEED.participant, '/']]) {
    const r = await client(srv.base).post('/login', { form: acc });
    assert.equal(r.status, 302, acc.email);
    assert.equal(r.location, dest, acc.email);
  }
});

test('seed é idempotente', async () => {
  await seed({ log: () => {} });
  await seed({ log: () => {} });
  const { rows } = await query("SELECT count(*)::int AS n FROM users WHERE email LIKE '%@catraca.dev'");
  assert.equal(rows[0].n, 3);
  const r = await client(srv.base).post('/login', { form: SEED.orgA });
  assert.equal(r.status, 302);
});

test('área de organizador: visitante vai ao login, participante recebe 403', async () => {
  const v = await client(srv.base).get('/organizer');
  assert.equal(v.status, 302);
  assert.match(v.location, /^\/login\?next=/);
  const p = client(srv.base);
  await p.login(SEED.participant);
  const r = await p.get('/organizer');
  assert.equal(r.status, 403);
  const o = client(srv.base);
  await o.login(SEED.orgA);
  assert.equal((await o.get('/organizer')).status, 200);
});

test('next do login não permite redirecionamento externo', async () => {
  const r = await client(srv.base).post('/login', { form: { ...SEED.participant, next: '//evil.example' } });
  assert.equal(r.location, '/');
});

test('formatação de moeda e datas', () => {
  assert.equal(formatBRL(35000), 'R$ 350,00');
  assert.equal(formatBRL(150000), 'R$ 1.500,00');
  assert.equal(parseReais('150,00'), 15000);
  assert.equal(parseReais('150.00'), 15000);
  assert.equal(parseReais('1.500,00'), 150000);
  assert.equal(parseReais('100'), 10000);
  assert.equal(parseReais('abc'), null);
  const d = parseDatetimeLocal('2026-12-05T21:00');
  assert.equal(toIsoBR(d), '2026-12-05T21:00:00-03:00');
  assert.equal(formatDateTime(d), '05/12/2026 21:00');
  assert.equal(parseDatetimeLocal('2026-02-31T10:00'), null);
});
