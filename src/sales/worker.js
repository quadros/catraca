import { config } from '../config.js';
import { deliverDue } from './gateway.js';
import { applyGatewayResult } from './engine.js';

/** Laço que entrega as respostas vencidas do gateway simulado. Retorna stop(). */
export function startGatewayWorker({ pollMs = config.gatewayPollMs } = {}) {
  let stopped = false;
  let running = null;
  let timer = null;

  const tick = async () => {
    if (stopped) return;
    running = (async () => {
      try {
        // esvazia o lote vencido antes de esperar de novo
        while (!stopped && (await deliverDue(applyGatewayResult)) > 0) { /* continua */ }
      } catch (err) {
        if (!stopped) console.error('[gateway-worker]', err.message);
      }
    })();
    await running;
    if (!stopped) timer = setTimeout(tick, pollMs);
  };
  timer = setTimeout(tick, 0);

  return async () => {
    stopped = true;
    clearTimeout(timer);
    await running;
  };
}
