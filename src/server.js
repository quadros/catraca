import { createApp } from './app.js';
import { config } from './config.js';
import { startWorkers } from './workers.js';
import { closePool } from './db.js';

const app = createApp();
const server = app.listen(config.port, () => {
  console.log(`[server] Catraca em http://localhost:${config.port}`);
});
const stopWorkers = startWorkers();

async function shutdown(signal) {
  console.log(`[server] ${signal}: encerrando`);
  server.close();
  await stopWorkers();
  await closePool();
  process.exit(0);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
