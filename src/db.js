import pg from 'pg';
import { config } from './config.js';

// bigint (count) como number
pg.types.setTypeParser(20, (v) => Number(v));

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 20 });

export function query(text, params) {
  return pool.query(text, params);
}

/** Executa fn(client) dentro de uma transação. Faz ROLLBACK em erro. */
export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch { /* conexão já perdida */ }
    throw err;
  } finally {
    client.release();
  }
}

export async function closePool() {
  await pool.end();
}
