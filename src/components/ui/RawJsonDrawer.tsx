import { useEffect, useState } from 'react';
import { Code2, Copy, Save, X } from 'lucide-react';
import type { RawJsonTarget } from '../../types/honybee';
import { useFirebaseData } from '../../context/FirebaseDataContext';
import { useToast } from '../../context/ToastContext';

interface RawJsonDrawerProps {
  target: RawJsonTarget | null;
  onClose: () => void;
}

export function RawJsonDrawer({ target, onClose }: RawJsonDrawerProps) {
  const { updateRawJson } = useFirebaseData();
  const { toast } = useToast();
  const [text, setText] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (target) {
      setText(JSON.stringify(target.data ?? {}, null, 2));
      setParseError(null);
    }
  }, [target]);

  if (!target) return null;

  const handleSave = async () => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Invalid JSON syntax');
      return;
    }

    setParseError(null);
    setSaving(true);
    try {
      await updateRawJson(target.path, parsed);
      toast('success', 'Database node updated', `Saved changes to /${target.path}`);
      onClose();
    } catch (err) {
      toast(
        'error',
        'Failed to save JSON',
        err instanceof Error ? err.message : 'Unable to write to Firebase RTDB.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast('info', 'JSON copied to clipboard');
    } catch {
      toast('error', 'Clipboard copy failed');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[85] flex justify-end bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Raw JSON Editor"
    >
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-white/[0.08] bg-[#0D0D11] shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Code2 className="h-4 w-4 shrink-0 text-amber-400" />
              <h3 className="truncate font-display text-base font-semibold text-zinc-100">
                {target.title}
              </h3>
            </div>
            <p className="mt-0.5 truncate font-mono text-xs text-zinc-500">/{target.path}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 transition-colors whitespace-nowrap"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close JSON drawer"
              className="rounded-lg p-1.5 text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-1 flex-col overflow-hidden p-6">
          <p className="mb-3 text-xs text-zinc-400">
            Edit any exact Firebase Realtime Database key directly. Saving replaces the node at{' '}
            <span className="font-mono text-zinc-200">/{target.path}</span>.
          </p>
          <textarea
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (parseError) setParseError(null);
            }}
            spellCheck={false}
            className="flex-1 w-full resize-none rounded-xl border border-white/[0.08] bg-[#09090B] p-4 font-mono text-xs leading-6 text-zinc-200 focus:border-amber-500/60 focus:outline-none"
          />
          {parseError && (
            <p className="mt-2.5 text-xs text-rose-400 font-mono">JSON Error: {parseError}</p>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-white/[0.08] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/[0.08] bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save JSON'}
          </button>
        </div>
      </div>
    </div>
  );
}
