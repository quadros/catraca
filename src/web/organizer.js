import express from 'express';
import { requireOrganizer } from './auth.js';
import { page, html, errorList, sendMessagePage, formatBRL, formatDateTime, toDatetimeLocal } from './layout.js';
import { renderSections } from './manage-sections.js';
import {
  validateEventInput, createEvent, updateEvent, publishEvent,
  getOwnedEvent, listOwnedEvents, STATUS_LABELS,
} from '../events/repo.js';

// Área do organizador (F02): lista, criação e página de gestão por evento (R04), sempre filtrando pelo dono (R13).
export const organizerRouter = express.Router();

function notFound(req, res) {
  // Mesma resposta para inexistente e de outro organizador: nenhum dado do evento.
  sendMessagePage(res, 404, 'Evento não encontrado', 'Evento não encontrado.', req.user);
}

/** Middleware: organizador logado + req.event do próprio dono, ou 404 sem dados. */
export const ownedEvent = [
  requireOrganizer,
  async (req, res, next) => {
    try {
      const event = await getOwnedEvent(req.user.id, req.params.id);
      if (!event) return notFound(req, res);
      req.event = event;
      next();
    } catch (err) { next(err); }
  },
];

function eventForm({ action, values = {}, submit }) {
  return html`
    <form method="post" action="${action}" id="${action.endsWith('/events') ? 'create-form' : 'edit-form'}">
      <label>Nome <input name="name" value="${values.name ?? ''}" required></label>
      <label>Local <input name="venue" value="${values.venue ?? ''}" required></label>
      <label>Data e hora de início <input name="startsAt" type="datetime-local" value="${values.startsAt ?? ''}" required></label>
      <label>Lotação <input name="capacity" type="number" min="1" step="1" value="${values.capacity ?? ''}" required></label>
      <label>Preço (R$) <input name="price" inputmode="decimal" value="${values.price ?? ''}" placeholder="100,00" required></label>
      <button type="submit">${submit}</button>
    </form>`;
}

const formValuesFromEvent = (e) => ({
  name: e.name,
  venue: e.venue,
  startsAt: toDatetimeLocal(e.startsAt),
  capacity: e.capacity,
  price: (e.priceCents / 100).toFixed(2).replace('.', ','),
});

/** Renderiza a página de gestão. Usado pelas features que agem nela (check-in, cancelamento…). */
export async function renderManagePage(req, res, { status = 200, notices = {}, errors = [], formValues = null } = {}) {
  const event = req.event;
  const editable = event.status !== 'cancelled';
  const sections = await renderSections({ event, user: req.user, notices });
  const body = html`
    <p><a href="/organizer">← Meus eventos</a></p>
    ${req.query?.ok ? html`<p class="notice" id="ok-notice">Alterações salvas.</p>` : ''}
    ${errorList(errors)}
    <section id="event-details">
      <h2 id="event-name">${event.name}</h2>
      <p>Status: <strong id="event-status">${STATUS_LABELS[event.status]}</strong></p>
      <ul>
        <li>Início: <span id="event-starts-at">${formatDateTime(event.startsAt)}</span></li>
        <li>Local: <span id="event-venue">${event.venue}</span></li>
        <li>Lotação: <span id="event-capacity">${event.capacity}</span></li>
        <li>Preço: <span id="event-price">${formatBRL(event.priceCents)}</span></li>
      </ul>
      ${event.status === 'draft' ? html`
        <form method="post" action="/organizer/events/${event.id}/publish" id="publish-form">
          <button type="submit">Publicar</button>
        </form>` : ''}
    </section>
    ${sections}
    ${editable ? html`
      <section id="edit">
        <h2>Editar evento</h2>
        ${eventForm({ action: `/organizer/events/${event.id}`, values: formValues ?? formValuesFromEvent(event), submit: 'Salvar alterações' })}
      </section>` : ''}`;
  res.status(status).type('html').send(page({ title: 'Gestão do evento', user: req.user, body }));
}

organizerRouter.get('/organizer', requireOrganizer, async (req, res, next) => {
  try {
    const events = await listOwnedEvents(req.user.id);
    const body = html`
      <p><a href="/organizer/events/new" id="new-event-link">Novo evento</a></p>
      ${events.length === 0 ? html`<p>Você ainda não criou eventos.</p>` : html`
        <table id="events-list">
          <thead><tr><th>Evento</th><th>Início</th><th>Status</th></tr></thead>
          <tbody>${events.map((e) => html`
            <tr data-event-id="${e.id}">
              <td><a href="/organizer/events/${e.id}">${e.name}</a></td>
              <td>${formatDateTime(e.startsAt)}</td>
              <td>${STATUS_LABELS[e.status]}</td>
            </tr>`)}</tbody>
        </table>`}`;
    res.type('html').send(page({ title: 'Meus eventos', user: req.user, body }));
  } catch (err) { next(err); }
});

organizerRouter.get('/organizer/events/new', requireOrganizer, (req, res) => {
  res.type('html').send(page({
    title: 'Novo evento', user: req.user,
    body: eventForm({ action: '/organizer/events', submit: 'Criar evento (rascunho)' }),
  }));
});

organizerRouter.post('/organizer/events', requireOrganizer, async (req, res, next) => {
  try {
    const { values, errors } = validateEventInput(req.body);
    if (errors.length) {
      return res.status(422).type('html').send(page({
        title: 'Novo evento', user: req.user,
        body: html`${errorList(errors)}${eventForm({ action: '/organizer/events', values: req.body, submit: 'Criar evento (rascunho)' })}`,
      }));
    }
    const event = await createEvent(req.user.id, values);
    res.redirect(302, `/organizer/events/${event.id}`);
  } catch (err) { next(err); }
});

organizerRouter.get('/organizer/events/:id', ownedEvent, async (req, res, next) => {
  try { await renderManagePage(req, res); } catch (err) { next(err); }
});

organizerRouter.post('/organizer/events/:id', ownedEvent, async (req, res, next) => {
  try {
    if (req.event.status === 'cancelled') {
      return await renderManagePage(req, res, { status: 422, errors: ['Evento cancelado não pode ser editado'] });
    }
    const { values, errors } = validateEventInput(req.body);
    if (errors.length) return await renderManagePage(req, res, { status: 422, errors, formValues: req.body });
    const result = await updateEvent(req.user.id, req.event.id, values);
    if (result.notFound) return notFound(req, res);
    if (!result.ok) {
      req.event = (await getOwnedEvent(req.user.id, req.event.id)) ?? req.event;
      return await renderManagePage(req, res, { status: 422, errors: result.errors, formValues: req.body });
    }
    res.redirect(302, `/organizer/events/${req.event.id}?ok=1`);
  } catch (err) { next(err); }
});

organizerRouter.post('/organizer/events/:id/publish', ownedEvent, async (req, res, next) => {
  try {
    const result = await publishEvent(req.user.id, req.event.id);
    if (result.notFound) return notFound(req, res);
    if (!result.ok) return sendMessagePage(res, 409, 'Não publicado', result.error, req.user);
    res.redirect(302, `/organizer/events/${req.event.id}`);
  } catch (err) { next(err); }
});
