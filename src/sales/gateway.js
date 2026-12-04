// Gateway de pagamento SIMULADO (modo padrão; nenhuma chave real).
// Cada cobrança vira uma linha em gateway_charges com o instante em que o "gateway" responde (respond_at).
// O worker entrega as respostas vencidas; como o estado está no banco, um restart não perde cobranças.
import { tx } from '../db.js';
import { newId } from '../ids.js';
import { config } from '../config.js';

const FAST = [2000, 5000];
const SLOW = [30000, 40000];

/** Perfil de resposta pelo final do cartão (brief). */
export function profileFor(cardNumber) {
  const last4 = String(cardNumber).slice(-4);
  switch (last4) {
    case '0001': return { outcome: 'approved', range: FAST };
    case '0002': return { outcome: 'declined', range: FAST };
    case '0003': return { outcome: 'approved', range: SLOW };
    case '0004': return { outcome: 'declined', range: SLOW };
    default: return { outcome: 'declined', range: FAST };
  }
}

/** Atraso sorteado na faixa do perfil, multiplicado pela escala (1 no modo padrão). */
export function delayFor(cardNumber, { scale = config.gatewayDelayScale, random = Math.random } = {}) {
  const [min, max] = profileFor(cardNumber).range;
  return Math.round((min + random() * (max - min)) * scale);
}

/** Registra a cobrança na transação da compra. Só os 4 últimos dígitos são guardados. */
export async function submitCharge(client, ticketId, cardNumber) {
  const { outcome } = profileFor(cardNumber);
  const delayMs = delayFor(cardNumber);
  await client.query(
    `INSERT INTO gateway_charges (id, ticket_id, card_last4, outcome, respond_at)
     VALUES ($1, $2, $3, $4, clock_timestamp() + make_interval(secs => $5::double precision / 1000))`,
    [newId('chg'), ticketId, String(cardNumber).slice(-4), outcome, delayMs]);
  return { outcome, delayMs };
}

/**
 * Entrega as respostas vencidas: marca delivered_at e chama handler(ticketId, outcome) na mesma transação.
 * SKIP LOCKED permite mais de um worker sem entrega duplicada.
 */
export async function deliverDue(handler, limit = 100) {
  return tx(async (client) => {
    const { rows } = await client.query(
      `SELECT id, ticket_id, outcome FROM gateway_charges
        WHERE delivered_at IS NULL AND respond_at <= clock_timestamp()
        ORDER BY respond_at LIMIT $1 FOR UPDATE SKIP LOCKED`, [limit]);
    for (const row of rows) {
      await client.query('UPDATE gateway_charges SET delivered_at = clock_timestamp() WHERE id = $1', [row.id]);
      await handler(row.ticket_id, row.outcome, client);
    }
    return rows.length;
  });
}
