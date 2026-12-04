// Validadores de edição de evento registrados por outras features (ex.: F03 — lotação ≥ vagas ocupadas, R03).
// Cada validador: async (client, event, values) => string | null. Roda dentro da transação de updateEvent,
// com a linha do evento travada (SELECT … FOR UPDATE).
const validators = [];

export function registerEditValidator(fn) {
  validators.push(fn);
}

export async function runEditValidators(client, event, values) {
  const errors = [];
  for (const fn of validators) {
    const msg = await fn(client, event, values);
    if (msg) errors.push(msg);
  }
  return errors;
}
