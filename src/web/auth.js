import crypto from 'node:crypto';
import { promisify } from 'node:util';
import express from 'express';
import { query } from '../db.js';
import { config } from '../config.js';
import { newId, randomToken } from '../ids.js';
import { page, html, errorList, sendMessagePage } from './layout.js';

const scrypt = promisify(crypto.scrypt);
const COOKIE = 'sid';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------- senha ----------
export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  const [alg, saltHex, hashHex] = String(stored).split('$');
  if (alg !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = await scrypt(password, Buffer.from(saltHex, 'hex'), expected.length);
  return crypto.timingSafeEqual(expected, actual);
}

export const normalizeEmail = (email) => String(email ?? '').trim().toLowerCase();
export const isValidEmail = (email) => EMAIL_RE.test(String(email ?? ''));

// ---------- sessão ----------
function parseCookies(header) {
  const out = {};
  for (const part of String(header ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export async function session(req, res, next) {
  req.user = null;
  try {
    const sid = parseCookies(req.headers.cookie)[COOKIE];
    if (sid) {
      const { rows } = await query(
        `SELECT u.id, u.name, u.email, u.role FROM sessions s JOIN users u ON u.id = s.user_id
          WHERE s.id = $1 AND s.expires_at > now()`, [sid]);
      req.user = rows[0] ?? null;
    }
    next();
  } catch (err) { next(err); }
}

async function startSession(res, userId) {
  const sid = randomToken();
  const expires = new Date(Date.now() + config.sessionDays * 86_400_000);
  await query('INSERT INTO sessions (id, user_id, expires_at) VALUES ($1, $2, $3)', [sid, userId, expires]);
  res.cookie(COOKIE, sid, { httpOnly: true, sameSite: 'lax', path: '/', expires });
}

// ---------- guardas ----------
function loginRedirect(req, res) {
  res.redirect(302, `/login?next=${encodeURIComponent(req.originalUrl)}`);
}

export function requireOrganizer(req, res, next) {
  if (!req.user) return loginRedirect(req, res);
  if (req.user.role !== 'organizer') {
    return sendMessagePage(res, 403, 'Acesso negado', 'Acesso restrito a organizadores.', req.user);
  }
  next();
}

export function requireParticipant(req, res, next) {
  if (!req.user) return loginRedirect(req, res);
  if (req.user.role !== 'participant') {
    return sendMessagePage(res, 403, 'Acesso negado', 'Acesso restrito a participantes.', req.user);
  }
  next();
}

// ---------- usuários ----------
export async function createUser({ name, email, password, role }) {
  const id = newId('usr');
  const passwordHash = await hashPassword(password);
  await query('INSERT INTO users (id, name, email, password_hash, role) VALUES ($1,$2,$3,$4,$5)',
    [id, name, normalizeEmail(email), passwordHash, role]);
  return { id, name, email: normalizeEmail(email), role };
}

/** Só aceita caminhos locais em ?next= (evita open redirect). */
function safeNext(next) {
  const s = String(next ?? '');
  return s.startsWith('/') && !s.startsWith('//') ? s : null;
}

// ---------- telas ----------
function signupForm({ values = {}, errors = [], user = null } = {}) {
  return page({ title: 'Criar conta', user, body: html`
    ${errorList(errors)}
    <form method="post" action="/signup" id="signup-form">
      <label>Nome <input name="name" value="${values.name ?? ''}" required></label>
      <label>E-mail <input name="email" type="email" value="${values.email ?? ''}" required></label>
      <label>Senha <input name="password" type="password" minlength="6" required></label>
      <button type="submit">Criar conta</button>
    </form>
    <p>Já tem conta? <a href="/login">Entrar</a></p>` });
}

function loginForm({ values = {}, errors = [], next = '' } = {}) {
  return page({ title: 'Entrar', body: html`
    ${errorList(errors)}
    <form method="post" action="/login" id="login-form">
      <input type="hidden" name="next" value="${next}">
      <label>E-mail <input name="email" type="email" value="${values.email ?? ''}" required></label>
      <label>Senha <input name="password" type="password" required></label>
      <button type="submit">Entrar</button>
    </form>
    <p>Novo por aqui? <a href="/signup">Criar conta</a></p>` });
}

export const authRouter = express.Router();

authRouter.get('/signup', (req, res) => res.type('html').send(signupForm({ user: req.user })));

authRouter.post('/signup', async (req, res, next) => {
  try {
    const name = String(req.body.name ?? '').trim();
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password ?? '');
    const values = { name, email };
    if (!name || !email || password.length < 6) {
      return res.status(422).type('html')
        .send(signupForm({ values, errors: ['Informe nome, e-mail e senha (mínimo 6 caracteres)'] }));
    }
    if (!isValidEmail(email)) {
      return res.status(422).type('html').send(signupForm({ values, errors: ['E-mail inválido'] }));
    }
    let user;
    try {
      user = await createUser({ name, email, password, role: 'participant' });
    } catch (err) {
      if (err.code === '23505') {
        return res.status(422).type('html').send(signupForm({ values, errors: ['E-mail já cadastrado'] }));
      }
      throw err;
    }
    await startSession(res, user.id);
    res.redirect(302, '/');
  } catch (err) { next(err); }
});

authRouter.get('/login', (req, res) => {
  res.type('html').send(loginForm({ next: safeNext(req.query.next) ?? '' }));
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password ?? '');
    const nextUrl = safeNext(req.body.next);
    const { rows } = await query('SELECT id, role, password_hash FROM users WHERE email = $1', [email]);
    const found = rows[0];
    if (!found || !(await verifyPassword(password, found.password_hash))) {
      return res.status(422).type('html')
        .send(loginForm({ values: { email }, errors: ['E-mail ou senha inválidos'], next: nextUrl ?? '' }));
    }
    await startSession(res, found.id);
    const fallback = found.role === 'organizer' ? '/organizer' : '/';
    res.redirect(302, nextUrl ?? fallback);
  } catch (err) { next(err); }
});

authRouter.post('/logout', async (req, res, next) => {
  try {
    const sid = parseCookies(req.headers.cookie)[COOKIE];
    if (sid) await query('DELETE FROM sessions WHERE id = $1', [sid]);
    res.clearCookie(COOKIE, { path: '/' });
    res.redirect(302, '/');
  } catch (err) { next(err); }
});
