import React, { useState } from 'react';
import { Menu, RotateCcw, ShoppingBag, X } from 'lucide-react';
import {
  FEATURED_COUNTRY_LIST,
  WORLD_CURRENCIES,
  type CurrencyCode,
} from '../../shared/types';
import { ThemeToggle } from './ThemeToggle';
import type { ThemeMode } from '../utils/theme';
import { PWAInstallButton } from './PWAInstallButton';

export type ActiveRoute =
  | 'home'
  | 'product'
  | 'checkout'
  | 'confirmation'
  | 'track'
  | 'contact'
  | 'privacy'
  | 'terms'
  | 'shipping'
  | 'admin';

interface HeaderProps {
  activeRoute: ActiveRoute;
  onNavigate: (route: ActiveRoute, anchorId?: string) => void;
  cartCount: number;
  onOpenCart: () => void;
  currency: CurrencyCode;
  onChangeCurrency: (c: CurrencyCode) => void;
  country: string;
  countryFlag: string;
  onChangeCountry: (countryName: string, suggestedCurrency?: string) => void;
  supportedCurrencies: string[];
  localeSourceLabel: string;
  isManualOverride: boolean;
  onResetAutoDetect: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeRoute,
  onNavigate,
  cartCount,
  onOpenCart,
  currency,
  onChangeCurrency,
  country,
  countryFlag,
  onChangeCountry,
  supportedCurrencies,
  localeSourceLabel,
  isManualOverride,
  onResetAutoDetect,
  theme,
  onToggleTheme,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLinkClick = (route: ActiveRoute, anchor?: string) => {
    setMobileMenuOpen(false);
    onNavigate(route, anchor);
  };

  const currencyOptions = supportedCurrencies.length > 0 ? supportedCurrencies : ['NGN', 'USD', 'IDR'];
  const quickPicks = ['NGN', 'USD', 'IDR', 'GBP', 'EUR'].filter((c) =>
    currencyOptions.includes(c),
  );

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-zinc-950/92 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
      {/* Main 3-Zone Top Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand Title (single line) */}
        <button
          type="button"
          onClick={() => handleLinkClick('home')}
          className="text-base sm:text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          YOUR iPHONE CHOICE
        </button>

        {/* Zone 2: 4 concise single-line text links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600 dark:text-zinc-400">
          <button
            type="button"
            onClick={() => handleLinkClick('home', 'catalog')}
            className={`hover:text-zinc-950 dark:hover:text-zinc-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1 ${
              activeRoute === 'home' ? 'text-zinc-950 dark:text-zinc-50 underline underline-offset-4' : ''
            }`}
          >
            Catalog
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('home', 'latest')}
            className="hover:text-zinc-950 dark:hover:text-zinc-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1"
          >
            Latest
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('track')}
            className={`hover:text-zinc-950 dark:hover:text-zinc-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1 ${
              activeRoute === 'track' ? 'text-zinc-950 dark:text-zinc-50 underline underline-offset-4' : ''
            }`}
          >
            Track Order
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('contact')}
            className={`hover:text-zinc-950 dark:hover:text-zinc-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1 ${
              activeRoute === 'contact' ? 'text-zinc-950 dark:text-zinc-50 underline underline-offset-4' : ''
            }`}
          >
            Contact Us
          </button>
        </nav>

        {/* Zone 3: Theme Toggle + Shopping Bag + Mobile Hamburger */}
        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle theme={theme} onToggle={onToggleTheme} variant="header" />

          <button
            type="button"
            onClick={onOpenCart}
            aria-label="Open shopping cart"
            className="inline-flex items-center gap-2 bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white px-3.5 sm:px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Cart</span>
            <span className="font-mono tabular-nums text-zinc-300 dark:text-zinc-600">({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="md:hidden inline-flex items-center justify-center w-[38px] h-[38px] rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Slim Global Country & Currency Bar */}
      <div className="bg-zinc-50 dark:bg-zinc-900/90 border-t border-zinc-200/80 dark:border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-1.5 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-600 dark:text-zinc-400">
          <div className="flex flex-wrap items-center gap-2">
            <span aria-hidden="true">{countryFlag}</span>
            <select
              aria-label="Select country"
              value={country}
              onChange={(e) => {
                const chosenName = e.target.value;
                const match = FEATURED_COUNTRY_LIST.find((c) => c.countryName === chosenName);
                onChangeCountry(chosenName, match?.currency);
              }}
              className="bg-transparent font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none cursor-pointer max-w-[175px] truncate"
            >
              {!FEATURED_COUNTRY_LIST.some((c) => c.countryName === country) && (
                <option value={country}>{country}</option>
              )}
              {FEATURED_COUNTRY_LIST.map((c) => (
                <option key={c.countryCode} value={c.countryName}>
                  {c.flag} {c.countryName}
                </option>
              ))}
              <option value="Other International">🌍 Other International</option>
            </select>
            <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700 hidden sm:inline">
              ·
            </span>
            <span className="hidden sm:inline text-zinc-500 dark:text-zinc-400">{localeSourceLabel}</span>
            {isManualOverride && (
              <button
                type="button"
                onClick={onResetAutoDetect}
                title="Re-detect country and currency automatically"
                className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 underline underline-offset-2 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Auto</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2" role="group" aria-label="Currency selector">
            <div className="hidden lg:flex items-center gap-1">
              {quickPicks.map((code) => {
                const meta = WORLD_CURRENCIES[code];
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => onChangeCurrency(code)}
                    className={`px-2 py-0.5 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      currency === code
                        ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                        : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 hover:text-zinc-950 dark:hover:text-zinc-50'
                    }`}
                  >
                    {code} {meta?.symbol?.trim()}
                  </button>
                );
              })}
            </div>

            <select
              aria-label="Select currency"
              value={currency}
              onChange={(e) => onChangeCurrency(e.target.value)}
              className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-semibold text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300 cursor-pointer"
            >
              {!currencyOptions.includes(currency) && (
                <option value={currency}>{currency}</option>
              )}
              {currencyOptions.map((code) => {
                const meta = WORLD_CURRENCIES[code];
                return (
                  <option key={code} value={code}>
                    {meta ? `${meta.defaultFlag} ${code} (${meta.symbol.trim()}) — ${meta.name}` : code}
                  </option>
                );
              })}
            </select>
          </div>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-4 py-3 space-y-1">
          <button
            type="button"
            onClick={() => handleLinkClick('home', 'catalog')}
            className="block w-full text-left px-3 py-2.5 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-lg cursor-pointer"
          >
            iPhone Catalog
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('home', 'latest')}
            className="block w-full text-left px-3 py-2.5 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-lg cursor-pointer"
          >
            Latest Models
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('track')}
            className="block w-full text-left px-3 py-2.5 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-lg cursor-pointer"
          >
            Track Order
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('contact')}
            className="block w-full text-left px-3 py-2.5 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-lg cursor-pointer"
          >
            Contact Us &amp; FAQ
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('shipping')}
            className="block w-full text-left px-3 py-2.5 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-lg cursor-pointer"
          >
            Shipping Information
          </button>
          <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <PWAInstallButton variant="menu" />
          </div>
        </div>
      )}
    </header>
  );
};
