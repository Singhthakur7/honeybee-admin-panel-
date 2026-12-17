import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Edit3,
  Gift,
  MessageSquare,
  Mic,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import { uploadImageToCloudinary } from '../../services/cloudinary';
import type { ChatGift } from '../../types/honybee';
import { formatNumber } from '../../utils/adapters';
import { toSafeErrorMessage } from '../../utils/apiError';
import { ConfirmModal } from '../ui/ConfirmModal';

interface EconomySettingsModuleProps {
  onPreviewImage?: (img: { url: string; caption?: string }) => void;
}

function slugifyGiftId(input: string): string {
  const s = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return s || `gift_${Date.now().toString(36)}`;
}

export function EconomySettingsModule({ onPreviewImage }: EconomySettingsModuleProps) {
  const {
    appConfig,
    saveCoinEconomySettings,
    seedStarterGifts,
    saveChatGift,
    deleteChatGift,
  } = useFirebaseData();
  const { toast } = useToast();

  const mon = appConfig.monetization;
  const gifts = appConfig.gifts;

  // FinTech Coin & Economy Rules state
  const [attendanceRewardCoinsPerMin, setAttendanceRewardCoinsPerMin] = useState(
    String(mon.attendanceRewardCoinsPerMin ?? 1)
  );
  const [activityRewardsEnabled, setActivityRewardsEnabled] = useState(
    Boolean(mon.activityRewardsEnabled ?? false)
  );
  const [minWithdrawalCoins, setMinWithdrawalCoins] = useState(
    String(mon.minWithdrawalCoins ?? 6000)
  );
  const [minWithdrawalInr, setMinWithdrawalInr] = useState(
    String(mon.minWithdrawalInr ?? 200)
  );
  const [inrPer1000Coins, setInrPer1000Coins] = useState(
    String(mon.inrPer1000Coins ?? 36)
  );
  const [paidLiveChatCoins, setPaidLiveChatCoins] = useState(
    String(mon.paidLiveChatCoins ?? 5)
  );
  const [paidVoiceMicQuestionCoins, setPaidVoiceMicQuestionCoins] = useState(
    String(mon.paidVoiceMicQuestionCoins ?? 10)
  );
  const [directHostReferralBonusInr, setDirectHostReferralBonusInr] = useState(
    String(mon.directHostReferralBonusInr ?? 100)
  );
  const [referralLevels, setReferralLevels] = useState<string[]>(
    mon.referralLevelPercents.map(String)
  );
  const [showLegacyRates, setShowLegacyRates] = useState(false);

  // Preserved Chat / Call / Margin fields (synced with existing monetization node)
  const [coinsPerInr, setCoinsPerInr] = useState(String(mon.coinsPerInr));
  const [perMessageCoinCharge, setPerMessageCoinCharge] = useState(String(mon.perMessageCoinCharge));
  const [humanHostReplyCoins, setHumanHostReplyCoins] = useState(String(mon.humanHostReplyCoins));
  const [aiAvatarReplyCoins, setAiAvatarReplyCoins] = useState(String(mon.aiAvatarReplyCoins));
  const [followRewardCoins, setFollowRewardCoins] = useState(String(mon.followRewardCoins));
  const [voiceCallCoinsPerMin, setVoiceCallCoinsPerMin] = useState(String(mon.voiceCallCoinsPerMin));
  const [videoCallCoinsPerMin, setVideoCallCoinsPerMin] = useState(String(mon.videoCallCoinsPerMin));
  const [hostPayoutPercent, setHostPayoutPercent] = useState(String(mon.hostPayoutPercent));
  const [aiAvatarHostSharePercent, setAiAvatarHostSharePercent] = useState(
    String(mon.aiAvatarHostSharePercent)
  );
  const [chatRetentionLimit, setChatRetentionLimit] = useState(String(mon.chatRetentionLimit));
  const [savingConfig, setSavingConfig] = useState(false);

  // Virtual Gifts Catalog state
  const giftFileRef = useRef<HTMLInputElement | null>(null);
  const [editingGiftId, setEditingGiftId] = useState<string | null>(null);
  const [giftName, setGiftName] = useState('');
  const [giftEmoji, setGiftEmoji] = useState('🎁');
  const [giftImageUrl, setGiftImageUrl] = useState('');
  const [giftPrice, setGiftPrice] = useState('25');
  const [giftHostShare, setGiftHostShare] = useState('50');
  const [giftActive, setGiftActive] = useState(true);
  const [uploadingGiftImg, setUploadingGiftImg] = useState(false);
  const [savingGift, setSavingGift] = useState(false);
  const [seedingGifts, setSeedingGifts] = useState(false);
  const [giftToDelete, setGiftToDelete] = useState<ChatGift | null>(null);
  const [deletingGift, setDeletingGift] = useState(false);

  useEffect(() => {
    setAttendanceRewardCoinsPerMin(String(mon.attendanceRewardCoinsPerMin ?? 1));
    setActivityRewardsEnabled(Boolean(mon.activityRewardsEnabled ?? false));
    setMinWithdrawalCoins(String(mon.minWithdrawalCoins ?? 6000));
    setMinWithdrawalInr(String(mon.minWithdrawalInr ?? 200));
    setInrPer1000Coins(String(mon.inrPer1000Coins ?? 36));
    setPaidLiveChatCoins(String(mon.paidLiveChatCoins ?? 5));
    setPaidVoiceMicQuestionCoins(String(mon.paidVoiceMicQuestionCoins ?? 10));
    setDirectHostReferralBonusInr(String(mon.directHostReferralBonusInr ?? 100));
    setReferralLevels(mon.referralLevelPercents.map(String));
    setCoinsPerInr(String(mon.coinsPerInr));
    setPerMessageCoinCharge(String(mon.perMessageCoinCharge));
    setHumanHostReplyCoins(String(mon.humanHostReplyCoins));
    setAiAvatarReplyCoins(String(mon.aiAvatarReplyCoins));
    setFollowRewardCoins(String(mon.followRewardCoins));
    setVoiceCallCoinsPerMin(String(mon.voiceCallCoinsPerMin));
    setVideoCallCoinsPerMin(String(mon.videoCallCoinsPerMin));
    setHostPayoutPercent(String(mon.hostPayoutPercent));
    setAiAvatarHostSharePercent(String(mon.aiAvatarHostSharePercent));
    setChatRetentionLimit(String(mon.chatRetentionLimit));
  }, [mon]);

  const numericMinCoins = Math.max(100, Number(minWithdrawalCoins) || 6000);
  const numericRatePer1000 = Math.max(1, Number(inrPer1000Coins) || 36);
  const minCoinsPayoutPreview = Math.round((numericMinCoins / 1000) * numericRatePer1000);

  const handleRestoreDefaults = () => {
    setAttendanceRewardCoinsPerMin('1');
    setActivityRewardsEnabled(false);
    setMinWithdrawalCoins('6000');
    setMinWithdrawalInr('200');
    setInrPer1000Coins('36');
    setPaidLiveChatCoins('5');
    setPaidVoiceMicQuestionCoins('10');
    setDirectHostReferralBonusInr('100');
    toast('info', 'Standard defaults loaded in form', 'Click Save Economy Settings to publish.');
  };

  const handleSaveEconomy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const cleanLevels = referralLevels
        .map((v) => Math.max(0, Number(v) || 0))
        .slice(0, 10);

      await saveCoinEconomySettings({
        coinsPerInr: Math.max(1, Number(coinsPerInr) || 10),
        perMessageCoinCharge: Math.max(0, Number(perMessageCoinCharge) || 0),
        humanHostReplyCoins: Math.max(0, Number(humanHostReplyCoins) || 0),
        aiAvatarReplyCoins: Math.max(0, Number(aiAvatarReplyCoins) || 0),
        followRewardCoins: Math.max(0, Number(followRewardCoins) || 0),
        agencyWhatsappNumber: mon.agencyWhatsappNumber,
        agencyWhatsappTemplate: mon.agencyWhatsappTemplate,
        voiceCallCoinsPerMin: Math.max(1, Number(voiceCallCoinsPerMin) || 20),
        videoCallCoinsPerMin: Math.max(1, Number(videoCallCoinsPerMin) || 50),
        hostPayoutPercent: Math.min(100, Math.max(0, Number(hostPayoutPercent) || 50)),
        aiAvatarHostSharePercent: Math.min(
          100,
          Math.max(0, Number(aiAvatarHostSharePercent) || 40)
        ),
        directHostReferralBonusInr: Math.max(0, Number(directHostReferralBonusInr) || 100),
        referralLevelPercents: cleanLevels.length > 0 ? cleanLevels : [20, 10, 5, 3, 2, 1, 0.5],
        minWithdrawalInr: Math.max(1, Number(minWithdrawalInr) || 200),
        minWithdrawalCoins: Math.max(100, Math.round(Number(minWithdrawalCoins) || 6000)),
        inrPer1000Coins: Math.max(1, Number(inrPer1000Coins) || 36),
        attendanceRewardCoinsPerMin: Math.max(
          0,
          Number(attendanceRewardCoinsPerMin) || 1
        ),
        activityRewardsEnabled,
        paidLiveChatCoins: Math.max(0, Math.round(Number(paidLiveChatCoins) || 0)),
        paidVoiceMicQuestionCoins: Math.max(
          0,
          Math.round(Number(paidVoiceMicQuestionCoins) || 0)
        ),
        hostFundedAttendanceOnly: true,
        chatRetentionLimit: Math.max(10, Math.round(Number(chatRetentionLimit) || 50)),
      });

      toast(
        'success',
        'Coin & Economy Settings Saved',
        'Synced live across User App economy, attendance, and withdrawal configs.'
      );
    } catch (err) {
      toast('error', 'Failed to save economy settings', toSafeErrorMessage(err));
    } finally {
      setSavingConfig(false);
    }
  };

  const resetGiftForm = () => {
    setEditingGiftId(null);
    setGiftName('');
    setGiftEmoji('🎁');
    setGiftImageUrl('');
    setGiftPrice('25');
    setGiftHostShare('50');
    setGiftActive(true);
  };

  const handleEditGift = (g: ChatGift) => {
    setEditingGiftId(g.id);
    setGiftName(g.name);
    setGiftEmoji(g.emoji);
    setGiftImageUrl(g.imageUrl);
    setGiftPrice(String(g.coinPrice));
    setGiftHostShare(String(g.hostSharePercent ?? 50));
    setGiftActive(g.isActive);
  };

  const handleUploadGiftImg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingGiftImg(true);
    try {
      const res = await uploadImageToCloudinary(file);
      setGiftImageUrl(res.secureUrl);
      toast('success', 'Gift icon uploaded');
    } catch (err) {
      toast('error', 'Upload failed', toSafeErrorMessage(err));
    } finally {
      setUploadingGiftImg(false);
    }
  };

  const handleSaveGift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!giftName.trim()) {
      toast('error', 'Gift name is required');
      return;
    }
    setSavingGift(true);
    try {
      const id = editingGiftId || slugifyGiftId(giftName);
      await saveChatGift({
        id,
        name: giftName.trim(),
        emoji: giftEmoji.trim() || '🎁',
        imageUrl: giftImageUrl.trim(),
        coinPrice: Math.max(1, Math.round(Number(giftPrice) || 10)),
        hostSharePercent: Math.min(100, Math.max(0, Number(giftHostShare) || 50)),
        isActive: giftActive,
      });
      toast('success', editingGiftId ? 'Gift updated' : 'Virtual gift added');
      resetGiftForm();
    } catch (err) {
      toast('error', 'Failed to save gift', toSafeErrorMessage(err));
    } finally {
      setSavingGift(false);
    }
  };

  const handleSeedGifts = async () => {
    setSeedingGifts(true);
    try {
      await seedStarterGifts();
      toast('success', 'Starter gifts added');
    } catch (err) {
      toast('error', 'Seed failed', toSafeErrorMessage(err));
    } finally {
      setSeedingGifts(false);
    }
  };

  const handleConfirmDeleteGift = async () => {
    if (!giftToDelete) return;
    setDeletingGift(true);
    try {
      await deleteChatGift(giftToDelete.id);
      if (editingGiftId === giftToDelete.id) resetGiftForm();
      toast('success', 'Virtual gift deleted');
      setGiftToDelete(null);
    } catch (err) {
      toast('error', 'Delete failed', toSafeErrorMessage(err));
    } finally {
      setDeletingGift(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-100">
            Coin &amp; Economy Settings
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Configure host-funded meeting attendance rates, withdrawal thresholds, paid meeting
            interactions, referral rules, and the live Virtual Gifts catalog.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRestoreDefaults}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-white/[0.08] bg-[#121216] px-3.5 py-2 text-xs font-semibold text-zinc-300 hover:border-amber-500/40 hover:text-amber-300 transition-colors self-start sm:self-auto"
        >
          <RotateCcw className="h-3.5 w-3.5 text-amber-400" />
          Load Standard Defaults
        </button>
      </div>

      {/* Zero Admin-Minted Attendance Policy Banner */}
      <div className="flex flex-col gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
          <div>
            <p className="text-sm font-semibold text-emerald-200">
              Host-Funded Attendance Only — Zero Admin-Minted Coins
            </p>
            <p className="mt-0.5 text-xs text-emerald-200/80 leading-relaxed">
              Every Live Meeting attendance coin ({attendanceRewardCoinsPerMin || '1'} Coin/active
              min) is deducted directly from the Host&apos;s coin balance. Activity-based free coin
              rewards remain <span className="font-semibold">OFF</span> unless explicitly enabled.
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-lg border border-emerald-400/30 bg-emerald-500/20 px-3 py-1 font-mono text-xs font-bold text-emerald-200 self-start sm:self-center">
          HOST WALLET BACKED
        </span>
      </div>

      {/* Main Economy Form */}
      <form onSubmit={handleSaveEconomy} className="space-y-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Card 1: Attendance & Activity Rewards */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#121216] p-6 space-y-5">
            <div className="flex items-center gap-2.5 border-b border-white/[0.06] pb-3.5">
              <Coins className="h-5 w-5 text-amber-400" />
              <div>
                <h3 className="font-display text-base font-semibold text-zinc-100">
                  Attendance &amp; Activity Rewards
                </h3>
                <p className="text-xs text-zinc-400">
                  Synced in real time to User App meeting rewards &amp; activity rules.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-medium text-zinc-200">
                    Attendance Reward Rate (Coins / Active Min)
                  </label>
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    Host-Funded Only
                  </span>
                </div>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  required
                  value={attendanceRewardCoinsPerMin}
                  onChange={(e) => setAttendanceRewardCoinsPerMin(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 font-mono text-sm font-semibold text-amber-300 tabular-nums focus:border-amber-500/60 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-zinc-500">
                  Default: 1 Coin per active meeting minute (deducted 1:1 from Host wallet).
                </p>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#09090B] p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-zinc-100">
                    Activity-Based Rewards Toggle
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    Controls non-meeting daily check-in / engagement coin rewards. Default: OFF.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={activityRewardsEnabled}
                  onClick={() => setActivityRewardsEnabled((prev) => !prev)}
                  className={`relative inline-flex h-8 w-16 shrink-0 items-center rounded-full border px-1 transition-colors ${
                    activityRewardsEnabled
                      ? 'border-amber-400 bg-amber-500'
                      : 'border-white/[0.12] bg-zinc-800'
                  }`}
                >
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full bg-white text-[10px] font-bold text-zinc-950 transition-transform ${
                      activityRewardsEnabled ? 'translate-x-7' : 'translate-x-0'
                    }`}
                  >
                    {activityRewardsEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>
            </div>
          </section>

          {/* Card 2: Withdrawal & Coin-to-INR Rules */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#121216] p-6 space-y-5">
            <div className="flex items-center gap-2.5 border-b border-white/[0.06] pb-3.5">
              <Wallet className="h-5 w-5 text-emerald-400" />
              <div>
                <h3 className="font-display text-base font-semibold text-zinc-100">
                  Withdrawal &amp; Coin-to-INR Conversion
                </h3>
                <p className="text-xs text-zinc-400">
                  Minimum thresholds enforced before users can submit payout requests.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-200">
                  Min Withdrawal Coins
                </label>
                <input
                  type="number"
                  min={100}
                  required
                  value={minWithdrawalCoins}
                  onChange={(e) => setMinWithdrawalCoins(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2.5 font-mono text-sm font-semibold text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-zinc-500">Default: 6,000 Coins</p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-200">
                  Min Payout (₹ INR)
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={minWithdrawalInr}
                  onChange={(e) => setMinWithdrawalInr(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2.5 font-mono text-sm font-semibold text-emerald-300 tabular-nums focus:border-amber-500/60 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-zinc-500">Default: ₹200</p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-200">
                  ₹ per 1,000 Coins
                </label>
                <input
                  type="number"
                  min={1}
                  step="0.5"
                  required
                  value={inrPer1000Coins}
                  onChange={(e) => setInrPer1000Coins(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2.5 font-mono text-sm font-semibold text-amber-300 tabular-nums focus:border-amber-500/60 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-zinc-500">Default: ₹36 / 1,000</p>
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.06] bg-[#09090B] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-zinc-400">Live Payout Calculation at Minimum Threshold:</span>
              <span className="font-mono font-bold text-emerald-300 tabular-nums">
                {formatNumber(numericMinCoins)} Coins = ₹{formatNumber(minCoinsPayoutPreview)} INR
              </span>
            </div>
          </section>

          {/* Card 3: Paid Meeting Interaction Costs */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#121216] p-6 space-y-5">
            <div className="flex items-center gap-2.5 border-b border-white/[0.06] pb-3.5">
              <MessageSquare className="h-5 w-5 text-sky-400" />
              <div>
                <h3 className="font-display text-base font-semibold text-zinc-100">
                  Paid Live Meeting Interactions
                </h3>
                <p className="text-xs text-zinc-400">
                  Coins charged to attendees for highlight messages and mic questions to Hosts.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-white/[0.07] bg-[#09090B] p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                  <MessageSquare className="h-4 w-4 text-sky-400" />
                  Paid Live Chat Coin Cost
                </div>
                <input
                  type="number"
                  min={0}
                  required
                  value={paidLiveChatCoins}
                  onChange={(e) => setPaidLiveChatCoins(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#121216] px-3 py-2 font-mono text-sm font-semibold text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
                />
                <p className="text-[11px] text-zinc-500">Coins per highlighted live chat message.</p>
              </div>

              <div className="rounded-xl border border-white/[0.07] bg-[#09090B] p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                  <Mic className="h-4 w-4 text-purple-400" />
                  Paid Voice / Mic Question Cost
                </div>
                <input
                  type="number"
                  min={0}
                  required
                  value={paidVoiceMicQuestionCoins}
                  onChange={(e) => setPaidVoiceMicQuestionCoins(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#121216] px-3 py-2 font-mono text-sm font-semibold text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
                />
                <p className="text-[11px] text-zinc-500">Coins to raise hand / ask audio question.</p>
              </div>
            </div>
          </section>

          {/* Card 4: Referral Bonus Rules */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#121216] p-6 space-y-5">
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] pb-3.5">
              <div>
                <h3 className="font-display text-base font-semibold text-zinc-100">
                  Referral Bonus Rules
                </h3>
                <p className="text-xs text-zinc-400">
                  Direct host onboarding bonus and multi-level commission percentages.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReferralLevels((prev) => [...prev, '0.5'])}
                className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#09090B] px-2.5 py-1.5 text-xs font-semibold text-zinc-200 hover:border-amber-500/40 hover:text-amber-300"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Level
              </button>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-200">
                Direct Host Referral Bonus (₹ INR)
              </label>
              <input
                type="number"
                min={0}
                required
                value={directHostReferralBonusInr}
                onChange={(e) => setDirectHostReferralBonusInr(e.target.value)}
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 font-mono text-sm font-semibold text-emerald-300 tabular-nums focus:border-amber-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-medium text-zinc-200">
                Multi-Level Commission Percentages (%)
              </label>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {referralLevels.map((val, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#09090B] px-2.5 py-1.5"
                  >
                    <span className="font-mono text-[11px] font-bold text-amber-400 shrink-0">
                      L{idx + 1}
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.1"
                      value={val}
                      onChange={(e) => {
                        const next = [...referralLevels];
                        next[idx] = e.target.value;
                        setReferralLevels(next);
                      }}
                      className="w-full bg-transparent font-mono text-xs text-zinc-100 tabular-nums focus:outline-none"
                    />
                    {referralLevels.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setReferralLevels((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Remove Level ${idx + 1}`}
                        className="text-zinc-500 hover:text-rose-400"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>

        {/* Optional Call/Chat Economy Accordion + Save Bar */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-5 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={() => setShowLegacyRates((v) => !v)}
              className="text-left text-xs font-semibold text-zinc-300 hover:text-amber-300 transition-colors"
            >
              {showLegacyRates
                ? '▾ Hide Call, Chat & Host Revenue Split Rates'
                : '▸ Show Call, Chat & Host Revenue Split Rates (Preserved on Save)'}
            </button>

            <button
              type="submit"
              disabled={savingConfig}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50 transition-colors"
            >
              <Save className="h-4 w-4" />
              {savingConfig ? 'Saving & Syncing...' : 'Save Coin & Economy Settings'}
            </button>
          </div>

          {showLegacyRates && (
            <div className="grid grid-cols-2 gap-3 border-t border-white/[0.06] pt-4 sm:grid-cols-3 lg:grid-cols-5">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Chat Msg Charge</label>
                <input
                  type="number"
                  min={0}
                  value={perMessageCoinCharge}
                  onChange={(e) => setPerMessageCoinCharge(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2 font-mono text-xs text-zinc-100 tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Host Reply Coins</label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={humanHostReplyCoins}
                  onChange={(e) => setHumanHostReplyCoins(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2 font-mono text-xs text-zinc-100 tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Voice Call / Min</label>
                <input
                  type="number"
                  min={1}
                  value={voiceCallCoinsPerMin}
                  onChange={(e) => setVoiceCallCoinsPerMin(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2 font-mono text-xs text-zinc-100 tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Video Call / Min</label>
                <input
                  type="number"
                  min={1}
                  value={videoCallCoinsPerMin}
                  onChange={(e) => setVideoCallCoinsPerMin(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2 font-mono text-xs text-zinc-100 tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Host Payout %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={hostPayoutPercent}
                  onChange={(e) => setHostPayoutPercent(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2 font-mono text-xs text-zinc-100 tabular-nums"
                />
              </div>
            </div>
          )}
        </div>
      </form>

      {/* Virtual Gifts Catalog Section */}
      <div className="space-y-4 pt-2">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-lg font-bold text-zinc-100 flex items-center gap-2">
              <Gift className="h-5 w-5 text-amber-400" />
              Virtual Gifts Catalog ({gifts.length})
            </h3>
            <p className="text-xs text-zinc-400">
              Add or edit virtual gifts sent during Live Meetings, Calls, and Chats with custom coin cost &amp; host revenue split.
            </p>
          </div>
          {gifts.length === 0 && (
            <button
              type="button"
              disabled={seedingGifts}
              onClick={() => void handleSeedGifts()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400 self-start"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Seed Starter Gifts
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
          {/* Add/Edit Virtual Gift Form */}
          <form
            onSubmit={handleSaveGift}
            className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#121216] p-5 xl:col-span-4"
          >
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
              <h4 className="font-display text-sm font-semibold text-zinc-100">
                {editingGiftId ? 'Edit Virtual Gift' : 'Add Virtual Gift'}
              </h4>
              {editingGiftId && (
                <button
                  type="button"
                  onClick={resetGiftForm}
                  className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-100"
                >
                  <X className="h-3.5 w-3.5" />
                  Cancel
                </button>
              )}
            </div>

            <div className="grid grid-cols-4 gap-3">
              <div className="col-span-1">
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">Emoji</label>
                <input
                  type="text"
                  maxLength={8}
                  value={giftEmoji}
                  onChange={(e) => setGiftEmoji(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-2 py-2.5 text-center text-base text-zinc-100 focus:border-amber-500/60 focus:outline-none"
                />
              </div>
              <div className="col-span-3">
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">Gift Name</label>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={giftName}
                  onChange={(e) => setGiftName(e.target.value)}
                  placeholder="e.g. Golden Crown"
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 items-end">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">Coins</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={giftPrice}
                  onChange={(e) => setGiftPrice(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2 text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">Host %</label>
                <input
                  type="number"
                  required
                  min={0}
                  max={100}
                  value={giftHostShare}
                  onChange={(e) => setGiftHostShare(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2 text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
                />
              </div>
              <label className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#09090B] px-2.5 py-2 cursor-pointer">
                <span className="text-xs font-medium text-zinc-300">Active</span>
                <input
                  type="checkbox"
                  checked={giftActive}
                  onChange={(e) => setGiftActive(e.target.checked)}
                  className="h-4 w-4 accent-amber-500"
                />
              </label>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Gift Icon / Animation Image
              </label>
              <input
                ref={giftFileRef}
                type="file"
                accept="image/*"
                onChange={handleUploadGiftImg}
                className="hidden"
              />
              {giftImageUrl ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#09090B] p-2">
                  <img
                    src={giftImageUrl}
                    alt="Gift icon"
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 rounded-lg object-cover shrink-0"
                  />
                  <span className="truncate font-mono text-[11px] text-zinc-400">
                    {giftImageUrl}
                  </span>
                  <button
                    type="button"
                    onClick={() => setGiftImageUrl('')}
                    className="p-1 text-zinc-400 hover:text-rose-400"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={uploadingGiftImg}
                  onClick={() => giftFileRef.current?.click()}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-white/[0.14] bg-[#09090B] px-3 py-2 text-xs font-medium text-zinc-300 hover:border-amber-500/50 hover:text-amber-300"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingGiftImg ? 'Uploading...' : 'Upload Gift Image'}
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={savingGift || uploadingGiftImg}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
            >
              {editingGiftId ? <CheckCircle2 className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {savingGift ? 'Saving...' : editingGiftId ? 'Update Gift' : 'Add Gift'}
            </button>
          </form>

          {/* Gift Grid */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#121216] p-5 xl:col-span-8">
            {gifts.length === 0 ? (
              <div className="py-12 text-center text-sm text-zinc-500">
                No virtual gifts found. Add one using the form or seed starter gifts.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {gifts.map((g) => (
                  <div
                    key={g.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#09090B] p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        {g.imageUrl ? (
                          <img
                            src={g.imageUrl}
                            alt={g.name}
                            referrerPolicy="no-referrer"
                            onClick={() => onPreviewImage?.({ url: g.imageUrl, caption: g.name })}
                            className="h-11 w-11 rounded-xl object-cover cursor-pointer border border-white/[0.08]"
                          />
                        ) : (
                          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.08] bg-[#121216] text-2xl">
                            {g.emoji}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-zinc-100">{g.name}</p>
                          <p className="font-mono text-xs font-semibold text-amber-400 tabular-nums">
                            {formatNumber(g.coinPrice)} coins
                          </p>
                          <p className="text-[11px] text-zinc-500 tabular-nums">
                            Host Share: {g.hostSharePercent ?? 50}%
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void saveChatGift({ ...g, isActive: !g.isActive })}
                        className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          g.isActive
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {g.isActive ? 'Active' : 'Off'}
                      </button>
                    </div>

                    <div className="flex items-center justify-end gap-1.5 border-t border-white/[0.06] pt-2.5">
                      <button
                        type="button"
                        onClick={() => handleEditGift(g)}
                        aria-label={`Edit ${g.name}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#121216] px-2.5 py-1 text-xs font-medium text-zinc-300 hover:text-amber-300"
                      >
                        <Edit3 className="h-3 w-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setGiftToDelete(g)}
                        aria-label={`Delete ${g.name}`}
                        className="rounded-lg border border-white/[0.08] bg-[#121216] p-1.5 text-zinc-400 hover:text-rose-400"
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

      <ConfirmModal
        open={Boolean(giftToDelete)}
        title={`Delete "${giftToDelete?.name}"?`}
        description="This immediately removes the virtual gift from the User App."
        confirmLabel="Delete Gift"
        tone="danger"
        busy={deletingGift}
        onConfirm={() => void handleConfirmDeleteGift()}
        onCancel={() => setGiftToDelete(null)}
      />
    </div>
  );
}
