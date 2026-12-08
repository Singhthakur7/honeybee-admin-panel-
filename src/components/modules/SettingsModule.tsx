import React, { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Code2,
  Eye,
  EyeOff,
  Mic,
  Moon,
  Palette,
  RefreshCw,
  Save,
  Server,
  Settings,
  Sun,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';
import type { RawJsonTarget, ReceptionistVoiceName } from '../../types/honybee';
import { extractErrorMessage, toSafeErrorMessage } from '../../utils/apiError';

interface EnvVarStatus {
  name: string;
  required: boolean;
  configured: boolean;
  note: string;
}

interface EnvStatusResponse {
  runtime: string;
  variables: EnvVarStatus[];
  customOverridesCount: number;
  customOverrideNames: string[];
}

interface SettingsModuleProps {
  onOpenRawJson: (target: RawJsonTarget) => void;
}

export function SettingsModule({ onOpenRawJson }: SettingsModuleProps) {
  const { token } = useAuth();
  const { appConfig, saveAppConfig, saveAiBotConfig, saveReceptionistConfig, saveAppTheme } =
    useFirebaseData();
  const { toast } = useToast();

  // Vercel Environment Status State
  const [envStatus, setEnvStatus] = useState<EnvStatusResponse | null>(null);
  const [envLoading, setEnvLoading] = useState(false);
  const [envError, setEnvError] = useState<string | null>(null);

  // Global App Config State
  const [maintenanceMode, setMaintenanceMode] = useState(appConfig.maintenanceMode);
  const [maintenanceMessage, setMaintenanceMessage] = useState(appConfig.maintenanceMessage);
  const [welcomeBonusCoins, setWelcomeBonusCoins] = useState(String(appConfig.welcomeBonusCoins));
  const [referralRewardCoins, setReferralRewardCoins] = useState(
    String(appConfig.referralRewardCoins)
  );
  const [voiceCallCoinsPerMin, setVoiceCallCoinsPerMin] = useState(
    String(appConfig.voiceCallCoinsPerMin)
  );
  const [videoCallCoinsPerMin, setVideoCallCoinsPerMin] = useState(
    String(appConfig.videoCallCoinsPerMin)
  );
  const [minAppVersion, setMinAppVersion] = useState(appConfig.minAppVersion);
  const [forceUpdate, setForceUpdate] = useState(appConfig.forceUpdate);
  const [appDownloadUrl, setAppDownloadUrl] = useState(appConfig.appDownloadUrl);
  const [supportEmail, setSupportEmail] = useState(appConfig.supportEmail);
  const [supportWhatsapp, setSupportWhatsapp] = useState(appConfig.supportWhatsapp);
  const [privacyPolicyUrl, setPrivacyPolicyUrl] = useState(appConfig.privacyPolicyUrl);
  const [savingConfig, setSavingConfig] = useState(false);

  // AI Companion Chatbot Control State (/appConfig/aiBot)
  const [aiEnabled, setAiEnabled] = useState(appConfig.aiBot.enabled);
  const [aiAutoGreet, setAiAutoGreet] = useState(appConfig.aiBot.autoGreetOnLogin);
  const [aiBaseUrl, setAiBaseUrl] = useState(appConfig.aiBot.apiBaseUrl);
  const [aiApiKey, setAiApiKey] = useState(appConfig.aiBot.apiKey);
  const [aiModel, setAiModel] = useState(appConfig.aiBot.model);
  const [showAiKey, setShowAiKey] = useState(false);
  const [savingAi, setSavingAi] = useState(false);

  // AI Voice Receptionist State (/appConfig/receptionist)
  const [recEnabled, setRecEnabled] = useState(appConfig.receptionist.enabled);
  const [recGeminiApiKey, setRecGeminiApiKey] = useState(appConfig.receptionist.geminiApiKey);
  const [showRecKey, setShowRecKey] = useState(false);
  const [recVoiceName, setRecVoiceName] = useState<ReceptionistVoiceName>(
    appConfig.receptionist.voiceName
  );
  const [recMaxSeconds, setRecMaxSeconds] = useState(
    String(appConfig.receptionist.maxSessionSeconds)
  );
  const [recCustomNotes, setRecCustomNotes] = useState(appConfig.receptionist.customNotes);
  const [savingRec, setSavingRec] = useState(false);

  // App Theme Control State (/appConfig/theme)
  const [defaultTheme, setDefaultTheme] = useState<'dark' | 'light'>(appConfig.theme.defaultTheme);
  const [allowUserThemeSwitch, setAllowUserThemeSwitch] = useState(
    appConfig.theme.allowUserThemeSwitch
  );
  const [savingTheme, setSavingTheme] = useState(false);

  const loadEnvStatus = useCallback(async () => {
    if (!token) return;
    setEnvLoading(true);
    setEnvError(null);
    try {
      const res = await fetch('/api/env-status', {
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        throw new Error('Environment status endpoint is not reachable on server.');
      }
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(extractErrorMessage(data, res.status));
      }
      setEnvStatus(data as EnvStatusResponse);
    } catch (err) {
      setEnvError(toSafeErrorMessage(err, 'Unable to check server environment.'));
    } finally {
      setEnvLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadEnvStatus();
  }, [loadEnvStatus]);

  useEffect(() => {
    setMaintenanceMode(appConfig.maintenanceMode);
    setMaintenanceMessage(appConfig.maintenanceMessage);
    setWelcomeBonusCoins(String(appConfig.welcomeBonusCoins));
    setReferralRewardCoins(String(appConfig.referralRewardCoins));
    setVoiceCallCoinsPerMin(String(appConfig.voiceCallCoinsPerMin));
    setVideoCallCoinsPerMin(String(appConfig.videoCallCoinsPerMin));
    setMinAppVersion(appConfig.minAppVersion);
    setForceUpdate(appConfig.forceUpdate);
    setAppDownloadUrl(appConfig.appDownloadUrl);
    setSupportEmail(appConfig.supportEmail);
    setSupportWhatsapp(appConfig.supportWhatsapp);
    setPrivacyPolicyUrl(appConfig.privacyPolicyUrl);

    setAiEnabled(appConfig.aiBot.enabled);
    setAiAutoGreet(appConfig.aiBot.autoGreetOnLogin);
    setAiBaseUrl(appConfig.aiBot.apiBaseUrl);
    setAiApiKey(appConfig.aiBot.apiKey);
    setAiModel(appConfig.aiBot.model);

    setRecEnabled(appConfig.receptionist.enabled);
    setRecGeminiApiKey(appConfig.receptionist.geminiApiKey);
    setRecVoiceName(appConfig.receptionist.voiceName);
    setRecMaxSeconds(String(appConfig.receptionist.maxSessionSeconds));
    setRecCustomNotes(appConfig.receptionist.customNotes);

    setDefaultTheme(appConfig.theme.defaultTheme);
    setAllowUserThemeSwitch(appConfig.theme.allowUserThemeSwitch);
  }, [appConfig]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      await saveAppConfig({
        maintenanceMode,
        maintenanceMessage: maintenanceMessage.trim(),
        welcomeBonusCoins: Math.max(0, Math.round(Number(welcomeBonusCoins) || 0)),
        referralRewardCoins: Math.max(0, Math.round(Number(referralRewardCoins) || 0)),
        voiceCallCoinsPerMin: Math.max(0, Math.round(Number(voiceCallCoinsPerMin) || 0)),
        videoCallCoinsPerMin: Math.max(0, Math.round(Number(videoCallCoinsPerMin) || 0)),
        minAppVersion: minAppVersion.trim() || '1.0.0',
        forceUpdate,
        appDownloadUrl: appDownloadUrl.trim(),
        supportEmail: supportEmail.trim(),
        supportWhatsapp: supportWhatsapp.trim(),
        privacyPolicyUrl: privacyPolicyUrl.trim(),
      });
      toast('success', 'App settings saved', 'Written cleanly to /appConfig in Firebase.');
    } catch (err) {
      toast('error', 'Failed to save config', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveAiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAi(true);
    try {
      await saveAiBotConfig({
        enabled: aiEnabled,
        autoGreetOnLogin: aiAutoGreet,
        apiBaseUrl: aiBaseUrl.trim() || 'https://api.groq.com/openai/v1/chat/completions',
        apiKey: aiApiKey.trim(),
        model: aiModel.trim() || 'llama-3.3-70b-versatile',
      });
      toast(
        'success',
        'AI Companion config saved',
        'Updated /appConfig/aiBot in Firebase Realtime Database.'
      );
    } catch (err) {
      toast('error', 'Failed to save AI config', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingAi(false);
    }
  };

  const handleSaveTheme = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTheme(true);
    try {
      await saveAppTheme({
        defaultTheme,
        allowUserThemeSwitch,
      });
      toast('success', 'App theme settings saved', 'Synced live to /appConfig/theme in Firebase.');
    } catch (err) {
      toast('error', 'Failed to save theme', toSafeErrorMessage(err, 'Unable to update theme.'));
    } finally {
      setSavingTheme(false);
    }
  };

  const handleSaveReceptionist = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRec(true);
    try {
      const parsedMax = Number(recMaxSeconds);
      const maxSessionSeconds =
        Number.isFinite(parsedMax) && parsedMax > 0 ? Math.round(parsedMax) : 180;
      await saveReceptionistConfig({
        enabled: recEnabled,
        geminiApiKey: recGeminiApiKey.trim(),
        voiceName: recVoiceName,
        maxSessionSeconds,
        customNotes: recCustomNotes.trim(),
      });
      toast(
        'success',
        'AI Voice Receptionist saved',
        'Synced live to /appConfig/receptionist in Firebase.'
      );
    } catch (err) {
      toast(
        'error',
        'Failed to save receptionist config',
        toSafeErrorMessage(err, 'Unable to update /appConfig/receptionist.')
      );
    } finally {
      setSavingRec(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-100">
            App Settings, Theme &amp; Voice Receptionist
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Control the default app theme, AI Companion and AI Voice Receptionist settings,
            maintenance mode, welcome bonus coins, and support contact links. Changes apply
            immediately in the user&apos;s app.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onOpenRawJson({
              title: 'Global App Config',
              path: 'appConfig',
              data: appConfig.raw,
            })
          }
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#121216] px-3.5 py-2 text-xs font-medium text-zinc-300 hover:text-amber-400 transition-colors self-start sm:self-auto"
        >
          <Code2 className="h-3.5 w-3.5" />
          Advanced Data View
        </button>
      </div>

      {/* Read-Only Vercel Environment Status Box */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121216] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3.5">
          <div className="flex items-center gap-2.5">
            <Server className="h-4 w-4 text-amber-400" />
            <div>
              <h3 className="font-display text-sm font-semibold text-zinc-100">
                Vercel Environment Status
              </h3>
              <p className="text-xs text-zinc-500">
                Read-only verification of server variables (values are never exposed)
                {envStatus ? ` · ${envStatus.runtime}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={envLoading}
            onClick={() => void loadEnvStatus()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-zinc-100 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${envLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {envError ? (
          <p className="text-xs text-rose-400">{envError}</p>
        ) : !envStatus ? (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-10 animate-pulse rounded-xl bg-white/[0.04]" />
            ))}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {envStatus.variables.map((item) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#09090B] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs text-zinc-200">{item.name}</p>
                    <p className="truncate text-[11px] text-zinc-500">{item.note}</p>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 text-xs font-medium whitespace-nowrap ${
                      item.configured
                        ? 'text-emerald-400'
                        : item.required
                          ? 'text-rose-400'
                          : 'text-zinc-500'
                    }`}
                  >
                    {item.configured ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Set
                      </>
                    ) : (
                      <>
                        <XCircle className="h-3.5 w-3.5" />
                        {item.required ? 'Missing' : 'Default'}
                      </>
                    )}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-zinc-500">
              <span>
                Custom <span className="font-mono text-zinc-300">HONEYBEE_*</span> /{' '}
                <span className="font-mono text-zinc-300">VITE_*</span> overrides detected:{' '}
                <span className="font-mono font-semibold text-amber-400 tabular-nums">
                  {envStatus.customOverridesCount}
                </span>
              </span>
              {envStatus.customOverrideNames.length > 0 && (
                <span className="font-mono text-[11px] text-zinc-400 truncate max-w-md">
                  {envStatus.customOverrideNames.join(', ')}
                </span>
              )}
            </div>
          </>
        )}
      </section>

      {/* App Theme Control Card (/appConfig/theme) */}
      <form
        onSubmit={handleSaveTheme}
        className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#121216] p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/12 text-amber-400">
              <Palette className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-base font-semibold text-zinc-100">
                App Theme Control (Light / Dark Mode)
              </h3>
              <p className="text-xs text-zinc-400">
                Choose the default appearance of the HoneyBee Android app and whether users can
                switch themes.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onOpenRawJson({
                title: 'App Theme Config (/appConfig/theme)',
                path: 'appConfig/theme',
                data: appConfig.theme,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-amber-400"
          >
            <Code2 className="h-3.5 w-3.5" />
            Raw JSON
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-white/[0.07] bg-[#09090B] p-4 space-y-2.5">
            <p className="text-xs font-medium text-zinc-300">Default Android App Theme</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDefaultTheme('dark')}
                className={`inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                  defaultTheme === 'dark'
                    ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                    : 'border-white/[0.08] bg-[#121216] text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                Dark Mode
              </button>
              <button
                type="button"
                onClick={() => setDefaultTheme('light')}
                className={`inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                  defaultTheme === 'light'
                    ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                    : 'border-white/[0.08] bg-[#121216] text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                Light Mode
              </button>
            </div>
          </div>

          <label className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.07] bg-[#09090B] px-4 py-3 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-zinc-100">Allow User Theme Switch</p>
              <p className="text-xs text-zinc-500">
                Let HoneyBee Android users switch between Light and Dark themes
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={allowUserThemeSwitch}
              onClick={() => setAllowUserThemeSwitch((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                allowUserThemeSwitch ? 'bg-amber-500' : 'bg-zinc-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  allowUserThemeSwitch ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingTheme}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {savingTheme ? 'Saving...' : 'Save App Theme'}
          </button>
        </div>
      </form>

      {/* AI Companion Chatbot Control Card (/appConfig/aiBot) */}
      <form
        onSubmit={handleSaveAiConfig}
        className="space-y-5 rounded-2xl border border-purple-500/25 bg-[#121216] p-6"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-white/[0.06] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-purple-500/30 bg-purple-500/15 text-purple-300">
              <Bot className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-base font-semibold text-zinc-100">
                AI Companion Chatbot Control
              </h3>
              <p className="text-xs text-zinc-400">
                Turn AI companion replies on or off, enable instant welcome greetings, and update
                the AI provider key.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              onOpenRawJson({
                title: 'AI Companion Config (/appConfig/aiBot)',
                path: 'appConfig/aiBot',
                data: appConfig.aiBot,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-purple-300 self-start sm:self-auto"
          >
            <Code2 className="h-3.5 w-3.5" />
            Raw JSON
          </button>
        </div>

        {/* Toggle switches */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.07] bg-[#09090B] px-4 py-3 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-zinc-100">Enable AI Companion</p>
              <p className="text-xs text-zinc-500">Allow AI companion replies inside HoneyBee</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={aiEnabled}
              onClick={() => setAiEnabled((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                aiEnabled ? 'bg-purple-500' : 'bg-zinc-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  aiEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </label>

          <label className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.07] bg-[#09090B] px-4 py-3 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-zinc-100">Auto-Greet on Login / Mood Select</p>
              <p className="text-xs text-zinc-500">Send instant first welcome message automatically</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={aiAutoGreet}
              onClick={() => setAiAutoGreet((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                aiAutoGreet ? 'bg-purple-500' : 'bg-zinc-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  aiAutoGreet ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs text-zinc-400">API Base URL</label>
            <input
              type="url"
              required
              value={aiBaseUrl}
              onChange={(e) => setAiBaseUrl(e.target.value)}
              placeholder="https://api.groq.com/openai/v1/chat/completions"
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-purple-500/60 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-zinc-400">Model Identifier</label>
            <input
              type="text"
              required
              value={aiModel}
              onChange={(e) => setAiModel(e.target.value)}
              placeholder="llama-3.3-70b-versatile"
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-purple-500/60 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs text-zinc-400">
            Provider API Key (stored in /appConfig/aiBot/apiKey)
          </label>
          <div className="relative">
            <input
              type={showAiKey ? 'text' : 'password'}
              value={aiApiKey}
              onChange={(e) => setAiApiKey(e.target.value)}
              placeholder="Paste Groq / OpenAI-compatible API key to save to Firebase"
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] py-2.5 pl-3.5 pr-11 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-purple-500/60 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowAiKey((v) => !v)}
              aria-label={showAiKey ? 'Hide API key' : 'Show API key'}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-500 hover:text-zinc-200"
            >
              {showAiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={savingAi}
            className="inline-flex items-center gap-2 rounded-xl bg-purple-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-purple-400 transition-colors disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {savingAi ? 'Saving AI Config...' : 'Save AI Config'}
          </button>
        </div>
      </form>

      {/* AI Voice Receptionist Card (/appConfig/receptionist) */}
      <form
        onSubmit={handleSaveReceptionist}
        className="space-y-4 rounded-2xl border border-amber-500/25 bg-[#121216] p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-white/[0.06] pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/12 text-amber-400">
              <Mic className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-base font-semibold text-zinc-100">
                AI Voice Receptionist
              </h3>
              <p className="text-xs text-zinc-400">
                Configure the live AI voice receptionist that greets users and announces current
                offers or support details.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-auto">
            <label className="inline-flex items-center gap-2.5 rounded-lg border border-white/[0.08] bg-[#09090B] px-3 py-1.5 cursor-pointer">
              <span className="text-xs font-medium text-zinc-200">
                {recEnabled ? 'Enabled' : 'Disabled'}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={recEnabled}
                aria-label="Enable AI Voice Receptionist"
                onClick={() => setRecEnabled((v) => !v)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  recEnabled ? 'bg-amber-500' : 'bg-zinc-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    recEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </label>

            <button
              type="button"
              onClick={() =>
                onOpenRawJson({
                  title: 'AI Voice Receptionist (/appConfig/receptionist)',
                  path: 'appConfig/receptionist',
                  data: appConfig.receptionist,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-amber-400"
            >
              <Code2 className="h-3.5 w-3.5" />
              Raw JSON
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <div className="md:col-span-2">
            <label className="mb-1.5 block text-xs text-zinc-400">
              Gemini API Key (saved to /appConfig/receptionist/geminiApiKey)
            </label>
            <div className="relative">
              <input
                type={showRecKey ? 'text' : 'password'}
                value={recGeminiApiKey}
                onChange={(e) => setRecGeminiApiKey(e.target.value)}
                placeholder="Paste Gemini API key for Voice Receptionist"
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] py-2 pl-3.5 pr-10 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowRecKey((v) => !v)}
                aria-label={showRecKey ? 'Hide Gemini API key' : 'Show Gemini API key'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-500 hover:text-zinc-200"
              >
                {showRecKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-zinc-400">Voice Name</label>
            <select
              value={recVoiceName}
              onChange={(e) => setRecVoiceName(e.target.value as ReceptionistVoiceName)}
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2 text-xs font-medium text-zinc-100 focus:border-amber-500/60 focus:outline-none"
            >
              <option value="Kore">Kore (Default)</option>
              <option value="Aoede">Aoede</option>
              <option value="Puck">Puck</option>
              <option value="Charon">Charon</option>
              <option value="Fenrir">Fenrir</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-zinc-400">Max Session (Seconds)</label>
            <input
              type="number"
              min={15}
              step={1}
              value={recMaxSeconds}
              onChange={(e) => setRecMaxSeconds(e.target.value)}
              placeholder="180"
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3 py-2 font-mono text-xs text-zinc-100 focus:border-amber-500/60 focus:outline-none tabular-nums"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs text-zinc-400">
            Custom Receptionist Notes (offers, support WhatsApp, special announcements)
          </label>
          <textarea
            rows={3}
            value={recCustomNotes}
            onChange={(e) => setRecCustomNotes(e.target.value)}
            placeholder="e.g. Weekend 20% bonus on coin packs, WhatsApp support: +91 98765 43210, special festival gift drops active now..."
            className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none resize-y"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingRec}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {savingRec ? 'Saving Receptionist...' : 'Save Voice Receptionist'}
          </button>
        </div>
      </form>

      {/* Main /appConfig Form */}
      <form
        onSubmit={handleSaveConfig}
        className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#121216] p-6"
      >
        {/* Maintenance Controls */}
        <div className="space-y-4 border-b border-white/[0.06] pb-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Settings className="h-4 w-4 text-amber-400" />
              <h3 className="font-display text-base font-semibold text-zinc-100">
                Maintenance Mode
              </h3>
            </div>
            <label className="inline-flex items-center gap-2.5 text-sm font-medium text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={maintenanceMode}
                onChange={(e) => setMaintenanceMode(e.target.checked)}
                className="h-4 w-4 rounded border-white/20 bg-[#09090B] accent-amber-500"
              />
              {maintenanceMode ? 'Maintenance Active' : 'App Live'}
            </label>
          </div>
          <div>
            <label className="mb-1.5 block text-xs text-zinc-400">Maintenance Message</label>
            <input
              type="text"
              value={maintenanceMessage}
              onChange={(e) => setMaintenanceMessage(e.target.value)}
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none"
            />
          </div>
        </div>

        {/* Coin Economy & Call Rates */}
        <div className="space-y-4 border-b border-white/[0.06] pb-6">
          <h3 className="font-display text-base font-semibold text-zinc-100">
            Coin Rewards &amp; Call Rates
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-xs text-zinc-400">Welcome Bonus Coins</label>
              <input
                type="number"
                min={0}
                value={welcomeBonusCoins}
                onChange={(e) => setWelcomeBonusCoins(e.target.value)}
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 font-mono text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs text-zinc-400">Referral Reward Coins</label>
              <input
                type="number"
                min={0}
                value={referralRewardCoins}
                onChange={(e) => setReferralRewardCoins(e.target.value)}
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 font-mono text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs text-zinc-400">Voice Call Coins / Min</label>
              <input
                type="number"
                min={0}
                value={voiceCallCoinsPerMin}
                onChange={(e) => setVoiceCallCoinsPerMin(e.target.value)}
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 font-mono text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs text-zinc-400">Video Call Coins / Min</label>
              <input
                type="number"
                min={0}
                value={videoCallCoinsPerMin}
                onChange={(e) => setVideoCallCoinsPerMin(e.target.value)}
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 font-mono text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* App Version & Force Update */}
        <div className="space-y-4 border-b border-white/[0.06] pb-6">
          <div className="flex items-center justify-between gap-4">
            <h3 className="font-display text-base font-semibold text-zinc-100">
              App Version &amp; Update Gate
            </h3>
            <label className="inline-flex items-center gap-2.5 text-sm font-medium text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={forceUpdate}
                onChange={(e) => setForceUpdate(e.target.checked)}
                className="h-4 w-4 rounded border-white/20 bg-[#09090B] accent-amber-500"
              />
              Force Update Required
            </label>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs text-zinc-400">Minimum App Version</label>
              <input
                type="text"
                value={minAppVersion}
                onChange={(e) => setMinAppVersion(e.target.value)}
                placeholder="1.0.0"
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 font-mono text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs text-zinc-400">
                Play Store / APK Download Link
              </label>
              <input
                type="url"
                value={appDownloadUrl}
                onChange={(e) => setAppDownloadUrl(e.target.value)}
                placeholder="https://play.google.com/store/apps/details?id=com.honybee"
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Support & Legal */}
        <div className="space-y-4">
          <h3 className="font-display text-base font-semibold text-zinc-100">
            Support &amp; Privacy Links
          </h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs text-zinc-400">Support Contact Email</label>
              <input
                type="email"
                value={supportEmail}
                onChange={(e) => setSupportEmail(e.target.value)}
                placeholder="support@honeybee.com"
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs text-zinc-400">Support WhatsApp Number</label>
              <input
                type="text"
                value={supportWhatsapp}
                onChange={(e) => setSupportWhatsapp(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 font-mono text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs text-zinc-400">Privacy Policy URL</label>
              <input
                type="url"
                value={privacyPolicyUrl}
                onChange={(e) => setPrivacyPolicyUrl(e.target.value)}
                placeholder="https://honeybee.com/privacy"
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 focus:border-amber-500/60 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={savingConfig}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {savingConfig ? 'Saving to Firebase...' : 'Save Global Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
