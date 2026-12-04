import express from 'express';
import { query } from './db.js';
import { session, authRouter } from './web/auth.js';
import { sendMessagePage } from './web/layout.js';

// Routers das features: cada feature acrescenta seu import e seu app.use abaixo.
import { organizerRouter } from './web/organizer.js'; // F02
import './sales/index.js'; // F03 — validador de lotação (R03) + worker do gateway
import { storefrontRouter } from './web/storefront.js'; // F04
import { partnerRouter } from './partner/api.js'; // F05
import './web/cancel.js'; // F07 — seção e rota de cancelamento (no router do organizador)
import './web/checkin.js'; // F06 — seção e rota de check-in
import './web/panel.js'; // F08 — seção Painel da página de gestão

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('etag', false);

  app.get('/health', async (req, res) => {
    try {
      await query('SELECT 1');
      res.json({ ok: true });
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  // ---- API de parceiros (JSON, sem sessão) ----
  app.use('/api/partner', partnerRouter); // F05

  // ---- Web (HTML com sessão) ----
  app.use(express.urlencoded({ extended: false }));
  app.use(session);
  app.use(authRouter);
  app.use(organizerRouter);
  app.use(storefrontRouter);

  app.use((req, res) => sendMessagePage(res, 404, 'Página não encontrada', 'Página não encontrada.', req.user));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    if (req.path.startsWith('/api/')) return res.status(500).json({ error: 'internal_error' });
    sendMessagePage(res, 500, 'Erro', 'Algo deu errado. Tente novamente.', req.user);
  });

  return app;
}
