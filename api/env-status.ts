import crypto from 'node:crypto';

const SESSION_COOKIE_NAME = 'honeybee_admin_session';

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

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function verifyAdminRequest(req: any): boolean {
  const headers = req?.headers || {};
  const authHeader =
    typeof headers.authorization === 'string'
      ? headers.authorization
      : typeof headers.Authorization === 'string'
        ? headers.Authorization
        : '';

  let token: string | null = null;
  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(typeof headers.cookie === 'string' ? headers.cookie : undefined);
    token = cookies[SESSION_COOKIE_NAME] || null;
  }
  if (!token) return false;

  const secret = getSigningSecret();
  if (!secret) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  if (!safeEqual(sig, expectedSig)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return parsed?.role === 'admin' && typeof parsed.exp === 'number' && parsed.exp >= Date.now();
  } catch {
    return false;
  }
}

export default async function handler(req: any, res: any) {
  try {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');

    if (String(req?.method || 'GET').toUpperCase() !== 'GET') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    if (!verifyAdminRequest(req)) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const coreKeys = [
      { key: 'ADMIN_EMAIL', required: false, note: 'Falls back to admin@honeybee.com' },
      { key: 'ADMIN_PASSWORD', required: true, note: 'Required for admin sign-in' },
      { key: 'ONESIGNAL_REST_API_KEY', required: true, note: 'Required for OneSignal pushes' },
      { key: 'ONESIGNAL_APP_ID', required: false, note: 'Optional override for App ID' },
      { key: 'FIREBASE_DATABASE_URL', required: false, note: 'Optional RTDB URL override' },
      { key: 'FIREBASE_PROJECT_ID', required: false, note: 'Optional Firebase project override' },
      { key: 'FIREBASE_API_KEY', required: false, note: 'Optional Firebase web API key' },
      { key: 'CLOUDINARY_CLOUD_NAME', required: false, note: 'Optional Cloudinary cloud override' },
      { key: 'CLOUDINARY_UPLOAD_PRESET', required: false, note: 'Optional Cloudinary preset override' },
      { key: 'GROQ_API_KEY', required: false, note: 'Optional AI provider secret' },
      { key: 'BRAND_NAME', required: false, note: 'Optional brand label override' },
    ];

    const variables = coreKeys.map((item) => ({
      name: item.key,
      required: item.required,
      configured: getEnv(item.key, '').length > 0,
      note: item.note,
    }));

    const customOverrideKeys = Object.keys(process.env).filter((k) => {
      const val = process.env[k];
      if (typeof val !== 'string' || val.trim().length === 0) return false;
      return k.startsWith('HONEYBEE_') || k.startsWith('VITE_');
    });

    return res.status(200).json({
      runtime: process.env.VERCEL ? 'Vercel Serverless' : 'Node / Preview Server',
      variables,
      customOverridesCount: customOverrideKeys.length,
      customOverrideNames: customOverrideKeys.sort(),
    });
  } catch (err: any) {
    return res.status(500).json({
      error: typeof err?.message === 'string' && err.message ? err.message : 'Unexpected server error',
    });
  }
}
