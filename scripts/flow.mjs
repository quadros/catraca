#!/usr/bin/env node
// Fluxo do avaliador automatizado (F09). Roda contra o produto no ar, no modo padrão (atrasos reais do gateway).
// Uso: ./scripts/flow.sh   (variáveis opcionais: WEB, API, KEY)
// Cobre por HTTP os passos 2–16 do "Fluxo do avaliador" do brief. Termina com código ≠ 0 se algo falhar.
const WEB = (process.env.WEB || 'http://localhost:8787').replace(/\/$/, '');
const API = (process.env.API || WEB).replace(/\/$/, '');
const KEY = process.env.KEY || 'catraca-partner-key-2026';
const STAMP = Date.now().toString(36);

let failures = 0;
const t0 = Date.now();
const elapsed = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function step(title) { console.log(`\n== ${title}  [${elapsed()}]`); }
function check(label, ok, observed) {
  if (!ok) failures += 1;
  console.log(`  ${ok ? 'ok     ' : 'FALHOU '} ${label}${observed !== undefined ? `  → ${typeof observed === 'string' ? observed : JSON.stringify(observed)}` : ''}`);
  return ok;
}
async function until(fn, timeoutMs, interval = 250) {
  const end = Date.now() + timeoutMs;
  let last;
  while (Date.now() < end) { last = await fn(); if (last) return last; await sleep(interval); }
  return last;
}
async function sleepUntil(ts) { const ms = ts - Date.now(); if (ms > 0) await sleep(ms); }

// ---------- cliente web com cookies ----------
function webClient() {
  const jar = new Map();
  async function req(method, path, form) {
    const headers = {};
    if (jar.size) headers.cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    let body;
    if (form) { headers['content-type'] = 'application/x-www-form-urlencoded'; body = new URLSearchParams(form).toString(); }
    const res = await fetch(WEB + path, { method, headers, body, redirect: 'manual' });
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair] = c.split(';'); const i = pair.indexOf('=');
      const v = pair.slice(i + 1);
      if (!v || /expires=Thu, 01 Jan 1970/i.test(c)) jar.delete(pair.slice(0, i)); else jar.set(pair.slice(0, i), v);
    }
    return { status: res.status, location: res.headers.get('location') || '', text: await res.text() };
  }
  return {
    get: (p) => req('GET', p),
    post: (p, f = {}) => req('POST', p, f),
    async login(email, password = 'catraca123') {
      const r = await req('POST', '/login', { email, password });
      if (r.status !== 302) throw new Error(`login falhou para ${email}: ${r.status}`);
    },
  };
}

// ---------- API de parceiros ----------
async function api(method, path, { body, key = KEY, raw } = {}) {
  const headers = {};
  if (key !== null) headers['X-Api-Key'] = key;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(API + path, { method, headers, body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined) });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch { /* */ }
  return { status: res.status, json, text };
}
const listEvents = async () => (await api('GET', '/api/partner/events')).json ?? [];
const apiBuy = (id, card, email = `flow-${STAMP}@example.com`) =>
  api('POST', `/api/partner/events/${id}/purchases`, { body: { buyerEmail: email, cardNumber: card } });
const ticket = async (id) => (await api('GET', `/api/partner/tickets/${id}`)).json;

