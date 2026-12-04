import crypto from 'node:crypto';

const DEFAULT_ADMIN_EMAIL = 'admin@honeybee.com';
const SESSION_COOKIE_NAME = 'honeybee_admin_session';
const SHORT_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const REMEMBER_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function getEnv(key: string, fallback = ''): string {
  const raw = process.env[key];
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function getSigningSecret(): string {
  const explicit = getEnv('SESSION_SECRET', '');
  if (explicit) return explicit;
  const adminPassword = getEnv('ADMIN_PASSWORD', '');
  if (!adminPassword) return '';
  return crypto
    .createHmac('sha256', 'honeybee-admin-session-signing-v1')
    .update(adminPassword)
    .digest('hex');
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function parseBody(req: any): Record<string, any> {
  if (!req || req.body === undefined || req.body === null) return {};
  if (Buffer.isBuffer(req.body)) {
    try {
      const parsed = JSON.parse(req.body.toString('utf8'));
      return typeof parsed === 'object' && parsed !== null ? parsed : {};
    } catch {
      return {};
    }
  }
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body);
      return typeof parsed === 'object' && parsed !== null ? parsed : {};
    } catch {
      return {};
    }
  }
  if (typeof req.body === 'object') {
    return req.body as Record<string, any>;
  }
  return {};
}

function signSessionToken(email: string, remember: boolean, secret: string): string {
  const ttl = remember ? REMEMBER_SESSION_TTL_MS : SHORT_SESSION_TTL_MS;
  const payload = {
    email,
    role: 'admin' as const,
    exp: Date.now() + ttl,
    jti: crypto.randomBytes(16).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export default async function handler(req: any, res: any) {
  try {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');

    if (String(req?.method || 'POST').toUpperCase() !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const envEmail = getEnv('ADMIN_EMAIL', DEFAULT_ADMIN_EMAIL).toLowerCase();
    const envPassword = getEnv('ADMIN_PASSWORD', '');

    if (!envPassword) {
      return res.status(500).json({
        error: 'ADMIN_PASSWORD is not set in Vercel Environment Variables.',
      });
    }

    const body = parseBody(req);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password.trim() : '';
    const remember = body.remember !== false;

    if (!email || !password) {
      return res.status(400).json({ error: 'Admin email and password are required.' });
    }

    const emailOk = safeEqual(email, envEmail);
    const passOk = safeEqual(password, envPassword);

    if (!emailOk || !passOk) {
      return res.status(401).json({ error: 'Invalid admin credentials.' });
    }

    const signingSecret = getSigningSecret();
    const token = signSessionToken(envEmail, remember, signingSecret);
    const maxAgeSec = Math.floor(
      (remember ? REMEMBER_SESSION_TTL_MS : SHORT_SESSION_TTL_MS) / 1000
    );

    res.setHeader(
      'Set-Cookie',
      [
        `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
        'Path=/',
        'HttpOnly',
        'Secure',
        'SameSite=None',
        'Partitioned',
        `Max-Age=${maxAgeSec}`,
      ].join('; ')
    );

    return res.status(200).json({
      ok: true,
      token,
      email: envEmail,
      admin: { email: envEmail, role: 'admin' },
    });
  } catch (err: any) {
    return res.status(500).json({
      error: typeof err?.message === 'string' && err.message ? err.message : 'Unexpected server error',
    });
  }
}
