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
}

export interface SendPushResult {
  ok: boolean;
  oneSignalId: string;
  recipients: number | null;
  error?: string;
}

export interface OneSignalStatus {
  configured: boolean;
  appId: string;
  channelId: string;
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

export async function sendOneSignalPush(params: SendPushParams): Promise<SendPushResult> {
  const { token, title, message, targetType, targetUid = '', targetLabel, imageUrl = '' } = params;

  let ok = false;
  let oneSignalId = '';
  let recipients: number | null = null;
  let errorMsg = '';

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
        targetType,
        targetUid: targetType === 'user' ? targetUid : undefined,
        imageUrl: imageUrl || undefined,
      }),
    });

    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) {
      const rawText = await res.text().catch(() => '');
      const trimmed = rawText.trim();
      errorMsg =
        !trimmed || trimmed.startsWith('<!') || trimmed.startsWith('<html')
          ? 'OneSignal API endpoint not reachable on server'
          : extractErrorMessage(trimmed, res.status);
    } else {
      const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      if (!res.ok) {
        errorMsg = extractErrorMessage(data, res.status);
      } else {
        ok = true;
        oneSignalId = typeof data?.id === 'string' ? data.id : '';
        recipients = typeof data?.recipients === 'number' ? data.recipients : null;
      }
    }
  } catch (err) {
    errorMsg = toSafeErrorMessage(err, 'Network error sending push notification');
  }

  // Record every dispatch in /adminNotifications in Firebase RTDB
  try {
    await push(ref(db, 'adminNotifications'), {
      title,
      message,
      targetType,
      targetUid,
      targetLabel,
      imageUrl,
      oneSignalId,
      recipients,
      status: ok ? 'sent' : 'failed',
      error: errorMsg,
      timestamp: Date.now(),
    });
  } catch {
    // Non-fatal if RTDB write fails
  }

  if (!ok) {
    throw new Error(errorMsg);
  }

  return { ok: true, oneSignalId, recipients };
}
