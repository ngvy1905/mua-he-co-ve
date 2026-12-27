'use client';

import React, { useState } from 'react';
import { CharacterWithStory } from '@/types/database';

interface CharacterAvatarProps {
  character?: CharacterWithStory | null;
  name?: string;
  avatarUrl?: string;
  storyColor?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showOnline?: boolean;
  onClick?: () => void;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<CharacterAvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
  xl: 'w-24 h-24 text-2xl',
};

const DOT_CLASSES: Record<NonNullable<CharacterAvatarProps['size']>, string> = {
  xs: 'w-2 h-2 border',
  sm: 'w-2.5 h-2.5 border-[1.5px]',
  md: 'w-3 h-3 border-2',
  lg: 'w-3.5 h-3.5 border-2',
  xl: 'w-5 h-5 border-[3px]',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function CharacterAvatar({
  character,
  name,
  avatarUrl,
  storyColor,
  size = 'md',
  showOnline = false,
  onClick,
  className = '',
}: CharacterAvatarProps) {
  const [imgError, setImgError] = useState(false);

  const displayName = character?.name ?? name ?? 'Ẩn danh';
  const resolvedUrl = (character?.avatar_url ?? avatarUrl ?? '').trim();
  const resolvedColor = character?.story?.color ?? storyColor ?? '#1877F2';
  const isOnline = character?.is_online ?? false;
  const shouldShowImg = Boolean(resolvedUrl) && !imgError;

  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full select-none ${
        onClick ? 'cursor-pointer transition-transform hover:scale-105 focus:outline-none' : ''
      } ${className}`}
      title={onClick ? `Xem hồ sơ ${displayName}` : undefined}
    >
      <div
        className={`${SIZE_CLASSES[size]} overflow-hidden rounded-full flex items-center justify-center font-bold text-white ring-1 ring-black/10 dark:ring-white/15`}
        style={{ backgroundColor: shouldShowImg ? undefined : resolvedColor }}
      >
        {shouldShowImg ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={resolvedUrl}
            alt={displayName}
            className="h-full w-full object-cover"
            onError={() => setImgError(true)}
            loading="lazy"
          />
        ) : (
          <span>{getInitials(displayName)}</span>
        )}
      </div>

      {showOnline && isOnline && (
        <span
          className={`absolute bottom-0 right-0 rounded-full bg-emerald-500 border-white dark:border-[#242526] ${DOT_CLASSES[size]}`}
          aria-label="Đang hoạt động"
        />
      )}
    </Wrapper>
  );
}
