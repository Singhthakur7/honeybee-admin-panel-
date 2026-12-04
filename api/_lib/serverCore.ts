import crypto from 'node:crypto';
import { APP_CONFIG } from '../../src/config';

const SESSION_COOKIE_NAME = 'honeybee_admin_session';
const SHORT_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const REMEMBER_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');
const revokedTokens = new Set<string>();

export interface SessionPayload {
  email: string;
  role: 'admin';
  exp: number;
  jti: string;
}

export function getEnv(key: string, fallback = ''): string {
  const raw = process.env[key];
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function getSigningSecret(): string {
  const explicit = getEnv('SESSION_SECRET', '');
  if (explicit) return explicit;
  // Deterministic across Vercel serverless lambdas using server-side ADMIN_PASSWORD
  const adminPassword = getEnv('ADMIN_PASSWORD', '');
  if (adminPassword) {
    return crypto
      .createHmac('sha256', 'honeybee-admin-session-signing-v1')
      .update(adminPassword)
      .digest('hex');
  }
  return EPHEMERAL_FALLBACK_SECRET;
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function signSessionToken(email: string, remember: boolean): string {
  const ttl = remember ? REMEMBER_SESSION_TTL_MS : SHORT_SESSION_TTL_MS;
  const payload: SessionPayload = {
    email,
    role: 'admin',
    exp: Date.now() + ttl,
    jti: crypto.randomBytes(16).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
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

function setSessionCookie(res: any, token: string, remember: boolean): void {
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

function clearSessionCookie(res: any): void {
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

export function parseRequestBody(req: any): Record<string, any> {
  if (!req || req.body === undefined || req.body === null) return {};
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

function sendJson(res: any, statusCode: number, body: Record<string, unknown>): void {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.status(statusCode).json(body);
}

function extractToken(req: any): { token: string | null; viaCookie: boolean } {
  const headers = req?.headers || {};
  const authHeader =
    typeof headers.authorization === 'string'
      ? headers.authorization
      : typeof headers.Authorization === 'string'
        ? headers.Authorization
        : '';

  if (authHeader.startsWith('Bearer ')) {
    return { token: authHeader.slice(7).trim(), viaCookie: false };
  }
  const cookieHeader = typeof headers.cookie === 'string' ? headers.cookie : undefined;
  const cookies = parseCookies(cookieHeader);
  if (cookies[SESSION_COOKIE_NAME]) {
    return { token: cookies[SESSION_COOKIE_NAME], viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

export function authenticateAdmin(
  req: any,
  res: any
): { session: SessionPayload; token: string } | null {
  const { token, viaCookie } = extractToken(req);
  if (!token) {
    sendJson(res, 401, { error: 'Authentication required' });
    return null;
  }

  const method = String(req?.method || 'GET').toUpperCase();
  if (viaCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const headers = req?.headers || {};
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
      sendJson(res, 403, { error: 'Cross-site request blocked' });
      return null;
    }
  }

  const session = verifySessionToken(token);
  if (!session) {
    sendJson(res, 401, { error: 'Invalid or expired session' });
    return null;
  }

  return { session, token };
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

export function handlePublicConfig(req: any, res: any): void {
  if (String(req?.method || 'GET').toUpperCase() !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const cloudName = getEnv('CLOUDINARY_CLOUD_NAME', APP_CONFIG.cloudinary.cloudName);
  const uploadPreset = getEnv('CLOUDINARY_UPLOAD_PRESET', APP_CONFIG.cloudinary.uploadPreset);
  const uploadUrl = getEnv(
    'CLOUDINARY_UPLOAD_URL',
    `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`
  );

  // Strictly non-secret public runtime configuration merged with APP_CONFIG defaults
  const firebaseApiKey = getEnv('FIREBASE_API_KEY', '');
  const publicConfig = {
    brandName: getEnv('BRAND_NAME', APP_CONFIG.brandName),
    adminEmail: getEnv('ADMIN_EMAIL', APP_CONFIG.adminEmail).toLowerCase(),
    firebase: {
      authDomain: getEnv('FIREBASE_AUTH_DOMAIN', APP_CONFIG.firebase.authDomain),
      databaseURL: getEnv('FIREBASE_DATABASE_URL', APP_CONFIG.firebase.databaseURL),
      projectId: getEnv('FIREBASE_PROJECT_ID', APP_CONFIG.firebase.projectId),
      storageBucket: getEnv('FIREBASE_STORAGE_BUCKET', APP_CONFIG.firebase.storageBucket),
      messagingSenderId: getEnv(
        'FIREBASE_MESSAGING_SENDER_ID',
        APP_CONFIG.firebase.messagingSenderId
      ),
      appId: getEnv('FIREBASE_APP_ID', APP_CONFIG.firebase.appId),
      ...(firebaseApiKey ? { apiKey: firebaseApiKey } : {}),
    },
    cloudinary: {
      cloudName,
      uploadPreset,
      uploadUrl,
    },
    oneSignal: {
      appId: getEnv('ONESIGNAL_APP_ID', APP_CONFIG.oneSignal.appId),
      androidChannelId: getEnv(
        'ONESIGNAL_ANDROID_CHANNEL_ID',
        APP_CONFIG.oneSignal.androidChannelId
      ),
    },
    defaultAiBot: {
      enabled: APP_CONFIG.defaultAiBot.enabled,
      autoGreetOnLogin: APP_CONFIG.defaultAiBot.autoGreetOnLogin,
      apiBaseUrl: getEnv('AI_BOT_BASE_URL', APP_CONFIG.defaultAiBot.apiBaseUrl),
      model: getEnv('AI_BOT_MODEL', APP_CONFIG.defaultAiBot.model),
    },
  };

  sendJson(res, 200, publicConfig);
}

export function handleLogin(req: any, res: any): void {
  if (String(req?.method || 'POST').toUpperCase() !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const envEmail = getEnv('ADMIN_EMAIL', APP_CONFIG.adminEmail).toLowerCase();
  const envPassword = getEnv('ADMIN_PASSWORD', '');

  if (!envPassword) {
    sendJson(res, 500, {
      error:
        'Server configuration error: ADMIN_PASSWORD is missing in Vercel Environment Variables.',
    });
    return;
  }

  const body = parseRequestBody(req);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password.trim() : '';
  const remember = body.remember !== false;

  if (!email || !password) {
    sendJson(res, 400, { error: 'Admin email and password are required.' });
    return;
  }

  const emailOk = safeEqual(email, envEmail);
  const passOk = safeEqual(password, envPassword);

  if (!emailOk || !passOk) {
    sendJson(res, 401, { error: 'Invalid email or password.' });
    return;
  }

  const token = signSessionToken(envEmail, remember);
  setSessionCookie(res, token, remember);
  sendJson(res, 200, {
    ok: true,
    token,
    email: envEmail,
    admin: { email: envEmail, role: 'admin' },
  });
}

export function handleMe(req: any, res: any): void {
  if (String(req?.method || 'GET').toUpperCase() !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }
  const authed = authenticateAdmin(req, res);
  if (!authed) return;

  sendJson(res, 200, {
    ok: true,
    token: authed.token,
    admin: {
      email: authed.session.email,
      role: authed.session.role,
    },
  });
}

export function handleLogout(req: any, res: any): void {
  if (String(req?.method || 'POST').toUpperCase() !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }
  const { token } = extractToken(req);
  if (token) {
    const payload = verifySessionToken(token);
    if (payload?.jti) {
      revokedTokens.add(payload.jti);
    }
  }
  clearSessionCookie(res);
  sendJson(res, 200, { ok: true });
}

export function handleOneSignalStatus(req: any, res: any): void {
  if (String(req?.method || 'GET').toUpperCase() !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }
  const authed = authenticateAdmin(req, res);
  if (!authed) return;

  const restKey = getEnv('ONESIGNAL_REST_API_KEY', '');
  sendJson(res, 200, {
    configured: restKey.length > 0,
    appId: getEnv('ONESIGNAL_APP_ID', APP_CONFIG.oneSignal.appId),
    channelId: getEnv('ONESIGNAL_ANDROID_CHANNEL_ID', APP_CONFIG.oneSignal.androidChannelId),
  });
}

export async function handleOneSignalSend(req: any, res: any): Promise<void> {
  if (String(req?.method || 'POST').toUpperCase() !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }
  const authed = authenticateAdmin(req, res);
  if (!authed) return;

  const apiKey = getEnv('ONESIGNAL_REST_API_KEY', '');
  const appId = getEnv('ONESIGNAL_APP_ID', APP_CONFIG.oneSignal.appId);
  const channelId = getEnv(
    'ONESIGNAL_ANDROID_CHANNEL_ID',
    APP_CONFIG.oneSignal.androidChannelId
  );

  if (!apiKey) {
    sendJson(res, 500, {
      error: 'ONESIGNAL_REST_API_KEY is missing in Vercel Environment Variables.',
    });
    return;
  }

  const body = parseRequestBody(req);
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  const targetType = body.targetType === 'user' ? 'user' : 'all';
  const targetUid = typeof body.targetUid === 'string' ? body.targetUid.trim() : '';
  const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';

  if (!title || title.length > 120) {
    sendJson(res, 400, { error: 'Notification title is required (max 120 chars).' });
    return;
  }
  if (!message || message.length > 500) {
    sendJson(res, 400, { error: 'Notification message is required (max 500 chars).' });
    return;
  }
  if (targetType === 'user' && (!targetUid || targetUid.length > 128)) {
    sendJson(res, 400, { error: 'A valid target user UID is required.' });
    return;
  }
  if (imageUrl && !isValidHttpsUrl(imageUrl)) {
    sendJson(res, 400, { error: 'Rich notification image must be a valid public HTTPS URL.' });
    return;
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

  try {
    const osResponse = await fetch(APP_CONFIG.oneSignal.endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Key ${apiKey}`,
        'Content-Type': 'application/json; charset=utf-8',
      },
      body: JSON.stringify(payload),
    });

    const data = (await osResponse.json().catch(() => ({}))) as Record<string, unknown>;
    if (!osResponse.ok) {
      sendJson(res, osResponse.status, {
        error:
          (Array.isArray(data.errors) ? data.errors.join(', ') : null) ||
          (typeof data.error === 'string' ? data.error : null) ||
          `OneSignal returned status ${osResponse.status}`,
        details: data,
      });
      return;
    }

    sendJson(res, 200, {
      ok: true,
      id: data.id || null,
      recipients: typeof data.recipients === 'number' ? data.recipients : null,
      raw: data,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to reach OneSignal API';
    sendJson(res, 502, { error: msg });
  }
}

export function handleEnvStatus(req: any, res: any): void {
  if (String(req?.method || 'GET').toUpperCase() !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }
  const authed = authenticateAdmin(req, res);
  if (!authed) return;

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

  sendJson(res, 200, {
    runtime: process.env.VERCEL ? 'Vercel Serverless' : 'Node / Preview Server',
    variables,
    customOverridesCount: customOverrideKeys.length,
    customOverrideNames: customOverrideKeys.sort(),
  });
}
