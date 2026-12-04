import crypto from 'node:crypto';

const SESSION_COOKIE_NAME = 'honeybee_admin_session';
const DEFAULT_ONESIGNAL_APP_ID = 'c7217cb5-4cd0-4385-b420-08a3c8eaf73a';
const ONESIGNAL_ENDPOINT = 'https://api.onesignal.com/notifications';
const BROADCAST_SEGMENTS = [
  'Total Subscriptions',
  'Subscribed Users',
  'Active Subscriptions',
] as const;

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

function authenticatePostRequest(
  req: any
): { ok: true } | { ok: false; status: number; error: string } {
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

function serializeErrors(errors: unknown): string {
  if (!errors) return '';
  if (typeof errors === 'string') return errors.trim();
  if (Array.isArray(errors)) {
    return errors
      .map((item) => (typeof item === 'string' ? item : JSON.stringify(item)))
      .filter(Boolean)
      .join('; ');
  }
  if (typeof errors === 'object') {
    return Object.entries(errors as Record<string, unknown>)
      .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : String(v)}`)
      .join('; ');
  }
  return String(errors);
}

function hasOneSignalErrors(data: Record<string, any> | null): boolean {
  if (!data || !data.errors) return false;
  if (Array.isArray(data.errors)) return data.errors.length > 0;
  if (typeof data.errors === 'string') return data.errors.trim().length > 0;
  if (typeof data.errors === 'object') return Object.keys(data.errors).length > 0;
  return Boolean(data.errors);
}

function shouldRetrySegment(status: number, data: Record<string, any> | null): boolean {
  // Never retry auth/permission errors
  if (status === 401 || status === 403) return false;
  const errText = serializeErrors(data?.errors).toLowerCase();
  if (errText.includes('segment')) return true;
  if (errText.includes('not subscribed') || errText.includes('no subscribed')) return true;
  if (data && typeof data.recipients === 'number' && data.recipients === 0) return true;
  if (status >= 200 && status < 300 && !data?.id && hasOneSignalErrors(data)) return true;
  return false;
}

async function dispatchToOneSignal(
  apiKey: string,
  payload: Record<string, unknown>
): Promise<{ response: Response; data: Record<string, any> }> {
  const response = await fetch(ONESIGNAL_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      Authorization: `Key ${apiKey}`,
    },
    body: JSON.stringify(payload),
  });
  const data = (await response.json().catch(() => ({}))) as Record<string, any>;
  return { response, data };
}

export default async function handler(req: any, res: any) {
  try {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');

    if (String(req?.method || 'POST').toUpperCase() !== 'POST') {
      return res.status(405).json({ ok: false, error: 'Method not allowed' });
    }

    const auth = authenticatePostRequest(req);
    if (!auth.ok) {
      return res.status(auth.status).json({ ok: false, error: auth.error });
    }

    const apiKey = getEnv('ONESIGNAL_REST_API_KEY', '');
    const appId = getEnv('ONESIGNAL_APP_ID', DEFAULT_ONESIGNAL_APP_ID);

    if (!apiKey) {
      return res.status(500).json({
        ok: false,
        error: 'ONESIGNAL_REST_API_KEY is missing in Vercel Environment Variables.',
      });
    }

    const body = parseBody(req);
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const rawTargetMode = body.targetMode ?? body.targetType;
    const targetMode = rawTargetMode === 'user' ? 'user' : 'all';
    const rawUserId = body.targetUserId ?? body.targetUid;
    const targetUserId = typeof rawUserId === 'string' ? rawUserId.trim() : '';
    const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';
    const androidChannelId =
      typeof body.androidChannelId === 'string' ? body.androidChannelId.trim() : '';

    if (!title || title.length > 120) {
      return res
        .status(400)
        .json({ ok: false, error: 'Notification title is required (max 120 chars).' });
    }
    if (!message || message.length > 500) {
      return res
        .status(400)
        .json({ ok: false, error: 'Notification message is required (max 500 chars).' });
    }
    if (targetMode === 'user' && (!targetUserId || targetUserId.length > 128)) {
      return res.status(400).json({ ok: false, error: 'A valid target user ID is required.' });
    }
    if (imageUrl && !isValidHttpsUrl(imageUrl)) {
      return res
        .status(400)
        .json({ ok: false, error: 'Rich notification image must be a valid public HTTPS URL.' });
    }
    if (androidChannelId.length > 128) {
      return res.status(400).json({ ok: false, error: 'Android Channel ID is too long.' });
    }

    const basePayload: Record<string, unknown> = {
      app_id: appId,
      target_channel: 'push',
      headings: { en: title },
      contents: { en: message },
      priority: 10,
    };

    if (imageUrl) {
      basePayload.big_picture = imageUrl;
      basePayload.chrome_web_image = imageUrl;
    }

    // Only attach existing_android_channel_id if explicitly provided by admin
    if (androidChannelId) {
      basePayload.existing_android_channel_id = androidChannelId;
    }

    let finalResponse: Response;
    let finalData: Record<string, any>;
    let segmentUsed: string | null = null;

    if (targetMode === 'user') {
      const result = await dispatchToOneSignal(apiKey, {
        ...basePayload,
        include_aliases: { external_id: [targetUserId] },
        target_channel: 'push',
      });
      finalResponse = result.response;
      finalData = result.data;
    } else {
      // Try Total Subscriptions first; retry Subscribed Users then Active Subscriptions on segment/0-recipient errors
      let lastRes: Response | null = null;
      let lastData: Record<string, any> = {};
      let chosenSegment: string = BROADCAST_SEGMENTS[0];

      for (let i = 0; i < BROADCAST_SEGMENTS.length; i++) {
        const seg = BROADCAST_SEGMENTS[i];
        chosenSegment = seg;
        const result = await dispatchToOneSignal(apiKey, {
          ...basePayload,
          included_segments: [seg],
        });
        lastRes = result.response;
        lastData = result.data;

        const hasErr = hasOneSignalErrors(lastData);
        const zeroRecipients =
          typeof lastData?.recipients === 'number' && lastData.recipients === 0;

        if (lastRes.ok && !hasErr && !zeroRecipients) {
          break;
        }
        if (i < BROADCAST_SEGMENTS.length - 1 && shouldRetrySegment(lastRes.status, lastData)) {
          continue;
        }
        break;
      }

      finalResponse = lastRes!;
      finalData = lastData;
      segmentUsed = chosenSegment;
    }

    const errorsField = hasOneSignalErrors(finalData) ? finalData.errors : null;
    const warningsField = finalData?.warnings || null;
    const notificationId =
      typeof finalData?.id === 'string' && finalData.id.trim() ? finalData.id.trim() : null;
    const recipients =
      typeof finalData?.recipients === 'number' ? finalData.recipients : null;

    const hasFatalError =
      !finalResponse.ok ||
      Boolean(errorsField) ||
      recipients === 0 ||
      (!notificationId && recipients === null);

    const errorSummary =
      serializeErrors(errorsField) ||
      (typeof finalData?.message === 'string' ? finalData.message : '') ||
      (recipients === 0 ? 'OneSignal reported 0 recipients (no subscribed devices matched).' : '') ||
      (!finalResponse.ok ? `OneSignal returned HTTP ${finalResponse.status}` : '');

    return res.status(finalResponse.ok ? 200 : finalResponse.status).json({
      ok: finalResponse.ok && !hasFatalError,
      status: finalResponse.status,
      notificationId,
      recipients,
      segmentUsed,
      errors: errorsField,
      warnings: warningsField,
      error: hasFatalError ? errorSummary || 'Push delivery was rejected by OneSignal.' : null,
      raw: finalData,
    });
  } catch (err: any) {
    return res.status(500).json({
      ok: false,
      error:
        typeof err?.message === 'string' && err.message ? err.message : 'Unexpected server error',
    });
  }
}
