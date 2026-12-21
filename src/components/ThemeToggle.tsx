import React from 'react';
import { Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../utils/theme';

interface ThemeToggleProps {
  theme: ThemeMode;
  onToggle: () => void;
  variant?: 'header' | 'welcome';
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  theme,
  onToggle,
  variant = 'header',
}) => {
  const isDark = theme === 'dark';
  const nextLabel = isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode';

  if (variant === 'welcome') {
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-label={nextLabel}
        title={nextLabel}
        className="group relative inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-white/20 bg-white/10 text-white hover:bg-white/20 backdrop-blur-md transition-all duration-200 cursor-pointer min-h-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap shrink-0"
      >
        <span className="relative w-4 h-4 flex items-center justify-center">
          <Sun
            className={`w-4 h-4 absolute transition-all duration-300 ease-out ${
              isDark
                ? 'opacity-0 rotate-90 scale-50'
                : 'opacity-100 rotate-0 scale-100 text-amber-300'
            }`}
          />
          <Moon
            className={`w-4 h-4 absolute transition-all duration-300 ease-out ${
              isDark
                ? 'opacity-100 rotate-0 scale-100 text-zinc-100'
                : 'opacity-0 -rotate-90 scale-50'
            }`}
          />
        </span>
        <span className="text-xs font-semibold hidden sm:inline">
          {isDark ? 'Dark' : 'Light'}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={nextLabel}
      aria-pressed={isDark}
      title={nextLabel}
      className="group relative inline-flex items-center justify-center gap-1.5 h-[38px] px-2.5 sm:px-3 rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-800 hover:bg-zinc-100 hover:border-zinc-300 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800 dark:hover:border-zinc-600 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 dark:focus-visible:ring-zinc-200"
    >
      <span className="relative w-4 h-4 flex items-center justify-center overflow-hidden">
        <Sun
          className={`w-4 h-4 absolute transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            isDark
              ? 'opacity-0 rotate-90 scale-50'
              : 'opacity-100 rotate-0 scale-100 text-amber-500'
          }`}
        />
        <Moon
          className={`w-4 h-4 absolute transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            isDark
              ? 'opacity-100 rotate-0 scale-100 text-zinc-100'
              : 'opacity-0 -rotate-90 scale-50'
          }`}
        />
      </span>
      <span className="text-xs font-semibold hidden sm:inline">
        {isDark ? 'Dark' : 'Light'}
      </span>
    </button>
  );
};
