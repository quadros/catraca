// Cancelamento de evento (F07, R11): irreversível, só de evento publicado, numa única transação
// com o mesmo lock da compra (lockEvent) — nenhuma compra entra "no meio" do cancelamento.
import { tx } from '../db.js';
import { lockEvent } from '../events/repo.js';

export const MSG_ONLY_PUBLISHED = 'Somente eventos publicados podem ser cancelados';

/**
 * Cancela o evento do organizador. Retorna
 * { ok: true, refunded, cancelled } | { ok: false, notFound: true } | { ok: false, error }.
 * Confirmados → refunded; pendentes → cancelled; declined fica como está.
 * Resposta tardia do gateway é descartada por applyGatewayResult (F03), que só altera `pending`.
 */
export async function cancelEvent(organizerId, eventId) {
  return tx(async (client) => {
    const event = await lockEvent(client, String(eventId));
    if (!event || event.organizerId !== organizerId) return { ok: false, notFound: true };
    if (event.status !== 'published') return { ok: false, error: MSG_ONLY_PUBLISHED };

    await client.query(
      `UPDATE events SET status = 'cancelled', cancelled_at = now(), updated_at = now() WHERE id = $1`, [event.id]);
    const refunded = await client.query(
      `UPDATE tickets SET status = 'refunded', updated_at = now() WHERE event_id = $1 AND status = 'confirmed'`,
      [event.id]);
    const cancelled = await client.query(
      `UPDATE tickets SET status = 'cancelled', updated_at = now() WHERE event_id = $1 AND status = 'pending'`,
      [event.id]);
    return { ok: true, refunded: refunded.rowCount, cancelled: cancelled.rowCount };
  });
}
