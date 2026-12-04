import { ExternalLink, X } from 'lucide-react';
import { isSafeHttpUrl } from '../../utils/adapters';

interface LightboxModalProps {
  image: { url: string; caption?: string } | null;
  onClose: () => void;
}

export function LightboxModal({ image, onClose }: LightboxModalProps) {
  if (!image || !isSafeHttpUrl(image.url)) return null;

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Image preview"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90vh] max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#121216]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] px-5 py-3">
          <p className="truncate text-sm font-medium text-zinc-200">
            {image.caption || 'Media Preview'}
          </p>
          <div className="flex items-center gap-2">
            <a
              href={image.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Original
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="flex items-center justify-center bg-[#09090B] p-4">
          <img
            src={image.url}
            alt={image.caption || 'Full-size media'}
            referrerPolicy="no-referrer"
            className="max-h-[75vh] max-w-full rounded-lg object-contain"
          />
        </div>
      </div>
    </div>
  );
}
