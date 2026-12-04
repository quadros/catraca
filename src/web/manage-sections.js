// Seções da página de gestão do evento (R04). Cada feature registra a sua:
//   registerSection({ id: 'panel', order: 10, render: async ({ event, user, notices }) => html`...` })
// `notices[id]` carrega a mensagem de resultado da última ação daquela seção (ex.: check-in).
const sections = [];

export function registerSection({ id, order = 50, render }) {
  if (sections.some((s) => s.id === id)) return; // idempotente (módulo importado mais de uma vez)
  sections.push({ id, order, render });
  sections.sort((a, b) => a.order - b.order);
}

export async function renderSections(ctx) {
  const out = [];
  for (const s of sections) out.push(await s.render(ctx));
  return out;
}
