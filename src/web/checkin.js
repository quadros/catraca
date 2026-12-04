// Check-in (F06): seção na página de gestão do evento + POST /organizer/events/:id/checkin (só o dono — R13).
import { html } from './layout.js';
import { registerSection } from './manage-sections.js';
import { organizerRouter, ownedEvent, renderManagePage } from './organizer.js';
import { checkIn } from '../checkin/service.js';

registerSection({
  id: 'checkin',
  order: 20,
  // O campo continua disponível em evento cancelado: o resultado passa a ser "Evento cancelado" (R10).
  render: async ({ event, notices }) => {
    const notice = notices?.checkin;
    return html`
    <section id="checkin">
      <h2>Check-in</h2>
      <form id="checkin-form" method="post" action="/organizer/events/${event.id}/checkin">
        <label>Código do ingresso <input name="code" autocomplete="off" required></label>
        <button type="submit">Validar entrada</button>
      </form>
      ${notice ? html`<p id="checkin-result" data-result="${notice.result}">${notice.message}</p>` : ''}
    </section>`;
  },
});

// A rota é pendurada no router do organizador (F02), já montado em src/app.js.
organizerRouter.post('/organizer/events/:id/checkin', ownedEvent, async (req, res, next) => {
  try {
    const outcome = await checkIn(req.event.id, req.body?.code);
    await renderManagePage(req, res, { status: 200, notices: { checkin: outcome } });
  } catch (err) { next(err); }
});
