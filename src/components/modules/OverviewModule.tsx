import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  BadgeCheck,
  Bell,
  Bot,
  ClipboardCheck,
  Coins,
  Crown,
  MailCheck,
  Power,
  TrendingUp,
  Users,
  Wallet,
  Wifi,
} from 'lucide-react';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import type { ModuleKey } from '../../types/honybee';
import { formatNumber, formatRelativeTime } from '../../utils/adapters';
import { ConfirmModal } from '../ui/ConfirmModal';
import { UserAvatar } from '../ui/UserAvatar';

interface OverviewModuleProps {
  onNavigate: (mod: ModuleKey) => void;
  onInspectUser: (uid: string) => void;
}

export function OverviewModule({ onNavigate, onInspectUser }: OverviewModuleProps) {
  const {
    users,
    userMap,
    transactions,
    appConfig,
    aiPersonas,
    hostApplications,
    hostWithdrawals,
    hostEarnings,
    referralEarnings,
    loading,
    saveAppConfig,
  } = useFirebaseData();
  const { toast } = useToast();
  const [confirmMaintenance, setConfirmMaintenance] = useState(false);
  const [togglingMaint, setTogglingMaint] = useState(false);

  const todayDateKey = useMemo(() => new Date().toISOString().slice(0, 10), []);

  // Core user & entity counts (100% live from Firebase)
  const totalUsersCount = users.length;
  const emailVerifiedCount = useMemo(
    () => users.filter((u) => u.emailVerified || u.isVerified).length,
    [users]
  );
  const activeVerifiedHostsCount = useMemo(
    () => users.filter((u) => u.isVerifiedHost).length,
    [users]
  );
  const onlineCount = useMemo(() => users.filter((u) => u.isOnline).length, [users]);
  const activeAiChatbotsCount = useMemo(() => {
    if (aiPersonas.length > 0) {
      return aiPersonas.filter((p) => p.isActive).length;
    }
    return users.filter((u) => u.isAiBot).length;
  }, [aiPersonas, users]);

  // Pending Approvals Counter
  const pendingOnboardingCount = useMemo(
    () =>
      hostApplications.filter((a) => a.status === 'pending' && a.type === 'onboarding').length,
    [hostApplications]
  );
  const pendingTierUpgradesCount = useMemo(
    () =>
      hostApplications.filter((a) => a.status === 'pending' && a.type === 'tier_upgrade').length,
    [hostApplications]
  );
  const pendingWithdrawalsCount = useMemo(
    () => hostWithdrawals.filter((w) => w.status === 'pending').length,
    [hostWithdrawals]
  );
  const totalPendingApprovals =
    pendingOnboardingCount + pendingTierUpgradesCount + pendingWithdrawalsCount;

  // Live Economy & Financial Summary (Today + Cumulative fallback from real nodes)
  const financialMetrics = useMemo(() => {
    const mon = appConfig.monetization;
    const coinsPerInr = Math.max(1, mon.coinsPerInr || 10);
    const hostPayoutPct = Math.min(100, Math.max(0, mon.hostPayoutPercent || 36));
    const netMarginPct = Math.max(0, 100 - hostPayoutPct);

    let todayCoinsPurchased = 0;
    let todayCoinsSpent = 0;
    let allCoinsPurchased = 0;
    let allCoinsSpent = 0;
    let txAiAvatarCoins = 0;
    let txReferralInr = 0;

    for (const tx of transactions) {
      const txDay = tx.timestamp ? new Date(tx.timestamp).toISOString().slice(0, 10) : '';
      const isToday = txDay === todayDateKey;

      if (tx.ledgerType === 'recharge' || (!tx.isDebit && tx.category === 'credit')) {
        allCoinsPurchased += tx.amount;
        if (isToday) todayCoinsPurchased += tx.amount;
      }
      if (tx.isDebit) {
        allCoinsSpent += tx.amount;
        if (isToday) todayCoinsSpent += tx.amount;
      }
      if (tx.ledgerType === 'ai_avatar_earning') {
        txAiAvatarCoins += tx.amount;
      }
      if (tx.ledgerType === 'referral_bonus' || tx.ledgerType === 'referral_commission') {
        txReferralInr += tx.amountInr ?? tx.amount / coinsPerInr;
      }
    }

    // Host earnings node + user profile hostEarnedCoins
    const nodeHostCoins = hostEarnings.reduce((sum, e) => sum + e.coinsEarned, 0);
    const nodeAiOfflineCoins = hostEarnings.reduce((sum, e) => sum + e.aiOfflineCoins, 0);
    const profileHostEarnedCoins = users.reduce((sum, u) => sum + (u.hostEarnedCoins || 0), 0);

    const totalHostEarnedCoins = Math.max(nodeHostCoins, profileHostEarnedCoins);
    const totalHostPayoutLiabilityInr =
      (totalHostEarnedCoins / coinsPerInr) * (hostPayoutPct / 100) +
      users.reduce((sum, u) => sum + (u.hostWalletInr || 0), 0);

    const aiAvatarOfflineCoins = Math.max(nodeAiOfflineCoins, txAiAvatarCoins);

    // Referral commissions from /referralEarnings, /transactions, or user referralEarnedInr
    const nodeReferralInr = referralEarnings.reduce((sum, r) => sum + r.amountInr, 0);
    const profileReferralInr = users.reduce((sum, u) => sum + (u.referralEarnedInr || 0), 0);
    const referralCommissionsInr = Math.max(nodeReferralInr, profileReferralInr, txReferralInr);

    const effectiveSpentCoins = todayCoinsSpent > 0 ? todayCoinsSpent : allCoinsSpent;
    const effectivePurchasedCoins =
      todayCoinsPurchased > 0 ? todayCoinsPurchased : allCoinsPurchased;
    const estimatedGrossSpentInr = effectiveSpentCoins / coinsPerInr;
    const estimatedNetMarginInr = estimatedGrossSpentInr * (netMarginPct / 100);

    return {
      coinsPerInr,
      hostPayoutPct,
      netMarginPct,
      todayCoinsPurchased,
      todayCoinsSpent,
      allCoinsPurchased,
      allCoinsSpent,
      effectivePurchasedCoins,
      effectiveSpentCoins,
      totalHostPayoutLiabilityInr,
      aiAvatarOfflineCoins,
      referralCommissionsInr,
      estimatedNetMarginInr,
    };
  }, [
    appConfig.monetization,
    transactions,
    todayDateKey,
    hostEarnings,
    referralEarnings,
    users,
  ]);

  // Group user signups/activity by day (real data only)
  const signupTrend = useMemo(() => {
    const bucket = new Map<string, { dateKey: string; label: string; users: number }>();
    const fmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
    for (const u of users) {
      const ts = u.createdAt ?? u.lastSeen;
      if (!ts) continue;
      const d = new Date(ts);
      const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const existing = bucket.get(dateKey);
      if (existing) {
        existing.users += 1;
      } else {
        bucket.set(dateKey, { dateKey, label: fmt.format(d), users: 1 });
      }
    }
    return Array.from(bucket.values())
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
      .slice(-14);
  }, [users]);

  // Wallet credit vs debit breakdown grouped by day (real data only)
  const coinFlowData = useMemo(() => {
    const bucket = new Map<
      string,
      { dateKey: string; label: string; credits: number; debits: number }
    >();
    const fmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
    for (const tx of transactions) {
      const ts = tx.timestamp;
      if (!ts) continue;
      const d = new Date(ts);
      const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const existing = bucket.get(dateKey) ?? {
        dateKey,
        label: fmt.format(d),
        credits: 0,
        debits: 0,
      };
      if (tx.isDebit) {
        existing.debits += tx.amount;
      } else {
        existing.credits += tx.amount;
      }
      bucket.set(dateKey, existing);
    }
    return Array.from(bucket.values())
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
      .slice(-10);
  }, [transactions]);

  const recentUsers = useMemo(() => users.slice(0, 6), [users]);
  const latestTransactions = useMemo(() => transactions.slice(0, 6), [transactions]);

  const handleToggleMaintenance = async () => {
    setTogglingMaint(true);
    try {
      const next = !appConfig.maintenanceMode;
      await saveAppConfig({
        maintenanceMode: next,
        maintenanceMessage: appConfig.maintenanceMessage,
        welcomeBonusCoins: appConfig.welcomeBonusCoins,
        referralRewardCoins: appConfig.referralRewardCoins,
        voiceCallCoinsPerMin: appConfig.voiceCallCoinsPerMin,
        videoCallCoinsPerMin: appConfig.videoCallCoinsPerMin,
        minAppVersion: appConfig.minAppVersion,
        forceUpdate: appConfig.forceUpdate,
        appDownloadUrl: appConfig.appDownloadUrl,
        supportEmail: appConfig.supportEmail,
        supportWhatsapp: appConfig.supportWhatsapp,
        privacyPolicyUrl: appConfig.privacyPolicyUrl,
      });
      toast(
        'success',
        next ? 'Maintenance mode enabled' : 'Maintenance mode disabled',
        'Updated /appConfig/maintenanceMode in Firebase.'
      );
      setConfirmMaintenance(false);
    } catch (err) {
      toast(
        'error',
        'Failed to toggle maintenance mode',
        err instanceof Error ? err.message : 'Firebase write failed.'
      );
    } finally {
      setTogglingMaint(false);
    }
  };

  const formatLedgerLabel = (type: string): string => {
    switch (type) {
      case 'recharge':
        return 'Coin Recharge';
      case 'chat_spend':
        return 'Chat Message';
      case 'gift':
        return 'Virtual Gift';
      case 'voice_call':
        return 'Voice / Video Call';
      case 'host_earning':
        return 'Host Chat / Call Earning';
      case 'ai_avatar_earning':
        return 'AI Offline Earning';
      case 'referral_bonus':
        return 'Direct Referral Bonus';
      case 'referral_commission':
        return 'Level Referral Income';
      case 'store_purchase':
        return 'Store Purchase';
      case 'withdrawal':
        return 'Host Withdrawal';
      case 'admin':
        return 'Admin Adjustment';
      default:
        return type.replace(/_/g, ' ');
    }
  };

  const kpis = [
    {
      label: 'Total Registered Users',
      value: formatNumber(totalUsersCount),
      sub: `${users.filter((u) => u.isBanned).length} blocked · ${users.filter((u) => !u.isAiBot && !u.isHost).length} standard users`,
      icon: Users,
      accent: 'text-amber-400',
      onClick: () => onNavigate('users'),
    },
    {
      label: 'Email-Verified Users',
      value: formatNumber(emailVerifiedCount),
      sub:
        totalUsersCount > 0
          ? `${Math.round((emailVerifiedCount / totalUsersCount) * 100)}% verified accounts`
          : '0% verified accounts',
      icon: MailCheck,
      accent: 'text-sky-400',
      onClick: () => onNavigate('users'),
    },
    {
      label: 'Active Verified Hosts',
      value: formatNumber(activeVerifiedHostsCount),
      sub: `${users.filter((u) => u.isHost).length} total hosts registered`,
      icon: BadgeCheck,
      accent: 'text-emerald-400',
      onClick: () => onNavigate('hosts'),
    },
    {
      label: 'Online Users Right Now',
      value: formatNumber(onlineCount),
      sub:
        totalUsersCount > 0
          ? `${Math.round((onlineCount / totalUsersCount) * 100)}% active in the app now`
          : '0% active right now',
      icon: Wifi,
      accent: 'text-emerald-400',
      onClick: () => onNavigate('users'),
    },
    {
      label: 'Active AI Companions',
      value: formatNumber(activeAiChatbotsCount),
      sub: `${aiPersonas.length} total AI companion profiles`,
      icon: Bot,
      accent: 'text-purple-400',
      onClick: () => onNavigate('aiChatbots'),
    },
    {
      label: 'Pending Approvals Today',
      value: formatNumber(totalPendingApprovals),
      sub: `${pendingOnboardingCount} new hosts · ${pendingTierUpgradesCount} upgrades · ${pendingWithdrawalsCount} payouts`,
      icon: ClipboardCheck,
      accent: totalPendingApprovals > 0 ? 'text-amber-400' : 'text-zinc-400',
      onClick: () => onNavigate('hosts'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-100">
            Daily Business Overview
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            See live users, today&apos;s pending host approvals, coin sales, and host payout balances at a glance. Every change updates immediately in the HoneyBee Android app.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setConfirmMaintenance(true)}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              appConfig.maintenanceMode
                ? 'border-rose-500/35 bg-rose-500/12 text-rose-300 hover:bg-rose-500/20'
                : 'border-white/[0.08] bg-[#121216] text-zinc-300 hover:border-white/[0.16] hover:text-zinc-100'
            }`}
          >
            <Power className="h-3.5 w-3.5" />
            {appConfig.maintenanceMode ? 'Maintenance Mode: ON' : 'Maintenance Mode: OFF'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('push')}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
          >
            <Bell className="h-3.5 w-3.5" />
            Send App Announcement
          </button>
        </div>
      </div>

      {/* 6 Executive KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.onClick}
              className="group flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#121216]/90 p-5 text-left backdrop-blur-md transition-colors hover:border-amber-500/40"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-zinc-400">{kpi.label}</span>
                <Icon className={`h-4 w-4 ${kpi.accent}`} />
              </div>
              <div className="mt-3">
                {loading ? (
                  <div className="h-8 w-24 animate-pulse rounded bg-white/[0.06]" />
                ) : (
                  <p className="font-mono text-2xl font-semibold tracking-tight text-zinc-100 tabular-nums">
                    {kpi.value}
                  </p>
                )}
                <p className="mt-1 text-xs text-zinc-500 tabular-nums">{kpi.sub}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Clickable Pending Approvals Action Strip */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121216]/90 p-5 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3.5">
          <div className="flex items-center gap-2">
            <Crown className="h-4 w-4 text-amber-400" />
            <div>
              <h3 className="font-display text-sm font-semibold text-zinc-100">
                Action Required: Pending Approvals Queue
              </h3>
              <p className="text-xs text-zinc-500">
                Click any box below to review and approve pending requests from hosts.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('hosts')}
            className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 hover:text-amber-300"
          >
            Open Host Approvals &amp; Payouts
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => onNavigate('hosts')}
            className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#09090B] px-4 py-3 text-left hover:border-amber-500/40 transition-colors"
          >
            <div>
              <p className="text-xs font-medium text-zinc-300">New Host Registrations (₹590)</p>
              <p className="mt-0.5 text-[11px] text-zinc-500">Verify payment screenshot &amp; approve host</p>
            </div>
            <span className="font-mono text-xl font-bold text-amber-400 tabular-nums">
              {formatNumber(pendingOnboardingCount)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('hosts')}
            className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#09090B] px-4 py-3 text-left hover:border-amber-500/40 transition-colors"
          >
            <div>
              <p className="text-xs font-medium text-zinc-300">Host Membership Upgrades</p>
              <p className="mt-0.5 text-[11px] text-zinc-500">₹5K Pro / ₹10K Elite / ₹50K Master requests</p>
            </div>
            <span className="font-mono text-xl font-bold text-purple-400 tabular-nums">
              {formatNumber(pendingTierUpgradesCount)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('hosts')}
            className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#09090B] px-4 py-3 text-left hover:border-amber-500/40 transition-colors"
          >
            <div>
              <p className="text-xs font-medium text-zinc-300">Host Withdrawal Requests</p>
              <p className="mt-0.5 text-[11px] text-zinc-500">Awaiting UPI or Bank transfer approval</p>
            </div>
            <span className="font-mono text-xl font-bold text-emerald-400 tabular-nums">
              {formatNumber(pendingWithdrawalsCount)}
            </span>
          </button>
        </div>
      </section>

      {/* Today's Financial & Economy Summary */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121216]/90 p-5 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3.5">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-emerald-400" />
            <div>
              <h3 className="font-display text-sm font-semibold text-zinc-100">
                Income, Payouts &amp; Coin Economy Summary
              </h3>
              <p className="text-xs text-zinc-500">
                Current Rate: ₹1 = {financialMetrics.coinsPerInr} coins ·{' '}
                {financialMetrics.hostPayoutPct}% Host Payout Share · {financialMetrics.netMarginPct}% Platform Profit Share
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('monetization')}
            className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 hover:text-amber-300"
          >
            Edit Coin &amp; Payout Rates
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl border border-white/[0.07] bg-[#09090B] p-3.5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Coins Purchased / Spent</span>
              <Coins className="h-3.5 w-3.5 text-amber-400" />
            </div>
            <p className="mt-1.5 font-mono text-base font-bold text-zinc-100 tabular-nums">
              +{formatNumber(financialMetrics.effectivePurchasedCoins)} / -
              {formatNumber(financialMetrics.effectiveSpentCoins)}
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
              Today: +{formatNumber(financialMetrics.todayCoinsPurchased)} bought / -
              {formatNumber(financialMetrics.todayCoinsSpent)} spent
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-[#09090B] p-3.5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Total Host Income Due ({financialMetrics.hostPayoutPct}%)</span>
              <Wallet className="h-3.5 w-3.5 text-rose-400" />
            </div>
            <p className="mt-1.5 font-mono text-base font-bold text-rose-400 tabular-nums">
              ₹{formatNumber(financialMetrics.totalHostPayoutLiabilityInr)}
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              1,000 coins = ₹
              {((1000 / financialMetrics.coinsPerInr) * (financialMetrics.hostPayoutPct / 100)).toFixed(
                0
              )}{' '}
              host payout
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-[#09090B] p-3.5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>AI Offline Reply Earnings</span>
              <Bot className="h-3.5 w-3.5 text-purple-400" />
            </div>
            <p className="mt-1.5 font-mono text-base font-bold text-purple-300 tabular-nums">
              {formatNumber(financialMetrics.aiAvatarOfflineCoins)} coins
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              Host passive share: {appConfig.monetization.aiAvatarHostSharePercent}%
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-[#09090B] p-3.5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Direct &amp; Level Referral Income</span>
              <Crown className="h-3.5 w-3.5 text-amber-400" />
            </div>
            <p className="mt-1.5 font-mono text-base font-bold text-amber-400 tabular-nums">
              ₹{formatNumber(financialMetrics.referralCommissionsInr)}
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              Total referral &amp; team bonuses earned
            </p>
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-[#09090B] p-3.5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Est. Platform Profit ({financialMetrics.netMarginPct}%)</span>
              <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
            </div>
            <p className="mt-1.5 font-mono text-base font-bold text-emerald-400 tabular-nums">
              ₹{formatNumber(financialMetrics.estimatedNetMarginInr)}
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              Net margin after {financialMetrics.hostPayoutPct}% host share
            </p>
          </div>
        </div>
      </section>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* User Signups / Activity Trend */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#121216] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-semibold text-zinc-100">
                Daily User Signups &amp; Activity
              </h3>
              <p className="mt-0.5 text-xs text-zinc-500">
                New user registrations and active logins over the last 14 days
              </p>
            </div>
            <span className="font-mono text-xs text-zinc-500 tabular-nums">
              {signupTrend.length} days
            </span>
          </div>

          {signupTrend.length === 0 ? (
            <div className="flex h-60 flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.08] text-center px-4">
              <p className="text-sm font-medium text-zinc-300">No dated user activity yet</p>
              <p className="mt-1 text-xs text-zinc-500">
                Daily signup trends appear here automatically as users register in the app.
              </p>
            </div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={signupTrend} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="amberFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#F59E0B" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(255,255,255,0.05)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#71717A', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#71717A', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#121216',
                      borderColor: 'rgba(255,255,255,0.12)',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                    labelStyle={{ color: '#E4E4E7' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="users"
                    name="Users"
                    stroke="#F59E0B"
                    strokeWidth={2}
                    fill="url(#amberFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Wallet Coins Credit vs Debit */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#121216] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-semibold text-zinc-100">
                Daily Coins Added vs Coins Spent
              </h3>
              <p className="mt-0.5 text-xs text-zinc-500">
                Daily comparison of coins recharged/rewarded vs coins spent on chats &amp; calls
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-zinc-400">
              <span className="text-emerald-400">Coins Added</span>
              <span aria-hidden="true">·</span>
              <span className="text-rose-400">Coins Spent</span>
            </div>
          </div>

          {coinFlowData.length === 0 ? (
            <div className="flex h-60 flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.08] text-center px-4">
              <p className="text-sm font-medium text-zinc-300">No coin transactions recorded yet</p>
              <p className="mt-1 text-xs text-zinc-500">
                Daily coin additions and spending will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={coinFlowData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.05)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#71717A', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#71717A', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#121216',
                      borderColor: 'rgba(255,255,255,0.12)',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                    labelStyle={{ color: '#E4E4E7' }}
                  />
                  <Bar dataKey="credits" name="Coins Added" fill="#10B981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="debits" name="Coins Spent" fill="#F43F5E" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Live Quick Panels */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Recently Joined Users */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#121216]">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
            <h3 className="font-display text-sm font-semibold text-zinc-100">
              Recently Joined Users
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('users')}
              className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 hover:text-amber-300"
            >
              View all users
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {recentUsers.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-zinc-500">
              No registered users found yet.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {recentUsers.map((user) => (
                <button
                  key={user.uid}
                  type="button"
                  onClick={() => onInspectUser(user.uid)}
                  className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-white/[0.025] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar src={user.avatar} name={user.name} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-zinc-100">{user.name}</p>
                      <p className="truncate text-xs text-zinc-500">
                        <span className={user.isOnline ? 'text-emerald-400' : 'text-zinc-500'}>
                          {user.isOnline ? 'Online' : 'Offline'}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>{formatRelativeTime(user.createdAt)}</span>
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-xs font-medium text-amber-400 tabular-nums">
                      {formatNumber(user.coins)} coins
                    </p>
                    {user.isBanned && (
                      <p className="text-[11px] font-medium text-rose-400">Blocked</p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Latest Transactions */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#121216]">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
            <h3 className="font-display text-sm font-semibold text-zinc-100">
              Recent Wallet Activity
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 hover:text-amber-300"
            >
              Open full history
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {latestTransactions.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-zinc-500">
              No wallet transactions recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {latestTransactions.map((tx) => {
                const owner = userMap.get(tx.uid);
                return (
                  <div
                    key={tx.rawPath}
                    className="flex items-center justify-between gap-3 px-5 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-zinc-100">
                        {owner?.name || tx.uid || 'System'}
                      </p>
                      <p className="truncate text-xs text-zinc-500">
                        <span>{tx.reason}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{formatRelativeTime(tx.timestamp)}</span>
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`font-mono text-sm font-semibold tabular-nums ${
                          tx.isDebit ? 'text-rose-400' : 'text-emerald-400'
                        }`}
                      >
                        {tx.isDebit ? '-' : '+'}
                        {formatNumber(tx.amount)} coins
                      </p>
                      <p className="text-[11px] text-zinc-500">{formatLedgerLabel(tx.ledgerType)}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <ConfirmModal
        open={confirmMaintenance}
        title={
          appConfig.maintenanceMode ? 'Turn OFF Maintenance Mode?' : 'Turn ON Maintenance Mode?'
        }
        description={
          appConfig.maintenanceMode
            ? 'Are you sure? Users will immediately regain normal access to the HoneyBee Android app.'
            : 'Are you sure? Users opening HoneyBee will see the maintenance notice configured in App Settings.'
        }
        confirmLabel={appConfig.maintenanceMode ? 'Turn Off Maintenance' : 'Turn On Maintenance'}
        tone={appConfig.maintenanceMode ? 'amber' : 'danger'}
        busy={togglingMaint}
        onConfirm={() => void handleToggleMaintenance()}
        onCancel={() => setConfirmMaintenance(false)}
      />
    </div>
  );
}
