import React, { useEffect, useRef, useState } from 'react';
import { Bell, Info, Send, Trash2, Upload, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import { uploadImageToCloudinary } from '../../services/cloudinary';
import {
  fetchOneSignalStatus,
  sendOneSignalPush,
  type OneSignalStatus,
} from '../../services/onesignal';
import { formatTimestamp } from '../../utils/adapters';
import { BrandMark } from '../ui/BrandMark';

export function PushCenterModule() {
  const { token } = useAuth();
  const { users, userMap, notifications, deleteNotificationLog } = useFirebaseData();
  const { toast } = useToast();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [osStatus, setOsStatus] = useState<OneSignalStatus | null>(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [targetType, setTargetType] = useState<'all' | 'user'>('all');
  const [targetUid, setTargetUid] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!token) return;
    void fetchOneSignalStatus(token).then(setOsStatus).catch(() => {});
  }, [token]);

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
      toast('error', 'Image upload failed', err instanceof Error ? err.message : undefined);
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
    try {
      const res = await sendOneSignalPush({
        token,
        title: title.trim(),
        message: message.trim(),
        targetType,
        targetUid: targetType === 'user' ? targetUid : undefined,
        targetLabel,
        imageUrl: imageUrl || undefined,
      });
      toast(
        'success',
        'Push notification dispatched',
        res.recipients !== null
          ? `Delivered to ${res.recipients} recipient(s) · OneSignal ID ${res.oneSignalId || 'ok'}`
          : 'Sent via OneSignal and logged in /adminNotifications.'
      );
      setTitle('');
      setMessage('');
      setImageUrl('');
    } catch (err) {
      toast('error', 'Push delivery failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-100">
          OneSignal Push Notification Center
        </h2>
        <p className="mt-1 text-sm text-zinc-400">
          Compose broadcast or targeted 1-on-1 push notifications for Android channel{' '}
          <span className="font-mono text-zinc-300">honybee_messages_high</span>. All dispatches are
          logged to <span className="font-mono text-zinc-300">/adminNotifications</span>.
        </p>
      </div>

      {osStatus && !osStatus.configured && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3.5 text-xs text-amber-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p className="leading-relaxed">
            Configure <span className="font-mono font-semibold">ONESIGNAL_REST_API_KEY</span> in
            your server environment secrets to dispatch live pushes. The key stays strictly on the
            server and is never exposed in browser code.
          </p>
        </div>
      )}

      {/* Composer + Live Mobile Preview */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-stretch">
        <form
          onSubmit={handleSend}
          className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#121216] p-6 xl:col-span-7"
        >
          <div className="flex items-center justify-between">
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
                {uploading ? 'Uploading to Cloudinary...' : 'Upload Rich Image via Cloudinary'}
              </button>
            )}
          </div>

          <div className="flex items-center justify-end pt-2">
            <button
              type="submit"
              disabled={sending || uploading}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {sending ? 'Dispatching...' : 'Send Push Notification'}
            </button>
          </div>
        </form>

        {/* Live Android Mobile Push Preview */}
        <section className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#121216] p-6 xl:col-span-5">
          <div>
            <h3 className="font-display text-base font-semibold text-zinc-100">
              Live Android Push Preview
            </h3>
            <p className="mt-0.5 text-xs text-zinc-500">
              Channel: <span className="font-mono text-zinc-400">honybee_messages_high</span>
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
                ? 'Subscribed Users segment'
                : targetUid
                  ? userMap.get(targetUid)?.name || targetUid
                  : 'Select a user'}
            </span>
          </p>
        </section>
      </div>

      {/* History Log from /adminNotifications */}
      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
          <h3 className="font-display text-sm font-semibold text-zinc-100">
            Sent Notification History (/adminNotifications)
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
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left">
              <thead>
                <tr className="border-b border-white/[0.08] text-xs font-medium text-zinc-500">
                  <th className="px-5 py-3">Campaign</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Delivery</th>
                  <th className="px-4 py-3">Sent At</th>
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
                        <span className="text-rose-400 font-medium" title={n.error}>
                          Failed{n.error ? ` · ${n.error.slice(0, 32)}` : ''}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-zinc-500 tabular-nums whitespace-nowrap">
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
        )}
      </section>
    </div>
  );
}
