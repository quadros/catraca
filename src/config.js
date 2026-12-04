// Configuração central. Padrões = modo do avaliador (gateway simulado, sem chave de pagamento).
const num = (v, d) => (v === undefined || v === '' ? d : Number(v));

export const config = {
  port: num(process.env.PORT, 3000),
  databaseUrl: process.env.DATABASE_URL || 'postgres://catraca:catraca@localhost:5432/catraca',
  partnerApiKey: process.env.PARTNER_API_KEY || 'catraca-partner-key-2026',
  // 1 = atrasos reais do brief (2–5 s / 30–40 s). Só os testes usam valor menor.
  gatewayDelayScale: num(process.env.GATEWAY_DELAY_SCALE, 1),
  gatewayPollMs: num(process.env.GATEWAY_POLL_MS, 250),
  sessionDays: 7,
};
