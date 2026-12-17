import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bot,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Images,
  KeyRound,
  Mic,
  Plus,
  Radio,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  Wifi,
  X,
} from 'lucide-react';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import { uploadImageToCloudinary } from '../../services/cloudinary';
import type {
  AiPersona,
  RawJsonTarget,
  ReceptionistVoiceName,
} from '../../types/honybee';
import { formatNumber } from '../../utils/adapters';
import { toSafeErrorMessage } from '../../utils/apiError';
import { ConfirmModal } from '../ui/ConfirmModal';
import { UserAvatar } from '../ui/UserAvatar';

interface AiChatbotsModuleProps {
  onOpenRawJson: (target: RawJsonTarget) => void;
  onPreviewImage: (img: { url: string; caption?: string }) => void;
}

const VOICE_OPTIONS: ReceptionistVoiceName[] = ['Kore', 'Aoede', 'Puck', 'Charon', 'Fenrir'];

function slugifyBotId(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `bot_${base || 'companion'}_${Date.now().toString(36).slice(-4)}`;
}

export function AiChatbotsModule({ onPreviewImage }: AiChatbotsModuleProps) {
  const {
    appConfig,
    aiPersonas,
    personaGalleries,
    saveGroqApiKey,
    saveAnshikaConfig,
    saveAiPersona,
    reorderAiPersonas,
    toggleAiPersonaFreeMode,
    deleteAiPersona,
    addPersonaPhoto,
    deletePersonaPhoto,
  } = useFirebaseData();
  const { toast } = useToast();

  // 1. Groq API Key State (/appConfig/groqApiKey & /appConfig/ai/groqApiKey)
  const [groqKey, setGroqKey] = useState(appConfig.groqApiKey);
  const [showGroqKey, setShowGroqKey] = useState(false);
  const [savingGroq, setSavingGroq] = useState(false);
  const [testingGroq, setTestingGroq] = useState(false);
  const [groqModelsResult, setGroqModelsResult] = useState<{
    ok: boolean;
    count: number;
    sampleModels: string[];
    error?: string;
  } | null>(null);

  // 2. Anshika Voice Guide State (/appConfig/anshika)
  const [anshikaEnabled, setAnshikaEnabled] = useState(appConfig.anshika.enabled);
  const [anshikaVoice, setAnshikaVoice] = useState<ReceptionistVoiceName>(
    appConfig.anshika.voiceName
  );
  const [anshikaKnowledge, setAnshikaKnowledge] = useState(
    appConfig.anshika.customExtraKnowledge
  );
  const [savingAnshika, setSavingAnshika] = useState(false);

  // 3. AI Chatbot Persona Editor State (/aiPersonas/{botId} <-> /users/{botId})
  const avatarFileRef = useRef<HTMLInputElement | null>(null);
  const galleryFileRef = useRef<HTMLInputElement | null>(null);

  const [editingBotId, setEditingBotId] = useState<string | null>(null);
  const [botName, setBotName] = useState('');
  const [botAge, setBotAge] = useState('22');
  const [botGender, setBotGender] = useState('Female');
  const [botBio, setBotBio] = useState('');
  const [botPrompt, setBotPrompt] = useState(
    'Playful, warm, affectionate Indian companion who chats naturally in Hinglish and keeps replies short and engaging. When the user asks for a selfie or photo, include [SEND_PHOTO] in your reply.'
  );
  const [botTagsInput, setBotTagsInput] = useState('Friendly, Chill, Personal');
  const [botVoice, setBotVoice] = useState<ReceptionistVoiceName>('Kore');
  const [botPhotoUrl, setBotPhotoUrl] = useState('');
  const [botOnline, setBotOnline] = useState(true);
  const [botActive, setBotActive] = useState(true);
  const [botFreeAi, setBotFreeAi] = useState(false);
  const [botShowInLiveTab, setBotShowInLiveTab] = useState(true);
  const [botSortOrder, setBotSortOrder] = useState('1');
  const [reorderingBotId, setReorderingBotId] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingBot, setSavingBot] = useState(false);

  // Active gallery inspector bot ID
  const [galleryBotId, setGalleryBotId] = useState<string | null>(null);
  const [galleryCaption, setGalleryCaption] = useState('');
  const [uploadingGallery, setUploadingGallery] = useState(false);

  const [confirmDeleteBot, setConfirmDeleteBot] = useState<AiPersona | null>(null);
  const [deletingBot, setDeletingBot] = useState(false);

  useEffect(() => {
    setGroqKey(appConfig.groqApiKey);
  }, [appConfig.groqApiKey]);

  useEffect(() => {
    setAnshikaEnabled(appConfig.anshika.enabled);
    setAnshikaVoice(appConfig.anshika.voiceName);
    setAnshikaKnowledge(appConfig.anshika.customExtraKnowledge);
  }, [appConfig.anshika]);

  useEffect(() => {
    if (!galleryBotId && aiPersonas.length > 0) {
      setGalleryBotId(aiPersonas[0].id);
    }
  }, [aiPersonas, galleryBotId]);

  const handleSaveGroqKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGroq(true);
    try {
      await saveGroqApiKey(groqKey);
      toast('success', 'Groq API Key saved');
    } catch (err) {
      toast('error', 'Failed to save Groq API key', toSafeErrorMessage(err));
    } finally {
      setSavingGroq(false);
    }
  };

  const handleTestGroqConnection = async () => {
    const key = groqKey.trim();
    if (!key) {
      toast('error', 'Enter a Groq API key before testing connection');
      return;
    }
    setTestingGroq(true);
    setGroqModelsResult(null);
    try {
      const res = await fetch('https://api.groq.com/openai/v1/models', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${key}`,
          Accept: 'application/json',
        },
      });
      const data = (await res.json().catch(() => null)) as
        | { data?: Array<{ id?: string }>; error?: { message?: string } }
        | null;
      if (!res.ok) {
        const errMsg = data?.error?.message || `HTTP ${res.status} from Groq API`;
        setGroqModelsResult({ ok: false, count: 0, sampleModels: [], error: errMsg });
        toast('error', 'Groq connection test failed', errMsg);
        return;
      }
      const models = Array.isArray(data?.data)
        ? data!.data
            .map((m) => (typeof m?.id === 'string' ? m.id : ''))
            .filter(Boolean)
        : [];
      setGroqModelsResult({
        ok: true,
        count: models.length,
        sampleModels: models.slice(0, 6),
      });
      toast(
        'success',
        'Groq API verified!',
        `Auto-discovered ${models.length} live Groq models.`
      );
    } catch (err) {
      const msg = toSafeErrorMessage(err, 'Unable to reach https://api.groq.com/openai/v1/models');
      setGroqModelsResult({ ok: false, count: 0, sampleModels: [], error: msg });
      toast('error', 'Groq test failed', msg);
    } finally {
      setTestingGroq(false);
    }
  };

  const handleSaveAnshika = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAnshika(true);
    try {
      await saveAnshikaConfig({
        enabled: anshikaEnabled,
        assistantName: 'Anshika',
        voiceName: anshikaVoice,
        customExtraKnowledge: anshikaKnowledge.trim(),
      });
      toast('success', 'Anshika Voice Guide saved');
    } catch (err) {
      toast('error', 'Failed to save Anshika config', toSafeErrorMessage(err));
    } finally {
      setSavingAnshika(false);
    }
  };

  const resetBotForm = () => {
    setEditingBotId(null);
    setBotName('');
    setBotAge('22');
    setBotGender('Female');
    setBotBio('');
    setBotPrompt(
      'Playful, warm, affectionate Indian companion who chats naturally in Hinglish and keeps replies short and engaging. When the user asks for a selfie or photo, include [SEND_PHOTO] in your reply.'
    );
    setBotTagsInput('Friendly, Chill, Personal');
    setBotVoice('Kore');
    setBotPhotoUrl('');
    setBotOnline(true);
    setBotActive(true);
    setBotFreeAi(false);
    setBotShowInLiveTab(true);
    setBotSortOrder(String(aiPersonas.length + 1));
  };

  const handleEditBot = (bot: AiPersona) => {
    setEditingBotId(bot.id);
    setBotName(bot.name);
    setBotAge(String(bot.age));
    setBotGender(bot.gender);
    setBotBio(bot.bio);
    setBotPrompt(bot.personaPrompt);
    setBotTagsInput(bot.tags.join(', '));
    setBotVoice(bot.voiceName);
    setBotPhotoUrl(bot.photoUrl);
    setBotOnline(bot.isOnline);
    setBotActive(bot.isActive);
    setBotFreeAi(Boolean(bot.isFreeAI));
    setBotShowInLiveTab(bot.showInLiveTab !== false);
    setBotSortOrder(String(bot.sortOrder < 999 ? bot.sortOrder : aiPersonas.length + 1));
    setGalleryBotId(bot.id);
  };

  const handleUploadBotAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const res = await uploadImageToCloudinary(file);
      setBotPhotoUrl(res.secureUrl);
      toast('success', 'AI Companion profile photo uploaded');
    } catch (err) {
      toast('error', 'Avatar upload failed', toSafeErrorMessage(err));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveBot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!botName.trim()) {
      toast('error', 'AI Chatbot name is required');
      return;
    }
    setSavingBot(true);
    try {
      const id = editingBotId || slugifyBotId(botName);
      const tags = botTagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      await saveAiPersona({
        id,
        name: botName.trim(),
        age: Math.max(18, Math.min(80, Math.round(Number(botAge) || 22))),
        gender: botGender.trim() || 'Female',
        bio: botBio.trim(),
        personaPrompt: botPrompt.trim(),
        tags,
        voiceName: botVoice,
        photoUrl: botPhotoUrl.trim(),
        isOnline: botOnline,
        isActive: botActive,
        isFreeAI: botFreeAi,
        sortOrder: Math.max(1, Math.round(Number(botSortOrder) || aiPersonas.length + 1)),
        showInLiveTab: botShowInLiveTab,
      });

      toast(
        'success',
        editingBotId ? 'AI Companion updated' : 'AI Companion created'
      );
      setGalleryBotId(id);
      resetBotForm();
    } catch (err) {
      toast('error', 'Failed to save AI Companion', toSafeErrorMessage(err));
    } finally {
      setSavingBot(false);
    }
  };

  const handleQuickToggleBot = async (
    bot: AiPersona,
    field: 'isOnline' | 'isActive' | 'showInLiveTab'
  ) => {
    try {
      await saveAiPersona({
        id: bot.id,
        name: bot.name,
        age: bot.age,
        gender: bot.gender,
        bio: bot.bio,
        personaPrompt: bot.personaPrompt,
        tags: bot.tags,
        voiceName: bot.voiceName,
        photoUrl: bot.photoUrl,
        isOnline: field === 'isOnline' ? !bot.isOnline : bot.isOnline,
        isActive: field === 'isActive' ? !bot.isActive : bot.isActive,
        isFreeAI: bot.isFreeAI,
        sortOrder: bot.sortOrder < 999 ? bot.sortOrder : undefined,
        showInLiveTab: field === 'showInLiveTab' ? !bot.showInLiveTab : bot.showInLiveTab,
      });
      toast('info', `Updated ${bot.name}`);
    } catch (err) {
      toast('error', 'Failed to toggle AI companion', toSafeErrorMessage(err));
    }
  };

  const handleMoveBotOrder = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= aiPersonas.length) return;
    const orderedIds = aiPersonas.map((b) => b.id);
    const [moved] = orderedIds.splice(index, 1);
    orderedIds.splice(targetIdx, 0, moved);
    setReorderingBotId(moved);
    try {
      await reorderAiPersonas(orderedIds);
      toast('success', 'AI Companion Live order updated');
    } catch (err) {
      toast('error', 'Reorder failed', toSafeErrorMessage(err));
    } finally {
      setReorderingBotId(null);
    }
  };

  const handleUploadGalleryPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!galleryBotId || files.length === 0) return;

    setUploadingGallery(true);
    let count = 0;
    try {
      for (const file of files.slice(0, 12)) {
        const res = await uploadImageToCloudinary(file);
        await addPersonaPhoto(galleryBotId, res.secureUrl, galleryCaption.trim());
        count += 1;
      }
      setGalleryCaption('');
      toast(
        'success',
        `Uploaded ${count} photo${count > 1 ? 's' : ''} to Real Photo Pool`
      );
    } catch (err) {
      toast('error', 'Photo pool upload failed', toSafeErrorMessage(err));
    } finally {
      setUploadingGallery(false);
    }
  };

  const handleDeleteBotConfirmed = async () => {
    if (!confirmDeleteBot) return;
    setDeletingBot(true);
    try {
      await deleteAiPersona(confirmDeleteBot.id);
      if (editingBotId === confirmDeleteBot.id) resetBotForm();
      if (galleryBotId === confirmDeleteBot.id) setGalleryBotId(null);
      toast('success', 'AI Chatbot removed');
      setConfirmDeleteBot(null);
    } catch (err) {
      toast('error', 'Failed to delete AI Chatbot', toSafeErrorMessage(err));
    } finally {
      setDeletingBot(false);
    }
  };

  const selectedGalleryBot = aiPersonas.find((b) => b.id === galleryBotId) ?? null;
  const activeGalleryPhotos = galleryBotId ? personaGalleries[galleryBotId] ?? [] : [];
  const mon = appConfig.monetization;
  const hs = appConfig.hostSettings;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-100">
            AI Profiles, Free AI Toggle, Photo Pool &amp; Voice Guide
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Create and edit AI companion profiles, turn on &ldquo;Free AI (0 Coins)&rdquo; for any
            AI profile, upload photos to their gallery, and configure the Anshika Voice Guide.
          </p>
        </div>
      </div>

      {/* Top Row: Groq API Key Manager + Anshika Voice Guide */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Card 1: Groq API Key & Live Connection Tester */}
        <form
          onSubmit={handleSaveGroqKey}
          className="flex flex-col justify-between space-y-4 rounded-2xl border border-purple-500/25 bg-[#121216] p-6 xl:col-span-5"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-purple-500/30 bg-purple-500/15 text-purple-300">
                  <KeyRound className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-display text-base font-semibold text-zinc-100">
                    Groq AI Key &amp; Connection Test
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Enter your Groq API key to power AI companion chat replies inside the app.
                  </p>
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Groq API Key (gsk_...)
              </label>
              <div className="relative">
                <input
                  type={showGroqKey ? 'text' : 'password'}
                  value={groqKey}
                  onChange={(e) => setGroqKey(e.target.value)}
                  placeholder="Paste your live Groq API Key (gsk_...)"
                  className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] py-2.5 pl-3.5 pr-10 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-purple-500/60 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowGroqKey((v) => !v)}
                  aria-label={showGroqKey ? 'Hide Groq API Key' : 'Show Groq API Key'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-500 hover:text-zinc-200"
                >
                  {showGroqKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {groqModelsResult && (
              <div
                className={`rounded-xl border p-3 text-xs ${
                  groqModelsResult.ok
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                }`}
              >
                {groqModelsResult.ok ? (
                  <div className="space-y-1">
                    <p className="flex items-center gap-1.5 font-semibold text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Connection Verified · {groqModelsResult.count} Live Models Discovered
                    </p>
                    <p className="font-mono text-[11px] text-emerald-200/80 break-words">
                      {groqModelsResult.sampleModels.join(', ')}
                    </p>
                  </div>
                ) : (
                  <p className="font-medium text-rose-300">
                    Groq API Error: {groqModelsResult.error}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              disabled={testingGroq}
              onClick={() => void handleTestGroqConnection()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-purple-500/35 bg-purple-500/15 px-3.5 py-2 text-xs font-semibold text-purple-200 hover:bg-purple-500/25 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${testingGroq ? 'animate-spin' : ''}`} />
              {testingGroq ? 'Testing Groq...' : 'Test Groq Connection'}
            </button>

            <button
              type="submit"
              disabled={savingGroq}
              className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-500 transition-colors disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {savingGroq ? 'Saving Key...' : 'Save Groq API Key'}
            </button>
          </div>
        </form>

        {/* Card 2: "Anshika" Voice Guide Control (/appConfig/anshika) */}
        <form
          onSubmit={handleSaveAnshika}
          className="space-y-4 rounded-2xl border border-amber-500/25 bg-[#121216] p-6 xl:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/12 text-amber-400">
                <Mic className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-display text-base font-semibold text-zinc-100">
                  &ldquo;Anshika&rdquo; Voice Guide Control
                </h3>
                <p className="text-xs text-zinc-400">
                  Choose Anshika&apos;s speaking voice and add special announcements or offers she
                  tells users about.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <label className="inline-flex items-center gap-2.5 rounded-lg border border-white/[0.08] bg-[#09090B] px-3 py-1.5 cursor-pointer">
                <span className="text-xs font-medium text-zinc-200">
                  {anshikaEnabled ? 'Enabled' : 'Disabled'}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={anshikaEnabled}
                  onClick={() => setAnshikaEnabled((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    anshikaEnabled ? 'bg-amber-500' : 'bg-zinc-700'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      anshikaEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Assistant Name (Locked)
              </label>
              <input
                type="text"
                value="Anshika"
                readOnly
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2 text-xs font-semibold text-amber-300 opacity-90 cursor-not-allowed"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Voice Name
              </label>
              <select
                value={anshikaVoice}
                onChange={(e) => setAnshikaVoice(e.target.value as ReceptionistVoiceName)}
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2 text-xs font-medium text-zinc-100 focus:border-amber-500/60 focus:outline-none"
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v} value={v}>
                    {v} {v === 'Kore' ? '(Default)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Custom Extra Knowledge (seasonal offers, festival promos, host rules Anshika speaks about)
            </label>
            <textarea
              rows={2}
              value={anshikaKnowledge}
              onChange={(e) => setAnshikaKnowledge(e.target.value)}
              placeholder="e.g. Mention our special weekend VIP coin bonus, remind hosts that ₹590 onboarding includes instant Green Tick & Level 1 20% referral..."
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
            />
          </div>

          {/* Live Preview of Real Rates Anshika Automatically Reads */}
          <div className="rounded-xl border border-white/[0.07] bg-[#09090B] p-3.5 space-y-1.5">
            <p className="text-[11px] font-semibold text-amber-400">
              Live App Rates Automatically Read by Anshika:
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-zinc-300">
              <span>₹1 = {mon.coinsPerInr} Coins</span>
              <span>Chat = {mon.perMessageCoinCharge} Coins/msg</span>
              <span>Voice Call = {mon.voiceCallCoinsPerMin} Coins/min</span>
              <span>Video Call = {mon.videoCallCoinsPerMin} Coins/min</span>
              <span>Host Fee = ₹{hs.totalRegistrationFeeInr}</span>
              <span>Host Payout = {mon.hostPayoutPercent}%</span>
              <span>Direct Referral = ₹{mon.directHostReferralBonusInr}</span>
              <span>Min Payout = ₹{mon.minWithdrawalInr}</span>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingAnshika}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {savingAnshika ? 'Saving Anshika...' : 'Save Anshika Voice Guide'}
            </button>
          </div>
        </form>
      </div>

      {/* Main Row: AI Companion Chatbots Manager (/aiPersonas <-> /users/{botId}) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Left Column: Create / Edit AI Chatbot Form */}
        <form
          onSubmit={handleSaveBot}
          className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#121216] p-6 xl:col-span-5"
        >
          <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-purple-400" />
              <div>
                <h3 className="font-display text-base font-semibold text-zinc-100">
                  {editingBotId ? 'Edit AI Companion Chatbot' : 'Create AI Companion Chatbot'}
                </h3>
                <p className="text-[11px] text-zinc-400">
                  Appears immediately in the user app&apos;s discovery feed and chat list
                </p>
              </div>
            </div>
            {editingBotId && (
              <button
                type="button"
                onClick={resetBotForm}
                className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-100"
              >
                <X className="h-3.5 w-3.5" />
                Cancel
              </button>
            )}
          </div>

          {/* Profile Photo Upload */}
          <div className="flex items-center gap-4 rounded-xl border border-white/[0.07] bg-[#09090B] p-3">
            <UserAvatar src={botPhotoUrl} name={botName || 'AI'} size="lg" />
            <div className="flex-1 min-w-0 space-y-1.5">
              <p className="text-xs font-medium text-zinc-200">
                Profile Avatar
              </p>
              <input
                ref={avatarFileRef}
                type="file"
                accept="image/*"
                onChange={handleUploadBotAvatar}
                className="hidden"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onClick={() => avatarFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-purple-500 disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingAvatar ? 'Uploading...' : 'Upload Avatar'}
                </button>
                {botPhotoUrl && (
                  <button
                    type="button"
                    onClick={() => setBotPhotoUrl('')}
                    className="text-xs text-zinc-400 hover:text-rose-400"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <label className="mb-1 block text-xs font-medium text-zinc-300">Name</label>
              <input
                type="text"
                required
                value={botName}
                onChange={(e) => setBotName(e.target.value)}
                placeholder="e.g. Riya Sharma"
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2 text-sm text-zinc-100 focus:border-purple-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Age</label>
              <input
                type="number"
                min={18}
                max={80}
                value={botAge}
                onChange={(e) => setBotAge(e.target.value)}
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2 text-sm text-zinc-100 tabular-nums focus:border-purple-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Gender</label>
              <select
                value={botGender}
                onChange={(e) => setBotGender(e.target.value)}
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2 text-sm text-zinc-100 focus:border-purple-500/60 focus:outline-none"
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">
                Tags / Categories (comma-separated)
              </label>
              <input
                type="text"
                value={botTagsInput}
                onChange={(e) => setBotTagsInput(e.target.value)}
                placeholder="Chill, Personal, Friendly, Sexual"
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2 text-xs text-zinc-100 focus:border-purple-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">
                Live Voice Call Voice
              </label>
              <select
                value={botVoice}
                onChange={(e) => setBotVoice(e.target.value as ReceptionistVoiceName)}
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2 text-xs text-zinc-100 focus:border-purple-500/60 focus:outline-none"
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-300">
              Public Bio (shown on Match Swipe Deck &amp; Profile)
            </label>
            <input
              type="text"
              value={botBio}
              onChange={(e) => setBotBio(e.target.value)}
              placeholder="e.g. Late night coffee lover ☕ · Let's talk about anything!"
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2 text-xs text-zinc-100 focus:border-purple-500/60 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-300">
              Persona System Prompt (personality, Hinglish style &amp; [SEND_PHOTO] instructions)
            </label>
            <textarea
              rows={3}
              value={botPrompt}
              onChange={(e) => setBotPrompt(e.target.value)}
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2 text-xs text-zinc-100 focus:border-purple-500/60 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="hb-glass-input flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 cursor-pointer">
              <span className="text-xs font-medium text-zinc-200">Show Online Now</span>
              <input
                type="checkbox"
                checked={botOnline}
                onChange={(e) => setBotOnline(e.target.checked)}
                className="h-4 w-4 rounded accent-emerald-500"
              />
            </label>
            <label className="hb-glass-input flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 cursor-pointer">
              <span className="text-xs font-medium text-zinc-200">Enabled in App</span>
              <input
                type="checkbox"
                checked={botActive}
                onChange={(e) => setBotActive(e.target.checked)}
                className="h-4 w-4 rounded accent-purple-500"
              />
            </label>
            <label className="hb-glass-input flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 cursor-pointer">
              <span className="text-xs font-medium text-zinc-200">Pin to Top of Live Tab</span>
              <input
                type="checkbox"
                checked={botShowInLiveTab}
                onChange={(e) => setBotShowInLiveTab(e.target.checked)}
                className="h-4 w-4 rounded accent-amber-500"
              />
            </label>
            <div className="hb-glass-input flex items-center justify-between gap-2 rounded-xl px-3.5 py-2">
              <label htmlFor="bot-sort-order" className="text-xs font-medium text-zinc-200">
                Live Tab Order #
              </label>
              <input
                id="bot-sort-order"
                type="number"
                min={1}
                value={botSortOrder}
                onChange={(e) => setBotSortOrder(e.target.value)}
                className="w-20 rounded-lg border border-white/[0.1] bg-[#090B10] px-2.5 py-1 text-right font-mono text-xs font-semibold text-amber-300 tabular-nums focus:border-amber-500/60 focus:outline-none"
              />
            </div>
          </div>

          <label className="flex items-center justify-between gap-2 rounded-xl bg-emerald-500/15 px-3.5 py-2.5 cursor-pointer">
            <div>
              <span className="block text-xs font-semibold text-emerald-300">
                Free AI (0 Coins)
              </span>
              <span className="block text-[10px] text-emerald-200/80">
                FREE • 0 Coins chat for users
              </span>
            </div>
            <input
              type="checkbox"
              checked={botFreeAi}
              onChange={(e) => setBotFreeAi(e.target.checked)}
              className="h-4 w-4 rounded accent-emerald-400"
            />
          </label>

          <button
            type="submit"
            disabled={savingBot || uploadingAvatar}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-purple-500 transition-colors disabled:opacity-50"
          >
            {editingBotId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {savingBot
              ? 'Saving...'
              : editingBotId
                ? 'Update AI Chatbot'
                : 'Create AI Chatbot'}
          </button>
        </form>

        {/* Right Column: Live AI Chatbots List + Real Photo Pool Manager */}
        <div className="space-y-6 xl:col-span-7">
          <section className="hb-glass-card overflow-hidden rounded-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <Sparkles className="h-4 w-4 text-purple-400" />
                <h3 className="font-display text-sm font-semibold text-zinc-100">
                  Live AI Companion Chatbots ({formatNumber(aiPersonas.length)})
                </h3>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 font-mono text-xs font-bold text-emerald-300">
                  Free AI Profiles Active: {aiPersonas.filter((b) => b.isFreeAI).length}
                </span>
              </div>
              <span className="text-xs text-zinc-400">
                Active in user app
              </span>
            </div>

            {aiPersonas.length === 0 ? (
              <div className="px-6 py-14 text-center text-sm text-zinc-400">
                No AI Chatbots created yet. Use the form on the left to create your first AI
                Companion.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {aiPersonas.map((bot, idx) => {
                  const photoCount = (personaGalleries[bot.id] ?? []).length;
                  const isGallerySelected = galleryBotId === bot.id;
                  const isReordering = reorderingBotId === bot.id;
                  return (
                    <div
                      key={bot.id}
                      className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between transition-colors ${
                        isGallerySelected ? 'bg-purple-500/[0.08]' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="flex flex-col items-center gap-0.5 shrink-0 pt-0.5">
                          <button
                            type="button"
                            disabled={idx === 0 || isReordering}
                            onClick={() => void handleMoveBotOrder(idx, -1)}
                            title="Move up in Live tab"
                            aria-label={`Move ${bot.name} up`}
                            className="rounded p-1 text-zinc-400 hover:bg-white/[0.08] hover:text-amber-300 disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <span className="font-mono text-[10px] font-bold text-zinc-400 tabular-nums">
                            #{idx + 1}
                          </span>
                          <button
                            type="button"
                            disabled={idx === aiPersonas.length - 1 || isReordering}
                            onClick={() => void handleMoveBotOrder(idx, 1)}
                            title="Move down in Live tab"
                            aria-label={`Move ${bot.name} down`}
                            className="rounded p-1 text-zinc-400 hover:bg-white/[0.08] hover:text-amber-300 disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <UserAvatar
                          src={bot.photoUrl}
                          name={bot.name}
                          size="md"
                          onClick={
                            bot.photoUrl
                              ? () => onPreviewImage({ url: bot.photoUrl, caption: bot.name })
                              : undefined
                          }
                        />
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-zinc-100">{bot.name}</p>
                            {bot.isFreeAI ? (
                              <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-emerald-300">
                                FREE • 0 Coins
                              </span>
                            ) : (
                              <span className="rounded-full bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-zinc-300">
                                {appConfig.monetization.perMessageCoinCharge} Coins/msg
                              </span>
                            )}
                            <span className="font-mono text-xs text-zinc-400">
                              {bot.age}y · {bot.gender} · Voice: {bot.voiceName}
                            </span>
                          </div>
                          <p className="truncate text-xs text-zinc-400 max-w-md">
                            {bot.bio || bot.personaPrompt}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                            <span className="font-mono">{bot.id}</span>
                            {bot.tags.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-purple-300">{bot.tags.join(', ')}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleQuickToggleBot(bot, 'showInLiveTab')}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                            bot.showInLiveTab
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          <Radio className="h-3 w-3" />
                          {bot.showInLiveTab ? 'Live Tab' : 'Hidden in Live'}
                        </button>

                        {/* Prominent Free AI (0 Coins) Switch */}
                        <button
                          type="button"
                          role="switch"
                          aria-checked={bot.isFreeAI}
                          onClick={() =>
                            void toggleAiPersonaFreeMode(bot.id, !bot.isFreeAI)
                              .then(() =>
                                toast(
                                  'success',
                                  `${bot.name}: ${
                                    !bot.isFreeAI
                                      ? 'Enabled Free AI (0 Coins)'
                                      : 'Switched to Standard Paid Chat'
                                  }`
                                )
                              )
                              .catch((err) =>
                                toast('error', 'Failed to toggle Free AI mode', toSafeErrorMessage(err))
                              )
                          }
                          className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-semibold transition-all whitespace-nowrap ${
                            bot.isFreeAI
                              ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                              : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]'
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              bot.isFreeAI ? 'bg-emerald-400' : 'bg-zinc-500'
                            }`}
                          />
                          Free AI: {bot.isFreeAI ? 'ON' : 'OFF'}
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleQuickToggleBot(bot, 'isOnline')}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                            bot.isOnline
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          <Wifi className="h-3 w-3" />
                          {bot.isOnline ? 'Online' : 'Offline'}
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleQuickToggleBot(bot, 'isActive')}
                          className={`rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                            bot.isActive
                              ? 'bg-purple-500/15 text-purple-300'
                              : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          {bot.isActive ? 'Enabled' : 'Disabled'}
                        </button>

                        <button
                          type="button"
                          onClick={() => setGalleryBotId(bot.id)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                            isGallerySelected
                              ? 'bg-purple-500/25 text-purple-200'
                              : 'bg-white/[0.06] text-zinc-300 hover:text-purple-300'
                          }`}
                        >
                          <Images className="h-3.5 w-3.5" />
                          Photos ({photoCount})
                        </button>

                        <button
                          type="button"
                          onClick={() => handleEditBot(bot)}
                          aria-label={`Edit ${bot.name}`}
                          className="hb-glass-pill rounded-lg p-1.5 text-zinc-300 hover:text-amber-400"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setConfirmDeleteBot(bot)}
                          aria-label={`Delete ${bot.name}`}
                          className="hb-glass-pill rounded-lg p-1.5 text-zinc-300 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Real Photo Pool Manager (/aiPersonas/{botId}/gallery) */}
          <section className="space-y-4 rounded-2xl border border-purple-500/25 bg-[#121216] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3.5">
              <div className="flex items-center gap-2.5">
                <Images className="h-4 w-4 text-purple-400" />
                <div>
                  <h3 className="font-display text-sm font-semibold text-zinc-100">
                    Real Photo Pool Manager (
                    {selectedGalleryBot ? selectedGalleryBot.name : 'Select an AI Chatbot'})
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Gallery photos sent automatically when the AI companion shares a photo in chat.
                  </p>
                </div>
              </div>

              {aiPersonas.length > 0 && (
                <select
                  value={galleryBotId || ''}
                  onChange={(e) => setGalleryBotId(e.target.value)}
                  className="rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-1.5 text-xs font-medium text-zinc-100 focus:border-purple-500/60 focus:outline-none"
                >
                  {aiPersonas.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({(personaGalleries[b.id] ?? []).length} photos)
                    </option>
                  ))}
                </select>
              )}
            </div>

            {!galleryBotId ? (
              <div className="py-8 text-center text-xs text-zinc-500">
                Create or select an AI Chatbot above to manage its Real Photo Pool.
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <input
                    type="text"
                    value={galleryCaption}
                    onChange={(e) => setGalleryCaption(e.target.value)}
                    placeholder="Optional photo caption (e.g. evening cafe selfie)"
                    className="flex-1 rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-purple-500/60 focus:outline-none"
                  />
                  <input
                    ref={galleryFileRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleUploadGalleryPhotos}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingGallery}
                    onClick={() => galleryFileRef.current?.click()}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-500 transition-colors disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingGallery
                      ? 'Uploading photos...'
                      : 'Upload Real Photos'}
                  </button>
                </div>

                {activeGalleryPhotos.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#09090B] px-4 py-8 text-center text-xs text-zinc-500">
                    No photos uploaded to this gallery yet. Upload multiple real photos so this AI
                    Chatbot can send them in chat.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {activeGalleryPhotos.map((photo) => (
                      <div
                        key={photo.id}
                        className="group relative overflow-hidden rounded-xl border border-white/[0.08] bg-[#09090B]"
                      >
                        <img
                          src={photo.url}
                          alt={photo.caption || 'Persona gallery photo'}
                          referrerPolicy="no-referrer"
                          onClick={() =>
                            onPreviewImage({
                              url: photo.url,
                              caption: `${selectedGalleryBot?.name || galleryBotId} · ${photo.caption || 'Photo Pool'}`,
                            })
                          }
                          className="h-28 w-full object-cover cursor-pointer transition-transform group-hover:scale-105"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            void deletePersonaPhoto(galleryBotId, photo.id)
                              .then(() => toast('info', 'Photo removed from gallery'))
                              .catch((err) =>
                                toast('error', 'Failed to delete photo', toSafeErrorMessage(err))
                              )
                          }
                          aria-label="Delete photo"
                          className="absolute right-1.5 top-1.5 rounded-md bg-black/75 p-1 text-zinc-200 hover:bg-rose-600 hover:text-white transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                        {photo.caption && (
                          <div className="truncate bg-black/70 px-2 py-1 text-[10px] text-zinc-200">
                            {photo.caption}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(confirmDeleteBot)}
        title={`Delete AI Chatbot "${confirmDeleteBot?.name}"?`}
        description="This permanently removes the AI companion profile from the app."
        confirmLabel="Delete AI Chatbot"
        tone="danger"
        busy={deletingBot}
        onConfirm={() => void handleDeleteBotConfirmed()}
        onCancel={() => setConfirmDeleteBot(null)}
      />
    </div>
  );
}
