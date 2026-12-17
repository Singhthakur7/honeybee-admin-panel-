import React, { useEffect, useState } from 'react';
import { BadgeCheck, Bot, Crown, ExternalLink, Save, X } from 'lucide-react';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import type { NormalizedUser } from '../../types/honybee';
import { toSafeErrorMessage } from '../../utils/apiError';
import { UserAvatar } from '../ui/UserAvatar';

export type StandardizedUserStatus = 'active' | 'muted' | 'inactive' | 'banned' | 'deleted';

export function getUserRawString(raw: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const val = raw[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
    if (typeof val === 'number' && Number.isFinite(val)) {
      return String(val);
    }
  }
  return '';
}

export function getUserPhone(user: NormalizedUser): string {
  if (user.phone && user.phone.trim()) return user.phone.trim();
  return getUserRawString(user.raw, [
    'phone',
    'mobile',
    'phoneNumber',
    'contactNumber',
    'mobileNumber',
    'contact',
  ]);
}

export function getUserEmail(user: NormalizedUser): string {
  if (user.email && user.email.trim()) return user.email.trim();
  return getUserRawString(user.raw, ['email', 'emailAddress', 'userEmail']);
}

export function getUserGreenTick(user: NormalizedUser): boolean {
  return Boolean(
    user.isVerified ||
      user.isVerifiedHost ||
      user.raw.verified ||
      user.raw.verifiedHost ||
      user.raw.greenTick
  );
}

export function getUserAiCompanion(user: NormalizedUser): boolean {
  return Boolean(
    user.isAiBot ||
      user.raw.isAiCompanion ||
      user.aiAvatarEnabled ||
      user.aiAvatarMode === 'auto'
  );
}

export function getUserStatus(user: NormalizedUser): StandardizedUserStatus {
  const rawStatus =
    typeof user.raw.accountStatus === 'string'
      ? user.raw.accountStatus.trim().toLowerCase()
      : typeof user.raw.status === 'string'
        ? user.raw.status.trim().toLowerCase()
        : '';
  if (user.isDeleted || user.raw.isDeleted === true || rawStatus === 'deleted') {
    return 'deleted';
  }
  if (user.isBanned || rawStatus === 'banned' || rawStatus === 'blocked') {
    return 'banned';
  }
  if (user.isMuted || user.raw.isMuted === true || rawStatus === 'muted') {
    return 'muted';
  }
  if (user.raw.isActive === false || rawStatus === 'inactive' || rawStatus === 'suspended') {
    return 'inactive';
  }
  return 'active';
}

interface QuickEditUserModalProps {
  user: NormalizedUser | null;
  onClose: () => void;
  onOpenFullDrawer: (uid: string) => void;
  onSavedOptimistic?: (
    uid: string,
    patch: {
      status: StandardizedUserStatus;
      isHost: boolean;
      isVerified: boolean;
      isAiCompanion: boolean;
    }
  ) => void;
}

