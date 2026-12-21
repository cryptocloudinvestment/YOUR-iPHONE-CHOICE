import React from 'react';
import {
  OFFICIAL_CONTACT_EMAIL,
  OFFICIAL_CONTACT_PHONE,
  OFFICIAL_WHATSAPP_MESSAGE,
  type SiteSettings,
} from '../../shared/types';
import type { ActiveRoute } from './Header';
import { PWAInstallButton } from './PWAInstallButton';

interface FooterProps {
  settings: SiteSettings;
  onNavigate: (route: ActiveRoute, anchor?: string) => void;
  onReplayIntro: () => void;
}

export const Footer: React.FC<FooterProps> = ({ settings, onNavigate, onReplayIntro }) => {
  const officialEmail = settings.supportEmail?.trim() || OFFICIAL_CONTACT_EMAIL;
  const officialPhone = settings.supportPhone?.trim() || OFFICIAL_CONTACT_PHONE;
  const cleanPhoneDigits = officialPhone.replace(/[^\d]/g, '');
  const telHref = cleanPhoneDigits ? `tel:+${cleanPhoneDigits}` : '';
  const whatsappHref = cleanPhoneDigits
    ? `https://wa.me/${cleanPhoneDigits}?text=${encodeURIComponent(OFFICIAL_WHATSAPP_MESSAGE)}`
    : '';

  return (
    <footer className="bg-zinc-100 text-zinc-700 border-t border-zinc-200 dark:bg-black dark:text-zinc-300 dark:border-zinc-800/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
        {/* Brand Column */}
        <div className="space-y-3">
          <h3 className="text-base font-bold tracking-tight text-zinc-950 dark:text-white">
            YOUR iPHONE CHOICE
          </h3>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Dedicated exclusively to authentic Apple iPhones from iPhone XR through the iPhone 18 Pro Max. No customer account required to browse or order.
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-500">
            Worldwide local currency pricing converted from {settings.baseCurrency || 'NGN'} ({settings.exchangeRates.provider}).
          </p>
        </div>

        {/* Store Navigation */}
        <div className="space-y-3">
          <h4 className="text-xs font-semibold tracking-wider text-zinc-500 dark:text-zinc-400 uppercase">
            Storefront
          </h4>
          <ul className="space-y-2 text-sm">
            <li>
              <button
                type="button"
                onClick={() => onNavigate('home', 'catalog')}
                className="hover:text-zinc-950 dark:hover:text-white transition-colors cursor-pointer"
              >
                All iPhone Models
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onNavigate('home', 'latest')}
                className="hover:text-zinc-950 dark:hover:text-white transition-colors cursor-pointer"
              >
                Latest Releases
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onNavigate('track')}
                className="hover:text-zinc-950 dark:hover:text-white transition-colors cursor-pointer"
              >
                Track Your Order
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={onReplayIntro}
                className="hover:text-zinc-950 dark:hover:text-white transition-colors cursor-pointer"
              >
                Replay Welcome Experience
              </button>
            </li>
          </ul>
        </div>

        {/* Customer Care & Policies */}
        <div className="space-y-3">
          <h4 className="text-xs font-semibold tracking-wider text-zinc-500 dark:text-zinc-400 uppercase">
            Support &amp; Legal
          </h4>
          <ul className="space-y-2 text-sm">
            <li>
              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="hover:text-zinc-950 dark:hover:text-white transition-colors cursor-pointer"
              >
                Contact Us &amp; FAQ
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onNavigate('shipping')}
                className="hover:text-zinc-950 dark:hover:text-white transition-colors cursor-pointer"
              >
                Shipping Information
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onNavigate('privacy')}
                className="hover:text-zinc-950 dark:hover:text-white transition-colors cursor-pointer"
              >
                Privacy Policy
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onNavigate('terms')}
                className="hover:text-zinc-950 dark:hover:text-white transition-colors cursor-pointer"
              >
                Terms &amp; Conditions
              </button>
            </li>
          </ul>
        </div>

        {/* Business Details & Admin Link */}
        <div className="space-y-3">
          <h4 className="text-xs font-semibold tracking-wider text-zinc-500 dark:text-zinc-400 uppercase">
            Store Operations
          </h4>
          <div className="space-y-1.5 text-sm text-zinc-600 dark:text-zinc-400">
            <p>
              Email:{' '}
              <a
                href={`mailto:${officialEmail}`}
                className="text-zinc-900 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-white underline underline-offset-4"
              >
                {officialEmail}
              </a>
            </p>
            <p>
              Phone:{' '}
              <a
                href={telHref}
                className="text-zinc-900 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-white underline underline-offset-4"
              >
                {officialPhone}
              </a>
            </p>
            <p>
              WhatsApp:{' '}
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="text-zinc-900 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-white underline underline-offset-4"
              >
                Chat on WhatsApp
              </a>
            </p>
          </div>
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white underline underline-offset-4 cursor-pointer"
            >
              Admin Portal
            </button>
            <PWAInstallButton variant="footer" />
          </div>
        </div>
      </div>

      <div className="border-t border-zinc-200 dark:border-zinc-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500 dark:text-zinc-500">
          <p>© {new Date().getFullYear()} YOUR iPHONE CHOICE. Dedicated Apple iPhone Storefront.</p>
          <p>Apple and iPhone are trademarks of Apple Inc.</p>
        </div>
      </div>
    </footer>
  );
};
