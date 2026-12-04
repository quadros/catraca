// Check-in (F06, R10): valida o código do ingresso na entrada do evento.
import { tx } from '../db.js';

/** Mensagens exatas do brief, na ordem de avaliação de R10. */
export const CHECKIN_MESSAGES = {
  invalid: 'Ingresso inválido para este evento',
  event_cancelled: 'Evento cancelado',
  not_confirmed: 'Ingresso não confirmado',
  already_used: 'Ingresso já utilizado',
  ok: 'Entrada liberada',
};

export const normalizeCode = (raw) => String(raw ?? '').trim().toUpperCase();

const outcome = (result) => ({ result, message: CHECKIN_MESSAGES[result] });

/**
 * Faz o check-in do código no evento. Retorna { result, message } da primeira situação verdadeira de R10:
 * inválido → evento cancelado → não confirmado → já utilizado → entrada liberada (grava checked_in_at).
 * O ingresso fica travado (FOR UPDATE) na transação: dois check-ins simultâneos do mesmo código
 * não liberam duas entradas.
 */
export async function checkIn(eventId, rawCode) {
  const code = normalizeCode(rawCode);
  if (!code) return outcome('invalid');
  return tx(async (client) => {
    const { rows } = await client.query(
      `SELECT t.id, t.status, t.checked_in_at, e.status AS event_status
         FROM tickets t JOIN events e ON e.id = t.event_id
        WHERE t.code = $1 AND t.event_id = $2
          FOR UPDATE OF t`, [code, String(eventId)]);
    const ticket = rows[0];
    if (!ticket) return outcome('invalid');
    if (ticket.event_status === 'cancelled') return outcome('event_cancelled');
    if (ticket.status !== 'confirmed') return outcome('not_confirmed');
    if (ticket.checked_in_at !== null) return outcome('already_used');
    await client.query(
      'UPDATE tickets SET checked_in_at = now(), updated_at = now() WHERE id = $1', [ticket.id]);
    return outcome('ok');
  });
}
