// API de parceiros (F05). Contrato FIXO do brief: campos, status HTTP e códigos de erro não podem mudar.
// Ordem no router: chave (401) → parser JSON → rotas → JSON malformado (422) → rota desconhecida (404).
import crypto from 'node:crypto';
import express from 'express';
import { config } from '../config.js';
import { toIsoBR } from '../format.js';
import { listOnSale } from '../events/repo.js';
import { purchase, seatsForMany, getTicket, isValidBuyerEmail, isValidCard } from '../sales/engine.js';

const digest = (value) => crypto.createHash('sha256').update(String(value)).digest();

/** Compara a chave em tempo constante (hash antes, para igualar os tamanhos). */
export function isValidKey(provided) {
  if (typeof provided !== 'string' || provided === '') return false;
  return crypto.timingSafeEqual(digest(provided), digest(config.partnerApiKey));
}

const fail = (res, status, error) => res.status(status).json({ error });

/** Express 4 não captura rejeições de handlers async. */
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

export function serializeEvent(event, seats) {
  return {
    id: event.id,
    name: event.name,
    startsAt: toIsoBR(event.startsAt),
    priceCents: event.priceCents,
    availableSeats: seats?.available ?? 0,
  };
}

export function serializeTicket(ticket) {
  return {
    ticketId: ticket.id,
    code: ticket.code,
    eventId: ticket.eventId,
    status: ticket.status,
    checkedIn: Boolean(ticket.checkedIn),
  };
}

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export const partnerRouter = express.Router();

// 1. Chave antes de tudo (inclusive do parser de JSON e de rotas desconhecidas).
partnerRouter.use((req, res, next) => {
  if (!isValidKey(req.get('X-Api-Key'))) return fail(res, 401, 'unauthorized');
  next();
});

// 2. Corpo JSON independentemente do Content-Type (corpo que não é JSON vira 422, nunca é ignorado).
partnerRouter.use(express.json({ type: () => true }));

partnerRouter.get('/events', wrap(async (req, res) => {
  const events = await listOnSale();
  const seats = await seatsForMany(events.map((e) => e.id));
  res.json(events.map((e) => serializeEvent(e, seats.get(e.id))));
}));

partnerRouter.post('/events/:eventId/purchases', wrap(async (req, res) => {
  const body = req.body;
  if (!isPlainObject(body) || !isValidBuyerEmail(body.buyerEmail) || !isValidCard(body.cardNumber)) {
    return fail(res, 422, 'invalid_request');
  }
  const r = await purchase({
    eventId: req.params.eventId,
    userId: null,
    buyerEmail: body.buyerEmail,
    cardNumber: body.cardNumber,
    channel: 'partner',
  });
  if (!r.ok) {
    const status = { invalid_request: 422, event_not_available: 404, sold_out: 409 }[r.error] ?? 500;
    return fail(res, status, r.error);
  }
  res.status(202).json({ ticketId: r.ticket.id, code: r.ticket.code, status: r.ticket.status });
}));

partnerRouter.get('/tickets/:ticketId', wrap(async (req, res) => {
  const ticket = await getTicket(req.params.ticketId);
  if (!ticket) return fail(res, 404, 'ticket_not_found');
  res.json(serializeTicket(ticket));
}));

// 3. Rota/método desconhecido sob /api/partner (com chave válida).
partnerRouter.use((req, res) => fail(res, 404, 'not_found'));

// 4. Erros: corpo ilegível (JSON malformado, grande demais, charset inválido — erros 4xx do body-parser) → 422;
// o resto → 500 JSON.
// eslint-disable-next-line no-unused-vars
partnerRouter.use((err, req, res, next) => {
  const status = err?.status ?? err?.statusCode;
  if (Number.isInteger(status) && status >= 400 && status < 500) return fail(res, 422, 'invalid_request');
  console.error(err);
  return fail(res, 500, 'internal_error');
});
