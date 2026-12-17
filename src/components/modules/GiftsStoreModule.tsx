import React, { useRef, useState } from 'react';
import {
  Edit3,
  Gift,
  Plus,
  Save,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import { uploadImageToCloudinary } from '../../services/cloudinary';
import type {
  ChatGift,
  RawJsonTarget,
  StoreItem,
  StoreItemRole,
  StoreItemType,
} from '../../types/honybee';
import { formatNumber } from '../../utils/adapters';
import { toSafeErrorMessage } from '../../utils/apiError';
import { ConfirmModal } from '../ui/ConfirmModal';

interface GiftsStoreModuleProps {
  onOpenRawJson: (target: RawJsonTarget) => void;
  onPreviewImage: (img: { url: string; caption?: string }) => void;
}

const STORE_TYPE_LABELS: Record<StoreItemType, string> = {
  frame: 'Profile Frame',
  ride: 'Entry Ride',
  bubble: 'Chat Bubble',
  green_tick: 'Verified Green Tick',
  boost: 'Top Ranking Boost',
};

const ROLE_LABELS: Record<StoreItemRole, string> = {
  user: 'Users Only',
  host: 'Hosts Only',
  both: 'Users & Hosts',
};

function slugify(input: string, prefix: string): string {
  const s = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return s || `${prefix}_${Date.now().toString(36)}`;
}

export function GiftsStoreModule({ onPreviewImage }: GiftsStoreModuleProps) {
  const {
    appConfig,
    seedStarterGifts,
    saveChatGift,
    deleteChatGift,
    saveStoreItem,
    deleteStoreItem,
  } = useFirebaseData();
  const { toast } = useToast();

  const [subTab, setSubTab] = useState<'gifts' | 'store'>('gifts');

  // Chat Gift form state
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
  const [confirmDeleteGift, setConfirmDeleteGift] = useState<ChatGift | null>(null);

  // Store Item form state
  const storeFileRef = useRef<HTMLInputElement | null>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemType, setItemType] = useState<StoreItemType>('frame');
  const [itemPrice, setItemPrice] = useState('200');
  const [itemDays, setItemDays] = useState('7');
  const [itemImageUrl, setItemImageUrl] = useState('');
  const [itemRole, setItemRole] = useState<StoreItemRole>('both');
  const [itemActive, setItemActive] = useState(true);
  const [uploadingItemImg, setUploadingItemImg] = useState(false);
  const [savingItem, setSavingItem] = useState(false);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<StoreItem | null>(null);

  const [deleting, setDeleting] = useState(false);

  const gifts = appConfig.gifts;
  const storeItems = appConfig.storeItems;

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

  const handleUploadGiftImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingGiftImg(true);
    try {
      const res = await uploadImageToCloudinary(file);
      setGiftImageUrl(res.secureUrl);
      toast('success', 'Gift image uploaded');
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
      const id = editingGiftId || slugify(giftName, 'gift');
      await saveChatGift({
        id,
        name: giftName.trim(),
        emoji: giftEmoji.trim() || '🎁',
        imageUrl: giftImageUrl.trim(),
        coinPrice: Math.max(1, Math.round(Number(giftPrice) || 10)),
        hostSharePercent: Math.min(100, Math.max(0, Number(giftHostShare) || 50)),
        isActive: giftActive,
      });
      toast('success', editingGiftId ? 'Gift updated' : 'Gift added');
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
      toast('success', '6 starter gifts seeded', 'Rose, Heart, Coffee, Teddy, Ring, Crown');
    } catch (err) {
      toast('error', 'Failed to seed gifts', toSafeErrorMessage(err));
    } finally {
      setSeedingGifts(false);
    }
  };

  const resetStoreForm = () => {
    setEditingItemId(null);
    setItemName('');
    setItemType('frame');
    setItemPrice('200');
    setItemDays('7');
    setItemImageUrl('');
    setItemRole('both');
    setItemActive(true);
  };

  const handleEditStoreItem = (item: StoreItem) => {
    setEditingItemId(item.id);
    setItemName(item.name);
    setItemType(item.type);
    setItemPrice(String(item.coinPrice));
    setItemDays(String(item.durationDays));
    setItemImageUrl(item.imageUrl);
    setItemRole(item.forRole);
    setItemActive(item.isActive);
  };

  const handleUploadStoreImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingItemImg(true);
    try {
      const res = await uploadImageToCloudinary(file);
      setItemImageUrl(res.secureUrl);
      toast('success', 'Store asset uploaded');
    } catch (err) {
      toast('error', 'Upload failed', toSafeErrorMessage(err));
    } finally {
      setUploadingItemImg(false);
    }
  };

  const handleSaveStoreItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) {
      toast('error', 'Accessory name is required');
      return;
    }
    setSavingItem(true);
    try {
      const id = editingItemId || slugify(itemName, 'item');
      await saveStoreItem({
        id,
        name: itemName.trim(),
        type: itemType,
        coinPrice: Math.max(1, Math.round(Number(itemPrice) || 100)),
        durationDays: Math.max(1, Math.round(Number(itemDays) || 7)),
        imageUrl: itemImageUrl.trim(),
        forRole: itemRole,
        isActive: itemActive,
      });
      toast('success', editingItemId ? 'Store item updated' : 'Store item created');
      resetStoreForm();
    } catch (err) {
      toast('error', 'Failed to save store item', toSafeErrorMessage(err));
    } finally {
      setSavingItem(false);
    }
  };

  const handleDeleteConfirmed = async () => {
    setDeleting(true);
    try {
      if (confirmDeleteGift) {
        await deleteChatGift(confirmDeleteGift.id);
        if (editingGiftId === confirmDeleteGift.id) resetGiftForm();
        toast('success', 'Gift removed');
        setConfirmDeleteGift(null);
      } else if (confirmDeleteItem) {
        await deleteStoreItem(confirmDeleteItem.id);
        if (editingItemId === confirmDeleteItem.id) resetStoreForm();
        toast('success', 'Store item removed');
        setConfirmDeleteItem(null);
      }
    } catch (err) {
      toast('error', 'Delete failed', toSafeErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-100">
            Virtual Gifts &amp; Profile Store Items
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Create and edit virtual gifts that users send in chat, plus profile frames, entry
            effects, and VIP badges sold in the store. Changes appear immediately in the app.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#121216] p-1">
            <button
              type="button"
              onClick={() => setSubTab('gifts')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                subTab === 'gifts'
                  ? 'bg-amber-500 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Gift className="h-3.5 w-3.5" />
              Chat Gifts ({gifts.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('store')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                subTab === 'store'
                  ? 'bg-amber-500 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              Virtual Store ({storeItems.length})
            </button>
          </div>
        </div>
      </div>

      {/* SUB-TAB 1: CHAT GIFTS */}
      {subTab === 'gifts' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
          <form
            onSubmit={handleSaveGift}
            className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#121216] p-6 xl:col-span-4"
          >
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
              <h3 className="font-display text-base font-semibold text-zinc-100">
                {editingGiftId ? 'Edit Chat Gift' : 'Add Chat Gift'}
              </h3>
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
                  value={giftEmoji}
                  onChange={(e) => setGiftEmoji(e.target.value)}
                  maxLength={8}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2.5 text-center text-base text-zinc-100 focus:border-amber-500/60 focus:outline-none"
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
                  placeholder="e.g. Rose, Diamond Ring"
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 items-end">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Coin Price
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={giftPrice}
                  onChange={(e) => setGiftPrice(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2.5 text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Host Share %
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  max={100}
                  value={giftHostShare}
                  onChange={(e) => setGiftHostShare(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2.5 text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
                />
              </div>
              <label className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2.5 cursor-pointer">
                <span className="text-xs font-medium text-zinc-300">Active</span>
                <input
                  type="checkbox"
                  checked={giftActive}
                  onChange={(e) => setGiftActive(e.target.checked)}
                  className="h-4 w-4 rounded accent-amber-500"
                />
              </label>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Custom Gift Icon (optional image)
              </label>
              <input
                ref={giftFileRef}
                type="file"
                accept="image/*"
                onChange={handleUploadGiftImage}
                className="hidden"
              />
              {giftImageUrl ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#09090B] p-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={giftImageUrl}
                      alt="Gift asset"
                      referrerPolicy="no-referrer"
                      className="h-10 w-10 rounded-lg object-cover shrink-0"
                    />
                    <span className="truncate font-mono text-[11px] text-zinc-400">
                      {giftImageUrl}
                    </span>
                  </div>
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
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-white/[0.14] bg-[#09090B] px-3.5 py-2.5 text-xs font-medium text-zinc-300 hover:border-amber-500/50 hover:text-amber-300"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingGiftImg ? 'Uploading...' : 'Upload Gift Image'}
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={savingGift || uploadingGiftImg}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
            >
              {editingGiftId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {savingGift ? 'Saving...' : editingGiftId ? 'Update Gift' : 'Add Gift'}
            </button>
          </form>

          <section className="rounded-2xl border border-white/[0.08] bg-[#121216] p-5 xl:col-span-8 space-y-4">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
              <h3 className="font-display text-sm font-semibold text-zinc-100">
                Live Chat Gifts Catalog
              </h3>
              {gifts.length === 0 && (
                <button
                  type="button"
                  disabled={seedingGifts}
                  onClick={() => void handleSeedGifts()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Seed 6 Starter Gifts
                </button>
              )}
            </div>

            {gifts.length === 0 ? (
              <div className="py-12 text-center text-sm text-zinc-500">
                No chat gifts created yet.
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
                            onClick={() => onPreviewImage({ url: g.imageUrl, caption: g.name })}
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
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void saveChatGift({ ...g, isActive: !g.isActive })}
                        className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                          g.isActive
                            ? 'bg-emerald-500/12 text-emerald-400'
                            : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {g.isActive ? 'Active' : 'Off'}
                      </button>
                    </div>

                    <div className="flex items-center justify-between border-t border-white/[0.06] pt-2.5">
                      <span className="font-mono text-[11px] text-zinc-500 truncate">{g.id}</span>
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEditGift(g)}
                          aria-label={`Edit ${g.name}`}
                          className="rounded-lg border border-white/[0.08] bg-[#121216] p-1.5 text-zinc-400 hover:text-amber-400"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteGift(g)}
                          aria-label={`Delete ${g.name}`}
                          className="rounded-lg border border-white/[0.08] bg-[#121216] p-1.5 text-zinc-400 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB 2: VIRTUAL STORE ACCESSORIES */}
      {subTab === 'store' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
          <form
            onSubmit={handleSaveStoreItem}
            className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#121216] p-6 xl:col-span-4"
          >
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
              <h3 className="font-display text-base font-semibold text-zinc-100">
                {editingItemId ? 'Edit Store Accessory' : 'Add Store Accessory'}
              </h3>
              {editingItemId && (
                <button
                  type="button"
                  onClick={resetStoreForm}
                  className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-100"
                >
                  <X className="h-3.5 w-3.5" />
                  Cancel
                </button>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Item Name</label>
              <input
                type="text"
                required
                maxLength={60}
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="e.g. Royal Gold Frame, Verified Green Tick"
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">Type</label>
                <select
                  value={itemType}
                  onChange={(e) => setItemType(e.target.value as StoreItemType)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2.5 text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none"
                >
                  <option value="frame">Profile Frame</option>
                  <option value="ride">Entry Ride</option>
                  <option value="bubble">Chat Bubble</option>
                  <option value="green_tick">Verified Green Tick</option>
                  <option value="boost">Top Ranking Boost</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">For Role</label>
                <select
                  value={itemRole}
                  onChange={(e) => setItemRole(e.target.value as StoreItemRole)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2.5 text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none"
                >
                  <option value="both">Both (User &amp; Host)</option>
                  <option value="user">User Only</option>
                  <option value="host">Host Only</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">Coin Price</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={itemPrice}
                  onChange={(e) => setItemPrice(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Duration (Days)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={itemDays}
                  onChange={(e) => setItemDays(e.target.value)}
                  placeholder="7 or 30"
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Asset Image
              </label>
              <input
                ref={storeFileRef}
                type="file"
                accept="image/*"
                onChange={handleUploadStoreImage}
                className="hidden"
              />
              {itemImageUrl ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#09090B] p-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={itemImageUrl}
                      alt="Store asset"
                      referrerPolicy="no-referrer"
                      className="h-10 w-10 rounded-lg object-cover shrink-0"
                    />
                    <span className="truncate font-mono text-[11px] text-zinc-400">
                      {itemImageUrl}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setItemImageUrl('')}
                    className="p-1 text-zinc-400 hover:text-rose-400"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={uploadingItemImg}
                  onClick={() => storeFileRef.current?.click()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-white/[0.14] bg-[#09090B] px-3.5 py-2.5 text-xs font-medium text-zinc-300 hover:border-amber-500/50 hover:text-amber-300"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingItemImg ? 'Uploading...' : 'Upload Store Image'}
                </button>
              )}
            </div>

            <label className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 cursor-pointer">
              <span className="text-xs font-medium text-zinc-300">Visible in Store</span>
              <input
                type="checkbox"
                checked={itemActive}
                onChange={(e) => setItemActive(e.target.checked)}
                className="h-4 w-4 rounded accent-amber-500"
              />
            </label>

            <button
              type="submit"
              disabled={savingItem || uploadingItemImg}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
            >
              {editingItemId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {savingItem ? 'Saving...' : editingItemId ? 'Update Accessory' : 'Add Accessory'}
            </button>
          </form>

          <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216] xl:col-span-8">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
              <h3 className="font-display text-sm font-semibold text-zinc-100">
                Virtual Store Accessories
              </h3>
              <span className="font-mono text-xs text-zinc-500 tabular-nums">
                {storeItems.length} items
              </span>
            </div>

            {storeItems.length === 0 ? (
              <div className="px-6 py-16 text-center text-sm text-zinc-500">
                No store accessories configured yet. Add Profile Frames, Entry Rides, Chat Bubbles,
                Verified Green Tick, or Ranking Boosts using the form.
              </div>
            ) : (
              <>
                {/* Mobile Stacked Cards (< 768px) */}
                <div className="divide-y divide-white/[0.06] md:hidden">
                  {storeItems.map((item) => (
                    <div key={item.id} className="space-y-3 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {item.imageUrl ? (
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              referrerPolicy="no-referrer"
                              onClick={() =>
                                onPreviewImage({ url: item.imageUrl, caption: item.name })
                              }
                              className="h-11 w-11 rounded-xl object-cover cursor-pointer border border-white/[0.08]"
                            />
                          ) : (
                            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.08] bg-[#09090B] text-amber-400">
                              <ShoppingBag className="h-4 w-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-zinc-100">{item.name}</p>
                            <p className="text-xs text-zinc-400">
                              {STORE_TYPE_LABELS[item.type]} · {ROLE_LABELS[item.forRole]}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void saveStoreItem({ ...item, isActive: !item.isActive })}
                          className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                            item.isActive
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          {item.isActive ? 'Active' : 'Hidden'}
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="font-mono text-xs font-semibold text-amber-400 tabular-nums">
                          {formatNumber(item.coinPrice)} coins · {item.durationDays}d
                        </span>
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleEditStoreItem(item)}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-1.5 text-xs font-medium text-zinc-200"
                          >
                            <Edit3 className="h-3.5 w-3.5 text-amber-400" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteItem(item)}
                            aria-label={`Delete ${item.name}`}
                            className="flex h-10 w-10 items-center justify-center rounded-xl border border-rose-500/25 bg-rose-500/10 text-rose-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table (>= 768px) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-white/[0.08] text-xs font-medium text-zinc-400">
                        <th className="px-5 py-3">Item</th>
                        <th className="px-4 py-3">Category &amp; Role</th>
                        <th className="px-4 py-3">Price / Duration</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-5 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06] text-sm">
                      {storeItems.map((item) => (
                        <tr key={item.id} className="hover:bg-white/[0.02]">
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3">
                              {item.imageUrl ? (
                                <img
                                  src={item.imageUrl}
                                  alt={item.name}
                                  referrerPolicy="no-referrer"
                                  onClick={() =>
                                    onPreviewImage({ url: item.imageUrl, caption: item.name })
                                  }
                                  className="h-10 w-10 rounded-lg object-cover cursor-pointer border border-white/[0.08]"
                                />
                              ) : (
                                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/[0.08] bg-[#09090B] text-amber-400">
                                  <ShoppingBag className="h-4 w-4" />
                                </div>
                              )}
                              <p className="font-medium text-zinc-100">{item.name}</p>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-xs">
                            <p className="font-medium text-zinc-200">{STORE_TYPE_LABELS[item.type]}</p>
                            <p className="text-zinc-500">{ROLE_LABELS[item.forRole]}</p>
                          </td>
                          <td className="px-4 py-3.5 font-mono text-xs tabular-nums">
                            <span className="font-semibold text-amber-400">
                              {formatNumber(item.coinPrice)} coins
                            </span>
                            <span className="text-zinc-500"> · {item.durationDays}d</span>
                          </td>
                          <td className="px-4 py-3.5">
                            <button
                              type="button"
                              onClick={() => void saveStoreItem({ ...item, isActive: !item.isActive })}
                              className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                                item.isActive
                                  ? 'bg-emerald-500/12 text-emerald-400'
                                  : 'bg-zinc-800 text-zinc-400'
                              }`}
                            >
                              {item.isActive ? 'Active' : 'Hidden'}
                            </button>
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleEditStoreItem(item)}
                                aria-label={`Edit ${item.name}`}
                                className="rounded-lg border border-white/[0.08] bg-zinc-900 p-1.5 text-zinc-400 hover:text-amber-400"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteItem(item)}
                                aria-label={`Delete ${item.name}`}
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
              </>
            )}
          </section>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmDeleteGift || confirmDeleteItem)}
        title={`Delete "${confirmDeleteGift?.name || confirmDeleteItem?.name}"?`}
        description="This immediately removes the item from the app."
        confirmLabel="Delete"
        tone="danger"
        busy={deleting}
        onConfirm={() => void handleDeleteConfirmed()}
        onCancel={() => {
          setConfirmDeleteGift(null);
          setConfirmDeleteItem(null);
        }}
      />
    </div>
  );
}
