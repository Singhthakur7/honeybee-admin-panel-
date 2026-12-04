import crypto from 'node:crypto';

const SESSION_COOKIE_NAME = 'honeybee_admin_session';
const DEFAULT_ONESIGNAL_APP_ID = 'c7217cb5-4cd0-4385-b420-08a3c8eaf73a';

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
      return res.status(405).json({ ok: false, error: 'Method not allowed' });
    }

    if (!verifyAdminRequest(req)) {
      return res.status(401).json({ ok: false, error: 'Authentication required' });
    }

    const apiKey = getEnv('ONESIGNAL_REST_API_KEY', '');
    const appId = getEnv('ONESIGNAL_APP_ID', DEFAULT_ONESIGNAL_APP_ID);

    if (!apiKey) {
      return res.status(500).json({
        ok: false,
        configured: false,
        appId,
        appName: null,
        players: null,
        messageable_players: null,
        gcm_configured: false,
        error: 'ONESIGNAL_REST_API_KEY is missing in Vercel Environment Variables.',
      });
    }

    const response = await fetch(`https://api.onesignal.com/apps/${encodeURIComponent(appId)}`, {
      method: 'GET',
      headers: {
        Authorization: `Key ${apiKey}`,
        Accept: 'application/json',
      },
    });

    const data = (await response.json().catch(() => ({}))) as Record<string, any>;
    const rawErr = !response.ok
      ? Array.isArray(data?.errors)
        ? data.errors.join(', ')
        : typeof data?.errors === 'string'
          ? data.errors
          : typeof data?.message === 'string'
            ? data.message
            : response.statusText || `HTTP ${response.status}`
      : null;

    return res.status(response.ok ? 200 : response.status).json({
      ok: response.ok,
      configured: true,
      appId,
      appName: typeof data?.name === 'string' ? data.name : null,
      players: typeof data?.players === 'number' ? data.players : null,
      messageable_players:
        typeof data?.messageable_players === 'number' ? data.messageable_players : null,
      gcm_configured: Boolean(data?.gcm_key || data?.fcm_v1_service_account_json),
      error: rawErr,
    });
  } catch (err: any) {
    return res.status(500).json({
      ok: false,
      configured: Boolean(getEnv('ONESIGNAL_REST_API_KEY', '')),
      appName: null,
      players: null,
      messageable_players: null,
      gcm_configured: false,
      error:
        typeof err?.message === 'string' && err.message ? err.message : 'Unexpected server error',
    });
  }
}
