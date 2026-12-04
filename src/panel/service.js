// Painel do evento (F08): seis números com as definições de R12, sobre os ingressos de todos os canais.
import { query } from '../db.js';
import { seatsFor } from '../sales/engine.js';

/**
 * Números do painel. Recusados (`declined`) e cancelados (`cancelled`) não entram em nenhum número;
 * a receita soma o preço congelado em cada ingresso confirmado e nunca inclui estornados.
 */
export async function panelFor(eventId) {
  const id = String(eventId);
  const { rows } = await query(
    `SELECT count(*) FILTER (WHERE status = 'confirmed')::int AS confirmed,
            count(*) FILTER (WHERE status = 'pending')::int AS pending,
            count(*) FILTER (WHERE status = 'confirmed' AND checked_in_at IS NOT NULL)::int AS checkins,
            coalesce(sum(price_cents) FILTER (WHERE status = 'confirmed'), 0)::bigint AS revenue,
            count(*) FILTER (WHERE status = 'refunded')::int AS refunded
       FROM tickets WHERE event_id = $1`, [id]);
  const seats = await seatsFor(id);
  const r = rows[0];
  return {
    confirmed: r.confirmed,
    pending: r.pending,
    checkins: r.checkins,
    available: seats ? seats.available : 0,
    revenueCents: Number(r.revenue),
    refunded: r.refunded,
  };
}
