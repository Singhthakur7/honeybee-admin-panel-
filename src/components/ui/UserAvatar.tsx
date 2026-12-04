import { useState } from 'react';
import { isSafeHttpUrl } from '../../utils/adapters';

interface UserAvatarProps {
  src?: string;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  onClick?: () => void;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-xs',
  lg: 'h-12 w-12 text-sm',
  xl: 'h-16 w-16 text-base',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'HB';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function UserAvatar({ src, name, size = 'md', onClick }: UserAvatarProps) {
  const [failed, setFailed] = useState(false);
  const validSrc = isSafeHttpUrl(src) && !failed ? src : '';
  const sizeClass = SIZE_CLASSES[size];

  const content = validSrc ? (
    <img
      src={validSrc}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} shrink-0 rounded-xl border border-white/[0.08] object-cover bg-zinc-900`}
    />
  ) : (
    <div
      aria-label={name}
      className={`${sizeClass} shrink-0 rounded-xl border border-white/[0.08] bg-zinc-900 text-amber-400 font-display font-semibold flex items-center justify-center select-none`}
    >
      {getInitials(name)}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
      >
        {content}
      </button>
    );
  }
  return content;
}
