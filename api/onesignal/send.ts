import crypto from 'node:crypto';

const SESSION_COOKIE_NAME = 'honeybee_admin_session';
const DEFAULT_ONESIGNAL_APP_ID = 'c7217cb5-4cd0-4385-b420-08a3c8eaf73a';
const DEFAULT_ANDROID_CHANNEL_ID = 'honybee_messages_high';
const ONESIGNAL_ENDPOINT = 'https://api.onesignal.com/notifications';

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

function authenticatePostRequest(req: any): { ok: true } | { ok: false; status: number; error: string } {
  const headers = req?.headers || {};
  const authHeader =
    typeof headers.authorization === 'string'
      ? headers.authorization
      : typeof headers.Authorization === 'string'
        ? headers.Authorization
        : '';

  let token: string | null = null;
  let viaCookie = false;
  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(typeof headers.cookie === 'string' ? headers.cookie : undefined);
    if (cookies[SESSION_COOKIE_NAME]) {
      token = cookies[SESSION_COOKIE_NAME];
      viaCookie = true;
    }
  }

  if (!token) {
    return { ok: false, status: 401, error: 'Authentication required' };
  }

  if (viaCookie) {
    const requestedWith = headers['x-requested-with'];
    const origin = headers.origin;
    const host = String(headers['x-forwarded-host'] || headers.host || '');
    let originMatches = false;
    if (origin && host) {
      try {
        originMatches = new URL(origin).host === host;
      } catch {
        originMatches = false;
      }
    }
    if (!requestedWith && !originMatches) {
      return { ok: false, status: 403, error: 'Cross-site request blocked' };
    }
  }

  const secret = getSigningSecret();
  if (!secret) {
    return { ok: false, status: 401, error: 'Invalid or expired session' };
  }

  const parts = token.split('.');
  if (parts.length !== 2) {
    return { ok: false, status: 401, error: 'Invalid or expired session' };
  }
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  if (!safeEqual(sig, expectedSig)) {
    return { ok: false, status: 401, error: 'Invalid or expired session' };
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    if (parsed?.role !== 'admin' || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return { ok: false, status: 401, error: 'Invalid or expired session' };
    }
    return { ok: true };
  } catch {
    return { ok: false, status: 401, error: 'Invalid or expired session' };
  }
}

export default async function handler(req: any, res: any) {
  try {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');

    if (String(req?.method || 'POST').toUpperCase() !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const auth = authenticatePostRequest(req);
    if (!auth.ok) {
      return res.status(auth.status).json({ error: auth.error });
    }

    const apiKey = getEnv('ONESIGNAL_REST_API_KEY', '');
    const appId = getEnv('ONESIGNAL_APP_ID', DEFAULT_ONESIGNAL_APP_ID);
    const channelId = getEnv('ONESIGNAL_ANDROID_CHANNEL_ID', DEFAULT_ANDROID_CHANNEL_ID);

    if (!apiKey) {
      return res.status(500).json({
        error: 'ONESIGNAL_REST_API_KEY is missing in Vercel Environment Variables.',
      });
    }

    const body = parseBody(req);
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const targetType = body.targetType === 'user' ? 'user' : 'all';
    const targetUid = typeof body.targetUid === 'string' ? body.targetUid.trim() : '';
    const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';

    if (!title || title.length > 120) {
      return res.status(400).json({ error: 'Notification title is required (max 120 chars).' });
    }
    if (!message || message.length > 500) {
      return res.status(400).json({ error: 'Notification message is required (max 500 chars).' });
    }
    if (targetType === 'user' && (!targetUid || targetUid.length > 128)) {
      return res.status(400).json({ error: 'A valid target user UID is required.' });
    }
    if (imageUrl && !isValidHttpsUrl(imageUrl)) {
      return res
        .status(400)
        .json({ error: 'Rich notification image must be a valid public HTTPS URL.' });
    }

    const payload: Record<string, unknown> = {
      app_id: appId,
      existing_android_channel_id: channelId,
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

    const osResponse = await fetch(ONESIGNAL_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Key ${apiKey}`,
        'Content-Type': 'application/json; charset=utf-8',
      },
      body: JSON.stringify(payload),
    });

    const data = (await osResponse.json().catch(() => ({}))) as Record<string, unknown>;
    if (!osResponse.ok) {
      return res.status(osResponse.status).json({
        error:
          (Array.isArray(data.errors) ? data.errors.join(', ') : null) ||
          (typeof data.error === 'string' ? data.error : null) ||
          `OneSignal returned status ${osResponse.status}`,
        details: data,
      });
    }

    return res.status(200).json({
      ok: true,
      id: data.id || null,
      recipients: typeof data.recipients === 'number' ? data.recipients : null,
      raw: data,
    });
  } catch (err: any) {
    return res.status(500).json({
      error: typeof err?.message === 'string' && err.message ? err.message : 'Unexpected server error',
    });
  }
}
