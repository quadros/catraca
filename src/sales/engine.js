// Motor de vendas (F03): compra atômica, vagas, consultas de ingresso e aplicação da resposta do gateway.
import crypto from 'node:crypto';
import { query, tx } from '../db.js';
import { newId } from '../ids.js';
import { lockEvent } from '../events/repo.js';
import { submitCharge } from './gateway.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CARD_RE = /^\d{16}$/;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem 0/O/1/I

export const isValidCard = (card) => typeof card === 'string' && CARD_RE.test(card);
export const isValidBuyerEmail = (email) => typeof email === 'string' && EMAIL_RE.test(email.trim());

export function generateCode() {
  const bytes = crypto.randomBytes(8);
  let code = '';
  for (const b of bytes) code += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return code;
}

const TICKET_COLUMNS = `t.id, t.event_id, t.user_id, t.buyer_email, t.channel, t.code, t.status,
                        t.price_cents, t.checked_in_at, t.created_at, t.updated_at`;

export function toTicket(row) {
  if (!row) return null;
  return {
    id: row.id,
    eventId: row.event_id,
    userId: row.user_id,
    buyerEmail: row.buyer_email,
    channel: row.channel,
    code: row.code,
    status: row.status,
    priceCents: row.price_cents,
    checkedIn: row.checked_in_at !== null,
    checkedInAt: row.checked_in_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function countOccupied(client, eventId) {
  const { rows } = await client.query(
    `SELECT count(*)::int AS n FROM tickets WHERE event_id = $1 AND status IN ('pending', 'confirmed')`, [eventId]);
  return rows[0].n;
}

async function uniqueCode(client) {
  for (let i = 0; i < 10; i += 1) {
    const code = generateCode();
    const { rowCount } = await client.query('SELECT 1 FROM tickets WHERE code = $1', [code]);
    if (rowCount === 0) return code;
  }
  throw new Error('não foi possível gerar código único');
}

/**
 * Compra de UM ingresso (R06). Ordem de verificação: invalid_request → event_not_available → sold_out.
 * A linha do evento fica travada (FOR UPDATE) enquanto as vagas são contadas e o ingresso é inserido:
 * compras simultâneas do mesmo evento são serializadas e a lotação nunca é ultrapassada (R07).
 * Retorna sem esperar o gateway: a cobrança é só registrada (resposta assíncrona via worker).
 */
export async function purchase({ eventId, userId = null, buyerEmail, cardNumber, channel }) {
  if (!isValidBuyerEmail(buyerEmail) || !isValidCard(cardNumber)) return { ok: false, error: 'invalid_request' };
  if (channel !== 'web' && channel !== 'partner') throw new Error(`canal inválido: ${channel}`);

  return tx(async (client) => {
    const event = await lockEvent(client, String(eventId));
    if (!event || event.status !== 'published') return { ok: false, error: 'event_not_available' };
    const occupied = await countOccupied(client, event.id);
    if (occupied >= event.capacity) return { ok: false, error: 'sold_out' };

    const id = newId('tkt');
    const code = await uniqueCode(client);
    const { rows } = await client.query(
      `INSERT INTO tickets AS t (id, event_id, user_id, buyer_email, channel, code, status, price_cents)
       VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7) RETURNING ${TICKET_COLUMNS}`,
      [id, event.id, userId, buyerEmail.trim().toLowerCase(), channel, code, event.priceCents]);
    await submitCharge(client, id, cardNumber);
    return { ok: true, ticket: toTicket(rows[0]) };
  });
}

/** Vagas (R05): ocupadas = pendentes + confirmados; disponíveis = lotação − ocupadas; 0 se cancelado. */
export async function seatsForMany(eventIds) {
  const ids = [...new Set(eventIds.map(String))];
  const map = new Map();
  if (ids.length === 0) return map;
  const { rows } = await query(
    `SELECT e.id, e.capacity, e.status,
            count(t.id) FILTER (WHERE t.status IN ('pending', 'confirmed'))::int AS occupied
       FROM events e LEFT JOIN tickets t ON t.event_id = e.id
      WHERE e.id = ANY($1) GROUP BY e.id`, [ids]);
  for (const r of rows) {
    const available = r.status === 'cancelled' ? 0 : Math.max(0, r.capacity - r.occupied);
    map.set(r.id, { capacity: r.capacity, occupied: r.occupied, available });
  }
  return map;
}

export async function seatsFor(eventId) {
  return (await seatsForMany([eventId])).get(String(eventId)) ?? null;
}

export async function getTicket(id) {
  const { rows } = await query(`SELECT ${TICKET_COLUMNS} FROM tickets t WHERE t.id = $1`, [String(id)]);
  return toTicket(rows[0]);
}

export async function getTicketByCode(code) {
  const { rows } = await query(`SELECT ${TICKET_COLUMNS} FROM tickets t WHERE t.code = $1`,
    [String(code ?? '').trim().toUpperCase()]);
  return toTicket(rows[0]);
}

/** Ingressos do participante com nome e data do evento, mais recentes primeiro. */
export async function listTicketsByUser(userId) {
  const { rows } = await query(
    `SELECT ${TICKET_COLUMNS}, e.name AS event_name, e.starts_at AS event_starts_at
       FROM tickets t JOIN events e ON e.id = t.event_id
      WHERE t.user_id = $1 ORDER BY t.created_at DESC, t.id`, [userId]);
  return rows.map((r) => ({ ...toTicket(r), eventName: r.event_name, eventStartsAt: r.event_starts_at }));
}

/**
 * Aplica a resposta do gateway (R08). Só muda ingresso que ainda está pendente: resposta que chega
 * depois de o ingresso virar cancelado/estornado é descartada (R11).
 */
export async function applyGatewayResult(ticketId, outcome, client = null) {
  const status = outcome === 'approved' ? 'confirmed' : 'declined';
  const runner = client ?? { query };
  const { rowCount } = await runner.query(
    `UPDATE tickets SET status = $2, updated_at = now() WHERE id = $1 AND status = 'pending'`, [ticketId, status]);
  return rowCount === 1;
}

/** Validador de edição (R03): a lotação nova não pode ficar abaixo das vagas ocupadas. */
export async function capacityValidator(client, event, values) {
  const occupied = await countOccupied(client, event.id);
  if (values.capacity < occupied) return `A lotação não pode ser menor que as vagas ocupadas (${occupied})`;
  return null;
}
