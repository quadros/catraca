// CLI de inspeção do motor de vendas (F03). Uso dentro do container:
//   node src/tools/sales.js purchase <eventId> <card> [email]
//   node src/tools/sales.js ticket <ticketId>
//   node src/tools/sales.js seats <eventId>
import { purchase, getTicket, seatsFor } from '../sales/engine.js';
import { closePool } from '../db.js';

const [cmd, a, b, c] = process.argv.slice(2);

async function main() {
  switch (cmd) {
    case 'purchase':
      return purchase({ eventId: a, cardNumber: b, buyerEmail: c ?? 'cli@example.com', channel: 'partner' });
    case 'ticket':
      return getTicket(a);
    case 'seats':
      return seatsFor(a);
    default:
      throw new Error('uso: sales.js purchase <eventId> <card> [email] | ticket <ticketId> | seats <eventId>');
  }
}

main()
  .then((out) => { console.log(JSON.stringify(out, null, 2)); })
  .catch((err) => { console.error(err.message); process.exitCode = 1; })
  .finally(() => closePool());
