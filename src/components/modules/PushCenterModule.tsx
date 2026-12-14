import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Info,
  Radio,
  RefreshCw,
  Send,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import { uploadImageToCloudinary } from '../../services/cloudinary';
import {
  checkOneSignalLiveStatus,
  fetchOneSignalStatus,
  sendOneSignalPush,
  type OneSignalLiveStatus,
  type OneSignalStatus,
  type SendPushResult,
} from '../../services/onesignal';
import { formatTimestamp } from '../../utils/adapters';
import { toSafeErrorMessage } from '../../utils/apiError';
import { BrandMark } from '../ui/BrandMark';

function formatDetailValue(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val.trim();
  if (Array.isArray(val)) {
    return val
      .map((item) => (typeof item === 'string' ? item : JSON.stringify(item)))
      .filter(Boolean)
      .join(' · ');
  }
  if (typeof val === 'object') {
    return Object.entries(val as Record<string, unknown>)
      .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : String(v)}`)
      .join(' · ');
  }
  return String(val);
}

export function PushCenterModule() {
  const { token } = useAuth();
  const { users, userMap, notifications, deleteNotificationLog } = useFirebaseData();
  const { toast } = useToast();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [osStatus, setOsStatus] = useState<OneSignalStatus | null>(null);
  const [liveStatus, setLiveStatus] = useState<OneSignalLiveStatus | null>(null);
  const [checkingLive, setCheckingLive] = useState(false);

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [targetType, setTargetType] = useState<'all' | 'user'>('all');
  const [targetUid, setTargetUid] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [androidChannelId, setAndroidChannelId] = useState('');

  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [lastResult, setLastResult] = useState<SendPushResult | null>(null);

  useEffect(() => {
    if (!token) return;
    void fetchOneSignalStatus(token).then(setOsStatus).catch(() => {});
  }, [token]);

  const handleCheckConnection = async () => {
    if (!token) return;
    setCheckingLive(true);
    try {
      const status = await checkOneSignalLiveStatus(token);
      setLiveStatus(status);
      if (!status.ok && status.error) {
        toast('error', 'Push service connection check failed', status.error);
      }
    } finally {
      setCheckingLive(false);
    }
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadImageToCloudinary(file);
      setImageUrl(res.secureUrl);
      toast('success', 'Rich push image uploaded', 'Attached as big_picture.');
    } catch (err) {
      toast('error', 'Image upload failed', toSafeErrorMessage(err, 'Unable to upload image.'));
    } finally {
      setUploading(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    if (!title.trim() || !message.trim()) {
      toast('error', 'Title and message body are required');
      return;
    }
    if (targetType === 'user' && !targetUid) {
      toast('error', 'Select a target user');
      return;
    }

    const selectedUser = targetUid ? userMap.get(targetUid) : null;
    const targetLabel =
      targetType === 'all'
        ? 'All Subscribed Users'
        : selectedUser
          ? `${selectedUser.name} (${selectedUser.uid})`
          : targetUid;

    setSending(true);
    setLastResult(null);
    try {
      const res = await sendOneSignalPush({
        token,
        title: title.trim(),
        message: message.trim(),
        targetType,
        targetUid: targetType === 'user' ? targetUid : undefined,
        targetLabel,
        imageUrl: imageUrl || undefined,
        androidChannelId: androidChannelId.trim() || undefined,
      });

      setLastResult(res);

      const errText = formatDetailValue(res.errors) || res.errorMessage;
      const isTrulyDelivered = res.ok && !errText && res.recipients !== 0;

      if (isTrulyDelivered) {
        toast(
          'success',
          'Push notification delivered',
          res.recipients !== null
            ? `${res.recipients} recipient(s) · ID ${res.notificationId || 'confirmed'}`
            : `Delivered · ID ${res.notificationId || 'confirmed'}`
        );
        setTitle('');
        setMessage('');
        setImageUrl('');
      } else {
        toast(
          'error',
          'Push was not delivered',
          errText || 'Push service returned 0 recipients or rejected the request.'
        );
      }
    } catch (err) {
      const msg = toSafeErrorMessage(err, 'Unexpected error dispatching push notification.');
      setLastResult({
        ok: false,
        status: 0,
        notificationId: null,
        recipients: null,
        segmentUsed: null,
        errors: msg,
        warnings: null,
        errorMessage: msg,
      });
      toast('error', 'Push delivery failed', msg);
    } finally {
      setSending(false);
    }
  };

  const resultErrorsText = lastResult
    ? formatDetailValue(lastResult.errors) || lastResult.errorMessage || ''
    : '';
  const resultWarningsText = lastResult ? formatDetailValue(lastResult.warnings) : '';
  const resultDelivered = Boolean(
    lastResult && lastResult.ok && !resultErrorsText && lastResult.recipients !== 0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-100">
            Push Notifications &amp; App Alerts
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Send instant push notification alerts to all HoneyBee app users at once or to a single
            specific user, with optional promotional banner images.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleCheckConnection()}
          disabled={checkingLive}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-white/[0.1] bg-[#121216] px-4 py-2.5 text-xs font-medium text-zinc-200 hover:border-amber-500/40 hover:text-amber-300 transition-colors disabled:opacity-50"
        >
          {checkingLive ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin text-amber-400" />
          ) : (
            <Radio className="h-3.5 w-3.5 text-amber-400" />
          )}
          {checkingLive ? 'Checking Push Service...' : 'Check Push Service Connection'}
        </button>
      </div>

      {/* Live Push Service Connection Diagnostic Bar */}
      {liveStatus && (
        <div
          className={`rounded-2xl border px-4 py-3.5 text-xs ${
            liveStatus.ok
              ? 'border-emerald-500/25 bg-emerald-500/[0.06] text-zinc-200'
              : 'border-rose-500/30 bg-rose-500/[0.08] text-rose-200'
          }`}
        >
          {liveStatus.ok ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span className="font-semibold text-zinc-100">
                  {liveStatus.appName || 'Push Notification Service Connected'}
                </span>
                {liveStatus.appId && (
                  <span className="font-mono text-[11px] text-zinc-500">({liveStatus.appId})</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-5">
                <div className="flex items-center gap-1.5">
                  <span className="text-zinc-400">Subscribed / Messageable Devices:</span>
                  <span className="font-mono font-semibold text-zinc-100 tabular-nums">
                    {liveStatus.messageable_players !== null
                      ? liveStatus.messageable_players.toLocaleString()
                      : '—'}
                  </span>
                  {liveStatus.players !== null && (
                    <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                      / {liveStatus.players.toLocaleString()} total
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-zinc-400">Android FCM Connected:</span>
                  <span
                    className={`font-semibold ${
                      liveStatus.gcm_configured ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {liveStatus.gcm_configured ? 'Yes' : 'No'}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2.5">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <div className="min-w-0">
                <p className="font-semibold text-rose-200">Push Service Connection Issue</p>
                <p className="mt-0.5 text-rose-300/90 leading-relaxed break-words">
                  {liveStatus.error || 'Could not retrieve push service details.'}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {osStatus && !osStatus.configured && !liveStatus && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3.5 text-xs text-amber-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p className="leading-relaxed">
            Push delivery is not yet connected on this server. Once your push service credentials
            are configured on the server, notifications will be sent immediately to app users.
          </p>
        </div>
      )}

      {/* Composer + Live Mobile Preview */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-stretch">
        <form
          onSubmit={handleSend}
          className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#121216] p-6 xl:col-span-7"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-zinc-100">
              Compose Notification
            </h3>
            <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#09090B] p-1">
              <button
                type="button"
                onClick={() => setTargetType('all')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  targetType === 'all'
                    ? 'bg-amber-500 text-zinc-950 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                All Subscribed Users
              </button>
              <button
                type="button"
                onClick={() => setTargetType('user')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  targetType === 'user'
                    ? 'bg-amber-500 text-zinc-950 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                Single User
              </button>
            </div>
          </div>

          {targetType === 'user' && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Target User (external_id)
              </label>
              <select
                value={targetUid}
                onChange={(e) => setTargetUid(e.target.value)}
                required
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none"
              >
                <option value="">Select a user...</option>
                {users.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.name} ({u.uid})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Notification Title
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Someone new liked your profile"
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Message Body</label>
            <textarea
              rows={3}
              required
              maxLength={500}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write your push notification content..."
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
            />
          </div>

          {/* Rich Image Upload */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Rich Image Attachment (optional big_picture)
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleUploadImage}
              className="hidden"
            />
            {imageUrl ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#09090B] p-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={imageUrl}
                    alt="Notification attachment"
                    referrerPolicy="no-referrer"
                    className="h-12 w-20 shrink-0 rounded-lg object-cover"
                  />
                  <p className="truncate font-mono text-xs text-zinc-400">{imageUrl}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  aria-label="Remove attached image"
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.06] hover:text-rose-400"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl border border-dashed border-white/[0.14] bg-[#09090B] px-4 py-2.5 text-xs font-medium text-zinc-300 hover:border-amber-500/50 hover:text-amber-300 transition-colors"
              >
                <Upload className="h-3.5 w-3.5" />
                {uploading ? 'Uploading image...' : 'Upload Rich Image'}
              </button>
            )}
          </div>

          {/* Collapsible Advanced Android Channel ID (Empty by default) */}
          <div className="rounded-xl border border-white/[0.06] bg-[#09090B]/70">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-medium text-zinc-400 hover:text-zinc-200 transition-colors"
            >
              <span className="flex items-center gap-1.5">
                {showAdvanced ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
                Advanced: Android Channel ID (optional)
              </span>
              <span className="font-mono text-[11px] text-zinc-500">
                {androidChannelId.trim() ? androidChannelId.trim() : 'Default channel'}
              </span>
            </button>
            {showAdvanced && (
              <div className="border-t border-white/[0.06] px-3.5 pb-3.5 pt-3">
                <input
                  type="text"
                  maxLength={128}
                  value={androidChannelId}
                  onChange={(e) => setAndroidChannelId(e.target.value)}
                  placeholder="Leave blank to use Android default sound/heads-up channel"
                  className="w-full rounded-lg border border-white/[0.08] bg-[#121216] px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                />
                <p className="mt-1.5 text-[11px] text-zinc-500 leading-relaxed">
                  Leave empty unless you created an exact matching channel ID in the Android app —
                  specifying an unregistered channel ID causes Android 8+ devices to drop the push.
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end pt-1">
            <button
              type="submit"
              disabled={sending || uploading}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {sending ? 'Dispatching...' : 'Send Push Notification'}
            </button>
          </div>

          {/* Real OneSignal Dispatch Result Card */}
          {lastResult && (
            <div
              className={`rounded-xl border p-4 text-xs ${
                resultDelivered
                  ? 'border-emerald-500/30 bg-emerald-500/[0.08] text-emerald-100'
                  : 'border-rose-500/30 bg-rose-500/[0.08] text-rose-100'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  {resultDelivered ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  )}
                  <div className="min-w-0 space-y-1">
                    <p className="font-semibold">
                      {resultDelivered
                        ? 'Push Notification Delivered'
                        : 'Push Delivery Failed / Not Subscribed'}
                    </p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-zinc-300">
                      <span>HTTP: {lastResult.status || '—'}</span>
                      <span>ID: {lastResult.notificationId || 'none'}</span>
                      <span>
                        Recipients:{' '}
                        {lastResult.recipients !== null ? lastResult.recipients : 'not reported'}
                      </span>
                      {lastResult.segmentUsed && <span>Segment: {lastResult.segmentUsed}</span>}
                    </div>
                    {resultErrorsText && (
                      <p className="mt-1.5 rounded-lg bg-black/30 px-2.5 py-2 font-mono text-[11px] text-rose-200 break-words">
                        Error: {resultErrorsText}
                      </p>
                    )}
                    {resultWarningsText && (
                      <p className="mt-1 rounded-lg bg-amber-500/10 px-2.5 py-1.5 font-mono text-[11px] text-amber-200 break-words">
                        Warning: {resultWarningsText}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setLastResult(null)}
                  aria-label="Dismiss result"
                  className="rounded-lg p-1 text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </form>

        {/* Live Android Mobile Push Preview */}
        <section className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#121216] p-6 xl:col-span-5">
          <div>
            <h3 className="font-display text-base font-semibold text-zinc-100">
              Live Android Push Preview
            </h3>
            <p className="mt-0.5 text-xs text-zinc-500">
              Channel:{' '}
              <span className="font-mono text-zinc-400">
                {androidChannelId.trim() || 'Default Android channel'}
              </span>
            </p>
          </div>

          <div className="my-6 flex flex-1 items-center justify-center">
            <div className="w-full max-w-sm rounded-3xl border border-white/[0.1] bg-[#09090B] p-4 shadow-2xl">
              <div className="mb-3 flex items-center justify-between px-1 text-[11px] font-mono text-zinc-500">
                <span>9:41</span>
                <span>5G · 100%</span>
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#17171D] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BrandMark className="h-4 w-4" />
                    <span className="text-[11px] font-medium text-zinc-400">HoneyBee · now</span>
                  </div>
                  <Bell className="h-3 w-3 text-amber-400" />
                </div>

                <p className="mt-2 text-sm font-semibold text-zinc-100 break-words">
                  {title.trim() || 'Notification title appears here'}
                </p>
                <p className="mt-1 text-xs text-zinc-400 leading-relaxed break-words">
                  {message.trim() ||
                    'Type a message in the composer to preview how your HoneyBee push renders on Android devices.'}
                </p>

                {imageUrl && (
                  <div className="mt-3 overflow-hidden rounded-xl border border-white/[0.08]">
                    <img
                      src={imageUrl}
                      alt="Push preview"
                      referrerPolicy="no-referrer"
                      className="h-36 w-full object-cover"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          <p className="text-xs text-zinc-500">
            Target:{' '}
            <span className="text-zinc-300">
              {targetType === 'all'
                ? 'Total Subscriptions (auto-fallback enabled)'
                : targetUid
                  ? userMap.get(targetUid)?.name || targetUid
                  : 'Select a user'}
            </span>
          </p>
        </section>
      </div>

      {/* History Log */}
      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
          <h3 className="font-display text-sm font-semibold text-zinc-100">
            Sent Notification History
          </h3>
          <span className="font-mono text-xs text-zinc-500 tabular-nums">
            {notifications.length} records
          </span>
        </div>

        {notifications.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-zinc-500">
            No push notifications have been dispatched from this panel yet.
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards (< 768px) */}
            <div className="divide-y divide-white/[0.06] md:hidden">
              {notifications.map((n) => (
                <div key={n.id} className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-zinc-100">{n.title}</p>
                      <p className="mt-0.5 text-xs text-zinc-400 line-clamp-2">{n.message}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void deleteNotificationLog(n.id)}
                      aria-label="Delete notification record"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-[#09090B] text-zinc-400 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-zinc-300">{n.targetLabel}</span>
                    {n.status === 'sent' ? (
                      <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-300">
                        Sent{n.recipients !== null ? ` · ${n.recipients}` : ''}
                      </span>
                    ) : (
                      <span className="rounded-md bg-rose-500/15 px-2 py-0.5 font-semibold text-rose-300">
                        Failed
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-500 tabular-nums">
                    {formatTimestamp(n.timestamp)}
                  </p>
                </div>
              ))}
            </div>

            {/* Desktop Table (>= 768px) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-white/[0.08] text-xs font-medium text-zinc-400">
                    <th className="px-5 py-3">Notification</th>
                    <th className="px-4 py-3">Audience</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Sent On</th>
                    <th className="px-5 py-3 text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-sm">
                  {notifications.map((n) => (
                    <tr key={n.id} className="hover:bg-white/[0.02]">
                      <td className="px-5 py-3 max-w-sm">
                        <p className="font-medium text-zinc-100 truncate">{n.title}</p>
                        <p className="text-xs text-zinc-400 truncate">{n.message}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-300">{n.targetLabel}</td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        {n.status === 'sent' ? (
                          <span className="text-emerald-400 font-medium">
                            Sent
                            {n.recipients !== null ? ` · ${n.recipients} recipients` : ''}
                          </span>
                        ) : (
                          <span className="text-rose-400 font-medium">Not Delivered</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-400 tabular-nums whitespace-nowrap">
                        {formatTimestamp(n.timestamp)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void deleteNotificationLog(n.id)}
                          aria-label="Delete notification record"
                          className="rounded-lg border border-white/[0.08] bg-zinc-900 p-1.5 text-zinc-400 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
