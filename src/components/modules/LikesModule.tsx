import { useMemo, useState } from 'react';
import { ArrowRight, Heart, Search, Trash2, Trophy } from 'lucide-react';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import type { NormalizedLike, RawJsonTarget } from '../../types/honybee';
import { formatNumber, formatTimestamp } from '../../utils/adapters';
import { ConfirmModal } from '../ui/ConfirmModal';
import { UserAvatar } from '../ui/UserAvatar';

interface LikesModuleProps {
  onInspectUser: (uid: string) => void;
  onOpenRawJson: (target: RawJsonTarget) => void;
}

export function LikesModule({ onInspectUser }: LikesModuleProps) {
  const { likes, userMap, deleteLike } = useFirebaseData();
  const { toast } = useToast();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'mutual'>('all');
  const [pendingDelete, setPendingDelete] = useState<NormalizedLike | null>(null);
  const [busy, setBusy] = useState(false);

  const mutualCount = useMemo(
    () => Math.floor(likes.filter((l) => l.isMutual).length / 2),
    [likes]
  );

  const filteredLikes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return likes.filter((entry) => {
      if (filter === 'mutual' && !entry.isMutual) return false;
      if (!q) return true;
      const fromName = userMap.get(entry.fromUid)?.name.toLowerCase() ?? '';
      const toName = userMap.get(entry.toUid)?.name.toLowerCase() ?? '';
      return (
        fromName.includes(q) ||
        toName.includes(q) ||
        entry.fromUid.toLowerCase().includes(q) ||
        entry.toUid.toLowerCase().includes(q)
      );
    });
  }, [likes, filter, query, userMap]);

  const leaderboard = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of likes) {
      counts.set(entry.toUid, (counts.get(entry.toUid) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([uid, count]) => ({ uid, count, user: userMap.get(uid) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [likes, userMap]);

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setBusy(true);
    try {
      await deleteLike(pendingDelete.rawPath);
      toast('success', 'Like removed');
      setPendingDelete(null);
    } catch {
      toast('error', 'Failed to remove like');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-100">
            Likes &amp; Matches
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            See who liked whom across the app ·{' '}
            <span className="font-mono text-amber-400 font-semibold tabular-nums">
              {formatNumber(mutualCount)}
            </span>{' '}
            mutual matches.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search user name..."
              className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#121216] py-2 pl-10 pr-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#121216] p-1">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`min-h-[38px] flex-1 sm:flex-none rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                filter === 'all'
                  ? 'bg-amber-500 text-zinc-950 font-semibold'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              All ({likes.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('mutual')}
              className={`min-h-[38px] flex-1 sm:flex-none rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                filter === 'mutual'
                  ? 'bg-amber-500 text-zinc-950 font-semibold'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Mutual ({likes.filter((l) => l.isMutual).length})
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Main Likes List (Mobile Cards + Desktop Table) */}
        <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216] xl:col-span-8">
          {filteredLikes.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <Heart className="h-8 w-8 text-zinc-600" />
              <p className="mt-3 text-sm font-medium text-zinc-200">
                {likes.length === 0 ? 'No likes recorded yet' : 'No matching likes'}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Like activity from users appears here automatically.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Stacked Cards (< 768px) */}
              <div className="divide-y divide-white/[0.06] md:hidden">
                {filteredLikes.map((entry) => {
                  const fromUser = userMap.get(entry.fromUid);
                  const toUser = userMap.get(entry.toUid);
                  const fromName = fromUser?.name || 'Member';
                  const toName = toUser?.name || 'Member';

                  return (
                    <div key={entry.rawPath} className="space-y-2.5 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() => onInspectUser(entry.fromUid)}
                            className="flex items-center gap-2 min-w-0 text-left"
                          >
                            <UserAvatar src={fromUser?.avatar} name={fromName} size="sm" />
                            <span className="truncate text-sm font-semibold text-zinc-100 max-w-[100px]">
                              {fromName}
                            </span>
                          </button>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                          <button
                            type="button"
                            onClick={() => onInspectUser(entry.toUid)}
                            className="truncate text-sm font-medium text-zinc-200 max-w-[100px]"
                          >
                            {toName}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => setPendingDelete(entry)}
                          aria-label="Remove like"
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-500/25 bg-rose-500/10 text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between text-xs">
                        {entry.isMutual ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-400">
                            <Heart className="h-3 w-3 fill-amber-400" />
                            Mutual Match
                          </span>
                        ) : (
                          <span className="text-zinc-500">One-way Like</span>
                        )}
                        <span className="text-zinc-400 tabular-nums">
                          {formatTimestamp(entry.timestamp)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table (>= 768px) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-xs font-medium text-zinc-400">
                      <th className="px-5 py-3.5">From</th>
                      <th className="px-2 py-3.5" aria-label="Direction" />
                      <th className="px-4 py-3.5">Liked</th>
                      <th className="px-4 py-3.5">Match</th>
                      <th className="px-4 py-3.5">Date &amp; Time</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] text-sm">
                    {filteredLikes.map((entry) => {
                      const fromUser = userMap.get(entry.fromUid);
                      const toUser = userMap.get(entry.toUid);
                      const fromName = fromUser?.name || 'Member';
                      const toName = toUser?.name || 'Member';

                      return (
                        <tr key={entry.rawPath} className="hover:bg-white/[0.02] transition-colors">
                          <td className="px-5 py-3">
                            <button
                              type="button"
                              onClick={() => onInspectUser(entry.fromUid)}
                              className="flex items-center gap-2.5 text-left hover:text-amber-300"
                            >
                              <UserAvatar src={fromUser?.avatar} name={fromName} size="sm" />
                              <span className="truncate max-w-[140px] font-medium text-zinc-100">
                                {fromName}
                              </span>
                            </button>
                          </td>

                          <td className="px-2 py-3 text-zinc-600">
                            <ArrowRight className="h-3.5 w-3.5" />
                          </td>

                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => onInspectUser(entry.toUid)}
                              className="flex items-center gap-2.5 text-left hover:text-amber-300"
                            >
                              <UserAvatar src={toUser?.avatar} name={toName} size="sm" />
                              <span className="truncate max-w-[140px] font-medium text-zinc-100">
                                {toName}
                              </span>
                            </button>
                          </td>

                          <td className="px-4 py-3 text-xs whitespace-nowrap">
                            {entry.isMutual ? (
                              <span className="inline-flex items-center gap-1.5 font-medium text-amber-400">
                                <Heart className="h-3.5 w-3.5 fill-amber-400" />
                                Mutual Match
                              </span>
                            ) : (
                              <span className="text-zinc-500">One-way Like</span>
                            )}
                          </td>

                          <td className="px-4 py-3 text-xs text-zinc-400 tabular-nums whitespace-nowrap">
                            {formatTimestamp(entry.timestamp)}
                          </td>

                          <td className="px-5 py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setPendingDelete(entry)}
                              aria-label="Remove like entry"
                              className="rounded-lg border border-rose-500/25 bg-rose-500/10 p-1.5 text-rose-400 hover:bg-rose-500/20"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        {/* Top Most-Liked Leaderboard */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#121216] xl:col-span-4 h-fit">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-400" />
              <h3 className="font-display text-sm font-semibold text-zinc-100">
                Most-Liked Profiles
              </h3>
            </div>
            <span className="text-xs text-zinc-500">Top 8</span>
          </div>

          {leaderboard.length === 0 ? (
            <div className="px-5 py-12 text-center text-xs text-zinc-500">
              Rankings appear once profiles receive likes.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {leaderboard.map((item, idx) => (
                <button
                  key={item.uid}
                  type="button"
                  onClick={() => onInspectUser(item.uid)}
                  className="flex min-h-[54px] w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-white/[0.025] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-5 font-mono text-xs font-semibold text-zinc-500 tabular-nums">
                      #{idx + 1}
                    </span>
                    <UserAvatar
                      src={item.user?.avatar}
                      name={item.user?.name || 'Member'}
                      size="sm"
                    />
                    <p className="truncate text-sm font-medium text-zinc-100">
                      {item.user?.name || 'Member'}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-rose-400 tabular-nums shrink-0">
                    {formatNumber(item.count)} likes
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Remove Like Entry?"
        description="This permanently removes the like record from the app."
        confirmLabel="Remove Like"
        tone="danger"
        busy={busy}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
