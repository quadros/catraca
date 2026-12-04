import express from 'express';
import { requireOrganizer } from './auth.js';
import { page, html } from './layout.js';

// Área do organizador — provisória na F01 (a F02 substitui por eventos e página de gestão).
export const organizerRouter = express.Router();

organizerRouter.get('/organizer', requireOrganizer, (req, res) => {
  res.type('html').send(page({ title: 'Área do organizador', user: req.user, body: html`<p>Seus eventos aparecerão aqui.</p>` }));
});
