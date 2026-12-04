// Seção "Painel" da página de gestão (F08). Só aparece para o dono: a página já passa por `ownedEvent` (R13).
import { html, formatBRL } from './layout.js';
import { registerSection } from './manage-sections.js';
import { panelFor } from '../panel/service.js';

registerSection({
  id: 'panel',
  order: 10,
  render: async ({ event }) => {
    const p = await panelFor(event.id);
    return html`
    <section id="panel-section">
      <h2>Painel</h2>
      <dl id="panel">
        <dt>Confirmados</dt><dd id="panel-confirmed">${p.confirmed}</dd>
        <dt>Pendentes</dt><dd id="panel-pending">${p.pending}</dd>
        <dt>Check-ins</dt><dd id="panel-checkins">${p.checkins}</dd>
        <dt>Vagas disponíveis</dt><dd id="panel-available">${p.available}</dd>
        <dt>Receita</dt><dd id="panel-revenue">${formatBRL(p.revenueCents)}</dd>
        <dt>Estornados</dt><dd id="panel-refunded">${p.refunded}</dd>
      </dl>
    </section>`;
  },
});
