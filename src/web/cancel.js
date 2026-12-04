// Cancelamento de evento (F07): seção `cancel` na página de gestão + POST /organizer/events/:id/cancel.
import { html, sendMessagePage } from './layout.js';
import { registerSection } from './manage-sections.js';
import { organizerRouter, ownedEvent, renderManagePage } from './organizer.js';
import { getOwnedEvent } from '../events/repo.js';
import { cancelEvent } from '../cancel/service.js';

registerSection({
  id: 'cancel',
  order: 90,
  render: async ({ event }) => {
    if (event.status === 'cancelled') {
      return html`<section id="cancel"><p id="cancelled-notice">Evento cancelado</p></section>`;
    }
    if (event.status !== 'published') return '';
    return html`
      <section id="cancel">
        <h2>Cancelar evento</h2>
        <p>O cancelamento é irreversível: ingressos confirmados são estornados e pendentes são cancelados.</p>
        <form id="cancel-form" method="post" action="/organizer/events/${event.id}/cancel"
          onsubmit="return confirm('Cancelar este evento? Esta ação não pode ser desfeita.')">
          <button type="submit">Cancelar evento</button>
        </form>
      </section>`;
  },
});

// Rota acoplada ao router do organizador (F02): src/app.js só precisa importar este módulo.
organizerRouter.post('/organizer/events/:id/cancel', ownedEvent, async (req, res, next) => {
  try {
    const result = await cancelEvent(req.user.id, req.event.id);
    if (result.notFound) {
      return sendMessagePage(res, 404, 'Evento não encontrado', 'Evento não encontrado.', req.user);
    }
    if (!result.ok) {
      req.event = (await getOwnedEvent(req.user.id, req.event.id)) ?? req.event;
      return await renderManagePage(req, res, { status: 409, errors: [result.error] });
    }
    res.redirect(302, `/organizer/events/${req.event.id}`);
  } catch (err) { next(err); }
});
