import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  ExternalLink,
  Image as ImageIcon,
  MessageSquare,
  Plus,
  Save,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import { uploadImageToCloudinary } from '../../services/cloudinary';
import type { PromoBanner } from '../../types/honybee';
import { formatRelativeTime, isSafeHttpUrl } from '../../utils/adapters';
import { ConfirmModal } from '../ui/ConfirmModal';

interface MediaBannersModuleProps {
  onPreviewImage: (img: { url: string; caption?: string }) => void;
  onJumpToUser: (uid: string) => void;
  onJumpToChat: (chatId: string) => void;
}

export function MediaBannersModule({
  onPreviewImage,
  onJumpToUser,
  onJumpToChat,
}: MediaBannersModuleProps) {
  const { appConfig, mediaItems, userMap, saveBanners } = useFirebaseData();
  const { toast } = useToast();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerActionUrl, setBannerActionUrl] = useState('');
  const [bannerImageUrl, setBannerImageUrl] = useState('');
  const [bannerActive, setBannerActive] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [bannerToDelete, setBannerToDelete] = useState<PromoBanner | null>(null);
  const [mediaFilter, setMediaFilter] = useState<'all' | 'avatar' | 'chat'>('all');

  const banners = appConfig.banners;

  const filteredMedia = useMemo(() => {
    if (mediaFilter === 'all') return mediaItems;
    return mediaItems.filter((item) => item.source === mediaFilter);
  }, [mediaItems, mediaFilter]);

  const resetBannerForm = () => {
    setEditingBannerId(null);
    setBannerTitle('');
    setBannerActionUrl('');
    setBannerImageUrl('');
    setBannerActive(true);
  };

  const handleEditBanner = (banner: PromoBanner) => {
    setEditingBannerId(banner.id);
    setBannerTitle(banner.title);
    setBannerActionUrl(banner.actionUrl || '');
    setBannerImageUrl(banner.imageUrl);
    setBannerActive(banner.isActive);
  };

  const handleUploadBannerImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadImageToCloudinary(file);
      setBannerImageUrl(res.secureUrl);
      toast('success', 'Banner image uploaded', 'Ready to publish to /appConfig/ads & /appConfig/banners.');
    } catch (err) {
      toast('error', 'Upload failed', err instanceof Error ? err.message : undefined);
    } finally {
      setUploading(false);
    }
  };

  const handleAddBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerImageUrl) {
      toast('error', 'Upload a banner image first');
      return;
    }
    const action = bannerActionUrl.trim();
    if (action && !isSafeHttpUrl(action)) {
      toast('error', 'Target Link URL must start with https:// or http://');
      return;
    }

    setSaving(true);
    try {
      if (editingBannerId) {
        const updated = banners.map((b) =>
          b.id === editingBannerId
            ? {
                ...b,
                title: bannerTitle.trim() || b.title,
                imageUrl: bannerImageUrl,
                actionUrl: action,
                targetLink: action,
                isActive: bannerActive,
              }
            : b
        );
        await saveBanners(updated);
        toast('success', 'Promo Ad Banner updated', 'Synced to /appConfig/ads & /appConfig/banners.');
      } else {
        const nextBanner: PromoBanner = {
          id: `banner_${Date.now()}`,
          title: bannerTitle.trim() || `Promo Banner ${banners.length + 1}`,
          imageUrl: bannerImageUrl,
          actionUrl: action,
          targetLink: action,
          isActive: bannerActive,
          order: banners.length,
          createdAt: Date.now(),
        };
        await saveBanners([...banners, nextBanner]);
        toast('success', 'Promo Ad Banner published', 'Synced to /appConfig/ads & /appConfig/banners.');
      }
      resetBannerForm();
    } catch (err) {
      toast('error', 'Failed to save banner', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleBanner = async (id: string) => {
    const next = banners.map((b) => (b.id === id ? { ...b, isActive: !b.isActive } : b));
    try {
      await saveBanners(next);
      toast('success', 'Banner status updated');
    } catch (err) {
      toast('error', 'Update failed', err instanceof Error ? err.message : undefined);
    }
  };

  const handleMoveBanner = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= banners.length) return;
    const copy = [...banners];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    try {
      await saveBanners(copy);
      toast('info', 'Banner order updated');
    } catch (err) {
      toast('error', 'Reorder failed', err instanceof Error ? err.message : undefined);
    }
  };

  const handleDeleteBanner = async () => {
    if (!bannerToDelete) return;
    setSaving(true);
    try {
      await saveBanners(banners.filter((b) => b.id !== bannerToDelete.id));
      if (editingBannerId === bannerToDelete.id) resetBannerForm();
      toast('success', 'Banner removed');
      setBannerToDelete(null);
    } catch (err) {
      toast('error', 'Delete failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-100">
          In-App Promo Ads &amp; Cloudinary Media
        </h2>
        <p className="mt-1 text-sm text-zinc-400">
          Manage promotional ad banners synced live with{' '}
          <span className="font-mono text-zinc-300">/appConfig/ads</span> &amp;{' '}
          <span className="font-mono text-zinc-300">/appConfig/banners</span> and inspect all
          Cloudinary imagery across user avatars and chat uploads.
        </p>
      </div>

      {/* Section 1: Banner Manager */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121216] p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-zinc-100">
              {editingBannerId ? 'Edit In-App Promo Ad Banner' : 'In-App Promo Ads & Banners Manager'}
            </h3>
            <p className="mt-0.5 text-xs text-zinc-500">
              Upload banners via Cloudinary (`dxeuzdwkz` / `Chating`) and control Title, Target Link, and Active status.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {editingBannerId && (
              <button
                type="button"
                onClick={resetBannerForm}
                className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-zinc-900 px-2.5 py-1 text-xs text-zinc-400 hover:text-zinc-100"
              >
                <X className="h-3.5 w-3.5" />
                Cancel Edit
              </button>
            )}
            <span className="font-mono text-xs text-zinc-500 tabular-nums">
              {banners.length} ads
            </span>
          </div>
        </div>

        <form onSubmit={handleAddBanner} className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleUploadBannerImage}
              className="hidden"
            />
            {bannerImageUrl ? (
              <div className="relative overflow-hidden rounded-xl border border-white/[0.1] bg-[#09090B]">
                <img
                  src={bannerImageUrl}
                  alt="Uploaded banner preview"
                  referrerPolicy="no-referrer"
                  className="h-32 w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute bottom-2 right-2 rounded-lg bg-black/80 px-2.5 py-1 text-xs font-medium text-zinc-100 hover:bg-black"
                >
                  Replace
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="flex h-32 w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/[0.15] bg-[#09090B] text-zinc-400 hover:border-amber-500/50 hover:text-amber-300 transition-colors"
              >
                <Upload className="h-5 w-5" />
                <span className="text-xs font-medium">
                  {uploading ? 'Uploading to Cloudinary...' : 'Upload Banner Image (16:9)'}
                </span>
              </button>
            )}
          </div>

          <div className="lg:col-span-8 flex flex-col justify-between gap-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Ad / Banner Title</label>
                <input
                  type="text"
                  value={bannerTitle}
                  onChange={(e) => setBannerTitle(e.target.value)}
                  placeholder="e.g. Weekend Coin Bonus Offer"
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Target Link URL (optional)</label>
                <input
                  type="url"
                  value={bannerActionUrl}
                  onChange={(e) => setBannerActionUrl(e.target.value)}
                  placeholder="https://honeybee.app/promo"
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bannerActive}
                  onChange={(e) => setBannerActive(e.target.checked)}
                  className="h-4 w-4 rounded accent-amber-500"
                />
                Active in App
              </label>
              <button
                type="submit"
                disabled={saving || uploading || !bannerImageUrl}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
              >
                {editingBannerId ? <Save className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                {saving ? 'Saving...' : editingBannerId ? 'Update Ad Banner' : 'Publish Ad Banner'}
              </button>
            </div>
          </div>
        </form>

        {/* Existing Banners List */}
        {banners.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/[0.08] py-10 text-center text-xs text-zinc-500">
            No promotional banners saved under /appConfig/ads or /appConfig/banners yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {banners.map((banner, idx) => (
              <div
                key={banner.id}
                className="flex flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#09090B]"
              >
                <button
                  type="button"
                  onClick={() =>
                    onPreviewImage({ url: banner.imageUrl, caption: banner.title })
                  }
                  className="relative h-40 w-full overflow-hidden bg-zinc-950"
                >
                  <img
                    src={banner.imageUrl}
                    alt={banner.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </button>
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-100">{banner.title}</p>
                    <p className="mt-0.5 truncate text-xs text-zinc-500">
                      <span className={banner.isActive ? 'text-emerald-400' : 'text-zinc-500'}>
                        {banner.isActive ? 'Active' : 'Paused'}
                      </span>
                      {banner.actionUrl && isSafeHttpUrl(banner.actionUrl) && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <a
                            href={banner.actionUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-amber-400 hover:underline"
                          >
                            Link
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => void handleMoveBanner(idx, -1)}
                      aria-label="Move banner up"
                      className="rounded-lg border border-white/[0.08] bg-zinc-900 p-1.5 text-zinc-400 hover:text-zinc-100 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === banners.length - 1}
                      onClick={() => void handleMoveBanner(idx, 1)}
                      aria-label="Move banner down"
                      className="rounded-lg border border-white/[0.08] bg-zinc-900 p-1.5 text-zinc-400 hover:text-zinc-100 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEditBanner(banner)}
                      aria-label={`Edit banner ${banner.title}`}
                      className="rounded-lg border border-white/[0.08] bg-zinc-900 p-1.5 text-zinc-400 hover:text-amber-300"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleBanner(banner.id)}
                      className="rounded-lg border border-white/[0.08] bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:text-amber-300"
                    >
                      {banner.isActive ? 'Pause' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setBannerToDelete(banner)}
                      aria-label={`Delete banner ${banner.title}`}
                      className="rounded-lg border border-rose-500/25 bg-rose-500/10 p-1.5 text-rose-400 hover:bg-rose-500/20"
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

      {/* Section 2: App Media Explorer */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-zinc-100">
              App Media Explorer
            </h3>
            <p className="mt-0.5 text-xs text-zinc-500">
              All live image URLs discovered in /users avatars and /chats attachments.
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#121216] p-1">
            {(
              [
                { key: 'all', label: 'All Media', count: mediaItems.length },
                {
                  key: 'avatar',
                  label: 'User Avatars',
                  count: mediaItems.filter((m) => m.source === 'avatar').length,
                },
                {
                  key: 'chat',
                  label: 'Chat Photos',
                  count: mediaItems.filter((m) => m.source === 'chat').length,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setMediaFilter(tab.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  mediaFilter === tab.key
                    ? 'bg-amber-500 text-zinc-950 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>
        </div>

        {filteredMedia.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-[#121216] px-6 py-16 text-center">
            <ImageIcon className="h-8 w-8 text-zinc-600" />
            <p className="mt-3 text-sm font-medium text-zinc-200">No media URLs found</p>
            <p className="mt-1 text-xs text-zinc-500">
              Profile avatars and shared chat images will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {filteredMedia.map((item) => {
              const owner = userMap.get(item.ownerUid);
              return (
                <article
                  key={item.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]"
                >
                  <button
                    type="button"
                    onClick={() =>
                      onPreviewImage({
                        url: item.url,
                        caption: `${item.source === 'avatar' ? 'Avatar' : 'Chat Photo'} · ${owner?.name || item.label}`,
                      })
                    }
                    className="aspect-square w-full overflow-hidden bg-zinc-950"
                  >
                    <img
                      src={item.url}
                      alt={item.label}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-200 hover:scale-[1.03]"
                    />
                  </button>
                  <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-zinc-200">
                        {owner?.name || item.label}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        {item.source === 'avatar' ? 'Avatar' : 'Chat'} ·{' '}
                        {formatRelativeTime(item.timestamp)}
                      </p>
                    </div>
                    {item.source === 'avatar' ? (
                      <button
                        type="button"
                        onClick={() => onJumpToUser(item.ownerUid)}
                        title="Open user in Users module"
                        className="rounded-lg border border-white/[0.08] bg-zinc-900 p-1.5 text-zinc-400 hover:text-amber-400 shrink-0"
                      >
                        <User className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      item.chatId && (
                        <button
                          type="button"
                          onClick={() => onJumpToChat(item.chatId!)}
                          title="Moderate in Chats module"
                          className="rounded-lg border border-white/[0.08] bg-zinc-900 p-1.5 text-zinc-400 hover:text-amber-400 shrink-0"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                        </button>
                      )
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmModal
        open={Boolean(bannerToDelete)}
        title="Delete Promotional Banner?"
        description={
          bannerToDelete
            ? `Remove "${bannerToDelete.title}" from /appConfig/banners?`
            : ''
        }
        confirmLabel="Delete Banner"
        tone="danger"
        busy={saving}
        onConfirm={() => void handleDeleteBanner()}
        onCancel={() => setBannerToDelete(null)}
      />
    </div>
  );
}
