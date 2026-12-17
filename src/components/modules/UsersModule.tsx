import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  BadgeCheck,
  Ban,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crown,
  Download,
  Edit3,
  LayoutGrid,
  List,
  Mail,
  Phone,
  RotateCcw,
  Search,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import type { NormalizedUser, RawJsonTarget } from '../../types/honybee';
import { formatNumber, formatTimestamp } from '../../utils/adapters';
import { toSafeErrorMessage } from '../../utils/apiError';
import { ConfirmModal } from '../ui/ConfirmModal';
import { UserAvatar } from '../ui/UserAvatar';
import {
  getUserAiCompanion,
  getUserEmail,
  getUserGreenTick,
  getUserPhone,
  getUserRawString,
  getUserStatus,
  QuickEditUserModal,
  type StandardizedUserStatus,
} from './QuickEditUserModal';
import { UserDetailDrawer } from './UserDetailDrawer';

type UserFilter = 'all' | 'active' | 'muted' | 'hosts' | 'bannedInactive' | 'deleted';
type PageSizeOption = 25 | 50 | 100;
type UsersViewMode = 'list' | 'cards';

const USERS_VIEW_STORAGE_KEY = 'honeybee_admin_users_view_mode_v1';

interface OptimisticUserOverride {
  status?: StandardizedUserStatus;
  isHost?: boolean;
  isVerified?: boolean;
  isAiCompanion?: boolean;
}

interface ServicesPopoverState {
  uid: string;
  top: number;
  left: number;
}

interface UsersModuleProps {
  initialInspectUid?: string | null;
  onClearInspectUid?: () => void;
  onOpenRawJson: (target: RawJsonTarget) => void;
  onPreviewImage: (img: { url: string; caption?: string }) => void;
}

