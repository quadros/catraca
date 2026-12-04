// Formatação de dinheiro e datas. O produto usa o fuso America/Sao_Paulo, fixo em −03:00 (sem horário de verão desde 2019).
const OFFSET_MIN = -180;
const pad = (n) => String(n).padStart(2, '0');

/** Date → componentes do relógio em −03:00 */
function local(date) {
  const d = new Date(date.getTime() + OFFSET_MIN * 60_000);
  return {
    y: d.getUTCFullYear(), mo: pad(d.getUTCMonth() + 1), d: pad(d.getUTCDate()),
    h: pad(d.getUTCHours()), mi: pad(d.getUTCMinutes()), s: pad(d.getUTCSeconds()),
  };
}

/** 2026-12-05T21:00:00-03:00 */
export function toIsoBR(date) {
  const c = local(date);
  return `${c.y}-${c.mo}-${c.d}T${c.h}:${c.mi}:${c.s}-03:00`;
}

/** 05/12/2026 21:00 */
export function formatDateTime(date) {
  const c = local(date);
  return `${c.d}/${c.mo}/${c.y} ${c.h}:${c.mi}`;
}

/** valor para <input type="datetime-local">: 2026-12-05T21:00 */
export function toDatetimeLocal(date) {
  const c = local(date);
  return `${c.y}-${c.mo}-${c.d}T${c.h}:${c.mi}`;
}

/** "2026-12-05T21:00" (ou com :ss) interpretado em −03:00 → Date | null */
export function parseDatetimeLocal(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(value ?? '').trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m.map(Number);
  const ms = Date.UTC(y, mo - 1, d, h, mi, s || 0) - OFFSET_MIN * 60_000;
  const date = new Date(ms);
  // rejeita datas impossíveis (ex.: 31/02)
  const c = local(date);
  if (Number(c.mo) !== mo || Number(c.d) !== d) return null;
  return date;
}

/** 35000 → "R$ 350,00" */
export function formatBRL(cents) {
  const neg = cents < 0;
  const abs = Math.abs(Math.trunc(cents));
  const reais = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${neg ? '-' : ''}R$ ${reais},${pad(abs % 100)}`;
}

/** "150" | "150,00" | "150.00" | "1.500,00" | "R$ 150,00" → centavos (inteiro) | null */
export function parseReais(value) {
  let s = String(value ?? '').trim().replace(/^R\$\s*/i, '').replace(/\s/g, '');
  if (!s) return null;
  if (s.includes(',')) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  }
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}
