import { query, tx } from '../db.js';
import { newId } from '../ids.js';
import { parseDatetimeLocal, parseReais } from '../format.js';
import { runEditValidators } from './hooks.js';

export const STATUS_LABELS = { draft: 'Rascunho', published: 'Publicado', cancelled: 'Cancelado' };

export const MSG = {
  name: 'Informe o nome do evento',
  venue: 'Informe o local',
  startsAtInvalid: 'Informe uma data de início válida',
  startsAtPast: 'A data de início precisa estar no futuro',
  capacity: 'A lotação deve ser um número inteiro maior ou igual a 1',
  price: 'O preço deve ser maior que zero',
  cancelledEdit: 'Evento cancelado não pode ser editado',
  publishOnlyDraft: 'Somente rascunhos podem ser publicados',
};

const COLUMNS = `id, organizer_id, name, venue, starts_at, capacity, price_cents, status,
                 created_at, updated_at, published_at, cancelled_at`;

export function toEvent(row) {
  if (!row) return null;
  return {
    id: row.id,
    organizerId: row.organizer_id,
    name: row.name,
    venue: row.venue,
    startsAt: row.starts_at,
    capacity: row.capacity,
    priceCents: row.price_cents,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    publishedAt: row.published_at,
    cancelledAt: row.cancelled_at,
  };
}

/** Valida o formulário de evento (R01). Retorna { values, errors }. */
export function validateEventInput(form, now = new Date()) {
  const errors = [];
  const name = String(form.name ?? '').trim();
  const venue = String(form.venue ?? '').trim();
  const startsAt = parseDatetimeLocal(form.startsAt);
  const capRaw = String(form.capacity ?? '').trim();
  const capacity = /^\d+$/.test(capRaw) ? Number(capRaw) : NaN;
  const priceCents = parseReais(form.price);

  if (!name) errors.push(MSG.name);
  if (!venue) errors.push(MSG.venue);
  if (!startsAt) errors.push(MSG.startsAtInvalid);
  else if (startsAt.getTime() <= now.getTime()) errors.push(MSG.startsAtPast);
  if (!Number.isSafeInteger(capacity) || capacity < 1) errors.push(MSG.capacity);
  if (priceCents === null || priceCents <= 0) errors.push(MSG.price);

  return { values: { name, venue, startsAt, capacity, priceCents }, errors };
}

export async function createEvent(organizerId, values) {
  const id = newId('evt');
  const { rows } = await query(
    `INSERT INTO events (id, organizer_id, name, venue, starts_at, capacity, price_cents)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${COLUMNS}`,
    [id, organizerId, values.name, values.venue, values.startsAt, values.capacity, values.priceCents]);
  return toEvent(rows[0]);
}

/** Trava a linha do evento até o fim da transação. Usado por compra, edição e cancelamento. */
export async function lockEvent(client, id) {
  const { rows } = await client.query(`SELECT ${COLUMNS} FROM events WHERE id = $1 FOR UPDATE`, [id]);
  return toEvent(rows[0]);
}

/**
 * Edita um evento do organizador. Retorna { ok, event?, errors?, notFound? }.
 * `values` já validado por validateEventInput.
 */
export async function updateEvent(organizerId, id, values) {
  return tx(async (client) => {
    const event = await lockEvent(client, id);
    if (!event || event.organizerId !== organizerId) return { ok: false, notFound: true };
    if (event.status === 'cancelled') return { ok: false, errors: [MSG.cancelledEdit] };
    const errors = await runEditValidators(client, event, values);
    if (errors.length) return { ok: false, errors };
    const { rows } = await client.query(
      `UPDATE events SET name = $2, venue = $3, starts_at = $4, capacity = $5, price_cents = $6, updated_at = now()
        WHERE id = $1 RETURNING ${COLUMNS}`,
      [id, values.name, values.venue, values.startsAt, values.capacity, values.priceCents]);
    return { ok: true, event: toEvent(rows[0]) };
  });
}

export async function publishEvent(organizerId, id) {
  return tx(async (client) => {
    const event = await lockEvent(client, id);
    if (!event || event.organizerId !== organizerId) return { ok: false, notFound: true };
    if (event.status !== 'draft') return { ok: false, error: MSG.publishOnlyDraft };
    const { rows } = await client.query(
      `UPDATE events SET status = 'published', published_at = now(), updated_at = now()
        WHERE id = $1 RETURNING ${COLUMNS}`, [id]);
    return { ok: true, event: toEvent(rows[0]) };
  });
}

/** Evento do organizador ou null (inexistente e de outro dono são indistinguíveis — R13). */
export async function getOwnedEvent(organizerId, id) {
  const { rows } = await query(`SELECT ${COLUMNS} FROM events WHERE id = $1 AND organizer_id = $2`, [id, organizerId]);
  return toEvent(rows[0]);
}

export async function listOwnedEvents(organizerId) {
  const { rows } = await query(
    `SELECT ${COLUMNS} FROM events WHERE organizer_id = $1 ORDER BY starts_at, created_at`, [organizerId]);
  return rows.map(toEvent);
}

/** Eventos à venda: publicados e não cancelados (R02). */
export async function listOnSale() {
  const { rows } = await query(
    `SELECT ${COLUMNS} FROM events WHERE status = 'published' ORDER BY starts_at, created_at`);
  return rows.map(toEvent);
}

export async function getOnSale(id) {
  const { rows } = await query(`SELECT ${COLUMNS} FROM events WHERE id = $1 AND status = 'published'`, [id]);
  return toEvent(rows[0]);
}

export async function getEvent(id) {
  const { rows } = await query(`SELECT ${COLUMNS} FROM events WHERE id = $1`, [id]);
  return toEvent(rows[0]);
}
