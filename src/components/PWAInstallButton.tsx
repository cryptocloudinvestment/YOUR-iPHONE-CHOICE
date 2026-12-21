import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'footer' | 'menu';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'footer' }) => {
  const { canInstallNatively, showIosGuide, isInstalled, promptInstall } = usePWAInstall();
  const [iosModalOpen, setIosModalOpen] = useState(false);

  if (isInstalled || (!canInstallNatively && !showIosGuide)) {
    return null;
  }

  const handleClick = async () => {
    if (canInstallNatively) {
      await promptInstall();
    } else if (showIosGuide) {
      setIosModalOpen(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          variant === 'menu'
            ? 'w-full flex items-center gap-2 px-3 py-2.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg cursor-pointer min-h-[44px]'
            : 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer transition-colors min-h-[36px]'
        }
      >
        <Download className="w-3.5 h-3.5" />
        <span>Install App</span>
      </button>

      {iosModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install YOUR iPHONE CHOICE on iPhone or iPad"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/60"
        >
          <div className="w-full max-w-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-4 text-left shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-bold text-zinc-950 dark:text-white">
                Add to Home Screen
              </h3>
              <button
                type="button"
                aria-label="Close install instructions"
                onClick={() => setIosModalOpen(false)}
                className="p-1 text-zinc-500 hover:text-zinc-950 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              Install <strong>YOUR iPHONE CHOICE</strong> for quick access on your iPhone or iPad:
            </p>
            <ol className="text-xs text-zinc-700 dark:text-zinc-300 space-y-2 list-decimal list-inside">
              <li>
                Tap the <Share className="w-3.5 h-3.5 inline mx-0.5 align-text-bottom" />{' '}
                <strong>Share</strong> button in Safari.
              </li>
              <li>
                Scroll down and choose <strong>Add to Home Screen</strong>.
              </li>
              <li>
                Tap <strong>Add</strong> in the top-right corner.
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setIosModalOpen(false)}
              className="w-full py-2.5 bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold rounded-lg cursor-pointer min-h-[44px]"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};
