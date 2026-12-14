import { useMemo, useState } from 'react';
import { PhoneCall, PhoneOff, Search, Video } from 'lucide-react';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import type { NormalizedCall, RawJsonTarget } from '../../types/honybee';
import { formatTimestamp } from '../../utils/adapters';
import { ConfirmModal } from '../ui/ConfirmModal';
import { UserAvatar } from '../ui/UserAvatar';

type CallFilter = 'all' | 'live' | 'history';

interface CallsModuleProps {
  onOpenRawJson: (target: RawJsonTarget) => void;
}

export function CallsModule(_props: CallsModuleProps) {
  const { calls, liveCallsCount, userMap, forceEndCall } = useFirebaseData();
  const { toast } = useToast();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CallFilter>('all');
  const [callToEnd, setCallToEnd] = useState<NormalizedCall | null>(null);
  const [busy, setBusy] = useState(false);

  const historyCount = calls.length - liveCallsCount;

  const filteredCalls = useMemo(() => {
    const q = query.trim().toLowerCase();
    return calls.filter((call) => {
      if (filter === 'live' && !call.isLive) return false;
      if (filter === 'history' && call.isLive) return false;
      if (!q) return true;
      const callerName = userMap.get(call.callerId)?.name.toLowerCase() ?? '';
      const receiverName = userMap.get(call.receiverId)?.name.toLowerCase() ?? '';
      return (
        callerName.includes(q) ||
        receiverName.includes(q) ||
        call.callerId.toLowerCase().includes(q) ||
        call.receiverId.toLowerCase().includes(q) ||
        call.status.toLowerCase().includes(q) ||
        call.callType.toLowerCase().includes(q) ||
        call.source.toLowerCase().includes(q)
      );
    });
  }, [calls, filter, query, userMap]);

  const handleForceEnd = async () => {
    if (!callToEnd) return;
    setBusy(true);
    try {
      await forceEndCall(callToEnd);
      toast('success', 'Live call ended', 'The stuck call session has been cleared.');
      setCallToEnd(null);
    } catch {
      toast('error', 'Could not end call', 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-100">
            Voice &amp; Video Calls
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Monitor ongoing calls, check call durations, or disconnect any stuck session.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search caller or receiver..."
              className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#121216] py-2 pl-10 pr-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/[0.08] bg-[#121216] p-1">
            {(
              [
                { key: 'all', label: 'All', count: calls.length },
                { key: 'live', label: 'Live', count: liveCallsCount },
                { key: 'history', label: 'Past', count: historyCount },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  filter === tab.key
                    ? 'bg-amber-500 text-zinc-950 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {tab.label} <span className="font-mono opacity-75 tabular-nums">({tab.count})</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Calls List (Mobile Stacked Cards + Desktop Table) */}
      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
        {filteredCalls.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.08] bg-zinc-900 text-zinc-500">
              <PhoneCall className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-display text-base font-semibold text-zinc-100">
              {calls.length === 0 ? 'No Calls Recorded Yet' : 'No Calls Match This Filter'}
            </h3>
            <p className="mt-1.5 max-w-md text-sm text-zinc-400">
              {calls.length === 0
                ? 'Active voice and video calls and past call logs will appear here automatically.'
                : 'Try switching tabs or clearing your search.'}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards (< 768px) */}
            <div className="divide-y divide-white/[0.06] md:hidden">
              {filteredCalls.map((call) => {
                const caller = userMap.get(call.callerId);
                const receiver = userMap.get(call.receiverId);
                const callerName = caller?.name || 'Caller';
                const receiverName = receiver?.name || 'Receiver';

                return (
                  <div key={call.rawPath} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-2 min-w-0">
                        <div className="flex items-center gap-2">
                          <UserAvatar src={caller?.avatar} name={callerName} size="sm" />
                          <span className="truncate text-sm font-semibold text-zinc-100">
                            {callerName}
                          </span>
                          <span className="text-xs text-zinc-500">→</span>
                          <span className="truncate text-sm font-medium text-zinc-200">
                            {receiverName}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 tabular-nums">
                          {call.callType === 'video' ? 'Video Call' : 'Voice Call'} ·{' '}
                          {call.duration || '—'} · {formatTimestamp(call.startedAt)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold ${
                          call.isLive
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : call.status.toLowerCase().includes('missed')
                              ? 'bg-rose-500/15 text-rose-300'
                              : 'bg-white/[0.06] text-zinc-300'
                        }`}
                      >
                        {call.isLive ? 'Live' : call.status}
                      </span>
                    </div>

                    {call.isLive && (
                      <button
                        type="button"
                        onClick={() => setCallToEnd(call)}
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3 py-2 text-xs font-semibold text-rose-300"
                      >
                        <PhoneOff className="h-3.5 w-3.5" />
                        End Live Call
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Table (>= 768px) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-white/[0.08] text-xs font-medium text-zinc-400">
                    <th className="px-5 py-3.5">Caller</th>
                    <th className="px-4 py-3.5">Receiver</th>
                    <th className="px-4 py-3.5">Type</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5">Duration</th>
                    <th className="px-4 py-3.5">Date &amp; Time</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-sm">
                  {filteredCalls.map((call) => {
                    const caller = userMap.get(call.callerId);
                    const receiver = userMap.get(call.receiverId);
                    const callerName = caller?.name || 'Caller';
                    const receiverName = receiver?.name || 'Receiver';

                    return (
                      <tr key={call.rawPath} className="hover:bg-white/[0.02] transition-colors">
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-2.5">
                            <UserAvatar src={caller?.avatar} name={callerName} size="sm" />
                            <p className="truncate max-w-[150px] font-medium text-zinc-100">
                              {callerName}
                            </p>
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <UserAvatar src={receiver?.avatar} name={receiverName} size="sm" />
                            <p className="truncate max-w-[150px] font-medium text-zinc-100">
                              {receiverName}
                            </p>
                          </div>
                        </td>

                        <td className="px-4 py-3 text-xs whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 font-medium text-zinc-200">
                            {call.callType === 'video' ? (
                              <Video className="h-3.5 w-3.5 text-amber-400" />
                            ) : (
                              <PhoneCall className="h-3.5 w-3.5 text-emerald-400" />
                            )}
                            {call.callType === 'video' ? 'Video Call' : 'Voice Call'}
                          </span>
                        </td>

                        <td className="px-4 py-3 max-w-[200px]">
                          <p
                            className={`truncate text-xs font-medium ${
                              call.isLive
                                ? 'text-emerald-400'
                                : call.status.toLowerCase().includes('missed')
                                  ? 'text-rose-400'
                                  : 'text-zinc-200'
                            }`}
                          >
                            {call.status}
                          </p>
                        </td>

                        <td className="px-4 py-3 font-mono text-xs text-zinc-300 tabular-nums whitespace-nowrap">
                          {call.duration || '—'}
                        </td>

                        <td className="px-4 py-3 text-xs text-zinc-400 tabular-nums whitespace-nowrap">
                          {formatTimestamp(call.startedAt)}
                        </td>

                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          {call.isLive ? (
                            <button
                              type="button"
                              onClick={() => setCallToEnd(call)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/12 px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 transition-colors"
                            >
                              <PhoneOff className="h-3.5 w-3.5" />
                              End Call
                            </button>
                          ) : (
                            <span className="text-xs text-zinc-500">Completed</span>
                          )}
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

      <ConfirmModal
        open={Boolean(callToEnd)}
        title="End Live Call?"
        description="This immediately ends the stuck call session so both people can make new calls."
        confirmLabel="End Call"
        tone="danger"
        busy={busy}
        onConfirm={() => void handleForceEnd()}
        onCancel={() => setCallToEnd(null)}
      />
    </div>
  );
}
