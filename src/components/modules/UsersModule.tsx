import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  BadgeCheck,
  Ban,
  Bot,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  Search,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import type { NormalizedUser, RawJsonTarget } from '../../types/honybee';
import { formatNumber, formatTimestamp } from '../../utils/adapters';
import { toSafeErrorMessage } from '../../utils/apiError';
import { ConfirmModal } from '../ui/ConfirmModal';
import { UserAvatar } from '../ui/UserAvatar';
import {
  getUserRawString,
  getUserStatus,
  QuickEditUserModal,
} from './QuickEditUserModal';
import { UserDetailDrawer } from './UserDetailDrawer';

type UserFilter = 'all' | 'active' | 'hosts' | 'bannedInactive';
type PageSizeOption = 25 | 50 | 100;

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
  const { users, userMap, hostWithdrawals, loading, setUserBanState, deleteUser } =
    useFirebaseData();
  const { toast } = useToast();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<UserFilter>('all');
  const [pageSize, setPageSize] = useState<PageSizeOption>(25);
  const [page, setPage] = useState(1);

  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [banConfirmUser, setBanConfirmUser] = useState<NormalizedUser | null>(null);
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<NormalizedUser | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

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

  const selectedUser: NormalizedUser | null = selectedUid ? userMap.get(selectedUid) ?? null : null;
  const editingUser: NormalizedUser | null = editingUid ? userMap.get(editingUid) ?? null : null;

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
    let hosts = 0;
    let bannedInactive = 0;
    users.forEach((u) => {
      const st = getUserStatus(u);
      if (st === 'active') active += 1;
      else bannedInactive += 1;
      if (u.isHost || u.isVerifiedHost) hosts += 1;
    });
    return {
      all: users.length,
      active,
      hosts,
      bannedInactive,
    };
  }, [users]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      const st = getUserStatus(u);
      if (filter === 'active' && st !== 'active') return false;
      if (filter === 'hosts' && !(u.isHost || u.isVerifiedHost)) return false;
      if (filter === 'bannedInactive' && st === 'active') return false;

      if (!q) return true;
      const nickname = getUserRawString(u.raw, ['nickname', 'nickName', 'username', 'handle']);
      const city = getUserRawString(u.raw, ['city', 'location', 'town']);
      return (
        u.name.toLowerCase().includes(q) ||
        nickname.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        u.referralCode.toLowerCase().includes(q) ||
        city.toLowerCase().includes(q)
      );
    });
  }, [users, query, filter]);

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

  const handleExportExcel = () => {
    if (filtered.length === 0) {
      toast('info', 'No users to export for the current filter');
      return;
    }

    const rows = filtered.map((u, idx) => {
      const nickname = getUserRawString(u.raw, ['nickname', 'nickName', 'username', 'handle']);
      const city = getUserRawString(u.raw, ['city', 'location', 'town', 'state']);
      const st = getUserStatus(u);
      const roleLabel =
        u.isHost || u.isVerifiedHost ? 'Host' : u.isAiBot ? 'AI Companion' : 'User';
      const contact = [u.phone, u.email].filter(Boolean).join(' / ') || '—';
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
        'Email / Phone': contact,
        City: city || '—',
        Role: roleLabel,
        Coins: Math.round(u.coins || 0),
        'Income / Earnings (Coins)': totalEarnedCoins,
        'Income / Earnings (INR)': totalIncomeInr,
        'Withdrawals (INR)': withdrawnInr,
        Status: st === 'banned' ? 'Banned' : st === 'inactive' ? 'Inactive' : 'Active',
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
        { wch: 16 },
        { wch: 12 },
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
      // Clean UTF-8 CSV fallback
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

  const handleConfirmBanToggle = async () => {
    if (!banConfirmUser) return;
    const currentStatus = getUserStatus(banConfirmUser);
    const shouldBan = currentStatus === 'active';
    setActionBusy(true);
    try {
      await setUserBanState(
        banConfirmUser.uid,
        shouldBan,
        shouldBan ? banConfirmUser.banReason || 'Banned by Admin' : ''
      );
      toast(
        'success',
        shouldBan ? 'User banned & hidden in app' : 'User activated & restored',
        shouldBan
          ? `${banConfirmUser.name} is now banned and hidden from the HoneyBee mobile app grid.`
          : `${banConfirmUser.name} is active again in the HoneyBee mobile app.`
      );
      setBanConfirmUser(null);
    } catch (err) {
      toast('error', 'Status update failed', toSafeErrorMessage(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmUser) return;
    setActionBusy(true);
    try {
      await deleteUser(deleteConfirmUser.uid);
      toast('success', 'User deleted', `Permanently removed ${deleteConfirmUser.name}.`);
      if (selectedUid === deleteConfirmUser.uid) setSelectedUid(null);
      if (editingUid === deleteConfirmUser.uid) setEditingUid(null);
      setDeleteConfirmUser(null);
    } catch (err) {
      toast('error', 'Delete failed', toSafeErrorMessage(err));
    } finally {
      setActionBusy(false);
    }
  };

  const renderStatusPill = (user: NormalizedUser) => {
    const st = getUserStatus(user);
    if (st === 'banned') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-300">
          <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
          Banned
        </span>
      );
    }
    if (st === 'inactive') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
          Inactive
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        Active
      </span>
    );
  };

  const banTargetIsActive = banConfirmUser ? getUserStatus(banConfirmUser) === 'active' : true;

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-100">
            Users &amp; Profiles
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Search, filter, export, edit, ban, or manage every registered user and host in real time.
          </p>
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
              placeholder="Search Name, Nickname, User ID, Email, or Phone..."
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
              <option value="hosts">Hosts ({counts.hosts})</option>
              <option value="bannedInactive">Banned / Inactive ({counts.bannedInactive})</option>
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

        {/* Mobile slide helper + quick summary */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5 text-xs text-zinc-400">
          <span className="font-mono tabular-nums">
            Showing <strong className="text-zinc-200">{startIndex}</strong>–
            <strong className="text-zinc-200">{endIndex}</strong> of{' '}
            <strong className="text-zinc-200">{filtered.length}</strong> users
          </span>
          <span className="text-[11px] text-amber-300/80 md:hidden">
            Slide table left/right to inspect all columns →
          </span>
        </div>
      </div>

      {/* Main Horizontally Scrollable List / Table View */}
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
              {users.length === 0 ? 'No registered users yet' : 'No accounts match your search or filter'}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {users.length === 0
                ? 'Registered accounts from the HoneyBee app will appear here automatically.'
                : 'Try clearing your search term or selecting All Users.'}
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto [-webkit-overflow-scrolling:touch]">
              <table className="w-full min-w-[1260px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-white/[0.08] bg-[#0C0F17] text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    <th className="sticky left-0 z-20 w-[50px] bg-[#0C0F17] px-3.5 py-3.5 text-center">
                      #
                    </th>
                    <th className="sticky left-[50px] z-20 min-w-[148px] bg-[#0C0F17] px-3.5 py-3.5 shadow-[6px_0_12px_-6px_rgba(0,0,0,0.75)]">
                      User ID
                    </th>
                    <th className="min-w-[235px] px-4 py-3.5">User</th>
                    <th className="px-4 py-3.5">Role</th>
                    <th className="px-4 py-3.5 text-right">Coins</th>
                    <th className="px-4 py-3.5 text-right">Income / Earnings</th>
                    <th className="px-4 py-3.5 text-right">Withdrawals</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5">Joined Date</th>
                    <th className="px-4 py-3.5 text-right">Quick Actions</th>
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
                    const st = getUserStatus(user);
                    const isHostRole = user.isHost || user.isVerifiedHost;
                    const totalIncomeInr = Math.round(
                      (user.hostWalletInr || 0) + (user.referralEarnedInr || 0)
                    );
                    const totalEarnedCoins = Math.round(
                      user.hostTotalEarnedCoins || user.hostEarnedCoins || 0
                    );
                    const withdrawnInr = Math.round(getWithdrawnAmount(user));

                    return (
                      <tr
                        key={user.uid}
                        className="group hover:bg-white/[0.025] transition-colors"
                      >
                        {/* 1. Serial # (Sticky Left) */}
                        <td className="sticky left-0 z-10 w-[50px] bg-[#10131C] group-hover:bg-[#151924] px-3.5 py-3.5 text-center font-mono text-xs text-zinc-500 tabular-nums transition-colors">
                          {serialNo}
                        </td>

                        {/* 2. User ID (Sticky Left Identifier + Mobile Name hint) */}
                        <td className="sticky left-[50px] z-10 max-w-[165px] bg-[#10131C] group-hover:bg-[#151924] px-3.5 py-3.5 shadow-[6px_0_12px_-6px_rgba(0,0,0,0.75)] transition-colors">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingUid(user.uid)}
                              title={`Edit ${user.name} (${user.uid})`}
                              className="truncate font-mono text-xs font-semibold text-amber-300 hover:text-amber-200 hover:underline text-left"
                            >
                              {user.uid.length > 12 ? `${user.uid.slice(0, 12)}…` : user.uid}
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
                          <p className="mt-0.5 truncate text-[11px] font-medium text-zinc-400 md:hidden">
                            {user.name}
                          </p>
                        </td>

                        {/* 3. User (Avatar + Name + Nickname + Email/Phone) */}
                        <td className="px-4 py-3.5">
                          <button
                            type="button"
                            onClick={() => setSelectedUid(user.uid)}
                            className="flex items-center gap-3 text-left min-w-0 group/user"
                          >
                            <UserAvatar src={user.avatar} name={user.name} size="md" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-semibold text-zinc-100 group-hover/user:text-amber-300 transition-colors max-w-[170px]">
                                  {user.name}
                                </span>
                                {user.isVerifiedHost && (
                                  <BadgeCheck
                                    className="h-3.5 w-3.5 shrink-0 text-emerald-400"
                                    aria-label="Verified Host"
                                  />
                                )}
                                {user.isVerified && !user.isVerifiedHost && (
                                  <ShieldCheck
                                    className="h-3.5 w-3.5 shrink-0 text-amber-400"
                                    aria-label="Verified"
                                  />
                                )}
                              </div>
                              {nickname && (
                                <p className="truncate text-[11px] text-amber-300/80 max-w-[190px]">
                                  @{nickname}
                                  {city ? ` · ${city}` : ''}
                                </p>
                              )}
                              <p className="truncate text-xs text-zinc-400 max-w-[200px]">
                                {user.phone || user.email || (city ? city : 'No contact info')}
                              </p>
                            </div>
                          </button>
                        </td>

                        {/* 4. Role */}
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            {isHostRole ? (
                              <span className="inline-flex items-center rounded-md border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
                                Host
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-md border border-white/[0.08] bg-white/[0.05] px-2.5 py-0.5 text-xs font-medium text-zinc-300">
                                User
                              </span>
                            )}
                            {user.isAiBot && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-purple-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-purple-300">
                                <Bot className="h-3 w-3" />
                                AI
                              </span>
                            )}
                          </div>
                        </td>

                        {/* 5. Coins */}
                        <td className="px-4 py-3.5 text-right font-mono text-sm font-semibold text-amber-400 tabular-nums whitespace-nowrap">
                          {formatNumber(user.coins)}
                        </td>

                        {/* 6. Income / Earnings */}
                        <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                          <p className="font-semibold text-emerald-400">
                            ₹{formatNumber(totalIncomeInr)}
                          </p>
                          <p className="text-[11px] text-zinc-400">
                            {formatNumber(totalEarnedCoins)} coins
                          </p>
                        </td>

                        {/* 7. Withdrawals */}
                        <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-zinc-200 tabular-nums whitespace-nowrap">
                          ₹{formatNumber(withdrawnInr)}
                        </td>

                        {/* 8. Status */}
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          {renderStatusPill(user)}
                        </td>

                        {/* 9. Joined Date */}
                        <td className="px-4 py-3.5 font-mono text-xs text-zinc-400 tabular-nums whitespace-nowrap">
                          {user.createdAt ? formatTimestamp(user.createdAt) : '—'}
                        </td>

                        {/* 10. Inline Quick Actions */}
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingUid(user.uid)}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/15 px-2.5 py-1 text-xs font-semibold text-sky-300 hover:bg-sky-500/25 transition-colors"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </button>

                            <button
                              type="button"
                              onClick={() => setBanConfirmUser(user)}
                              className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                                st === 'active'
                                  ? 'border-amber-500/30 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                                  : 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                              }`}
                            >
                              {st === 'active' ? (
                                <>
                                  <Ban className="h-3.5 w-3.5" />
                                  Ban
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Unban
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => setDeleteConfirmUser(user)}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/12 px-2.5 py-1 text-xs font-semibold text-rose-300 hover:bg-rose-500/25 transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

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

      {/* Quick Edit Modal */}
      <QuickEditUserModal
        user={editingUser}
        onClose={() => setEditingUid(null)}
        onOpenFullDrawer={(uid) => setSelectedUid(uid)}
      />

      {/* Full Profile Drawer (Avatar, Push, Persona Gallery, Ratings) */}
      <UserDetailDrawer
        user={selectedUser}
        onClose={() => setSelectedUid(null)}
        onOpenRawJson={onOpenRawJson}
        onPreviewImage={onPreviewImage}
      />

      {/* Ban / Unban Confirmation Modal */}
      <ConfirmModal
        open={Boolean(banConfirmUser)}
        title={
          banConfirmUser
            ? banTargetIsActive
              ? `Ban ${banConfirmUser.name}?`
              : `Activate / Unban ${banConfirmUser.name}?`
            : ''
        }
        description={
          banConfirmUser
            ? banTargetIsActive
              ? `This will ban ${banConfirmUser.name} and immediately hide their profile from the HoneyBee mobile app Users Grid.`
              : `This will restore ${banConfirmUser.name} to Active status so their profile appears in the HoneyBee mobile app again.`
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

      {/* Strict Delete Confirmation Modal */}
      <ConfirmModal
        open={Boolean(deleteConfirmUser)}
        title={deleteConfirmUser ? `Permanently Delete ${deleteConfirmUser.name}?` : ''}
        description={
          deleteConfirmUser
            ? `Are you sure you want to permanently delete ${deleteConfirmUser.name} (ID: ${deleteConfirmUser.uid})? This removes the user record from the live database and cannot be undone.`
            : ''
        }
        confirmLabel="Delete Permanently"
        tone="danger"
        busy={actionBusy}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!actionBusy) setDeleteConfirmUser(null);
        }}
      />
    </div>
  );
}
