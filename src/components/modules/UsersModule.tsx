import { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Bot,
  Code2,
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
      toast('info', 'UID copied', uid);
    } catch {
      toast('error', 'Failed to copy UID');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-100">
            Users, Hosts, Ratings &amp; AI Avatar Monitor
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Live registry from <span className="font-mono text-zinc-300">/users</span> &amp;{' '}
            <span className="font-mono text-zinc-300">/ratings</span> with Host Green Tick, AI
            Avatar mode (`auto` | `manual`), and wallet controls.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, UID, email, referral..."
              className="w-full rounded-xl border border-white/[0.08] bg-[#121216] py-2 pl-10 pr-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#121216] p-1 overflow-x-auto">
            {(
              [
                { key: 'all', label: 'All', count: counts.all },
                { key: 'verifiedHosts', label: 'Verified Hosts', count: counts.verifiedHosts },
                { key: 'standard', label: 'Standard Users', count: counts.standard },
                { key: 'aiBots', label: 'AI Chatbots', count: counts.aiBots },
                { key: 'banned', label: 'Banned', count: counts.banned },
                { key: 'online', label: 'Online', count: counts.online },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  filter === tab.key
                    ? tab.key === 'aiBots'
                      ? 'bg-purple-500 text-white font-semibold'
                      : 'bg-amber-500 text-zinc-950 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {tab.label}{' '}
                <span className="font-mono opacity-75 tabular-nums">({tab.count})</span>
              </button>
            ))}
          </div>
        </div>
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
              {users.length === 0 ? 'No users in Firebase yet' : 'No users match this filter'}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {users.length === 0
                ? 'Registered accounts in /users will stream in here automatically.'
                : 'Try clearing your search query or switching the status filter.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] border-collapse text-left">
              <thead>
                <tr className="border-b border-white/[0.08] text-xs font-medium text-zinc-500">
                  <th className="px-5 py-3.5">User / Role</th>
                  <th className="px-4 py-3.5">UID &amp; Referral</th>
                  <th className="px-4 py-3.5">Presence &amp; Avatar</th>
                  <th className="px-4 py-3.5 text-right">Coins &amp; Earnings</th>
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
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <UserAvatar src={user.avatar} name={user.name} size="md" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate font-medium text-zinc-100 max-w-[175px]">
                              {user.name}
                            </p>
                            {user.isVerifiedHost && (
                              <BadgeCheck
                                className="h-3.5 w-3.5 shrink-0 text-emerald-400"
                                aria-label="Verified Host Green Tick"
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
                              <span className="inline-flex items-center gap-1 rounded-md border border-purple-500/35 bg-purple-500/15 px-1.5 py-0.5 text-[10px] font-medium text-purple-300 whitespace-nowrap">
                                <Bot className="h-3 w-3" />
                                AI Bot
                              </span>
                            )}
                            {user.isHost && (
                              <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                                {user.hostTier || 'Host'}
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs text-zinc-500 max-w-[220px]">
                            {user.email || user.phone || formatRelativeTime(user.createdAt)}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={(e) => void handleCopyUid(e, user.uid)}
                        title="Copy UID"
                        className="inline-flex items-center gap-1.5 font-mono text-xs text-zinc-400 hover:text-amber-400 transition-colors"
                      >
                        <span className="max-w-[115px] truncate">{user.uid}</span>
                        <Copy className="h-3 w-3 shrink-0" />
                      </button>
                      <p className="font-mono text-[11px] text-zinc-500">
                        Code: {user.referralCode || '—'}
                      </p>
                    </td>

                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      <div className="space-y-0.5">
                        <span
                          className={
                            user.isOnline ? 'font-medium text-emerald-400' : 'text-zinc-500'
                          }
                        >
                          {user.isOnline ? 'Online' : 'Offline'}
                        </span>
                        {user.isHost && (
                          <p className="font-mono text-[11px] text-purple-300">
                            Avatar: {user.aiAvatarMode.toUpperCase()}
                          </p>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      <p className="text-sm font-semibold text-amber-400">
                        {formatNumber(user.coins)} c
                      </p>
                      {(user.hostEarnedCoins > 0 || user.referralEarnedInr > 0) && (
                        <p className="text-[11px] text-emerald-400">
                          Host: {formatNumber(user.hostEarnedCoins)}c · Ref: ₹
                          {formatNumber(user.referralEarnedInr)}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-3 font-mono text-xs text-zinc-300 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 text-amber-400">
                        <Star className="h-3.5 w-3.5 fill-amber-400" />
                        {user.starRating.toFixed(1)}
                      </span>{' '}
                      <span className="text-zinc-500">({user.ratingCount})</span>
                    </td>

                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      {user.isBanned ? (
                        <span className="font-medium text-rose-400">Banned</span>
                      ) : user.isVerifiedHost ? (
                        <span className="font-medium text-emerald-400">Verified Host</span>
                      ) : user.isVerified ? (
                        <span className="font-medium text-amber-400">Verified</span>
                      ) : (
                        <span className="text-zinc-400">Active</span>
                      )}
                    </td>

                    <td
                      className="px-5 py-3 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedUid(user.uid)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-amber-500/40 hover:text-amber-300 transition-colors"
                        >
                          <SlidersHorizontal className="h-3 w-3" />
                          Inspect
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenRawJson({
                              title: `User: ${user.name}`,
                              path: `users/${user.uid}`,
                              data: user.raw,
                            })
                          }
                          aria-label={`Inspect JSON for ${user.name}`}
                          className="rounded-lg border border-white/[0.08] bg-zinc-900 p-1.5 text-zinc-400 hover:text-amber-400 transition-colors"
                        >
                          <Code2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
