import React, { useMemo } from 'react';
import type { BodyColors } from '../types/account';
import { getBodyColorsKey, resolveBodyColors } from '../lib/avatars';
import { renderR6Thumbnail, type R6ShotMode } from '../lib/r6Thumbnailer';

interface R6AvatarImageProps {
  bodyColors: BodyColors;
  mode?: R6ShotMode;
  sizePx?: number;
  sizeClass?: string;
  rounded?: boolean;
  className?: string;
  alt?: string;
}

export const R6AvatarImage: React.FC<R6AvatarImageProps> = ({
  bodyColors,
  mode = 'headshot',
  sizePx = 300,
  sizeClass = 'w-[116px] h-[116px]',
  rounded = true,
  className = '',
  alt,
}) => {
  const resolved = resolveBodyColors(bodyColors);
  const colorsKey = getBodyColorsKey(resolved);

  const dataUrl = useMemo(
    () => renderR6Thumbnail(resolved, mode, sizePx),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [colorsKey, mode, sizePx]
  );

  return (
    <div
      className={`${sizeClass} ${
        rounded ? 'rounded-full' : 'rounded-[2px]'
      } bg-white shadow-[0_1px_4px_rgba(0,0,0,0.2)] border border-[#d6d6d6] overflow-hidden shrink-0 flex items-center justify-center ${className}`}
    >
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={alt || `Rubix16 R6 avatar ${mode}`}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover select-none"
        />
      ) : (
        <span className="text-sm font-semibold text-[#757575]">R6</span>
      )}
    </div>
  );
};
