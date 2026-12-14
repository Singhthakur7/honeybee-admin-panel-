import { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Bot,
  Copy,
  MailCheck,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Users,
} from 'lucide-react';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import type { NormalizedUser, RawJsonTarget } from '../../types/honybee';
import { formatNumber, formatRelativeTime } from '../../utils/adapters';
import { UserAvatar } from '../ui/UserAvatar';
import { UserDetailDrawer } from './UserDetailDrawer';

type UserFilter = 'all' | 'verifiedHosts' | 'standard' | 'aiBots' | 'banned' | 'online';

interface UsersModuleProps {
  initialInspectUid?: string | null;
  onClearInspectUid?: () => void;
  onOpenRawJson: (target: RawJsonTarget) => void;
  onPreviewImage: (img: { url: string; caption?: string }) => void;
}

export function UsersModule({
  initialInspectUid,
  onClearInspectUid,
  onOpenRawJson,
  onPreviewImage,
}: UsersModuleProps) {
  const { users, userMap, loading } = useFirebaseData();
  const { toast } = useToast();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<UserFilter>('all');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);

  useEffect(() => {
    if (initialInspectUid) {
      setSelectedUid(initialInspectUid);
      onClearInspectUid?.();
    }
  }, [initialInspectUid, onClearInspectUid]);

  const selectedUser: NormalizedUser | null = selectedUid ? userMap.get(selectedUid) ?? null : null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (filter === 'verifiedHosts' && !(u.isHost || u.isVerifiedHost)) return false;
      if (filter === 'standard' && (u.isHost || u.isVerifiedHost || u.isAiBot)) return false;
      if (filter === 'aiBots' && !u.isAiBot) return false;
      if (filter === 'banned' && !u.isBanned) return false;
      if (filter === 'online' && !u.isOnline) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        u.referralCode.toLowerCase().includes(q)
      );
    });
  }, [users, query, filter]);

  const counts = useMemo(
    () => ({
      all: users.length,
      verifiedHosts: users.filter((u) => u.isHost || u.isVerifiedHost).length,
      standard: users.filter((u) => !u.isHost && !u.isVerifiedHost && !u.isAiBot).length,
      aiBots: users.filter((u) => u.isAiBot).length,
      banned: users.filter((u) => u.isBanned).length,
      online: users.filter((u) => u.isOnline).length,
    }),
    [users]
  );

  const handleCopyUid = async (e: React.MouseEvent, uid: string) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(uid);
      toast('info', 'Account ID copied');
    } catch {
      toast('error', 'Failed to copy Account ID');
    }
  };

  const formatHostTierLabel = (tier: string): string => {
    switch (tier) {
      case 'tier_1':
        return 'Starter Bee';
      case 'tier_2':
        return 'Pro Bee';
      case 'tier_3':
        return 'Elite Bee';
      case 'tier_4':
        return 'Queen Bee Master';
      default:
        return tier || 'Host';
    }
  };

  const renderStatusPill = (user: NormalizedUser) => {
    if (user.isBanned) {
      return (
        <span className="inline-flex items-center rounded-md bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-300">
          Blocked
        </span>
      );
    }
    if (user.isVerifiedHost) {
      return (
        <span className="inline-flex items-center rounded-md bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
          Verified Host
        </span>
      );
    }
    if (user.isVerified) {
      return (
        <span className="inline-flex items-center rounded-md bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
          Verified
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-md bg-white/[0.06] px-2.5 py-0.5 text-xs font-medium text-zinc-300">
        Active
      </span>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-100">
            Users &amp; Profiles
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Search users or hosts, review coin balances, or tap any person to edit profile, coins,
            or host status.
          </p>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, phone, email..."
            className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#121216] py-2 pl-10 pr-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
          />
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/[0.08] bg-[#121216] p-1.5">
        {(
          [
            { key: 'all', label: 'All', count: counts.all },
            { key: 'verifiedHosts', label: 'Hosts', count: counts.verifiedHosts },
            { key: 'standard', label: 'Users', count: counts.standard },
            { key: 'aiBots', label: 'AI Companions', count: counts.aiBots },
            { key: 'banned', label: 'Blocked', count: counts.banned },
            { key: 'online', label: 'Online', count: counts.online },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`min-h-[40px] rounded-xl px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              filter === tab.key
                ? tab.key === 'aiBots'
                  ? 'bg-purple-500 text-white font-semibold'
                  : 'bg-amber-500 text-zinc-950 font-semibold'
                : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
            }`}
          >
            {tab.label} <span className="font-mono opacity-75 tabular-nums">({tab.count})</span>
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
        {loading ? (
          <div className="divide-y divide-white/[0.06]">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="flex items-center gap-4 px-5 py-4">
                <div className="h-10 w-10 animate-pulse rounded-xl bg-white/[0.06]" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-40 animate-pulse rounded bg-white/[0.06]" />
                  <div className="h-3 w-28 animate-pulse rounded bg-white/[0.04]" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <Users className="h-8 w-8 text-zinc-600" />
            <p className="mt-3 text-sm font-medium text-zinc-200">
              {users.length === 0 ? 'No registered users yet' : 'No accounts match this filter'}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {users.length === 0
                ? 'Registered accounts from the HoneyBee app will appear here automatically.'
                : 'Try clearing your search or switching to another filter tab.'}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards (< 768px) */}
            <div className="divide-y divide-white/[0.06] md:hidden">
              {filtered.map((user) => (
                <div
                  key={user.uid}
                  onClick={() => setSelectedUid(user.uid)}
                  className="space-y-3 p-4 active:bg-white/[0.03] transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar src={user.avatar} name={user.name} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate font-semibold text-zinc-100">{user.name}</p>
                          {user.isVerifiedHost && (
                            <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                          )}
                          {user.isVerified && !user.isVerifiedHost && (
                            <ShieldCheck className="h-4 w-4 shrink-0 text-amber-400" />
                          )}
                        </div>
                        <p className="truncate text-xs text-zinc-400">
                          {user.phone || user.email || `Joined ${formatRelativeTime(user.createdAt)}`}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0">{renderStatusPill(user)}</div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#09090B] p-3 text-xs">
                    <div>
                      <p className="text-[11px] text-zinc-500">Coins</p>
                      <p className="mt-0.5 font-mono font-semibold text-amber-400 tabular-nums">
                        {formatNumber(user.coins)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-zinc-500">Status</p>
                      <p
                        className={`mt-0.5 font-medium ${
                          user.isOnline ? 'text-emerald-400' : 'text-zinc-400'
                        }`}
                      >
                        {user.isOnline ? 'Online' : 'Offline'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-zinc-500">Rating</p>
                      <p className="mt-0.5 inline-flex items-center gap-1 font-mono text-zinc-200 tabular-nums">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {user.starRating.toFixed(1)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => setSelectedUid(user.uid)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-300"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      View Details
                    </button>
                    <button
                      type="button"
                      onClick={(e) => void handleCopyUid(e, user.uid)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2 text-xs font-medium text-zinc-300"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy ID
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table (>= 768px) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-white/[0.08] text-xs font-medium text-zinc-400">
                    <th className="px-5 py-3.5">Person</th>
                    <th className="px-4 py-3.5">Contact &amp; Referral</th>
                    <th className="px-4 py-3.5">Presence</th>
                    <th className="px-4 py-3.5 text-right">Coins &amp; Income</th>
                    <th className="px-4 py-3.5">Rating</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-sm">
                  {filtered.map((user) => (
                    <tr
                      key={user.uid}
                      onClick={() => setSelectedUid(user.uid)}
                      className="cursor-pointer hover:bg-white/[0.025] transition-colors"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <UserAvatar src={user.avatar} name={user.name} size="md" />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate font-semibold text-zinc-100 max-w-[180px]">
                                {user.name}
                              </p>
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
                              {user.emailVerified && (
                                <MailCheck
                                  className="h-3.5 w-3.5 shrink-0 text-sky-400"
                                  aria-label="Email Verified"
                                />
                              )}
                              {user.isAiBot && (
                                <span className="inline-flex items-center gap-1 rounded-md bg-purple-500/15 px-1.5 py-0.5 text-[10px] font-medium text-purple-300 whitespace-nowrap">
                                  <Bot className="h-3 w-3" />
                                  AI
                                </span>
                              )}
                              {user.isHost && (
                                <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                  {formatHostTierLabel(user.hostTier)}
                                </span>
                              )}
                            </div>
                            <p className="truncate text-xs text-zinc-500 max-w-[220px]">
                              Joined {formatRelativeTime(user.createdAt)}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="truncate text-xs font-medium text-zinc-200 max-w-[190px]">
                          {user.phone || user.email || 'No contact info'}
                        </p>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-zinc-500">
                          <span>Code: {user.referralCode || '—'}</span>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={(e) => void handleCopyUid(e, user.uid)}
                            className="inline-flex items-center gap-1 text-zinc-400 hover:text-amber-400 transition-colors"
                          >
                            <span>Copy ID</span>
                            <Copy className="h-2.5 w-2.5 shrink-0" />
                          </button>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                        <span
                          className={
                            user.isOnline ? 'font-medium text-emerald-400' : 'text-zinc-500'
                          }
                        >
                          {user.isOnline ? 'Online' : 'Offline'}
                        </span>
                        {user.isHost && (
                          <p className="text-[11px] text-purple-300">
                            AI Reply: {user.aiAvatarMode === 'auto' ? 'Auto' : 'Manual'}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <p className="text-sm font-semibold text-amber-400">
                          {formatNumber(user.coins)} Coins
                        </p>
                        {(user.hostEarnedCoins > 0 || user.referralEarnedInr > 0) && (
                          <p className="text-[11px] text-emerald-400">
                            Host: {formatNumber(user.hostEarnedCoins)}c · Ref: ₹
                            {formatNumber(user.referralEarnedInr)}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5 font-mono text-xs text-zinc-300 whitespace-nowrap tabular-nums">
                        <span className="inline-flex items-center gap-1 text-amber-400">
                          <Star className="h-3.5 w-3.5 fill-amber-400" />
                          {user.starRating.toFixed(1)}
                        </span>{' '}
                        <span className="text-zinc-500">({user.ratingCount})</span>
                      </td>

                      <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                        {renderStatusPill(user)}
                      </td>

                      <td
                        className="px-5 py-3.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedUid(user.uid)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/25 transition-colors"
                        >
                          <SlidersHorizontal className="h-3 w-3" />
                          View Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <UserDetailDrawer
        user={selectedUser}
        onClose={() => setSelectedUid(null)}
        onOpenRawJson={onOpenRawJson}
        onPreviewImage={onPreviewImage}
      />
    </div>
  );
}
