import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  CreditCard,
  RotateCcw,
  Search,
  ShieldCheck,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import type { HostWithdrawal } from '../../types/honybee';
import { formatNumber, formatTimestamp } from '../../utils/adapters';
import { toSafeErrorMessage } from '../../utils/apiError';
import { UserAvatar } from '../ui/UserAvatar';

interface WithdrawalsModuleProps {
  onInspectUser?: (uid: string) => void;
}

type StatusTab = 'pending' | 'paid' | 'rejected' | 'all';

interface UserCoinBreakdown {
  meetingAttendanceCoins: number;
  referralCoins: number;
  referralInr: number;
  hostEarningsCoins: number;
}

export function WithdrawalsModule({ onInspectUser }: WithdrawalsModuleProps) {
  const {
    hostWithdrawals,
    transactions,
    meetingAttendance,
    referralEarnings,
    hostEarnings,
    userMap,
    appConfig,
    markWithdrawalPaid,
    rejectWithdrawal,
  } = useFirebaseData();
  const { toast } = useToast();

  const mon = appConfig.monetization;
  const minWithdrawalCoins = mon.minWithdrawalCoins || 6000;
  const minWithdrawalInr = mon.minWithdrawalInr || 200;
  const inrPer1000Coins = mon.inrPer1000Coins || 36;

  const [statusTab, setStatusTab] = useState<StatusTab>('pending');
  const [searchQuery, setSearchQuery] = useState('');

  // Action Modals
  const [approveTarget, setApproveTarget] = useState<HostWithdrawal | null>(null);
  const [payoutRefInput, setPayoutRefInput] = useState('');
  const [rejectTarget, setRejectTarget] = useState<HostWithdrawal | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState('');
  const [busyAction, setBusyAction] = useState(false);

  // Build per-user Coin Earning Breakdown (Meeting Attendance vs Referral vs Host Earnings)
  const breakdownByUid = useMemo(() => {
    const map = new Map<string, UserCoinBreakdown>();
    const ensure = (uid: string): UserCoinBreakdown => {
      let item = map.get(uid);
      if (!item) {
        item = {
          meetingAttendanceCoins: 0,
          referralCoins: 0,
          referralInr: 0,
          hostEarningsCoins: 0,
        };
        map.set(uid, item);
      }
      return item;
    };

    for (const tx of transactions) {
      if (!tx.uid) continue;
      const b = ensure(tx.uid);
      const rt = tx.rawType.toUpperCase();
      if (rt === 'MEETING_ATTENDANCE_REWARD' || tx.reason.toUpperCase().includes('MEETING_ATTENDANCE_REWARD')) {
        b.meetingAttendanceCoins += tx.amount;
      } else if (tx.ledgerType === 'referral_bonus' || tx.ledgerType === 'referral_commission') {
        b.referralCoins += tx.amount;
        if (tx.amountInr) b.referralInr += tx.amountInr;
      } else if (
        tx.ledgerType === 'host_earning' ||
        tx.ledgerType === 'ai_avatar_earning' ||
        tx.ledgerType === 'gift' ||
        tx.ledgerType === 'voice_call'
      ) {
        if (!tx.isDebit) {
          b.hostEarningsCoins += tx.amount;
        }
      }
    }

    for (const rec of meetingAttendance) {
      if (!rec.uid) continue;
      const b = ensure(rec.uid);
      if (b.meetingAttendanceCoins === 0 && rec.coinsEarned > 0) {
        b.meetingAttendanceCoins += rec.coinsEarned;
      }
    }

    for (const r of referralEarnings) {
      if (!r.uid) continue;
      const b = ensure(r.uid);
      if (b.referralCoins === 0 && r.coins > 0) b.referralCoins += r.coins;
      if (b.referralInr === 0 && r.amountInr > 0) b.referralInr += r.amountInr;
    }

    for (const h of hostEarnings) {
      if (!h.uid) continue;
      const b = ensure(h.uid);
      if (b.hostEarningsCoins === 0 && h.coinsEarned > 0) {
        b.hostEarningsCoins += h.coinsEarned;
      }
    }

    return map;
  }, [transactions, meetingAttendance, referralEarnings, hostEarnings]);

  const counts = useMemo(() => {
    let pending = 0;
    let paid = 0;
    let rejected = 0;
    let pendingInr = 0;
    let paidInr = 0;
    hostWithdrawals.forEach((w) => {
      const payoutInr =
        w.amountInr > 0
          ? w.amountInr
          : Math.round(((w.coinsDeducted || 0) / 1000) * inrPer1000Coins);
      if (w.status === 'pending') {
        pending += 1;
        pendingInr += payoutInr;
      } else if (w.status === 'paid') {
        paid += 1;
        paidInr += payoutInr;
      } else if (w.status === 'rejected') {
        rejected += 1;
      }
    });
    return { pending, paid, rejected, all: hostWithdrawals.length, pendingInr, paidInr };
  }, [hostWithdrawals, inrPer1000Coins]);

  const filteredWithdrawals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return hostWithdrawals.filter((w) => {
      if (statusTab !== 'all' && w.status !== statusTab) return false;
      if (!q) return true;
      const user = w.uid ? userMap.get(w.uid) : undefined;
      return (
        w.userName.toLowerCase().includes(q) ||
        (user?.name.toLowerCase().includes(q) ?? false) ||
        w.uid.toLowerCase().includes(q) ||
        w.upiId.toLowerCase().includes(q) ||
        w.bankDetails.toLowerCase().includes(q) ||
        w.payoutRef.toLowerCase().includes(q)
      );
    });
  }, [hostWithdrawals, statusTab, searchQuery, userMap]);

  const openApproveModal = (w: HostWithdrawal) => {
    setApproveTarget(w);
    setPayoutRefInput(`UTR_${Date.now().toString().slice(-8)}`);
  };

  const openRejectModal = (w: HostWithdrawal) => {
    setRejectTarget(w);
    setRejectReasonInput('');
  };

  const handleConfirmApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveTarget) return;
    setBusyAction(true);
    try {
      await markWithdrawalPaid(approveTarget, payoutRefInput);
      toast(
        'success',
        'Withdrawal Approved & Marked Paid',
        `Payout reference saved (${payoutRefInput.trim() || 'UTR logged'}).`
      );
      setApproveTarget(null);
      setPayoutRefInput('');
    } catch (err) {
      toast('error', 'Approval failed', toSafeErrorMessage(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setBusyAction(true);
    try {
      await rejectWithdrawal(rejectTarget, rejectReasonInput);
      toast(
        'info',
        'Withdrawal Rejected & Coins Refunded',
        rejectTarget.coinsDeducted > 0
          ? `${formatNumber(rejectTarget.coinsDeducted)} coins refunded back to user's wallet.`
          : 'Request marked rejected and wallet state reconciled.'
      );
      setRejectTarget(null);
      setRejectReasonInput('');
    } catch (err) {
      toast('error', 'Rejection failed', toSafeErrorMessage(err));
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-100">
            Withdrawal Approval Queue
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Verify user coin sources, approve UPI/Bank payouts with UTR references, or reject
            requests with automatic atomic coin refunds.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/12 px-3.5 py-2 text-xs font-semibold text-amber-300 self-start sm:self-auto">
          <ShieldCheck className="h-4 w-4 text-amber-400" />
          Min Rule: {formatNumber(minWithdrawalCoins)} Coins / ₹{formatNumber(minWithdrawalInr)}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-4">
          <p className="text-xs text-zinc-400">Pending Queue</p>
          <p className="mt-1 font-display text-2xl font-bold text-amber-400 tabular-nums">
            {formatNumber(counts.pending)}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-zinc-400 tabular-nums">
            ₹{formatNumber(counts.pendingInr)} awaiting payout
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-4">
          <p className="text-xs text-zinc-400">Approved &amp; Paid</p>
          <p className="mt-1 font-display text-2xl font-bold text-emerald-400 tabular-nums">
            {formatNumber(counts.paid)}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-zinc-400 tabular-nums">
            ₹{formatNumber(counts.paidInr)} disbursed
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-4">
          <p className="text-xs text-zinc-400">Rejected &amp; Refunded</p>
          <p className="mt-1 font-display text-2xl font-bold text-rose-400 tabular-nums">
            {formatNumber(counts.rejected)}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">Coins returned to wallet</p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-4">
          <p className="text-xs text-zinc-400">Live Conversion Rate</p>
          <p className="mt-1 font-display text-2xl font-bold text-zinc-100 tabular-nums">
            ₹{inrPer1000Coins}
            <span className="text-xs font-normal text-zinc-400"> / 1k</span>
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-zinc-500 tabular-nums">
            {formatNumber(minWithdrawalCoins)} c = ₹
            {formatNumber(Math.round((minWithdrawalCoins / 1000) * inrPer1000Coins))}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/[0.08] bg-[#121216] p-1 self-start sm:self-auto">
          {(
            [
              { key: 'pending', label: 'Pending', count: counts.pending },
              { key: 'paid', label: 'Approved / Paid', count: counts.paid },
              { key: 'rejected', label: 'Rejected', count: counts.rejected },
              { key: 'all', label: 'All', count: counts.all },
            ] as const
          ).map((t) => {
            const active = statusTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setStatusTab(t.key)}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active ? 'bg-amber-500 text-zinc-950' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                    active ? 'bg-black/15 text-zinc-950' : 'bg-white/[0.06] text-zinc-400'
                  }`}
                >
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search user, UID, UPI or UTR..."
            className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#121216] py-2 pl-10 pr-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
          />
        </div>
      </div>

      {/* Withdrawal Queue Cards */}
      <div className="space-y-3">
        {filteredWithdrawals.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-[#121216] px-6 py-20 text-center">
            <Wallet className="h-10 w-10 text-zinc-600" />
            <h3 className="mt-3 font-display text-base font-semibold text-zinc-100">
              {statusTab === 'pending'
                ? 'No Pending Withdrawal Requests'
                : 'No Withdrawal Requests Found'}
            </h3>
            <p className="mt-1 max-w-md text-xs text-zinc-400">
              Requests submitted from the HoneyBee User App (≥ {formatNumber(minWithdrawalCoins)}{' '}
              Coins / ₹{formatNumber(minWithdrawalInr)}) appear here in real time.
            </p>
          </div>
        ) : (
          filteredWithdrawals.map((w) => {
            const user = w.uid ? userMap.get(w.uid) : undefined;
            const displayName =
              (user?.name && user.name !== 'Unnamed User' ? user.name : '') || w.userName || 'User';
            const computedInr =
              w.amountInr > 0
                ? w.amountInr
                : Math.round(((w.coinsDeducted || 0) / 1000) * inrPer1000Coins);
            const meetsMinCoins =
              w.coinsDeducted > 0
                ? w.coinsDeducted >= minWithdrawalCoins
                : computedInr >= minWithdrawalInr;
            const meetsMinInr = computedInr >= minWithdrawalInr;
            const breakdown = w.uid
              ? breakdownByUid.get(w.uid)
              : undefined;

            const meetingCoins = breakdown?.meetingAttendanceCoins ?? 0;
            const referralCoins = breakdown?.referralCoins ?? 0;
            const referralInr = breakdown?.referralInr || user?.referralEarnedInr || 0;
            const hostCoins = breakdown?.hostEarningsCoins || user?.hostEarnedCoins || 0;

            return (
              <div
                key={w.rawPath || w.id}
                className="rounded-2xl border border-white/[0.08] bg-[#121216] p-5 space-y-4"
              >
                {/* Top Row: User + Requested Amount + Status */}
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <UserAvatar src={user?.avatar} name={displayName} size="md" />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {onInspectUser && w.uid ? (
                          <button
                            type="button"
                            onClick={() => onInspectUser(w.uid)}
                            className="font-display text-base font-semibold text-amber-400 hover:underline"
                          >
                            {displayName}
                          </button>
                        ) : (
                          <span className="font-display text-base font-semibold text-zinc-100">
                            {displayName}
                          </span>
                        )}

                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase ${
                            w.status === 'paid'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : w.status === 'rejected'
                                ? 'bg-rose-500/15 text-rose-300'
                                : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {w.status === 'paid' ? 'Approved & Paid' : w.status}
                        </span>

                        {w.coinsDeducted > 0 && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              meetsMinCoins
                                ? 'bg-emerald-500/12 text-emerald-300'
                                : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {meetsMinCoins ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : (
                              <AlertTriangle className="h-3 w-3" />
                            )}
                            {meetsMinCoins
                              ? `≥ ${formatNumber(minWithdrawalCoins)} Coins Verified`
                              : `Below ${formatNumber(minWithdrawalCoins)} Min`}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                        <span className="font-mono">UID: {w.uid || 'N/A'}</span>
                        <span>·</span>
                        <span>
                          Wallet Now:{' '}
                          <strong className="font-mono text-zinc-200 tabular-nums">
                            {formatNumber(user?.coins ?? 0)} coins
                          </strong>
                        </span>
                        <span>·</span>
                        <span className="tabular-nums">
                          Requested: {formatTimestamp(w.createdAt)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Requested Coins & Calculated INR */}
                  <div className="flex flex-wrap items-center gap-3 sm:gap-4 shrink-0">
                    {w.coinsDeducted > 0 && (
                      <div className="rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2">
                        <p className="text-[11px] text-zinc-500">Requested Coins</p>
                        <p className="font-mono text-sm font-bold text-amber-400 tabular-nums">
                          {formatNumber(w.coinsDeducted)} Coins
                        </p>
                      </div>
                    )}

                    <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-2">
                      <p className="text-[11px] text-emerald-200/80">Calculated INR Payout</p>
                      <p className="font-mono text-lg font-bold text-emerald-300 tabular-nums">
                        ₹{formatNumber(computedInr)}
                        {!meetsMinInr && (
                          <span className="ml-1.5 text-[11px] font-normal text-amber-300">
                            (&lt; ₹{minWithdrawalInr})
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Middle Grid: UPI/Bank Details + Fraud-Check Coin Earning Breakdown */}
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                  {/* UPI / Bank Details */}
                  <div className="rounded-xl border border-white/[0.07] bg-[#09090B] p-3.5 lg:col-span-5 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
                      <CreditCard className="h-3.5 w-3.5 text-amber-400" />
                      UPI / Bank Destination
                    </div>
                    {w.upiId ? (
                      <p className="font-mono text-xs text-zinc-100 break-all">
                        UPI ID: <span className="text-amber-300">{w.upiId}</span>
                      </p>
                    ) : null}
                    {w.bankDetails ? (
                      <p className="text-xs text-zinc-300 break-words">
                        Bank: {w.bankDetails}
                      </p>
                    ) : null}
                    {!w.upiId && !w.bankDetails && (
                      <p className="text-xs text-zinc-500">No UPI/Bank destination supplied.</p>
                    )}
                  </div>

                  {/* Fraud-Check Coin Earning Breakdown */}
                  <div className="rounded-xl border border-white/[0.07] bg-[#09090B] p-3.5 lg:col-span-7 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-zinc-300">
                      <span className="inline-flex items-center gap-1.5">
                        <Coins className="h-3.5 w-3.5 text-sky-400" />
                        Fraud-Check Earning Breakdown
                      </span>
                      <span className="text-[11px] font-normal text-zinc-500">
                        Verified from live wallet ledgers
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                      <div className="rounded-lg border border-white/[0.06] bg-[#121216] px-3 py-2">
                        <p className="text-[10px] text-zinc-500 uppercase tracking-wide">
                          Meeting Attendance
                        </p>
                        <p className="mt-0.5 font-mono font-semibold text-emerald-300">
                          {formatNumber(meetingCoins)} c
                        </p>
                      </div>
                      <div className="rounded-lg border border-white/[0.06] bg-[#121216] px-3 py-2">
                        <p className="text-[10px] text-zinc-500 uppercase tracking-wide">
                          Referral Earnings
                        </p>
                        <p className="mt-0.5 font-mono font-semibold text-sky-300">
                          {formatNumber(referralCoins)} c
                          {referralInr > 0 ? ` · ₹${formatNumber(referralInr)}` : ''}
                        </p>
                      </div>
                      <div className="rounded-lg border border-white/[0.06] bg-[#121216] px-3 py-2">
                        <p className="text-[10px] text-zinc-500 uppercase tracking-wide">
                          Host Earnings
                        </p>
                        <p className="mt-0.5 font-mono font-semibold text-amber-300">
                          {formatNumber(hostCoins)} c
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Action / Status Footer */}
                {w.status === 'pending' ? (
                  <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-white/[0.06] pt-3">
                    <button
                      type="button"
                      onClick={() => openRejectModal(w)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/12 px-4 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 transition-colors"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reject &amp; Refund Coins
                    </button>
                    <button
                      type="button"
                      onClick={() => openApproveModal(w)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approve &amp; Mark Paid
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3 text-xs">
                    {w.status === 'paid' ? (
                      <div className="flex flex-wrap items-center gap-2 text-emerald-300">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>
                          Paid · Payout UTR / Ref:{' '}
                          <strong className="font-mono text-zinc-100">
                            {w.payoutRef || w.adminNote || 'Confirmed'}
                          </strong>
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 text-rose-300">
                        <XCircle className="h-4 w-4 shrink-0" />
                        <span>
                          Rejected: <strong>{w.rejectionReason || w.adminNote || 'Declined'}</strong>
                        </span>
                        {w.balanceRestored && (
                          <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                            Coins Atomically Refunded
                          </span>
                        )}
                      </div>
                    )}
                    <span className="text-[11px] text-zinc-500 tabular-nums">
                      Updated {formatTimestamp(w.paidAt ?? w.updatedAt ?? w.createdAt)}
                    </span>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Approve & Mark Paid Modal */}
      {approveTarget && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Approve withdrawal payout"
        >
          <form
            onSubmit={handleConfirmApprove}
            className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#121216] p-6 shadow-2xl space-y-4"
          >
            <h3 className="font-display text-lg font-bold text-zinc-100">
              Approve &amp; Mark Withdrawal Paid
            </h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Confirm bank / UPI transfer of{' '}
              <strong className="text-emerald-300">
                ₹
                {formatNumber(
                  approveTarget.amountInr > 0
                    ? approveTarget.amountInr
                    : Math.round(((approveTarget.coinsDeducted || 0) / 1000) * inrPer1000Coins)
                )}
              </strong>{' '}
              ({formatNumber(approveTarget.coinsDeducted)} coins) to{' '}
              <strong className="text-zinc-200">{approveTarget.userName}</strong>.
            </p>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-200">
                Payout UTR / Transaction Reference ID
              </label>
              <input
                type="text"
                required
                value={payoutRefInput}
                onChange={(e) => setPayoutRefInput(e.target.value)}
                placeholder="e.g. UTR42918273612"
                className="w-full rounded-xl border border-white/[0.1] bg-[#09090B] px-3.5 py-2.5 font-mono text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={busyAction}
                onClick={() => setApproveTarget(null)}
                className="min-h-[40px] rounded-xl border border-white/[0.1] px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-white/[0.05]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="min-h-[40px] rounded-xl bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {busyAction ? 'Saving...' : 'Confirm & Mark Paid'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reject & Atomic Refund Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Reject withdrawal and refund coins"
        >
          <form
            onSubmit={handleConfirmReject}
            className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#121216] p-6 shadow-2xl space-y-4"
          >
            <h3 className="font-display text-lg font-bold text-zinc-100">
              Reject Withdrawal &amp; Refund Coins
            </h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Rejecting this request will immediately restore{' '}
              <strong className="text-amber-300">
                {formatNumber(rejectTarget.coinsDeducted)} coins
              </strong>{' '}
              back to <strong className="text-zinc-200">{rejectTarget.userName}</strong>&apos;s
              wallet and log a refund entry.
            </p>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-200">
                Rejection Reason (visible to user)
              </label>
              <textarea
                rows={3}
                required
                value={rejectReasonInput}
                onChange={(e) => setRejectReasonInput(e.target.value)}
                placeholder="e.g. Invalid UPI ID or verification mismatch — coins refunded."
                className="w-full rounded-xl border border-white/[0.1] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-rose-500/60 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={busyAction}
                onClick={() => setRejectTarget(null)}
                className="min-h-[40px] rounded-xl border border-white/[0.1] px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-white/[0.05]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="min-h-[40px] rounded-xl bg-rose-600 px-5 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {busyAction ? 'Refunding...' : 'Reject & Refund Coins'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
