import React, { useEffect, useRef, useState } from 'react';
import {
  Ban,
  Bell,
  Bot,
  CheckCircle2,
  Code2,
  Coins,
  Copy,
  Minus,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import { uploadImageToCloudinary } from '../../services/cloudinary';
import { sendOneSignalPush } from '../../services/onesignal';
import type { NormalizedUser, RawJsonTarget } from '../../types/honybee';
import { formatNumber, formatTimestamp } from '../../utils/adapters';
import { ConfirmModal } from '../ui/ConfirmModal';
import { UserAvatar } from '../ui/UserAvatar';

interface UserDetailDrawerProps {
  user: NormalizedUser | null;
  onClose: () => void;
  onOpenRawJson: (target: RawJsonTarget) => void;
  onPreviewImage: (img: { url: string; caption?: string }) => void;
}

export function UserDetailDrawer({
  user,
  onClose,
  onOpenRawJson,
  onPreviewImage,
}: UserDetailDrawerProps) {
  const { token } = useAuth();
  const { updateUserProfile, adjustUserCoins, setUserBanState, deleteUser } = useFirebaseData();
  const { toast } = useToast();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [isVerified, setIsVerified] = useState(false);
  const [isAiBot, setIsAiBot] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [coinAmount, setCoinAmount] = useState('');
  const [coinReason, setCoinReason] = useState('');
  const [coinBusy, setCoinBusy] = useState(false);
  const [pendingDeduct, setPendingDeduct] = useState<{ amount: number; reason: string } | null>(
    null
  );

  const [banReason, setBanReason] = useState('');
  const [confirmBan, setConfirmBan] = useState(false);
  const [banBusy, setBanBusy] = useState(false);

  const [pushTitle, setPushTitle] = useState('');
  const [pushBody, setPushBody] = useState('');
  const [sendingPush, setSendingPush] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name === 'Unnamed User' ? '' : user.name);
    setBio(user.bio);
    setAge(user.age ? String(user.age) : '');
    setGender(user.gender);
    setReferralCode(user.referralCode);
    setIsVerified(user.isVerified);
    setIsAiBot(user.isAiBot);
    setBanReason(user.banReason);
    setCoinAmount('');
    setCoinReason('');
    setPushTitle('');
    setPushBody('');
  }, [user]);

  if (!user) return null;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const trimmedName = name.trim() || 'Unnamed User';
      const parsedAge = age.trim() ? Number(age.trim()) : null;
      const patch: Record<string, unknown> = {
        [user.nameKey]: trimmedName,
        name: trimmedName,
        bio: bio.trim(),
        gender: gender.trim(),
        referralCode: referralCode.trim(),
        isVerified,
        verified: isVerified,
        isAiBot,
      };
      if (parsedAge !== null && Number.isFinite(parsedAge) && parsedAge > 0 && parsedAge < 120) {
        patch.age = Math.round(parsedAge);
      }
      await updateUserProfile(user.uid, patch);
      toast('success', 'User profile updated', `Saved changes for ${trimmedName}`);
    } catch (err) {
      toast('error', 'Profile update failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const result = await uploadImageToCloudinary(file);
      await updateUserProfile(user.uid, {
        [user.avatarKey]: result.secureUrl,
        photoUrl: result.secureUrl,
      });
      toast('success', 'Profile photo updated', 'Uploaded via Cloudinary and saved to Firebase.');
    } catch (err) {
      toast('error', 'Avatar upload failed', err instanceof Error ? err.message : undefined);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const executeCoinDelta = async (delta: number, reason: string) => {
    setCoinBusy(true);
    try {
      await adjustUserCoins({ user, delta, reason });
      toast(
        'success',
        delta > 0 ? 'Coins credited' : 'Coins deducted',
        `${delta > 0 ? '+' : ''}${formatNumber(delta)} coins logged in /transactions.`
      );
      setCoinAmount('');
      setCoinReason('');
      setPendingDeduct(null);
    } catch (err) {
      toast('error', 'Coin update failed', err instanceof Error ? err.message : undefined);
    } finally {
      setCoinBusy(false);
    }
  };

  const handleCoinAction = (direction: 'add' | 'deduct') => {
    const numeric = Number(coinAmount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      toast('error', 'Enter a valid positive coin amount');
      return;
    }
    const reason =
      coinReason.trim() || (direction === 'add' ? 'Admin coin credit' : 'Admin coin deduction');
    if (direction === 'deduct') {
      setPendingDeduct({ amount: Math.round(numeric), reason });
    } else {
      void executeCoinDelta(Math.round(numeric), reason);
    }
  };

  const handleToggleBanConfirmed = async () => {
    setBanBusy(true);
    try {
      const nextBan = !user.isBanned;
      await setUserBanState(user.uid, nextBan, banReason);
      toast(
        'success',
        nextBan ? 'User banned' : 'User unbanned',
        `${user.name} has been ${nextBan ? 'restricted' : 'restored'}.`
      );
      setConfirmBan(false);
    } catch (err) {
      toast('error', 'Failed to update ban status', err instanceof Error ? err.message : undefined);
    } finally {
      setBanBusy(false);
    }
  };

  const handleDirectPush = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    if (!pushTitle.trim() || !pushBody.trim()) {
      toast('error', 'Title and message are required');
      return;
    }
    setSendingPush(true);
    try {
      const res = await sendOneSignalPush({
        token,
        title: pushTitle.trim(),
        message: pushBody.trim(),
        targetType: 'user',
        targetUid: user.uid,
        targetLabel: `${user.name} (${user.uid})`,
      });
      toast(
        'success',
        'Direct push dispatched',
        res.recipients !== null
          ? `Delivered to ${res.recipients} device(s).`
          : 'Notification sent and logged in /adminNotifications.'
      );
      setPushTitle('');
      setPushBody('');
    } catch (err) {
      toast('error', 'Push failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSendingPush(false);
    }
  };

  const handleDeleteUser = async () => {
    setDeleting(true);
    try {
      await deleteUser(user.uid);
      toast('success', 'User deleted', `Removed /users/${user.uid}`);
      setConfirmDelete(false);
      onClose();
    } catch (err) {
      toast('error', 'Delete failed', err instanceof Error ? err.message : undefined);
    } finally {
      setDeleting(false);
    }
  };

  const copyUid = async () => {
    try {
      await navigator.clipboard.writeText(user.uid);
      toast('info', 'UID copied', user.uid);
    } catch {
      toast('error', 'Failed to copy UID');
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[75] flex justify-end bg-black/70 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-label={`User details for ${user.name}`}
      >
        <div className="flex h-full w-full max-w-xl flex-col border-l border-white/[0.08] bg-[#0D0D11] shadow-2xl">
          {/* Header */}
          <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] px-6 py-4">
            <div className="flex items-center gap-3 min-w-0">
              <UserAvatar
                src={user.avatar}
                name={user.name}
                size="lg"
                onClick={
                  user.avatar
                    ? () => onPreviewImage({ url: user.avatar, caption: user.name })
                    : undefined
                }
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate font-display text-base font-semibold text-zinc-100">
                    {user.name}
                  </h3>
                  {user.isVerified && (
                    <ShieldCheck className="h-4 w-4 shrink-0 text-amber-400" aria-label="Verified" />
                  )}
                  {user.isAiBot && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-purple-500/35 bg-purple-500/15 px-2 py-0.5 text-[11px] font-medium text-purple-300">
                      <Bot className="h-3 w-3" />
                      AI Companion
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-2 text-xs text-zinc-500">
                  <button
                    type="button"
                    onClick={() => void copyUid()}
                    className="inline-flex items-center gap-1 font-mono text-zinc-400 hover:text-amber-400"
                  >
                    <span className="truncate max-w-[160px]">{user.uid}</span>
                    <Copy className="h-3 w-3 shrink-0" />
                  </button>
                  <span aria-hidden="true">·</span>
                  <span className={user.isOnline ? 'text-emerald-400' : 'text-zinc-500'}>
                    {user.isOnline ? 'Online' : 'Offline'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onOpenRawJson({
                    title: `User: ${user.name}`,
                    path: `users/${user.uid}`,
                    data: user.raw,
                  })
                }
                title="View / Edit Raw JSON"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:text-amber-400 transition-colors whitespace-nowrap"
              >
                <Code2 className="h-3.5 w-3.5" />
                JSON
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close user drawer"
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
            {/* Avatar Upload + Meta */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-5">
              <div className="text-xs text-zinc-400 space-y-1">
                {user.email && <p>Email: {user.email}</p>}
                {user.phone && <p>Phone: {user.phone}</p>}
                <p>Joined: {formatTimestamp(user.createdAt)}</p>
                {user.oneSignalSubId && (
                  <p className="font-mono text-[11px] text-zinc-500">
                    OneSignal ID: {user.oneSignalSubId}
                  </p>
                )}
              </div>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#121216] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-amber-500/40 hover:text-amber-300 transition-colors disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingPhoto ? 'Uploading...' : 'Replace Avatar'}
                </button>
              </div>
            </div>

            {/* Instant Add / Deduct Coins Widget */}
            <section className="space-y-3 border-b border-white/[0.06] pb-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Coins className="h-4 w-4 text-amber-400" />
                  <h4 className="font-display text-sm font-semibold text-zinc-100">
                    Wallet Coins Balance
                  </h4>
                </div>
                <span className="font-mono text-lg font-semibold text-amber-400 tabular-nums">
                  {formatNumber(user.coins)} coins
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={coinAmount}
                  onChange={(e) => setCoinAmount(e.target.value)}
                  placeholder="Amount (e.g. 100)"
                  className="rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none tabular-nums"
                />
                <input
                  type="text"
                  value={coinReason}
                  onChange={(e) => setCoinReason(e.target.value)}
                  placeholder="Reason (logged in /transactions)"
                  className="rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={coinBusy}
                  onClick={() => handleCoinAction('add')}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Coins
                </button>
                <button
                  type="button"
                  disabled={coinBusy}
                  onClick={() => handleCoinAction('deduct')}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 transition-colors disabled:opacity-50"
                >
                  <Minus className="h-3.5 w-3.5" />
                  Deduct Coins
                </button>
              </div>
            </section>

            {/* Profile Details Form */}
            <form onSubmit={handleSaveProfile} className="space-y-4 border-b border-white/[0.06] pb-6">
              <h4 className="font-display text-sm font-semibold text-zinc-100">
                Profile Information
              </h4>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Display Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2 text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Referral Code</label>
                  <input
                    type="text"
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value)}
                    className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2 font-mono text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Age</label>
                  <input
                    type="number"
                    min={13}
                    max={110}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2 text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none tabular-nums"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Gender</label>
                  <input
                    type="text"
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    placeholder="e.g. Male / Female / Other"
                    className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2 text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Bio</label>
                <textarea
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2 text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 text-sm text-zinc-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isVerified}
                      onChange={(e) => setIsVerified(e.target.checked)}
                      className="h-4 w-4 rounded border-white/20 bg-[#09090B] accent-amber-500"
                    />
                    Verified
                  </label>
                  <label className="inline-flex items-center gap-2 text-sm text-purple-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isAiBot}
                      onChange={(e) => setIsAiBot(e.target.checked)}
                      className="h-4 w-4 rounded border-white/20 bg-[#09090B] accent-purple-500"
                    />
                    AI Companion Bot
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingProfile ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </form>

            {/* Direct 1-on-1 Push Notification */}
            <form onSubmit={handleDirectPush} className="space-y-3 border-b border-white/[0.06] pb-6">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-amber-400" />
                <h4 className="font-display text-sm font-semibold text-zinc-100">
                  Direct Push Notification
                </h4>
              </div>
              <input
                type="text"
                value={pushTitle}
                onChange={(e) => setPushTitle(e.target.value)}
                placeholder="Notification title"
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
              />
              <textarea
                rows={2}
                value={pushBody}
                onChange={(e) => setPushBody(e.target.value)}
                placeholder={`Write a direct message to ${user.name}...`}
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={sendingPush}
                  className="inline-flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/12 px-4 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 transition-colors disabled:opacity-50"
                >
                  <Bell className="h-3.5 w-3.5" />
                  {sendingPush ? 'Sending...' : 'Send Direct Push'}
                </button>
              </div>
            </form>

            {/* Ban / Unban & Danger Zone */}
            <section className="space-y-4 pb-4">
              <h4 className="font-display text-sm font-semibold text-zinc-100">
                Moderation &amp; Account Controls
              </h4>
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Ban Reason</label>
                <input
                  type="text"
                  value={banReason}
                  onChange={(e) => setBanReason(e.target.value)}
                  placeholder="Optional reason saved to banReason"
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmBan(true)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                    user.isBanned
                      ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                      : 'border border-rose-500/35 bg-rose-500/12 text-rose-300 hover:bg-rose-500/20'
                  }`}
                >
                  {user.isBanned ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Unban User
                    </>
                  ) : (
                    <>
                      <Ban className="h-3.5 w-3.5" />
                      Ban / Block User
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-rose-500/25 bg-transparent px-4 py-2 text-xs font-medium text-rose-400 hover:bg-rose-500/10 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete User Node
                </button>
              </div>
            </section>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(pendingDeduct)}
        title="Confirm Coin Deduction"
        description={
          pendingDeduct
            ? `Deduct ${formatNumber(pendingDeduct.amount)} coins from ${user.name}? Current balance: ${formatNumber(user.coins)} coins. An audit log will be added to /transactions.`
            : ''
        }
        confirmLabel="Deduct Coins"
        tone="danger"
        busy={coinBusy}
        onConfirm={() => {
          if (pendingDeduct) {
            void executeCoinDelta(-pendingDeduct.amount, pendingDeduct.reason);
          }
        }}
        onCancel={() => setPendingDeduct(null)}
      />

      <ConfirmModal
        open={confirmBan}
        title={user.isBanned ? `Unban ${user.name}?` : `Ban ${user.name}?`}
        description={
          user.isBanned
            ? 'This restores the user’s access by setting isBanned: false in Firebase.'
            : `This blocks the user by setting isBanned: true with reason "${banReason.trim() || 'Violated community guidelines'}".`
        }
        confirmLabel={user.isBanned ? 'Unban User' : 'Confirm Ban'}
        tone={user.isBanned ? 'amber' : 'danger'}
        busy={banBusy}
        onConfirm={() => void handleToggleBanConfirmed()}
        onCancel={() => setConfirmBan(false)}
      />

      <ConfirmModal
        open={confirmDelete}
        title={`Delete ${user.name}?`}
        description={`This permanently removes /users/${user.uid} from Firebase Realtime Database. This action cannot be undone.`}
        confirmLabel="Delete Permanently"
        tone="danger"
        busy={deleting}
        onConfirm={() => void handleDeleteUser()}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