export function QuickEditUserModal({
  user,
  onClose,
  onOpenFullDrawer,
  onSavedOptimistic,
}: QuickEditUserModalProps) {
  const { updateUserProfile, adjustUserCoins } = useFirebaseData();
  const { toast } = useToast();

  const [name, setName] = useState('');
  const [nickname, setNickname] = useState('');
  const [city, setCity] = useState('');
  const [role, setRole] = useState<'user' | 'host'>('user');
  const [greenTick, setGreenTick] = useState(false);
  const [aiCompanion, setAiCompanion] = useState(false);
  const [coinsInput, setCoinsInput] = useState('0');
  const [earnedCoinsInput, setEarnedCoinsInput] = useState('0');
  const [incomeInrInput, setIncomeInrInput] = useState('0');
  const [status, setStatus] = useState<StandardizedUserStatus>('active');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name === 'Unnamed User' ? '' : user.name);
    setNickname(getUserRawString(user.raw, ['nickname', 'nickName', 'username', 'handle']));
    setCity(getUserRawString(user.raw, ['city', 'location', 'town', 'state']));
    setRole(user.isHost || user.isVerifiedHost ? 'host' : 'user');
    setGreenTick(getUserGreenTick(user));
    setAiCompanion(getUserAiCompanion(user));
    setCoinsInput(String(Math.round(user.coins || 0)));
    setEarnedCoinsInput(String(Math.round(user.hostEarnedCoins || 0)));
    setIncomeInrInput(String(Math.round(user.hostWalletInr || user.referralEarnedInr || 0)));
    setStatus(getUserStatus(user));
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [user, saving, onClose]);

  if (!user) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim() || 'Unnamed User';
    const nextCoins = Math.max(0, Math.round(Number(coinsInput) || 0));
    const nextEarnedCoins = Math.max(0, Math.round(Number(earnedCoinsInput) || 0));
    const nextIncomeInr = Math.max(0, Math.round(Number(incomeInrInput) || 0));
    const nextIsHost = role === 'host';
    const isBanned = status === 'banned';
    const isMuted = status === 'muted';
    const isDeleted = status === 'deleted';
    const isActive = status === 'active' || status === 'muted';

    setSaving(true);
    try {
      const coinDelta = nextCoins - Math.round(user.coins || 0);
      if (coinDelta !== 0) {
        await adjustUserCoins({
          user,
          delta: coinDelta,
          reason: 'Admin quick edit balance update',
        });
      }

      const patch: Record<string, unknown> = {
        [user.nameKey]: trimmedName,
        name: trimmedName,
        nickname: nickname.trim(),
        city: city.trim(),
        role: nextIsHost ? 'host' : 'user',
        isHost: nextIsHost,
        isVerified: greenTick,
        verified: greenTick,
        isVerifiedHost: greenTick,
        verifiedHost: greenTick,
        greenTick,
        isAiCompanion: aiCompanion,
        aiAvatarEnabled: aiCompanion,
        aiAvatarMode: aiCompanion ? 'auto' : 'manual',
        hostEarnedCoins: nextEarnedCoins,
        hostWalletInr: nextIncomeInr,
        isBanned,
        banned: isBanned,
        isMuted,
        muted: isMuted,
        isDeleted,
        deleted: isDeleted,
        accountStatus: status,
        status,
        isActive,
        bannedAt: isBanned ? (user.raw.bannedAt ?? Date.now()) : null,
        mutedAt: isMuted ? (user.raw.mutedAt ?? Date.now()) : null,
        deletedAt: isDeleted ? (user.raw.deletedAt ?? Date.now()) : null,
        banReason: isBanned ? user.banReason || 'Restricted by admin' : '',
      };

      onSavedOptimistic?.(user.uid, {
        status,
        isHost: nextIsHost,
        isVerified: greenTick,
        isAiCompanion: aiCompanion,
      });

      await updateUserProfile(user.uid, patch);
      toast('success', 'User updated', `Saved changes for ${trimmedName}.`);
      onClose();
    } catch (err) {
      toast('error', 'Failed to save user changes', toSafeErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Quick edit ${user.name}`}
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        className="w-full max-w-xl max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-white/[0.1] bg-[#10131C] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-white/[0.08] bg-[#10131C]/95 px-5 py-4 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <UserAvatar src={user.avatar} name={user.name} size="md" />
            <div className="min-w-0">
              <h3 className="truncate font-display text-base font-semibold text-zinc-100">
                Quick Edit User
              </h3>
              <p className="truncate font-mono text-[11px] text-zinc-400">
                ID: {user.uid}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFullDrawer(user.uid);
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-amber-500/40 hover:text-amber-300 transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Full Profile</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              aria-label="Close edit modal"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="space-y-4 p-5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter full name"
                className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#090B10] px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Nickname</label>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Optional display nickname"
                className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#090B10] px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Mumbai, Delhi"
                className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#090B10] px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Role</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as 'user' | 'host')}
                className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#090B10] px-3.5 py-2 text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none"
              >
                <option value="user">User</option>
                <option value="host">Host</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Coins Balance
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={coinsInput}
                onChange={(e) => setCoinsInput(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#090B10] px-3.5 py-2 font-mono text-sm font-semibold text-amber-300 tabular-nums focus:border-amber-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Account Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as StandardizedUserStatus)}
                className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#090B10] px-3.5 py-2 text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none"
              >
                <option value="active">Active (Visible in App)</option>
                <option value="muted">Muted (Chat / Voice Restricted)</option>
                <option value="inactive">Inactive (Hidden in App)</option>
                <option value="banned">Banned (Blocked &amp; Hidden)</option>
                <option value="deleted">Deleted (Account Removed)</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Host Earnings (Coins)
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={earnedCoinsInput}
                onChange={(e) => setEarnedCoinsInput(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#090B10] px-3.5 py-2 font-mono text-sm text-emerald-300 tabular-nums focus:border-amber-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Income / Wallet (₹ INR)
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={incomeInrInput}
                onChange={(e) => setIncomeInrInput(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#090B10] px-3.5 py-2 font-mono text-sm text-emerald-300 tabular-nums focus:border-amber-500/60 focus:outline-none"
              />
            </div>
          </div>

          {/* Role, Green Tick & AI Companion Quick Switches */}
          <div className="space-y-2.5 rounded-2xl border border-white/[0.08] bg-[#090B10] p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Account Privileges &amp; Services
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => setRole((r) => (r === 'host' ? 'user' : 'host'))}
                className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                  role === 'host'
                    ? 'border-amber-500/45 bg-amber-500/15 text-amber-200'
                    : 'border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Crown className="h-3.5 w-3.5" />
                  Host
                </span>
                <span className="font-mono text-[10px] uppercase">
                  {role === 'host' ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setGreenTick((v) => !v)}
                className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                  greenTick
                    ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-200'
                    : 'border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <BadgeCheck className="h-3.5 w-3.5" />
                  Green Tick
                </span>
                <span className="font-mono text-[10px] uppercase">
                  {greenTick ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setAiCompanion((v) => !v)}
                className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                  aiCompanion
                    ? 'border-purple-500/45 bg-purple-500/15 text-purple-200'
                    : 'border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Bot className="h-3.5 w-3.5" />
                  AI Companion
                </span>
                <span className="font-mono text-[10px] uppercase">
                  {aiCompanion ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2.5 border-t border-white/[0.08] pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="min-h-[44px] sm:min-h-[40px] rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-white/[0.08] transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[44px] sm:min-h-[40px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
