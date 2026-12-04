import express from 'express';
import { page, html, formatBRL, formatDateTime } from './layout.js';
import { listOnSale } from '../events/repo.js';
import { seatsForMany } from '../sales/engine.js';

// Vitrine pública e área do participante (F04).
export const storefrontRouter = express.Router();

/** "Vagas disponíveis: N" ou "Ingressos esgotados" (R05). */
function seatsLabel(available) {
  return available > 0
    ? html`<span class="seats">Vagas disponíveis: ${available}</span>`
    : html`<span class="seats sold-out">Ingressos esgotados</span>`;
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
