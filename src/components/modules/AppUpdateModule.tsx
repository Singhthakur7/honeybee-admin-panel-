import React, { useEffect, useRef, useState } from 'react';
import { onValue, push, ref, set } from 'firebase/database';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  FileArchive,
  History,
  Link2,
  Rocket,
  ShieldAlert,
  Smartphone,
  Upload,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { db } from '../../firebase';
import { uploadApkToCloudinary } from '../../services/cloudinary';
import type { AppUpdateHistoryItem, AppUpdateRelease } from '../../types/honybee';
import { formatTimestamp, isRecord } from '../../utils/adapters';
import { toSafeErrorMessage } from '../../utils/apiError';

const CLOUDINARY_FREE_RAW_LIMIT_BYTES = 10 * 1024 * 1024; // 10 MB

function parseRelease(raw: unknown): AppUpdateRelease | null {
  if (!isRecord(raw)) return null;
  const versionCode = Number(raw.versionCode);
  const versionName = typeof raw.versionName === 'string' ? raw.versionName : '';
  const apkUrl = typeof raw.apkUrl === 'string' ? raw.apkUrl : '';
  if (!Number.isFinite(versionCode) && !versionName && !apkUrl) return null;

  return {
    versionCode: Number.isFinite(versionCode) ? Math.round(versionCode) : 0,
    versionName,
    apkUrl,
    releaseNotes: typeof raw.releaseNotes === 'string' ? raw.releaseNotes : '',
    forceUpdate: Boolean(raw.forceUpdate),
    updatedAt: Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : 0,
  };
}

function formatSizeMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AppUpdateModule() {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Live RTDB state
  const [liveRelease, setLiveRelease] = useState<AppUpdateRelease | null>(null);
  const [loadingLive, setLoadingLive] = useState(true);
  const [history, setHistory] = useState<AppUpdateHistoryItem[]>([]);

  // APK upload state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // Release form state
  const [versionCode, setVersionCode] = useState('');
  const [versionName, setVersionName] = useState('');
  const [releaseNotes, setReleaseNotes] = useState('');
  const [forceUpdate, setForceUpdate] = useState(true);
  const [apkUrl, setApkUrl] = useState('');
  const [publishing, setPublishing] = useState(false);

  // Real-time listeners for app_update and app_update_history
  useEffect(() => {
    const liveRef = ref(db, 'app_update');
    const historyRef = ref(db, 'app_update_history');

    const unsubLive = onValue(
      liveRef,
      (snap) => {
        setLiveRelease(parseRelease(snap.val()));
        setLoadingLive(false);
      },
      (err) => {
        setLoadingLive(false);
        toast('error', 'Unable to load live app update', toSafeErrorMessage(err));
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
        // Keep history empty if unreadable
      }
    );

    return () => {
      unsubLive();
      unsubHistory();
    };
  }, [toast]);

  const isOversizedApk = Boolean(
    selectedFile && selectedFile.size > CLOUDINARY_FREE_RAW_LIMIT_BYTES
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
    setUploadProgress(0);
  };

  const handleUploadApk = async () => {
    if (!selectedFile) {
      toast('error', 'Select an APK file first');
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    try {
      const result = await uploadApkToCloudinary(selectedFile, (pct) => {
        setUploadProgress(pct);
      });
      setApkUrl(result.secureUrl);
      toast(
        'success',
        'APK uploaded successfully',
        `${selectedFile.name} (${formatSizeMb(selectedFile.size)}) is ready to publish.`
      );
    } catch (err) {
      setUploadProgress(0);
      toast('error', 'APK upload failed', toSafeErrorMessage(err, 'Unable to upload APK file.'));
    } finally {
      setUploading(false);
    }
  };

  const handleCopyUrl = async (url: string) => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast('info', 'APK download URL copied to clipboard');
    } catch {
      toast('error', 'Could not copy URL to clipboard');
    }
  };

  const handlePrefillFromLive = () => {
    if (!liveRelease) return;
    setVersionCode(String(liveRelease.versionCode + 1));
    setVersionName(liveRelease.versionName);
    setReleaseNotes(liveRelease.releaseNotes);
    setForceUpdate(liveRelease.forceUpdate);
    setApkUrl(liveRelease.apkUrl);
    toast('info', 'Prefilled form from current live release');
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedCode = versionCode.trim();
    const parsedCode = Number(trimmedCode);
    if (!/^\d+$/.test(trimmedCode) || !Number.isInteger(parsedCode) || parsedCode <= 0) {
      toast('error', 'Version Code must be a positive whole number (e.g., 2, 3, 4)');
      return;
    }

    const trimmedName = versionName.trim();
    if (!trimmedName) {
      toast('error', 'Version Name is required (e.g., 1.0.2)');
      return;
    }

    const trimmedUrl = apkUrl.trim();
    if (!trimmedUrl.startsWith('https://')) {
      toast('error', 'APK Download URL must start with https://');
      return;
    }

    const payload: AppUpdateRelease = {
      versionCode: parsedCode,
      versionName: trimmedName,
      apkUrl: trimmedUrl,
      releaseNotes: releaseNotes.trim(),
      forceUpdate: Boolean(forceUpdate),
      updatedAt: Date.now(),
    };

    setPublishing(true);
    try {
      await set(ref(db, 'app_update'), payload);
      await push(ref(db, 'app_update_history'), payload);
      toast(
        'success',
        `Published v${payload.versionName} (Code ${payload.versionCode})`,
        payload.forceUpdate
          ? 'Force Update is ON — Android app users will be prompted immediately.'
          : 'Optional update is live for Android app users.'
      );
      setSelectedFile(null);
      setUploadProgress(0);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (err) {
      toast('error', 'Failed to publish app update', toSafeErrorMessage(err));
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-100">
            App Update (APK Release)
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Upload a new Android APK release or paste a direct download link, set the version
            details, and publish updates live to all HoneyBee Android users.
          </p>
        </div>

        {liveRelease && (
          <button
            type="button"
            onClick={handlePrefillFromLive}
            className="inline-flex items-center gap-1.5 self-start rounded-xl border border-white/[0.08] bg-[#121216] px-3.5 py-2 text-xs font-medium text-zinc-300 hover:border-amber-500/40 hover:text-amber-300 transition-colors sm:self-auto"
          >
            <Smartphone className="h-3.5 w-3.5" />
            Increment from Live (v{liveRelease.versionName})
          </button>
        )}
      </div>

      {/* Live Status Card */}
      <section className="rounded-2xl border border-amber-500/25 bg-[#121216] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/12 text-amber-400">
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-base font-semibold text-zinc-100">
                Currently Live Android Release
              </h3>
              <p className="text-xs text-zinc-400">
                Real-time release information currently served to HoneyBee Android devices.
              </p>
            </div>
          </div>

          {liveRelease && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold ${
                liveRelease.forceUpdate
                  ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                  : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Force Update: {liveRelease.forceUpdate ? 'ON' : 'OFF'}
            </span>
          )}
        </div>

        {loadingLive ? (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-white/[0.04]" />
            ))}
          </div>
        ) : !liveRelease ? (
          <div className="py-10 text-center text-sm text-zinc-500">
            No APK update has been published yet. Upload an APK or paste a direct HTTPS link below
            and click <span className="font-semibold text-zinc-300">Publish Update</span>.
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-white/[0.07] bg-[#09090B] p-4">
                <p className="text-xs text-zinc-500">Version Code</p>
                <p className="mt-1 font-mono text-xl font-bold text-amber-400 tabular-nums">
                  {liveRelease.versionCode}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-[#09090B] p-4">
                <p className="text-xs text-zinc-500">Version Name</p>
                <p className="mt-1 font-mono text-xl font-bold text-zinc-100">
                  v{liveRelease.versionName || '—'}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-[#09090B] p-4">
                <p className="text-xs text-zinc-500">Force Update</p>
                <p
                  className={`mt-1 text-base font-bold ${
                    liveRelease.forceUpdate ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {liveRelease.forceUpdate ? 'ON (Required)' : 'OFF (Optional)'}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-[#09090B] p-4">
                <p className="text-xs text-zinc-500">Updated At</p>
                <p className="mt-1 font-mono text-xs font-medium text-zinc-200 tabular-nums">
                  {liveRelease.updatedAt ? formatTimestamp(liveRelease.updatedAt) : '—'}
                </p>
              </div>
            </div>

            {liveRelease.releaseNotes && (
              <div className="rounded-xl border border-white/[0.07] bg-[#09090B] px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Release Notes
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-200">
                  {liveRelease.releaseNotes}
                </p>
              </div>
            )}

            <div className="flex flex-col gap-3 rounded-xl border border-white/[0.07] bg-[#09090B] p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <Link2 className="h-4 w-4 shrink-0 text-amber-400" />
                <span className="truncate font-mono text-xs text-zinc-300">
                  {liveRelease.apkUrl}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopyUrl(liveRelease.apkUrl)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#121216] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-amber-300"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy URL
                </button>
                <a
                  href={liveRelease.apkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  download
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400 transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  Test Download APK
                </a>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Main 2-Column Layout: APK Uploader + Release Details Form */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Left: APK File Uploader */}
        <section className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#121216] p-6 xl:col-span-5">
          <div className="flex items-center gap-2.5 border-b border-white/[0.06] pb-3.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/12 text-amber-400">
              <FileArchive className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-base font-semibold text-zinc-100">
                Step 1: Upload APK File
              </h3>
              <p className="text-xs text-zinc-400">
                Upload an Android <span className="font-mono">.apk</span> package to get a direct
                HTTPS download link automatically.
              </p>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".apk,application/vnd.android.package-archive"
            onChange={handleFileChange}
            className="hidden"
          />

          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/[0.15] bg-[#09090B] px-4 py-8 text-center transition-colors hover:border-amber-500/50 hover:text-amber-300 disabled:opacity-50"
          >
            <Upload className="h-6 w-6 text-amber-400" />
            <span className="text-sm font-medium text-zinc-200">
              {selectedFile ? 'Choose a different .apk file' : 'Click to select Android .apk file'}
            </span>
            <span className="text-xs text-zinc-500">
              Accepts .apk (application/vnd.android.package-archive)
            </span>
          </button>

          {selectedFile && (
            <div className="rounded-xl border border-white/[0.08] bg-[#09090B] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-semibold text-zinc-100">{selectedFile.name}</p>
                <span className="shrink-0 rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-amber-300 tabular-nums">
                  {formatSizeMb(selectedFile.size)}
                </span>
              </div>

              {isOversizedApk && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <p className="leading-relaxed">
                    Cloudinary Free Plan limits raw files to 10 MB. If upload fails, paste a Direct
                    APK URL below (e.g., GitHub Releases / Firebase Storage).
                  </p>
                </div>
              )}

              {(uploading || uploadProgress > 0) && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-400">
                      {uploading ? 'Uploading APK...' : 'Upload Complete'}
                    </span>
                    <span className="font-mono font-semibold text-amber-400 tabular-nums">
                      {uploadProgress}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                    <div
                      className="h-full rounded-full bg-amber-500 transition-all duration-150"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={uploading}
                onClick={() => void handleUploadApk()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
              >
                <Upload className="h-4 w-4" />
                {uploading ? `Uploading (${uploadProgress}%)...` : 'Upload APK Now'}
              </button>
            </div>
          )}
        </section>

        {/* Right: Release Details & Publish Form */}
        <form
          onSubmit={handlePublish}
          className="space-y-5 rounded-2xl border border-white/[0.08] bg-[#121216] p-6 xl:col-span-7"
        >
          <div className="flex items-center gap-2.5 border-b border-white/[0.06] pb-3.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/12 text-emerald-400">
              <Rocket className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-base font-semibold text-zinc-100">
                Step 2: Release Details &amp; Publish
              </h3>
              <p className="text-xs text-zinc-400">
                Fill in the Android version code, version name, release notes, and APK download URL.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Version Code (Integer, Required)
              </label>
              <input
                type="number"
                required
                min={1}
                step={1}
                value={versionCode}
                onChange={(e) => setVersionCode(e.target.value)}
                placeholder="e.g. 2"
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 font-mono text-sm text-zinc-100 placeholder:text-zinc-600 tabular-nums focus:border-amber-500/60 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-zinc-500">
                Must match Android <span className="font-mono">versionCode</span> (e.g. 2, 3, 4).
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Version Name (Required)
              </label>
              <input
                type="text"
                required
                maxLength={40}
                value={versionName}
                onChange={(e) => setVersionName(e.target.value)}
                placeholder="e.g. 1.0.2"
                className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 font-mono text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-zinc-500">
                User-facing version shown inside the update dialog.
              </p>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              APK Download URL (Required, HTTPS)
            </label>
            <input
              type="url"
              required
              value={apkUrl}
              onChange={(e) => setApkUrl(e.target.value)}
              placeholder="https://res.cloudinary.com/.../raw/upload/.../app-release.apk"
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-zinc-500">
              Auto-filled after uploading an APK above, or paste any direct HTTPS APK link manually.
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Release Notes / Update Message
            </label>
            <textarea
              rows={3}
              value={releaseNotes}
              onChange={(e) => setReleaseNotes(e.target.value)}
              placeholder="New features and bug fixes included."
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none resize-y"
            />
          </div>

          <label className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.07] bg-[#09090B] px-4 py-3 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-zinc-100">Force Update</p>
              <p className="text-xs text-zinc-500">
                When ON, the Android app blocks usage until the user installs this update.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={forceUpdate}
              onClick={() => setForceUpdate((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                forceUpdate ? 'bg-amber-500' : 'bg-zinc-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  forceUpdate ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </label>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={publishing || uploading}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
            >
              <Rocket className="h-4 w-4" />
              {publishing ? 'Publishing Update...' : 'Publish Update'}
            </button>
          </div>
        </form>
      </div>

      {/* Previous Releases History */}
      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-amber-400" />
            <h3 className="font-display text-sm font-semibold text-zinc-100">
              Release History
            </h3>
          </div>
          <span className="font-mono text-xs text-zinc-500 tabular-nums">
            {history.length} release{history.length === 1 ? '' : 's'}
          </span>
        </div>

        {history.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-zinc-500">
            No previous APK releases recorded yet. Every published release will appear here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="border-b border-white/[0.08] text-xs font-medium text-zinc-500">
                  <th className="px-5 py-3">Version</th>
                  <th className="px-4 py-3">Force Update</th>
                  <th className="px-4 py-3">Release Notes</th>
                  <th className="px-4 py-3">Published Date</th>
                  <th className="px-5 py-3 text-right">APK Link</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {history.map((item) => (
                  <tr key={item.id} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <p className="font-mono font-semibold text-zinc-100">
                        v{item.versionName || '—'}
                      </p>
                      <p className="font-mono text-xs text-amber-400 tabular-nums">
                        Code {item.versionCode}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                          item.forceUpdate
                            ? 'bg-rose-500/15 text-rose-300'
                            : 'bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        {item.forceUpdate ? 'ON' : 'OFF'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-zinc-300 max-w-sm">
                      <p className="line-clamp-2">{item.releaseNotes || '—'}</p>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-zinc-400 tabular-nums whitespace-nowrap">
                      {item.updatedAt ? formatTimestamp(item.updatedAt) : '—'}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyUrl(item.apkUrl)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:text-amber-300"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Copy Link
                        </button>
                        <a
                          href={item.apkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          download
                          aria-label={`Download v${item.versionName}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:text-emerald-300"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download
                        </a>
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
  );
}
