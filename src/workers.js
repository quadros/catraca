// Registro de processos em segundo plano (ex.: worker do gateway, F03).
const starters = [];

/** start: () => stopFn */
export function registerWorker(name, start) {
  starters.push({ name, start });
}

export function startWorkers({ log = console.log } = {}) {
  const stops = starters.map(({ name, start }) => {
    log(`[workers] iniciando ${name}`);
    return start();
  });
  return async () => { for (const stop of stops) await stop?.(); };
}
