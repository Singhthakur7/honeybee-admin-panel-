import { useMemo, useState } from 'react';
import { Code2, PhoneCall, PhoneOff, Search, Video } from 'lucide-react';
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

export function CallsModule({ onOpenRawJson }: CallsModuleProps) {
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
      toast('success', 'Live call cleared', `Removed /${callToEnd.rawPath}`);
      setCallToEnd(null);
    } catch (err) {
      toast('error', 'Failed to clear live call', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-100">
            Calls Monitor &amp; Call History
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Combines live sessions from <span className="font-mono text-zinc-300">/calls</span>,
            saved logs from <span className="font-mono text-zinc-300">/callLogs</span> &amp;{' '}
            <span className="font-mono text-zinc-300">/callHistory</span>, and extracted call
            records from <span className="font-mono text-zinc-300">/chats</span>.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search caller, receiver, status..."
              className="w-full rounded-xl border border-white/[0.08] bg-[#121216] py-2 pl-10 pr-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#121216] p-1">
            {(
              [
                { key: 'all', label: 'All Calls', count: calls.length },
                { key: 'live', label: 'Live Active', count: liveCallsCount },
                { key: 'history', label: 'Past & Chat Logs', count: historyCount },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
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

      {/* Unified Call Table */}
      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
        {filteredCalls.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.08] bg-zinc-900 text-zinc-500">
              <PhoneCall className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-display text-base font-semibold text-zinc-100">
              {calls.length === 0 ? 'No Calls or Call Logs Found' : 'No Calls Match This Filter'}
            </h3>
            <p className="mt-1.5 max-w-md text-sm text-zinc-400">
              {calls.length === 0
                ? 'Active calls in /calls, saved logs in /callLogs or /callHistory, and call messages inside /chats will appear here automatically.'
                : 'Try switching tabs or clearing your search query.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left">
              <thead>
                <tr className="border-b border-white/[0.08] text-xs font-medium text-zinc-500">
                  <th className="px-5 py-3.5">Caller</th>
                  <th className="px-4 py-3.5">Receiver</th>
                  <th className="px-4 py-3.5">Call Type</th>
                  <th className="px-4 py-3.5">Status / Details</th>
                  <th className="px-4 py-3.5">Duration</th>
                  <th className="px-4 py-3.5">Date / Time</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {filteredCalls.map((call) => {
                  const caller = userMap.get(call.callerId);
                  const receiver = userMap.get(call.receiverId);
                  const callerName = caller?.name || call.callerId || 'Unknown Caller';
                  const receiverName = receiver?.name || call.receiverId || 'Unknown Receiver';

                  return (
                    <tr key={call.rawPath} className="hover:bg-white/[0.02] transition-colors">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar src={caller?.avatar} name={callerName} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate max-w-[150px] font-medium text-zinc-100">
                              {callerName}
                            </p>
                            {call.callerId && (
                              <p className="truncate max-w-[130px] font-mono text-[11px] text-zinc-500">
                                {call.callerId}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar src={receiver?.avatar} name={receiverName} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate max-w-[150px] font-medium text-zinc-100">
                              {receiverName}
                            </p>
                            {call.receiverId && (
                              <p className="truncate max-w-[130px] font-mono text-[11px] text-zinc-500">
                                {call.receiverId}
                              </p>
                            )}
                          </div>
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

                      <td className="px-4 py-3 max-w-[230px]">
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
                        <p className="mt-0.5 font-mono text-[11px] text-zinc-500">/{call.source}</p>
                      </td>

                      <td className="px-4 py-3 font-mono text-xs text-zinc-300 tabular-nums whitespace-nowrap">
                        {call.duration || '—'}
                      </td>

                      <td className="px-4 py-3 font-mono text-xs text-zinc-400 tabular-nums whitespace-nowrap">
                        {formatTimestamp(call.startedAt)}
                      </td>

                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {call.isLive && (
                            <button
                              type="button"
                              onClick={() => setCallToEnd(call)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/12 px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 transition-colors"
                            >
                              <PhoneOff className="h-3.5 w-3.5" />
                              Force Clear Live Call
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onOpenRawJson({
                                title: `Call Record: ${call.id}`,
                                path: call.rawPath,
                                data: call.raw,
                              })
                            }
                            aria-label="Inspect call JSON"
                            className="rounded-lg border border-white/[0.08] bg-zinc-900 p-1.5 text-zinc-400 hover:text-amber-400"
                          >
                            <Code2 className="h-3.5 w-3.5" />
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
      </section>

      <ConfirmModal
        open={Boolean(callToEnd)}
        title="Force Clear Live Call?"
        description={
          callToEnd
            ? `This removes signaling node /${callToEnd.rawPath} so stuck HoneyBee clients disconnect immediately.`
            : ''
        }
        confirmLabel="Force Clear Call"
        tone="danger"
        busy={busy}
        onConfirm={() => void handleForceEnd()}
        onCancel={() => setCallToEnd(null)}
      />
    </div>
  );
}
