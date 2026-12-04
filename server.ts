import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import healthHandler from './api/health';
import publicConfigHandler from './api/public-config';
import envStatusHandler from './api/env-status';
import loginHandler from './api/auth/login';
import meHandler from './api/auth/me';
import logoutHandler from './api/auth/logout';
import oneSignalStatusHandler from './api/onesignal/status';
import oneSignalSendHandler from './api/onesignal/send';
import oneSignalLiveStatusHandler from './api/onesignal-status';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Mount the exact same self-contained Vercel Serverless Functions for local/preview parity
  app.get('/api/health', async (req: Request, res: Response) => {
    await healthHandler(req, res);
  });
  app.get('/api/public-config', async (req: Request, res: Response) => {
    await publicConfigHandler(req, res);
  });
  app.get('/api/env-status', async (req: Request, res: Response) => {
    await envStatusHandler(req, res);
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    await loginHandler(req, res);
  });
  app.get('/api/auth/me', async (req: Request, res: Response) => {
    await meHandler(req, res);
  });
  app.post('/api/auth/logout', async (req: Request, res: Response) => {
    await logoutHandler(req, res);
  });

  app.get('/api/onesignal-status', async (req: Request, res: Response) => {
    await oneSignalLiveStatusHandler(req, res);
  });
  app.get('/api/onesignal/status', async (req: Request, res: Response) => {
    await oneSignalStatusHandler(req, res);
  });
  app.post('/api/onesignal/send', async (req: Request, res: Response) => {
    await oneSignalSendHandler(req, res);
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HoneyBee Admin server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start HoneyBee Admin server:', err);
  process.exit(1);
});
