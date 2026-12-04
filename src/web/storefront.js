import express from 'express';
import { requireParticipant } from './auth.js';
import { page, html, errorList, sendMessagePage, formatBRL, formatDateTime } from './layout.js';
import { listOnSale, getOnSale } from '../events/repo.js';
import { purchase, seatsFor, seatsForMany, listTicketsByUser } from '../sales/engine.js';
import { STATUS_LABELS as TICKET_STATUS_LABELS } from '../sales/status.js';

const SOLD_OUT = 'Ingressos esgotados';
const MSG_CARD = 'O número do cartão deve ter 16 dígitos';

// Vitrine pública e área do participante (F04).
export const storefrontRouter = express.Router();

/** "Vagas disponíveis: N" ou "Ingressos esgotados" (R05). */
function seatsLabel(available) {
  return available > 0
    ? html`<span class="seats">Vagas disponíveis: ${available}</span>`
    : html`<span class="seats sold-out">${SOLD_OUT}</span>`;
}

storefrontRouter.get('/', async (req, res, next) => {
  try {
    const events = await listOnSale();
    const seats = await seatsForMany(events.map((e) => e.id));
    const body = events.length === 0
      ? html`<p id="no-events">Nenhum evento à venda</p>`
      : html`<ul id="events">${events.map((e) => html`
          <li class="event-card" data-event-id="${e.id}">
            <a href="/events/${e.id}"><strong>${e.name}</strong></a><br>
            <span class="event-starts-at">${formatDateTime(e.startsAt)}</span> ·
            <span class="event-venue">${e.venue}</span> ·
            <span class="event-price">${formatBRL(e.priceCents)}</span><br>
            ${seatsLabel(seats.get(e.id)?.available ?? 0)}
          </li>`)}</ul>`;
    res.type('html').send(page({ title: 'Vitrine', user: req.user, body }));
  } catch (err) { next(err); }
});

function notAvailable(req, res) {
  sendMessagePage(res, 404, 'Evento não disponível', 'Evento não disponível.', req.user);
}

/** Área de compra (#purchase) conforme vagas e papel de quem vê. */
function purchaseArea(event, available, user) {
  if (available <= 0) return html`<p id="sold-out">${SOLD_OUT}</p>`;
  if (!user) {
    return html`<p><a id="login-to-buy" href="/login?next=${encodeURIComponent(`/events/${event.id}`)}">Entre para comprar</a></p>`;
  }
  if (user.role !== 'participant') return html`<p>Compras são feitas por participantes</p>`;
  return html`
    <form id="purchase-form" method="post" action="/events/${event.id}/purchase">
      <label>Número do cartão <input name="cardNumber" inputmode="numeric" autocomplete="cc-number"
        placeholder="0000 0000 0000 0000" required></label>
      <button type="submit">Comprar 1 ingresso</button>
    </form>`;
}

/** Página pública do evento à venda. Recarrega vagas no momento da renderização. */
async function renderEventPage(req, res, event, { status = 200, errors = [] } = {}) {
  const available = (await seatsFor(event.id))?.available ?? 0;
  const body = html`
    <p><a href="/">← Vitrine</a></p>
    ${errorList(errors)}
    <section id="event-details" data-event-id="${event.id}">
      <h2 id="event-name">${event.name}</h2>
      <ul>
        <li>Início: <span id="event-starts-at">${formatDateTime(event.startsAt)}</span></li>
        <li>Local: <span id="event-venue">${event.venue}</span></li>
        <li>Preço: <span id="event-price">${formatBRL(event.priceCents)}</span></li>
        <li id="event-seats">${available > 0 ? html`Vagas disponíveis: ${available}` : SOLD_OUT}</li>
      </ul>
    </section>
    <section id="purchase">
      <h2>Comprar</h2>
      ${purchaseArea(event, available, req.user)}
    </section>`;
  res.status(status).type('html').send(page({ title: event.name, user: req.user, body }));
}

storefrontRouter.get('/events/:id', async (req, res, next) => {
  try {
    const event = await getOnSale(req.params.id);
    if (!event) return notAvailable(req, res);
    await renderEventPage(req, res, event);
  } catch (err) { next(err); }
});

/** Remove espaços digitados no número do cartão; o restante é validado pelo motor (16 dígitos). */
const normalizeCard = (value) => String(value ?? '').replace(/\s+/g, '');

storefrontRouter.post('/events/:id/purchase', requireParticipant, async (req, res, next) => {
  try {
    const result = await purchase({
      eventId: req.params.id,
      userId: req.user.id,
      buyerEmail: req.user.email,
      cardNumber: normalizeCard(req.body.cardNumber),
      channel: 'web',
    });
    if (result.ok) return res.redirect(302, '/my/tickets');
    if (result.error === 'invalid_request') {
      const event = await getOnSale(req.params.id);
      if (!event) return notAvailable(req, res);
      return await renderEventPage(req, res, event, { status: 422, errors: [MSG_CARD] });
    }
    if (result.error === 'sold_out') {
      const event = await getOnSale(req.params.id);
      if (!event) return notAvailable(req, res);
      return await renderEventPage(req, res, event, { status: 409, errors: [SOLD_OUT] });
    }
    return notAvailable(req, res);
  } catch (err) { next(err); }
});

storefrontRouter.get('/my/tickets', requireParticipant, async (req, res, next) => {
  try {
    const tickets = await listTicketsByUser(req.user.id);
    const body = tickets.length === 0
      ? html`<p id="no-tickets">Você ainda não tem ingressos</p>`
      : html`
        <table id="my-tickets">
          <thead><tr><th>Evento</th><th>Data</th><th>Status</th><th>Código</th></tr></thead>
          <tbody>${tickets.map((t) => html`
            <tr class="ticket" data-ticket-id="${t.id}">
              <td class="ticket-event">${t.eventName}</td>
              <td class="ticket-date">${formatDateTime(t.eventStartsAt)}</td>
              <td class="ticket-status">${TICKET_STATUS_LABELS[t.status] ?? t.status}</td>
              <td class="ticket-code">${t.code}</td>
            </tr>`)}</tbody>
        </table>`;
    res.type('html').send(page({ title: 'Meus ingressos', user: req.user, body }));
  } catch (err) { next(err); }
});
