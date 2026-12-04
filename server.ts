import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { APP_CONFIG } from './src/config.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const ONESIGNAL_APP_ID = APP_CONFIG.oneSignal.appId;

const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_COOKIE_NAME = 'honeybee_admin_session';
const SHORT_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const REMEMBER_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

interface SessionPayload {
  email: string;
  role: 'admin';
  exp: number;
  jti: string;
}

const revokedTokens = new Set<string>();

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signSessionToken(email: string, remember: boolean): string {
  const ttl = remember ? REMEMBER_SESSION_TTL_MS : SHORT_SESSION_TTL_MS;
  const payload: SessionPayload = {
    email,
    role: 'admin',
    exp: Date.now() + ttl,
    jti: crypto.randomBytes(16).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  if (!safeEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    if (revokedTokens.has(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function setSessionCookie(res: Response, token: string, remember: boolean): void {
  const maxAgeSec = Math.floor(
    (remember ? REMEMBER_SESSION_TTL_MS : SHORT_SESSION_TTL_MS) / 1000
  );
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
    `Max-Age=${maxAgeSec}`,
  ];
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res: Response): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
    'Max-Age=0',
  ];
  res.setHeader('Set-Cookie', parts.join('; '));
}

function getConfiguredAdminEmail(): string {
  return APP_CONFIG.adminEmail.trim().toLowerCase();
}

function isValidHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

interface AuthedRequest extends Request {
  adminSession?: SessionPayload;
  authToken?: string;
}

function extractToken(req: Request): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return { token: authHeader.slice(7).trim(), viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return { token: cookies[SESSION_COOKIE_NAME], viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const { token, viaCookie } = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  // CSRF check for cookie-authenticated state-changing requests
  if (viaCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
    const requestedWith = req.headers['x-requested-with'];
    const origin = req.headers.origin;
    const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString();
    let originMatches = false;
    if (origin && host) {
      try {
        originMatches = new URL(origin).host === host;
      } catch {
        originMatches = false;
      }
    }
    if (!requestedWith && !originMatches) {
      res.status(403).json({ error: 'Cross-site request blocked' });
      return;
    }
  }

  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired session' });
    return;
  }
  req.adminSession = payload;
  req.authToken = token;
  next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Single-admin Login (never reads or writes /appConfig/adminAuth)
  app.post('/api/auth/login', (req: Request, res: Response) => {
    const configuredPassword = (process.env.ADMIN_PASSWORD || '').trim();
    if (!configuredPassword) {
      res.status(503).json({
        error:
          'ADMIN_PASSWORD is not configured on the server yet. Add ADMIN_PASSWORD in Settings -> Secrets (or .env) to sign in.',
      });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const remember = req.body?.remember !== false;

    if (!email || !password) {
      res.status(400).json({ error: 'Admin email and password are required.' });
      return;
    }

    const expectedEmail = getConfiguredAdminEmail();
    const emailOk = safeEqual(email, expectedEmail);
    const passOk = safeEqual(password, configuredPassword);

    if (!emailOk || !passOk) {
      res.status(401).json({ error: 'Invalid admin email or password.' });
      return;
    }

    const token = signSessionToken(expectedEmail, remember);
    setSessionCookie(res, token, remember);
    res.json({
      token,
      admin: { email: expectedEmail, role: 'admin' },
    });
  });

  // Restore active session on page refresh via HttpOnly session cookie or Bearer token
  app.get('/api/auth/me', requireAdmin, (req: AuthedRequest, res: Response) => {
    res.json({
      token: req.authToken,
      admin: {
        email: req.adminSession?.email,
        role: req.adminSession?.role,
      },
    });
  });

  // Logout (revoke token & clear cookie)
  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const { token } = extractToken(req);
    if (token) {
      const payload = verifySessionToken(token);
      if (payload?.jti) {
        revokedTokens.add(payload.jti);
      }
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // OneSignal configuration status
  app.get('/api/onesignal/status', requireAdmin, (_req: AuthedRequest, res: Response) => {
    res.json({
      configured: Boolean(
        process.env.ONESIGNAL_REST_API_KEY && process.env.ONESIGNAL_REST_API_KEY.trim().length > 0
      ),
      appId: ONESIGNAL_APP_ID,
      channelId: APP_CONFIG.oneSignal.androidChannelId,
    });
  });

  // OneSignal Push Notification Proxy
  app.post('/api/onesignal/send', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const restApiKey = (process.env.ONESIGNAL_REST_API_KEY || '').trim();
    if (!restApiKey) {
      res.status(503).json({
        error:
          'ONESIGNAL_REST_API_KEY is not configured on the server. Add it in Settings -> Secrets to dispatch live push notifications.',
      });
      return;
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const targetType = req.body?.targetType === 'user' ? 'user' : 'all';
    const targetUid = typeof req.body?.targetUid === 'string' ? req.body.targetUid.trim() : '';
    const imageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';

    if (!title || title.length > 120) {
      res.status(400).json({ error: 'Notification title is required (max 120 chars).' });
      return;
    }
    if (!message || message.length > 500) {
      res.status(400).json({ error: 'Notification message is required (max 500 chars).' });
      return;
    }
    if (targetType === 'user' && (!targetUid || targetUid.length > 128)) {
      res.status(400).json({ error: 'A valid target user UID is required.' });
      return;
    }
    if (imageUrl && !isValidHttpsUrl(imageUrl)) {
      res.status(400).json({ error: 'Rich notification image must be a valid public HTTPS URL.' });
      return;
    }

    const payload: Record<string, unknown> = {
      app_id: ONESIGNAL_APP_ID,
      existing_android_channel_id: APP_CONFIG.oneSignal.androidChannelId,
      headings: { en: title },
      contents: { en: message },
    };

    if (targetType === 'all') {
      payload.included_segments = ['Subscribed Users'];
    } else {
      payload.include_aliases = { external_id: [targetUid] };
      payload.target_channel = 'push';
    }

    if (imageUrl) {
      payload.big_picture = imageUrl;
      payload.chrome_web_image = imageUrl;
    }

    try {
      const osResponse = await fetch(APP_CONFIG.oneSignal.endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Key ${restApiKey}`,
          'Content-Type': 'application/json; charset=utf-8',
        },
        body: JSON.stringify(payload),
      });

      const data = (await osResponse.json().catch(() => ({}))) as Record<string, unknown>;
      if (!osResponse.ok) {
        res.status(osResponse.status).json({
          error:
            (Array.isArray(data.errors) ? data.errors.join(', ') : null) ||
            (typeof data.error === 'string' ? data.error : null) ||
            `OneSignal returned status ${osResponse.status}`,
          details: data,
        });
        return;
      }

      res.json({
        ok: true,
        id: data.id || null,
        recipients: typeof data.recipients === 'number' ? data.recipients : null,
        raw: data,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to reach OneSignal API';
      res.status(502).json({ error: msg });
    }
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
