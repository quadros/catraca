import { fileURLToPath } from 'node:url';
import { query, pool } from './db.js';
import { newId } from './ids.js';
import { hashPassword } from './web/auth.js';

// Contas fixas (documentadas no README). Upsert por e-mail: pode rodar quantas vezes quiser.
export const SEED_USERS = [
  { name: 'Organizadora A', email: 'org.a@catraca.dev', password: 'catraca123', role: 'organizer' },
  { name: 'Organizador B', email: 'org.b@catraca.dev', password: 'catraca123', role: 'organizer' },
  { name: 'Participante Seed', email: 'participante@catraca.dev', password: 'catraca123', role: 'participant' },
];

export async function seed({ log = console.log } = {}) {
  for (const u of SEED_USERS) {
    await query(
      `INSERT INTO users (id, name, email, password_hash, role) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, password_hash = EXCLUDED.password_hash, role = EXCLUDED.role`,
      [newId('usr'), u.name, u.email, await hashPassword(u.password), u.role]);
  }
  log(`[seed] ok (${SEED_USERS.length} contas)`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  seed()
    .then(() => pool.end())
    .catch((err) => { console.error('[seed] falhou', err); process.exit(1); });
}
