import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import {
  handleEnvStatus,
  handleLogin,
  handleLogout,
  handleMe,
  handleOneSignalSend,
  handleOneSignalStatus,
  handlePublicConfig,
} from './api/_lib/serverCore';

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

  // Unified API routes shared 1:1 with Vercel Serverless Functions in /api/
  app.get('/api/public-config', (req: Request, res: Response) => handlePublicConfig(req, res));
  app.get('/api/env-status', (req: Request, res: Response) => handleEnvStatus(req, res));

  app.post('/api/auth/login', (req: Request, res: Response) => handleLogin(req, res));
  app.get('/api/auth/me', (req: Request, res: Response) => handleMe(req, res));
  app.post('/api/auth/logout', (req: Request, res: Response) => handleLogout(req, res));

  app.get('/api/onesignal/status', (req: Request, res: Response) =>
    handleOneSignalStatus(req, res)
  );
  app.post('/api/onesignal/send', async (req: Request, res: Response) => {
    await handleOneSignalSend(req, res);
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
