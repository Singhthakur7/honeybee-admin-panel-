import React, { useEffect, useState } from 'react';
import {
  Code2,
  Coins,
  Crown,
  Edit3,
  Package,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import type { CoinPack, RawJsonTarget } from '../../types/honybee';
import { formatNumber, formatTimestamp } from '../../utils/adapters';
import { toSafeErrorMessage } from '../../utils/apiError';
import { ConfirmModal } from '../ui/ConfirmModal';

interface MonetizationModuleProps {
  onOpenRawJson: (target: RawJsonTarget) => void;
}

function toDatetimeLocalValue(ts: number | null): string {
  if (!ts) return '';
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const DEFAULT_SEVEN_LEVELS = ['20', '10', '5', '3', '2', '1', '0.5'];

export function MonetizationModule({ onOpenRawJson }: MonetizationModuleProps) {
  const { appConfig, saveMonetization, saveCoinPack, deleteCoinPack } = useFirebaseData();
  const { toast } = useToast();

  const mon = appConfig.monetization;
  const packs = appConfig.coinPacks;

  // Economy fields
  const [coinsPerInr, setCoinsPerInr] = useState(String(mon.coinsPerInr));
  const [perMessageCoinCharge, setPerMessageCoinCharge] = useState(String(mon.perMessageCoinCharge));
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

  // Coin Pack form
  const [editingPackId, setEditingPackId] = useState<string | null>(null);
  const [inrPrice, setInrPrice] = useState('');
  const [coins, setCoins] = useState('');
  const [bonusCoins, setBonusCoins] = useState('0');
  const [badge, setBadge] = useState('');
  const [isComboVip, setIsComboVip] = useState(false);
  const [offerEndsAt, setOfferEndsAt] = useState('');
  const [packActive, setPackActive] = useState(true);
  const [savingPack, setSavingPack] = useState(false);
  const [confirmDeletePack, setConfirmDeletePack] = useState<CoinPack | null>(null);
  const [deletingPack, setDeletingPack] = useState(false);

  useEffect(() => {
    setCoinsPerInr(String(mon.coinsPerInr));
    setPerMessageCoinCharge(String(mon.perMessageCoinCharge));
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

  const handleSaveEconomy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEconomy(true);
    try {
      await saveMonetization({
        coinsPerInr: Math.max(1, Number(coinsPerInr) || 10),
        perMessageCoinCharge: Math.max(0, Math.round(Number(perMessageCoinCharge) || 0)),
        voiceCallCoinsPerMin: Math.max(0, Math.round(Number(voiceCallCoinsPerMin) || 0)),
        videoCallCoinsPerMin: Math.max(0, Math.round(Number(videoCallCoinsPerMin) || 0)),
        hostPayoutPercent: Math.min(100, Math.max(0, Number(hostPayoutPercent) || 0)),
        aiAvatarHostSharePercent: Math.min(100, Math.max(0, Number(aiAvatarHostSharePercent) || 0)),
        directHostReferralBonusInr: Math.max(0, Number(directHostReferralBonusInr) || 0),
        referralLevelPercents: levels.map((v) => Math.max(0, Number(v) || 0)),
        minWithdrawalInr: Math.max(1, Number(minWithdrawalInr) || 500),
        chatRetentionLimit: Math.max(1, Math.round(Number(chatRetentionLimit) || 10)),
      });
      toast('success', 'Monetization & Economy saved', 'Synced live to /appConfig/monetization.');
    } catch (err) {
      toast('error', 'Failed to save economy', toSafeErrorMessage(err));
    } finally {
      setSavingEconomy(false);
    }
  };

  const resetPackForm = () => {
    setEditingPackId(null);
    setInrPrice('');
    setCoins('');
    setBonusCoins('0');
    setBadge('');
    setIsComboVip(false);
    setOfferEndsAt('');
    setPackActive(true);
  };

  const handleEditPack = (pack: CoinPack) => {
    setEditingPackId(pack.id);
    setInrPrice(String(pack.inrPrice));
    setCoins(String(pack.coins));
    setBonusCoins(String(pack.bonusCoins));
    setBadge(pack.badge);
    setIsComboVip(pack.isComboVip);
    setOfferEndsAt(toDatetimeLocalValue(pack.offerEndsAt));
    setPackActive(pack.isActive);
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
      const id = editingPackId || `pack_${Math.round(priceNum)}_${Date.now().toString(36)}`;
      const parsedEnd = offerEndsAt ? Date.parse(offerEndsAt) : null;
      await saveCoinPack({
        id,
        inrPrice: priceNum,
        coins: Math.round(coinsNum),
        bonusCoins: Math.max(0, Math.round(Number(bonusCoins) || 0)),
        badge: badge.trim(),
        isComboVip,
        offerEndsAt: parsedEnd && !Number.isNaN(parsedEnd) ? parsedEnd : null,
        isActive: packActive,
      });
      toast(
        'success',
        editingPackId ? 'Coin pack updated' : 'Coin pack created',
        `Saved to /appConfig/coinPacks/${id}`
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
      toast('info', `₹${pack.inrPrice} pack ${!pack.isActive ? 'activated' : 'paused'}`);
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

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-100">
            Monetization, Economy &amp; 7-Level Referral Engine
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Configure HoneyBee coin conversion rates, host payout share, dynamic multi-level Hive
            referral commissions, and recharge packs in{' '}
            <span className="font-mono text-zinc-300">/appConfig/monetization</span> &amp;{' '}
            <span className="font-mono text-zinc-300">/appConfig/coinPacks</span>.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onOpenRawJson({
              title: 'Monetization Config (/appConfig/monetization)',
              path: 'appConfig/monetization',
              data: appConfig.monetization,
            })
          }
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#121216] px-3.5 py-2 text-xs font-medium text-zinc-300 hover:text-amber-400 transition-colors self-start sm:self-auto"
        >
          <Code2 className="h-3.5 w-3.5" />
          Raw Economy JSON
        </button>
      </div>

      {/* Live Formula Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-4">
          <p className="text-xs text-zinc-500">Conversion Rate</p>
          <p className="mt-1 font-mono text-lg font-bold text-amber-400 tabular-nums">
            ₹1 = {numericCoinsPerInr} Coins
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-400 tabular-nums">
            ₹100 = {formatNumber(numericCoinsPerInr * 100)} Coins
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-4">
          <p className="text-xs text-zinc-500">Host Payout vs Platform Margin</p>
          <p className="mt-1 font-mono text-lg font-bold text-emerald-400 tabular-nums">
            {numericHostPayout}% / {platformMargin}%
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-400 tabular-nums">
            1,000 coins = ₹{((1000 / numericCoinsPerInr) * (numericHostPayout / 100)).toFixed(0)} to
            Host
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-4">
          <p className="text-xs text-zinc-500">{levels.length}-Level Hive Commission</p>
          <p className="mt-1 font-mono text-lg font-bold text-zinc-100 tabular-nums">
            {levelSum}% Total Payout
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-zinc-400 truncate">
            {levels.map((l, i) => `L${i + 1}:${l || 0}%`).join(' · ')}
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-4">
          <p className="text-xs text-zinc-500">Active Coin Packs</p>
          <p className="mt-1 font-mono text-lg font-bold text-zinc-100 tabular-nums">
            {packs.filter((p) => p.isActive).length} / {packs.length}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            Min withdrawal ₹{minWithdrawalInr || 500} · Rolling {chatRetentionLimit || 10}-msg limit
          </p>
        </div>
      </div>

      {/* Economy & Referral Rates Form */}
      <form
        onSubmit={handleSaveEconomy}
        className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#121216] p-6"
      >
        <div className="flex items-center gap-2.5 border-b border-white/[0.06] pb-4">
          <TrendingUp className="h-4 w-4 text-amber-400" />
          <div>
            <h3 className="font-display text-base font-semibold text-zinc-100">
              Live Economy, Payout &amp; Retention Controls
            </h3>
            <p className="text-xs text-zinc-400">
              Updates apply immediately across HoneyBee Android clients listening to{' '}
              <span className="font-mono text-zinc-300">/appConfig/monetization</span>.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Coins per ₹1 (coinsPerInr)
            </label>
            <input
              type="number"
              min={1}
              value={coinsPerInr}
              onChange={(e) => setCoinsPerInr(e.target.value)}
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Per Chat Message Charge (perMessageCoinCharge)
            </label>
            <input
              type="number"
              min={0}
              value={perMessageCoinCharge}
              onChange={(e) => setPerMessageCoinCharge(e.target.value)}
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              AI Profile &amp; Host Voice Call Rate (voiceCallCoinsPerMin)
            </label>
            <input
              type="number"
              min={0}
              value={voiceCallCoinsPerMin}
              onChange={(e) => setVoiceCallCoinsPerMin(e.target.value)}
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Match Swipe &amp; Video Call Rate (videoCallCoinsPerMin)
            </label>
            <input
              type="number"
              min={0}
              value={videoCallCoinsPerMin}
              onChange={(e) => setVideoCallCoinsPerMin(e.target.value)}
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Host Payout Share % (hostPayoutPercent)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={hostPayoutPercent}
              onChange={(e) => setHostPayoutPercent(e.target.value)}
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              AI Avatar Offline Host Share % (aiAvatarHostSharePercent)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={aiAvatarHostSharePercent}
              onChange={(e) => setAiAvatarHostSharePercent(e.target.value)}
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Direct Host Referral Bonus ₹ (directHostReferralBonusInr)
            </label>
            <input
              type="number"
              min={0}
              value={directHostReferralBonusInr}
              onChange={(e) => setDirectHostReferralBonusInr(e.target.value)}
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Minimum Host Withdrawal ₹ (minWithdrawalInr)
            </label>
            <input
              type="number"
              min={1}
              value={minWithdrawalInr}
              onChange={(e) => setMinWithdrawalInr(e.target.value)}
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Rolling Chat &amp; Photo Auto-Delete Limit (chatRetentionLimit)
            </label>
            <input
              type="number"
              min={1}
              value={chatRetentionLimit}
              onChange={(e) => setChatRetentionLimit(e.target.value)}
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
            />
          </div>
        </div>

        {/* Dynamic 5 to 7+ Level Referral Team Commission Engine */}
        <div className="space-y-3.5 rounded-xl border border-white/[0.07] bg-[#09090B] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-zinc-200">
                Dynamic Multi-Level Hive Referral Commission Percentages (referralLevelPercents)
              </p>
              <p className="text-[11px] text-zinc-500">
                Supports 5 to 7+ levels (default: [20, 10, 5, 3, 2, 1, 0.5] = 41.5% total)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg border border-amber-500/30 bg-amber-500/12 px-2.5 py-1 font-mono text-xs font-semibold text-amber-300 tabular-nums">
                Total Payout: {levelSum}% across {levels.length} levels
              </span>
              <button
                type="button"
                onClick={handleResetSevenLevels}
                className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#121216] px-2.5 py-1 text-xs font-medium text-zinc-300 hover:text-amber-400"
              >
                <RotateCcw className="h-3 w-3" />
                7-Level Default
              </button>
              <button
                type="button"
                onClick={handleAddLevel}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-300 hover:bg-amber-500/25"
              >
                <Plus className="h-3 w-3" />
                Add Level
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {levels.map((val, idx) => (
              <div
                key={idx}
                className="rounded-lg border border-white/[0.06] bg-[#121216] p-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-medium text-zinc-400">
                    Level {idx + 1} (%)
                  </label>
                  {levels.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveLevel(idx)}
                      aria-label={`Remove Level ${idx + 1}`}
                      className="rounded p-0.5 text-zinc-500 hover:text-rose-400"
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
                  className="w-full rounded-lg border border-white/[0.08] bg-[#09090B] px-2.5 py-1.5 font-mono text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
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
            {savingEconomy ? 'Saving Economy...' : 'Save Economy & Referral Engine'}
          </button>
        </div>
      </form>

      {/* Coin Recharge Packs Manager (/appConfig/coinPacks) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        <form
          onSubmit={handleSavePack}
          className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#121216] p-6 xl:col-span-4"
        >
          <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
            <div className="flex items-center gap-2">
              <Package className="h-4 w-4 text-amber-400" />
              <h3 className="font-display text-base font-semibold text-zinc-100">
                {editingPackId ? 'Edit Coin Pack' : 'New Coin Pack'}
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Price (₹ INR)</label>
              <input
                type="number"
                required
                min={1}
                value={inrPrice}
                onChange={(e) => {
                  const v = e.target.value;
                  setInrPrice(v);
                  if (!editingPackId && !coins && Number(v) > 0) {
                    setCoins(String(Math.round(Number(v) * numericCoinsPerInr)));
                  }
                }}
                placeholder="e.g. 99"
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Base Coins</label>
              <input
                type="number"
                required
                min={1}
                value={coins}
                onChange={(e) => setCoins(e.target.value)}
                placeholder="e.g. 990"
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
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
                placeholder="e.g. 150"
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Badge Label</label>
              <input
                type="text"
                maxLength={28}
                value={badge}
                onChange={(e) => setBadge(e.target.value)}
                placeholder="Best Value / Popular"
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Limited Offer Ends At (optional)
            </label>
            <input
              type="datetime-local"
              value={offerEndsAt}
              onChange={(e) => setOfferEndsAt(e.target.value)}
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 cursor-pointer">
              <span className="text-xs font-medium text-zinc-300">Combo VIP</span>
              <input
                type="checkbox"
                checked={isComboVip}
                onChange={(e) => setIsComboVip(e.target.checked)}
                className="h-4 w-4 rounded accent-amber-500"
              />
            </label>
            <label className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 cursor-pointer">
              <span className="text-xs font-medium text-zinc-300">Active</span>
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
            {savingPack ? 'Saving...' : editingPackId ? 'Update Coin Pack' : 'Create Coin Pack'}
          </button>
        </form>

        <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216] xl:col-span-8">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
            <div className="flex items-center gap-2">
              <Coins className="h-4 w-4 text-amber-400" />
              <h3 className="font-display text-sm font-semibold text-zinc-100">
                Coin Recharge Packs (/appConfig/coinPacks)
              </h3>
            </div>
            <button
              type="button"
              onClick={() =>
                onOpenRawJson({
                  title: 'Coin Packs (/appConfig/coinPacks)',
                  path: 'appConfig/coinPacks',
                  data: appConfig.raw.coinPacks ?? {},
                })
              }
              className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-amber-400"
            >
              <Code2 className="h-3.5 w-3.5" />
              JSON
            </button>
          </div>

          {packs.length === 0 ? (
            <div className="px-6 py-16 text-center text-sm text-zinc-500">
              No coin recharge packs configured in <span className="font-mono">/appConfig/coinPacks</span> yet. Use the form on the left to add your first live pack.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-white/[0.08] text-xs font-medium text-zinc-500">
                    <th className="px-5 py-3">Price</th>
                    <th className="px-4 py-3">Coins + Bonus</th>
                    <th className="px-4 py-3">Tags &amp; Offer</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-sm">
                  {packs.map((pack) => (
                    <tr key={pack.id} className="hover:bg-white/[0.02]">
                      <td className="px-5 py-3.5 font-mono font-semibold text-zinc-100 tabular-nums">
                        ₹{formatNumber(pack.inrPrice)}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs tabular-nums">
                        <span className="font-semibold text-amber-400">
                          {formatNumber(pack.coins)}
                        </span>
                        {pack.bonusCoins > 0 && (
                          <span className="ml-1.5 text-emerald-400">
                            +{formatNumber(pack.bonusCoins)} bonus
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {pack.badge && (
                            <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                              {pack.badge}
                            </span>
                          )}
                          {pack.isComboVip && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-purple-500/15 px-2 py-0.5 text-[11px] font-medium text-purple-300">
                              <Crown className="h-3 w-3" />
                              Combo VIP
                            </span>
                          )}
                          {!pack.badge && !pack.isComboVip && (
                            <span className="text-zinc-500">Standard</span>
                          )}
                        </div>
                        {pack.offerEndsAt && (
                          <p className="font-mono text-[11px] text-zinc-500">
                            Ends {formatTimestamp(pack.offerEndsAt)}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => void handleTogglePackActive(pack)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                            pack.isActive
                              ? 'bg-emerald-500/12 text-emerald-400'
                              : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          {pack.isActive ? 'Active' : 'Paused'}
                        </button>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleEditPack(pack)}
                            aria-label="Edit coin pack"
                            className="rounded-lg border border-white/[0.08] bg-zinc-900 p-1.5 text-zinc-400 hover:text-amber-400"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePack(pack)}
                            aria-label="Delete coin pack"
                            className="rounded-lg border border-white/[0.08] bg-zinc-900 p-1.5 text-zinc-400 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <ConfirmModal
        open={Boolean(confirmDeletePack)}
        title={`Delete ₹${confirmDeletePack?.inrPrice ?? ''} coin pack?`}
        description="This removes the pack immediately from /appConfig/coinPacks in Firebase."
        confirmLabel="Delete Pack"
        tone="danger"
        busy={deletingPack}
        onConfirm={() => void handleDeletePack()}
        onCancel={() => setConfirmDeletePack(null)}
      />
    </div>
  );
}