function readOptionalNumber(raw: Record<string, unknown>, keys: string[]): number {
  for (const key of keys) {
    const val = raw[key];
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string' && val.trim() !== '') {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return 0;
}

function csvEscape(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function UsersModule({
  initialInspectUid,
  onClearInspectUid,
  onOpenRawJson,
  onPreviewImage,
}: UsersModuleProps) {
  const {
    users,
    userMap,
    aiPersonas,
    hostWithdrawals,
    loading,
    updateUserProfile,
    setUserBanState,
    setUserMuteState,
    deleteUser,
    restoreDeletedUser,
  } = useFirebaseData();
  const { toast } = useToast();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<UserFilter>('all');
  const [pageSize, setPageSize] = useState<PageSizeOption>(25);
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState<UsersViewMode>(() => {
    try {
      const saved = window.localStorage.getItem(USERS_VIEW_STORAGE_KEY);
      return saved === 'cards' ? 'cards' : 'list';
    } catch {
      return 'list';
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(USERS_VIEW_STORAGE_KEY, viewMode);
    } catch {
      // Ignore storage quota or privacy mode restrictions
    }
  }, [viewMode]);

  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [muteConfirmUser, setMuteConfirmUser] = useState<NormalizedUser | null>(null);
  const [banConfirmUser, setBanConfirmUser] = useState<NormalizedUser | null>(null);
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<NormalizedUser | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  // Instant optimistic local state for 0ms UI feedback synced with Firebase RTDB
  const [optimisticOverrides, setOptimisticOverrides] = useState<
    Record<string, OptimisticUserOverride>
  >({});

  // Floating inline Services popover (Host / Green Tick / AI Companion)
  const [servicesPopover, setServicesPopover] = useState<ServicesPopoverState | null>(null);
  const [serviceBusyKey, setServiceBusyKey] = useState<string | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialInspectUid) {
      setSelectedUid(initialInspectUid);
      onClearInspectUid?.();
    }
  }, [initialInspectUid, onClearInspectUid]);

  // Reset pagination whenever search, filter, or page size changes
  useEffect(() => {
    setPage(1);
  }, [query, filter, pageSize]);

  // Reconcile optimistic overrides once Firebase RTDB live snapshot matches
  useEffect(() => {
    setOptimisticOverrides((prev) => {
      const entries = Object.entries(prev);
      if (entries.length === 0) return prev;
      let changed = false;
      const next: Record<string, OptimisticUserOverride> = {};

      for (const [uid, override] of entries) {
        const live = userMap.get(uid);
        if (!live) {
          changed = true;
          continue;
        }
        const remaining: OptimisticUserOverride = {};
        if (override.status !== undefined && getUserStatus(live) !== override.status) {
          remaining.status = override.status;
        }
        if (
          override.isHost !== undefined &&
          Boolean(live.isHost || live.isVerifiedHost) !== override.isHost
        ) {
          remaining.isHost = override.isHost;
        }
        if (override.isVerified !== undefined && getUserGreenTick(live) !== override.isVerified) {
          remaining.isVerified = override.isVerified;
        }
        if (
          override.isAiCompanion !== undefined &&
          getUserAiCompanion(live) !== override.isAiCompanion
        ) {
          remaining.isAiCompanion = override.isAiCompanion;
        }
        if (Object.keys(remaining).length > 0) {
          next[uid] = remaining;
          if (Object.keys(remaining).length !== Object.keys(override).length) {
            changed = true;
          }
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [userMap]);

  // Close inline services popover on outside click, scroll, resize, or Escape
  useEffect(() => {
    if (!servicesPopover) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setServicesPopover(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setServicesPopover(null);
    };
    const handleViewportChange = () => setServicesPopover(null);

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleViewportChange);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [servicesPopover]);

  const effectiveStatus = (user: NormalizedUser): StandardizedUserStatus =>
    optimisticOverrides[user.uid]?.status ?? getUserStatus(user);

  const effectiveIsHost = (user: NormalizedUser): boolean =>
    optimisticOverrides[user.uid]?.isHost ?? Boolean(user.isHost || user.isVerifiedHost);

  const effectiveGreenTick = (user: NormalizedUser): boolean =>
    optimisticOverrides[user.uid]?.isVerified ?? getUserGreenTick(user);

  const effectiveAiCompanion = (user: NormalizedUser): boolean =>
    optimisticOverrides[user.uid]?.isAiCompanion ?? getUserAiCompanion(user);

  const aiPersonaIds = useMemo(() => new Set(aiPersonas.map((p) => p.id)), [aiPersonas]);

  // Cleanly exclude AI Companion bot profiles so they live strictly in AI Companions
  const visibleUsers = useMemo(
    () =>
      users.filter(
        (u) => !u.isAiBot && u.role.toLowerCase() !== 'ai_bot' && !aiPersonaIds.has(u.uid)
      ),
    [users, aiPersonaIds]
  );

  const selectedUser: NormalizedUser | null = selectedUid ? userMap.get(selectedUid) ?? null : null;
  const editingUser: NormalizedUser | null = editingUid ? userMap.get(editingUid) ?? null : null;
  const popoverUser: NormalizedUser | null = servicesPopover
    ? userMap.get(servicesPopover.uid) ?? null
    : null;

  // Map paid withdrawals per user ID for fast O(1) lookup
  const withdrawalsByUid = useMemo(() => {
    const map = new Map<string, number>();
    hostWithdrawals.forEach((w) => {
      if (!w.uid || w.status !== 'paid') return;
      map.set(w.uid, (map.get(w.uid) || 0) + (Number(w.amountInr) || 0));
    });
    return map;
  }, [hostWithdrawals]);

  const getWithdrawnAmount = (user: NormalizedUser): number => {
    const paidSum = withdrawalsByUid.get(user.uid) || 0;
    if (paidSum > 0) return paidSum;
    return readOptionalNumber(user.raw, ['totalWithdrawnInr', 'withdrawnInr', 'totalWithdrawn']);
  };

  const counts = useMemo(() => {
    let active = 0;
    let muted = 0;
    let hosts = 0;
    let bannedInactive = 0;
    let deleted = 0;
    visibleUsers.forEach((u) => {
      const st = effectiveStatus(u);
      if (st === 'active') active += 1;
      else if (st === 'muted') muted += 1;
      else if (st === 'deleted') deleted += 1;
      else bannedInactive += 1;
      if (effectiveIsHost(u) && st !== 'deleted') hosts += 1;
    });
    return {
      all: visibleUsers.length,
      active,
      muted,
      hosts,
      bannedInactive,
      deleted,
    };
  }, [visibleUsers, optimisticOverrides]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return visibleUsers.filter((u) => {
      const st = effectiveStatus(u);
      if (filter === 'active' && st !== 'active') return false;
      if (filter === 'muted' && st !== 'muted') return false;
      if (filter === 'hosts' && (!effectiveIsHost(u) || st === 'deleted')) return false;
      if (filter === 'bannedInactive' && st !== 'banned' && st !== 'inactive') return false;
      if (filter === 'deleted' && st !== 'deleted') return false;

      if (!q) return true;
      const nickname = getUserRawString(u.raw, ['nickname', 'nickName', 'username', 'handle']);
      const city = getUserRawString(u.raw, ['city', 'location', 'town']);
      const email = getUserEmail(u);
      const phone = getUserPhone(u);
      return (
        u.name.toLowerCase().includes(q) ||
        nickname.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q) ||
        email.toLowerCase().includes(q) ||
        phone.toLowerCase().includes(q) ||
        u.referralCode.toLowerCase().includes(q) ||
        city.toLowerCase().includes(q)
      );
    });
  }, [visibleUsers, query, filter, optimisticOverrides]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const paginatedUsers = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, safePage, pageSize]);

  const startIndex = filtered.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIndex = Math.min(safePage * pageSize, filtered.length);

  const handleCopyUid = async (e: React.MouseEvent, uid: string) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(uid);
      toast('info', 'User ID copied', uid);
    } catch {
      toast('error', 'Failed to copy User ID');
    }
  };

  const handleOpenServicesPopover = (
    e: React.MouseEvent<HTMLButtonElement>,
    uid: string
  ) => {
    e.stopPropagation();
    if (servicesPopover?.uid === uid) {
      setServicesPopover(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const popoverWidth = 256;
    const popoverHeight = 232;
    const margin = 12;

    const left = Math.min(
      Math.max(margin, rect.left),
      Math.max(margin, window.innerWidth - popoverWidth - margin)
    );
    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow >= popoverHeight + margin
        ? rect.bottom + 6
        : Math.max(margin, rect.top - popoverHeight - 6);

    setServicesPopover({ uid, top, left });
  };

  const handleToggleInlineService = async (
    user: NormalizedUser,
    kind: 'role' | 'greenTick' | 'aiCompanion'
  ) => {
    const busyId = `${user.uid}:${kind}`;
    setServiceBusyKey(busyId);

    const prevOverride = optimisticOverrides[user.uid];

    if (kind === 'role') {
      const nextIsHost = !effectiveIsHost(user);
      setOptimisticOverrides((prev) => ({
        ...prev,
        [user.uid]: { ...prev[user.uid], isHost: nextIsHost },
      }));
      try {
        await updateUserProfile(user.uid, {
          isHost: nextIsHost,
          role: nextIsHost ? 'host' : 'user',
        });
        toast(
          'success',
          nextIsHost ? `${user.name} is now a Host` : `${user.name} switched to User`
        );
      } catch (err) {
        setOptimisticOverrides((prev) => ({
          ...prev,
          [user.uid]: prevOverride ?? {},
        }));
        toast('error', 'Role update failed', toSafeErrorMessage(err));
      } finally {
        setServiceBusyKey(null);
      }
      return;
    }

    if (kind === 'greenTick') {
      const nextVerified = !effectiveGreenTick(user);
      setOptimisticOverrides((prev) => ({
        ...prev,
        [user.uid]: { ...prev[user.uid], isVerified: nextVerified },
      }));
      try {
        await updateUserProfile(user.uid, {
          isVerified: nextVerified,
          verified: nextVerified,
          isVerifiedHost: nextVerified,
          verifiedHost: nextVerified,
          greenTick: nextVerified,
        });
        toast(
          'success',
          nextVerified
            ? `Green Tick given to ${user.name}`
            : `Green Tick removed from ${user.name}`
        );
      } catch (err) {
        setOptimisticOverrides((prev) => ({
          ...prev,
          [user.uid]: prevOverride ?? {},
        }));
        toast('error', 'Green Tick update failed', toSafeErrorMessage(err));
      } finally {
        setServiceBusyKey(null);
      }
      return;
    }

    const nextAi = !effectiveAiCompanion(user);
    setOptimisticOverrides((prev) => ({
      ...prev,
      [user.uid]: { ...prev[user.uid], isAiCompanion: nextAi },
    }));
    try {
      await updateUserProfile(user.uid, {
        isAiCompanion: nextAi,
        aiAvatarEnabled: nextAi,
        aiAvatarMode: nextAi ? 'auto' : 'manual',
      });
      toast(
        'success',
        nextAi
          ? `AI Auto-Reply enabled for ${user.name}`
          : `AI Auto-Reply disabled for ${user.name}`
      );
    } catch (err) {
      setOptimisticOverrides((prev) => ({
        ...prev,
        [user.uid]: prevOverride ?? {},
      }));
      toast('error', 'AI Companion update failed', toSafeErrorMessage(err));
    } finally {
      setServiceBusyKey(null);
    }
  };

  const handleExportExcel = () => {
    if (filtered.length === 0) {
      toast('info', 'No users to export for the current filter');
      return;
    }

    const rows = filtered.map((u, idx) => {
      const nickname = getUserRawString(u.raw, ['nickname', 'nickName', 'username', 'handle']);
      const city = getUserRawString(u.raw, ['city', 'location', 'town', 'state']);
      const email = getUserEmail(u);
      const phone = getUserPhone(u);
      const st = effectiveStatus(u);
      const isHostRole = effectiveIsHost(u);
      const hasGreenTick = effectiveGreenTick(u);
      const hasAi = effectiveAiCompanion(u);
      const totalIncomeInr = Math.round(
        (u.hostWalletInr || 0) + (u.referralEarnedInr || 0)
      );
      const totalEarnedCoins = Math.round(u.hostTotalEarnedCoins || u.hostEarnedCoins || 0);
      const withdrawnInr = Math.round(getWithdrawnAmount(u));

      return {
        '#': idx + 1,
        'User ID': u.uid,
        Name: u.name,
        Nickname: nickname || '—',
        'Email ID': email || '—',
        'Mobile Number': phone || '—',
        City: city || '—',
        Role: isHostRole ? 'Host' : 'User',
        'Green Tick (Verified)': hasGreenTick ? 'Yes' : 'No',
        'AI Companion': hasAi ? 'Enabled' : 'Off',
        Coins: Math.round(u.coins || 0),
        'Income / Earnings (Coins)': totalEarnedCoins,
        'Income / Earnings (INR)': totalIncomeInr,
        'Withdrawals (INR)': withdrawnInr,
        Status:
          st === 'deleted'
            ? 'Deleted'
            : st === 'banned'
              ? 'Banned'
              : st === 'muted'
                ? 'Muted'
                : st === 'inactive'
                  ? 'Inactive'
                  : 'Active',
        'Joined Date': u.createdAt ? formatTimestamp(u.createdAt) : '—',
      };
    });

    const dateStamp = new Date().toISOString().slice(0, 10);

    try {
      const worksheet = XLSX.utils.json_to_sheet(rows);
      worksheet['!cols'] = [
        { wch: 6 },
        { wch: 28 },
        { wch: 22 },
        { wch: 18 },
        { wch: 28 },
        { wch: 18 },
        { wch: 16 },
        { wch: 10 },
        { wch: 18 },
        { wch: 14 },
        { wch: 12 },
        { wch: 22 },
        { wch: 20 },
        { wch: 18 },
        { wch: 12 },
        { wch: 22 },
      ];
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'HoneyBee Users');
      XLSX.writeFile(workbook, `honeybee-users-${dateStamp}.xlsx`);
      toast(
        'success',
        'Excel exported',
        `Downloaded ${rows.length} user record${rows.length === 1 ? '' : 's'} (.xlsx).`
      );
    } catch {
      const headers = Object.keys(rows[0]) as Array<keyof (typeof rows)[0]>;
      const csvLines = [
        headers.map((h) => csvEscape(String(h))).join(','),
        ...rows.map((r) => headers.map((h) => csvEscape(r[h])).join(',')),
      ];
      const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
        type: 'text/csv;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `honeybee-users-${dateStamp}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast(
        'success',
        'CSV exported',
        `Downloaded ${rows.length} user record${rows.length === 1 ? '' : 's'} (.csv).`
      );
    }
  };

  const handleConfirmMuteToggle = async () => {
    if (!muteConfirmUser) return;
    const target = muteConfirmUser;
    const isCurrentlyMuted = effectiveStatus(target) === 'muted';
    const shouldMute = !isCurrentlyMuted;
    const nextStatus: StandardizedUserStatus = shouldMute ? 'muted' : 'active';
    const prevOverride = optimisticOverrides[target.uid];

    setOptimisticOverrides((prev) => ({
      ...prev,
      [target.uid]: { ...prev[target.uid], status: nextStatus },
    }));
    setActionBusy(true);

    try {
      await setUserMuteState(target.uid, shouldMute, shouldMute ? 'Muted by Admin' : '');
      toast(
        'success',
        shouldMute ? 'User muted in real time' : 'User unmuted',
        shouldMute
          ? `${target.name} is now muted across the HoneyBee app.`
          : `${target.name} has been unmuted.`
      );
      setMuteConfirmUser(null);
    } catch (err) {
      setOptimisticOverrides((prev) => ({
        ...prev,
        [target.uid]: prevOverride ?? {},
      }));
      toast('error', 'Mute update failed', toSafeErrorMessage(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmBanToggle = async () => {
    if (!banConfirmUser) return;
    const target = banConfirmUser;
    const currentStatus = effectiveStatus(target);
    const shouldBan = currentStatus === 'active' || currentStatus === 'muted';
    const nextStatus: StandardizedUserStatus = shouldBan ? 'banned' : 'active';
    const prevOverride = optimisticOverrides[target.uid];

    // Instant local UI update
    setOptimisticOverrides((prev) => ({
      ...prev,
      [target.uid]: { ...prev[target.uid], status: nextStatus },
    }));
    setActionBusy(true);

    try {
      await setUserBanState(
        target.uid,
        shouldBan,
        shouldBan ? target.banReason || 'Banned by Admin' : ''
      );
      toast(
        'success',
        shouldBan ? 'User banned & hidden in app' : 'User unbanned & restored',
        shouldBan
          ? `${target.name} is now banned and immediately hidden from the HoneyBee app.`
          : `${target.name} is active again and visible in the HoneyBee app.`
      );
      setBanConfirmUser(null);
    } catch (err) {
      // Rollback optimistic update on failure
      setOptimisticOverrides((prev) => ({
        ...prev,
        [target.uid]: prevOverride ?? {},
      }));
      toast('error', 'Status update failed', toSafeErrorMessage(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmUser) return;
    const target = deleteConfirmUser;
    const isAlreadyDeleted = effectiveStatus(target) === 'deleted';
    const nextStatus: StandardizedUserStatus = isAlreadyDeleted ? 'active' : 'deleted';
    const prevOverride = optimisticOverrides[target.uid];

    // Instant optimistic badge & status sync
    setOptimisticOverrides((prev) => ({
      ...prev,
      [target.uid]: { ...prev[target.uid], status: nextStatus },
    }));
    if (servicesPopover?.uid === target.uid) setServicesPopover(null);
    setActionBusy(true);

    try {
      if (isAlreadyDeleted) {
        await restoreDeletedUser(target.uid);
        toast('success', 'User restored', `${target.name} is active again.`);
      } else {
        await deleteUser(target.uid);
        toast(
          'success',
          'User marked Deleted',
          `Synced deletion flags for ${target.name} to the HoneyBee app.`
        );
      }
      setDeleteConfirmUser(null);
    } catch (err) {
      setOptimisticOverrides((prev) => ({
        ...prev,
        [target.uid]: prevOverride ?? {},
      }));
      toast('error', 'Action failed', toSafeErrorMessage(err));
    } finally {
      setActionBusy(false);
    }
  };

  const renderStatusPill = (status: StandardizedUserStatus) => {
    if (status === 'deleted') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/45 bg-rose-600/20 px-2.5 py-0.5 text-xs font-semibold text-rose-200 whitespace-nowrap">
          <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
          Deleted
        </span>
      );
    }
    if (status === 'banned') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/35 bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-300 whitespace-nowrap">
          <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
          Banned
        </span>
      );
    }
    if (status === 'muted') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/40 bg-orange-500/15 px-2.5 py-0.5 text-xs font-semibold text-orange-300 whitespace-nowrap">
          <span className="h-1.5 w-1.5 rounded-full bg-orange-400" />
          Muted
        </span>
      );
    }
    if (status === 'inactive') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300 whitespace-nowrap">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
          Inactive
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300 whitespace-nowrap">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        Active
      </span>
    );
  };

  const banTargetIsActive = banConfirmUser
    ? effectiveStatus(banConfirmUser) === 'active' || effectiveStatus(banConfirmUser) === 'muted'
    : true;
  const muteTargetIsMuted = muteConfirmUser ? effectiveStatus(muteConfirmUser) === 'muted' : false;
  const deleteTargetIsDeleted = deleteConfirmUser
    ? effectiveStatus(deleteConfirmUser) === 'deleted'
    : false;

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-100">
            Users &amp; Profiles
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Search, filter, export, edit, toggle Host / Green Tick / AI Companion, ban, or delete
            users in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Prominent View Switcher: List View vs Card / Block View */}
          <div
            role="tablist"
            aria-label="Users layout view"
            className="inline-flex items-center rounded-xl border border-white/[0.08] bg-[#10131C] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'list'}
              onClick={() => setViewMode('list')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'list'
                  ? 'bg-amber-500 text-zinc-950 shadow-sm'
                  : 'text-zinc-300 hover:bg-white/[0.05] hover:text-zinc-100'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>List View</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'cards'}
              onClick={() => setViewMode('cards')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === 'cards'
                  ? 'bg-amber-500 text-zinc-950 shadow-sm'
                  : 'text-zinc-300 hover:bg-white/[0.05] hover:text-zinc-100'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Card / Block View</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={loading || filtered.length === 0}
            className="inline-flex min-h-[44px] sm:min-h-[40px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-emerald-950/40 hover:bg-emerald-500 transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            Export to Excel ({filtered.length})
          </button>
        </div>
      </div>

      {/* Top Toolbar: Search, Filter Dropdown & Page Size */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#10131C] p-3.5 sm:p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 items-center">
          {/* Instant Search */}
          <div className="relative md:col-span-6">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Name, Nickname, User ID, Email, or Mobile..."
              className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#090B10] py-2 pl-10 pr-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
            />
          </div>

          {/* Filter Dropdown */}
          <div className="md:col-span-3">
            <select
              aria-label="Filter users"
              value={filter}
              onChange={(e) => setFilter(e.target.value as UserFilter)}
              className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#090B10] px-3.5 py-2 text-sm font-medium text-zinc-100 focus:border-amber-500/60 focus:outline-none"
            >
              <option value="all">All Users ({counts.all})</option>
              <option value="active">Active ({counts.active})</option>
              <option value="muted">Muted ({counts.muted})</option>
              <option value="hosts">Hosts ({counts.hosts})</option>
              <option value="bannedInactive">Banned / Inactive ({counts.bannedInactive})</option>
              <option value="deleted">Deleted ({counts.deleted})</option>
            </select>
          </div>

          {/* Page Size Dropdown */}
          <div className="md:col-span-3">
            <select
              aria-label="Rows per page"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value) as PageSizeOption)}
              className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#090B10] px-3.5 py-2 text-sm font-medium text-zinc-100 focus:border-amber-500/60 focus:outline-none"
            >
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5 text-xs text-zinc-400">
          <span className="font-mono tabular-nums">
            Showing <strong className="text-zinc-200">{startIndex}</strong>–
            <strong className="text-zinc-200">{endIndex}</strong> of{' '}
            <strong className="text-zinc-200">{filtered.length}</strong> users
          </span>
          {viewMode === 'list' && (
            <span className="text-[11px] text-amber-300/80 md:hidden">
              Swipe table smoothly left or right to view all columns →
            </span>
          )}
        </div>
      </div>

      {/* Main Horizontally Scrollable Table (Zero Frozen/Sticky Overlap) */}
      <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#10131C]">
        {loading ? (
          <div className="divide-y divide-white/[0.06]">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="flex items-center gap-4 px-5 py-4">
                <div className="h-9 w-9 animate-pulse rounded-xl bg-white/[0.06]" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-44 animate-pulse rounded bg-white/[0.06]" />
                  <div className="h-3 w-32 animate-pulse rounded bg-white/[0.04]" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <Users className="h-8 w-8 text-zinc-600" />
            <p className="mt-3 text-sm font-medium text-zinc-200">
              {visibleUsers.length === 0
                ? 'No registered users yet'
                : 'No accounts match your search or filter'}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {visibleUsers.length === 0
                ? 'Registered accounts from the HoneyBee app will appear here automatically.'
                : 'Try clearing your search term or selecting All Users.'}
            </p>
          </div>
        ) : (
          <>
            {viewMode === 'cards' ? (
              /* Users — Attractive Card / Block View */
              <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2 xl:grid-cols-3">
                {paginatedUsers.map((user, rowIdx) => {
                  const serialNo = (safePage - 1) * pageSize + rowIdx + 1;
                  const nickname = getUserRawString(user.raw, [
                    'nickname',
                    'nickName',
                    'username',
                    'handle',
                  ]);
                  const city = getUserRawString(user.raw, ['city', 'location', 'town']);
                  const email = getUserEmail(user);
                  const phone = getUserPhone(user);
                  const st = effectiveStatus(user);
                  const isHostRole = effectiveIsHost(user);
                  const hasGreenTick = effectiveGreenTick(user);
                  const hasAiCompanion = effectiveAiCompanion(user);
                  const totalIncomeInr = Math.round(
                    (user.hostWalletInr || 0) + (user.referralEarnedInr || 0)
                  );
                  const totalEarnedCoins = Math.round(
                    user.hostTotalEarnedCoins || user.hostEarnedCoins || 0
                  );
                  const withdrawnInr = Math.round(getWithdrawnAmount(user));

                  return (
                    <article
                      key={user.uid}
                      className="flex flex-col justify-between gap-3.5 rounded-2xl border border-white/[0.08] bg-[#141824] p-4 shadow-lg shadow-black/25 hover:border-amber-500/30 transition-colors"
                    >
                      {/* Top Identity & Status */}
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => setSelectedUid(user.uid)}
                            className="flex items-center gap-3 min-w-0 text-left group/carduser"
                          >
                            <UserAvatar src={user.avatar} name={user.name} size="md" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <h3 className="truncate font-display text-sm font-bold text-zinc-100 group-hover/carduser:text-amber-300 transition-colors">
                                  {user.name}
                                </h3>
                                {hasGreenTick && (
                                  <BadgeCheck
                                    className="h-4 w-4 shrink-0 text-emerald-400"
                                    aria-label="Verified Green Tick"
                                  />
                                )}
                              </div>
                              <p className="truncate text-xs text-zinc-400">
                                {nickname ? `@${nickname}` : 'No nickname'}
                                {city ? ` · ${city}` : ''}
                              </p>
                            </div>
                          </button>

                          <div className="shrink-0">{renderStatusPill(st)}</div>
                        </div>

                        {/* Serial # + User ID + Role/Badges */}
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <div className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.06] bg-[#090B10] px-2.5 py-1 font-mono text-zinc-300">
                            <span className="text-zinc-500">#{serialNo}</span>
                            <span className="text-zinc-700">·</span>
                            <button
                              type="button"
                              onClick={() => setEditingUid(user.uid)}
                              className="text-amber-300 hover:underline"
                              title={user.uid}
                            >
                              {user.uid.length > 14 ? `${user.uid.slice(0, 14)}…` : user.uid}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => void handleCopyUid(e, user.uid)}
                              aria-label="Copy user ID"
                              className="rounded p-0.5 text-zinc-500 hover:text-zinc-200"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                isHostRole
                                  ? 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                                  : 'border-white/[0.08] bg-white/[0.05] text-zinc-300'
                              }`}
                            >
                              {isHostRole && <Crown className="h-3 w-3" />}
                              {isHostRole ? 'Host' : 'User'}
                            </span>
                            {hasGreenTick && (
                              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                                <BadgeCheck className="h-3 w-3" />
                                Verified
                              </span>
                            )}
                            {hasAiCompanion && (
                              <span className="inline-flex items-center gap-1 rounded-md border border-purple-500/30 bg-purple-500/15 px-2 py-0.5 text-[11px] font-semibold text-purple-300">
                                <Bot className="h-3 w-3" />
                                AI
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Contact & Joined Info */}
                        <div className="space-y-1.5 rounded-xl border border-white/[0.06] bg-[#090B10] px-3 py-2.5 text-xs">
                          <div className="flex items-center gap-2 text-zinc-200 min-w-0">
                            <Mail className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                            <span className="truncate">{email || '—'}</span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 font-mono text-zinc-300 tabular-nums min-w-0">
                              <Phone className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                              <span className="truncate">{phone || '—'}</span>
                            </span>
                            <span className="shrink-0 font-mono text-[11px] text-zinc-500 tabular-nums">
                              {user.createdAt ? formatTimestamp(user.createdAt) : '—'}
                            </span>
                          </div>
                        </div>

                        {/* 3 Metric Chips: Coins, Income/Earnings, Withdrawals */}
                        <div className="grid grid-cols-3 gap-2">
                          <div className="rounded-xl border border-white/[0.06] bg-[#090B10] px-2.5 py-2">
                            <p className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
                              Coins
                            </p>
                            <p className="mt-0.5 truncate font-mono text-sm font-bold text-amber-400 tabular-nums">
                              {formatNumber(user.coins)}
                            </p>
                          </div>
                          <div className="rounded-xl border border-white/[0.06] bg-[#090B10] px-2.5 py-2">
                            <p className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
                              Income
                            </p>
                            <p className="mt-0.5 truncate font-mono text-sm font-bold text-emerald-400 tabular-nums">
                              ₹{formatNumber(totalIncomeInr)}
                            </p>
                            <p className="truncate font-mono text-[10px] text-zinc-500 tabular-nums">
                              {formatNumber(totalEarnedCoins)} c
                            </p>
                          </div>
                          <div className="rounded-xl border border-white/[0.06] bg-[#090B10] px-2.5 py-2">
                            <p className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
                              Withdrawn
                            </p>
                            <p className="mt-0.5 truncate font-mono text-sm font-bold text-zinc-100 tabular-nums">
                              ₹{formatNumber(withdrawnInr)}
                            </p>
                          </div>
                        </div>

                        {/* Direct 1-Click Host / Green Tick / AI Companion Toggles */}
                        <div className="grid grid-cols-3 gap-1.5">
                          <button
                            type="button"
                            disabled={serviceBusyKey === `${user.uid}:role`}
                            onClick={() => void handleToggleInlineService(user, 'role')}
                            className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
                              isHostRole
                                ? 'border-amber-500/45 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                                : 'border-white/[0.08] bg-white/[0.04] text-zinc-400 hover:text-zinc-100'
                            }`}
                          >
                            <Crown className="h-3 w-3 shrink-0" />
                            <span>{isHostRole ? 'Host' : 'User'}</span>
                          </button>

                          <button
                            type="button"
                            disabled={serviceBusyKey === `${user.uid}:greenTick`}
                            onClick={() => void handleToggleInlineService(user, 'greenTick')}
                            className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
                              hasGreenTick
                                ? 'border-emerald-500/45 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                                : 'border-white/[0.08] bg-white/[0.04] text-zinc-400 hover:text-zinc-100'
                            }`}
                          >
                            <BadgeCheck className="h-3 w-3 shrink-0" />
                            <span>Tick</span>
                          </button>

                          <button
                            type="button"
                            disabled={serviceBusyKey === `${user.uid}:aiCompanion`}
                            onClick={() => void handleToggleInlineService(user, 'aiCompanion')}
                            className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
                              hasAiCompanion
                                ? 'border-purple-500/45 bg-purple-500/20 text-purple-200 hover:bg-purple-500/30'
                                : 'border-white/[0.08] bg-white/[0.04] text-zinc-400 hover:text-zinc-100'
                            }`}
                          >
                            <Bot className="h-3 w-3 shrink-0" />
                            <span>AI</span>
                          </button>
                        </div>
                      </div>

                      {/* Card Quick Actions Footer: Edit / Mute / Ban / Delete */}
                      <div className="grid grid-cols-2 gap-2 border-t border-white/[0.06] pt-3 sm:grid-cols-4">
                        <button
                          type="button"
                          onClick={() => setEditingUid(user.uid)}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/20 px-2.5 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/30 transition-colors whitespace-nowrap"
                        >
                          <Edit3 className="h-3.5 w-3.5 shrink-0" />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          disabled={st === 'deleted'}
                          onClick={() => setMuteConfirmUser(user)}
                          className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-40 ${
                            st === 'muted'
                              ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                              : 'border-orange-500/40 bg-orange-500/15 text-orange-200 hover:bg-orange-500/25'
                          }`}
                        >
                          {st === 'muted' ? (
                            <>
                              <Volume2 className="h-3.5 w-3.5 shrink-0" />
                              <span>Unmute</span>
                            </>
                          ) : (
                            <>
                              <VolumeX className="h-3.5 w-3.5 shrink-0" />
                              <span>Mute</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={st === 'deleted'}
                          onClick={() => setBanConfirmUser(user)}
                          className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-40 ${
                            st === 'active' || st === 'muted'
                              ? 'border-amber-500/40 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                              : 'border-emerald-500/40 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                          }`}
                        >
                          {st === 'active' || st === 'muted' ? (
                            <>
                              <Ban className="h-3.5 w-3.5 shrink-0" />
                              <span>Ban</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              <span>Unban</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeleteConfirmUser(user)}
                          className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                            st === 'deleted'
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                              : 'border-rose-500/45 bg-rose-600/25 text-rose-200 hover:bg-rose-600/35'
                          }`}
                        >
                          {st === 'deleted' ? (
                            <>
                              <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                              <span>Restore</span>
                            </>
                          ) : (
                            <>
                              <Trash2 className="h-3.5 w-3.5 shrink-0" />
                              <span>Delete</span>
                            </>
                          )}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="w-full overflow-x-auto [-webkit-overflow-scrolling:touch]">
              <table className="w-full min-w-[1440px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-white/[0.08] bg-[#0C0F17] text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    <th className="w-[54px] px-3.5 py-3.5 text-center whitespace-nowrap">#</th>
                    <th className="min-w-[155px] px-3.5 py-3.5 whitespace-nowrap">User ID</th>
                    <th className="min-w-[215px] px-4 py-3.5 whitespace-nowrap">User</th>
                    <th className="min-w-[225px] px-4 py-3.5 whitespace-nowrap">
                      Email &amp; Mobile
                    </th>
                    <th className="min-w-[180px] px-4 py-3.5 whitespace-nowrap">
                      Role &amp; Services
                    </th>
                    <th className="min-w-[100px] px-4 py-3.5 text-right whitespace-nowrap">
                      Coins
                    </th>
                    <th className="min-w-[145px] px-4 py-3.5 text-right whitespace-nowrap">
                      Income / Earnings
                    </th>
                    <th className="min-w-[120px] px-4 py-3.5 text-right whitespace-nowrap">
                      Withdrawals
                    </th>
                    <th className="min-w-[110px] px-4 py-3.5 whitespace-nowrap">Status</th>
                    <th className="min-w-[155px] px-4 py-3.5 whitespace-nowrap">Joined Date</th>
                    <th className="min-w-[360px] px-5 py-3.5 text-right whitespace-nowrap">
                      Quick Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-sm">
                  {paginatedUsers.map((user, rowIdx) => {
                    const serialNo = (safePage - 1) * pageSize + rowIdx + 1;
                    const nickname = getUserRawString(user.raw, [
                      'nickname',
                      'nickName',
                      'username',
                      'handle',
                    ]);
                    const city = getUserRawString(user.raw, ['city', 'location', 'town']);
                    const email = getUserEmail(user);
                    const phone = getUserPhone(user);
                    const st = effectiveStatus(user);
                    const isHostRole = effectiveIsHost(user);
                    const hasGreenTick = effectiveGreenTick(user);
                    const hasAiCompanion = effectiveAiCompanion(user);
                    const totalIncomeInr = Math.round(
                      (user.hostWalletInr || 0) + (user.referralEarnedInr || 0)
                    );
                    const totalEarnedCoins = Math.round(
                      user.hostTotalEarnedCoins || user.hostEarnedCoins || 0
                    );
                    const withdrawnInr = Math.round(getWithdrawnAmount(user));
                    const isPopoverOpen = servicesPopover?.uid === user.uid;

                    return (
                      <tr
                        key={user.uid}
                        className="hover:bg-white/[0.025] transition-colors"
                      >
                        {/* 1. Serial # (Scrolls cleanly with table) */}
                        <td className="px-3.5 py-3.5 text-center font-mono text-xs text-zinc-500 tabular-nums whitespace-nowrap">
                          {serialNo}
                        </td>

                        {/* 2. User ID (Scrolls cleanly with table) */}
                        <td className="px-3.5 py-3.5 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingUid(user.uid)}
                              title={`Edit ${user.name} (${user.uid})`}
                              className="font-mono text-xs font-semibold text-amber-300 hover:text-amber-200 hover:underline text-left"
                            >
                              {user.uid.length > 14 ? `${user.uid.slice(0, 14)}…` : user.uid}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => void handleCopyUid(e, user.uid)}
                              aria-label="Copy user ID"
                              className="shrink-0 rounded p-1 text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                          </div>
                        </td>

                        {/* 3. User (Avatar + Full Name + Nickname + City) */}
                        <td className="px-4 py-3.5">
                          <button
                            type="button"
                            onClick={() => setSelectedUid(user.uid)}
                            className="flex items-center gap-3 text-left min-w-0 group/user"
                          >
                            <UserAvatar src={user.avatar} name={user.name} size="md" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-semibold text-zinc-100 group-hover/user:text-amber-300 transition-colors max-w-[165px]">
                                  {user.name}
                                </span>
                                {hasGreenTick && (
                                  <BadgeCheck
                                    className="h-4 w-4 shrink-0 text-emerald-400"
                                    aria-label="Verified Green Tick"
                                  />
                                )}
                              </div>
                              {(nickname || city) && (
                                <p className="truncate text-xs text-zinc-400 max-w-[175px]">
                                  {nickname ? `@${nickname}` : ''}
                                  {nickname && city ? ' · ' : ''}
                                  {city}
                                </p>
                              )}
                            </div>
                          </button>
                        </td>

                        {/* 4. Email ID & Mobile Number */}
                        <td className="px-4 py-3.5 text-xs">
                          <div className="space-y-1">
                            <p className="flex items-center gap-1.5 text-zinc-200">
                              <Mail className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                              <span className="truncate max-w-[190px]">{email || '—'}</span>
                            </p>
                            <p className="flex items-center gap-1.5 font-mono text-zinc-300 tabular-nums">
                              <Phone className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                              <span className="truncate max-w-[190px]">{phone || '—'}</span>
                            </p>
                          </div>
                        </td>

                        {/* 5. Role & Services (Clickable Popover for Host / Green Tick / AI Companion) */}
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => handleOpenServicesPopover(e, user.uid)}
                            aria-expanded={isPopoverOpen}
                            aria-haspopup="menu"
                            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                              isPopoverOpen
                                ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                                : isHostRole
                                  ? 'border-amber-500/35 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                                  : 'border-white/[0.1] bg-white/[0.05] text-zinc-200 hover:border-amber-500/40 hover:bg-white/[0.08]'
                            }`}
                          >
                            {isHostRole ? (
                              <>
                                <Crown className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                                <span>Host</span>
                              </>
                            ) : (
                              <span>User</span>
                            )}
                            {hasGreenTick && (
                              <BadgeCheck
                                className="h-3.5 w-3.5 text-emerald-400 shrink-0"
                                aria-label="Green Tick Active"
                              />
                            )}
                            {hasAiCompanion && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-purple-500/25 px-1.5 py-0.5 text-[10px] font-bold text-purple-200">
                                <Bot className="h-2.5 w-2.5" />
                                AI
                              </span>
                            )}
                            <ChevronDown className="h-3.5 w-3.5 opacity-70 shrink-0" />
                          </button>
                        </td>

                        {/* 6. Coins */}
                        <td className="px-4 py-3.5 text-right font-mono text-sm font-semibold text-amber-400 tabular-nums whitespace-nowrap">
                          {formatNumber(user.coins)}
                        </td>

                        {/* 7. Income / Earnings */}
                        <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                          <p className="font-semibold text-emerald-400">
                            ₹{formatNumber(totalIncomeInr)}
                          </p>
                          <p className="text-[11px] text-zinc-400">
                            {formatNumber(totalEarnedCoins)} coins
                          </p>
                        </td>

                        {/* 8. Withdrawals */}
                        <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-zinc-200 tabular-nums whitespace-nowrap">
                          ₹{formatNumber(withdrawnInr)}
                        </td>

                        {/* 9. Status */}
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          {renderStatusPill(st)}
                        </td>

                        {/* 10. Joined Date */}
                        <td className="px-4 py-3.5 font-mono text-xs text-zinc-400 tabular-nums whitespace-nowrap">
                          {user.createdAt ? formatTimestamp(user.createdAt) : '—'}
                        </td>

                        {/* 11. Inline Quick Actions (Uniform, Unclipped Buttons) */}
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingUid(user.uid)}
                              className="inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/30 transition-colors whitespace-nowrap"
                            >
                              <Edit3 className="h-3.5 w-3.5 shrink-0" />
                              <span>Edit</span>
                            </button>

                            <button
                              type="button"
                              disabled={st === 'deleted'}
                              onClick={() => setMuteConfirmUser(user)}
                              className={`inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-40 ${
                                st === 'muted'
                                  ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                                  : 'border-orange-500/40 bg-orange-500/15 text-orange-200 hover:bg-orange-500/25'
                              }`}
                            >
                              {st === 'muted' ? (
                                <>
                                  <Volume2 className="h-3.5 w-3.5 shrink-0" />
                                  <span>Unmute</span>
                                </>
                              ) : (
                                <>
                                  <VolumeX className="h-3.5 w-3.5 shrink-0" />
                                  <span>Mute</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              disabled={st === 'deleted'}
                              onClick={() => setBanConfirmUser(user)}
                              className={`inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-40 ${
                                st === 'active' || st === 'muted'
                                  ? 'border-amber-500/40 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                                  : 'border-emerald-500/40 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                              }`}
                            >
                              {st === 'active' || st === 'muted' ? (
                                <>
                                  <Ban className="h-3.5 w-3.5 shrink-0" />
                                  <span>Ban</span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                  <span>Unban</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => setDeleteConfirmUser(user)}
                              className={`inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                                st === 'deleted'
                                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                                  : 'border-rose-500/45 bg-rose-600/25 text-rose-200 hover:bg-rose-600/35'
                              }`}
                            >
                              {st === 'deleted' ? (
                                <>
                                  <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                                  <span>Restore</span>
                                </>
                              ) : (
                                <>
                                  <Trash2 className="h-3.5 w-3.5 shrink-0" />
                                  <span>Delete</span>
                                </>
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            )}

            {/* Pagination Footer */}
            <div className="flex flex-col gap-3 border-t border-white/[0.08] bg-[#0C0F17]/70 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <p className="font-mono text-xs text-zinc-400 tabular-nums">
                Page <strong className="text-zinc-100">{safePage}</strong> of{' '}
                <strong className="text-zinc-100">{totalPages}</strong> · {filtered.length} total
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-white/[0.08] bg-[#10131C] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-amber-500/40 hover:text-amber-300 transition-colors disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-white/[0.08] bg-[#10131C] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-amber-500/40 hover:text-amber-300 transition-colors disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Floating Inline Services Popover (Role / Green Tick / AI Companion) */}
      {servicesPopover && popoverUser && (
        <div
          ref={popoverRef}
          role="menu"
          aria-label={`Quick services for ${popoverUser.name}`}
          style={{ top: servicesPopover.top, left: servicesPopover.left }}
          className="fixed z-[85] w-64 rounded-2xl border border-white/[0.12] bg-[#121622]/98 p-3 shadow-2xl backdrop-blur-xl space-y-2"
        >
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-zinc-100">
                {popoverUser.name}
              </p>
              <p className="text-[11px] text-zinc-400">1-Click Role &amp; Services</p>
            </div>
            <button
              type="button"
              onClick={() => setServicesPopover(null)}
              aria-label="Close services menu"
              className="rounded-lg p-1 text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* 1. Make Host / User */}
          <button
            type="button"
            disabled={serviceBusyKey === `${popoverUser.uid}:role`}
            onClick={() => void handleToggleInlineService(popoverUser, 'role')}
            className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#090B10] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-amber-500/40 transition-colors disabled:opacity-50"
          >
            <span className="inline-flex items-center gap-2">
              <Crown className="h-3.5 w-3.5 text-amber-400" />
              <span>{effectiveIsHost(popoverUser) ? 'Switch to User' : 'Make Host'}</span>
            </span>
            <span
              className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                effectiveIsHost(popoverUser)
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-white/[0.06] text-zinc-400'
              }`}
            >
              {effectiveIsHost(popoverUser) ? 'Host' : 'User'}
            </span>
          </button>

          {/* 2. Green Tick / Verified Badge */}
          <button
            type="button"
            disabled={serviceBusyKey === `${popoverUser.uid}:greenTick`}
            onClick={() => void handleToggleInlineService(popoverUser, 'greenTick')}
            className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#090B10] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-emerald-500/40 transition-colors disabled:opacity-50"
          >
            <span className="inline-flex items-center gap-2">
              <BadgeCheck className="h-3.5 w-3.5 text-emerald-400" />
              <span>
                {effectiveGreenTick(popoverUser) ? 'Remove Green Tick' : 'Give Green Tick'}
              </span>
            </span>
            <span
              className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                effectiveGreenTick(popoverUser)
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-white/[0.06] text-zinc-400'
              }`}
            >
              {effectiveGreenTick(popoverUser) ? 'ON' : 'OFF'}
            </span>
          </button>

          {/* 3. AI Companion */}
          <button
            type="button"
            disabled={serviceBusyKey === `${popoverUser.uid}:aiCompanion`}
            onClick={() => void handleToggleInlineService(popoverUser, 'aiCompanion')}
            className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#090B10] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-purple-500/40 transition-colors disabled:opacity-50"
          >
            <span className="inline-flex items-center gap-2">
              <Bot className="h-3.5 w-3.5 text-purple-400" />
              <span>AI Companion</span>
            </span>
            <span
              className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                effectiveAiCompanion(popoverUser)
                  ? 'bg-purple-500/20 text-purple-300'
                  : 'bg-white/[0.06] text-zinc-400'
              }`}
            >
              {effectiveAiCompanion(popoverUser) ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>
      )}

      {/* Quick Edit Modal */}
      <QuickEditUserModal
        user={editingUser}
        onClose={() => setEditingUid(null)}
        onOpenFullDrawer={(uid) => setSelectedUid(uid)}
        onSavedOptimistic={(uid, patch) =>
          setOptimisticOverrides((prev) => ({
            ...prev,
            [uid]: { ...prev[uid], ...patch },
          }))
        }
      />

      {/* Full Profile Drawer (Avatar, Push, Persona Gallery, Ratings) */}
      <UserDetailDrawer
        user={selectedUser}
        onClose={() => setSelectedUid(null)}
        onOpenRawJson={onOpenRawJson}
        onPreviewImage={onPreviewImage}
      />

      {/* Mute / Unmute Confirmation Modal */}
      <ConfirmModal
        open={Boolean(muteConfirmUser)}
        title={
          muteConfirmUser
            ? muteTargetIsMuted
              ? `Unmute ${muteConfirmUser.name}?`
              : `Mute ${muteConfirmUser.name}?`
            : ''
        }
        description={
          muteConfirmUser
            ? muteTargetIsMuted
              ? `This will unmute ${muteConfirmUser.name} immediately so they can chat and speak in live rooms again.`
              : `This will immediately mute ${muteConfirmUser.name} across the HoneyBee app in real time.`
            : ''
        }
        confirmLabel={muteTargetIsMuted ? 'Yes, Unmute User' : 'Yes, Mute User'}
        tone="amber"
        busy={actionBusy}
        onConfirm={() => void handleConfirmMuteToggle()}
        onCancel={() => {
          if (!actionBusy) setMuteConfirmUser(null);
        }}
      />

      {/* Ban / Unban Confirmation Modal */}
      <ConfirmModal
        open={Boolean(banConfirmUser)}
        title={
          banConfirmUser
            ? banTargetIsActive
              ? `Ban ${banConfirmUser.name}?`
              : `Unban & Activate ${banConfirmUser.name}?`
            : ''
        }
        description={
          banConfirmUser
            ? banTargetIsActive
              ? `This will ban ${banConfirmUser.name} and immediately hide their profile from the HoneyBee mobile app.`
              : `This will unban ${banConfirmUser.name} and immediately restore their profile in the HoneyBee mobile app.`
            : ''
        }
        confirmLabel={banTargetIsActive ? 'Yes, Ban User' : 'Yes, Unban & Activate'}
        tone={banTargetIsActive ? 'danger' : 'amber'}
        busy={actionBusy}
        onConfirm={() => void handleConfirmBanToggle()}
        onCancel={() => {
          if (!actionBusy) setBanConfirmUser(null);
        }}
      />

      {/* Delete / Restore Confirmation Modal */}
      <ConfirmModal
        open={Boolean(deleteConfirmUser)}
        title={
          deleteConfirmUser
            ? deleteTargetIsDeleted
              ? `Restore ${deleteConfirmUser.name}?`
              : `Delete ${deleteConfirmUser.name}?`
            : ''
        }
        description={
          deleteConfirmUser
            ? deleteTargetIsDeleted
              ? `Restore ${deleteConfirmUser.name} (ID: ${deleteConfirmUser.uid}) back to Active status in the HoneyBee app?`
              : `Are you sure you want to delete ${deleteConfirmUser.name} (ID: ${deleteConfirmUser.uid})? This marks the account as Deleted in the live database so the HoneyBee app signs them out immediately.`
            : ''
        }
        confirmLabel={deleteTargetIsDeleted ? 'Restore User' : 'Confirm Delete'}
        tone={deleteTargetIsDeleted ? 'amber' : 'danger'}
        busy={actionBusy}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!actionBusy) setDeleteConfirmUser(null);
        }}
      />
    </div>
  );
}
