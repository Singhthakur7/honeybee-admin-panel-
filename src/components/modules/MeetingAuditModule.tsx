import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  Download,
  Scale,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { exportMeetingAuditCsv, formatNumber, formatTimestamp } from '../../utils/adapters';
import { UserAvatar } from '../ui/UserAvatar';

interface MeetingAuditModuleProps {
  onInspectUser?: (uid: string) => void;
}

type VarianceFilter = 'all' | 'balanced' | 'flagged';

export function MeetingAuditModule({ onInspectUser }: MeetingAuditModuleProps) {
  const { meetingAuditRows, userMap } = useFirebaseData();

  const [searchQuery, setSearchQuery] = useState('');
  const [varianceFilter, setVarianceFilter] = useState<VarianceFilter>('all');

  const summary = useMemo(() => {
    return meetingAuditRows.reduce(
      (acc, row) => {
        acc.meetings += 1;
        acc.minutesFunded += row.totalAttendeeMinutesFunded;
        acc.hostDeducted += row.hostDeductedCoins;
        acc.attendeeCredited += row.attendeeCreditedCoins;
        acc.netVariance += row.varianceCoins;
        acc.hostEarned += row.totalHostCoinsEarned;
        if (row.varianceCoins !== 0) acc.flaggedCount += 1;
        return acc;
      },
      {
        meetings: 0,
        minutesFunded: 0,
        hostDeducted: 0,
        attendeeCredited: 0,
        netVariance: 0,
        hostEarned: 0,
        flaggedCount: 0,
      }
    );
  }, [meetingAuditRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return meetingAuditRows.filter((r) => {
      if (varianceFilter === 'balanced' && r.varianceCoins !== 0) return false;
      if (varianceFilter === 'flagged' && r.varianceCoins === 0) return false;
      if (!q) return true;
      return (
        r.meetingTitle.toLowerCase().includes(q) ||
        r.meetingId.toLowerCase().includes(q) ||
        r.hostName.toLowerCase().includes(q) ||
        r.hostUid.toLowerCase().includes(q)
      );
    });
  }, [meetingAuditRows, searchQuery, varianceFilter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-100">
            Host-Funded Meeting Coin Audit
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Reconciles every 2-Way Live Meeting coin deducted from Host wallets
            (<code className="text-amber-300">MEETING_ATTENDANCE_PAYOUT</code>) against coins
            credited to Attendees (<code className="text-emerald-300">MEETING_ATTENDANCE_REWARD</code>).
          </p>
        </div>

        <button
          type="button"
          disabled={filteredRows.length === 0}
          onClick={() => exportMeetingAuditCsv(filteredRows)}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/12 px-4 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 disabled:opacity-50 transition-colors self-start sm:self-auto whitespace-nowrap"
        >
          <Download className="h-4 w-4" />
          Export Audit CSV ({filteredRows.length})
        </button>
      </div>

      {/* Zero Admin-Minted Policy Strip */}
      <div className="flex flex-col gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5 text-xs text-emerald-200">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>
            <strong>Zero Admin-Minted Attendance Policy:</strong> Expected variance is{' '}
            <strong className="font-mono">0 Coins</strong> (100% of attendee attendance rewards
            originate from Host coin balances).
          </span>
        </div>
        <span
          className={`shrink-0 rounded-lg px-2.5 py-1 font-mono text-xs font-bold tabular-nums self-start sm:self-center ${
            summary.flaggedCount === 0
              ? 'bg-emerald-500/20 text-emerald-200'
              : 'bg-amber-500/20 text-amber-200'
          }`}
        >
          {summary.flaggedCount === 0
            ? 'ALL LEDGERS BALANCED (0 VARIANCE)'
            : `${summary.flaggedCount} MEETING(S) FLAGGED`}
        </span>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-4">
          <p className="text-xs text-zinc-400">Audited Meetings</p>
          <p className="mt-1 font-display text-2xl font-bold text-zinc-100 tabular-nums">
            {formatNumber(summary.meetings)}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
            {formatNumber(summary.minutesFunded)} attendee-mins
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-4">
          <p className="text-xs text-zinc-400">Deducted From Hosts</p>
          <p className="mt-1 font-display text-2xl font-bold text-amber-400 tabular-nums">
            {formatNumber(summary.hostDeducted)}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">MEETING_ATTENDANCE_PAYOUT</p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-4">
          <p className="text-xs text-zinc-400">Credited To Attendees</p>
          <p className="mt-1 font-display text-2xl font-bold text-emerald-400 tabular-nums">
            {formatNumber(summary.attendeeCredited)}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">MEETING_ATTENDANCE_REWARD</p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-4">
          <p className="text-xs text-zinc-400">Net Variance Check</p>
          <p
            className={`mt-1 font-display text-2xl font-bold tabular-nums ${
              summary.netVariance === 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {summary.netVariance === 0
              ? '0 Coins'
              : `${summary.netVariance > 0 ? '+' : ''}${formatNumber(summary.netVariance)}`}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">Host Deducted − Credited</p>
        </div>

        <div className="col-span-2 lg:col-span-1 rounded-2xl border border-white/[0.08] bg-[#121216] p-4">
          <p className="text-xs text-zinc-400">Host Paid Interactions</p>
          <p className="mt-1 font-display text-2xl font-bold text-sky-400 tabular-nums">
            {formatNumber(summary.hostEarned)}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">Paid Chat + Voice + Gifts</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search host name, meeting title, or ID..."
            className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#121216] py-2 pl-10 pr-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/[0.08] bg-[#121216] p-1 self-start sm:self-auto">
          {(
            [
              { key: 'all', label: 'All Meetings' },
              { key: 'balanced', label: '0 Discrepancy' },
              { key: 'flagged', label: 'Variance Flagged' },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setVarianceFilter(f.key)}
              className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                varianceFilter === f.key
                  ? 'bg-amber-500 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Audit Ledger */}
      <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
        {filteredRows.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
            <Scale className="h-10 w-10 text-zinc-600" />
            <h3 className="mt-3 font-display text-base font-semibold text-zinc-100">
              {meetingAuditRows.length === 0
                ? 'No Live Meetings Recorded Yet'
                : 'No Meetings Match Your Filter'}
            </h3>
            <p className="mt-1 max-w-md text-xs text-zinc-400">
              Host-funded 2-Way Live Meeting attendance payouts and paid chat/voice/gift ledgers
              will automatically reconcile here in real time.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards (< 768px) */}
            <div className="divide-y divide-white/[0.06] md:hidden">
              {filteredRows.map((row) => {
                const host = row.hostUid ? userMap.get(row.hostUid) : undefined;
                const balanced = row.varianceCoins === 0;
                return (
                  <div key={row.meetingId} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar src={host?.avatar} name={row.hostName} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-zinc-100">{row.meetingTitle}</p>
                          <p className="text-xs text-zinc-400 truncate">
                            Host:{' '}
                            {onInspectUser && row.hostUid ? (
                              <button
                                type="button"
                                onClick={() => onInspectUser(row.hostUid)}
                                className="text-amber-400 hover:underline"
                              >
                                {row.hostName}
                              </button>
                            ) : (
                              row.hostName
                            )}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          balanced
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {balanced ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <AlertTriangle className="h-3 w-3" />
                        )}
                        {balanced ? '0 Variance' : `Δ ${row.varianceCoins}`}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/[0.06] bg-[#09090B] p-3 text-xs tabular-nums">
                      <div>
                        <p className="text-[11px] text-zinc-500">Host Starting Balance</p>
                        <p className="font-mono font-semibold text-zinc-200">
                          {formatNumber(row.startingCoinBalance)} c
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-zinc-500">Attendee-Mins Funded</p>
                        <p className="font-mono font-semibold text-zinc-200">
                          {formatNumber(row.totalAttendeeMinutesFunded)} mins
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-zinc-500">Deducted from Host</p>
                        <p className="font-mono font-semibold text-amber-400">
                          -{formatNumber(row.hostDeductedCoins)} c
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-zinc-500">Credited to Attendees</p>
                        <p className="font-mono font-semibold text-emerald-400">
                          +{formatNumber(row.attendeeCreditedCoins)} c
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-400">
                        Paid Chat ({row.hostPaidChatCoinsEarned}) · Voice ({row.hostPaidVoiceCoinsEarned}) · Gifts ({row.hostGiftsCoinsEarned})
                      </span>
                      <span className="font-mono font-bold text-sky-400 tabular-nums">
                        +{formatNumber(row.totalHostCoinsEarned)} c
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table (>= 768px) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full min-w-[980px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] bg-white/[0.02] text-zinc-400">
                    <th className="px-5 py-3.5 font-semibold">Host &amp; Meeting</th>
                    <th className="px-4 py-3.5 font-semibold">Starting Balance</th>
                    <th className="px-4 py-3.5 font-semibold">Minutes Funded</th>
                    <th className="px-4 py-3.5 font-semibold">Deducted From Host</th>
                    <th className="px-4 py-3.5 font-semibold">Credited To Attendees</th>
                    <th className="px-4 py-3.5 font-semibold">Variance Check</th>
                    <th className="px-5 py-3.5 font-semibold text-right">
                      Host Earned (Chat + Voice + Gifts)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-sm">
                  {filteredRows.map((row) => {
                    const host = row.hostUid ? userMap.get(row.hostUid) : undefined;
                    const balanced = row.varianceCoins === 0;
                    return (
                      <tr key={row.meetingId} className="hover:bg-white/[0.02]">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <UserAvatar src={host?.avatar} name={row.hostName} size="sm" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                {onInspectUser && row.hostUid ? (
                                  <button
                                    type="button"
                                    onClick={() => onInspectUser(row.hostUid)}
                                    className="font-semibold text-amber-400 hover:underline truncate"
                                  >
                                    {row.hostName}
                                  </button>
                                ) : (
                                  <span className="font-semibold text-zinc-100 truncate">
                                    {row.hostName}
                                  </span>
                                )}
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                                    row.status === 'live'
                                      ? 'bg-emerald-500/15 text-emerald-300'
                                      : row.status === 'scheduled'
                                        ? 'bg-sky-500/15 text-sky-300'
                                        : 'bg-zinc-800 text-zinc-400'
                                  }`}
                                >
                                  {row.status}
                                </span>
                              </div>
                              <p className="truncate text-xs text-zinc-300">{row.meetingTitle}</p>
                              <p className="font-mono text-[11px] text-zinc-500">
                                {row.startedAt ? formatTimestamp(row.startedAt) : row.meetingId}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-4 font-mono text-xs font-semibold text-zinc-200 tabular-nums">
                          {formatNumber(row.startingCoinBalance)} c
                        </td>

                        <td className="px-4 py-4 font-mono text-xs text-zinc-200 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3.5 w-3.5 text-zinc-500" />
                            {formatNumber(row.totalAttendeeMinutesFunded)} mins
                          </span>
                        </td>

                        <td className="px-4 py-4 font-mono text-xs tabular-nums">
                          <p className="font-semibold text-amber-400">
                            -{formatNumber(row.hostDeductedCoins)} c
                          </p>
                          {row.payoutTxCount > 0 && (
                            <p className="text-[11px] text-zinc-500">{row.payoutTxCount} payout tx</p>
                          )}
                        </td>

                        <td className="px-4 py-4 font-mono text-xs tabular-nums">
                          <p className="font-semibold text-emerald-400">
                            +{formatNumber(row.attendeeCreditedCoins)} c
                          </p>
                          {row.rewardTxCount > 0 && (
                            <p className="text-[11px] text-zinc-500">{row.rewardTxCount} reward tx</p>
                          )}
                        </td>

                        <td className="px-4 py-4">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono text-xs font-semibold tabular-nums ${
                              balanced
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-rose-500/15 text-rose-300'
                            }`}
                          >
                            {balanced ? (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                0 Discrepancy
                              </>
                            ) : (
                              <>
                                <AlertTriangle className="h-3.5 w-3.5" />
                                Δ {row.varianceCoins > 0 ? '+' : ''}
                                {formatNumber(row.varianceCoins)} c
                              </>
                            )}
                          </span>
                        </td>

                        <td className="px-5 py-4 text-right tabular-nums">
                          <p className="inline-flex items-center gap-1 font-mono text-xs font-bold text-sky-400">
                            <Coins className="h-3.5 w-3.5" />
                            +{formatNumber(row.totalHostCoinsEarned)} c
                          </p>
                          <p className="mt-0.5 text-[11px] text-zinc-500">
                            Chat {row.hostPaidChatCoinsEarned} · Voice {row.hostPaidVoiceCoinsEarned} · Gifts {row.hostGiftsCoinsEarned}
                          </p>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
