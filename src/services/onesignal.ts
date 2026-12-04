import { push, ref } from 'firebase/database';
import { getRuntimeConfig } from '../config';
import { db } from '../firebase';
import { extractErrorMessage, toSafeErrorMessage } from '../utils/apiError';

export interface SendPushParams {
  token: string;
  title: string;
  message: string;
  targetType: 'all' | 'user';
  targetUid?: string;
  targetLabel: string;
  imageUrl?: string;
  androidChannelId?: string;
}

export interface SendPushResult {
  ok: boolean;
  status: number;
  notificationId: string | null;
  recipients: number | null;
  segmentUsed: string | null;
  errors: unknown;
  warnings: unknown;
  errorMessage: string | null;
  raw?: unknown;
}

export interface OneSignalStatus {
  configured: boolean;
  appId: string;
  channelId: string;
}

export interface OneSignalLiveStatus {
  ok: boolean;
  configured: boolean;
  appId?: string;
  appName: string | null;
  players: number | null;
  messageable_players: number | null;
  gcm_configured: boolean;
  error: string | null;
}

function formatDiagnosticField(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val.trim();
  if (Array.isArray(val)) {
    return val
      .map((item) => (typeof item === 'string' ? item : JSON.stringify(item)))
      .filter(Boolean)
      .join('; ');
  }
  if (typeof val === 'object') {
    return Object.entries(val as Record<string, unknown>)
      .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : String(v)}`)
      .join('; ');
  }
  return String(val);
}

export async function fetchOneSignalStatus(token: string): Promise<OneSignalStatus> {
  const res = await fetch('/api/onesignal/status', {
    credentials: 'include',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  });
  const ct = res.headers.get('content-type') || '';
  if (!res.ok || !ct.includes('application/json')) {
    const cfg = getRuntimeConfig();
    return {
      configured: false,
      appId: cfg.oneSignal.appId,
      channelId: cfg.oneSignal.androidChannelId,
    };
  }
  return (await res.json()) as OneSignalStatus;
}

export async function checkOneSignalLiveStatus(token: string): Promise<OneSignalLiveStatus> {
  try {
    const res = await fetch('/api/onesignal-status', {
      credentials: 'include',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    });
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) {
      const rawText = await res.text().catch(() => '');
      const trimmed = rawText.trim();
      return {
        ok: false,
        configured: false,
        appName: null,
        players: null,
        messageable_players: null,
        gcm_configured: false,
        error:
          !trimmed || trimmed.startsWith('<!') || trimmed.startsWith('<html')
            ? 'OneSignal diagnostic endpoint (/api/onesignal-status) is not reachable on server.'
            : extractErrorMessage(trimmed, res.status),
      };
    }

    const data = (await res.json().catch(() => null)) as Record<string, any> | null;
    if (!data || typeof data !== 'object') {
      return {
        ok: false,
        configured: false,
        appName: null,
        players: null,
        messageable_players: null,
        gcm_configured: false,
        error: `OneSignal status check returned HTTP ${res.status}`,
      };
    }

    const errorStr = !res.ok || !data.ok ? extractErrorMessage(data, res.status) : null;
    return {
      ok: Boolean(res.ok && data.ok),
      configured: data.configured !== false,
      appId: typeof data.appId === 'string' ? data.appId : undefined,
      appName: typeof data.appName === 'string' ? data.appName : null,
      players: typeof data.players === 'number' ? data.players : null,
      messageable_players:
        typeof data.messageable_players === 'number' ? data.messageable_players : null,
      gcm_configured: Boolean(data.gcm_configured),
      error: errorStr,
    };
  } catch (err) {
    return {
      ok: false,
      configured: false,
      appName: null,
      players: null,
      messageable_players: null,
      gcm_configured: false,
      error: toSafeErrorMessage(err, 'Unable to reach /api/onesignal-status'),
    };
  }
}

export async function sendOneSignalPush(params: SendPushParams): Promise<SendPushResult> {
  const {
    token,
    title,
    message,
    targetType,
    targetUid = '',
    targetLabel,
    imageUrl = '',
    androidChannelId = '',
  } = params;

  let result: SendPushResult = {
    ok: false,
    status: 0,
    notificationId: null,
    recipients: null,
    segmentUsed: null,
    errors: null,
    warnings: null,
    errorMessage: null,
  };

  try {
    const res = await fetch('/api/onesignal/send', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        title,
        message,
        targetMode: targetType,
        targetType,
        targetUserId: targetType === 'user' ? targetUid : undefined,
        targetUid: targetType === 'user' ? targetUid : undefined,
        imageUrl: imageUrl || undefined,
        androidChannelId: androidChannelId.trim() || undefined,
      }),
    });

    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) {
      const rawText = await res.text().catch(() => '');
      const trimmed = rawText.trim();
      result = {
        ...result,
        ok: false,
        status: res.status,
        errorMessage:
          !trimmed || trimmed.startsWith('<!') || trimmed.startsWith('<html')
            ? 'OneSignal API endpoint not reachable on server'
            : extractErrorMessage(trimmed, res.status),
      };
    } else {
      const data = (await res.json().catch(() => null)) as Record<string, any> | null;
      const notificationId =
        typeof data?.notificationId === 'string' && data.notificationId.trim()
          ? data.notificationId.trim()
          : typeof data?.id === 'string' && data.id.trim()
            ? data.id.trim()
            : null;
      const recipients = typeof data?.recipients === 'number' ? data.recipients : null;
      const errors = data?.errors ?? null;
      const warnings = data?.warnings ?? null;
      const hasErrors = Boolean(formatDiagnosticField(errors));
      const delivered = Boolean(res.ok && data?.ok && !hasErrors && recipients !== 0);

      const errorText = !delivered
        ? formatDiagnosticField(errors) ||
          (typeof data?.error === 'string' && data.error.trim() ? data.error.trim() : '') ||
          (recipients === 0
            ? 'OneSignal returned 0 recipients (no subscribed devices matched).'
            : extractErrorMessage(data, res.status))
        : null;

      result = {
        ok: delivered,
        status: typeof data?.status === 'number' ? data.status : res.status,
        notificationId,
        recipients,
        segmentUsed: typeof data?.segmentUsed === 'string' ? data.segmentUsed : null,
        errors,
        warnings,
        errorMessage: errorText,
        raw: data?.raw ?? data,
      };
    }
  } catch (err) {
    result = {
      ...result,
      ok: false,
      errorMessage: toSafeErrorMessage(err, 'Network error sending push notification'),
    };
  }

  // Record every dispatch attempt honestly in /adminNotifications
  try {
    await push(ref(db, 'adminNotifications'), {
      title,
      message,
      targetType,
      targetUid,
      targetLabel,
      imageUrl,
      androidChannelId: androidChannelId.trim() || null,
      oneSignalId: result.notificationId || '',
      recipients: result.recipients,
      status: result.ok ? 'sent' : 'failed',
      error: result.errorMessage || '',
      timestamp: Date.now(),
    });
  } catch {
    // Non-fatal if RTDB write fails
  }

  return result;
}
