import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { CurrencyCode, ExchangeRateSnapshot, Product } from '../../shared/types';
import { formatCurrency, getVariantDisplayPrice } from '../utils/currency';
import { IPhoneHardwareVisual } from './IPhoneHardwareVisual';

interface HeroAndFeaturedProps {
  products: Product[];
  currency: CurrencyCode;
  rates: ExchangeRateSnapshot;
  onSelectProduct: (product: Product) => void;
  onBrowseCatalog: () => void;
  onTrackOrder: () => void;
}

export const HeroAndFeatured: React.FC<HeroAndFeaturedProps> = ({
  products,
  currency,
  rates,
  onSelectProduct,
  onBrowseCatalog,
  onTrackOrder,
}) => {
  const spotlightMap: Array<{
    slug: string;
    label: string;
    subtitle: string;
    fallbackImage: string;
  }> = [
    {
      slug: 'iphone-18-pro-max',
      label: 'iPhone 18 Pro Max',
      subtitle: 'A20 Pro 2nm · Burgundy, Glacier, Silver & Black',
      fallbackImage: '/images/iphones/iphone-18-pro-max/color-burgundy.jpg',
    },
    {
      slug: 'iphone-17-pro-max',
      label: 'iPhone 17 Pro Max',
      subtitle: 'A19 Pro · Triple 48MP Pro Fusion',
      fallbackImage: '/images/iphones/iphone-17-pro-max/color-cosmic-orange.jpg',
    },
    {
      slug: 'iphone-air',
      label: 'iPhone Air',
      subtitle: '5.6mm Ultra-Thin Titanium',
      fallbackImage: '/images/iphones/iphone-air/color-cloud-white.jpg',
    },
    {
      slug: 'iphone-duo',
      label: 'iPhone Duo',
      subtitle: '7.6-inch Foldable Titanium OLED',
      fallbackImage: '/images/iphones/iphone-duo/color-night-sky.jpg',
    },
  ];

  const getProductBySlug = (slug: string): Product | undefined =>
    products.find((p) => p.slug === slug);

  const getMinPrice = (product: Product | undefined): string => {
    if (!product || product.variants.length === 0) return 'Configure in Admin';
    const available = product.variants.filter((v) => v.isAvailable && v.stockQty > 0);
    const list = available.length > 0 ? available : product.variants;
    const min = Math.min(...list.map((v) => getVariantDisplayPrice(v, currency, rates)));
    return `From ${formatCurrency(min, currency)}`;
  };

  return (
    <>
      {/* Hero Section */}
      <section className="bg-white dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-mono tracking-[0.16em] text-zinc-500 dark:text-zinc-400 uppercase">
                YOUR iPHONE CHOICE · Official Lineup
              </p>
              <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 leading-[1.08] [text-wrap:balance]">
                Every Apple iPhone. Purely Curated.
              </h1>
              <p className="text-base text-zinc-600 dark:text-zinc-300 leading-relaxed max-w-lg">
                Browse verified iPhones from the classic iPhone XR to the flagship iPhone 18 Pro Max and iPhone Duo. Prices convert automatically to your local currency — order directly with zero account sign-up.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onBrowseCatalog}
                className="inline-flex items-center gap-2 bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white px-6 py-3 rounded-lg text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
              >
                <span>Shop All iPhones</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onTrackOrder}
                className="inline-flex items-center gap-2 bg-white text-zinc-900 border border-zinc-300 hover:bg-zinc-50 dark:bg-zinc-900 dark:text-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800 px-6 py-3 rounded-lg text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
              >
                <span>Track Order</span>
              </button>
            </div>

            <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
              <span>iPhone XR to 18 Pro Max</span>
              <span aria-hidden="true">·</span>
              <span>Live Global Currency Pricing</span>
              <span aria-hidden="true">·</span>
              <span>No Customer Registration</span>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="relative w-full h-full min-h-[290px] sm:min-h-[400px] rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-black">
              <img
                src="/images/iphones/hero/iphone-18-pro-hero.jpg"
                alt="iPhone 18 Pro & iPhone 18 Pro Max official showcase"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain object-center"
              />
              <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 bg-gradient-to-t from-black/85 via-black/40 to-transparent text-white flex items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-mono tracking-wider text-zinc-300 uppercase">
                    Flagship Spotlight
                  </p>
                  <p className="text-lg sm:text-xl font-semibold">
                    iPhone 18 Pro &amp; iPhone 18 Pro Max
                  </p>
                </div>
                {getProductBySlug('iphone-18-pro-max') && (
                  <button
                    type="button"
                    onClick={() => onSelectProduct(getProductBySlug('iphone-18-pro-max')!)}
                    className="bg-white text-zinc-950 px-4 py-2 rounded-lg text-xs font-semibold hover:bg-zinc-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Configure
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Latest Available Series Spotlight */}
      <section id="latest" className="bg-[#F5F5F7] dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-mono tracking-[0.14em] text-zinc-500 dark:text-zinc-400 uppercase">
                Latest Generations
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                Featured Flagship Releases
              </h2>
            </div>
            <button
              type="button"
              onClick={onBrowseCatalog}
              className="text-sm font-semibold text-zinc-900 hover:text-zinc-600 dark:text-zinc-200 dark:hover:text-white inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
            >
              <span>View complete XR–18 lineup</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {spotlightMap.map((slot) => {
              const prod = getProductBySlug(slot.slug);
              return (
                <button
                  key={slot.slug}
                  type="button"
                  disabled={!prod}
                  onClick={() => prod && onSelectProduct(prod)}
                  className="group text-left bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden hover:-translate-y-0.5 hover:shadow-lg dark:hover:border-zinc-700 transition-all duration-200 flex flex-col cursor-pointer"
                >
                  <div className="aspect-[4/3] w-full bg-white dark:bg-zinc-900 border-b border-zinc-100 dark:border-zinc-800 overflow-hidden group-hover:scale-[1.02] transition-transform duration-200">
                    <IPhoneHardwareVisual
                      modelName={slot.label}
                      imageUrl={prod?.imageUrl || slot.fallbackImage}
                      objectFit="contain"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                    <div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {prod?.series || 'Apple iPhone'} · {prod?.releaseYear || 2026}
                      </p>
                      <h3 className="text-base font-semibold text-zinc-950 dark:text-zinc-50 mt-1">
                        {slot.label}
                      </h3>
                      <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">{slot.subtitle}</p>
                    </div>
                    <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
                      <span className="text-sm font-semibold text-zinc-950 dark:text-zinc-100 font-mono tabular-nums">
                        {getMinPrice(prod)}
                      </span>
                      <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400 group-hover:text-zinc-950 dark:group-hover:text-zinc-100">
                        Select →
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
};
