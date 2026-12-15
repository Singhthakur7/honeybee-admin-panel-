import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Crown,
  ExternalLink,
  History,
  Network,
  Plus,
  RotateCcw,
  Save,
  Search,
  Settings2,
  ShieldAlert,
  Star,
  Trash2,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import type {
  HostApplication,
  HostDutyLogEntry,
  HostLevel,
  HostSalaryLevelRule,
  HostUpgradeTier,
  HostWithdrawal,
  NormalizedUser,
  RawJsonTarget,
} from '../../types/honybee';
import {
  DEFAULT_HOST_DUTY_RULES,
  DEFAULT_HOST_SALARY_LEVELS,
  formatNumber,
  formatTimestamp,
} from '../../utils/adapters';
import { toSafeErrorMessage } from '../../utils/apiError';
import { ConfirmModal } from '../ui/ConfirmModal';
import { UserAvatar } from '../ui/UserAvatar';

interface HostsModuleProps {
  initialSubTab?: HostsSubTab | null;
  onClearInitialSubTab?: () => void;
  onSubTabChange?: (tab: HostsSubTab) => void;
  onInspectUser: (uid: string) => void;
  onOpenRawJson: (target: RawJsonTarget) => void;
  onPreviewImage: (img: { url: string; caption?: string }) => void;
}

type HostsSubTab = 'applications' | 'directory' | 'dutySalary' | 'hive' | 'payouts' | 'settings';

function formatFriendlyTier(tier?: string): string {
  const key = (tier || '').toLowerCase();
  if (key === 'tier_1') return 'Starter Bee (Tier 1)';
  if (key === 'tier_2') return 'Pro Bee (Tier 2)';
  if (key === 'tier_3') return 'Elite Bee (Tier 3)';
  if (key === 'tier_4') return 'Queen Bee Master (Tier 4)';
  return tier || 'Starter Bee (Tier 1)';
}

const HOST_LEVELS: HostLevel[] = ['Bronze', 'Silver', 'Gold', 'Diamond'];

const DEFAULT_FOUR_BEE_TIERS: HostUpgradeTier[] = [
  {
    id: 'tier_1',
    name: 'Starter Bee',
    priceInr: 590,
    feeInr: 590,
    unlockedReferralLevels: 2,
    monthlyPayoutCapInr: 15000,
    benefits: ['Verified Host Badge', 'Level 1-2 Referral Commission', 'Standard Chat & Voice Payouts'],
    isActive: true,
  },
  {
    id: 'tier_2',
    name: 'Pro Bee',
    priceInr: 5000,
    feeInr: 5000,
    unlockedReferralLevels: 4,
    monthlyPayoutCapInr: 50000,
    benefits: ['Pro Host Priority Discovery', 'Level 1-4 Referral Commission', 'AI Avatar Offline Earnings'],
    isActive: true,
  },
  {
    id: 'tier_3',
    name: 'Elite Bee',
    priceInr: 10000,
    feeInr: 10000,
    unlockedReferralLevels: 6,
    monthlyPayoutCapInr: 150000,
    benefits: ['Elite Feed Boost', 'Level 1-6 Referral Commission', 'Higher Monthly Payout Cap'],
    isActive: true,
  },
  {
    id: 'tier_4',
    name: 'Queen Bee Master',
    priceInr: 50000,
    feeInr: 50000,
    unlockedReferralLevels: 7,
    monthlyPayoutCapInr: 500000,
    benefits: ['Full 7-Level Hive Commission', 'Top Discovery Placement', 'Maximum Payout Priority'],
    isActive: true,
  },
];

