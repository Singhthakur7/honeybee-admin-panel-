import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Crown,
  ExternalLink,
  Plus,
  Save,
  Search,
  Settings2,
  ShieldAlert,
  Star,
  Trash2,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import type {
  HostApplication,
  HostLevel,
  HostUpgradeTier,
  HostWithdrawal,
  RawJsonTarget,
} from '../../types/honybee';
import { formatNumber, formatTimestamp } from '../../utils/adapters';
import { toSafeErrorMessage } from '../../utils/apiError';
import { UserAvatar } from '../ui/UserAvatar';

interface HostsModuleProps {
  onInspectUser: (uid: string) => void;
  onOpenRawJson: (target: RawJsonTarget) => void;
  onPreviewImage: (img: { url: string; caption?: string }) => void;
}

type HostsSubTab = 'settings' | 'applications' | 'directory' | 'payouts';

const HOST_LEVELS: HostLevel[] = ['Bronze', 'Silver', 'Gold', 'Diamond'];

export function HostsModule({ onInspectUser, onOpenRawJson, onPreviewImage }: HostsModuleProps) {
  const {
    users,
    userMap,
    appConfig,
    hostApplications,
    hostWithdrawals,
    violations,
    saveHostSettings,
    approveHostApplication,
    rejectHostApplication,
    updateUserProfile,
    updateHostWithdrawalStatus,
    createViolation,
    updateViolationStatus,
    deleteViolation,
  } = useFirebaseData();
  const { toast } = useToast();

  const [subTab, setSubTab] = useState<HostsSubTab>('applications');

  // Sub-tab 1: Host Settings & Tiers
  const hs = appConfig.hostSettings;
  const [baseFee, setBaseFee] = useState(String(hs.registrationFeeBaseInr));
  const [gstFee, setGstFee] = useState(String(hs.gstInr));
  const [totalFee, setTotalFee] = useState(String(hs.totalRegistrationFeeInr));
  const [upiInstructions, setUpiInstructions] = useState(hs.upiOrPaymentInstructions);
  const [aiHostEngagement, setAiHostEngagement] = useState(hs.aiHostEngagementEnabled);
  const [tiers, setTiers] = useState<HostUpgradeTier[]>(hs.upgradeTiers);
  const [savingSettings, setSavingSettings] = useState(false);

  // Sub-tab 2: Applications
  const [appFilter, setAppFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [busyAppId, setBusyAppId] = useState<string | null>(null);
  const [rejectNotes, setRejectNotes] = useState<Record<string, string>>({});

  // Sub-tab 3: Verified Hosts & Team Tree
  const [hostSearch, setHostSearch] = useState('');
  const [expandedHostUid, setExpandedHostUid] = useState<string | null>(null);

  // Sub-tab 4: Withdrawals & Violations
  const [withdrawalFilter, setWithdrawalFilter] = useState<'all' | 'pending' | 'paid' | 'rejected'>('pending');
  const [withdrawalNotes, setWithdrawalNotes] = useState<Record<string, string>>({});
  const [busyWithdrawalId, setBusyWithdrawalId] = useState<string | null>(null);

  const [vUid, setVUid] = useState('');
  const [vRole, setVRole] = useState<'user' | 'host'>('host');
  const [vSeverity, setVSeverity] = useState<'warning' | 'strike' | 'ban'>('warning');
  const [vReason, setVReason] = useState('');
  const [vAction, setVAction] = useState('');
  const [vAlsoBan, setVAlsoBan] = useState(false);
  const [creatingViolation, setCreatingViolation] = useState(false);

  useEffect(() => {
    setBaseFee(String(hs.registrationFeeBaseInr));
    setGstFee(String(hs.gstInr));
    setTotalFee(String(hs.totalRegistrationFeeInr));
    setUpiInstructions(hs.upiOrPaymentInstructions);
    setAiHostEngagement(hs.aiHostEngagementEnabled);
    setTiers(hs.upgradeTiers);
  }, [hs]);

  const hosts = useMemo(() => users.filter((u) => u.isHost), [users]);

  const teamMembersByHost = useMemo(() => {
    const map = new Map<string, typeof users>();
    for (const host of hosts) {
      const refCodeLower = host.referralCode.toLowerCase();
      const referred = users.filter((u) => {
        if (u.uid === host.uid || !u.referredBy) return false;
        const rb = u.referredBy.toLowerCase();
        return rb === host.uid.toLowerCase() || (refCodeLower && rb === refCodeLower);
      });
      map.set(host.uid, referred);
    }
    return map;
  }, [hosts, users]);

  const filteredHosts = useMemo(() => {
    const q = hostSearch.trim().toLowerCase();
    if (!q) return hosts;
    return hosts.filter(
      (h) =>
        h.name.toLowerCase().includes(q) ||
        h.uid.toLowerCase().includes(q) ||
        h.hostTier.toLowerCase().includes(q) ||
        h.hostLevel.toLowerCase().includes(q)
    );
  }, [hosts, hostSearch]);

  const filteredApplications = useMemo(() => {
    if (appFilter === 'all') return hostApplications;
    return hostApplications.filter((a) => a.status === appFilter);
  }, [hostApplications, appFilter]);

  const filteredWithdrawals = useMemo(() => {
    if (withdrawalFilter === 'all') return hostWithdrawals;
    return hostWithdrawals.filter((w) => w.status === withdrawalFilter);
  }, [hostWithdrawals, withdrawalFilter]);

  const pendingAppsCount = hostApplications.filter((a) => a.status === 'pending').length;
  const pendingWithdrawalsCount = hostWithdrawals.filter((w) => w.status === 'pending').length;

  const coinsToHostInr = (coins: number): number => {
    const perInr = Math.max(1, appConfig.monetization.coinsPerInr || 10);
    const pct = Math.max(0, appConfig.monetization.hostPayoutPercent || 36);
    return (coins / perInr) * (pct / 100);
  };

  const handleSaveHostSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const b = Math.max(0, Number(baseFee) || 0);
      const g = Math.max(0, Number(gstFee) || 0);
      const t = Math.max(0, Number(totalFee) || b + g);
      await saveHostSettings({
        registrationFeeBaseInr: b,
        gstInr: g,
        totalRegistrationFeeInr: t,
        upiOrPaymentInstructions: upiInstructions.trim(),
        aiHostEngagementEnabled: aiHostEngagement,
        upgradeTiers: tiers.map((tier, idx) => ({
          id: tier.id || `tier_${idx}`,
          name: tier.name.trim() || `Tier ${idx + 1}`,
          feeInr: Math.max(0, Number(tier.feeInr) || 0),
          isActive: tier.isActive,
        })),
      });
      toast('success', 'Host settings & tiers saved', 'Updated /appConfig/hostSettings.');
    } catch (err) {
      toast('error', 'Failed to save host settings', toSafeErrorMessage(err));
    } finally {
      setSavingSettings(false);
    }
  };

  const handleApproveApp = async (app: HostApplication) => {
    setBusyAppId(app.id);
    try {
      const { bonusCreditedTo } = await approveHostApplication(app);
      toast(
        'success',
        'Host application approved',
        bonusCreditedTo
          ? `Promoted to ${app.requestedTier} & credited ₹${appConfig.monetization.directHostReferralBonusInr} referral bonus to ${bonusCreditedTo}.`
          : `Promoted ${app.userName || app.uid} to verified Host (${app.requestedTier}).`
      );
    } catch (err) {
      toast('error', 'Approval failed', toSafeErrorMessage(err));
    } finally {
      setBusyAppId(null);
    }
  };

  const handleRejectApp = async (app: HostApplication) => {
    setBusyAppId(app.id);
    try {
      await rejectHostApplication(app.id, rejectNotes[app.id] || 'Rejected by admin');
      toast('info', 'Host application rejected');
    } catch (err) {
      toast('error', 'Rejection failed', toSafeErrorMessage(err));
    } finally {
      setBusyAppId(null);
    }
  };

  const handleWithdrawalAction = async (w: HostWithdrawal, status: 'paid' | 'rejected') => {
    setBusyWithdrawalId(w.id);
    try {
      await updateHostWithdrawalStatus(
        w.id,
        status,
        withdrawalNotes[w.id] || (status === 'paid' ? 'Paid by admin' : 'Rejected by admin')
      );
      toast(
        status === 'paid' ? 'success' : 'info',
        status === 'paid' ? 'Withdrawal marked Paid' : 'Withdrawal rejected'
      );
    } catch (err) {
      toast('error', 'Failed to update withdrawal', toSafeErrorMessage(err));
    } finally {
      setBusyWithdrawalId(null);
    }
  };

  const handleCreateViolation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vUid || !vReason.trim()) {
      toast('error', 'Select a user/host and enter a violation reason');
      return;
    }
    setCreatingViolation(true);
    try {
      const targetUser = userMap.get(vUid);
      await createViolation({
        uid: vUid,
        userName: targetUser?.name || vUid,
        role: vRole,
        severity: vSeverity,
        reason: vReason,
        actionTaken: vAction || (vAlsoBan ? 'Account banned' : 'Official warning issued'),
        alsoBanUser: vAlsoBan || vSeverity === 'ban',
      });
      toast('success', 'Violation recorded', 'Logged to /violations in Firebase.');
      setVUid('');
      setVReason('');
      setVAction('');
      setVAlsoBan(false);
    } catch (err) {
      toast('error', 'Failed to log violation', toSafeErrorMessage(err));
    } finally {
      setCreatingViolation(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-100">
            Hosts &amp; Hive Network
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Manage ₹590 host onboarding, upgrade tiers, verified host directory, referral teams,
            payouts, and policy violations.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onOpenRawJson({
              title: 'Host Settings (/appConfig/hostSettings)',
              path: 'appConfig/hostSettings',
              data: appConfig.hostSettings,
            })
          }
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#121216] px-3.5 py-2 text-xs font-medium text-zinc-300 hover:text-amber-400 self-start sm:self-auto"
        >
          <Code2 className="h-3.5 w-3.5" />
          Host Settings JSON
        </button>
      </div>

      {/* 4 Sub-Tab Bar */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/[0.08] bg-[#121216] p-1.5">
        {[
          {
            key: 'applications' as const,
            label: 'Applications & Tiers',
            icon: ClipboardCheck,
            badge: pendingAppsCount,
          },
          {
            key: 'directory' as const,
            label: 'Verified Hosts & Team',
            icon: Crown,
            badge: hosts.length,
          },
          {
            key: 'payouts' as const,
            label: 'Payouts & Violations',
            icon: Wallet,
            badge: pendingWithdrawalsCount + violations.filter((v) => v.status === 'active').length,
          },
          {
            key: 'settings' as const,
            label: 'Host Settings & Tiers',
            icon: Settings2,
            badge: undefined,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSubTab(tab.key)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-amber-500 text-zinc-950'
                  : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
              {typeof tab.badge === 'number' && (
                <span
                  className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                    active ? 'bg-black/20 text-zinc-950' : 'bg-white/[0.06] text-zinc-300'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* SUB-TAB 1: HOST SETTINGS & TIERS (/appConfig/hostSettings) */}
      {subTab === 'settings' && (
        <form
          onSubmit={handleSaveHostSettings}
          className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#121216] p-6"
        >
          <div className="border-b border-white/[0.06] pb-4">
            <h3 className="font-display text-base font-semibold text-zinc-100">
              Host Onboarding Fee &amp; Upgrade Tiers (/appConfig/hostSettings)
            </h3>
            <p className="mt-0.5 text-xs text-zinc-400">
              Configure base registration fee, GST, payment instructions, AI Host engagement toggle,
              and upgrade tier pricing.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Registration Base Fee (₹ INR)
              </label>
              <input
                type="number"
                min={0}
                value={baseFee}
                onChange={(e) => {
                  const val = e.target.value;
                  setBaseFee(val);
                  setTotalFee(String((Number(val) || 0) + (Number(gstFee) || 0)));
                }}
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">GST (₹ INR)</label>
              <input
                type="number"
                min={0}
                value={gstFee}
                onChange={(e) => {
                  const val = e.target.value;
                  setGstFee(val);
                  setTotalFee(String((Number(baseFee) || 0) + (Number(val) || 0)));
                }}
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Total Registration Fee (₹ INR)
              </label>
              <input
                type="number"
                min={0}
                value={totalFee}
                onChange={(e) => setTotalFee(e.target.value)}
                className="w-full rounded-xl border border-amber-500/40 bg-[#09090B] px-3.5 py-2.5 font-mono text-sm font-semibold text-amber-400 tabular-nums focus:border-amber-500/70 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              UPI ID / Payment Instructions
            </label>
            <textarea
              rows={2}
              value={upiInstructions}
              onChange={(e) => setUpiInstructions(e.target.value)}
              placeholder="e.g. Pay ₹590 to honeybee@upi and upload UTR screenshot..."
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
            />
          </div>

          <label className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.07] bg-[#09090B] px-4 py-3 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-zinc-100">AI Host Engagement Enabled</p>
              <p className="text-xs text-zinc-500">
                Allow verified Hosts&apos; AI Avatars to engage users automatically while offline
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={aiHostEngagement}
              onClick={() => setAiHostEngagement((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                aiHostEngagement ? 'bg-amber-500' : 'bg-zinc-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  aiHostEngagement ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </label>

          {/* Editable Upgrade Tiers */}
          <div className="space-y-3 rounded-xl border border-white/[0.07] bg-[#09090B] p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-zinc-200">Host Upgrade Tiers</p>
              <button
                type="button"
                onClick={() =>
                  setTiers((prev) => [
                    ...prev,
                    { id: `tier_${Date.now().toString(36)}`, name: 'New Tier', feeInr: 2500, isActive: true },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#121216] px-2.5 py-1 text-xs font-medium text-amber-400 hover:border-amber-500/40"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Tier
              </button>
            </div>

            <div className="space-y-2.5">
              {tiers.map((tier, idx) => (
                <div
                  key={tier.id}
                  className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 items-center rounded-lg border border-white/[0.06] bg-[#121216] p-3"
                >
                  <div className="sm:col-span-5">
                    <label className="mb-1 block text-[10px] text-zinc-500">Tier Name</label>
                    <input
                      type="text"
                      value={tier.name}
                      onChange={(e) => {
                        const next = [...tiers];
                        next[idx] = { ...tier, name: e.target.value };
                        setTiers(next);
                      }}
                      className="w-full rounded-lg border border-white/[0.08] bg-[#09090B] px-3 py-1.5 text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-[10px] text-zinc-500">Fee (₹ INR)</label>
                    <input
                      type="number"
                      min={0}
                      value={tier.feeInr}
                      onChange={(e) => {
                        const next = [...tiers];
                        next[idx] = { ...tier, feeInr: Number(e.target.value) || 0 };
                        setTiers(next);
                      }}
                      className="w-full rounded-lg border border-white/[0.08] bg-[#09090B] px-3 py-1.5 font-mono text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-center gap-2 pt-3 sm:pt-4">
                    <input
                      type="checkbox"
                      checked={tier.isActive}
                      onChange={(e) => {
                        const next = [...tiers];
                        next[idx] = { ...tier, isActive: e.target.checked };
                        setTiers(next);
                      }}
                      className="h-4 w-4 rounded accent-amber-500"
                    />
                    <span className="text-xs text-zinc-400">Active</span>
                  </div>
                  <div className="sm:col-span-1 flex justify-end pt-2 sm:pt-4">
                    <button
                      type="button"
                      onClick={() => setTiers((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove tier"
                      className="rounded-lg p-1.5 text-zinc-500 hover:bg-rose-500/10 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {savingSettings ? 'Saving...' : 'Save Host Settings & Tiers'}
            </button>
          </div>
        </form>
      )}

      {/* SUB-TAB 2: HOST & TIER APPLICATIONS (/hostApplications) */}
      {subTab === 'applications' && (
        <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
            <h3 className="font-display text-sm font-semibold text-zinc-100">
              Host Onboarding &amp; Tier Upgrade Applications (/hostApplications)
            </h3>
            <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#09090B] p-1">
              {(['pending', 'approved', 'rejected', 'all'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setAppFilter(status)}
                  className={`rounded-lg px-3 py-1 text-xs font-medium capitalize transition-colors ${
                    appFilter === status
                      ? 'bg-amber-500 text-zinc-950 font-semibold'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          {filteredApplications.length === 0 ? (
            <div className="px-6 py-16 text-center text-sm text-zinc-500">
              No {appFilter === 'all' ? '' : appFilter} host applications in{' '}
              <span className="font-mono">/hostApplications</span>.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {filteredApplications.map((app) => {
                const user = userMap.get(app.uid);
                const referrer = app.referredByHostUid
                  ? userMap.get(app.referredByHostUid)
                  : user?.referredBy
                    ? userMap.get(user.referredBy)
                    : undefined;
                return (
                  <div key={app.id} className="p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <UserAvatar
                        src={user?.avatar || ''}
                        name={user?.name || app.userName || app.uid}
                        size="md"
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => app.uid && onInspectUser(app.uid)}
                            className="font-semibold text-zinc-100 hover:text-amber-400 transition-colors"
                          >
                            {user?.name || app.userName || 'Unknown Applicant'}
                          </button>
                          <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                            {app.type === 'tier_upgrade' ? 'Tier Upgrade' : '₹590 Onboarding'} ·{' '}
                            {app.requestedTier}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-medium capitalize ${
                              app.status === 'approved'
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : app.status === 'rejected'
                                  ? 'bg-rose-500/15 text-rose-400'
                                  : 'bg-zinc-800 text-zinc-300'
                            }`}
                          >
                            {app.status}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400 font-mono">
                          <span>UID: {app.uid || '—'}</span>
                          <span>Amount: ₹{formatNumber(app.amountInr)}</span>
                          {app.paymentRef && <span>UTR/Ref: {app.paymentRef}</span>}
                          <span>{formatTimestamp(app.createdAt)}</span>
                        </div>

                        {(app.referredByHostUid || user?.referredBy) && (
                          <p className="text-xs text-emerald-400">
                            Referred by Host: {referrer?.name || app.referredByHostUid || user?.referredBy}{' '}
                            (auto-credits ₹{appConfig.monetization.directHostReferralBonusInr} on approval)
                          </p>
                        )}

                        {app.screenshotUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              onPreviewImage({
                                url: app.screenshotUrl,
                                caption: `Payment Proof · ${app.userName || app.uid}`,
                              })
                            }
                            className="inline-flex items-center gap-1 text-xs text-amber-400 hover:underline pt-0.5"
                          >
                            <ExternalLink className="h-3 w-3" />
                            View Payment Screenshot
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center shrink-0">
                      {app.status === 'pending' && (
                        <>
                          <input
                            type="text"
                            value={rejectNotes[app.id] || ''}
                            onChange={(e) =>
                              setRejectNotes((prev) => ({ ...prev, [app.id]: e.target.value }))
                            }
                            placeholder="Optional note / reason"
                            className="rounded-lg border border-white/[0.08] bg-[#09090B] px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={busyAppId === app.id}
                            onClick={() => void handleApproveApp(app)}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve Host
                          </button>
                          <button
                            type="button"
                            disabled={busyAppId === app.id}
                            onClick={() => void handleRejectApp(app)}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onOpenRawJson({
                            title: `Host Application (${app.id})`,
                            path: `hostApplications/${app.id}`,
                            data: app.raw,
                          })
                        }
                        className="rounded-lg border border-white/[0.08] bg-zinc-900 p-2 text-zinc-400 hover:text-amber-400"
                        title="Raw JSON"
                      >
                        <Code2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SUB-TAB 3: VERIFIED HOSTS & TEAM TREE (/users where isHost === true) */}
      {subTab === 'directory' && (
        <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
          <div className="flex flex-col gap-3 border-b border-white/[0.06] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-display text-sm font-semibold text-zinc-100">
                Verified Hosts &amp; Hive Team Directory ({hosts.length})
              </h3>
              <p className="text-xs text-zinc-500">
                Live view of <span className="font-mono">/users</span> where{' '}
                <span className="font-mono">isHost === true</span>
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={hostSearch}
                onChange={(e) => setHostSearch(e.target.value)}
                placeholder="Search host name, tier, level..."
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] py-2 pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
              />
            </div>
          </div>

          {filteredHosts.length === 0 ? (
            <div className="px-6 py-16 text-center text-sm text-zinc-500">
              No verified hosts found yet. Approve an application or set{' '}
              <span className="font-mono">isHost: true</span> on a user profile.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-white/[0.08] text-xs font-medium text-zinc-500">
                    <th className="px-5 py-3">Host</th>
                    <th className="px-4 py-3">Green Tick</th>
                    <th className="px-4 py-3">Level &amp; Rating</th>
                    <th className="px-4 py-3">Today / Lifetime Earnings</th>
                    <th className="px-4 py-3">AI Avatar</th>
                    <th className="px-4 py-3">Referred Team</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-sm">
                  {filteredHosts.map((host) => {
                    const team = teamMembersByHost.get(host.uid) ?? [];
                    const isExpanded = expandedHostUid === host.uid;
                    return (
                      <React.Fragment key={host.uid}>
                        <tr className="hover:bg-white/[0.02]">
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3">
                              <UserAvatar src={host.avatar} name={host.name} size="md" />
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => onInspectUser(host.uid)}
                                  className="font-semibold text-zinc-100 hover:text-amber-400 truncate block"
                                >
                                  {host.name}
                                </button>
                                <p className="font-mono text-[11px] text-zinc-500">
                                  {host.hostTier || 'Starter'} · {host.uid.slice(0, 12)}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-3.5">
                            <button
                              type="button"
                              onClick={() =>
                                void updateUserProfile(host.uid, {
                                  isVerifiedHost: !host.isVerifiedHost,
                                  verifiedHost: !host.isVerifiedHost,
                                })
                                  .then(() =>
                                    toast(
                                      'success',
                                      `Green Tick ${!host.isVerifiedHost ? 'enabled' : 'removed'} for ${host.name}`
                                    )
                                  )
                                  .catch((err) =>
                                    toast('error', 'Update failed', toSafeErrorMessage(err))
                                  )
                              }
                              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                                host.isVerifiedHost
                                  ? 'bg-emerald-500/15 text-emerald-400'
                                  : 'bg-zinc-800 text-zinc-400'
                              }`}
                            >
                              <BadgeCheck className="h-3.5 w-3.5" />
                              {host.isVerifiedHost ? 'Verified' : 'Unverified'}
                            </button>
                          </td>

                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              <select
                                value={host.hostLevel}
                                onChange={(e) =>
                                  void updateUserProfile(host.uid, {
                                    hostLevel: e.target.value as HostLevel,
                                  })
                                    .then(() =>
                                      toast('success', `Updated ${host.name} to ${e.target.value}`)
                                    )
                                    .catch((err) =>
                                      toast('error', 'Update failed', toSafeErrorMessage(err))
                                    )
                                }
                                className="rounded-lg border border-white/[0.08] bg-[#09090B] px-2.5 py-1 text-xs font-medium text-zinc-100 focus:border-amber-500/60 focus:outline-none"
                              >
                                {HOST_LEVELS.map((lvl) => (
                                  <option key={lvl} value={lvl}>
                                    {lvl}
                                  </option>
                                ))}
                              </select>
                              <span className="inline-flex items-center gap-1 font-mono text-xs text-amber-400 tabular-nums">
                                <Star className="h-3 w-3 fill-amber-400" />
                                {host.starRating.toFixed(1)}
                              </span>
                            </div>
                          </td>

                          <td className="px-4 py-3.5 font-mono text-xs tabular-nums">
                            <p className="text-zinc-200">
                              Today: {formatNumber(host.todayEarnedCoins)} c (₹
                              {coinsToHostInr(host.todayEarnedCoins).toFixed(0)})
                            </p>
                            <p className="text-emerald-400">
                              Life: {formatNumber(host.lifetimeEarnedCoins)} c (₹
                              {coinsToHostInr(host.lifetimeEarnedCoins).toFixed(0)})
                              {host.hostWalletInr > 0 && ` · Wallet ₹${formatNumber(host.hostWalletInr)}`}
                            </p>
                          </td>

                          <td className="px-4 py-3.5">
                            <button
                              type="button"
                              onClick={() =>
                                void updateUserProfile(host.uid, {
                                  aiAvatarEnabled: !host.aiAvatarEnabled,
                                })
                                  .then(() =>
                                    toast(
                                      'info',
                                      `AI Avatar ${!host.aiAvatarEnabled ? 'enabled' : 'disabled'} for ${host.name}`
                                    )
                                  )
                                  .catch((err) =>
                                    toast('error', 'Update failed', toSafeErrorMessage(err))
                                  )
                              }
                              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium ${
                                host.aiAvatarEnabled
                                  ? 'bg-purple-500/15 text-purple-300'
                                  : 'bg-zinc-800 text-zinc-400'
                              }`}
                            >
                              <Bot className="h-3.5 w-3.5" />
                              {host.aiAvatarEnabled ? 'Active' : 'Off'}
                            </button>
                          </td>

                          <td className="px-4 py-3.5">
                            <button
                              type="button"
                              onClick={() => setExpandedHostUid(isExpanded ? null : host.uid)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#09090B] px-2.5 py-1 font-mono text-xs text-zinc-300 hover:border-amber-500/40 hover:text-amber-400 tabular-nums"
                            >
                              <Users className="h-3.5 w-3.5" />
                              {team.length} members
                            </button>
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="bg-[#09090B]/60">
                            <td colSpan={6} className="px-6 py-4">
                              <p className="mb-2 text-xs font-semibold text-zinc-300">
                                Direct Referred Team for {host.name} ({team.length})
                              </p>
                              {team.length === 0 ? (
                                <p className="text-xs text-zinc-500">
                                  No users have signed up with this host&apos;s referral code (
                                  {host.referralCode || host.uid}) yet.
                                </p>
                              ) : (
                                <div className="flex flex-wrap gap-2">
                                  {team.map((member) => (
                                    <button
                                      key={member.uid}
                                      type="button"
                                      onClick={() => onInspectUser(member.uid)}
                                      className="inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#121216] px-3 py-1.5 text-xs text-zinc-200 hover:border-amber-500/40"
                                    >
                                      <span>{member.name}</span>
                                      {member.isHost && (
                                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                          Host
                                        </span>
                                      )}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* SUB-TAB 4: PAYOUT REQUESTS & VIOLATIONS (/hostWithdrawals & /violations) */}
      {subTab === 'payouts' && (
        <div className="space-y-8">
          {/* Host Withdrawals */}
          <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-amber-400" />
                <h3 className="font-display text-sm font-semibold text-zinc-100">
                  Host Payout Requests (/hostWithdrawals)
                </h3>
              </div>
              <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#09090B] p-1">
                {(['pending', 'paid', 'rejected', 'all'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setWithdrawalFilter(status)}
                    className={`rounded-lg px-3 py-1 text-xs font-medium capitalize transition-colors ${
                      withdrawalFilter === status
                        ? 'bg-amber-500 text-zinc-950 font-semibold'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>

            {filteredWithdrawals.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-zinc-500">
                No {withdrawalFilter === 'all' ? '' : withdrawalFilter} withdrawal requests in{' '}
                <span className="font-mono">/hostWithdrawals</span>.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {filteredWithdrawals.map((w) => {
                  const host = userMap.get(w.uid);
                  return (
                    <div
                      key={w.id}
                      className="p-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => w.uid && onInspectUser(w.uid)}
                            className="font-semibold text-zinc-100 hover:text-amber-400"
                          >
                            {host?.name || w.userName || w.uid}
                          </button>
                          <span className="font-mono text-sm font-bold text-emerald-400 tabular-nums">
                            ₹{formatNumber(w.amountInr)}
                          </span>
                          {w.coinsDeducted > 0 && (
                            <span className="font-mono text-xs text-zinc-500 tabular-nums">
                              ({formatNumber(w.coinsDeducted)} coins)
                            </span>
                          )}
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-medium capitalize ${
                              w.status === 'paid'
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : w.status === 'rejected'
                                  ? 'bg-rose-500/15 text-rose-400'
                                  : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {w.status}
                          </span>
                        </div>
                        <p className="font-mono text-xs text-zinc-400 break-all">
                          {w.upiId ? `UPI: ${w.upiId}` : ''}
                          {w.upiId && w.bankDetails ? ' · ' : ''}
                          {w.bankDetails ? `Bank: ${w.bankDetails}` : ''}
                          {!w.upiId && !w.bankDetails ? 'No payout destination provided' : ''}
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          Requested {formatTimestamp(w.createdAt)}
                          {w.adminNote ? ` · Note: ${w.adminNote}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center shrink-0">
                        {w.status === 'pending' && (
                          <>
                            <input
                              type="text"
                              value={withdrawalNotes[w.id] || ''}
                              onChange={(e) =>
                                setWithdrawalNotes((prev) => ({ ...prev, [w.id]: e.target.value }))
                              }
                              placeholder="UTR / payout note"
                              className="rounded-lg border border-white/[0.08] bg-[#09090B] px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={busyWithdrawalId === w.id}
                              onClick={() => void handleWithdrawalAction(w, 'paid')}
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Mark Paid
                            </button>
                            <button
                              type="button"
                              disabled={busyWithdrawalId === w.id}
                              onClick={() => void handleWithdrawalAction(w, 'rejected')}
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onOpenRawJson({
                              title: `Withdrawal (${w.id})`,
                              path: `hostWithdrawals/${w.id}`,
                              data: w.raw,
                            })
                          }
                          className="rounded-lg border border-white/[0.08] bg-zinc-900 p-2 text-zinc-400 hover:text-amber-400"
                        >
                          <Code2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Violations & Policy Warnings (/violations) */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
            <form
              onSubmit={handleCreateViolation}
              className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#121216] p-6 xl:col-span-4"
            >
              <div className="flex items-center gap-2 border-b border-white/[0.06] pb-3">
                <ShieldAlert className="h-4 w-4 text-rose-400" />
                <h3 className="font-display text-base font-semibold text-zinc-100">
                  Log Policy Violation / Ban
                </h3>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  User / Host
                </label>
                <select
                  value={vUid}
                  required
                  onChange={(e) => {
                    const uid = e.target.value;
                    setVUid(uid);
                    const target = userMap.get(uid);
                    if (target) setVRole(target.isHost ? 'host' : 'user');
                  }}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2.5 text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none"
                >
                  <option value="">Select account...</option>
                  {users.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.name} {u.isHost ? '(Host)' : ''} · {u.uid.slice(0, 10)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">Role</label>
                  <select
                    value={vRole}
                    onChange={(e) => setVRole(e.target.value as 'user' | 'host')}
                    className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2.5 text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none"
                  >
                    <option value="host">Host</option>
                    <option value="user">User</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-zinc-300">Severity</label>
                  <select
                    value={vSeverity}
                    onChange={(e) => setVSeverity(e.target.value as 'warning' | 'strike' | 'ban')}
                    className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2.5 text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none"
                  >
                    <option value="warning">Warning</option>
                    <option value="strike">Strike</option>
                    <option value="ban">Ban</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">Reason</label>
                <textarea
                  rows={2}
                  required
                  value={vReason}
                  onChange={(e) => setVReason(e.target.value)}
                  placeholder="Describe the policy violation..."
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Action Taken
                </label>
                <input
                  type="text"
                  value={vAction}
                  onChange={(e) => setVAction(e.target.value)}
                  placeholder="e.g. Warning sent / Payout frozen / Banned"
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                />
              </div>

              <label className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/25 bg-rose-500/[0.06] px-3.5 py-2.5 cursor-pointer">
                <span className="text-xs font-medium text-rose-300">Also Ban Account in /users</span>
                <input
                  type="checkbox"
                  checked={vAlsoBan || vSeverity === 'ban'}
                  onChange={(e) => setVAlsoBan(e.target.checked)}
                  className="h-4 w-4 rounded accent-rose-500"
                />
              </label>

              <button
                type="submit"
                disabled={creatingViolation}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-500 transition-colors disabled:opacity-50"
              >
                <AlertTriangle className="h-4 w-4" />
                {creatingViolation ? 'Logging...' : 'Record Violation'}
              </button>
            </form>

            <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216] xl:col-span-8">
              <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
                <h3 className="font-display text-sm font-semibold text-zinc-100">
                  Policy Violations Log (/violations)
                </h3>
                <span className="font-mono text-xs text-zinc-500 tabular-nums">
                  {violations.length} records
                </span>
              </div>

              {violations.length === 0 ? (
                <div className="px-6 py-14 text-center text-sm text-zinc-500">
                  No violations logged in <span className="font-mono">/violations</span>.
                </div>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {violations.map((v) => (
                    <div
                      key={v.id}
                      className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => v.uid && onInspectUser(v.uid)}
                            className="font-semibold text-sm text-zinc-100 hover:text-amber-400"
                          >
                            {userMap.get(v.uid)?.name || v.userName || v.uid}
                          </button>
                          <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] uppercase text-zinc-400">
                            {v.role}
                          </span>
                          <span
                            className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${
                              v.severity === 'ban'
                                ? 'bg-rose-500/15 text-rose-400'
                                : v.severity === 'strike'
                                  ? 'bg-amber-500/15 text-amber-300'
                                  : 'bg-zinc-800 text-zinc-300'
                            }`}
                          >
                            {v.severity}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-300">{v.reason}</p>
                        <p className="text-[11px] text-zinc-500">
                          {v.actionTaken ? `${v.actionTaken} · ` : ''}
                          {formatTimestamp(v.createdAt)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void updateViolationStatus(
                              v.id,
                              v.status === 'resolved' ? 'active' : 'resolved'
                            )
                          }
                          className={`rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                            v.status === 'resolved'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'border border-white/[0.08] bg-zinc-900 text-zinc-300 hover:text-emerald-400'
                          }`}
                        >
                          {v.status === 'resolved' ? 'Resolved' : 'Mark Resolved'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteViolation(v.id)}
                          aria-label="Delete violation"
                          className="rounded-lg border border-white/[0.08] bg-zinc-900 p-1.5 text-zinc-400 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
