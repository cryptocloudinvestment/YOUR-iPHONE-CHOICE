import React, { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';
import type { HardwareProfile } from '../../shared/types';
import { isSafeDisplayUrl } from '../utils/currency';

interface IPhoneHardwareVisualProps {
  modelName: string;
  profile?: HardwareProfile;
  colorHex?: string;
  imageUrl?: string | null;
  objectFit?: 'contain' | 'cover';
  className?: string;
}

export const IPhoneHardwareVisual: React.FC<IPhoneHardwareVisualProps> = ({
  modelName,
  imageUrl,
  objectFit = 'contain',
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setImgError(false);
    setLoaded(false);
  }, [imageUrl]);

  const hasValidImage = Boolean(imageUrl && isSafeDisplayUrl(imageUrl) && !imgError);

  if (hasValidImage && imageUrl) {
    return (
      <div
        className={`relative w-full h-full flex items-center justify-center overflow-hidden bg-white dark:bg-zinc-900 dark:p-2.5 ${className}`}
      >
        <div className="relative w-full h-full flex items-center justify-center overflow-hidden bg-white dark:rounded-xl">
          {!loaded && (
            <div
              aria-hidden="true"
              className="absolute inset-4 rounded-xl bg-zinc-100 animate-pulse"
            />
          )}
          <img
            src={imageUrl}
            alt={modelName}
            loading="lazy"
            referrerPolicy="no-referrer"
            onLoad={() => setLoaded(true)}
            onError={() => setImgError(true)}
            className={`w-full h-full transition-opacity duration-200 ${
              objectFit === 'contain' ? 'object-contain p-3 sm:p-4' : 'object-cover'
            } ${loaded ? 'opacity-100' : 'opacity-0'}`}
          />
        </div>
      </div>
    );
  }

  // Fallback shown ONLY when a genuine photograph is missing or fails to load
  return (
    <div
      className={`relative w-full h-full flex flex-col items-center justify-center gap-2 bg-zinc-50 dark:bg-zinc-900 text-zinc-400 dark:text-zinc-500 p-4 text-center ${className}`}
    >
      <Smartphone className="w-8 h-8 stroke-[1.5]" />
      <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 line-clamp-2 max-w-[180px]">
        {modelName}
      </span>
    </div>
  );
};
