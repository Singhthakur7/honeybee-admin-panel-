import React, { useMemo, useState } from 'react';
import { Code2, Coins, Download, Minus, Plus, Receipt, Search } from 'lucide-react';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import type { LedgerTxType, RawJsonTarget, TransactionCategory } from '../../types/honybee';
import { exportTransactionsCsv, formatNumber, formatTimestamp } from '../../utils/adapters';
import { ConfirmModal } from '../ui/ConfirmModal';

type TxFilter = 'all' | TransactionCategory;
type LedgerTypeFilter = 'all' | LedgerTxType;

const LEDGER_TYPE_OPTIONS: Array<{ key: LedgerTypeFilter; label: string }> = [
  { key: 'all', label: 'All Transactions' },
  { key: 'recharge', label: 'Coin Recharge' },
  { key: 'chat_spend', label: 'Chat Messages' },
  { key: 'gift', label: 'Virtual Gift' },
  { key: 'voice_call', label: 'Voice & Video Call' },
  { key: 'host_earning', label: 'Host Earning' },
  { key: 'ai_avatar_earning', label: 'AI Offline Earning' },
  { key: 'referral_bonus', label: 'Direct Referral Bonus' },
  { key: 'referral_commission', label: 'Level Referral Income' },
  { key: 'store_purchase', label: 'Store Purchase' },
  { key: 'withdrawal', label: 'Host Withdrawal' },
  { key: 'admin', label: 'Admin Adjustment' },
];

function formatLedgerLabel(key: string): string {
  const found = LEDGER_TYPE_OPTIONS.find((item) => item.key === key);
  return found ? found.label : key.replace(/_/g, ' ');
}

interface TransactionsModuleProps {
  onOpenRawJson: (target: RawJsonTarget) => void;
}