// ---------- helpers de página ----------
const pad = (n) => String(n).padStart(2, '0');
function localDate(daysFromNow, hour = 21) {
  const d = new Date(Date.now() + daysFromNow * 86400000 - 3 * 3600000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(hour)}:00`;
}
const NEXT_MONTH = localDate(32);
const YESTERDAY = localDate(-1, 10);

async function createEvent(c, { name, capacity, price }) {
  const form = { name, venue: 'Porão da Catraca', startsAt: NEXT_MONTH, capacity: String(capacity), price };
  const r = await c.post('/organizer/events', form);
  if (r.status !== 302) throw new Error(`criação de ${name} falhou: ${r.status}`);
  return { id: r.location.split('/').pop().split('?')[0], form, name };
}
const publish = (c, id) => c.post(`/organizer/events/${id}/publish`);
const pick = (html, id) => new RegExp(`id="${id}"[^>]*>([^<]*)<`).exec(html)?.[1]?.trim();
async function panel(c, id) {
  const html = (await c.get(`/organizer/events/${id}`)).text;
  const p = {};
  for (const k of ['confirmed', 'pending', 'checkins', 'available', 'revenue', 'refunded']) p[k] = pick(html, `panel-${k}`);
  return p;
}
const panelStr = (p) => `Confirmados ${p.confirmed}, Pendentes ${p.pending}, Check-ins ${p.checkins}, Vagas ${p.available}, Receita ${p.revenue}, Estornados ${p.refunded}`;
async function checkin(c, id, code) {
  const html = (await c.post(`/organizer/events/${id}/checkin`, { code })).text;
  return pick(html, 'checkin-result') ?? (/Evento cancelado/.test(html) ? 'Evento cancelado' : null);
}
function myTicketRows(html) {
  const rows = [];
  for (const m of html.matchAll(/<tr class="ticket"[\s\S]*?<\/tr>/g)) {
    rows.push({
      html: m[0],
      status: /class="ticket-status"[^>]*>([^<]*)</.exec(m[0])?.[1]?.trim(),
      code: /class="ticket-code"[^>]*>([^<]*)</.exec(m[0])?.[1]?.trim(),
    });
  }
  return rows;
}

async function main() {
  console.log(`Fluxo do avaliador — WEB=${WEB} API=${API}`);
  const health = await fetch(`${WEB}/health`).then((r) => r.status).catch(() => 0);
  if (health !== 200) { console.error('Produto fora do ar. Rode ./scripts/up.sh antes.'); process.exit(2); }

  const A = webClient(); await A.login('org.a@catraca.dev');
  const B = webClient(); await B.login('org.b@catraca.dev');
  const visitor = webClient();

  step('2. E1 em rascunho fica fora da vitrine e da API');
  const E1 = await createEvent(A, { name: `E1 Jazz ${STAMP}`, capacity: 2, price: '100,00' });
  check('vitrine não mostra E1', !(await visitor.get('/')).text.includes(E1.name));
  check('API não lista E1', !(await listEvents()).some((e) => e.id === E1.id));

  step('3. data de ontem é rejeitada');
  const bad = await A.post('/organizer/events', { name: `Ontem ${STAMP}`, venue: 'X', startsAt: YESTERDAY, capacity: '2', price: '10,00' });
  check('criação rejeitada (422)', bad.status === 422, bad.status);
  check('nenhum evento "Ontem" criado', !(await A.get('/organizer')).text.includes(`Ontem ${STAMP}`));

  step('4. publicar E1');
  await publish(A, E1.id);
  check('vitrine mostra E1', (await visitor.get('/')).text.includes(E1.name));
  const e1 = (await listEvents()).find((e) => e.id === E1.id);
  check('API lista E1 com availableSeats 2 e priceCents 10000', e1?.availableSeats === 2 && e1?.priceCents === 10000, e1);

  step('5. participante novo compra na vitrine (0001)');
  const P = webClient();
  const pEmail = `flow-${STAMP}@example.com`;
  const su = await P.post('/signup', { name: `Participante Flow ${STAMP}`, email: pEmail, password: 'segredo1' });
  check('cadastro (302)', su.status === 302, su.status);
  const bought = await P.post(`/events/${E1.id}/purchase`, { cardNumber: '4000000000000001' });
  check('compra na vitrine aceita (302)', bought.status === 302, bought.status);
  let rows = myTicketRows((await P.get('/my/tickets')).text);
  check('Meus ingressos: pendente com evento e código', rows.length === 1 && rows[0].status === 'pendente' && rows[0].html.includes(E1.name) && /^[A-Z0-9]{8}$/.test(rows[0].code ?? ''), rows[0] && { status: rows[0].status, code: rows[0].code });
  const C1 = rows[0]?.code;
  const conf = await until(async () => myTicketRows((await P.get('/my/tickets')).text)[0]?.status === 'confirmado', 5500);
  check('confirmado em até 5 s', !!conf);

  step('6. compra pela API com 0004');
  const r6 = await apiBuy(E1.id, '4000000000000004', 't2@example.com');
  const tStep6 = Date.now();
  check('202 pending', r6.status === 202 && r6.json?.status === 'pending' && !!r6.json?.ticketId && !!r6.json?.code, { status: r6.status, body: r6.json });
  const T2 = r6.json?.ticketId; const C2 = r6.json?.code;
  check('listagem mostra availableSeats 0', (await listEvents()).find((e) => e.id === E1.id)?.availableSeats === 0);

  step('7. esgotado (antes de 30 s do passo 6)');
  const r7 = await apiBuy(E1.id, '4000000000000001');
  check('API 409 sold_out', r7.status === 409 && r7.json?.error === 'sold_out', { status: r7.status, body: r7.json });
  check('vitrine exibe "Ingressos esgotados" ao participante', (await P.get(`/events/${E1.id}`)).text.includes('Ingressos esgotados'));
  check('ainda dentro de 30 s do passo 6', Date.now() - tStep6 < 30000, `${((Date.now() - tStep6) / 1000).toFixed(1)}s`);

  step('8. 45 s depois do passo 6: T2 declined, vaga volta; T3 confirma');
  await sleepUntil(tStep6 + 45000);
  check('T2 declined', (await ticket(T2))?.status === 'declined', (await ticket(T2))?.status);
  check('availableSeats 1', (await listEvents()).find((e) => e.id === E1.id)?.availableSeats === 1);
  const r8 = await apiBuy(E1.id, '4000000000000001');
  const T3 = r8.json?.ticketId;
  check('T3 202', r8.status === 202, r8.status);
  check('T3 confirmed em até 5 s', !!(await until(async () => (await ticket(T3))?.status === 'confirmed', 5500)));

  step('9. lotação e preço; painel de E1');
  const low = await A.post(`/organizer/events/${E1.id}`, { ...E1.form, capacity: '1' });
  check('reduzir para 1 rejeitado', low.status === 422, low.status);
  const ok9 = await A.post(`/organizer/events/${E1.id}`, { ...E1.form, capacity: '3', price: '150,00' });
  check('preço R$ 150,00 e lotação 3 aceitos', ok9.status === 302, ok9.status);
  const r9 = await apiBuy(E1.id, '4000000000000001');
  check('T4 confirmed', r9.status === 202 && !!(await until(async () => (await ticket(r9.json.ticketId))?.status === 'confirmed', 5500)));
  let p = await panel(A, E1.id);
  check('painel E1: 3 / 0 / 0 / 0 / R$ 350,00 / 0', p.confirmed === '3' && p.pending === '0' && p.checkins === '0' && p.available === '0' && p.revenue === 'R$ 350,00' && p.refunded === '0', panelStr(p));

  step('10. check-in em E1');
  let msg = await checkin(A, E1.id, C1);
  check('C1 → Entrada liberada', msg === 'Entrada liberada', msg);
  msg = await checkin(A, E1.id, C1);
  check('C1 de novo → Ingresso já utilizado', msg === 'Ingresso já utilizado', msg);
  msg = await checkin(A, E1.id, C2);
  check('C2 → Ingresso não confirmado', msg === 'Ingresso não confirmado', msg);
  msg = await checkin(A, E1.id, 'ZZZZZZZZ');
  check('ZZZZZZZZ → Ingresso inválido para este evento', msg === 'Ingresso inválido para este evento', msg);
  p = await panel(A, E1.id);
  check('painel E1: Check-ins 1', p.checkins === '1', panelStr(p));
  const manageUrl = `/organizer/events/${E1.id}`;

  step('11. isolamento entre organizadores e papéis');
  check('lista de B não mostra E1', !(await B.get('/organizer')).text.includes(E1.name));
  let page = await B.get(manageUrl);
  check('B no endereço de E1: sem dados de E1', !page.text.includes(E1.name) && !page.text.includes('panel-') && !page.text.includes(C1), page.status);
  const E2 = await createEvent(B, { name: `E2 Workshop ${STAMP}`, capacity: 1, price: '20,00' });
  await publish(B, E2.id);
  const e2 = (await listEvents()).find((e) => e.id === E2.id);
  check('E2 na API', !!e2, e2);
  const r11 = await apiBuy(e2?.id ?? E2.id, '4000000000000001');
  const C3 = r11.json?.code;
  check('compra E2 202', r11.status === 202, r11.status);
  const S = webClient(); await S.login('participante@catraca.dev');
  page = await S.get(manageUrl);
  check('participante seed no endereço de E1: sem dados', !page.text.includes(E1.name), page.status);
  page = await visitor.get(manageUrl);
  check('visitante no endereço de E1: sem dados', !page.text.includes(E1.name), page.status);
  msg = await checkin(A, E1.id, C3);
  check('C3 em E1 → Ingresso inválido para este evento', msg === 'Ingresso inválido para este evento', msg);

  step('12. E3: T5 (0003), T6 (0001), cancelar antes de 30 s de T5');
  const E3 = await createEvent(A, { name: `E3 Meetup ${STAMP}`, capacity: 5, price: '50,00' });
  await publish(A, E3.id);
  const r5 = await apiBuy(E3.id, '4000000000000003');
  const tT5 = Date.now();
  const r6b = await apiBuy(E3.id, '4000000000000001');
  const T5 = r5.json?.ticketId; const T6 = r6b.json?.ticketId; const C6 = r6b.json?.code;
  check('T5 e T6 202', r5.status === 202 && r6b.status === 202);
  check('T6 confirmed', !!(await until(async () => (await ticket(T6))?.status === 'confirmed', 5500)));
  const cancel = await A.post(`/organizer/events/${E3.id}/cancel`);
  check('cancelamento aceito antes de 30 s de T5', cancel.status === 302 && Date.now() - tT5 < 30000, `${cancel.status} em ${((Date.now() - tT5) / 1000).toFixed(1)}s`);
  const tCancel = Date.now();

  step('13. E3 cancelado');
  check('E3 fora da vitrine', !(await visitor.get('/')).text.includes(E3.name));
  check('E3 fora da API', !(await listEvents()).some((e) => e.id === E3.id));
  const r13 = await apiBuy(E3.id, '4000000000000001');
  check('compra E3 → 404 event_not_available', r13.status === 404 && r13.json?.error === 'event_not_available', { status: r13.status, body: r13.json });
  const settled = await until(async () => (await ticket(T6))?.status === 'refunded' && (await ticket(T5))?.status === 'cancelled', 10000);
  check('T6 refunded e T5 cancelled em até 10 s', !!settled, `${(await ticket(T6))?.status}/${(await ticket(T5))?.status} após ${((Date.now() - tCancel) / 1000).toFixed(1)}s`);
  page = await A.get(`/organizer/events/${E3.id}`);
  check('gestão de E3 não permite editar', !page.text.includes('id="edit-form"') && pick(page.text, 'event-status') === 'Cancelado');
  const editE3 = await A.post(`/organizer/events/${E3.id}`, { ...E3.form, name: 'Editado' });
  check('POST de edição em E3 rejeitado', editE3.status >= 400, editE3.status);

  step('14. 45 s depois de T5');
  await sleepUntil(tT5 + 45000);
  check('T5 continua cancelled', (await ticket(T5))?.status === 'cancelled', (await ticket(T5))?.status);
  msg = await checkin(A, E3.id, C6);
  check('C6 em E3 → Evento cancelado', msg === 'Evento cancelado', msg);
  p = await panel(A, E3.id);
  check('painel E3: 0 / 0 / 0 / 0 / R$ 0,00 / 1', p.confirmed === '0' && p.pending === '0' && p.checkins === '0' && p.available === '0' && p.revenue === 'R$ 0,00' && p.refunded === '1', panelStr(p));

  step('15. rajada de 30 compras simultâneas (E4 e E5)');
  for (const label of ['E4', 'E5']) {
    const ev = await createEvent(A, { name: `${label} Carga ${STAMP}`, capacity: 5, price: '10,00' });
    await publish(A, ev.id);
    const codes = await Promise.all(Array.from({ length: 30 }, (_, i) =>
      apiBuy(ev.id, '4000000000000001', `carga${i + 1}@example.com`).then((r) => r.status)));
    const c202 = codes.filter((s) => s === 202).length; const c409 = codes.filter((s) => s === 409).length;
    check(`${label}: exatamente 5×202 e 25×409`, c202 === 5 && c409 === 25, `202=${c202} 409=${c409} outros=${30 - c202 - c409}`);
    const done = await until(async () => { const q = await panel(A, ev.id); return q.confirmed === '5' && q.available === '0' ? q : null; }, 10000);
    check(`${label}: painel Confirmados 5 e Vagas 0 em até 10 s`, !!done, done ? panelStr(done) : panelStr(await panel(A, ev.id)));
  }

  step('16. erros da API');
  const routes = [['GET', '/api/partner/events'], ['POST', `/api/partner/events/${E1.id}/purchases`], ['GET', `/api/partner/tickets/${T3}`]];
  for (const [m, path] of routes) {
    for (const key of [null, 'chave-errada']) {
      const r = await api(m, path, { key, body: m === 'POST' ? { buyerEmail: 'x@example.com', cardNumber: '4000000000000001' } : undefined });
      check(`${m} ${path.replace(/evt_\w+|tkt_\w+/, ':id')} ${key ? 'chave errada' : 'sem chave'} → 401 unauthorized`, r.status === 401 && r.text === '{"error":"unauthorized"}', `${r.status} ${r.text}`);
    }
  }
  const r16 = await api('POST', `/api/partner/events/${E1.id}/purchases`, { body: { buyerEmail: 'x@example.com', cardNumber: '123' } });
  check('cardNumber "123" → 422 invalid_request', r16.status === 422 && r16.json?.error === 'invalid_request', `${r16.status} ${r16.text}`);
  const r16b = await api('GET', '/api/partner/tickets/tkt_naoexiste');
  check('ticket inexistente → 404 ticket_not_found', r16b.status === 404 && r16b.json?.error === 'ticket_not_found', `${r16b.status} ${r16b.text}`);

  console.log(`\n${failures === 0 ? 'FLUXO OK' : `FLUXO FALHOU: ${failures} verificação(ões)`} em ${elapsed()}`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => { console.error('erro inesperado:', err); process.exit(1); });
