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
  Bell,
  Coins,
  Heart,
  MessageSquare,
  Power,
  Receipt,
  Users,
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
  const { users, userMap, chats, likes, transactions, appConfig, loading, saveAppConfig } =
    useFirebaseData();
  const { toast } = useToast();
  const [confirmMaintenance, setConfirmMaintenance] = useState(false);
  const [togglingMaint, setTogglingMaint] = useState(false);

  const onlineCount = useMemo(() => users.filter((u) => u.isOnline).length, [users]);
  const totalCoins = useMemo(() => users.reduce((acc, u) => acc + u.coins, 0), [users]);
  const mutualMatchesCount = useMemo(
    () => Math.floor(likes.filter((l) => l.isMutual).length / 2),
    [likes]
  );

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

  const kpis = [
    {
      label: 'Total Users',
      value: formatNumber(users.length),
      sub: `${users.filter((u) => u.isBanned).length} banned`,
      icon: Users,
      accent: 'text-amber-400',
      onClick: () => onNavigate('users'),
    },
    {
      label: 'Online Now',
      value: formatNumber(onlineCount),
      sub: users.length > 0 ? `${Math.round((onlineCount / users.length) * 100)}% active` : '0% active',
      icon: Wifi,
      accent: 'text-emerald-400',
      onClick: () => onNavigate('users'),
    },
    {
      label: 'Active Chats',
      value: formatNumber(chats.length),
      sub: `${formatNumber(chats.reduce((acc, c) => acc + c.messageCount, 0))} messages`,
      icon: MessageSquare,
      accent: 'text-amber-400',
      onClick: () => onNavigate('chats'),
    },
    {
      label: 'Likes & Matches',
      value: formatNumber(likes.length),
      sub: `${formatNumber(mutualMatchesCount)} mutual matches`,
      icon: Heart,
      accent: 'text-rose-400',
      onClick: () => onNavigate('likes'),
    },
    {
      label: 'Transactions',
      value: formatNumber(transactions.length),
      sub: `${transactions.filter((t) => !t.isDebit).length} credits · ${transactions.filter((t) => t.isDebit).length} debits`,
      icon: Receipt,
      accent: 'text-zinc-300',
      onClick: () => onNavigate('transactions'),
    },
    {
      label: 'Coins in Circulation',
      value: formatNumber(totalCoins),
      sub: users.length > 0 ? `${formatNumber(totalCoins / users.length)} avg / user` : '0 avg / user',
      icon: Coins,
      accent: 'text-amber-400',
      onClick: () => onNavigate('transactions'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-100">
            Live Operations Overview
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Real-time metrics synchronized directly from HoneyBee Firebase Realtime Database.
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
            {appConfig.maintenanceMode ? 'Maintenance: ON' : 'Maintenance: OFF'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('push')}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
          >
            <Bell className="h-3.5 w-3.5" />
            Send Broadcast Push
          </button>
        </div>
      </div>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.onClick}
              className="group flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#121216] p-5 text-left transition-colors hover:border-amber-500/35"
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

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* User Signups / Activity Trend */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#121216] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-semibold text-zinc-100">
                User Signups &amp; Activity Trend
              </h3>
              <p className="mt-0.5 text-xs text-zinc-500">
                Daily registrations &amp; activity timestamps from /users
              </p>
            </div>
            <span className="font-mono text-xs text-zinc-500 tabular-nums">
              {signupTrend.length} days
            </span>
          </div>

          {signupTrend.length === 0 ? (
            <div className="flex h-60 flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.08] text-center px-4">
              <p className="text-sm font-medium text-zinc-300">No dated user records yet</p>
              <p className="mt-1 text-xs text-zinc-500">
                Activity chart populates automatically as users with timestamps appear in /users.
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
                Wallet Coins Credit vs Debit
              </h3>
              <p className="mt-0.5 text-xs text-zinc-500">
                Live coin volume breakdown from /transactions
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-zinc-400">
              <span className="text-emerald-400">Credits</span>
              <span aria-hidden="true">·</span>
              <span className="text-rose-400">Debits</span>
            </div>
          </div>

          {coinFlowData.length === 0 ? (
            <div className="flex h-60 flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.08] text-center px-4">
              <p className="text-sm font-medium text-zinc-300">No wallet transactions recorded</p>
              <p className="mt-1 text-xs text-zinc-500">
                Credit and debit coin volume appears here as /transactions receives live entries.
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
                  <Bar dataKey="credits" name="Credits" fill="#10B981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="debits" name="Debits" fill="#F43F5E" radius={[4, 4, 0, 0]} />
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
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {recentUsers.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-zinc-500">
              No users found under <span className="font-mono text-zinc-400">/users</span> yet.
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
                      <p className="text-[11px] font-medium text-rose-400">Banned</p>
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
              Latest Transactions
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 hover:text-amber-300"
            >
              Open ledger
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {latestTransactions.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-zinc-500">
              No records found under <span className="font-mono text-zinc-400">/transactions</span>{' '}
              yet.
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
                        {formatNumber(tx.amount)}
                      </p>
                      <p className="text-[11px] capitalize text-zinc-500">{tx.category}</p>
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
          appConfig.maintenanceMode ? 'Disable Maintenance Mode?' : 'Enable Maintenance Mode?'
        }
        description={
          appConfig.maintenanceMode
            ? 'Users will immediately regain normal access to the HoneyBee Android application.'
            : 'Users opening HoneyBee will see the maintenance notice configured in App Controls.'
        }
        confirmLabel={appConfig.maintenanceMode ? 'Disable Maintenance' : 'Enable Maintenance'}
        tone={appConfig.maintenanceMode ? 'amber' : 'danger'}
        busy={togglingMaint}
        onConfirm={() => void handleToggleMaintenance()}
        onCancel={() => setConfirmMaintenance(false)}
      />
    </div>
  );
}