export function TransactionsModule({ onOpenRawJson }: TransactionsModuleProps) {
  const { users, userMap, transactions, adjustUserCoins } = useFirebaseData();
  const { toast } = useToast();

  const [query, setQuery] = useState('');
  const [userFilter, setUserFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<TxFilter>('all');
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState<LedgerTypeFilter>('all');

  // Manual Adjustment Form
  const [targetUid, setTargetUid] = useState('');
  const [direction, setDirection] = useState<'credit' | 'debit'>('credit');
  const [amountInput, setAmountInput] = useState('');
  const [reasonInput, setReasonInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmDebitOpen, setConfirmDebitOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (userFilter !== 'all' && tx.uid !== userFilter) return false;
      if (typeFilter !== 'all' && tx.category !== typeFilter) return false;
      if (ledgerTypeFilter !== 'all' && tx.ledgerType !== ledgerTypeFilter) return false;
      if (!q) return true;
      const ownerName = userMap.get(tx.uid)?.name.toLowerCase() ?? '';
      return (
        ownerName.includes(q) ||
        tx.uid.toLowerCase().includes(q) ||
        tx.reason.toLowerCase().includes(q) ||
        tx.ledgerType.toLowerCase().includes(q) ||
        tx.id.toLowerCase().includes(q)
      );
    });
  }, [transactions, query, userFilter, typeFilter, ledgerTypeFilter, userMap]);

  const totals = useMemo(() => {
    let credits = 0;
    let debits = 0;
    for (const tx of filtered) {
      if (tx.isDebit) debits += tx.amount;
      else credits += tx.amount;
    }
    return { credits, debits, net: credits - debits };
  }, [filtered]);

  const executeAdjustment = async () => {
    const user = userMap.get(targetUid);
    const num = Number(amountInput);
    if (!user || !Number.isFinite(num) || num <= 0) return;

    setSubmitting(true);
    try {
      const delta = direction === 'debit' ? -Math.round(num) : Math.round(num);
      const reason =
        reasonInput.trim() ||
        (direction === 'debit' ? 'Manual admin coin deduction' : 'Manual admin coin credit');
      await adjustUserCoins({ user, delta, reason });
      toast(
        'success',
        direction === 'credit' ? 'Coins credited' : 'Coins deducted',
        `Updated ${user.name}'s wallet and logged the transaction.`
      );
      setAmountInput('');
      setReasonInput('');
      setConfirmDebitOpen(false);
    } catch (err) {
      toast('error', 'Adjustment failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetUid || !userMap.has(targetUid)) {
      toast('error', 'Select a valid user');
      return;
    }
    const num = Number(amountInput);
    if (!Number.isFinite(num) || num <= 0) {
      toast('error', 'Enter a positive integer coin amount');
      return;
    }
    setConfirmDebitOpen(true);
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) {
      toast('info', 'No transactions to export');
      return;
    }
    exportTransactionsCsv(filtered, userMap);
    toast('success', 'CSV report downloaded', `Exported ${filtered.length} transaction rows.`);
  };

  const selectedTargetUser = targetUid ? userMap.get(targetUid) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-100">
            Coin Wallet &amp; Payment History
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            View every coin recharge, chat deduction, virtual gift, referral bonus, and host
            withdrawal across the app, or manually add/deduct coins for any user.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#121216] px-4 py-2 text-xs font-medium text-zinc-200 hover:border-amber-500/40 hover:text-amber-300 transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Download className="h-3.5 w-3.5" />
          Download Excel / CSV ({filtered.length})
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-4">
          <p className="text-xs text-zinc-400">Total Coins Added (Credits)</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-emerald-400 tabular-nums">
            +{formatNumber(totals.credits)} coins
          </p>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-4">
          <p className="text-xs text-zinc-400">Total Coins Spent / Deducted</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-rose-400 tabular-nums">
            -{formatNumber(totals.debits)} coins
          </p>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-4">
          <p className="text-xs text-zinc-400">Net Coin Change</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-amber-400 tabular-nums">
            {totals.net >= 0 ? '+' : ''}
            {formatNumber(totals.net)} coins
          </p>
        </div>
      </div>

      {/* Manual Coin Credit / Debit Form */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121216] p-5">
        <div className="mb-4">
          <div className="flex items-center gap-2">
            <Coins className="h-4 w-4 text-amber-400" />
            <h3 className="font-display text-sm font-semibold text-zinc-100">
              Manual Coin Add or Deduct (Admin Wallet Adjustment)
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-zinc-400">
            Select a user or host, choose Add Coins or Deduct Coins, and enter a short note. The
            user&apos;s wallet balance updates immediately in the app.
          </p>
        </div>

        <form onSubmit={handleManualSubmit} className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-4">
            <label className="mb-1 block text-xs text-zinc-400">Select User or Host</label>
            <select
              value={targetUid}
              onChange={(e) => setTargetUid(e.target.value)}
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2 text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none"
            >
              <option value="">Choose an account...</option>
              {users.map((u) => (
                <option key={u.uid} value={u.uid}>
                  {u.name} ({formatNumber(u.coins)} coins)
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block text-xs text-zinc-400">Action</label>
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.08] bg-[#09090B] p-1">
              <button
                type="button"
                onClick={() => setDirection('credit')}
                className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-medium transition-colors ${
                  direction === 'credit'
                    ? 'bg-emerald-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Plus className="h-3 w-3" />
                Add Coins
              </button>
              <button
                type="button"
                onClick={() => setDirection('debit')}
                className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-medium transition-colors ${
                  direction === 'debit'
                    ? 'bg-rose-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Minus className="h-3 w-3" />
                Deduct
              </button>
            </div>
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block text-xs text-zinc-400">Coin Amount</label>
            <input
              type="number"
              min={1}
              step={1}
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="150"
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2 font-mono text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none tabular-nums"
            />
          </div>

          <div className="md:col-span-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label className="mb-1 block text-xs text-zinc-400">Reason / Note</label>
              <input
                type="text"
                value={reasonInput}
                onChange={(e) => setReasonInput(e.target.value)}
                placeholder="e.g. Support refund or manual bonus"
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 transition-colors whitespace-nowrap disabled:opacity-50"
            >
              {submitting ? 'Applying...' : 'Apply Change'}
            </button>
          </div>
        </form>
      </section>

      {/* Filters */}
      <div className="space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search reason, user name, or ID..."
                className="w-full rounded-xl border border-white/[0.08] bg-[#121216] py-2 pl-10 pr-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
              />
            </div>

            <select
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
              aria-label="Filter transactions by user"
              className="rounded-xl border border-white/[0.08] bg-[#121216] px-3.5 py-2 text-sm text-zinc-200 focus:border-amber-500/60 focus:outline-none"
            >
              <option value="all">All Users</option>
              {users.map((u) => (
                <option key={u.uid} value={u.uid}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#121216] p-1 overflow-x-auto">
            {(['all', 'credit', 'debit', 'bonus', 'referral', 'admin'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setTypeFilter(cat)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                  typeFilter === cat
                    ? 'bg-amber-500 text-zinc-950 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Friendly Ledger Event Type Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/[0.08] bg-[#121216] p-2">
          {LEDGER_TYPE_OPTIONS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setLedgerTypeFilter(item.key)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                ledgerTypeFilter === item.key
                  ? 'bg-amber-500 text-zinc-950 font-semibold'
                  : 'text-zinc-300 hover:bg-white/[0.04] hover:text-zinc-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Transactions Ledger Table */}
      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <Receipt className="h-8 w-8 text-zinc-600" />
            <p className="mt-3 text-sm font-medium text-zinc-200">
              {transactions.length === 0
                ? 'No payment or coin transactions recorded yet'
                : 'No transactions match your search or filter'}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Coin recharges, referral bonuses, call deductions, and admin adjustments will appear
              here automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left">
              <thead>
                <tr className="border-b border-white/[0.08] text-xs font-medium text-zinc-400">
                  <th className="px-5 py-3.5">User / Host</th>
                  <th className="px-4 py-3.5">Transaction Type</th>
                  <th className="px-4 py-3.5">Reason / Description</th>
                  <th className="px-4 py-3.5 text-right">Coin Amount</th>
                  <th className="px-4 py-3.5">Date &amp; Time</th>
                  <th className="px-5 py-3.5 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {filtered.map((tx) => {
                  const owner = userMap.get(tx.uid);
                  return (
                    <tr key={tx.rawPath} className="hover:bg-white/[0.02] transition-colors">
                      <td className="px-5 py-3">
                        <p className="font-medium text-zinc-100">
                          {owner?.name || tx.uid || 'System'}
                        </p>
                        {tx.uid && (
                          <p className="font-mono text-[11px] text-zinc-500">{tx.uid.slice(0, 18)}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="rounded-md border border-white/[0.08] bg-[#09090B] px-2.5 py-0.5 text-xs font-medium text-amber-300">
                          {formatLedgerLabel(tx.ledgerType)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-300 max-w-[260px] truncate">
                        {tx.reason}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono text-sm font-semibold tabular-nums whitespace-nowrap ${
                          tx.isDebit ? 'text-rose-400' : 'text-emerald-400'
                        }`}
                      >
                        {tx.isDebit ? '-' : '+'}
                        {formatNumber(tx.amount)} c
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-zinc-400 tabular-nums whitespace-nowrap">
                        {formatTimestamp(tx.timestamp)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenRawJson({
                              title: `Transaction: ${tx.id}`,
                              path: tx.rawPath,
                              data: tx.raw,
                            })
                          }
                          aria-label={`Inspect details for transaction ${tx.id}`}
                          className="rounded-lg border border-white/[0.08] bg-zinc-900 p-1.5 text-zinc-400 hover:text-amber-400"
                        >
                          <Code2 className="h-3.5 w-3.5" />
                        </button>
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
        open={confirmDebitOpen}
        title={direction === 'debit' ? 'Confirm Coin Deduction?' : 'Confirm Coin Credit?'}
        description={
          selectedTargetUser
            ? `Are you sure you want to ${
                direction === 'debit' ? 'deduct' : 'add'
              } ${formatNumber(Number(amountInput) || 0)} coins ${
                direction === 'debit' ? 'from' : 'to'
              } ${selectedTargetUser.name}? Current wallet balance: ${formatNumber(
                selectedTargetUser.coins
              )} coins.`
            : ''
        }
        confirmLabel={direction === 'debit' ? 'Yes, Deduct Coins' : 'Yes, Add Coins'}
        tone={direction === 'debit' ? 'danger' : 'amber'}
        busy={submitting}
        onConfirm={() => void executeAdjustment()}
        onCancel={() => setConfirmDebitOpen(false)}
      />
    </div>
  );
}
