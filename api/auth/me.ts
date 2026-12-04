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

function extractToken(req: any): string | null {
  const headers = req?.headers || {};
  const authHeader =
    typeof headers.authorization === 'string'
      ? headers.authorization
      : typeof headers.Authorization === 'string'
        ? headers.Authorization
        : '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieHeader = typeof headers.cookie === 'string' ? headers.cookie : undefined;
  const cookies = parseCookies(cookieHeader);
  return cookies[SESSION_COOKIE_NAME] || null;
}

function verifyToken(token: string, secret: string): { email: string; role: 'admin'; exp: number } | null {
  if (!secret) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  if (!safeEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      email?: string;
      role?: string;
      exp?: number;
    };
    if (
      !parsed ||
      typeof parsed.email !== 'string' ||
      parsed.role !== 'admin' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Date.now()
    ) {
      return null;
    }
    return { email: parsed.email, role: 'admin', exp: parsed.exp };
  } catch {
    return null;
  }
}

export default async function handler(req: any, res: any) {
  try {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');

    if (String(req?.method || 'GET').toUpperCase() !== 'GET') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const session = verifyToken(token, getSigningSecret());
    if (!session) {
      return res.status(401).json({ error: 'Invalid or expired session' });
    }

    return res.status(200).json({
      ok: true,
      token,
      admin: {
        email: session.email,
        role: session.role,
      },
    });
  } catch (err: any) {
    return res.status(500).json({
      error: typeof err?.message === 'string' && err.message ? err.message : 'Unexpected server error',
    });
  }
}