export function HostsModule({
  initialSubTab,
  onClearInitialSubTab,
  onSubTabChange,
  onInspectUser,
  onPreviewImage,
}: HostsModuleProps) {
  const {
    users,
    userMap,
    appConfig,
    hostApplications,
    hostWithdrawals,
    referralEarnings,
    violations,
    hostDutyLogs,
    saveHostSettings,
    saveHostDutyRules,
    setHostSalaryLevel,
    adjustHostSalaryBalance,
    approveHostApplication,
    rejectHostApplication,
    updateUserProfile,
    markWithdrawalPaid,
    rejectWithdrawal,
    createViolation,
    updateViolationStatus,
    deleteViolation,
  } = useFirebaseData();
  const { toast } = useToast();

  const [subTab, setSubTab] = useState<HostsSubTab>(initialSubTab || 'dutySalary');

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
      onClearInitialSubTab?.();
    }
  }, [initialSubTab, onClearInitialSubTab]);

  useEffect(() => {
    onSubTabChange?.(subTab);
  }, [subTab, onSubTabChange]);

  // Sub-tab: Host Settings & Tiers
  const hs = appConfig.hostSettings;
  const dutyCfg = hs.dutyRules || DEFAULT_HOST_DUTY_RULES;
  const [baseFee, setBaseFee] = useState(String(hs.registrationFeeBaseInr));
  const [gstFee, setGstFee] = useState(String(hs.gstInr));
  const [totalFee, setTotalFee] = useState(String(hs.totalRegistrationFeeInr));
  const [upiInstructions, setUpiInstructions] = useState(hs.upiOrPaymentInstructions);
  const [aiHostEngagement, setAiHostEngagement] = useState(hs.aiHostEngagementEnabled);
  const [maxEngagementCoins, setMaxEngagementCoins] = useState(
    String(hs.maxEngagementCoinsPerHost ?? 200)
  );
  const [tiers, setTiers] = useState<HostUpgradeTier[]>(hs.upgradeTiers);
  const [savingSettings, setSavingSettings] = useState(false);

  // Sub-tab: Host 5.5-Hour Duty Timer & 5-Level Salary/Penalty Rules
  const [dutyTargetMinutes, setDutyTargetMinutes] = useState(
    String(dutyCfg.dailyActiveDutyTargetMinutes ?? 330)
  );
  const [absentPenaltyPercent, setAbsentPenaltyPercent] = useState(
    String(dutyCfg.absentPenaltyPercent ?? 50)
  );
  const [salaryLevels, setSalaryLevels] = useState<HostSalaryLevelRule[]>(
    dutyCfg.levels?.length ? dutyCfg.levels : DEFAULT_HOST_SALARY_LEVELS
  );
  const [savingDutyRules, setSavingDutyRules] = useState(false);
  const [selectedDutyHostUid, setSelectedDutyHostUid] = useState<string | null>(null);
  const [manualDeltaInr, setManualDeltaInr] = useState('');
  const [manualOverrideType, setManualOverrideType] =
    useState<HostDutyLogEntry['type']>('penalty_waived');
  const [manualOverrideNote, setManualOverrideNote] = useState('');
  const [busyDutyOverride, setBusyDutyOverride] = useState(false);

  // Sub-tab: Applications
  const [appFilter, setAppFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [appTypeFilter, setAppTypeFilter] = useState<'all' | 'onboarding' | 'tier_upgrade'>('all');
  const [busyAppId, setBusyAppId] = useState<string | null>(null);
  const [rejectNotes, setRejectNotes] = useState<Record<string, string>>({});

  // Sub-tab: Verified Hosts & Team Tree
  const [hostSearch, setHostSearch] = useState('');
  const [expandedHostUid, setExpandedHostUid] = useState<string | null>(null);

  // Sub-tab: 7-Level Hive Inspector
  const [hiveSearch, setHiveSearch] = useState('');
  const [selectedHiveUid, setSelectedHiveUid] = useState<string>('');

  // Sub-tab: Withdrawals & Violations
  const [withdrawalFilter, setWithdrawalFilter] = useState<'all' | 'pending' | 'paid' | 'rejected'>(
    'pending'
  );
  const [withdrawalNotes, setWithdrawalNotes] = useState<Record<string, string>>({});
  const [busyWithdrawalId, setBusyWithdrawalId] = useState<string | null>(null);

  const [vUid, setVUid] = useState('');
  const [vRole, setVRole] = useState<'user' | 'host'>('host');
  const [vSeverity, setVSeverity] = useState<'warning' | 'strike' | 'ban'>('warning');
  const [vReason, setVReason] = useState('');
  const [vAction, setVAction] = useState('');
  const [vAlsoBan, setVAlsoBan] = useState(false);
  const [creatingViolation, setCreatingViolation] = useState(false);

  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    tone: 'danger' | 'amber';
    run: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    setBaseFee(String(hs.registrationFeeBaseInr));
    setGstFee(String(hs.gstInr));
    setTotalFee(String(hs.totalRegistrationFeeInr));
    setUpiInstructions(hs.upiOrPaymentInstructions);
    setAiHostEngagement(hs.aiHostEngagementEnabled);
    setMaxEngagementCoins(String(hs.maxEngagementCoinsPerHost ?? 200));
    setTiers(hs.upgradeTiers);
    if (hs.dutyRules) {
      setDutyTargetMinutes(String(hs.dutyRules.dailyActiveDutyTargetMinutes ?? 330));
      setAbsentPenaltyPercent(String(hs.dutyRules.absentPenaltyPercent ?? 50));
      setSalaryLevels(
        hs.dutyRules.levels?.length ? hs.dutyRules.levels : DEFAULT_HOST_SALARY_LEVELS
      );
    }
  }, [hs]);

  const hosts = useMemo(() => users.filter((u) => u.isHost || u.isVerifiedHost), [users]);

  useEffect(() => {
    if (!selectedHiveUid && hosts.length > 0) {
      setSelectedHiveUid(hosts[0].uid);
    } else if (!selectedHiveUid && users.length > 0) {
      setSelectedHiveUid(users[0].uid);
    }
  }, [hosts, users, selectedHiveUid]);

  // Direct referred map for every user/host
  const directChildrenByUid = useMemo(() => {
    const codeToUid = new Map<string, string>();
    for (const u of users) {
      codeToUid.set(u.uid.toLowerCase(), u.uid);
      if (u.referralCode) {
        codeToUid.set(u.referralCode.toLowerCase(), u.uid);
      }
    }

    const map = new Map<string, NormalizedUser[]>();
    for (const u of users) {
      const parentRef = (u.referredByUid || u.referredBy || '').trim().toLowerCase();
      if (!parentRef) continue;
      const parentUid = codeToUid.get(parentRef);
      if (!parentUid || parentUid === u.uid) continue;
      const list = map.get(parentUid) ?? [];
      list.push(u);
      map.set(parentUid, list);
    }
    return map;
  }, [users]);

  // Compute 7-level Hive tree for selectedHiveUid
  const hiveTree = useMemo(() => {
    const levels: Array<{ level: number; percent: number; members: NormalizedUser[] }> = [];
    const percents = appConfig.monetization.referralLevelPercents;
    if (!selectedHiveUid) return levels;

    const visited = new Set<string>([selectedHiveUid]);
    let currentFrontier = [selectedHiveUid];

    for (let lvl = 1; lvl <= Math.max(7, percents.length); lvl += 1) {
      const nextFrontier: NormalizedUser[] = [];
      for (const parentId of currentFrontier) {
        const children = directChildrenByUid.get(parentId) ?? [];
        for (const child of children) {
          if (!visited.has(child.uid)) {
            visited.add(child.uid);
            nextFrontier.push(child);
          }
        }
      }
      levels.push({
        level: lvl,
        percent: percents[lvl - 1] ?? 0,
        members: nextFrontier,
      });
      currentFrontier = nextFrontier.map((m) => m.uid);
    }
    return levels;
  }, [selectedHiveUid, directChildrenByUid, appConfig.monetization.referralLevelPercents]);

  const selectedHiveUser = selectedHiveUid ? userMap.get(selectedHiveUid) ?? null : null;
  const selectedHiveUpline = useMemo(() => {
    if (!selectedHiveUser) return null;
    const refStr = (selectedHiveUser.referredByUid || selectedHiveUser.referredBy || '').trim();
    if (!refStr) return null;
    return (
      userMap.get(refStr) ??
      users.find((u) => u.referralCode && u.referralCode.toLowerCase() === refStr.toLowerCase()) ??
      null
    );
  }, [selectedHiveUser, userMap, users]);

  const selectedHiveEarnings = useMemo(() => {
    if (!selectedHiveUid) return [];
    return referralEarnings.filter((entry) => entry.uid === selectedHiveUid);
  }, [selectedHiveUid, referralEarnings]);

  const filteredHiveCandidates = useMemo(() => {
    const q = hiveSearch.trim().toLowerCase();
    if (!q) return users.slice(0, 60);
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q) ||
        u.referralCode.toLowerCase().includes(q)
    );
  }, [users, hiveSearch]);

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
    return hostApplications.filter((a) => {
      if (appFilter !== 'all' && a.status !== appFilter) return false;
      if (appTypeFilter !== 'all' && a.type !== appTypeFilter) return false;
      return true;
    });
  }, [hostApplications, appFilter, appTypeFilter]);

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
      const maxEng = Math.max(0, Number(maxEngagementCoins) || 200);
      const normalizedTiers: HostUpgradeTier[] = tiers.map((tier, idx) => {
        const price = Math.max(0, Number(tier.priceInr || tier.feeInr) || 0);
        return {
          id: tier.id || `tier_${idx + 1}`,
          name: tier.name.trim() || `Tier ${idx + 1}`,
          priceInr: price,
          feeInr: price,
          unlockedReferralLevels: Math.max(1, Math.min(15, Number(tier.unlockedReferralLevels) || 2)),
          monthlyPayoutCapInr: Math.max(0, Number(tier.monthlyPayoutCapInr) || 15000),
          benefits: tier.benefits.map((item) => item.trim()).filter(Boolean),
          isActive: tier.isActive,
        };
      });

      await saveHostSettings({
        registrationFeeBaseInr: b,
        gstInr: g,
        totalRegistrationFeeInr: t,
        upiOrPaymentInstructions: upiInstructions.trim(),
        aiHostEngagementEnabled: aiHostEngagement,
        maxEngagementCoinsPerHost: maxEng,
        upgradeTiers: normalizedTiers,
        dutyRules: hs.dutyRules || DEFAULT_HOST_DUTY_RULES,
      });
      toast('success', 'Host settings & tiers saved');
    } catch (err) {
      toast('error', 'Failed to save host settings', toSafeErrorMessage(err));
    } finally {
      setSavingSettings(false);
    }
  };

  const formatMinutesAsHours = (mins: number): string => {
    const safe = Math.max(0, Math.round(mins));
    const h = Math.floor(safe / 60);
    const m = safe % 60;
    return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
  };

  const getDailySalaryForLevel = (lvl: number): number => {
    const found = salaryLevels.find((item) => item.level === lvl);
    return found ? found.dailySalaryInr : 50;
  };

  const handleSaveDutyRules = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingDutyRules(true);
    try {
      await saveHostDutyRules({
        dailyActiveDutyTargetMinutes: Math.max(30, Math.round(Number(dutyTargetMinutes) || 330)),
        absentPenaltyPercent: Math.max(0, Math.min(100, Number(absentPenaltyPercent) || 50)),
        levels: salaryLevels,
      });
      toast('success', 'Host Duty Timer & 5-Level Salary Rules saved');
    } catch (err) {
      toast('error', 'Failed to save duty rules', toSafeErrorMessage(err));
    } finally {
      setSavingDutyRules(false);
    }
  };

  const handleQuickDutyBalanceAction = async (
    host: NormalizedUser,
    deltaInr: number,
    type: HostDutyLogEntry['type'],
    note: string
  ) => {
    setBusyDutyOverride(true);
    try {
      await adjustHostSalaryBalance({
        uid: host.uid,
        deltaInr,
        type,
        note,
      });
      toast(
        'success',
        `${deltaInr >= 0 ? `+₹${deltaInr}` : `-₹${Math.abs(deltaInr)}`} applied to ${host.name}`,
        note
      );
    } catch (err) {
      toast('error', 'Salary override failed', toSafeErrorMessage(err));
    } finally {
      setBusyDutyOverride(false);
    }
  };

  const handleManualDutyAdjustmentSubmit = async (e: React.FormEvent, host: NormalizedUser) => {
    e.preventDefault();
    const delta = Number(manualDeltaInr);
    if (!Number.isFinite(delta) || delta === 0) {
      toast('error', 'Enter a non-zero ₹ amount (positive to credit/waive, negative to deduct)');
      return;
    }
    await handleQuickDutyBalanceAction(
      host,
      delta,
      manualOverrideType,
      manualOverrideNote.trim() || 'Manual Admin Salary Adjustment'
    );
    setManualDeltaInr('');
    setManualOverrideNote('');
  };

  const handleApproveApp = async (app: HostApplication) => {
    setBusyAppId(app.id);
    try {
      const { bonusCreditedTo } = await approveHostApplication(app);
      toast(
        'success',
        app.type === 'tier_upgrade' ? 'Tier upgrade approved' : 'Host application approved',
        bonusCreditedTo
          ? `Promoted to ${app.targetTier || app.requestedTier} & credited ₹${appConfig.monetization.directHostReferralBonusInr} referral bonus to ${bonusCreditedTo}.`
          : `Promoted ${app.userName || app.uid} to verified Host (${app.targetTier || app.requestedTier}).`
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

  const handleMarkWithdrawalPaid = async (w: HostWithdrawal) => {
    setBusyWithdrawalId(w.id);
    try {
      await markWithdrawalPaid(w, withdrawalNotes[w.id] || 'PAID_BY_ADMIN');
      toast('success', 'Withdrawal marked as Paid');
    } catch (err) {
      toast('error', 'Failed to mark paid', toSafeErrorMessage(err));
    } finally {
      setBusyWithdrawalId(null);
    }
  };

  const handleRejectWithdrawal = async (w: HostWithdrawal) => {
    setBusyWithdrawalId(w.id);
    try {
      await rejectWithdrawal(w, withdrawalNotes[w.id] || 'Rejected by admin');
      toast('info', 'Withdrawal rejected', 'Balance restored if previously deducted.');
    } catch (err) {
      toast('error', 'Failed to reject withdrawal', toSafeErrorMessage(err));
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
      toast('success', 'Violation recorded');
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
            Hosts, Approvals, Income &amp; Withdrawals
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Approve new host registrations and membership upgrades, process host withdrawal requests,
            track the 5.5-hour daily duty timer, and view 7-level referral teams. Changes update
            immediately in the user&apos;s app.
          </p>
        </div>
      </div>

      {/* 6 Sub-Tab Bar */}
      <div className="hb-glass-card flex items-center gap-1.5 overflow-x-auto sm:flex-wrap rounded-2xl p-1.5">
        {[
          {
            key: 'applications' as const,
            label: 'Pending Approvals',
            icon: ClipboardCheck,
            badge: pendingAppsCount,
          },
          {
            key: 'payouts' as const,
            label: 'Withdrawals & Warnings',
            icon: Wallet,
            badge: pendingWithdrawalsCount,
          },
          {
            key: 'dutySalary' as const,
            label: '5.5h Duty & Salary',
            icon: Clock,
            badge: hosts.length,
          },
          {
            key: 'directory' as const,
            label: 'Verified Hosts',
            icon: Crown,
            badge: hosts.length,
          },
          {
            key: 'hive' as const,
            label: '7-Level Team Tree',
            icon: Network,
            badge: undefined,
          },
          {
            key: 'settings' as const,
            label: 'Fees & Tiers',
            icon: Settings2,
            badge: tiers.length,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSubTab(tab.key)}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-amber-500 text-zinc-950'
                  : 'text-zinc-300 hover:bg-white/[0.06] hover:text-zinc-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
              {typeof tab.badge === 'number' && (
                <span
                  className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                    active ? 'bg-black/20 text-zinc-950' : 'bg-white/[0.08] text-zinc-200'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* SUB-TAB: HOST 5.5-HOUR DUTY TIMER, 5-LEVEL SALARY & 50% PENALTY MANAGER */}
      {subTab === 'dutySalary' && (
        <div className="space-y-6">
          {/* Global Host Salary & Duty Rules Configuration */}
          <form onSubmit={handleSaveDutyRules} className="hb-glass-card rounded-2xl p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
                  <Clock className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-display text-base font-semibold text-zinc-100">
                    Daily 5.5-Hour Host Duty Timer, 5-Level Daily Salary &amp; 50% Absent Penalty Rules
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Set the daily active duty target, 50% missed-duty penalty percentage, and daily
                    salary amounts for Levels 1 to 5. Changes sync immediately to the host app.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDutyTargetMinutes(String(DEFAULT_HOST_DUTY_RULES.dailyActiveDutyTargetMinutes));
                  setAbsentPenaltyPercent(String(DEFAULT_HOST_DUTY_RULES.absentPenaltyPercent));
                  setSalaryLevels(DEFAULT_HOST_SALARY_LEVELS);
                  toast('info', 'Reset to default 330m (5.5h) duty target, 50% penalty, and L1–L5 salaries');
                }}
                className="hb-glass-pill inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-amber-300"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset 5-Level Defaults
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl bg-white/[0.03] p-4 space-y-1.5">
                <label className="block text-xs font-medium text-zinc-200">
                  Daily Active Duty Target (Minutes)
                </label>
                <input
                  type="number"
                  min={30}
                  max={1440}
                  required
                  value={dutyTargetMinutes}
                  onChange={(e) => setDutyTargetMinutes(e.target.value)}
                  className="hb-glass-input w-full rounded-xl px-3.5 py-2.5 font-mono text-sm text-amber-300 tabular-nums"
                />
                <p className="text-[11px] text-zinc-400">
                  Default: <span className="font-mono text-zinc-300">330 mins</span> (
                  {formatMinutesAsHours(Number(dutyTargetMinutes) || 330)} daily active duty target)
                </p>
              </div>

              <div className="rounded-xl bg-white/[0.03] p-4 space-y-1.5">
                <label className="block text-xs font-medium text-zinc-200">
                  Absent / Incomplete Duty Penalty (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  required
                  value={absentPenaltyPercent}
                  onChange={(e) => setAbsentPenaltyPercent(e.target.value)}
                  className="hb-glass-input w-full rounded-xl px-3.5 py-2.5 font-mono text-sm text-rose-300 tabular-nums"
                />
                <p className="text-[11px] text-zinc-400">
                  Default: <span className="font-mono text-zinc-300">50%</span> deduction of daily
                  salary (e.g., <span className="font-mono text-rose-300">-₹25</span> on L1 ₹50/day;
                  can go negative).
                </p>
              </div>

              <div className="rounded-xl bg-white/[0.03] p-4 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-medium text-zinc-200">Live Penalty Rule Preview</p>
                  <p className="mt-1 text-xs text-zinc-400">
                    If a Level 1 Host (₹{salaryLevels[0]?.dailySalaryInr ?? 50}/day) misses{' '}
                    {formatMinutesAsHours(Number(dutyTargetMinutes) || 330)},{' '}
                    <span className="font-mono font-semibold text-rose-300">
                      -₹
                      {(
                        ((salaryLevels[0]?.dailySalaryInr ?? 50) *
                          (Number(absentPenaltyPercent) || 50)) /
                        100
                      ).toFixed(0)}
                    </span>{' '}
                    is deducted (allowing negative balance like <span className="font-mono">-₹25</span>).
                  </p>
                </div>
                <span className="mt-2 inline-block self-start rounded-lg bg-rose-500/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-rose-300">
                  Negative Balance Enabled (-₹25)
                </span>
              </div>
            </div>

            {/* 5-Level Daily Salary Configuration Matrix */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-zinc-200">
                  5-Level Daily Salary &amp; Unlock Criteria (L1: ₹50/day → L5: ₹200/day)
                </p>
                <span className="font-mono text-[11px] text-zinc-400">
                  Attendance % + Star Rating + Views + Followers
                </span>
              </div>

              {/* Mobile Stacked Cards for 5-Level Salary Matrix */}
              <div className="space-y-3 md:hidden">
                {salaryLevels.map((lvl, idx) => {
                  const penaltyInr =
                    Math.round(
                      lvl.dailySalaryInr * ((Number(absentPenaltyPercent) || 50) / 100) * 100
                    ) / 100;
                  return (
                    <div
                      key={lvl.level}
                      className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3.5 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 font-mono text-xs font-bold text-amber-300">
                          Level L{lvl.level}
                        </span>
                        <span className="font-mono text-xs font-semibold text-rose-300 tabular-nums">
                          Absent Penalty: -₹{penaltyInr}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="col-span-2">
                          <label className="mb-1 block text-[11px] text-zinc-400">Level Label</label>
                          <input
                            type="text"
                            value={lvl.label}
                            onChange={(e) => {
                              const next = [...salaryLevels];
                              next[idx] = { ...lvl, label: e.target.value };
                              setSalaryLevels(next);
                            }}
                            className="hb-glass-input w-full rounded-xl px-3 py-2 text-xs text-zinc-100"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] text-zinc-400">Daily Salary (₹)</label>
                          <input
                            type="number"
                            min={0}
                            value={lvl.dailySalaryInr}
                            onChange={(e) => {
                              const next = [...salaryLevels];
                              next[idx] = {
                                ...lvl,
                                dailySalaryInr: Math.max(0, Number(e.target.value) || 0),
                              };
                              setSalaryLevels(next);
                            }}
                            className="hb-glass-input w-full rounded-xl px-3 py-2 font-mono text-xs font-bold text-emerald-300 tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] text-zinc-400">Min Attendance %</label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={lvl.minAttendancePercent}
                            onChange={(e) => {
                              const next = [...salaryLevels];
                              next[idx] = {
                                ...lvl,
                                minAttendancePercent: Math.max(
                                  0,
                                  Math.min(100, Number(e.target.value) || 0)
                                ),
                              };
                              setSalaryLevels(next);
                            }}
                            className="hb-glass-input w-full rounded-xl px-3 py-2 font-mono text-xs text-zinc-100 tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] text-zinc-400">Min Star Rating</label>
                          <input
                            type="number"
                            min={0}
                            max={5}
                            step="0.1"
                            value={lvl.minStarRating}
                            onChange={(e) => {
                              const next = [...salaryLevels];
                              next[idx] = {
                                ...lvl,
                                minStarRating: Math.max(
                                  0,
                                  Math.min(5, Number(e.target.value) || 0)
                                ),
                              };
                              setSalaryLevels(next);
                            }}
                            className="hb-glass-input w-full rounded-xl px-3 py-2 font-mono text-xs text-amber-300 tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] text-zinc-400">Min Views</label>
                          <input
                            type="number"
                            min={0}
                            value={lvl.minViews}
                            onChange={(e) => {
                              const next = [...salaryLevels];
                              next[idx] = {
                                ...lvl,
                                minViews: Math.max(0, Math.round(Number(e.target.value) || 0)),
                              };
                              setSalaryLevels(next);
                            }}
                            className="hb-glass-input w-full rounded-xl px-3 py-2 font-mono text-xs text-zinc-100 tabular-nums"
                          />
                        </div>
                        <div className="col-span-2">
                          <label className="mb-1 block text-[11px] text-zinc-400">Min Followers</label>
                          <input
                            type="number"
                            min={0}
                            value={lvl.minFollowers}
                            onChange={(e) => {
                              const next = [...salaryLevels];
                              next[idx] = {
                                ...lvl,
                                minFollowers: Math.max(0, Math.round(Number(e.target.value) || 0)),
                              };
                              setSalaryLevels(next);
                            }}
                            className="hb-glass-input w-full rounded-xl px-3 py-2 font-mono text-xs text-zinc-100 tabular-nums"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto rounded-2xl bg-white/[0.02]">
                <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.06] text-zinc-400">
                      <th className="px-4 py-3">Level</th>
                      <th className="px-3 py-3">Level Label</th>
                      <th className="px-3 py-3">Daily Salary (₹/day)</th>
                      <th className="px-3 py-3">50% Absent Penalty</th>
                      <th className="px-3 py-3">Min Attendance %</th>
                      <th className="px-3 py-3">Min Star Rating</th>
                      <th className="px-3 py-3">Min Views</th>
                      <th className="px-4 py-3">Min Followers</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {salaryLevels.map((lvl, idx) => {
                      const penaltyInr =
                        Math.round(
                          lvl.dailySalaryInr * ((Number(absentPenaltyPercent) || 50) / 100) * 100
                        ) / 100;
                      return (
                        <tr key={lvl.level} className="hover:bg-white/[0.02]">
                          <td className="px-4 py-3 font-mono font-bold text-amber-300">
                            L{lvl.level}
                          </td>
                          <td className="px-3 py-3">
                            <input
                              type="text"
                              value={lvl.label}
                              onChange={(e) => {
                                const next = [...salaryLevels];
                                next[idx] = { ...lvl, label: e.target.value };
                                setSalaryLevels(next);
                              }}
                              className="hb-glass-input w-full rounded-lg px-2.5 py-1.5 text-xs text-zinc-100"
                            />
                          </td>
                          <td className="px-3 py-3">
                            <input
                              type="number"
                              min={0}
                              value={lvl.dailySalaryInr}
                              onChange={(e) => {
                                const next = [...salaryLevels];
                                next[idx] = {
                                  ...lvl,
                                  dailySalaryInr: Math.max(0, Number(e.target.value) || 0),
                                };
                                setSalaryLevels(next);
                              }}
                              className="hb-glass-input w-24 rounded-lg px-2.5 py-1.5 font-mono text-xs font-bold text-emerald-300 tabular-nums"
                            />
                          </td>
                          <td className="px-3 py-3 font-mono text-xs font-semibold text-rose-300 tabular-nums">
                            -₹{penaltyInr}
                          </td>
                          <td className="px-3 py-3">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={lvl.minAttendancePercent}
                              onChange={(e) => {
                                const next = [...salaryLevels];
                                next[idx] = {
                                  ...lvl,
                                  minAttendancePercent: Math.max(
                                    0,
                                    Math.min(100, Number(e.target.value) || 0)
                                  ),
                                };
                                setSalaryLevels(next);
                              }}
                              className="hb-glass-input w-20 rounded-lg px-2.5 py-1.5 font-mono text-xs text-zinc-100 tabular-nums"
                            />
                          </td>
                          <td className="px-3 py-3">
                            <input
                              type="number"
                              min={0}
                              max={5}
                              step="0.1"
                              value={lvl.minStarRating}
                              onChange={(e) => {
                                const next = [...salaryLevels];
                                next[idx] = {
                                  ...lvl,
                                  minStarRating: Math.max(
                                    0,
                                    Math.min(5, Number(e.target.value) || 0)
                                  ),
                                };
                                setSalaryLevels(next);
                              }}
                              className="hb-glass-input w-20 rounded-lg px-2.5 py-1.5 font-mono text-xs text-amber-300 tabular-nums"
                            />
                          </td>
                          <td className="px-3 py-3">
                            <input
                              type="number"
                              min={0}
                              value={lvl.minViews}
                              onChange={(e) => {
                                const next = [...salaryLevels];
                                next[idx] = {
                                  ...lvl,
                                  minViews: Math.max(0, Math.round(Number(e.target.value) || 0)),
                                };
                                setSalaryLevels(next);
                              }}
                              className="hb-glass-input w-24 rounded-lg px-2.5 py-1.5 font-mono text-xs text-zinc-100 tabular-nums"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <input
                              type="number"
                              min={0}
                              value={lvl.minFollowers}
                              onChange={(e) => {
                                const next = [...salaryLevels];
                                next[idx] = {
                                  ...lvl,
                                  minFollowers: Math.max(0, Math.round(Number(e.target.value) || 0)),
                                };
                                setSalaryLevels(next);
                              }}
                              className="hb-glass-input w-24 rounded-lg px-2.5 py-1.5 font-mono text-xs text-zinc-100 tabular-nums"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingDutyRules}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {savingDutyRules
                  ? 'Saving Duty & Salary Engine...'
                  : 'Save 5.5h Duty Timer & 5-Level Salary Rules'}
              </button>
            </div>
          </form>

          {/* Live Host Duty & Salary Ledger Table */}
          <section className="hb-glass-card overflow-hidden rounded-2xl">
            <div className="flex flex-col gap-3 border-b border-white/[0.06] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-base font-semibold text-zinc-100">
                  Live Host Duty Timer &amp; Salary Ledger ({filteredHosts.length} Active Hosts)
                </h3>
                <p className="text-xs text-zinc-400">
                  Real-time active duty timer progress against{' '}
                  <span className="font-mono text-zinc-200">
                    {formatMinutesAsHours(Number(dutyTargetMinutes) || 330)}
                  </span>
                  , salary level L1–L5, and salary balances (negative balances highlighted in red).
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={hostSearch}
                  onChange={(e) => setHostSearch(e.target.value)}
                  placeholder="Search host name or UID..."
                  className="hb-glass-input w-full rounded-xl py-2 pl-9 pr-3 text-xs text-zinc-100"
                />
              </div>
            </div>

            {filteredHosts.length === 0 ? (
              <div className="px-6 py-14 text-center text-sm text-zinc-400">
                No active hosts found. Approve a host application or turn on Host status on a user
                profile.
              </div>
            ) : (
              <>
                {/* Mobile Stacked Cards */}
                <div className="divide-y divide-white/[0.06] md:hidden">
                  {filteredHosts.map((host) => {
                    const targetMins = Math.max(30, Number(dutyTargetMinutes) || 330);
                    const activeMins = host.todayActiveMinutes || 0;
                    const pct = Math.min(100, Math.round((activeMins / targetMins) * 100));
                    const dailyRateInr = getDailySalaryForLevel(host.salaryLevel || 1);
                    const isNegative = host.salaryBalanceInr < 0;
                    const hostLogs = hostDutyLogs[host.uid] ?? [];

                    return (
                      <div key={host.uid} className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <UserAvatar src={host.avatar} name={host.name} size="md" />
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => onInspectUser(host.uid)}
                                className="truncate font-semibold text-sm text-zinc-100 hover:text-amber-300 block"
                              >
                                {host.name}
                              </button>
                              <p className="text-[11px] text-zinc-400">
                                {host.isOnline ? '● Online' : '○ Offline'} · ★ {host.starRating.toFixed(1)} · {Math.round(host.attendanceScore)}% attendance
                              </p>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-1 font-mono text-xs font-bold tabular-nums ${
                                isNegative
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : host.salaryBalanceInr > 0
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : 'bg-white/[0.06] text-zinc-300'
                              }`}
                            >
                              {isNegative
                                ? `-₹${formatNumber(Math.abs(host.salaryBalanceInr))}`
                                : `₹${formatNumber(host.salaryBalanceInr)}`}
                            </span>
                            <p className="mt-0.5 font-mono text-[10px] text-zinc-500">
                              ₹{dailyRateInr}/day
                            </p>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between font-mono text-xs tabular-nums">
                            <span
                              className={
                                activeMins >= targetMins
                                  ? 'font-bold text-emerald-300'
                                  : 'text-zinc-200'
                              }
                            >
                              Duty: {formatMinutesAsHours(activeMins)} / {formatMinutesAsHours(targetMins)}
                            </span>
                            <span className="text-[11px] text-zinc-400">{pct}%</span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
                            <div
                              className={`h-full rounded-full transition-all ${
                                activeMins >= targetMins
                                  ? 'bg-emerald-400'
                                  : pct >= 50
                                    ? 'bg-amber-400'
                                    : 'bg-rose-400'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400 font-mono">
                          <span>{formatNumber(host.followersCount)} followers</span>
                          <span>{formatNumber(host.viewsCount)} views</span>
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <select
                            value={host.salaryLevel || 1}
                            onChange={(e) => {
                              const nextLvl = Number(e.target.value) || 1;
                              void setHostSalaryLevel(host.uid, nextLvl)
                                .then(() =>
                                  toast(
                                    'success',
                                    `Updated ${host.name} to Level L${nextLvl} (₹${getDailySalaryForLevel(nextLvl)}/day)`
                                  )
                                )
                                .catch((err) =>
                                  toast('error', 'Level update failed', toSafeErrorMessage(err))
                                );
                            }}
                            className="hb-glass-input min-h-[42px] flex-1 rounded-xl px-2.5 py-2 font-mono text-xs font-bold text-amber-300"
                          >
                            {[1, 2, 3, 4, 5].map((lvl) => (
                              <option key={lvl} value={lvl} className="bg-zinc-900 text-zinc-100">
                                L{lvl} · ₹{getDailySalaryForLevel(lvl)}/day
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => setSelectedDutyHostUid(host.uid)}
                            className="hb-glass-pill inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/20"
                          >
                            <History className="h-3.5 w-3.5" />
                            Logs ({hostLogs.length})
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full min-w-[980px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-white/[0.06] text-xs font-medium text-zinc-400">
                        <th className="px-5 py-3.5">Host</th>
                        <th className="px-4 py-3.5">Current Level (L1–L5)</th>
                        <th className="px-4 py-3.5">Today&apos;s Active Duty Time</th>
                        <th className="px-4 py-3.5">Attendance &amp; Rating</th>
                        <th className="px-4 py-3.5">Followers / Views</th>
                        <th className="px-4 py-3.5">Current Salary Balance</th>
                        <th className="px-5 py-3.5 text-right">History &amp; Override</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {filteredHosts.map((host) => {
                        const targetMins = Math.max(30, Number(dutyTargetMinutes) || 330);
                        const activeMins = host.todayActiveMinutes || 0;
                        const pct = Math.min(100, Math.round((activeMins / targetMins) * 100));
                        const dailyRateInr = getDailySalaryForLevel(host.salaryLevel || 1);
                        const isNegative = host.salaryBalanceInr < 0;
                        const hostLogs = hostDutyLogs[host.uid] ?? [];

                        return (
                          <tr key={host.uid} className="hover:bg-white/[0.03] transition-colors">
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-3">
                                <UserAvatar src={host.avatar} name={host.name} size="md" />
                                <div>
                                  <button
                                    type="button"
                                    onClick={() => onInspectUser(host.uid)}
                                    className="font-semibold text-zinc-100 hover:text-amber-300"
                                  >
                                    {host.name}
                                  </button>
                                  <p className="text-[11px] text-zinc-400">
                                    {host.isOnline ? '● Online' : '○ Offline'}
                                  </p>
                                </div>
                              </div>
                            </td>

                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-2">
                                <select
                                  value={host.salaryLevel || 1}
                                  onChange={(e) => {
                                    const nextLvl = Number(e.target.value) || 1;
                                    void setHostSalaryLevel(host.uid, nextLvl)
                                      .then(() =>
                                        toast(
                                          'success',
                                          `Updated ${host.name} to Level L${nextLvl} (₹${getDailySalaryForLevel(nextLvl)}/day)`
                                        )
                                      )
                                      .catch((err) =>
                                        toast('error', 'Level update failed', toSafeErrorMessage(err))
                                      );
                                  }}
                                  className="hb-glass-input rounded-xl px-2.5 py-1.5 font-mono text-xs font-bold text-amber-300"
                                >
                                  {[1, 2, 3, 4, 5].map((lvl) => (
                                    <option key={lvl} value={lvl} className="bg-zinc-900 text-zinc-100">
                                      L{lvl} · ₹{getDailySalaryForLevel(lvl)}/day
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </td>

                            <td className="px-4 py-3.5">
                              <div className="w-48 space-y-1.5">
                                <div className="flex items-center justify-between font-mono text-xs tabular-nums">
                                  <span
                                    className={
                                      activeMins >= targetMins
                                        ? 'font-bold text-emerald-300'
                                        : 'text-zinc-200'
                                    }
                                  >
                                    {formatMinutesAsHours(activeMins)} /{' '}
                                    {formatMinutesAsHours(targetMins)}
                                  </span>
                                  <span className="text-[11px] text-zinc-400">{pct}%</span>
                                </div>
                                <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
                                  <div
                                    className={`h-full rounded-full transition-all ${
                                      activeMins >= targetMins
                                        ? 'bg-emerald-400'
                                        : pct >= 50
                                          ? 'bg-amber-400'
                                          : 'bg-rose-400'
                                    }`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            </td>

                            <td className="px-4 py-3.5 font-mono text-xs tabular-nums">
                              <span className="rounded-lg bg-white/[0.06] px-2 py-0.5 text-zinc-200">
                                {Math.round(host.attendanceScore)}% Attendance
                              </span>
                              <p className="mt-1 inline-flex items-center gap-1 text-amber-300 ml-2">
                                <Star className="h-3 w-3 fill-amber-400" />
                                {host.starRating.toFixed(1)} ({host.ratingCount})
                              </p>
                            </td>

                            <td className="px-4 py-3.5 font-mono text-xs text-zinc-300 tabular-nums">
                              {formatNumber(host.followersCount)} followers ·{' '}
                              {formatNumber(host.viewsCount)} views
                            </td>

                            <td className="px-4 py-3.5">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-mono text-xs font-bold tabular-nums ${
                                  isNegative
                                    ? 'bg-rose-500/20 text-rose-300 shadow-[0_0_16px_rgba(244,63,94,0.25)]'
                                    : host.salaryBalanceInr > 0
                                      ? 'bg-emerald-500/15 text-emerald-300'
                                      : 'bg-white/[0.06] text-zinc-300'
                                }`}
                              >
                                {isNegative
                                  ? `-₹${formatNumber(Math.abs(host.salaryBalanceInr))}`
                                  : `₹${formatNumber(host.salaryBalanceInr)}`}
                              </span>
                              <p className="mt-0.5 font-mono text-[10px] text-zinc-400">
                                Rate: ₹{dailyRateInr}/day
                              </p>
                            </td>

                            <td className="px-5 py-3.5 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setSelectedDutyHostUid(host.uid)}
                                className="hb-glass-pill inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20"
                              >
                                <History className="h-3.5 w-3.5" />
                                Logs &amp; Override ({hostLogs.length})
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
        </div>
      )}

      {/* SUB-TAB: HOST SETTINGS & TIERS (/appConfig/hostSettings) */}
      {subTab === 'settings' && (
        <form
          onSubmit={handleSaveHostSettings}
          className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#121216] p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
            <div>
              <h3 className="font-display text-base font-semibold text-zinc-100">
                Host Registration Fee &amp; 4 Membership Tiers
              </h3>
              <p className="mt-0.5 text-xs text-zinc-400">
                Set the host registration fee, GST, UPI payment instructions, offline AI auto-reply
                limit, and the 4 Bee membership tiers.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTiers(DEFAULT_FOUR_BEE_TIERS)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-amber-400"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset 4 Default Bee Tiers
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Max AI Engagement Coins / Host
              </label>
              <input
                type="number"
                min={0}
                value={maxEngagementCoins}
                onChange={(e) => setMaxEngagementCoins(e.target.value)}
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 font-mono text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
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
                Allow verified Hosts&apos; AI Avatars to engage users automatically while offline (up to{' '}
                {maxEngagementCoins || 200} coins cap)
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

          {/* Editable 4-Tier Matrix (/appConfig/hostSettings/tiers) */}
          <div className="space-y-4 rounded-xl border border-white/[0.07] bg-[#09090B] p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-zinc-200">
                  Host Membership Tiers
                </p>
                <p className="text-[11px] text-zinc-500">
                  Starter Bee (₹590) · Pro Bee (₹5,000) · Elite Bee (₹10,000) · Queen Bee Master (₹50,000)
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setTiers((prev) => [
                    ...prev,
                    {
                      id: `tier_${prev.length + 1}`,
                      name: `Bee Tier ${prev.length + 1}`,
                      priceInr: 15000,
                      feeInr: 15000,
                      unlockedReferralLevels: 5,
                      monthlyPayoutCapInr: 100000,
                      benefits: ['Verified Host Badge', 'Multi-level Referral Bonus'],
                      isActive: true,
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#121216] px-2.5 py-1 text-xs font-medium text-amber-400 hover:border-amber-500/40"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Tier
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {tiers.map((tier, idx) => (
                <div
                  key={tier.id}
                  className="space-y-3 rounded-xl border border-white/[0.08] bg-[#121216] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-amber-300">
                      {tier.id}
                    </span>
                    <div className="flex items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={tier.isActive}
                          onChange={(e) => {
                            const next = [...tiers];
                            next[idx] = { ...tier, isActive: e.target.checked };
                            setTiers(next);
                          }}
                          className="h-3.5 w-3.5 rounded accent-amber-500"
                        />
                        Active
                      </label>
                      <button
                        type="button"
                        onClick={() => setTiers((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label="Remove tier"
                        className="rounded-lg p-1 text-zinc-500 hover:bg-rose-500/10 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] text-zinc-400">Tier Name</label>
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
                    <div>
                      <label className="mb-1 block text-[11px] text-zinc-400">
                        Price (₹ INR)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={tier.priceInr ?? tier.feeInr}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0;
                          const next = [...tiers];
                          next[idx] = { ...tier, priceInr: val, feeInr: val };
                          setTiers(next);
                        }}
                        className="w-full rounded-lg border border-white/[0.08] bg-[#09090B] px-3 py-1.5 font-mono text-sm text-amber-400 tabular-nums focus:border-amber-500/60 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-zinc-400">
                        Unlocked Referral Levels (1–7)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={15}
                        value={tier.unlockedReferralLevels}
                        onChange={(e) => {
                          const next = [...tiers];
                          next[idx] = {
                            ...tier,
                            unlockedReferralLevels: Number(e.target.value) || 1,
                          };
                          setTiers(next);
                        }}
                        className="w-full rounded-lg border border-white/[0.08] bg-[#09090B] px-3 py-1.5 font-mono text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-zinc-400">
                        Monthly Payout Cap (₹ INR)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={tier.monthlyPayoutCapInr}
                        onChange={(e) => {
                          const next = [...tiers];
                          next[idx] = {
                            ...tier,
                            monthlyPayoutCapInr: Number(e.target.value) || 0,
                          };
                          setTiers(next);
                        }}
                        className="w-full rounded-lg border border-white/[0.08] bg-[#09090B] px-3 py-1.5 font-mono text-sm text-emerald-400 tabular-nums focus:border-amber-500/60 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-400">
                      Benefits (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={tier.benefits.join(', ')}
                      onChange={(e) => {
                        const next = [...tiers];
                        next[idx] = {
                          ...tier,
                          benefits: e.target.value.split(',').map((s) => s.trim()),
                        };
                        setTiers(next);
                      }}
                      placeholder="Verified Badge, Level 1-4 Commission, AI Avatar..."
                      className="w-full rounded-lg border border-white/[0.08] bg-[#09090B] px-3 py-1.5 text-xs text-zinc-200 focus:border-amber-500/60 focus:outline-none"
                    />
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
              {savingSettings ? 'Saving...' : 'Save Host Settings & 4 Tiers'}
            </button>
          </div>
        </form>
      )}

      {/* SUB-TAB: HOST & TIER APPLICATIONS (/hostApplications) */}
      {subTab === 'applications' && (
        <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-zinc-100">
                Host Registration &amp; Tier Upgrade Requests
              </h3>
              <p className="text-xs text-zinc-500">
                Review payment screenshots and approve or reject new host registrations and membership
                tier upgrades. Approving automatically promotes the host and credits the referrer&apos;s
                bonus.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#09090B] p-1">
                {(
                  [
                    { key: 'all', label: 'All Types' },
                    { key: 'onboarding', label: 'Onboarding (₹590)' },
                    { key: 'tier_upgrade', label: 'Tier Upgrades' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setAppTypeFilter(t.key)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                      appTypeFilter === t.key
                        ? 'bg-white/[0.12] text-zinc-100 font-semibold'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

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
          </div>

          {filteredApplications.length === 0 ? (
            <div className="px-6 py-16 text-center text-sm text-zinc-500">
              No matching host applications found.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {filteredApplications.map((app) => {
                const user = userMap.get(app.uid);
                const referrer = app.referredByUid
                  ? userMap.get(app.referredByUid)
                  : app.referredByCode
                    ? users.find(
                        (u) =>
                          u.referralCode &&
                          u.referralCode.toLowerCase() === app.referredByCode.toLowerCase()
                      )
                    : user?.referredBy
                      ? userMap.get(user.referredBy)
                      : undefined;
                const genderVal = app.gender || user?.gender || '';
                const phoneVal = app.phone || user?.phone || '';
                const bioVal = app.bio || user?.bio || '';

                return (
                  <div
                    key={app.id}
                    className="p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <UserAvatar
                        src={user?.avatar || ''}
                        name={user?.name || app.userName || app.uid}
                        size="md"
                      />
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => app.uid && onInspectUser(app.uid)}
                            className="font-semibold text-zinc-100 hover:text-amber-400 transition-colors"
                          >
                            {user?.name || app.userName || 'Unknown Applicant'}
                          </button>
                          <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                            {app.type === 'tier_upgrade' ? 'Tier Upgrade' : '₹590 Host Registration'} ·{' '}
                            {formatFriendlyTier(app.targetTier || app.requestedTier)}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              app.status === 'approved'
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : app.status === 'rejected'
                                  ? 'bg-rose-500/15 text-rose-400'
                                  : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {app.status === 'approved'
                              ? 'Approved'
                              : app.status === 'rejected'
                                ? 'Rejected'
                                : 'Pending Approval'}
                          </span>
                          {app.bonusCredited && (
                            <span className="rounded-md bg-emerald-500/12 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                              Referral Bonus Credited
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400 font-mono">
                          <span>Account ID: {app.uid || '—'}</span>
                          <span>Amount Paid: ₹{formatNumber(app.amountInr)}</span>
                          {app.paymentRef && <span>Payment Ref / UTR: {app.paymentRef}</span>}
                          {genderVal && <span>Gender: {genderVal}</span>}
                          {phoneVal && <span>Phone: {phoneVal}</span>}
                          <span>{formatTimestamp(app.createdAt)}</span>
                        </div>

                        {bioVal && (
                          <p className="text-xs text-zinc-300 max-w-2xl line-clamp-2">
                            Bio: {bioVal}
                          </p>
                        )}

                        {(app.referredByCode || app.referredByUid || user?.referredBy) && (
                          <p className="text-xs text-emerald-400">
                            Referred by:{' '}
                            <span className="font-semibold">
                              {referrer?.name || app.referredByCode || app.referredByUid || user?.referredBy}
                            </span>{' '}
                            {app.referredByCode ? `(Code: ${app.referredByCode})` : ''} · Direct referral bonus ₹
                            {appConfig.monetization.directHostReferralBonusInr}
                          </p>
                        )}

                        {app.screenshotUrl && (
                          <div className="pt-1 flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                onPreviewImage({
                                  url: app.screenshotUrl,
                                  caption: `Payment Receipt · ${app.userName || app.uid} (₹${app.amountInr})`,
                                })
                              }
                              className="group inline-flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20"
                            >
                              <img
                                src={app.screenshotUrl}
                                alt="Payment receipt thumbnail"
                                referrerPolicy="no-referrer"
                                className="h-6 w-6 rounded object-cover"
                              />
                              <span>View Payment Screenshot</span>
                              <ExternalLink className="h-3 w-3" />
                            </button>
                          </div>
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
                            placeholder="Optional rejection note..."
                            className="rounded-lg border border-white/[0.08] bg-[#09090B] px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={busyAppId === app.id}
                            onClick={() =>
                              setPendingConfirm({
                                title: 'Approve Host Application?',
                                description: `Are you sure you want to approve ${
                                  user?.name || app.userName || app.uid
                                } for ${formatFriendlyTier(
                                  app.targetTier || app.requestedTier
                                )} (₹${formatNumber(app.amountInr)})?`,
                                confirmLabel: 'Yes, Approve Host',
                                tone: 'amber',
                                run: () => handleApproveApp(app),
                              })
                            }
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={busyAppId === app.id}
                            onClick={() =>
                              setPendingConfirm({
                                title: 'Reject Host Application?',
                                description: `Are you sure you want to reject the host application from ${
                                  user?.name || app.userName || app.uid
                                }?`,
                                confirmLabel: 'Yes, Reject Application',
                                tone: 'danger',
                                run: () => handleRejectApp(app),
                              })
                            }
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SUB-TAB: VERIFIED HOSTS & TEAM TREE (/users where isHost === true) */}
      {subTab === 'directory' && (
        <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
          <div className="flex flex-col gap-3 border-b border-white/[0.06] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-display text-sm font-semibold text-zinc-100">
                Verified Hosts, Income Breakdown &amp; Direct Team ({hosts.length})
              </h3>
              <p className="text-xs text-zinc-500">
                View every active host&apos;s membership tier, green verification badge, direct host
                income, level/referral income, and referred team members.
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
              No verified hosts found yet. Approve a pending host application or turn on Host status
              from a user&apos;s profile drawer.
            </div>
          ) : (
            <>
              {/* Mobile Stacked Cards */}
              <div className="divide-y divide-white/[0.06] md:hidden">
                {filteredHosts.map((host) => {
                  const team = directChildrenByUid.get(host.uid) ?? [];
                  const isExpanded = expandedHostUid === host.uid;
                  return (
                    <div key={host.uid} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <UserAvatar src={host.avatar} name={host.name} size="md" />
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onInspectUser(host.uid)}
                              className="font-semibold text-sm text-zinc-100 hover:text-amber-400 truncate block"
                            >
                              {host.name}
                            </button>
                            <p className="text-[11px] text-amber-300/90 font-medium">
                              {formatFriendlyTier(host.hostTier)} · ★ {host.starRating.toFixed(1)}
                            </p>
                          </div>
                        </div>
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
                          className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                            host.isVerifiedHost
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          <BadgeCheck className="h-3.5 w-3.5" />
                          {host.isVerifiedHost ? 'Verified' : 'Unverified'}
                        </button>
                      </div>

                      <div className="rounded-xl bg-[#09090B]/70 px-3 py-2.5 font-mono text-xs tabular-nums space-y-1">
                        <p className="text-zinc-200">
                          Direct Income: {formatNumber(host.hostEarnedCoins)} c (₹
                          {coinsToHostInr(host.hostEarnedCoins).toFixed(0)})
                        </p>
                        <p className="text-emerald-400">
                          Referral: ₹{formatNumber(host.referralEarnedInr)} · Lifetime:{' '}
                          {formatNumber(host.hostTotalEarnedCoins)} c
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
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
                          className="min-h-[40px] rounded-xl border border-white/[0.08] bg-[#09090B] px-2.5 py-1.5 text-xs font-medium text-zinc-100"
                        >
                          {HOST_LEVELS.map((lvl) => (
                            <option key={lvl} value={lvl}>
                              {lvl}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => {
                            const nextMode = host.aiAvatarMode === 'auto' ? 'manual' : 'auto';
                            void updateUserProfile(host.uid, {
                              aiAvatarMode: nextMode,
                              aiAvatarEnabled: nextMode === 'auto',
                            })
                              .then(() =>
                                toast(
                                  'info',
                                  `AI Avatar mode switched to ${nextMode.toUpperCase()} for ${host.name}`
                                )
                              )
                              .catch((err) =>
                                toast('error', 'Update failed', toSafeErrorMessage(err))
                              );
                          }}
                          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium uppercase ${
                            host.aiAvatarMode === 'auto'
                              ? 'bg-purple-500/15 text-purple-300'
                              : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          <Bot className="h-3.5 w-3.5" />
                          AI: {host.aiAvatarMode}
                        </button>

                        <button
                          type="button"
                          onClick={() => setExpandedHostUid(isExpanded ? null : host.uid)}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-zinc-300 tabular-nums"
                        >
                          <Users className="h-3.5 w-3.5" />
                          {team.length} L1
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedHiveUid(host.uid);
                            setSubTab('hive');
                          }}
                          className="inline-flex min-h-[40px] items-center rounded-xl border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-300"
                        >
                          7-Lvl Tree
                        </button>
                      </div>

                      {isExpanded && (
                        <div className="rounded-xl border border-white/[0.06] bg-[#09090B]/60 p-3">
                          <p className="mb-2 text-xs font-semibold text-zinc-300">
                            Direct Level-1 Team ({team.length})
                          </p>
                          {team.length === 0 ? (
                            <p className="text-xs text-zinc-500">No referred users yet.</p>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {team.map((member) => (
                                <button
                                  key={member.uid}
                                  type="button"
                                  onClick={() => onInspectUser(member.uid)}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#121216] px-2.5 py-1.5 text-xs text-zinc-200"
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
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full min-w-[960px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-xs font-medium text-zinc-400">
                      <th className="px-5 py-3">Host &amp; Membership Tier</th>
                      <th className="px-4 py-3">Green Tick Badge</th>
                      <th className="px-4 py-3">Badge Level &amp; Rating</th>
                      <th className="px-4 py-3">Direct Host &amp; Referral Income</th>
                      <th className="px-4 py-3">Offline AI Auto-Reply</th>
                      <th className="px-4 py-3">Referred Team</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] text-sm">
                    {filteredHosts.map((host) => {
                      const team = directChildrenByUid.get(host.uid) ?? [];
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
                                  <p className="text-[11px] text-amber-300/90 font-medium">
                                    {formatFriendlyTier(host.hostTier)}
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
                                  {host.starRating.toFixed(1)} ({host.ratingCount})
                                </span>
                              </div>
                            </td>

                            <td className="px-4 py-3.5 font-mono text-xs tabular-nums space-y-0.5">
                              <p className="text-zinc-200">
                                Direct Host Income: {formatNumber(host.hostEarnedCoins)} c (₹
                                {coinsToHostInr(host.hostEarnedCoins).toFixed(0)})
                              </p>
                              <p className="text-emerald-400">
                                Level &amp; Referral Income: ₹{formatNumber(host.referralEarnedInr)} ·
                                Lifetime: {formatNumber(host.hostTotalEarnedCoins)} c
                              </p>
                            </td>

                            <td className="px-4 py-3.5">
                              <button
                                type="button"
                                onClick={() => {
                                  const nextMode = host.aiAvatarMode === 'auto' ? 'manual' : 'auto';
                                  void updateUserProfile(host.uid, {
                                    aiAvatarMode: nextMode,
                                    aiAvatarEnabled: nextMode === 'auto',
                                  })
                                    .then(() =>
                                      toast(
                                        'info',
                                        `AI Avatar mode switched to ${nextMode.toUpperCase()} for ${host.name}`
                                      )
                                    )
                                    .catch((err) =>
                                      toast('error', 'Update failed', toSafeErrorMessage(err))
                                    );
                                }}
                                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium uppercase ${
                                  host.aiAvatarMode === 'auto'
                                    ? 'bg-purple-500/15 text-purple-300'
                                    : 'bg-zinc-800 text-zinc-400'
                                }`}
                              >
                                <Bot className="h-3.5 w-3.5" />
                                {host.aiAvatarMode}
                              </button>
                            </td>

                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setExpandedHostUid(isExpanded ? null : host.uid)}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#09090B] px-2.5 py-1 font-mono text-xs text-zinc-300 hover:border-amber-500/40 hover:text-amber-400 tabular-nums"
                                >
                                  <Users className="h-3.5 w-3.5" />
                                  {team.length} L1
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedHiveUid(host.uid);
                                    setSubTab('hive');
                                  }}
                                  className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20"
                                >
                                  7-Lvl Hive
                                </button>
                              </div>
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="bg-[#09090B]/60">
                              <td colSpan={6} className="px-6 py-4">
                                <p className="mb-2 text-xs font-semibold text-zinc-300">
                                  Direct Level-1 Referred Team for {host.name} ({team.length})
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
            </>
          )}
        </section>
      )}

      {/* SUB-TAB: 7-LEVEL HIVE REFERRAL INSPECTOR */}
      {subTab === 'hive' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
          {/* Left selector */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#121216] p-5 space-y-4 xl:col-span-4">
            <div>
              <h3 className="font-display text-base font-semibold text-zinc-100">
                7-Level Referral (&quot;Hive&quot;) Inspector
              </h3>
              <p className="mt-0.5 text-xs text-zinc-400">
                Search any user or host to inspect their referral code, upline, L1–L7 downline team,
                and live referral earnings history.
              </p>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={hiveSearch}
                onChange={(e) => setHiveSearch(e.target.value)}
                placeholder="Search user name, UID, referral code..."
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] py-2 pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
              />
            </div>

            <div className="max-h-[420px] space-y-1.5 overflow-y-auto pr-1">
              {filteredHiveCandidates.map((u) => {
                const active = u.uid === selectedHiveUid;
                const l1Count = directChildrenByUid.get(u.uid)?.length ?? 0;
                return (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={() => setSelectedHiveUid(u.uid)}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                      active
                        ? 'border-amber-500/50 bg-amber-500/12 text-zinc-100'
                        : 'border-white/[0.06] bg-[#09090B] text-zinc-300 hover:border-white/[0.15]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <UserAvatar src={u.avatar} name={u.name} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">{u.name}</p>
                        <p className="truncate font-mono text-[10px] text-zinc-500">
                          Code: {u.referralCode || '—'} · Ref ₹{formatNumber(u.referralEarnedInr)}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-amber-300">
                      {l1Count} L1
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Right 7-level breakdown + /referralEarnings */}
          <section className="space-y-6 xl:col-span-8">
            {!selectedHiveUser ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-12 text-center text-sm text-zinc-500">
                Select a user or host on the left to inspect their 7-level Hive network.
              </div>
            ) : (
              <>
                <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.06] pb-4">
                    <div className="flex items-center gap-3">
                      <UserAvatar
                        src={selectedHiveUser.avatar}
                        name={selectedHiveUser.name}
                        size="md"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-display text-base font-semibold text-zinc-100">
                            {selectedHiveUser.name}
                          </h4>
                          {selectedHiveUser.isVerifiedHost && (
                            <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                              Verified Host ({selectedHiveUser.hostTier})
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-400">
                          Referral Code:{' '}
                          <span className="font-mono text-amber-400 font-semibold">
                            {selectedHiveUser.referralCode || 'None'}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="text-right font-mono">
                      <p className="text-xs text-zinc-400">Total Referral Earned</p>
                      <p className="text-lg font-bold text-emerald-400 tabular-nums">
                        ₹{formatNumber(selectedHiveUser.referralEarnedInr)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#09090B] px-4 py-2.5 text-xs">
                    <span className="text-zinc-400">Upline Sponsor:</span>
                    {selectedHiveUpline ? (
                      <button
                        type="button"
                        onClick={() => setSelectedHiveUid(selectedHiveUpline.uid)}
                        className="font-semibold text-amber-400 hover:underline"
                      >
                        {selectedHiveUpline.name} ({selectedHiveUpline.uid})
                      </button>
                    ) : (
                      <span className="font-mono text-zinc-500">
                        {selectedHiveUser.referredByUid || selectedHiveUser.referredBy || 'No Upline (Root)'}
                      </span>
                    )}
                  </div>

                  {/* L1 - L7 Breakdown */}
                  <div className="space-y-2.5">
                    {hiveTree.map((row) => (
                      <div
                        key={row.level}
                        className="rounded-xl border border-white/[0.06] bg-[#09090B] p-3.5"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-bold text-amber-300">
                              Level {row.level}
                            </span>
                            <span className="font-mono text-xs text-zinc-400">
                              Commission: {row.percent}%
                            </span>
                          </div>
                          <span className="font-mono text-xs font-semibold text-zinc-200 tabular-nums">
                            {row.members.length} member{row.members.length === 1 ? '' : 's'}
                          </span>
                        </div>
                        {row.members.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {row.members.map((m) => (
                              <button
                                key={m.uid}
                                type="button"
                                onClick={() => onInspectUser(m.uid)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#121216] px-2.5 py-1 text-xs text-zinc-200 hover:border-amber-500/40"
                              >
                                <span>{m.name}</span>
                                {m.isHost && (
                                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.2 text-[10px] text-emerald-300">
                                    Host
                                  </span>
                                )}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Referral Earnings History Table */}
                <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
                  <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
                    <h4 className="font-display text-sm font-semibold text-zinc-100">
                      Referral Earnings History ({selectedHiveUser.name})
                    </h4>
                    <span className="font-mono text-xs text-zinc-500 tabular-nums">
                      {selectedHiveEarnings.length} entries
                    </span>
                  </div>
                  {selectedHiveEarnings.length === 0 ? (
                    <div className="px-6 py-10 text-center text-xs text-zinc-500">
                      No referral earnings recorded for {selectedHiveUser.name} yet.
                    </div>
                  ) : (
                    <>
                      {/* Mobile Stacked Cards */}
                      <div className="divide-y divide-white/[0.06] md:hidden">
                        {selectedHiveEarnings.map((entry) => (
                          <div key={entry.id} className="p-4 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-300">
                                  L{entry.level}
                                </span>
                                <span className="truncate text-xs font-semibold text-zinc-100">
                                  {entry.fromName || entry.fromUid || 'Member'}
                                </span>
                              </div>
                              <span className="shrink-0 font-mono text-xs font-bold text-emerald-400 tabular-nums">
                                {entry.amountInr > 0
                                  ? `₹${formatNumber(entry.amountInr)}`
                                  : `${formatNumber(entry.coins)} c`}
                              </span>
                            </div>
                            <p className="text-xs text-zinc-400">{entry.reason}</p>
                            <p className="font-mono text-[11px] text-zinc-500">
                              {formatTimestamp(entry.timestamp)}
                            </p>
                          </div>
                        ))}
                      </div>

                      {/* Desktop Table */}
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-white/[0.08] text-zinc-500">
                              <th className="px-5 py-3">Date / Time</th>
                              <th className="px-4 py-3">Level</th>
                              <th className="px-4 py-3">From User</th>
                              <th className="px-4 py-3">Reason</th>
                              <th className="px-5 py-3 text-right">Amount</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/[0.06]">
                            {selectedHiveEarnings.map((entry) => (
                              <tr key={entry.id} className="hover:bg-white/[0.02]">
                                <td className="px-5 py-3 font-mono text-zinc-400">
                                  {formatTimestamp(entry.timestamp)}
                                </td>
                                <td className="px-4 py-3 font-mono text-amber-300">L{entry.level}</td>
                                <td className="px-4 py-3 text-zinc-200">
                                  {entry.fromName || entry.fromUid || '—'}
                                </td>
                                <td className="px-4 py-3 text-zinc-400">{entry.reason}</td>
                                <td className="px-5 py-3 text-right font-mono font-semibold text-emerald-400 tabular-nums">
                                  {entry.amountInr > 0
                                    ? `₹${formatNumber(entry.amountInr)}`
                                    : `${formatNumber(entry.coins)} c`}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB: PAYOUT REQUESTS & VIOLATIONS (/hostWithdrawals & /violations) */}
      {subTab === 'payouts' && (
        <div className="space-y-8">
          {/* Host Withdrawals */}
          <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-amber-400" />
                <div>
                  <h3 className="font-display text-sm font-semibold text-zinc-100">
                    Host &amp; Referral Withdrawal Requests
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Check the host&apos;s Direct Host Income and Level &amp; Referral Income before
                    marking a withdrawal as Paid or Rejected.
                  </p>
                </div>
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
                No {withdrawalFilter === 'all' ? '' : withdrawalFilter} withdrawal requests right now.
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
                      <div className="space-y-1.5 min-w-0">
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
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              w.status === 'paid'
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : w.status === 'rejected'
                                  ? 'bg-rose-500/15 text-rose-400'
                                  : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {w.status === 'paid'
                              ? 'Paid'
                              : w.status === 'rejected'
                                ? 'Rejected'
                                : 'Pending Approval'}
                          </span>
                        </div>

                        {host && (
                          <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-zinc-300">
                            <span>
                              Direct Host Income:{' '}
                              <strong className="text-amber-400">
                                {formatNumber(host.hostEarnedCoins)} c
                              </strong>
                            </span>
                            <span>
                              Host Wallet:{' '}
                              <strong className="text-emerald-400">
                                ₹{formatNumber(host.hostWalletInr)}
                              </strong>
                            </span>
                            <span>
                              Level &amp; Referral Income:{' '}
                              <strong className="text-emerald-400">
                                ₹{formatNumber(host.referralEarnedInr)}
                              </strong>
                            </span>
                            <span>
                              Daily Salary Balance:{' '}
                              <strong
                                className={
                                  host.salaryBalanceInr < 0 ? 'text-rose-400' : 'text-emerald-400'
                                }
                              >
                                {host.salaryBalanceInr < 0
                                  ? `-₹${formatNumber(Math.abs(host.salaryBalanceInr))}`
                                  : `₹${formatNumber(host.salaryBalanceInr)}`}
                              </strong>
                            </span>
                          </div>
                        )}

                        <p className="font-mono text-xs text-zinc-400 break-all">
                          {w.upiId ? `UPI ID: ${w.upiId}` : ''}
                          {w.upiId && w.bankDetails ? ' · ' : ''}
                          {w.bankDetails ? `Bank Details: ${w.bankDetails}` : ''}
                          {!w.upiId && !w.bankDetails ? 'No payout destination provided' : ''}
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          Requested {formatTimestamp(w.createdAt)}
                          {w.payoutRef ? ` · Payout UTR: ${w.payoutRef}` : ''}
                          {w.rejectionReason ? ` · Reason: ${w.rejectionReason}` : ''}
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
                              placeholder="Enter UTR Ref or rejection reason..."
                              className="rounded-lg border border-white/[0.08] bg-[#09090B] px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={busyWithdrawalId === w.id}
                              onClick={() =>
                                setPendingConfirm({
                                  title: 'Mark Withdrawal as Paid?',
                                  description: `Are you sure you have paid ₹${formatNumber(
                                    w.amountInr
                                  )} to ${host?.name || w.userName || w.uid}?`,
                                  confirmLabel: 'Yes, Mark as Paid',
                                  tone: 'amber',
                                  run: () => handleMarkWithdrawalPaid(w),
                                })
                              }
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Mark as Paid
                            </button>
                            <button
                              type="button"
                              disabled={busyWithdrawalId === w.id}
                              onClick={() =>
                                setPendingConfirm({
                                  title: 'Reject Withdrawal Request?',
                                  description: `Are you sure you want to reject the ₹${formatNumber(
                                    w.amountInr
                                  )} withdrawal request from ${host?.name || w.userName || w.uid}?`,
                                  confirmLabel: 'Yes, Reject Request',
                                  tone: 'danger',
                                  run: () => handleRejectWithdrawal(w),
                                })
                              }
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </>
                        )}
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
                <span className="text-xs font-medium text-rose-300">Also Ban Account</span>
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
                  Policy Violations Log
                </h3>
                <span className="font-mono text-xs text-zinc-500 tabular-nums">
                  {violations.length} records
                </span>
              </div>

              {violations.length === 0 ? (
                <div className="px-6 py-14 text-center text-sm text-zinc-500">
                  No policy violations recorded yet.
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

      {/* Attendance & Penalty History + Admin Override Modal */}
      {selectedDutyHostUid && (() => {
        const dutyHost = userMap.get(selectedDutyHostUid);
        if (!dutyHost) return null;
        const logs = hostDutyLogs[dutyHost.uid] ?? [];
        const dailySalary = getDailySalaryForLevel(dutyHost.salaryLevel || 1);
        const halfPenalty =
          Math.round(dailySalary * ((Number(absentPenaltyPercent) || 50) / 100) * 100) / 100;
        const isNeg = dutyHost.salaryBalanceInr < 0;

        return (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-md">
            <div className="hb-glass-card max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar src={dutyHost.avatar} name={dutyHost.name} size="md" />
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-bold text-zinc-100 truncate">
                      {dutyHost.name} — Duty &amp; Salary Ledger
                    </h3>
                    <p className="text-xs text-zinc-400">
                      Level L{dutyHost.salaryLevel || 1} (₹{dailySalary}/day)
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDutyHostUid(null)}
                  aria-label="Close ledger"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-zinc-400 hover:text-zinc-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Quick Stats & 1-Click Admin Override Buttons */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-white/[0.04] p-3.5">
                  <p className="text-[11px] text-zinc-400">Current Salary Balance</p>
                  <p
                    className={`mt-1 font-mono text-lg font-bold tabular-nums ${
                      isNeg ? 'text-rose-300' : 'text-emerald-300'
                    }`}
                  >
                    {isNeg
                      ? `-₹${formatNumber(Math.abs(dutyHost.salaryBalanceInr))}`
                      : `₹${formatNumber(dutyHost.salaryBalanceInr)}`}
                  </p>
                </div>

                <div className="rounded-xl bg-white/[0.04] p-3.5">
                  <p className="text-[11px] text-zinc-400">Today&apos;s Active Duty</p>
                  <p className="mt-1 font-mono text-lg font-bold text-amber-300 tabular-nums">
                    {formatMinutesAsHours(dutyHost.todayActiveMinutes || 0)} /{' '}
                    {formatMinutesAsHours(Number(dutyTargetMinutes) || 330)}
                  </p>
                </div>

                <div className="rounded-xl bg-white/[0.04] p-3.5">
                  <p className="text-[11px] text-zinc-400">Manual Level Override</p>
                  <select
                    value={dutyHost.salaryLevel || 1}
                    onChange={(e) => {
                      const nextLvl = Number(e.target.value) || 1;
                      void setHostSalaryLevel(dutyHost.uid, nextLvl).then(() =>
                        toast('success', `Set ${dutyHost.name} to Level L${nextLvl}`)
                      );
                    }}
                    className="hb-glass-input mt-1 w-full rounded-lg px-2.5 py-1.5 font-mono text-xs font-bold text-amber-300"
                  >
                    {[1, 2, 3, 4, 5].map((lvl) => (
                      <option key={lvl} value={lvl} className="bg-zinc-900 text-zinc-100">
                        Level {lvl} (₹{getDailySalaryForLevel(lvl)}/day)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 1-Click Quick Actions: Waive 50% Penalty / Credit Daily Salary / Apply 50% Penalty */}
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-white/[0.03] p-3.5">
                <button
                  type="button"
                  disabled={busyDutyOverride}
                  onClick={() =>
                    void handleQuickDutyBalanceAction(
                      dutyHost,
                      halfPenalty,
                      'penalty_waived',
                      `Waived 50% absent penalty (+₹${halfPenalty}) for Level ${dutyHost.salaryLevel || 1}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Waive 50% Penalty (+₹{halfPenalty})
                </button>

                <button
                  type="button"
                  disabled={busyDutyOverride}
                  onClick={() =>
                    void handleQuickDutyBalanceAction(
                      dutyHost,
                      dailySalary,
                      'duty_met',
                      `5.5h Duty Target Met (+₹${dailySalary}) for Level ${dutyHost.salaryLevel || 1}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/20 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/30 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Credit Daily Salary (+₹{dailySalary})
                </button>

                <button
                  type="button"
                  disabled={busyDutyOverride}
                  onClick={() =>
                    void handleQuickDutyBalanceAction(
                      dutyHost,
                      -halfPenalty,
                      'absent_penalty',
                      `Absent / Incomplete 5.5h Duty 50% Penalty (-₹${halfPenalty})`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/20 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/30 disabled:opacity-50"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Apply 50% Absent Penalty (-₹{halfPenalty})
                </button>
              </div>

              {/* Custom Manual Salary Adjustment Form */}
              <form
                onSubmit={(e) => void handleManualDutyAdjustmentSubmit(e, dutyHost)}
                className="rounded-xl bg-white/[0.03] p-4 space-y-3"
              >
                <p className="text-xs font-semibold text-zinc-200">
                  Custom Manual Salary / Penalty Override
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-400">
                      Amount Delta ₹ (use - for deduction)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      required
                      value={manualDeltaInr}
                      onChange={(e) => setManualDeltaInr(e.target.value)}
                      placeholder="e.g. 25 or -25"
                      className="hb-glass-input w-full rounded-lg px-3 py-2 font-mono text-xs text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-400">Entry Type</label>
                    <select
                      value={manualOverrideType}
                      onChange={(e) =>
                        setManualOverrideType(e.target.value as HostDutyLogEntry['type'])
                      }
                      className="hb-glass-input w-full rounded-lg px-3 py-2 text-xs text-zinc-100"
                    >
                      <option value="penalty_waived" className="bg-zinc-900">
                        Penalty Waived / Reversed
                      </option>
                      <option value="manual_adjustment" className="bg-zinc-900">
                        Manual Salary Adjustment
                      </option>
                      <option value="duty_met" className="bg-zinc-900">
                        Daily Duty Met Credit
                      </option>
                      <option value="absent_penalty" className="bg-zinc-900">
                        Absent / Incomplete Penalty
                      </option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-400">Admin Note</label>
                    <input
                      type="text"
                      value={manualOverrideNote}
                      onChange={(e) => setManualOverrideNote(e.target.value)}
                      placeholder="Reason for adjustment..."
                      className="hb-glass-input w-full rounded-lg px-3 py-2 text-xs text-zinc-100"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busyDutyOverride}
                    className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
                  >
                    Apply Manual Adjustment
                  </button>
                </div>
              </form>

              {/* Day-by-Day Attendance & Penalty History */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="font-display text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Attendance &amp; Penalty History
                  </h4>
                  <span className="font-mono text-xs text-zinc-400">{logs.length} entries</span>
                </div>

                {logs.length === 0 ? (
                  <div className="rounded-xl bg-white/[0.02] p-6 text-center text-xs text-zinc-400">
                    No duty or penalty entries recorded for {dutyHost.name} yet.
                  </div>
                ) : (
                  <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                    {logs.map((entry) => {
                      const isPositive = entry.amountDeltaInr >= 0;
                      return (
                        <div
                          key={entry.id}
                          className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] px-4 py-2.5 text-xs"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-semibold text-zinc-200">
                                {entry.dateKey}
                              </span>
                              <span
                                className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                  entry.type === 'absent_penalty'
                                    ? 'bg-rose-500/20 text-rose-300'
                                    : entry.type === 'penalty_waived'
                                      ? 'bg-cyan-500/20 text-cyan-300'
                                      : 'bg-emerald-500/20 text-emerald-300'
                                }`}
                              >
                                {entry.type.replace('_', ' ')}
                              </span>
                              <span className="font-mono text-[11px] text-zinc-400">
                                L{entry.salaryLevel} · {formatMinutesAsHours(entry.activeMinutes)}
                              </span>
                            </div>
                            <p className="mt-0.5 text-zinc-400">{entry.note}</p>
                          </div>

                          <span
                            className={`shrink-0 rounded-full px-2.5 py-1 font-mono text-xs font-bold tabular-nums ${
                              isPositive
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {isPositive
                              ? `+₹${formatNumber(entry.amountDeltaInr)}`
                              : `-₹${formatNumber(Math.abs(entry.amountDeltaInr))}`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      <ConfirmModal
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || ''}
        description={pendingConfirm?.description || ''}
        confirmLabel={pendingConfirm?.confirmLabel || 'Confirm'}
        tone={pendingConfirm?.tone || 'amber'}
        busy={Boolean(busyAppId || busyWithdrawalId)}
        onConfirm={() => {
          if (!pendingConfirm) return;
          const action = pendingConfirm.run;
          setPendingConfirm(null);
          void action();
        }}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
}
