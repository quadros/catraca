// Liga o motor de vendas ao restante do app: validador de lotação (R03) na edição de eventos (F02)
// e worker do gateway simulado. Importado uma vez por src/app.js.
import { registerEditValidator } from '../events/hooks.js';
import { registerWorker } from '../workers.js';
import { capacityValidator } from './engine.js';
import { startGatewayWorker } from './worker.js';

registerEditValidator(capacityValidator);
registerWorker('gateway', () => startGatewayWorker());
