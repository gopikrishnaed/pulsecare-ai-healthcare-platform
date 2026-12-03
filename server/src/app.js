import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { config } from './config.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { createAuthRouter } from './routes/auth.js';
import { createUsersRouter } from './routes/users.js';
import { createAppointmentsRouter } from './routes/appointments.js';
import { createVitalsRouter } from './routes/vitals.js';
import { createThresholdsRouter } from './routes/thresholds.js';
import { createAlertsRouter } from './routes/alerts.js';
import { createReportsRouter } from './routes/reports.js';
import { createDashboardRouter } from './routes/dashboard.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp(db, options = {}) {
  const app = express();
  const startedAt = Date.now();
  const authMiddleware = createAuthMiddleware(db);

  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json({ limit: '1mb' }));

  if (!options.silent && config.nodeEnv !== 'test') {
    app.use(morgan('tiny'));
  }

  // DevOps health-check endpoint
  app.get('/api/health', (req, res) => {
    try {
      const check = db.get('SELECT 1 AS ok');
      return res.json({
        status: 'ok',
        service: 'pulsecare-ai-api',
        version: '1.0.0',
        dbConnected: Boolean(check && check.ok === 1),
        uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
        timestamp: new Date().toISOString()
      });
    } catch (err) {
      return res.status(503).json({
        status: 'degraded',
        dbConnected: false,
        error: err.message
      });
    }
  });

  app.use('/api/auth', createAuthRouter(db, authMiddleware));
  app.use('/api/users', createUsersRouter(db, authMiddleware));
  app.use('/api/appointments', createAppointmentsRouter(db, authMiddleware));
  app.use('/api/vitals', createVitalsRouter(db, authMiddleware));
  app.use('/api/thresholds', createThresholdsRouter(db, authMiddleware));
  app.use('/api/alerts', createAlertsRouter(db, authMiddleware));
  app.use('/api/reports', createReportsRouter(db, authMiddleware));
  app.use('/api/dashboard', createDashboardRouter(db, authMiddleware));

  app.use('/api/*', (req, res) => {
    res.status(404).json({ error: `API route not found: ${req.method} ${req.originalUrl}` });
  });

  // Serve built React frontend in production / Docker
  const clientDistDir = options.clientDistDir || path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir));
    app.get('*', (req, res) => {
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  app.use((err, req, res, _next) => {
    console.error('Unhandled server error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
