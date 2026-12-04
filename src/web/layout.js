// HTML renderizado no servidor. `html` escapa toda interpolação, exceto valores já seguros (SafeHtml).
export { formatBRL, formatDateTime, toDatetimeLocal } from '../format.js';

class SafeHtml {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}

export function raw(value) {
  return new SafeHtml(String(value ?? ''));
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function render(value) {
  if (value === null || value === undefined || value === false) return '';
  if (value instanceof SafeHtml) return value.value;
  if (Array.isArray(value)) return value.map(render).join('');
  return escapeHtml(value);
}

export function html(strings, ...values) {
  let out = strings[0];
  values.forEach((v, i) => { out += render(v) + strings[i + 1]; });
  return new SafeHtml(out);
}

function nav(user) {
  if (!user) {
    return html`<a href="/">Vitrine</a> · <a href="/login">Entrar</a> · <a href="/signup">Criar conta</a>`;
  }
  const links = [html`<a href="/">Vitrine</a>`];
  if (user.role === 'organizer') links.push(html`<a href="/organizer">Meus eventos</a>`);
  if (user.role === 'participant') links.push(html`<a href="/my/tickets">Meus ingressos</a>`);
  return html`${links.map((l, i) => html`${i ? ' · ' : ''}${l}`)}
    · <span id="current-user">${user.name}</span>
    <form method="post" action="/logout" style="display:inline"><button type="submit">Sair</button></form>`;
}

/** Página completa. `body` deve ser resultado de `html`. */
export function page({ title, user = null, body }) {
  return html`<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · Catraca</title>
<style>
  body{font-family:system-ui,sans-serif;max-width:860px;margin:0 auto;padding:1rem;line-height:1.45}
  header{display:flex;justify-content:space-between;align-items:center;gap:1rem;border-bottom:1px solid #ddd;padding-bottom:.5rem;margin-bottom:1rem;flex-wrap:wrap}
  .brand{font-weight:700;font-size:1.2rem;text-decoration:none;color:inherit}
  .errors{background:#fde8e8;border:1px solid #f5b5b5;padding:.5rem 1rem;border-radius:6px}
  .notice{background:#e8f4fd;border:1px solid #b5d8f5;padding:.5rem 1rem;border-radius:6px}
  table{border-collapse:collapse;width:100%} td,th{border-bottom:1px solid #eee;padding:.35rem;text-align:left}
  section{border:1px solid #e5e5e5;border-radius:8px;padding:.5rem 1rem;margin:1rem 0}
  label{display:block;margin:.4rem 0} input{padding:.3rem}
  dl#panel{display:grid;grid-template-columns:repeat(3,1fr);gap:.5rem} dl#panel div{border:1px solid #eee;padding:.5rem;border-radius:6px} dd{margin:0;font-size:1.3rem;font-weight:600}
</style>
</head>
<body>
<header><a class="brand" href="/">🎟️ Catraca</a><nav>${nav(user)}</nav></header>
<main>
<h1>${title}</h1>
${body}
</main>
</body>
</html>`.value;
}

export function errorList(errors) {
  if (!errors || errors.length === 0) return '';
  return html`<div id="form-errors" class="errors"><ul>${errors.map((e) => html`<li>${e}</li>`)}</ul></div>`;
}

/** Responde uma página simples de status (403, 404, 409…) sem dados sensíveis. */
export function sendMessagePage(res, status, title, message, user = null) {
  res.status(status).type('html').send(page({ title, user, body: html`<p>${message}</p>` }));
}
