import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Crown,
  Edit3,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  Package,
  PhoneCall,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import { uploadImageToCloudinary } from '../../services/cloudinary';
import type { CoinPack, RawJsonTarget, RechargeRequest } from '../../types/honybee';
import { formatNumber, formatTimestamp } from '../../utils/adapters';
import { toSafeErrorMessage } from '../../utils/apiError';
import { ConfirmModal } from '../ui/ConfirmModal';

interface MonetizationModuleProps {
  onOpenRawJson: (target: RawJsonTarget) => void;
  focusRechargesSignal?: number;
}

function toDatetimeLocalValue(ts: number | null): string {
  if (!ts) return '';
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const DEFAULT_SEVEN_LEVELS = ['20', '10', '5', '3', '2', '1', '0.5'];

export function MonetizationModule({ focusRechargesSignal }: MonetizationModuleProps) {
  const {
    appConfig,
    rechargeRequests,
    userMap,
    saveMonetization,
    seedDefaultCoinPacks,
    saveCoinPack,
    deleteCoinPack,
    approveRechargeRequest,
    rejectRechargeRequest,
  } = useFirebaseData();
  const { toast } = useToast();

  const mon = appConfig.monetization;
  const packs = appConfig.coinPacks;

  // Economy & Coin Rates fields
  const [humanHostReplyCoins, setHumanHostReplyCoins] = useState(String(mon.humanHostReplyCoins ?? 2));
  const [aiAvatarReplyCoins, setAiAvatarReplyCoins] = useState(String(mon.aiAvatarReplyCoins ?? 0.5));
  const [perMessageCoinCharge, setPerMessageCoinCharge] = useState(String(mon.perMessageCoinCharge ?? 2));
  const [followRewardCoins, setFollowRewardCoins] = useState(String(mon.followRewardCoins ?? 25));

  // Agency WhatsApp Configuration
  const [agencyWhatsappNumber, setAgencyWhatsappNumber] = useState(mon.agencyWhatsappNumber || '919999999999');
  const [agencyWhatsappTemplate, setAgencyWhatsappTemplate] = useState(
    mon.agencyWhatsappTemplate ||
      'Hi HoneyBee Agency! I want to recharge {coins} Coins (₹{price}) for my account ({userName} / ID: {uid}).'
  );

  // Core Economy fields
  const [coinsPerInr, setCoinsPerInr] = useState(String(mon.coinsPerInr));
  const [voiceCallCoinsPerMin, setVoiceCallCoinsPerMin] = useState(String(mon.voiceCallCoinsPerMin));
  const [videoCallCoinsPerMin, setVideoCallCoinsPerMin] = useState(String(mon.videoCallCoinsPerMin));
  const [hostPayoutPercent, setHostPayoutPercent] = useState(String(mon.hostPayoutPercent));
  const [aiAvatarHostSharePercent, setAiAvatarHostSharePercent] = useState(
    String(mon.aiAvatarHostSharePercent)
  );
  const [directHostReferralBonusInr, setDirectHostReferralBonusInr] = useState(
    String(mon.directHostReferralBonusInr)
  );
  const [levels, setLevels] = useState<string[]>(mon.referralLevelPercents.map(String));
  const [minWithdrawalInr, setMinWithdrawalInr] = useState(String(mon.minWithdrawalInr));
  const [chatRetentionLimit, setChatRetentionLimit] = useState(String(mon.chatRetentionLimit));
  const [savingEconomy, setSavingEconomy] = useState(false);

  // Dynamic Coin Offer Builder form
  const [editingPackId, setEditingPackId] = useState<string | null>(null);
  const [packTitle, setPackTitle] = useState('');
  const [inrPrice, setInrPrice] = useState('');
  const [coins, setCoins] = useState('');
  const [bonusCoins, setBonusCoins] = useState('0');
  const [badge, setBadge] = useState('');
  const [packImageUrl, setPackImageUrl] = useState('');
  const [uploadingPackImage, setUploadingPackImage] = useState(false);
  const [isComboVip, setIsComboVip] = useState(false);
  const [offerEndsAt, setOfferEndsAt] = useState('');
  const [packActive, setPackActive] = useState(true);
  const [savingPack, setSavingPack] = useState(false);
  const [seedingPacks, setSeedingPacks] = useState(false);
  const [confirmDeletePack, setConfirmDeletePack] = useState<CoinPack | null>(null);
  const [deletingPack, setDeletingPack] = useState(false);
  const packFileInputRef = useRef<HTMLInputElement | null>(null);

  // Recharge Request Queue state
  const [reqFilter, setReqFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [busyReqId, setBusyReqId] = useState<string | null>(null);
  const [confirmApproveReq, setConfirmApproveReq] = useState<RechargeRequest | null>(null);
  const [rejectModalReq, setRejectModalReq] = useState<RechargeRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const rechargeSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!focusRechargesSignal) return;
    setReqFilter('pending');
    const timer = window.setTimeout(() => {
      rechargeSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [focusRechargesSignal]);

  useEffect(() => {
    setHumanHostReplyCoins(String(mon.humanHostReplyCoins ?? 2));
    setAiAvatarReplyCoins(String(mon.aiAvatarReplyCoins ?? 0.5));
    setPerMessageCoinCharge(String(mon.perMessageCoinCharge ?? 2));
    setFollowRewardCoins(String(mon.followRewardCoins ?? 25));
    setAgencyWhatsappNumber(mon.agencyWhatsappNumber || '919999999999');
    setAgencyWhatsappTemplate(
      mon.agencyWhatsappTemplate ||
        'Hi HoneyBee Agency! I want to recharge {coins} Coins (₹{price}) for my account ({userName} / ID: {uid}).'
    );
    setCoinsPerInr(String(mon.coinsPerInr));
    setVoiceCallCoinsPerMin(String(mon.voiceCallCoinsPerMin));
    setVideoCallCoinsPerMin(String(mon.videoCallCoinsPerMin));
    setHostPayoutPercent(String(mon.hostPayoutPercent));
    setAiAvatarHostSharePercent(String(mon.aiAvatarHostSharePercent));
    setDirectHostReferralBonusInr(String(mon.directHostReferralBonusInr));
    setLevels(mon.referralLevelPercents.map(String));
    setMinWithdrawalInr(String(mon.minWithdrawalInr));
    setChatRetentionLimit(String(mon.chatRetentionLimit));
  }, [mon]);

  const numericCoinsPerInr = Math.max(1, Number(coinsPerInr) || 10);
  const numericHostPayout = Math.min(100, Math.max(0, Number(hostPayoutPercent) || 0));
  const platformMargin = Math.max(0, 100 - numericHostPayout);
  const levelSum = Number(levels.reduce((acc, v) => acc + (Number(v) || 0), 0).toFixed(2));
  const pendingRechargesCount = rechargeRequests.filter((r) => r.status === 'pending').length;

  const filteredRequests = rechargeRequests.filter((r) =>
    reqFilter === 'all' ? true : r.status === reqFilter
  );

  const handleAddLevel = () => {
    setLevels((prev) => [...prev, '0.5']);
  };

  const handleRemoveLevel = (idx: number) => {
    if (levels.length <= 1) {
      toast('error', 'At least 1 referral level is required');
      return;
    }
    setLevels((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleResetSevenLevels = () => {
    setLevels([...DEFAULT_SEVEN_LEVELS]);
    toast('info', 'Reset referral levels to 7-level Hive defaults [20, 10, 5, 3, 2, 1, 0.5]');
  };

  const buildMonetizationPayload = () => {
    const parsedHuman = Number(humanHostReplyCoins);
    const parsedAi = Number(aiAvatarReplyCoins);
    const parsedMsgDeduct = Number(perMessageCoinCharge);
    const parsedFollow = Number(followRewardCoins);

    if (
      !Number.isFinite(parsedHuman) ||
      parsedHuman < 0 ||
      !Number.isFinite(parsedAi) ||
      parsedAi < 0 ||
      !Number.isFinite(parsedMsgDeduct) ||
      parsedMsgDeduct < 0 ||
      !Number.isFinite(parsedFollow) ||
      parsedFollow < 0
    ) {
      throw new Error('Coin rates must be valid non-negative numbers.');
    }

    return {
      coinsPerInr: Math.max(1, Number(coinsPerInr) || 10),
      perMessageCoinCharge: Math.max(0, parsedMsgDeduct),
      humanHostReplyCoins: Math.max(0, parsedHuman),
      aiAvatarReplyCoins: Math.max(0, parsedAi),
      followRewardCoins: Math.max(0, parsedFollow),
      agencyWhatsappNumber: agencyWhatsappNumber.trim() || '919999999999',
      agencyWhatsappTemplate: agencyWhatsappTemplate.trim(),
      voiceCallCoinsPerMin: Math.max(0, Math.round(Number(voiceCallCoinsPerMin) || 0)),
      videoCallCoinsPerMin: Math.max(0, Math.round(Number(videoCallCoinsPerMin) || 0)),
      hostPayoutPercent: Math.min(100, Math.max(0, Number(hostPayoutPercent) || 0)),
      aiAvatarHostSharePercent: Math.min(100, Math.max(0, Number(aiAvatarHostSharePercent) || 0)),
      directHostReferralBonusInr: Math.max(0, Number(directHostReferralBonusInr) || 0),
      referralLevelPercents: levels.map((v) => Math.max(0, Number(v) || 0)),
      minWithdrawalInr: Math.max(1, Number(minWithdrawalInr) || 500),
      chatRetentionLimit: Math.max(1, Math.round(Number(chatRetentionLimit) || 10)),
    };
  };

  const handleSaveEconomy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEconomy(true);
    try {
      const payload = buildMonetizationPayload();
      await saveMonetization(payload);
      toast('success', 'Economy, Coin Rates & WhatsApp Agency settings saved');
    } catch (err) {
      toast('error', 'Failed to save economy', toSafeErrorMessage(err));
    } finally {
      setSavingEconomy(false);
    }
  };

  const resetPackForm = () => {
    setEditingPackId(null);
    setPackTitle('');
    setInrPrice('');
    setCoins('');
    setBonusCoins('0');
    setBadge('');
    setPackImageUrl('');
    setIsComboVip(false);
    setOfferEndsAt('');
    setPackActive(true);
  };

  const handleEditPack = (pack: CoinPack) => {
    setEditingPackId(pack.id);
    setPackTitle(pack.title || pack.badge || `${pack.coins} Coins Pack`);
    setInrPrice(String(pack.inrPrice));
    setCoins(String(pack.coins));
    setBonusCoins(String(pack.bonusCoins));
    setBadge(pack.badge);
    setPackImageUrl(pack.imageUrl || '');
    setIsComboVip(pack.isComboVip);
    setOfferEndsAt(toDatetimeLocalValue(pack.offerEndsAt));
    setPackActive(pack.isActive);
  };

  const handlePackImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPackImage(true);
    try {
      const uploaded = await uploadImageToCloudinary(file);
      setPackImageUrl(uploaded.secureUrl);
      toast('success', 'Offer image uploaded');
    } catch (err) {
      toast('error', 'Image upload failed', toSafeErrorMessage(err));
    } finally {
      setUploadingPackImage(false);
      if (packFileInputRef.current) packFileInputRef.current.value = '';
    }
  };

  const handleSeedDefaultPacks = async () => {
    setSeedingPacks(true);
    try {
      await seedDefaultCoinPacks();
      toast(
        'success',
        'Seeded 2 Default Coin Packs',
        '100 Coins / ₹10 and 1,000 Coins / ₹99 added.'
      );
    } catch (err) {
      toast('error', 'Failed to seed default packs', toSafeErrorMessage(err));
    } finally {
      setSeedingPacks(false);
    }
  };

  const handleSavePack = async (e: React.FormEvent) => {
    e.preventDefault();
    const priceNum = Number(inrPrice);
    const coinsNum = Number(coins);
    if (!Number.isFinite(priceNum) || priceNum <= 0 || !Number.isFinite(coinsNum) || coinsNum <= 0) {
      toast('error', 'Enter valid INR price and base coin count');
      return;
    }
    setSavingPack(true);
    try {
      const id = editingPackId || `pack_${Math.round(coinsNum)}_${Date.now().toString(36)}`;
      const parsedEnd = offerEndsAt ? Date.parse(offerEndsAt) : null;
      const cleanTitle = packTitle.trim() || badge.trim() || `${Math.round(coinsNum)} Coins Pack`;
      await saveCoinPack({
        id,
        title: cleanTitle,
        inrPrice: priceNum,
        coins: Math.round(coinsNum),
        bonusCoins: Math.max(0, Math.round(Number(bonusCoins) || 0)),
        badge: badge.trim() || cleanTitle,
        imageUrl: packImageUrl.trim(),
        isComboVip,
        offerEndsAt: parsedEnd && !Number.isNaN(parsedEnd) ? parsedEnd : null,
        isActive: packActive,
      });
      toast(
        'success',
        editingPackId ? 'Coin offer pack updated' : 'Coin offer pack created'
      );
      resetPackForm();
    } catch (err) {
      toast('error', 'Failed to save coin pack', toSafeErrorMessage(err));
    } finally {
      setSavingPack(false);
    }
  };

  const handleTogglePackActive = async (pack: CoinPack) => {
    try {
      await saveCoinPack({ ...pack, isActive: !pack.isActive });
      toast('info', `₹${pack.inrPrice} (${pack.coins} Coins) pack ${!pack.isActive ? 'activated' : 'disabled'}`);
    } catch (err) {
      toast('error', 'Failed to update pack', toSafeErrorMessage(err));
    }
  };

  const handleDeletePack = async () => {
    if (!confirmDeletePack) return;
    setDeletingPack(true);
    try {
      await deleteCoinPack(confirmDeletePack.id);
      if (editingPackId === confirmDeletePack.id) resetPackForm();
      toast('success', 'Coin pack deleted');
      setConfirmDeletePack(null);
    } catch (err) {
      toast('error', 'Delete failed', toSafeErrorMessage(err));
    } finally {
      setDeletingPack(false);
    }
  };

  const handleApproveRecharge = async (req: RechargeRequest) => {
    setBusyReqId(req.id);
    try {
      await approveRechargeRequest(req);
      const total = (req.coins || 0) + (req.bonusCoins || 0);
      toast(
        'success',
        `Approved +${formatNumber(total)} Coins`,
        `Credited to ${req.userName} (${req.uid}).`
      );
    } catch (err) {
      toast('error', 'Approval failed', toSafeErrorMessage(err));
    } finally {
      setBusyReqId(null);
    }
  };

  const handleConfirmRejectRecharge = async () => {
    if (!rejectModalReq) return;
    setBusyReqId(rejectModalReq.id);
    try {
      await rejectRechargeRequest(rejectModalReq, rejectReason);
      toast('info', 'Recharge request rejected', `Marked rejected for ${rejectModalReq.userName}.`);
      setRejectModalReq(null);
      setRejectReason('');
    } catch (err) {
      toast('error', 'Rejection failed', toSafeErrorMessage(err));
    } finally {
      setBusyReqId(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-100">
            Coin Packs, Pricing, Split Rates &amp; WhatsApp Recharges
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Set coin prices, control how many coins human hosts and AI replies earn, create coin
            recharge packs, and approve WhatsApp Agency coin recharge requests. Changes update
            immediately in the user&apos;s app.
          </p>
        </div>
      </div>

      {/* Live Formula Summary Strip (Apple Glassmorphism Cards) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="hb-glass-card rounded-2xl p-4">
          <p className="text-xs text-zinc-400">Human vs AI Reply Earning</p>
          <p className="mt-1 font-mono text-lg font-bold text-amber-400 tabular-nums">
            {humanHostReplyCoins || 2}c Human · {aiAvatarReplyCoins || 0.5}c AI
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-400 tabular-nums">
            User charge: {perMessageCoinCharge || 2}c/msg · Follow reward: +{followRewardCoins || 25}c
          </p>
        </div>

        <div className="hb-glass-card rounded-2xl p-4">
          <p className="text-xs text-zinc-400">Conversion &amp; Host Split</p>
          <p className="mt-1 font-mono text-lg font-bold text-emerald-400 tabular-nums">
            ₹1 = {numericCoinsPerInr}c ({numericHostPayout}% / {platformMargin}%)
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-400 tabular-nums">
            1,000 coins = ₹{((1000 / numericCoinsPerInr) * (numericHostPayout / 100)).toFixed(0)} to
            Host
          </p>
        </div>

        <div className="hb-glass-card rounded-2xl p-4">
          <p className="text-xs text-zinc-400">{levels.length}-Level Hive Commission</p>
          <p className="mt-1 font-mono text-lg font-bold text-zinc-100 tabular-nums">
            {levelSum}% Total Payout
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-zinc-400 truncate">
            {levels.map((l, i) => `L${i + 1}:${l || 0}%`).join(' · ')}
          </p>
        </div>

        <div className="hb-glass-card rounded-2xl p-4">
          <p className="text-xs text-zinc-400">Coin Packs &amp; WhatsApp Queue</p>
          <p className="mt-1 font-mono text-lg font-bold text-zinc-100 tabular-nums">
            {packs.filter((p) => p.isActive).length} Packs · {pendingRechargesCount} Pending
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-400 truncate">
            Agency WA: +{agencyWhatsappNumber || '919999999999'}
          </p>
        </div>
      </div>

      {/* SECTION 1: Economy & Coin Rates + WhatsApp Agency Configuration */}
      <form onSubmit={handleSaveEconomy} className="space-y-6">
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Glassmorphism Economy & Coin Rates Card */}
          <div className="hb-glass-card rounded-2xl p-6 space-y-5 xl:col-span-7">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-display text-base font-semibold text-zinc-100">
                    Economy &amp; Coin Rates (Human vs AI Split &amp; Follow Reward)
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Supports decimal coin rates (e.g., <span className="font-mono">0.25</span>,{' '}
                    <span className="font-mono">0.5</span>, <span className="font-mono">1.5</span>)
                    synced live to the user app.
                  </p>
                </div>
              </div>
              <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-300">
                LIVE SYNC
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl bg-white/[0.03] p-3.5 space-y-1.5">
                <label className="block text-xs font-medium text-zinc-200">
                  Human Host Reply Earning (Coins/msg)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={humanHostReplyCoins}
                  onChange={(e) => setHumanHostReplyCoins(e.target.value)}
                  className="hb-glass-input w-full rounded-xl px-3.5 py-2.5 font-mono text-sm text-amber-300 tabular-nums"
                />
                <p className="text-[11px] text-zinc-400">
                  Default: <span className="font-mono text-zinc-300">2 Coins</span> earned when a
                  real human Host replies.
                </p>
              </div>

              <div className="rounded-xl bg-white/[0.03] p-3.5 space-y-1.5">
                <label className="block text-xs font-medium text-zinc-200">
                  AI Avatar / Offline AI Reply Earning (Coins/msg)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={aiAvatarReplyCoins}
                  onChange={(e) => setAiAvatarReplyCoins(e.target.value)}
                  className="hb-glass-input w-full rounded-xl px-3.5 py-2.5 font-mono text-sm text-cyan-300 tabular-nums"
                />
                <p className="text-[11px] text-zinc-400">
                  Default: <span className="font-mono text-zinc-300">0.5 Coins</span> when a Host’s
                  AI Avatar replies while offline.
                </p>
              </div>

              <div className="rounded-xl bg-white/[0.03] p-3.5 space-y-1.5">
                <label className="block text-xs font-medium text-zinc-200">
                  User Chat Deduction Rate (Coins/msg)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={perMessageCoinCharge}
                  onChange={(e) => setPerMessageCoinCharge(e.target.value)}
                  className="hb-glass-input w-full rounded-xl px-3.5 py-2.5 font-mono text-sm text-zinc-100 tabular-nums"
                />
                <p className="text-[11px] text-zinc-400">
                  Default: <span className="font-mono text-zinc-300">2 Coins</span> deducted from the
                  user per chat message sent.
                </p>
              </div>

              <div className="rounded-xl bg-white/[0.03] p-3.5 space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
                  <Heart className="h-3.5 w-3.5 text-rose-400" />
                  Follow / Favorite One-Time Reward (Coins)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  required
                  value={followRewardCoins}
                  onChange={(e) => setFollowRewardCoins(e.target.value)}
                  className="hb-glass-input w-full rounded-xl px-3.5 py-2.5 font-mono text-sm text-emerald-300 tabular-nums"
                />
                <p className="text-[11px] text-zinc-400">
                  Default: <span className="font-mono text-zinc-300">25 Coins</span> one-time reward
                  credited when a user follows/favorites.
                </p>
              </div>
            </div>
          </div>

          {/* Glassmorphism Agency WhatsApp Configuration Card */}
          <div className="hb-glass-card rounded-2xl p-6 space-y-4 xl:col-span-5">
            <div className="flex items-center gap-2.5 border-b border-white/[0.06] pb-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                <MessageCircle className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-display text-base font-semibold text-zinc-100">
                  Agency WhatsApp Configuration
                </h3>
                <p className="text-xs text-zinc-400">
                  Powers the user app’s{' '}
                  <span className="font-medium text-emerald-300">
                    &ldquo;Get Coins Faster — WhatsApp Agency&rdquo;
                  </span>{' '}
                  button.
                </p>
              </div>
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-200">
                <PhoneCall className="h-3.5 w-3.5 text-emerald-400" />
                Agency WhatsApp Number (with country code, no +)
              </label>
              <input
                type="text"
                value={agencyWhatsappNumber}
                onChange={(e) => setAgencyWhatsappNumber(e.target.value)}
                placeholder="91XXXXXXXXXX"
                className="hb-glass-input w-full rounded-xl px-3.5 py-2.5 font-mono text-sm text-zinc-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-200">
                WhatsApp Pre-Filled Message Template
              </label>
              <textarea
                rows={3}
                value={agencyWhatsappTemplate}
                onChange={(e) => setAgencyWhatsappTemplate(e.target.value)}
                placeholder="Hi HoneyBee Agency! I want to recharge {coins} Coins (₹{price}) for my account ({userName} / ID: {uid})."
                className="hb-glass-input w-full rounded-xl px-3.5 py-2.5 text-xs text-zinc-100 leading-relaxed"
              />
              <p className="mt-1 text-[11px] text-zinc-400">
                Supported placeholders: <span className="font-mono text-zinc-300">{'{coins}'}</span>,{' '}
                <span className="font-mono text-zinc-300">{'{price}'}</span>,{' '}
                <span className="font-mono text-zinc-300">{'{userName}'}</span>,{' '}
                <span className="font-mono text-zinc-300">{'{uid}'}</span>
              </p>
            </div>

            <div className="rounded-xl bg-emerald-500/10 px-3.5 py-2.5 text-[11px] text-emerald-200">
              <span className="font-semibold">Live Deep Link Preview:</span>{' '}
              <span className="font-mono break-all">
                https://wa.me/{(agencyWhatsappNumber || '919999999999').replace(/[^\d]/g, '')}
              </span>
            </div>
          </div>
        </div>

        {/* Core Economy, Call Rates & 7-Level Hive Commission Engine */}
        <div className="hb-glass-card space-y-6 rounded-2xl p-6">
          <div className="flex items-center gap-2.5 border-b border-white/[0.06] pb-4">
            <TrendingUp className="h-4 w-4 text-amber-400" />
            <div>
              <h3 className="font-display text-base font-semibold text-zinc-100">
                Call Rates, Host Payout Share &amp; 7-Level Referral Commissions
              </h3>
              <p className="text-xs text-zinc-400">
                Control coin conversion value, voice/video call rates per minute, host payout
                percentage, and multi-level referral percentages.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Coins per ₹1 Rupee
              </label>
              <input
                type="number"
                min={1}
                value={coinsPerInr}
                onChange={(e) => setCoinsPerInr(e.target.value)}
                className="hb-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Voice Call Rate (Coins/min)
              </label>
              <input
                type="number"
                min={0}
                value={voiceCallCoinsPerMin}
                onChange={(e) => setVoiceCallCoinsPerMin(e.target.value)}
                className="hb-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Video Call Rate (Coins/min)
              </label>
              <input
                type="number"
                min={0}
                value={videoCallCoinsPerMin}
                onChange={(e) => setVideoCallCoinsPerMin(e.target.value)}
                className="hb-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Host Payout Share (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={hostPayoutPercent}
                onChange={(e) => setHostPayoutPercent(e.target.value)}
                className="hb-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Offline AI Reply Host Share (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={aiAvatarHostSharePercent}
                onChange={(e) => setAiAvatarHostSharePercent(e.target.value)}
                className="hb-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Direct Host Referral Bonus (₹ INR)
              </label>
              <input
                type="number"
                min={0}
                value={directHostReferralBonusInr}
                onChange={(e) => setDirectHostReferralBonusInr(e.target.value)}
                className="hb-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Minimum Host Withdrawal (₹ INR)
              </label>
              <input
                type="number"
                min={1}
                value={minWithdrawalInr}
                onChange={(e) => setMinWithdrawalInr(e.target.value)}
                className="hb-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Saved Chat Messages Limit
              </label>
              <input
                type="number"
                min={1}
                value={chatRetentionLimit}
                onChange={(e) => setChatRetentionLimit(e.target.value)}
                className="hb-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums"
              />
            </div>
          </div>

          {/* Dynamic 5 to 7+ Level Referral Team Commission Engine */}
          <div className="space-y-3.5 rounded-2xl bg-white/[0.03] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-zinc-200">
                  7-Level Referral Team Commission Percentages (Level 1 to Level {levels.length})
                </p>
                <p className="text-[11px] text-zinc-400">
                  Percentage of referral commission paid to each upline level (default: 20%, 10%, 5%,
                  3%, 2%, 1%, 0.5%)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 font-mono text-xs font-semibold text-amber-300 tabular-nums">
                  Total Payout: {levelSum}% across {levels.length} levels
                </span>
                <button
                  type="button"
                  onClick={handleResetSevenLevels}
                  className="hb-glass-pill inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-zinc-300 hover:text-amber-400"
                >
                  <RotateCcw className="h-3 w-3" />
                  7-Level Default
                </button>
                <button
                  type="button"
                  onClick={handleAddLevel}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 px-2.5 py-1 text-xs font-semibold text-amber-300 hover:bg-amber-500/30"
                >
                  <Plus className="h-3 w-3" />
                  Add Level
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
              {levels.map((val, idx) => (
                <div key={idx} className="rounded-xl bg-white/[0.04] p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-medium text-zinc-300">
                      Level {idx + 1} (%)
                    </label>
                    {levels.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveLevel(idx)}
                        aria-label={`Remove Level ${idx + 1}`}
                        className="rounded p-0.5 text-zinc-400 hover:text-rose-400"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.1"
                    value={val}
                    onChange={(e) => {
                      const next = [...levels];
                      next[idx] = e.target.value;
                      setLevels(next);
                    }}
                    className="hb-glass-input w-full rounded-lg px-2.5 py-1.5 font-mono text-sm text-zinc-100 tabular-nums"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingEconomy}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {savingEconomy
                ? 'Saving Economy & Rates...'
                : 'Save Economy, Coin Rates & WhatsApp Agency'}
            </button>
          </div>
        </div>
      </form>

      {/* SECTION 2: Dynamic Coin Offer Builder (Unlimited Packs in Apple Glassmorphism Cards) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        <form
          onSubmit={handleSavePack}
          className="hb-glass-card space-y-4 rounded-2xl p-6 xl:col-span-4"
        >
          <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
            <div className="flex items-center gap-2">
              <Package className="h-4 w-4 text-amber-400" />
              <h3 className="font-display text-base font-semibold text-zinc-100">
                {editingPackId ? 'Edit Coin Offer Pack' : 'Dynamic Coin Offer Builder'}
              </h3>
            </div>
            {editingPackId && (
              <button
                type="button"
                onClick={resetPackForm}
                className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-100"
              >
                <X className="h-3.5 w-3.5" />
                Cancel
              </button>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Pack Title / Offer Headline
            </label>
            <input
              type="text"
              maxLength={40}
              value={packTitle}
              onChange={(e) => setPackTitle(e.target.value)}
              placeholder="e.g. Starter Hive Pack / Mega Honey Pack"
              className="hb-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-zinc-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Coin Amount
              </label>
              <input
                type="number"
                required
                min={1}
                value={coins}
                onChange={(e) => setCoins(e.target.value)}
                placeholder="100 or 1000"
                className="hb-glass-input w-full rounded-xl px-3.5 py-2.5 font-mono text-sm text-amber-300 tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Price (₹ INR)
              </label>
              <input
                type="number"
                required
                min={1}
                value={inrPrice}
                onChange={(e) => setInrPrice(e.target.value)}
                placeholder="10 or 99"
                className="hb-glass-input w-full rounded-xl px-3.5 py-2.5 font-mono text-sm text-emerald-300 tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Bonus Coins</label>
              <input
                type="number"
                min={0}
                value={bonusCoins}
                onChange={(e) => setBonusCoins(e.target.value)}
                placeholder="0"
                className="hb-glass-input w-full rounded-xl px-3.5 py-2.5 font-mono text-sm text-zinc-100 tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Offer Badge</label>
              <input
                type="text"
                maxLength={28}
                value={badge}
                onChange={(e) => setBadge(e.target.value)}
                placeholder="STARTER / BEST VALUE"
                className="hb-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-zinc-100"
              />
            </div>
          </div>

          {/* Offer Image / Icon (URL input + Upload + Preview) */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-zinc-300">
              Offer Image / Icon (URL or Upload)
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                value={packImageUrl}
                onChange={(e) => setPackImageUrl(e.target.value)}
                placeholder="https://example.com/offer-pack.png"
                className="hb-glass-input flex-1 rounded-xl px-3 py-2 text-xs text-zinc-100"
              />
              <input
                ref={packFileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handlePackImageUpload(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingPackImage}
                onClick={() => packFileInputRef.current?.click()}
                className="hb-glass-pill inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-amber-300 hover:bg-amber-500/20 disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                {uploadingPackImage ? 'Uploading...' : 'Upload'}
              </button>
            </div>
            {packImageUrl && (
              <div className="flex items-center gap-3 rounded-xl bg-white/[0.04] p-2">
                <img
                  src={packImageUrl}
                  alt="Pack offer preview"
                  className="h-11 w-11 rounded-lg object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-[11px] text-zinc-300">{packImageUrl}</p>
                  <button
                    type="button"
                    onClick={() => setPackImageUrl('')}
                    className="text-[11px] text-rose-400 hover:underline"
                  >
                    Remove image
                  </button>
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Limited Offer Ends At (optional)
            </label>
            <input
              type="datetime-local"
              value={offerEndsAt}
              onChange={(e) => setOfferEndsAt(e.target.value)}
              className="hb-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-zinc-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="hb-glass-input flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 cursor-pointer">
              <span className="text-xs font-medium text-zinc-200">Combo VIP</span>
              <input
                type="checkbox"
                checked={isComboVip}
                onChange={(e) => setIsComboVip(e.target.checked)}
                className="h-4 w-4 rounded accent-amber-500"
              />
            </label>
            <label className="hb-glass-input flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 cursor-pointer">
              <span className="text-xs font-medium text-zinc-200">Active in App</span>
              <input
                type="checkbox"
                checked={packActive}
                onChange={(e) => setPackActive(e.target.checked)}
                className="h-4 w-4 rounded accent-amber-500"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={savingPack}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
          >
            {editingPackId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {savingPack ? 'Saving...' : editingPackId ? 'Update Coin Offer' : '+ Add New Coin Offer'}
          </button>
        </form>

        {/* Glassmorphism Coin Packs Grid */}
        <section className="hb-glass-card rounded-2xl p-6 space-y-5 xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
            <div className="flex items-center gap-2.5">
              <Coins className="h-4 w-4 text-amber-400" />
              <div>
                <h3 className="font-display text-base font-semibold text-zinc-100">
                  Active Coin Recharge Packs ({packs.length})
                </h3>
                <p className="text-xs text-zinc-400">
                  All coin packs shown here appear immediately inside the user&apos;s Coin Store in
                  the app.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={seedingPacks}
                onClick={() => void handleSeedDefaultPacks()}
                className="hb-glass-pill inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {seedingPacks ? 'Seeding...' : 'Seed 2 Default Packs (100c/₹10 & 1000c/₹99)'}
              </button>
            </div>
          </div>

          {packs.length === 0 ? (
            <div className="rounded-2xl bg-white/[0.03] px-6 py-12 text-center space-y-3">
              <p className="text-sm text-zinc-300">
                No coin recharge packs configured yet. Seed the 2 default packs (100 Coins / ₹10 &amp;
                1,000 Coins / ₹99) or create a custom offer.
              </p>
              <button
                type="button"
                onClick={() => void handleSeedDefaultPacks()}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
              >
                <Plus className="h-3.5 w-3.5" />
                Seed Default Packs (100 Coins / ₹10 &amp; 1,000 Coins / ₹99)
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {packs.map((pack) => (
                <div
                  key={pack.id}
                  className={`relative overflow-hidden rounded-2xl p-4 transition-all ${
                    pack.isActive
                      ? 'bg-gradient-to-br from-white/[0.07] to-white/[0.03] shadow-lg'
                      : 'bg-white/[0.02] opacity-60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {pack.imageUrl ? (
                        <img
                          src={pack.imageUrl}
                          alt={pack.title || pack.badge}
                          className="h-12 w-12 rounded-xl object-cover shrink-0 bg-amber-500/10"
                        />
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
                          <Coins className="h-6 w-6" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h4 className="truncate font-display text-sm font-bold text-zinc-100">
                            {pack.title || `${formatNumber(pack.coins)} Coins`}
                          </h4>
                          {pack.badge && (
                            <span className="rounded-md bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                              {pack.badge}
                            </span>
                          )}
                          {pack.isComboVip && (
                            <span className="inline-flex items-center gap-0.5 rounded-md bg-purple-500/20 px-2 py-0.5 text-[10px] font-semibold text-purple-300">
                              <Crown className="h-2.5 w-2.5" />
                              VIP
                            </span>
                          )}
                        </div>
                        <p className="mt-1 font-mono text-lg font-bold text-amber-400 tabular-nums">
                          {formatNumber(pack.coins)} Coins
                          {pack.bonusCoins > 0 && (
                            <span className="ml-1.5 text-xs font-semibold text-emerald-400">
                              +{formatNumber(pack.bonusCoins)} Bonus
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="inline-block rounded-xl bg-emerald-500/15 px-3 py-1 font-mono text-base font-bold text-emerald-300 tabular-nums">
                        ₹{formatNumber(pack.inrPrice)}
                      </span>
                    </div>
                  </div>

                  {pack.offerEndsAt && (
                    <p className="mt-2 font-mono text-[11px] text-zinc-400">
                      Offer ends: {formatTimestamp(pack.offerEndsAt)}
                    </p>
                  )}

                  <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3">
                    <button
                      type="button"
                      onClick={() => void handleTogglePackActive(pack)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                        pack.isActive
                          ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                          : 'bg-zinc-800/80 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {pack.isActive ? '● Active in App' : '○ Disabled'}
                    </button>

                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleEditPack(pack)}
                        className="hb-glass-pill inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-zinc-200 hover:text-amber-300"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeletePack(pack)}
                        className="hb-glass-pill inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* SECTION 3: Pending WhatsApp Agency Recharge Requests Queue (/rechargeRequests) */}
      <section
        id="recharge-requests-section"
        ref={rechargeSectionRef}
        className="hb-glass-card scroll-mt-20 overflow-hidden rounded-2xl"
      >
        <div className="flex flex-col gap-3 border-b border-white/[0.06] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <MessageCircle className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-base font-semibold text-zinc-100">
                  WhatsApp Agency Coin Recharge Requests
                </h3>
                {pendingRechargesCount > 0 && (
                  <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 font-mono text-xs font-bold text-amber-300">
                    {pendingRechargesCount} Pending Approval
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-400">
                When a user orders coins via WhatsApp Agency, click &ldquo;Approve &amp; Credit&rdquo;
                to add the coins directly to their wallet.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setReqFilter(st)}
                className={`rounded-xl px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                  reqFilter === st
                    ? 'bg-amber-500 text-zinc-950 font-semibold'
                    : 'bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08]'
                }`}
              >
                {st} (
                {st === 'all'
                  ? rechargeRequests.length
                  : rechargeRequests.filter((r) => r.status === st).length}
                )
              </button>
            ))}
          </div>
        </div>

        {filteredRequests.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-zinc-400">
            No {reqFilter === 'all' ? '' : reqFilter} recharge requests found yet. When users tap
            &ldquo;Get Coins Faster — WhatsApp Agency&rdquo; in the app, their requests appear here
            in real time.
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards (< 768px) */}
            <div className="divide-y divide-white/[0.06] md:hidden">
              {filteredRequests.map((req) => {
                const userObj = userMap.get(req.uid);
                const totalCoins = (req.coins || 0) + (req.bonusCoins || 0);
                const isBusy = busyReqId === req.id;

                return (
                  <div key={req.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-zinc-100">
                          {userObj?.name || req.userName || 'Member'}
                        </p>
                        <p className="mt-0.5 text-xs text-zinc-400 tabular-nums">
                          {formatTimestamp(req.createdAt)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-md px-2.5 py-0.5 text-xs font-semibold ${
                          req.status === 'approved'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : req.status === 'rejected'
                              ? 'bg-rose-500/15 text-rose-300'
                              : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {req.status === 'approved'
                          ? 'Approved'
                          : req.status === 'rejected'
                            ? 'Rejected'
                            : 'Pending'}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#09090B] p-3 text-xs">
                      <div>
                        <p className="text-[11px] text-zinc-500">Pack</p>
                        <p className="mt-0.5 truncate font-medium text-zinc-200">{req.packTitle}</p>
                      </div>
                      <div>
                        <p className="text-[11px] text-zinc-500">Coins</p>
                        <p className="mt-0.5 font-mono font-bold text-amber-300 tabular-nums">
                          +{formatNumber(totalCoins)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-zinc-500">Amount</p>
                        <p className="mt-0.5 font-mono font-bold text-emerald-300 tabular-nums">
                          ₹{formatNumber(req.amountInr)}
                        </p>
                      </div>
                    </div>

                    {req.utrOrNote && (
                      <p className="text-xs text-zinc-400">Payment Ref: {req.utrOrNote}</p>
                    )}

                    {req.status === 'pending' && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmApproveReq(req)}
                          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-semibold text-zinc-950 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          {isBusy ? 'Crediting...' : 'Approve'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setRejectModalReq(req);
                            setRejectReason('');
                          }}
                          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-300 disabled:opacity-50"
                        >
                          <XCircle className="h-4 w-4" />
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Table (>= 768px) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-white/[0.06] text-xs font-medium text-zinc-400">
                    <th className="px-5 py-3.5">Date &amp; Time</th>
                    <th className="px-4 py-3.5">Member</th>
                    <th className="px-4 py-3.5">Selected Pack</th>
                    <th className="px-4 py-3.5">Coins</th>
                    <th className="px-4 py-3.5">Amount (₹)</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] text-sm">
                  {filteredRequests.map((req) => {
                    const userObj = userMap.get(req.uid);
                    const totalCoins = (req.coins || 0) + (req.bonusCoins || 0);
                    const isBusy = busyReqId === req.id;

                    return (
                      <tr key={req.id} className="hover:bg-white/[0.03] transition-colors">
                        <td className="px-5 py-3.5 text-xs text-zinc-300 tabular-nums whitespace-nowrap">
                          {formatTimestamp(req.createdAt)}
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-zinc-100">
                            {userObj?.name || req.userName || 'Member'}
                          </p>
                          {req.userPhone && (
                            <p className="text-[11px] text-zinc-400">{req.userPhone}</p>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="rounded-lg bg-white/[0.06] px-2.5 py-1 text-xs font-medium text-zinc-200">
                            {req.packTitle}
                          </span>
                          {req.utrOrNote && (
                            <p className="mt-1 text-[11px] text-zinc-400">Ref: {req.utrOrNote}</p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-sm font-bold text-amber-300 tabular-nums">
                          +{formatNumber(totalCoins)}c
                        </td>
                        <td className="px-4 py-3.5 font-mono text-sm font-bold text-emerald-300 tabular-nums">
                          ₹{formatNumber(req.amountInr)}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
                              req.status === 'approved'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : req.status === 'rejected'
                                  ? 'bg-rose-500/15 text-rose-300'
                                  : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {req.status === 'approved'
                              ? 'Approved'
                              : req.status === 'rejected'
                                ? 'Rejected'
                                : 'Pending'}
                          </span>
                          {req.adminNote && (
                            <p className="mt-1 text-[11px] text-zinc-400">{req.adminNote}</p>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          {req.status === 'pending' ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmApproveReq(req)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                {isBusy ? 'Crediting...' : 'Approve & Credit'}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setRejectModalReq(req);
                                  setRejectReason('');
                                }}
                                className="inline-flex items-center gap-1 rounded-xl bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/25 transition-colors disabled:opacity-50"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-zinc-400">
                              {req.status === 'approved' ? 'Credited' : 'Closed'}
                            </span>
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

      {/* Reject Recharge Request Modal */}
      {rejectModalReq && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-md">
          <div className="hb-glass-card w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-3xl sm:rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-zinc-100">
                Reject Recharge Request
              </h3>
              <button
                type="button"
                onClick={() => setRejectModalReq(null)}
                aria-label="Close modal"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-400">
              {rejectModalReq.userName} ·{' '}
              <span className="text-zinc-200">{rejectModalReq.packTitle}</span> (
              {formatNumber(rejectModalReq.coins)} Coins / ₹{formatNumber(rejectModalReq.amountInr)}
              )
            </p>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Reason (optional)
              </label>
              <input
                type="text"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. Payment confirmation not received"
                className="hb-glass-input min-h-[44px] w-full rounded-xl px-3.5 py-2.5 text-sm text-zinc-100"
              />
            </div>
            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setRejectModalReq(null)}
                className="hb-glass-pill min-h-[44px] sm:min-h-[40px] w-full sm:w-auto rounded-xl px-4 py-2 text-xs font-medium text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyReqId === rejectModalReq.id}
                onClick={() => void handleConfirmRejectRecharge()}
                className="min-h-[44px] sm:min-h-[40px] w-full sm:w-auto rounded-xl bg-rose-500 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-50"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmDeletePack)}
        title={`Delete ₹${confirmDeletePack?.inrPrice ?? ''} (${confirmDeletePack?.coins ?? ''} Coins) pack?`}
        description="Are you sure you want to remove this coin recharge pack from the user app?"
        confirmLabel="Yes, Delete Pack"
        tone="danger"
        busy={deletingPack}
        onConfirm={() => void handleDeletePack()}
        onCancel={() => setConfirmDeletePack(null)}
      />

      <ConfirmModal
        open={Boolean(confirmApproveReq)}
        title="Approve & Credit Coins?"
        description={
          confirmApproveReq
            ? `Are you sure you want to approve and credit +${formatNumber(
                (confirmApproveReq.coins || 0) + (confirmApproveReq.bonusCoins || 0)
              )} Coins (₹${formatNumber(confirmApproveReq.amountInr)}) to ${
                confirmApproveReq.userName || confirmApproveReq.uid
              }?`
            : ''
        }
        confirmLabel="Yes, Approve & Credit"
        tone="amber"
        busy={Boolean(confirmApproveReq && busyReqId === confirmApproveReq.id)}
        onConfirm={() => {
          if (!confirmApproveReq) return;
          const target = confirmApproveReq;
          setConfirmApproveReq(null);
          void handleApproveRecharge(target);
        }}
        onCancel={() => setConfirmApproveReq(null)}
      />
    </div>
  );
}
