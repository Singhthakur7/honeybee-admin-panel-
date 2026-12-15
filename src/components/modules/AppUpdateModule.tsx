import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onValue, push, ref, remove, set } from 'firebase/database';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileArchive,
  History,
  Rocket,
  ShieldAlert,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { db } from '../../firebase';
import type { AppUpdateHistoryItem, AppUpdateRelease } from '../../types/honybee';
import { formatTimestamp, isRecord } from '../../utils/adapters';
import { ConfirmModal } from '../ui/ConfirmModal';

// ============================================================
// Supabase Storage Config (Used ONLY for direct .apk uploads)
// ============================================================
function pickNonPlaceholder(candidates: Array<unknown>, fallback: string): string {
  for (const candidate of candidates) {
    if (typeof candidate === 'string') {
      const trimmed = candidate.trim();
      if (trimmed && !trimmed.startsWith('PASTE_YOUR_')) {
        return trimmed;
      }
    }
  }
  return fallback;
}

const viteEnvMap = (import.meta as unknown as { env?: Record<string, unknown> }).env ?? {};
const nodeEnvMap =
  typeof process !== 'undefined' && process && typeof process.env === 'object'
    ? (process.env as Record<string, unknown>)
    : {};

const SUPABASE_URL = pickNonPlaceholder(
  [
    import.meta.env.VITE_SUPABASE_URL,
    viteEnvMap.NEXT_PUBLIC_SUPABASE_URL,
    viteEnvMap.REACT_APP_SUPABASE_URL,
    nodeEnvMap.VITE_SUPABASE_URL,
    nodeEnvMap.NEXT_PUBLIC_SUPABASE_URL,
    nodeEnvMap.REACT_APP_SUPABASE_URL,
  ],
  'https://tnopmyzwewtttqkgzcte.supabase.co'
);
const SUPABASE_ANON_KEY = pickNonPlaceholder(
  [
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    import.meta.env.VITE_SUPABASE_ANON_KEY,
    viteEnvMap.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    viteEnvMap.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    viteEnvMap.REACT_APP_SUPABASE_ANON_KEY,
    nodeEnvMap.VITE_SUPABASE_PUBLISHABLE_KEY,
    nodeEnvMap.VITE_SUPABASE_ANON_KEY,
    nodeEnvMap.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    nodeEnvMap.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    nodeEnvMap.REACT_APP_SUPABASE_ANON_KEY,
  ],
  'sb_publishable_TwBW9kNEvweOMeOD1XUoLg_rn2_dIzi'
);
const SUPABASE_APK_BUCKET = pickNonPlaceholder(
  [
    import.meta.env.VITE_SUPABASE_APK_BUCKET,
    viteEnvMap.NEXT_PUBLIC_SUPABASE_APK_BUCKET,
    nodeEnvMap.VITE_SUPABASE_APK_BUCKET,
    nodeEnvMap.NEXT_PUBLIC_SUPABASE_APK_BUCKET,
  ],
  'apk-releases'
);

const APK_MIME_TYPE = 'application/vnd.android.package-archive';
const SUPABASE_FREE_MAX_BYTES = 50 * 1024 * 1024; // 50 MB

interface FirebaseApkReleasePayload {
  version_code: number;
  version_name: string;
  apk_url: string;
  release_notes: string;
  force_update: boolean;
  updated_at: number;
}

function parseRelease(raw: unknown): AppUpdateRelease | null {
  if (!isRecord(raw)) return null;

  const rawCode = raw.version_code ?? raw.versionCode;
  const rawName = raw.version_name ?? raw.versionName;
  const rawUrl = raw.apk_url ?? raw.apkUrl;
  const rawNotes = raw.release_notes ?? raw.releaseNotes;
  const rawForce = raw.force_update ?? raw.forceUpdate;
  const rawUpdatedAt = raw.updated_at ?? raw.updatedAt;

  const versionCode = Number(rawCode);
  const versionName = typeof rawName === 'string' ? rawName : '';
  const apkUrl = typeof rawUrl === 'string' ? rawUrl : '';

  if (!Number.isFinite(versionCode) && !versionName && !apkUrl) return null;

  return {
    versionCode: Number.isFinite(versionCode) ? Math.round(versionCode) : 0,
    versionName,
    apkUrl,
    releaseNotes: typeof rawNotes === 'string' ? rawNotes : '',
    forceUpdate: Boolean(rawForce),
    updatedAt: Number.isFinite(Number(rawUpdatedAt)) ? Number(rawUpdatedAt) : 0,
  };
}

function formatSizeMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isValidApkFile(file: File): boolean {
  const lowerName = file.name.trim().toLowerCase();
  const hasApkExtension = lowerName.endsWith('.apk');
  const hasApkMime = file.type === APK_MIME_TYPE;
  return file.size > 0 && (hasApkExtension || hasApkMime);
}

function sanitizeVersionSegment(rawVersionName: string): string {
  const cleaned = rawVersionName
    .trim()
    .replace(/^v+/i, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'release';
}

function formatSupabaseUploadError(status: number, responseText: string): string {
  let detail = '';
  const trimmedText = (responseText || '').trim();
  if (trimmedText) {
    try {
      const parsed = JSON.parse(trimmedText) as Record<string, unknown>;
      const msg =
        (typeof parsed.message === 'string' && parsed.message.trim()) ||
        (typeof parsed.error === 'string' && parsed.error.trim()) ||
        (typeof parsed.error_description === 'string' && parsed.error_description.trim()) ||
        '';
      const errCode =
        typeof parsed.error === 'string' && parsed.error.trim() && parsed.error.trim() !== msg
          ? `${parsed.error.trim()}: `
          : '';
      detail = msg ? `${errCode}${msg}` : trimmedText.slice(0, 240);
    } catch {
      detail = trimmedText.slice(0, 240);
    }
  }
  const statusLabel = status > 0 ? `HTTP ${status}` : 'Network Error';
  return detail
    ? `Upload failed (${statusLabel}): ${detail}`
    : `Upload failed (${statusLabel}). Please check bucket permissions/size limit or paste a direct download link below.`;
}

export function AppUpdateModule() {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);

  // Live release & history state
  const [liveRelease, setLiveRelease] = useState<AppUpdateRelease | null>(null);
  const [loadingLive, setLoadingLive] = useState(true);
  const [history, setHistory] = useState<AppUpdateHistoryItem[]>([]);

  // Direct APK upload state
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadedBytes, setUploadedBytes] = useState(0);
  const [uploadedUrl, setUploadedUrl] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Release form state
  const [versionCode, setVersionCode] = useState('');
  const [versionName, setVersionName] = useState('');
  const [releaseNotes, setReleaseNotes] = useState('');
  const [forceUpdate, setForceUpdate] = useState(true);
  const [apkUrl, setApkUrl] = useState('');
  const [publishing, setPublishing] = useState(false);

  // History deletion modal state
  const [deleteTarget, setDeleteTarget] = useState<AppUpdateHistoryItem | null>(null);
  const [deletingHistory, setDeletingHistory] = useState(false);

  // Real-time listeners for live release and release history
  useEffect(() => {
    const liveRef = ref(db, 'app_update');
    const historyRef = ref(db, 'app_update_history');

    const unsubLive = onValue(
      liveRef,
      (snap) => {
        setLiveRelease(parseRelease(snap.val()));
        setLoadingLive(false);
      },
      () => {
        setLoadingLive(false);
        toast('error', 'Could not load current release', 'Please check your connection and try again.');
      }
    );

    const unsubHistory = onValue(
      historyRef,
      (snap) => {
        const val = snap.val();
        if (!isRecord(val)) {
          setHistory([]);
          return;
        }
        const items: AppUpdateHistoryItem[] = [];
        for (const [id, entry] of Object.entries(val)) {
          const parsed = parseRelease(entry);
          if (parsed) {
            items.push({ id, ...parsed });
          }
        }
        items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        setHistory(items);
      },
      () => {
        // Keep history empty if unavailable
      }
    );

    return () => {
      unsubLive();
      unsubHistory();
    };
  }, [toast]);

  // Abort active upload cleanly if user leaves this screen
  useEffect(() => {
    return () => {
      if (xhrRef.current) {
        xhrRef.current.abort();
        xhrRef.current = null;
      }
    };
  }, []);

  const activeHistoryId = useMemo(() => {
    if (!liveRelease) return null;
    const exactMatch = history.find(
      (item) =>
        item.versionCode === liveRelease.versionCode &&
        item.apkUrl === liveRelease.apkUrl &&
        item.updatedAt === liveRelease.updatedAt
    );
    if (exactMatch) return exactMatch.id;

    const versionMatch = history.find(
      (item) =>
        item.versionCode === liveRelease.versionCode && item.apkUrl === liveRelease.apkUrl
    );
    return versionMatch?.id ?? null;
  }, [history, liveRelease]);

  const minAllowedVersionCode = liveRelease ? liveRelease.versionCode + 1 : 1;
  const isUploadedReady = Boolean(uploadedUrl && apkUrl.trim() === uploadedUrl);
  const isOver50Mb = Boolean(selectedFile && selectedFile.size > SUPABASE_FREE_MAX_BYTES);

  const acceptApkFile = (file: File | null) => {
    if (!file) return;
    if (!isValidApkFile(file)) {
      const msg = 'Please select a valid Android APK file (.apk).';
      setUploadError(msg);
      toast('error', 'Unsupported file', msg);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }
    setSelectedFile(file);
    setUploadProgress(0);
    setUploadedBytes(0);
    setUploadedUrl('');
    setUploadedFileName('');
    setUploadError(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    acceptApkFile(file);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!uploading) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (uploading) return;
    const file = e.dataTransfer.files?.[0] ?? null;
    acceptApkFile(file);
  };

  const handleClearSelectedFile = () => {
    if (uploading) return;
    setSelectedFile(null);
    setUploadProgress(0);
    setUploadedBytes(0);
    setUploadError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleCancelUpload = () => {
    if (xhrRef.current) {
      xhrRef.current.abort();
      xhrRef.current = null;
    }
  };

  const handleUploadApkToSupabase = () => {
    if (!selectedFile) {
      toast('error', 'Select an APK file first');
      return;
    }
    if (!isValidApkFile(selectedFile)) {
      const msg = 'Only valid Android APK files can be uploaded.';
      setUploadError(msg);
      toast('error', 'Unsupported file', msg);
      return;
    }

    const baseUrl = SUPABASE_URL.trim().replace(/\/+$/, '');
    const apiKey = SUPABASE_ANON_KEY.trim();
    const bucket = SUPABASE_APK_BUCKET.trim() || 'apk-releases';

    if (!baseUrl.startsWith('https://') || !apiKey) {
      const msg =
        'Supabase Storage URL or key is missing. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, or paste a direct download link below.';
      setUploadError(msg);
      toast('error', 'Upload unavailable', msg);
      return;
    }

    const cleanVersionName = sanitizeVersionSegment(versionName);
    const cleanBuildNumber =
      versionCode.trim().replace(/[^a-zA-Z0-9_-]+/g, '') || String(Date.now());
    const fileName = `honeybee-v${cleanVersionName}-b${cleanBuildNumber}.apk`;
    const uploadEndpoint = `${baseUrl}/storage/v1/object/${bucket}/${fileName}`;
    const publicDownloadUrl = `${baseUrl}/storage/v1/object/public/${bucket}/${fileName}`;

    setUploading(true);
    setUploadProgress(0);
    setUploadedBytes(0);
    setUploadedUrl('');
    setUploadedFileName('');
    setUploadError(null);

    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;

    xhr.upload.onprogress = (event: ProgressEvent<EventTarget>) => {
      if (event.lengthComputable && event.total > 0) {
        setUploadedBytes(event.loaded);
        const pct = Math.min(100, Math.max(0, Math.round((event.loaded / event.total) * 100)));
        setUploadProgress(pct);
      }
    };

    xhr.onload = () => {
      xhrRef.current = null;
      setUploading(false);

      if (xhr.status === 200 || xhr.status === 201) {
        setUploadProgress(100);
        setUploadedBytes(selectedFile.size);
        setApkUrl(publicDownloadUrl);
        setUploadedUrl(publicDownloadUrl);
        setUploadedFileName(selectedFile.name);
        setUploadError(null);
        toast(
          'success',
          'APK uploaded & download link filled!',
          `${selectedFile.name} (${formatSizeMb(selectedFile.size)}) is ready to publish.`
        );
      } else {
        setUploadProgress(0);
        setUploadedBytes(0);
        const detail = formatSupabaseUploadError(xhr.status, xhr.responseText);
        setUploadError(detail);
        toast('error', `APK upload failed (HTTP ${xhr.status})`, detail);
      }
    };

    xhr.onerror = () => {
      xhrRef.current = null;
      setUploading(false);
      setUploadProgress(0);
      setUploadedBytes(0);
      const detail =
        'Upload failed (Network / CORS error). Could not reach Supabase Storage directly — check internet connection or bucket CORS/policies.';
      setUploadError(detail);
      toast('error', 'APK upload failed', detail);
    };

    xhr.onabort = () => {
      xhrRef.current = null;
      setUploading(false);
      setUploadProgress(0);
      setUploadedBytes(0);
      toast('info', 'APK upload canceled');
    };

    xhr.open('POST', uploadEndpoint, true);
    xhr.setRequestHeader('apikey', apiKey);
    xhr.setRequestHeader('Authorization', `Bearer ${apiKey}`);
    xhr.setRequestHeader('x-upsert', 'true');
    xhr.setRequestHeader('Content-Type', APK_MIME_TYPE);
    xhr.send(selectedFile);
  };

  const handleCopyUrl = async (url: string) => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast('info', 'Download link copied');
    } catch {
      toast('error', 'Could not copy link');
    }
  };

  const handlePrefillFromLive = () => {
    if (!liveRelease) return;
    setVersionCode(String(liveRelease.versionCode + 1));
    setVersionName(liveRelease.versionName);
    setReleaseNotes(liveRelease.releaseNotes);
    setForceUpdate(liveRelease.forceUpdate);
    setApkUrl(liveRelease.apkUrl);
    setUploadedUrl('');
    setUploadedFileName('');
    setUploadError(null);
    toast('info', `Form prepared for Build #${liveRelease.versionCode + 1}`);
  };

  const handleApkUrlChange = (value: string) => {
    setApkUrl(value);
    if (uploadedUrl && value.trim() !== uploadedUrl) {
      setUploadedUrl('');
      setUploadedFileName('');
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedCode = versionCode.trim();
    const parsedCode = Number(trimmedCode);
    if (!/^\d+$/.test(trimmedCode) || !Number.isInteger(parsedCode) || parsedCode <= 0) {
      toast('error', 'Enter a valid whole number for Version Code (e.g., 2, 3, 4)');
      return;
    }

    if (liveRelease && parsedCode <= liveRelease.versionCode) {
      toast(
        'error',
        `Version Code must be higher than ${liveRelease.versionCode}`,
        `Enter ${liveRelease.versionCode + 1} or higher so users receive this update.`
      );
      return;
    }

    const trimmedName = versionName.trim();
    if (!trimmedName) {
      toast('error', 'Enter a Version Name (e.g., 1.0.2)');
      return;
    }

    const trimmedUrl = apkUrl.trim();
    if (!trimmedUrl.startsWith('https://')) {
      toast('error', 'Enter a secure download link starting with https://');
      return;
    }

    const payload: FirebaseApkReleasePayload = {
      version_code: parsedCode,
      version_name: trimmedName,
      apk_url: trimmedUrl,
      release_notes: releaseNotes.trim(),
      force_update: Boolean(forceUpdate),
      updated_at: Date.now(),
    };

    setPublishing(true);
    try {
      await set(ref(db, 'app_update'), payload);
      await push(ref(db, 'app_update_history'), payload);
      toast(
        'success',
        `Published v${payload.version_name}`,
        payload.force_update
          ? 'Mandatory Update is live — users will be prompted to update immediately.'
          : 'Optional Update is now live for all Android users.'
      );
      setSelectedFile(null);
      setUploadProgress(0);
      setUploadedBytes(0);
      setUploadedUrl('');
      setUploadedFileName('');
      setUploadError(null);
      setVersionCode(String(payload.version_code + 1));
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch {
      toast('error', 'Could not publish update', 'Please check your connection and try again.');
    } finally {
      setPublishing(false);
    }
  };

  const handleConfirmDeleteHistory = async () => {
    if (!deleteTarget) return;
    setDeletingHistory(true);
    try {
      await remove(ref(db, `app_update_history/${deleteTarget.id}`));
      toast(
        'success',
        `Removed v${deleteTarget.versionName || deleteTarget.versionCode} from history`
      );
      setDeleteTarget(null);
    } catch {
      toast('error', 'Could not remove release record');
    } finally {
      setDeletingHistory(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-100">
            App Updates
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Upload a new Android APK or paste a direct download link to release updates to your
            users.
          </p>
        </div>

        {liveRelease && (
          <button
            type="button"
            onClick={handlePrefillFromLive}
            className="inline-flex min-h-[44px] sm:min-h-[38px] items-center justify-center gap-2 self-start rounded-xl border border-white/[0.08] bg-[#121216] px-4 py-2 text-xs font-medium text-zinc-200 hover:border-amber-500/40 hover:text-amber-300 transition-colors sm:self-auto"
          >
            <Smartphone className="h-4 w-4 text-amber-400" />
            Prepare Next Release (v{liveRelease.versionName})
          </button>
        )}
      </div>

      {/* Current Live Version Card */}
      <section className="rounded-2xl border border-amber-500/25 bg-[#121216] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/12 text-amber-400">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-semibold text-zinc-100">
                Current Live Version
              </h3>
              <p className="text-xs text-zinc-400">
                Release currently active on HoneyBee Android devices
              </p>
            </div>
          </div>

          {liveRelease && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                liveRelease.forceUpdate
                  ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                  : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              {liveRelease.forceUpdate ? 'Mandatory Update' : 'Optional Update'}
            </span>
          )}
        </div>

        {loadingLive ? (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-white/[0.04]" />
            ))}
          </div>
        ) : !liveRelease ? (
          <div className="py-10 text-center text-sm text-zinc-400">
            No release published yet. Follow the steps below to publish your first Android update.
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-xl border border-white/[0.07] bg-[#09090B] p-3.5 sm:p-4">
                <p className="text-xs text-zinc-400">Version</p>
                <p className="mt-1 font-display text-lg sm:text-xl font-bold text-zinc-100">
                  v{liveRelease.versionName || '—'}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-[#09090B] p-3.5 sm:p-4">
                <p className="text-xs text-zinc-400">Build Number</p>
                <p className="mt-1 font-mono text-lg sm:text-xl font-bold text-amber-400 tabular-nums">
                  #{liveRelease.versionCode}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-[#09090B] p-3.5 sm:p-4">
                <p className="text-xs text-zinc-400">Update Mode</p>
                <p
                  className={`mt-1 text-sm sm:text-base font-semibold ${
                    liveRelease.forceUpdate ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {liveRelease.forceUpdate ? 'Mandatory Update' : 'Optional Update'}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-[#09090B] p-3.5 sm:p-4">
                <p className="text-xs text-zinc-400">Published On</p>
                <p className="mt-1 text-xs sm:text-sm font-medium text-zinc-200 tabular-nums">
                  {liveRelease.updatedAt ? formatTimestamp(liveRelease.updatedAt) : '—'}
                </p>
              </div>
            </div>

            {liveRelease.releaseNotes && (
              <div className="rounded-xl border border-white/[0.07] bg-[#09090B] px-4 py-3.5">
                <p className="text-xs font-medium text-zinc-400">What&apos;s New</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-200 leading-relaxed">
                  {liveRelease.releaseNotes}
                </p>
              </div>
            )}

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-end pt-1">
              <button
                type="button"
                onClick={() => void handleCopyUrl(liveRelease.apkUrl)}
                className="inline-flex min-h-[44px] sm:min-h-[40px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-white/[0.08] bg-[#09090B] px-4 py-2 text-xs font-medium text-zinc-200 hover:border-amber-500/40 hover:text-amber-300 transition-colors"
              >
                <Copy className="h-4 w-4" />
                Copy Link
              </button>
              <a
                href={liveRelease.apkUrl}
                target="_blank"
                rel="noopener noreferrer"
                download
                className="inline-flex min-h-[44px] sm:min-h-[40px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 transition-colors"
              >
                <Download className="h-4 w-4" />
                Download APK
              </a>
            </div>
          </div>
        )}
      </section>

      {/* Step-by-Step Publish New Release Form */}
      <form
        onSubmit={handlePublish}
        className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#121216] p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/12 text-emerald-400">
              <Rocket className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-semibold text-zinc-100">
                Publish a New Release
              </h3>
              <p className="text-xs text-zinc-400">
                Complete the 3 simple steps below to send an update to Android users.
              </p>
            </div>
          </div>

          {isUploadedReady && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300">
              <Check className="h-3.5 w-3.5" />
              APK Ready to Publish
            </span>
          )}
        </div>

        {/* Step 1: Version Info */}
        <div className="space-y-4">
          <p className="text-sm font-semibold text-zinc-100">1. Version Details</p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="apk-version-code"
                className="mb-1.5 block text-xs font-medium text-zinc-300"
              >
                Build Number (Version Code)
              </label>
              <input
                id="apk-version-code"
                type="number"
                required
                min={minAllowedVersionCode}
                step={1}
                value={versionCode}
                onChange={(e) => setVersionCode(e.target.value)}
                placeholder={`e.g. ${minAllowedVersionCode}`}
                className="min-h-[46px] w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-4 py-2.5 font-mono text-sm text-zinc-100 placeholder:text-zinc-600 tabular-nums focus:border-amber-500/60 focus:outline-none"
              />
              <p className="mt-1.5 text-xs text-zinc-500">
                {liveRelease
                  ? `Enter ${minAllowedVersionCode} or higher (current live build is #${liveRelease.versionCode}).`
                  : 'Whole number that increases with every release (e.g., 2, 3, 4).'}
              </p>
            </div>

            <div>
              <label
                htmlFor="apk-version-name"
                className="mb-1.5 block text-xs font-medium text-zinc-300"
              >
                Version Name
              </label>
              <input
                id="apk-version-name"
                type="text"
                required
                maxLength={40}
                value={versionName}
                onChange={(e) => setVersionName(e.target.value)}
                placeholder="e.g. 1.0.2"
                className="min-h-[46px] w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
              />
              <p className="mt-1.5 text-xs text-zinc-500">
                Visible version label shown to users inside the update prompt.
              </p>
            </div>
          </div>
        </div>

        {/* Step 2: APK File Upload or Direct Link */}
        <div className="space-y-4 border-t border-white/[0.07] pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-zinc-100">
              2. Upload APK File or Paste Direct Link
            </p>
            {isUploadedReady && (
              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/12 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                <Check className="h-3.5 w-3.5" />
                APK Uploaded &amp; Ready
              </span>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".apk,application/vnd.android.package-archive"
            onChange={handleFileChange}
            className="hidden"
          />

          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => {
              if (!uploading) fileInputRef.current?.click();
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (!uploading && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`flex min-h-[124px] w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed px-4 py-7 text-center transition-colors ${
              uploading
                ? 'cursor-not-allowed border-white/[0.08] bg-[#09090B]/60 opacity-60'
                : isDragging
                  ? 'border-amber-400 bg-amber-500/10'
                  : 'border-white/[0.16] bg-[#09090B] hover:border-amber-500/50'
            }`}
          >
            <Upload className="h-6 w-6 text-amber-400" />
            <span className="text-sm font-medium text-zinc-100">
              {selectedFile ? 'Tap or drop to choose another APK file' : 'Tap or drop your Android APK file here'}
            </span>
            <span className="text-xs text-zinc-400">
              Uploads directly and fills in the download link automatically
            </span>
          </div>

          {selectedFile && (
            <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#09090B] p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileArchive className="h-4 w-4 shrink-0 text-amber-400" />
                  <p className="truncate text-sm font-semibold text-zinc-100">
                    {selectedFile.name}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="rounded-md bg-amber-500/15 px-2.5 py-1 font-mono text-xs font-semibold text-amber-300 tabular-nums">
                    {formatSizeMb(selectedFile.size)}
                  </span>
                  {!uploading && (
                    <button
                      type="button"
                      onClick={handleClearSelectedFile}
                      aria-label="Remove selected APK file"
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100 transition-colors"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {isOver50Mb && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <p className="leading-relaxed">
                    This APK is larger than 50 MB. For best upload reliability, use an optimized
                    release build or paste a direct download link below.
                  </p>
                </div>
              )}

              {(uploading || uploadProgress > 0) && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-400">
                      {uploading
                        ? `Uploading (${formatSizeMb(uploadedBytes)} of ${formatSizeMb(selectedFile.size)})...`
                        : `Uploaded ${formatSizeMb(selectedFile.size)}`}
                    </span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        uploadProgress === 100 && !uploading
                          ? 'text-emerald-400'
                          : 'text-amber-400'
                      }`}
                    >
                      {uploadProgress}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                    <div
                      className={`h-full rounded-full transition-all duration-150 ${
                        uploadProgress === 100 && !uploading ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={handleUploadApkToSupabase}
                  className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
                >
                  <Upload className="h-4 w-4" />
                  {uploading
                    ? `Uploading (${uploadProgress}%)...`
                    : isUploadedReady && uploadedFileName === selectedFile.name
                      ? 'Upload Again'
                      : 'Upload APK File'}
                </button>

                {uploading && (
                  <button
                    type="button"
                    onClick={handleCancelUpload}
                    className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-300 hover:bg-rose-500/20 transition-colors"
                  >
                    <X className="h-4 w-4" />
                    Cancel
                  </button>
                )}
              </div>
            </div>
          )}

          {uploadError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-xs text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <p className="leading-relaxed">{uploadError}</p>
            </div>
          )}

          <div>
            <label
              htmlFor="apk-download-url"
              className="mb-1.5 block text-xs font-medium text-zinc-300"
            >
              Direct APK Download Link
            </label>
            <input
              id="apk-download-url"
              type="url"
              required
              value={apkUrl}
              onChange={(e) => handleApkUrlChange(e.target.value)}
              placeholder="https://example.com/honeybee-update.apk"
              className="min-h-[46px] w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
            />
            <p className="mt-1.5 text-xs text-zinc-500">
              Filled automatically when you upload an APK above, or paste your own direct download
              link here.
            </p>
          </div>
        </div>

        {/* Step 3: Release Notes & Update Mode */}
        <div className="space-y-4 border-t border-white/[0.07] pt-6">
          <p className="text-sm font-semibold text-zinc-100">3. Release Notes &amp; Update Mode</p>

          <div>
            <label
              htmlFor="apk-release-notes"
              className="mb-1.5 block text-xs font-medium text-zinc-300"
            >
              What&apos;s New
            </label>
            <textarea
              id="apk-release-notes"
              rows={3}
              value={releaseNotes}
              onChange={(e) => setReleaseNotes(e.target.value)}
              placeholder="Share what improved in this version (e.g., faster calls, smoother chat, bug fixes)."
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none resize-y"
            />
          </div>

          <label className="flex min-h-[60px] items-center justify-between gap-4 rounded-2xl border border-white/[0.07] bg-[#09090B] px-4 py-3.5 cursor-pointer">
            <div className="min-w-0">
              <p className="text-sm font-medium text-zinc-100">
                {forceUpdate ? 'Mandatory Update' : 'Optional Update'}
              </p>
              <p className="mt-0.5 text-xs text-zinc-400">
                {forceUpdate
                  ? 'Users must install this update before continuing to use the app.'
                  : 'Users can dismiss the prompt and update later.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={forceUpdate}
              onClick={() => setForceUpdate((v) => !v)}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                forceUpdate ? 'bg-amber-500' : 'bg-zinc-700'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                  forceUpdate ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </label>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={publishing || uploading}
            className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-3 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
          >
            <Rocket className="h-4 w-4" />
            {publishing ? 'Publishing Update...' : 'Publish Update'}
          </button>
        </div>
      </form>

      {/* Release History (Mobile Stacked Cards + Desktop Table) */}
      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-amber-400" />
            <h3 className="font-display text-sm font-semibold text-zinc-100">Release History</h3>
          </div>
          <span className="text-xs text-zinc-400 tabular-nums">
            {history.length} release{history.length === 1 ? '' : 's'}
          </span>
        </div>

        {history.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-zinc-400">
            No previous releases yet. Every published update will appear here.
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards (< 768px) */}
            <div className="divide-y divide-white/[0.06] md:hidden">
              {history.map((item) => {
                const isActive = item.id === activeHistoryId;
                return (
                  <div key={item.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-display text-base font-bold text-zinc-100">
                          v{item.versionName || '—'}
                        </p>
                        <p className="mt-0.5 text-xs text-zinc-400 tabular-nums">
                          Build #{item.versionCode} ·{' '}
                          {item.updatedAt ? formatTimestamp(item.updatedAt) : '—'}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        {isActive ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            Live
                          </span>
                        ) : (
                          <span className="rounded-md bg-white/[0.06] px-2.5 py-0.5 text-xs font-medium text-zinc-400">
                            Archived
                          </span>
                        )}
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                            item.forceUpdate
                              ? 'bg-rose-500/15 text-rose-300'
                              : 'bg-emerald-500/15 text-emerald-300'
                          }`}
                        >
                          {item.forceUpdate ? 'Mandatory Update' : 'Optional Update'}
                        </span>
                      </div>
                    </div>

                    {item.releaseNotes && (
                      <p className="text-xs text-zinc-300 leading-relaxed">{item.releaseNotes}</p>
                    )}

                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <a
                        href={item.apkUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        download
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30 px-2 py-2 text-xs font-semibold text-amber-300"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleCopyUrl(item.apkUrl)}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#09090B] px-2 py-2 text-xs font-medium text-zinc-200"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy Link
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#09090B] px-2 py-2 text-xs font-medium text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table (>= 768px) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-white/[0.08] text-xs font-medium text-zinc-400">
                    <th className="px-5 py-3.5">Version</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5">Update Mode</th>
                    <th className="px-4 py-3.5">What&apos;s New</th>
                    <th className="px-4 py-3.5">Published On</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-sm">
                  {history.map((item) => {
                    const isActive = item.id === activeHistoryId;
                    return (
                      <tr key={item.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <p className="font-semibold text-zinc-100">v{item.versionName || '—'}</p>
                          <p className="font-mono text-xs text-amber-400 tabular-nums">
                            Build #{item.versionCode}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          {isActive ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              Live
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-md bg-white/[0.05] px-2.5 py-0.5 text-xs font-medium text-zinc-400">
                              Archived
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span
                            className={`rounded-md px-2.5 py-0.5 text-xs font-semibold ${
                              item.forceUpdate
                                ? 'bg-rose-500/15 text-rose-300'
                                : 'bg-emerald-500/15 text-emerald-300'
                            }`}
                          >
                            {item.forceUpdate ? 'Mandatory Update' : 'Optional Update'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-zinc-300 max-w-xs">
                          <p className="line-clamp-2">{item.releaseNotes || '—'}</p>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-zinc-400 tabular-nums whitespace-nowrap">
                          {item.updatedAt ? formatTimestamp(item.updatedAt) : '—'}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleCopyUrl(item.apkUrl)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:text-amber-300"
                            >
                              <Copy className="h-3.5 w-3.5" />
                              Copy Link
                            </button>
                            <a
                              href={item.apkUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              download
                              aria-label={`Download APK v${item.versionName}`}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:text-emerald-300"
                            >
                              <Download className="h-3.5 w-3.5" />
                              Download APK
                            </a>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              aria-label={`Delete v${item.versionName} from history`}
                              className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-400 hover:border-rose-500/40 hover:text-rose-300 transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          </div>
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

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Release Record"
        description={
          deleteTarget
            ? `Remove v${deleteTarget.versionName || '—'} (Build #${deleteTarget.versionCode}) from Release History?${
                deleteTarget.id === activeHistoryId
                  ? ' Your currently live version will stay active until you publish a newer update.'
                  : ''
              }`
            : ''
        }
        confirmLabel="Delete Record"
        tone="danger"
        busy={deletingHistory}
        onConfirm={() => void handleConfirmDeleteHistory()}
        onCancel={() => {
          if (!deletingHistory) setDeleteTarget(null);
        }}
      />
    </div>
  );
}
