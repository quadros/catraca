// Utilitários dos testes: servidor em porta efêmera, cliente HTTP com cookie jar, dados únicos.
import { createApp } from '../src/app.js';
import { startWorkers } from '../src/workers.js';
import { seed } from '../src/seed.js';
import { closePool } from '../src/db.js';

export const SEED = {
  orgA: { email: 'org.a@catraca.dev', password: 'catraca123' },
  orgB: { email: 'org.b@catraca.dev', password: 'catraca123' },
  participant: { email: 'participante@catraca.dev', password: 'catraca123' },
};

let counter = 0;
export function unique(prefix = 'x') {
  counter += 1;
  return `${prefix}${Date.now().toString(36)}${process.pid}${counter}${Math.random().toString(36).slice(2, 6)}`;
}
export const uniqueEmail = () => `${unique('u')}@example.com`;

/** Sobe o app (e os workers) numa porta livre. Retorna { base, close }. */
export async function startServer() {
  await seed({ log: () => {} });
  const app = createApp();
  const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
  const stopWorkers = startWorkers({ log: () => {} });
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    base,
    async close() {
      await stopWorkers();
      await new Promise((r) => server.close(r));
      await closePool();
    },
  };
}

/** Cliente HTTP com cookie jar e sem seguir redirecionamentos. */
export function client(base) {
  const jar = new Map();
  async function request(method, path, { form, json, headers = {} } = {}) {
    const h = { ...headers };
    if (jar.size) h.cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    let body;
    if (form) { h['content-type'] = 'application/x-www-form-urlencoded'; body = new URLSearchParams(form).toString(); }
    if (json !== undefined) { h['content-type'] = 'application/json'; body = typeof json === 'string' ? json : JSON.stringify(json); }
    const res = await fetch(base + path, { method, headers: h, body, redirect: 'manual' });
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      const name = pair.slice(0, i); const value = pair.slice(i + 1);
      if (!value || /expires=Thu, 01 Jan 1970/i.test(c)) jar.delete(name); else jar.set(name, value);
    }
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch { /* html */ }
    return { status: res.status, location: res.headers.get('location'), text, json: data, headers: res.headers };
  }
  return {
    jar,
    get: (p, o) => request('GET', p, o),
    post: (p, o) => request('POST', p, o),
    async login({ email, password }) {
      const r = await request('POST', '/login', { form: { email, password } });
      if (r.status !== 302) throw new Error(`login falhou para ${email}: ${r.status}`);
      return r;
    },
  };
}

export async function signupParticipant(base, name = 'Pessoa Teste') {
  const c = client(base);
  const email = uniqueEmail();
  const r = await c.post('/signup', { form: { name, email, password: 'segredo1' } });
  if (r.status !== 302) throw new Error(`signup falhou: ${r.status}`);
  return { c, email, name };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Repete fn até retornar truthy ou estourar o tempo. */
export async function eventually(fn, { timeout = 5000, interval = 25 } = {}) {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeout) {
    last = await fn();
    if (last) return last;
    await sleep(interval);
  }
  return last;
}
