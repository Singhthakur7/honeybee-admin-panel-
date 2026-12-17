import React, { useMemo, useRef, useState } from 'react';
import {
  BellRing,
  Edit3,
  FileText,
  Image as ImageIcon,
  Lock,
  Megaphone,
  MessageSquare,
  Mic,
  Plus,
  Radio,
  Search,
  Send,
  Trash2,
  Unlock,
  Upload,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import { uploadImageToCloudinary, uploadRawAssetToCloudinary } from '../../services/cloudinary';
import { sendOneSignalPush } from '../../services/onesignal';
import type {
  BroadcastMediaType,
  CommunityItem,
  CommunityPostItem,
  InAppBroadcastAlert,
} from '../../types/honybee';
import { formatTimestamp } from '../../utils/adapters';
import { toSafeErrorMessage } from '../../utils/apiError';
import { ConfirmModal } from '../ui/ConfirmModal';
import { UserAvatar } from '../ui/UserAvatar';

interface CommunitiesModuleProps {
  onInspectUser?: (uid: string) => void;
}

type CommunitiesTab = 'communities' | 'broadcast' | 'moderation';
type CommunityFilter = 'all' | 'broadcastOnly' | 'interactive';

const BROADCAST_TYPE_LABELS: Record<BroadcastMediaType, string> = {
  text: 'Text Alert',
  photo: 'Photo Post',
  voice: 'Voice Note',
  pdf: 'PDF Document',
  live_meeting_alert: 'Live Meeting Alert',
};

export function CommunitiesModule({ onInspectUser }: CommunitiesModuleProps) {
  const { token } = useAuth();
  const {
    users,
    userMap,
    communities,
    communityPosts,
    inAppBroadcasts,
    liveMeetings,
    saveCommunity,
    deleteCommunity,
    deleteCommunityPost,
    sendInAppBroadcast,
    deleteInAppBroadcast,
  } = useFirebaseData();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<CommunitiesTab>('communities');
  const [searchQuery, setSearchQuery] = useState('');
  const [communityFilter, setCommunityFilter] = useState<CommunityFilter>('all');
  const [selectedCommunityId, setSelectedCommunityId] = useState<string>('all');

  // Create / Edit Community form state
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('General');
  const [ownerUid, setOwnerUid] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [memberCount, setMemberCount] = useState('0');
  const [broadcastOnly, setBroadcastOnly] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingCommunity, setSavingCommunity] = useState(false);

  // Instant Broadcast composer state
  const broadcastMediaRef = useRef<HTMLInputElement | null>(null);
  const [bScope, setBScope] = useState<'all' | 'community'>('all');
  const [bCommunityId, setBCommunityId] = useState('');
  const [bType, setBType] = useState<BroadcastMediaType>('text');
  const [bTitle, setBTitle] = useState('');
  const [bMessage, setBMessage] = useState('');
  const [bMediaUrl, setBMediaUrl] = useState('');
  const [bMediaTitle, setBMediaTitle] = useState('');
  const [bMeetingId, setBMeetingId] = useState('');
  const [bSendPush, setBSendPush] = useState(true);
  const [uploadingBroadcastMedia, setUploadingBroadcastMedia] = useState(false);
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  // Confirm modals
  const [communityToDelete, setCommunityToDelete] = useState<CommunityItem | null>(null);
  const [postToDelete, setPostToDelete] = useState<CommunityPostItem | null>(null);
  const [alertToDelete, setAlertToDelete] = useState<InAppBroadcastAlert | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const hosts = useMemo(
    () => users.filter((u) => u.isHost || u.isVerifiedHost),
    [users]
  );

  const postsByCommunity = useMemo(() => {
    const map = new Map<string, number>();
    communityPosts.forEach((p) => {
      map.set(p.communityId, (map.get(p.communityId) ?? 0) + 1);
    });
    return map;
  }, [communityPosts]);

  const filteredCommunities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return communities.filter((c) => {
      if (communityFilter === 'broadcastOnly' && !c.broadcastOnly) return false;
      if (communityFilter === 'interactive' && c.broadcastOnly) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.ownerName.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q)
      );
    });
  }, [communities, communityFilter, searchQuery]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return communityPosts.filter((p) => {
      if (selectedCommunityId !== 'all' && p.communityId !== selectedCommunityId) return false;
      if (!q) return true;
      return (
        p.text.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q) ||
        p.mediaTitle.toLowerCase().includes(q) ||
        p.communityId.toLowerCase().includes(q)
      );
    });
  }, [communityPosts, searchQuery, selectedCommunityId]);

  const resetCommunityForm = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setCategory('General');
    setOwnerUid('');
    setOwnerName('');
    setAvatarUrl('');
    setMemberCount('0');
    setBroadcastOnly(false);
    setIsActive(true);
  };

  const handleEditCommunity = (c: CommunityItem) => {
    setEditingId(c.id);
    setName(c.name);
    setDescription(c.description);
    setCategory(c.category || 'General');
    setOwnerUid(c.ownerUid);
    setOwnerName(c.ownerName);
    setAvatarUrl(c.avatarUrl);
    setMemberCount(String(c.memberCount));
    setBroadcastOnly(c.broadcastOnly);
    setIsActive(c.isActive);
    setActiveTab('communities');
  };

  const handleUploadCommunityAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const res = await uploadImageToCloudinary(file);
      setAvatarUrl(res.secureUrl);
      toast('success', 'Community cover uploaded');
    } catch (err) {
      toast('error', 'Upload failed', toSafeErrorMessage(err));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast('error', 'Community name is required');
      return;
    }
    setSavingCommunity(true);
    try {
      await saveCommunity({
        id: editingId ?? undefined,
        name: name.trim(),
        description: description.trim(),
        category: category.trim() || 'General',
        ownerUid: ownerUid.trim(),
        ownerName: ownerName.trim(),
        avatarUrl: avatarUrl.trim(),
        memberCount: Math.max(0, Math.round(Number(memberCount) || 0)),
        broadcastOnly,
        isActive,
      });
      toast('success', editingId ? 'Community updated' : 'Community created');
      resetCommunityForm();
    } catch (err) {
      toast('error', 'Save failed', toSafeErrorMessage(err));
    } finally {
      setSavingCommunity(false);
    }
  };

  const handleToggleBroadcastOnly = async (c: CommunityItem) => {
    try {
      await saveCommunity({
        id: c.id,
        name: c.name,
        description: c.description,
        category: c.category,
        ownerUid: c.ownerUid,
        ownerName: c.ownerName,
        avatarUrl: c.avatarUrl,
        memberCount: c.memberCount,
        broadcastOnly: !c.broadcastOnly,
        isActive: c.isActive,
      });
      toast(
        'info',
        `${c.name} is now ${!c.broadcastOnly ? 'Broadcast-Only' : 'Interactive Chat'}`
      );
    } catch (err) {
      toast('error', 'Update failed', toSafeErrorMessage(err));
    }
  };

  const handleUploadBroadcastMedia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingBroadcastMedia(true);
    try {
      if (bType === 'photo') {
        const res = await uploadImageToCloudinary(file);
        setBMediaUrl(res.secureUrl);
        if (!bMediaTitle) setBMediaTitle(file.name);
        toast('success', 'Photo attached to broadcast');
      } else {
        const res = await uploadRawAssetToCloudinary(file);
        setBMediaUrl(res.secureUrl);
        if (!bMediaTitle) setBMediaTitle(file.name);
        toast('success', `${bType === 'pdf' ? 'PDF' : 'Voice note'} uploaded`);
      }
    } catch (err) {
      toast('error', 'Media upload failed', toSafeErrorMessage(err));
    } finally {
      setUploadingBroadcastMedia(false);
    }
  };

  const handlePickMeetingForAlert = (meetingId: string) => {
    setBMeetingId(meetingId);
    const matched = liveMeetings.find((m) => m.id === meetingId);
    if (matched) {
      if (!bTitle.trim()) {
        setBTitle(`Live Meeting Alert: ${matched.title}`);
      }
      if (!bMessage.trim()) {
        setBMessage(
          `Join ${matched.hostName}'s 2-Way Live Meeting "${matched.title}" now in HoneyBee!`
        );
      }
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bTitle.trim() || !bMessage.trim()) {
      toast('error', 'Broadcast title and message are required');
      return;
    }
    if (bScope === 'community' && !bCommunityId) {
      toast('error', 'Select a target community');
      return;
    }

    setSendingBroadcast(true);
    try {
      const targetCommunity = communities.find((c) => c.id === bCommunityId);
      let pushDelivered = false;

      if (bSendPush && token) {
        try {
          const pushRes = await sendOneSignalPush({
            token,
            title: bTitle.trim(),
            message: bMessage.trim(),
            targetType: 'all',
            targetLabel:
              bScope === 'community' && targetCommunity
                ? `Community: ${targetCommunity.name}`
                : 'All App Users (Instant Broadcast)',
            imageUrl: bType === 'photo' && bMediaUrl ? bMediaUrl : undefined,
          });
          pushDelivered = pushRes.ok;
        } catch {
          pushDelivered = false;
        }
      }

      await sendInAppBroadcast({
        title: bTitle.trim(),
        message: bMessage.trim(),
        type: bType,
        targetScope: bScope,
        communityId: bScope === 'community' ? bCommunityId : '',
        communityName: bScope === 'community' ? targetCommunity?.name : 'All App Users',
        mediaUrl: bMediaUrl.trim(),
        mediaTitle: bMediaTitle.trim(),
        meetingId: bType === 'live_meeting_alert' ? bMeetingId.trim() : '',
        sentPush: pushDelivered,
      });

      toast(
        'success',
        'Instant Broadcast Published',
        bSendPush
          ? pushDelivered
            ? 'In-app pop-up triggered and push notification delivered.'
            : 'In-app pop-up triggered in shared DB (push dispatch logged).'
          : 'In-app pop-up broadcast synced live to the User App.'
      );

      setBTitle('');
      setBMessage('');
      setBMediaUrl('');
      setBMediaTitle('');
      setBMeetingId('');
    } catch (err) {
      toast('error', 'Failed to publish broadcast', toSafeErrorMessage(err));
    } finally {
      setSendingBroadcast(false);
    }
  };

  const handleConfirmDelete = async () => {
    setBusyAction(true);
    try {
      if (communityToDelete) {
        await deleteCommunity(communityToDelete);
        if (editingId === communityToDelete.id) resetCommunityForm();
        toast('success', 'Community deleted');
        setCommunityToDelete(null);
      } else if (postToDelete) {
        await deleteCommunityPost(postToDelete);
        toast('success', 'Post removed from community');
        setPostToDelete(null);
      } else if (alertToDelete) {
        await deleteInAppBroadcast(alertToDelete);
        toast('success', 'Broadcast alert deleted');
        setAlertToDelete(null);
      }
    } catch (err) {
      toast('error', 'Delete failed', toSafeErrorMessage(err));
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Sub-Tab Switcher */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-100">
            Communities &amp; Instant Broadcasts
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Create or moderate in-app communities, toggle broadcast-only channels, remove inappropriate posts, and trigger instant in-app pop-up &amp; push alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/[0.08] bg-[#121216] p-1 self-start lg:self-auto">
          {(
            [
              { key: 'communities', label: 'Communities', count: communities.length, icon: Users },
              { key: 'broadcast', label: 'Send Instant Broadcast', count: inAppBroadcasts.length, icon: Megaphone },
              { key: 'moderation', label: 'Post Moderation', count: communityPosts.length, icon: MessageSquare },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active ? 'bg-amber-500 text-zinc-950' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{t.label}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                    active ? 'bg-black/15 text-zinc-950' : 'bg-white/[0.06] text-zinc-400'
                  }`}
                >
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: COMMUNITIES DIRECTORY & BUILDER */}
      {activeTab === 'communities' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
          {/* Create / Edit Community Form */}
          <form
            onSubmit={handleSaveCommunity}
            className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#121216] p-6 xl:col-span-4"
          >
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
              <h3 className="font-display text-base font-semibold text-zinc-100">
                {editingId ? 'Edit Community' : 'Create Community'}
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={resetCommunityForm}
                  className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-100"
                >
                  <X className="h-3.5 w-3.5" />
                  Cancel
                </button>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Community Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. HoneyBee VIP Lounge"
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Description
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What is this community about?"
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">Category</label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="General, VIP, Events"
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2 text-xs text-zinc-100 focus:border-amber-500/60 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Member Count
                </label>
                <input
                  type="number"
                  min={0}
                  value={memberCount}
                  onChange={(e) => setMemberCount(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2 text-xs text-zinc-100 tabular-nums focus:border-amber-500/60 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Host Owner
              </label>
              <select
                value={ownerUid}
                onChange={(e) => {
                  const uid = e.target.value;
                  setOwnerUid(uid);
                  const found = userMap.get(uid);
                  if (found) setOwnerName(found.name);
                }}
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2.5 text-xs text-zinc-100 focus:border-amber-500/60 focus:outline-none"
              >
                <option value="">HoneyBee Official (Admin)</option>
                {hosts.map((h) => (
                  <option key={h.uid} value={h.uid}>
                    {h.name} · {h.uid.slice(0, 10)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Community Icon / Banner
              </label>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                onChange={handleUploadCommunityAvatar}
                className="hidden"
              />
              {avatarUrl ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#09090B] p-2">
                  <img
                    src={avatarUrl}
                    alt="Community icon"
                    referrerPolicy="no-referrer"
                    className="h-10 w-10 rounded-lg object-cover shrink-0"
                  />
                  <span className="truncate font-mono text-[11px] text-zinc-400">{avatarUrl}</span>
                  <button
                    type="button"
                    onClick={() => setAvatarUrl('')}
                    className="p-1 text-zinc-400 hover:text-rose-400"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onClick={() => avatarInputRef.current?.click()}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-white/[0.15] bg-[#09090B] px-3 py-2 text-xs font-medium text-zinc-300 hover:border-amber-500/50 hover:text-amber-300"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingAvatar ? 'Uploading...' : 'Upload Community Image'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2.5 cursor-pointer">
                <span className="text-xs font-medium text-zinc-300">Broadcast-Only</span>
                <input
                  type="checkbox"
                  checked={broadcastOnly}
                  onChange={(e) => setBroadcastOnly(e.target.checked)}
                  className="h-4 w-4 accent-amber-500"
                />
              </label>
              <label className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2.5 cursor-pointer">
                <span className="text-xs font-medium text-zinc-300">Active</span>
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 accent-amber-500"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={savingCommunity}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50 transition-colors"
            >
              <Plus className="h-4 w-4" />
              {savingCommunity ? 'Saving...' : editingId ? 'Save Changes' : 'Create Community'}
            </button>
          </form>

          {/* Communities List */}
          <section className="space-y-4 xl:col-span-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search communities or hosts..."
                  className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#121216] py-2 pl-10 pr-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#121216] p-1 self-start sm:self-auto">
                {(
                  [
                    { key: 'all', label: 'All' },
                    { key: 'broadcastOnly', label: 'Broadcast-Only' },
                    { key: 'interactive', label: 'Interactive' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setCommunityFilter(f.key)}
                    className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      communityFilter === f.key
                        ? 'bg-amber-500 text-zinc-950 font-semibold'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
              {filteredCommunities.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
                  <Users className="h-10 w-10 text-zinc-600" />
                  <h3 className="mt-3 font-display text-base font-semibold text-zinc-100">
                    {communities.length === 0
                      ? 'No Communities Created Yet'
                      : 'No Communities Match Filter'}
                  </h3>
                  <p className="mt-1 max-w-md text-xs text-zinc-400">
                    Create your first HoneyBee community on the left or wait for hosts to launch community channels.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {filteredCommunities.map((c) => {
                    const postCount = postsByCommunity.get(c.id) ?? 0;
                    const owner = c.ownerUid ? userMap.get(c.ownerUid) : undefined;
                    return (
                      <div
                        key={c.rawPath}
                        className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-start gap-3.5 min-w-0">
                          <UserAvatar
                            src={c.avatarUrl || owner?.avatar}
                            name={c.name}
                            size="md"
                          />
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="truncate font-semibold text-zinc-100">{c.name}</h4>
                              <span className="text-xs text-zinc-500">· {c.category}</span>
                              {!c.isActive && (
                                <span className="rounded bg-zinc-800 px-2 py-0.5 text-[11px] font-medium text-zinc-400">
                                  Hidden
                                </span>
                              )}
                            </div>
                            {c.description && (
                              <p className="text-xs text-zinc-400 line-clamp-2">{c.description}</p>
                            )}
                            <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400 tabular-nums">
                              <span>
                                Owner:{' '}
                                {onInspectUser && owner ? (
                                  <button
                                    type="button"
                                    onClick={() => onInspectUser(c.ownerUid)}
                                    className="font-medium text-amber-400 hover:underline"
                                  >
                                    {owner.name}
                                  </button>
                                ) : (
                                  <span className="text-zinc-200">{c.ownerName}</span>
                                )}
                              </span>
                              <span>·</span>
                              <span className="font-mono text-zinc-200">
                                {c.memberCount.toLocaleString()} members
                              </span>
                              <span>·</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedCommunityId(c.id);
                                  setActiveTab('moderation');
                                }}
                                className="font-mono text-sky-400 hover:underline"
                              >
                                {postCount} posts
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleToggleBroadcastOnly(c)}
                            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                              c.broadcastOnly
                                ? 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                                : 'border-white/[0.08] bg-zinc-900 text-zinc-300 hover:text-zinc-100'
                            }`}
                          >
                            {c.broadcastOnly ? (
                              <>
                                <Lock className="h-3.5 w-3.5" />
                                Broadcast-Only
                              </>
                            ) : (
                              <>
                                <Unlock className="h-3.5 w-3.5" />
                                Interactive
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setBScope('community');
                              setBCommunityId(c.id);
                              setActiveTab('broadcast');
                            }}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/12 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 whitespace-nowrap"
                          >
                            <Megaphone className="h-3.5 w-3.5" />
                            Broadcast
                          </button>

                          <button
                            type="button"
                            onClick={() => handleEditCommunity(c)}
                            aria-label={`Edit ${c.name}`}
                            className="inline-flex min-h-[36px] items-center justify-center rounded-xl border border-white/[0.08] bg-zinc-900 px-2.5 py-1.5 text-zinc-300 hover:text-amber-300"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setCommunityToDelete(c)}
                            aria-label={`Delete ${c.name}`}
                            className="inline-flex min-h-[36px] items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-rose-300 hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: SEND INSTANT BROADCAST (PUSH NOTIFICATION + IN-APP POP-UP) */}
      {activeTab === 'broadcast' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
          <form
            onSubmit={handleSendBroadcast}
            className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#121216] p-6 xl:col-span-5"
          >
            <div className="flex items-center gap-2.5 border-b border-white/[0.06] pb-3">
              <BellRing className="h-5 w-5 text-amber-400" />
              <div>
                <h3 className="font-display text-base font-semibold text-zinc-100">
                  Instant Broadcast Dispatcher
                </h3>
                <p className="text-xs text-zinc-400">
                  Triggers an immediate in-app pop-up alert and OneSignal push notification.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setBScope('all')}
                className={`min-h-[42px] rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                  bScope === 'all'
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                    : 'border-white/[0.08] bg-[#09090B] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                All App Users
              </button>
              <button
                type="button"
                onClick={() => setBScope('community')}
                className={`min-h-[42px] rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                  bScope === 'community'
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                    : 'border-white/[0.08] bg-[#09090B] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Specific Community
              </button>
            </div>

            {bScope === 'community' && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Target Community
                </label>
                <select
                  required
                  value={bCommunityId}
                  onChange={(e) => setBCommunityId(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2.5 text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none"
                >
                  <option value="">Choose a community...</option>
                  {communities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.memberCount} members)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Broadcast Content Type
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(
                  [
                    { key: 'text', label: 'Text', icon: MessageSquare },
                    { key: 'photo', label: 'Photo', icon: ImageIcon },
                    { key: 'voice', label: 'Voice Note', icon: Mic },
                    { key: 'pdf', label: 'PDF', icon: FileText },
                    { key: 'live_meeting_alert', label: 'Live Meeting', icon: Video },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = bType === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setBType(item.key)}
                      className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                          : 'border-white/[0.08] bg-[#09090B] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {bType === 'live_meeting_alert' && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Link Scheduled or Live 2-Way Meeting
                </label>
                <select
                  value={bMeetingId}
                  onChange={(e) => handlePickMeetingForAlert(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2.5 text-xs text-zinc-100 focus:border-amber-500/60 focus:outline-none"
                >
                  <option value="">Select meeting (or enter ID below)...</option>
                  {liveMeetings.map((m) => (
                    <option key={m.id} value={m.id}>
                      [{m.status.toUpperCase()}] {m.title} — {m.hostName}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Alert Headline / Title
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={bTitle}
                onChange={(e) => setBTitle(e.target.value)}
                placeholder="e.g. Mega Live Meeting Starting Now!"
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Message Body
              </label>
              <textarea
                rows={4}
                required
                maxLength={500}
                value={bMessage}
                onChange={(e) => setBMessage(e.target.value)}
                placeholder="Write the pop-up & push announcement message..."
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
              />
            </div>

            {(bType === 'photo' || bType === 'voice' || bType === 'pdf') && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-zinc-300">
                    {bType === 'photo'
                      ? 'Photo Attachment'
                      : bType === 'voice'
                        ? 'Voice Note Audio URL / File'
                        : 'PDF Document URL / File'}
                  </label>
                  <input
                    ref={broadcastMediaRef}
                    type="file"
                    accept={
                      bType === 'photo'
                        ? 'image/*'
                        : bType === 'voice'
                          ? 'audio/*'
                          : 'application/pdf,.pdf'
                    }
                    onChange={handleUploadBroadcastMedia}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingBroadcastMedia}
                    onClick={() => broadcastMediaRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/12 px-2.5 py-1 text-xs font-semibold text-amber-300 hover:bg-amber-500/20"
                  >
                    <Upload className="h-3 w-3" />
                    {uploadingBroadcastMedia ? 'Uploading...' : 'Upload File'}
                  </button>
                </div>
                <input
                  type="url"
                  value={bMediaUrl}
                  onChange={(e) => setBMediaUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                />
                {bType !== 'photo' && (
                  <input
                    type="text"
                    value={bMediaTitle}
                    onChange={(e) => setBMediaTitle(e.target.value)}
                    placeholder={bType === 'pdf' ? 'Document label (e.g. Host Guide.pdf)' : 'Voice note title'}
                    className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                  />
                )}
              </div>
            )}

            <label className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-3 cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-zinc-200">
                  Also Send Push Notification (OneSignal)
                </p>
                <p className="text-[11px] text-zinc-500">
                  Dispatches mobile push alert alongside real-time in-app pop-up.
                </p>
              </div>
              <input
                type="checkbox"
                checked={bSendPush}
                onChange={(e) => setBSendPush(e.target.checked)}
                className="h-4 w-4 accent-amber-500"
              />
            </label>

            <button
              type="submit"
              disabled={sendingBroadcast}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50 transition-colors"
            >
              <Send className="h-4 w-4" />
              {sendingBroadcast ? 'Broadcasting...' : 'Publish Instant Broadcast'}
            </button>
          </form>

          {/* Broadcast Alert History */}
          <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216] xl:col-span-7">
            <div className="border-b border-white/[0.08] px-5 py-4">
              <h3 className="font-display text-base font-semibold text-zinc-100">
                Published Broadcast Alerts ({inAppBroadcasts.length})
              </h3>
              <p className="text-xs text-zinc-400">
                Live in-app pop-up &amp; push alerts written to the shared broadcast trigger node.
              </p>
            </div>

            {inAppBroadcasts.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
                <Radio className="h-10 w-10 text-zinc-600" />
                <p className="mt-3 text-sm font-semibold text-zinc-200">No Broadcasts Sent Yet</p>
                <p className="mt-1 text-xs text-zinc-500">
                  Use the composer on the left to send an instant alert to All Users or a Community.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {inAppBroadcasts.map((alert) => (
                  <div
                    key={alert.rawPath}
                    className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                          {BROADCAST_TYPE_LABELS[alert.type]}
                        </span>
                        <span className="text-xs text-zinc-400">
                          → {alert.targetScope === 'community' ? alert.communityName || alert.communityId : 'All App Users'}
                        </span>
                        {alert.sentPush && (
                          <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                            Push + Pop-up
                          </span>
                        )}
                      </div>
                      <h4 className="font-semibold text-zinc-100">{alert.title}</h4>
                      <p className="text-xs text-zinc-400 leading-relaxed">{alert.message}</p>
                      {alert.mediaUrl && (
                        <a
                          href={alert.mediaUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-block text-xs text-sky-400 hover:underline break-all"
                        >
                          {alert.mediaTitle || alert.mediaUrl}
                        </a>
                      )}
                      <p className="text-[11px] text-zinc-500 tabular-nums">
                        {formatTimestamp(alert.createdAt)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setAlertToDelete(alert)}
                      aria-label="Delete broadcast alert"
                      className="inline-flex min-h-[36px] shrink-0 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 self-start"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: COMMUNITY POST MODERATION */}
      {activeTab === 'moderation' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search posts or authors..."
                className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#121216] py-2 pl-10 pr-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/60 focus:outline-none"
              />
            </div>

            <select
              value={selectedCommunityId}
              onChange={(e) => setSelectedCommunityId(e.target.value)}
              aria-label="Filter posts by community"
              className="min-h-[42px] rounded-xl border border-white/[0.08] bg-[#121216] px-3.5 py-2 text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none sm:max-w-xs"
            >
              <option value="all">All Communities ({communities.length})</option>
              {communities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
            {filteredPosts.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
                <MessageSquare className="h-10 w-10 text-zinc-600" />
                <p className="mt-3 text-sm font-semibold text-zinc-200">
                  {communityPosts.length === 0
                    ? 'No Community Posts Yet'
                    : 'No Posts Match Filter'}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Posts shared inside communities will appear here for moderation.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {filteredPosts.map((post) => {
                  const comm = communities.find((c) => c.id === post.communityId);
                  const author = userMap.get(post.authorUid);
                  return (
                    <div
                      key={post.rawPath}
                      className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-zinc-100">
                            {author?.name || post.authorName}
                          </span>
                          <span className="text-zinc-500">in</span>
                          <span className="font-medium text-amber-300">
                            {comm?.name || post.communityId}
                          </span>
                          <span className="rounded bg-white/[0.05] px-2 py-0.5 text-[11px] text-zinc-300">
                            {BROADCAST_TYPE_LABELS[post.type]}
                          </span>
                          {post.isBroadcast && (
                            <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                              Broadcast
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-zinc-200 leading-relaxed">{post.text || '—'}</p>
                        {post.mediaUrl && (
                          <a
                            href={post.mediaUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-block text-xs text-sky-400 hover:underline break-all"
                          >
                            {post.mediaTitle || post.mediaUrl}
                          </a>
                        )}
                        <p className="text-[11px] text-zinc-500 tabular-nums">
                          {formatTimestamp(post.createdAt)}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setPostToDelete(post)}
                        className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/12 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 whitespace-nowrap self-start"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete Post
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Confirmation Dialogs */}
      <ConfirmModal
        open={Boolean(communityToDelete)}
        title="Delete Community?"
        description={
          communityToDelete
            ? `Permanently remove "${communityToDelete.name}" from HoneyBee? Existing posts may become inaccessible.`
            : ''
        }
        confirmLabel="Delete Community"
        tone="danger"
        busy={busyAction}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setCommunityToDelete(null)}
      />

      <ConfirmModal
        open={Boolean(postToDelete)}
        title="Delete Inappropriate Post?"
        description="This immediately removes the selected post from the community feed."
        confirmLabel="Delete Post"
        tone="danger"
        busy={busyAction}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setPostToDelete(null)}
      />

      <ConfirmModal
        open={Boolean(alertToDelete)}
        title="Remove Broadcast Alert?"
        description={
          alertToDelete
            ? `Remove "${alertToDelete.title}" from the broadcast alert log?`
            : ''
        }
        confirmLabel="Delete Alert"
        tone="danger"
        busy={busyAction}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setAlertToDelete(null)}
      />
    </div>
  );
}
