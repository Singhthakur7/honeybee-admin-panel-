import React, { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  Ban,
  Bell,
  Bot,
  CheckCircle2,
  Coins,
  Copy,
  Crown,
  Images,
  Minus,
  Plus,
  Save,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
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
  onPreviewImage,
}: UserDetailDrawerProps) {
  const { token } = useAuth();
  const {
    updateUserProfile,
    adjustUserCoins,
    setUserBanState,
    setUserMuteState,
    deleteUser,
    restoreDeletedUser,
    toggleAiPersonaFreeMode,
    personaGalleries,
    userRatings,
    addPersonaPhoto,
    deletePersonaPhoto,
  } = useFirebaseData();
  const { toast } = useToast();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const personaFileRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [isVerified, setIsVerified] = useState(false);
  const [isAiBot, setIsAiBot] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingPersonaPhotos, setUploadingPersonaPhotos] = useState(false);
  const [personaCaption, setPersonaCaption] = useState('');

  const [coinAmount, setCoinAmount] = useState('');
  const [coinReason, setCoinReason] = useState('');
  const [coinBusy, setCoinBusy] = useState(false);
  const [pendingDeduct, setPendingDeduct] = useState<{ amount: number; reason: string } | null>(
    null
  );

  const [banReason, setBanReason] = useState('');
  const [confirmBan, setConfirmBan] = useState(false);
  const [banBusy, setBanBusy] = useState(false);
  const [confirmMute, setConfirmMute] = useState(false);
  const [muteBusy, setMuteBusy] = useState(false);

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
      toast('success', 'Profile photo updated', 'Photo uploaded and synced to the app.');
    } catch (err) {
      toast('error', 'Avatar upload failed', err instanceof Error ? err.message : undefined);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const personaPhotos = personaGalleries[user.uid] ?? [];

  const handlePersonaPhotosUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setUploadingPersonaPhotos(true);
    let uploadedCount = 0;
    try {
      for (const file of files.slice(0, 10)) {
        const res = await uploadImageToCloudinary(file);
        await addPersonaPhoto(user.uid, res.secureUrl, personaCaption.trim());
        uploadedCount += 1;
      }
      setPersonaCaption('');
      toast(
        'success',
        `Uploaded ${uploadedCount} persona photo${uploadedCount > 1 ? 's' : ''}`,
        `Saved to ${user.name}'s photo gallery`
      );
    } catch (err) {
      toast('error', 'Persona photo upload failed', err instanceof Error ? err.message : undefined);
    } finally {
      setUploadingPersonaPhotos(false);
    }
  };

  const handleDeletePersonaPhoto = async (photoId: string) => {
    try {
      await deletePersonaPhoto(user.uid, photoId);
      toast('info', 'Removed photo from persona gallery');
    } catch (err) {
      toast('error', 'Remove failed', err instanceof Error ? err.message : undefined);
    }
  };

  const executeCoinDelta = async (delta: number, reason: string) => {
    setCoinBusy(true);
    try {
      await adjustUserCoins({ user, delta, reason });
      toast(
        'success',
        delta > 0 ? 'Coins credited' : 'Coins deducted',
        `${delta > 0 ? '+' : ''}${formatNumber(delta)} coins recorded in wallet history.`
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

  const handleToggleMuteConfirmed = async () => {
    setMuteBusy(true);
    try {
      const nextMute = !user.isMuted;
      await setUserMuteState(user.uid, nextMute, banReason || 'Muted by Admin');
      toast(
        'success',
        nextMute ? 'User muted in real time' : 'User unmuted',
        `${user.name} is now ${nextMute ? 'muted across the HoneyBee app' : 'able to speak and message again'}.`
      );
      setConfirmMute(false);
    } catch (err) {
      toast('error', 'Failed to update mute status', err instanceof Error ? err.message : undefined);
    } finally {
      setMuteBusy(false);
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
      if (!res.ok) {
        toast('error', 'Direct push failed', res.errorMessage || 'Push notification service rejected the alert.');
      } else {
        toast(
          'success',
          'Direct push dispatched',
          res.recipients !== null
            ? `Delivered to ${res.recipients} device(s).`
            : `Notification sent · ID ${res.notificationId || 'ok'}`
        );
        setPushTitle('');
        setPushBody('');
      }
    } catch (err) {
      toast('error', 'Push failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSendingPush(false);
    }
  };

  const handleDeleteUser = async () => {
    setDeleting(true);
    try {
      if (user.isDeleted) {
        await restoreDeletedUser(user.uid);
        toast('success', 'User restored', `${user.name} is active again.`);
      } else {
        await deleteUser(user.uid);
        toast('success', 'User marked Deleted', `Synced deletion flags to ${user.name}'s account.`);
      }
      setConfirmDelete(false);
    } catch (err) {
      toast('error', 'Action failed', err instanceof Error ? err.message : undefined);
    } finally {
      setDeleting(false);
    }
  };

  const copyUid = async () => {
    try {
      await navigator.clipboard.writeText(user.uid);
      toast('info', 'Account ID copied', user.uid);
    } catch {
      toast('error', 'Failed to copy Account ID');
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
        <div className="flex h-[100dvh] w-full max-w-xl flex-col border-l border-white/[0.08] bg-[#0D0D11] shadow-2xl">
          {/* Header */}
          <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 sm:px-6 py-4">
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
                    <span className="truncate max-w-[140px] sm:max-w-[180px]">{user.uid}</span>
                    <Copy className="h-3 w-3 shrink-0" />
                  </button>
                  <span aria-hidden="true">·</span>
                  <span className={user.isOnline ? 'text-emerald-400' : 'text-zinc-500'}>
                    {user.isOnline ? 'Online' : 'Offline'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onClose}
                aria-label="Close user drawer"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 space-y-6 overflow-y-auto px-4 sm:px-6 py-5 pb-10">
            {/* Avatar Upload + Meta */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-5">
              <div className="text-xs text-zinc-400 space-y-1">
                {user.email && (
                  <p>
                    Email: {user.email}{' '}
                    <span
                      className={`ml-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        user.emailVerified
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      {user.emailVerified ? 'Email Verified' : 'Unverified'}
                    </span>
                  </p>
                )}
                {user.phone && <p>Phone: {user.phone}</p>}
                <p>Joined: {formatTimestamp(user.createdAt)}</p>
                <p className="font-mono text-[11px] text-zinc-400">
                  Tier: <strong className="text-amber-300">{user.hostTier || 'None'}</strong> ·
                  Rating:{' '}
                  <strong className="text-amber-400">
                    ★ {user.starRating.toFixed(1)} ({user.ratingCount})
                  </strong>
                </p>
                {user.oneSignalSubId && (
                  <p className="font-mono text-[11px] text-zinc-500">
                    Push Device ID: {user.oneSignalSubId}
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

            {/* Live Financial & Income Breakdown Grid */}
            <section className="space-y-2.5 border-b border-white/[0.06] pb-5">
              <div>
                <h4 className="font-display text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Income &amp; Wallet Summary
                </h4>
                <p className="text-[11px] text-zinc-500">
                  Complete breakdown of this person&apos;s coin balance, direct host earnings, referral income, and daily salary balance.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <div className="rounded-xl border border-white/[0.07] bg-[#121216] p-3">
                  <p className="text-[11px] text-zinc-400">Coin Wallet Balance</p>
                  <p className="mt-1 font-mono text-sm font-bold text-amber-400 tabular-nums">
                    {formatNumber(user.coins)} Coins
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-[#121216] p-3">
                  <p className="text-[11px] text-zinc-400">Direct Host Income</p>
                  <p className="mt-1 font-mono text-sm font-bold text-emerald-400 tabular-nums">
                    {formatNumber(user.hostEarnedCoins)} Coins
                  </p>
                  {user.hostWalletInr > 0 && (
                    <p className="text-[10px] font-mono text-emerald-300">
                      Wallet: ₹{formatNumber(user.hostWalletInr)}
                    </p>
                  )}
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-[#121216] p-3">
                  <p className="text-[11px] text-zinc-400">Level &amp; Referral Income</p>
                  <p className="mt-1 font-mono text-sm font-bold text-emerald-400 tabular-nums">
                    ₹{formatNumber(user.referralEarnedInr)}
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-[#121216] p-3">
                  <p className="text-[11px] text-zinc-400">Total Lifetime Host Coins</p>
                  <p className="mt-1 font-mono text-sm font-bold text-zinc-200 tabular-nums">
                    {formatNumber(user.hostTotalEarnedCoins)} Coins
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-[#121216] p-3">
                  <p className="text-[11px] text-zinc-400">Daily Duty Salary Balance</p>
                  <p
                    className={`mt-1 font-mono text-sm font-bold tabular-nums ${
                      user.salaryBalanceInr < 0 ? 'text-rose-400' : 'text-emerald-300'
                    }`}
                  >
                    {user.salaryBalanceInr < 0
                      ? `-₹${formatNumber(Math.abs(user.salaryBalanceInr))}`
                      : `₹${formatNumber(user.salaryBalanceInr)}`}
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-[#121216] p-3">
                  <p className="text-[11px] text-zinc-400">Today&apos;s Active Duty</p>
                  <p className="mt-1 font-mono text-sm font-bold text-amber-300 tabular-nums">
                    {user.todayActiveMinutes || 0} mins (L{user.salaryLevel || 1})
                  </p>
                </div>
              </div>
            </section>

            {/* Quick Host & AI Avatar Controls */}
            <section className="space-y-2.5 border-b border-white/[0.06] pb-5">
              <div>
                <h4 className="font-display text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Quick Host &amp; AI Privileges
                </h4>
                <p className="text-[11px] text-zinc-500">
                  One-click switches to turn this account into a Host, grant the Verified Green Tick badge, or enable automatic AI replies when offline.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void updateUserProfile(user.uid, {
                      isHost: !user.isHost,
                      role: !user.isHost ? 'host' : 'user',
                    }).then(() =>
                      toast(
                        'success',
                        !user.isHost
                          ? `${user.name} is now a Host`
                          : `Host privileges turned off for ${user.name}`
                      )
                    )
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                    user.isHost
                      ? 'bg-amber-500 text-zinc-950'
                      : 'border border-white/[0.08] bg-[#121216] text-zinc-300 hover:text-zinc-100'
                  }`}
                >
                  <Crown className="h-3.5 w-3.5" />
                  {user.isHost ? 'Host Account: ON' : 'Host Account: OFF'}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void updateUserProfile(user.uid, {
                      isVerifiedHost: !user.isVerifiedHost,
                      verifiedHost: !user.isVerifiedHost,
                    }).then(() =>
                      toast(
                        'success',
                        `Verified Green Tick ${!user.isVerifiedHost ? 'enabled' : 'removed'} for ${user.name}`
                      )
                    )
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                    user.isVerifiedHost
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'border border-white/[0.08] bg-[#121216] text-zinc-300 hover:text-zinc-100'
                  }`}
                >
                  <BadgeCheck className="h-3.5 w-3.5" />
                  {user.isVerifiedHost ? 'Green Tick Badge: ON' : 'Green Tick Badge: OFF'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const nextMode = user.aiAvatarMode === 'auto' ? 'manual' : 'auto';
                    void updateUserProfile(user.uid, {
                      aiAvatarMode: nextMode,
                      aiAvatarEnabled: nextMode === 'auto',
                    }).then(() =>
                      toast(
                        'info',
                        `Offline AI Auto-Reply switched to ${nextMode.toUpperCase()} for ${user.name}`
                      )
                    );
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                    user.aiAvatarMode === 'auto'
                      ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                      : 'border border-white/[0.08] bg-[#121216] text-zinc-300 hover:text-zinc-100'
                  }`}
                >
                  <Bot className="h-3.5 w-3.5" />
                  Offline AI Auto-Reply: {user.aiAvatarMode === 'auto' ? 'AUTO ON' : 'MANUAL'}
                </button>

                {(user.isAiBot || isAiBot) && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextFree = !user.isFreeAI;
                      void toggleAiPersonaFreeMode(user.uid, nextFree).then(() =>
                        toast(
                          'success',
                          nextFree
                            ? 'Enabled Free AI (0 Coins) for this companion'
                            : 'Disabled Free AI (Standard Coin Deduction restored)'
                        )
                      );
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                      user.isFreeAI
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-white/[0.06] text-zinc-300 hover:text-zinc-100'
                    }`}
                  >
                    <Bot className="h-3.5 w-3.5" />
                    {user.isFreeAI ? 'FREE • 0 Coins (Active)' : 'Free AI (0 Coins): OFF'}
                  </button>
                )}
              </div>
            </section>

            {/* Instant Add / Deduct Coins Widget */}
            <section className="space-y-3 border-b border-white/[0.06] pb-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Coins className="h-4 w-4 text-amber-400" />
                  <div>
                    <h4 className="font-display text-sm font-semibold text-zinc-100">
                      Add or Deduct Coins Instantly
                    </h4>
                    <p className="text-[11px] text-zinc-500">
                      Updates this user&apos;s coin wallet immediately in the app and logs the reason in Wallet History.
                    </p>
                  </div>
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
                  placeholder="Coin amount (e.g. 100)"
                  className="rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none tabular-nums"
                />
                <input
                  type="text"
                  value={coinReason}
                  onChange={(e) => setCoinReason(e.target.value)}
                  placeholder="Note / reason (e.g. bonus or refund)"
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

            {/* AI Persona Photo Pool */}
            {(user.isAiBot || isAiBot) && (
              <section className="space-y-3.5 border-b border-white/[0.06] pb-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Images className="h-4 w-4 text-purple-400" />
                    <div>
                      <h4 className="font-display text-sm font-semibold text-zinc-100">
                        Persona Photo Pool
                      </h4>
                      <p className="text-[11px] text-zinc-500 font-mono">
                        {personaPhotos.length} / 10 photos in gallery
                      </p>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-zinc-400 leading-relaxed">
                  Upload 5–10 safe, realistic photos so this AI companion can send real chat photos
                  when users ask for a picture.
                </p>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={personaCaption}
                    onChange={(e) => setPersonaCaption(e.target.value)}
                    placeholder="Optional caption / mood tag (e.g. coffee selfie)"
                    className="flex-1 rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-purple-500/60 focus:outline-none"
                  />
                  <input
                    ref={personaFileRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handlePersonaPhotosUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingPersonaPhotos}
                    onClick={() => personaFileRef.current?.click()}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-purple-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-purple-500 transition-colors disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingPersonaPhotos ? 'Uploading...' : 'Upload Photos'}
                  </button>
                </div>

                {personaPhotos.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#09090B] px-4 py-6 text-center text-xs text-zinc-500">
                    No photos in this AI persona&apos;s pool yet. Upload 5–10 photos to enable live
                    AI photo replies.
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                    {personaPhotos.map((photo) => (
                      <div
                        key={photo.id}
                        className="group relative overflow-hidden rounded-xl border border-white/[0.08] bg-[#09090B]"
                      >
                        <img
                          src={photo.url}
                          alt={photo.caption || `${user.name} persona photo`}
                          referrerPolicy="no-referrer"
                          onClick={() =>
                            onPreviewImage({
                              url: photo.url,
                              caption: photo.caption || `${user.name} · Persona Photo`,
                            })
                          }
                          className="h-24 w-full object-cover cursor-pointer transition-transform group-hover:scale-105"
                        />
                        <button
                          type="button"
                          onClick={() => void handleDeletePersonaPhoto(photo.id)}
                          aria-label="Delete persona photo"
                          className="absolute right-1.5 top-1.5 rounded-md bg-black/70 p-1 text-zinc-200 hover:bg-rose-600 hover:text-white transition-colors"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                        {photo.caption && (
                          <div className="truncate bg-black/65 px-2 py-1 text-[10px] text-zinc-200">
                            {photo.caption}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Real Ratings & Reviews */}
            <section className="space-y-3 border-b border-white/[0.06] pb-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                  <h4 className="font-display text-sm font-semibold text-zinc-100">
                    User Ratings &amp; Reviews
                  </h4>
                </div>
                <span className="font-mono text-xs text-amber-400 tabular-nums">
                  {user.starRating.toFixed(1)} avg · {(userRatings[user.uid] ?? []).length} reviews
                </span>
              </div>

              {(userRatings[user.uid] ?? []).length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/[0.08] bg-[#09090B] px-4 py-4 text-center text-xs text-zinc-500">
                  No ratings or reviews submitted for this account yet.
                </div>
              ) : (
                <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                  {(userRatings[user.uid] ?? []).map((rev) => (
                    <div
                      key={rev.id}
                      className="rounded-xl border border-white/[0.06] bg-[#09090B] p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-zinc-200">{rev.reviewerName}</span>
                        <span className="font-mono text-amber-400">
                          {'★'.repeat(Math.round(rev.stars))} ({rev.stars.toFixed(1)})
                        </span>
                      </div>
                      {rev.comment && <p className="text-zinc-400">{rev.comment}</p>}
                      <p className="font-mono text-[10px] text-zinc-600">
                        {formatTimestamp(rev.timestamp)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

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
                  placeholder="Optional reason for restricting this account"
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmMute(true)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                    user.isMuted
                      ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                      : 'border border-amber-500/35 bg-amber-500/12 text-amber-300 hover:bg-amber-500/20'
                  }`}
                >
                  {user.isMuted ? (
                    <>
                      <Volume2 className="h-3.5 w-3.5" />
                      Unmute User
                    </>
                  ) : (
                    <>
                      <VolumeX className="h-3.5 w-3.5" />
                      Mute User
                    </>
                  )}
                </button>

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
                  {user.isDeleted ? 'Restore Deleted User' : 'Delete User Account'}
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
            ? `Deduct ${formatNumber(pendingDeduct.amount)} coins from ${user.name}? Current balance: ${formatNumber(user.coins)} coins. A record will be added to Wallet History.`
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
            ? 'This restores the user’s access to the HoneyBee app.'
            : `This blocks the user from accessing the app with reason "${banReason.trim() || 'Violated community guidelines'}".`
        }
        confirmLabel={user.isBanned ? 'Unban User' : 'Confirm Ban'}
        tone={user.isBanned ? 'amber' : 'danger'}
        busy={banBusy}
        onConfirm={() => void handleToggleBanConfirmed()}
        onCancel={() => setConfirmBan(false)}
      />

      <ConfirmModal
        open={confirmMute}
        title={user.isMuted ? `Unmute ${user.name}?` : `Mute ${user.name}?`}
        description={
          user.isMuted
            ? 'This immediately unmutes the user in the HoneyBee app.'
            : `This immediately mutes ${user.name} across chats, voice, and live rooms in the HoneyBee app.`
        }
        confirmLabel={user.isMuted ? 'Unmute User' : 'Confirm Mute'}
        tone="amber"
        busy={muteBusy}
        onConfirm={() => void handleToggleMuteConfirmed()}
        onCancel={() => setConfirmMute(false)}
      />

      <ConfirmModal
        open={confirmDelete}
        title={user.isDeleted ? `Restore ${user.name}?` : `Delete ${user.name}?`}
        description={
          user.isDeleted
            ? `This restores ${user.name}'s account back to Active status.`
            : `This marks ${user.name}'s account as Deleted in the shared database so the HoneyBee app logs them out and hides their profile immediately.`
        }
        confirmLabel={user.isDeleted ? 'Restore Account' : 'Confirm Delete'}
        tone={user.isDeleted ? 'amber' : 'danger'}
        busy={deleting}
        onConfirm={() => void handleDeleteUser()}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
