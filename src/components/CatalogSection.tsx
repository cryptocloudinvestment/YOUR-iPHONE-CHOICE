import React, { useMemo, useState } from 'react';
import { Search, SlidersHorizontal, ShoppingBag, Check } from 'lucide-react';
import type {
  CurrencyCode,
  DeviceCondition,
  ExchangeRateSnapshot,
  Product,
  ProductVariant,
} from '../../shared/types';
import { convertCurrencyClient, formatCurrency, getVariantDisplayPrice } from '../utils/currency';
import { IPhoneHardwareVisual } from './IPhoneHardwareVisual';

interface CatalogSectionProps {
  products: Product[];
  loading: boolean;
  currency: CurrencyCode;
  rates: ExchangeRateSnapshot;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product, variant: ProductVariant) => void;
}

const SERIES_OPTIONS = [
  'All Series',
  'iPhone 18 Series',
  'iPhone 17 Series',
  'iPhone 16 Series',
  'iPhone 15 Series',
  'iPhone 14 Series',
  'iPhone 13 Series',
  'iPhone 12 Series',
  'iPhone 11 Series',
  'iPhone SE Series',
  'iPhone XR & XS Series',
];

const STORAGE_OPTIONS = ['All', '64GB', '128GB', '256GB', '512GB', '1TB', '2TB'];

const CONDITION_OPTIONS: Array<'All' | DeviceCondition> = [
  'All',
  'Brand New (Sealed)',
  'Certified Refurbished',
  'Pre-Owned (Mint)',
];

type SortOption = 'featured' | 'newest' | 'price-asc' | 'price-desc';

export const CatalogSection: React.FC<CatalogSectionProps> = ({
  products,
  loading,
  currency,
  rates,
  onSelectProduct,
  onQuickAdd,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSeries, setSelectedSeries] = useState('All Series');
  const [selectedStorage, setSelectedStorage] = useState('All');
  const [selectedCondition, setSelectedCondition] = useState<'All' | DeviceCondition>('All');
  const [selectedColor, setSelectedColor] = useState('All');
  const [maxPriceUsd, setMaxPriceUsd] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [selectedColorMap, setSelectedColorMap] = useState<Record<string, string>>({});
  const [recentlyAddedId, setRecentlyAddedId] = useState<string | null>(null);

  const allColors = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      for (const v of p.variants) {
        set.add(v.color);
      }
    }
    return ['All', ...Array.from(set).sort()];
  }, [products]);

  const getMatchingVariants = (product: Product): ProductVariant[] => {
    const capUsd = maxPriceUsd !== 'all' ? Number(maxPriceUsd) : null;
    return product.variants.filter((v) => {
      if (selectedStorage !== 'All' && v.storage !== selectedStorage) return false;
      if (selectedCondition !== 'All' && v.condition !== selectedCondition) return false;
      if (selectedColor !== 'All' && v.color !== selectedColor) return false;
      if (capUsd != null) {
        const usdEquivalent = convertCurrencyClient(
          v.basePrice,
          v.baseCurrency || rates.base,
          'USD',
          rates,
        );
        if (usdEquivalent > capUsd) return false;
      }
      return true;
    });
  };

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (selectedSeries !== 'All Series' && p.series !== selectedSeries) return false;
      if (q) {
        const hit =
          p.name.toLowerCase().includes(q) ||
          p.series.toLowerCase().includes(q) ||
          p.chip.toLowerCase().includes(q) ||
          p.displaySize.toLowerCase().includes(q);
        if (!hit) return false;
      }
      const matching = getMatchingVariants(p);
      return matching.length > 0;
    });

    const getMinDisplay = (p: Product) => {
      const m = getMatchingVariants(p);
      const avail = m.filter((v) => v.isAvailable && v.stockQty > 0);
      const source = avail.length > 0 ? avail : m;
      return source.length > 0
        ? Math.min(...source.map((v) => getVariantDisplayPrice(v, currency, rates)))
        : 0;
    };

    const sorted = [...list];
    if (sortBy === 'newest') {
      sorted.sort((a, b) => b.releaseYear - a.releaseYear || a.sortOrder - b.sortOrder);
    } else if (sortBy === 'price-asc') {
      sorted.sort((a, b) => getMinDisplay(a) - getMinDisplay(b));
    } else if (sortBy === 'price-desc') {
      sorted.sort((a, b) => getMinDisplay(b) - getMinDisplay(a));
    } else {
      sorted.sort((a, b) => a.sortOrder - b.sortOrder);
    }
    return sorted;
  }, [
    products,
    searchQuery,
    selectedSeries,
    selectedStorage,
    selectedCondition,
    selectedColor,
    maxPriceUsd,
    sortBy,
    currency,
    rates,
  ]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedSeries('All Series');
    setSelectedStorage('All');
    setSelectedCondition('All');
    setSelectedColor('All');
    setMaxPriceUsd('all');
    setSortBy('featured');
  };

  const triggerQuickAdd = (product: Product, variant: ProductVariant) => {
    onQuickAdd(product, variant);
    setRecentlyAddedId(product.id);
    window.setTimeout(() => {
      setRecentlyAddedId((prev) => (prev === product.id ? null : prev));
    }, 1200);
  };

  return (
    <section id="catalog" className="bg-white dark:bg-zinc-950 py-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        {/* Heading + Search */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-1.5">
            <p className="text-xs font-mono tracking-[0.14em] text-zinc-500 dark:text-zinc-400 uppercase">
              Verified Apple iPhone Lineup · Displayed in {currency}
            </p>
            <h2 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Complete iPhone Catalogue
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Showing {filteredProducts.length} of {products.length} verified models from iPhone XR through iPhone 18 Pro Max.
            </p>
          </div>

          <div className="w-full lg:w-[360px]">
            <label htmlFor="catalog-search" className="sr-only">
              Search iPhone models
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="catalog-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search model, chip, or series..."
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
              />
            </div>
          </div>
        </div>

        {/* Series Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {SERIES_OPTIONS.map((series) => (
            <button
              key={series}
              type="button"
              onClick={() => setSelectedSeries(series)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedSeries === series
                  ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:border dark:border-zinc-800 dark:hover:bg-zinc-800'
              }`}
            >
              {series}
            </button>
          ))}
        </div>

        {/* Secondary Attribute Filters */}
        <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900/75 border border-zinc-200 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">Storage</label>
            <select
              value={selectedStorage}
              onChange={(e) => setSelectedStorage(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
            >
              {STORAGE_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s === 'All' ? 'All Capacities' : s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">Condition</label>
            <select
              value={selectedCondition}
              onChange={(e) => setSelectedCondition(e.target.value as 'All' | DeviceCondition)}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
            >
              {CONDITION_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {c === 'All' ? 'All Conditions' : c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">Finish / Colour</label>
            <select
              value={selectedColor}
              onChange={(e) => setSelectedColor(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
            >
              {allColors.map((col) => (
                <option key={col} value={col}>
                  {col === 'All' ? 'All Colours' : col}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
              Price Ceiling ({currency})
            </label>
            <select
              value={maxPriceUsd}
              onChange={(e) => setMaxPriceUsd(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
            >
              <option value="all">No Price Cap</option>
              {[350, 650, 1000, 1500].map((usdCap) => (
                <option key={usdCap} value={String(usdCap)}>
                  Up to {formatCurrency(convertCurrencyClient(usdCap, 'USD', currency, rates), currency)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">Sort By</label>
            <div className="flex items-center gap-2">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
              >
                <option value="featured">Featured Order</option>
                <option value="newest">Newest Models First</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
              </select>
              <button
                type="button"
                onClick={handleResetFilters}
                title="Reset all filters"
                className="px-3 py-2 text-xs font-medium border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden bg-white dark:bg-zinc-900 animate-pulse"
              >
                <div className="aspect-[4/3] bg-zinc-100 dark:bg-zinc-800" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-32 bg-zinc-200 dark:bg-zinc-800 rounded" />
                  <div className="h-5 w-48 bg-zinc-200 dark:bg-zinc-800 rounded" />
                  <div className="h-4 w-full bg-zinc-100 dark:bg-zinc-800/70 rounded" />
                  <div className="h-9 w-full bg-zinc-200 dark:bg-zinc-800 rounded-lg" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Empty State */}
        {!loading && filteredProducts.length === 0 && (
          <div className="border border-zinc-200 dark:border-zinc-800 rounded-2xl p-12 text-center space-y-4 bg-zinc-50 dark:bg-zinc-900">
            <SlidersHorizontal className="w-8 h-8 text-zinc-400 dark:text-zinc-500 mx-auto" />
            <div className="space-y-1">
              <h3 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                No iPhones match your current filters
              </h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                Try clearing a storage, condition, or colour filter to explore the full lineup.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetFilters}
              className="px-5 py-2.5 bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              Show All iPhones
            </button>
          </div>
        )}

        {/* 3-Column Product Grid */}
        {!loading && filteredProducts.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProducts.map((product) => {
              const matching = getMatchingVariants(product);
              const uniqueColors = Array.from(
                new Map(matching.map((v) => [v.color, v.colorHex])).entries(),
              );
              const uniqueStorages = Array.from(new Set(matching.map((v) => v.storage)));
              const uniqueConditions = Array.from(new Set(matching.map((v) => v.condition)));

              const activeColorName =
                selectedColorMap[product.id] &&
                uniqueColors.some(([c]) => c === selectedColorMap[product.id])
                  ? selectedColorMap[product.id]
                  : uniqueColors[0]?.[0] || '';

              const availableMatches = matching.filter(
                (v) => v.isAvailable && v.stockQty > 0,
              );
              const preferredVariant =
                availableMatches.find((v) => v.color === activeColorName) ||
                availableMatches[0] ||
                matching[0];
              const inStock = availableMatches.length > 0;
              const minDisplayPrice = getVariantDisplayPrice(
                preferredVariant,
                currency,
                rates,
              );

              const activeColorImageUrl =
                product.images?.find(
                  (img) => img.color && img.color.toLowerCase() === activeColorName.toLowerCase(),
                )?.url || product.imageUrl;

              return (
                <article
                  key={product.id}
                  className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden flex flex-col hover:-translate-y-0.5 hover:shadow-md dark:hover:border-zinc-700 transition-all duration-200"
                >
                  {/* Visual Frame */}
                  <button
                    type="button"
                    onClick={() => onSelectProduct(product)}
                    className="aspect-[4/3] w-full bg-white dark:bg-zinc-900 border-b border-zinc-100 dark:border-zinc-800 overflow-hidden cursor-pointer focus:outline-none"
                    aria-label={`View ${product.name} details`}
                  >
                    <IPhoneHardwareVisual
                      modelName={`${product.name}${activeColorName ? ` — ${activeColorName}` : ''}`}
                      imageUrl={activeColorImageUrl}
                      objectFit="contain"
                    />
                  </button>

                  {/* Card Details */}
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="truncate">
                          {product.series} · {product.releaseYear}
                        </span>
                        <span
                          className={`font-medium shrink-0 ${
                            inStock
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-700 dark:text-red-400'
                          }`}
                        >
                          {inStock ? 'In Stock' : 'Out of Stock'}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectProduct(product)}
                        className="text-left block cursor-pointer"
                      >
                        <h3 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50 hover:underline">
                          {product.name}
                        </h3>
                      </button>

                      <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-2">
                        {product.chip} · {product.displaySize}
                      </p>

                      <div className="text-xs text-zinc-500 dark:text-zinc-400 space-y-1">
                        <p>Storage: {uniqueStorages.join(' / ')}</p>
                        <p>Condition: {uniqueConditions.join(' · ')}</p>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <span className="text-xs text-zinc-500 dark:text-zinc-400">Finishes:</span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {uniqueColors.map(([cName, cHex]) => (
                            <button
                              key={cName}
                              type="button"
                              title={cName}
                              aria-label={`${product.name} ${cName}`}
                              onClick={() =>
                                setSelectedColorMap((prev) => ({
                                  ...prev,
                                  [product.id]: cName,
                                }))
                              }
                              style={{ backgroundColor: cHex }}
                              className={`w-4 h-4 rounded-full border cursor-pointer transition-transform ${
                                activeColorName === cName
                                  ? 'ring-2 ring-zinc-950 dark:ring-zinc-100 ring-offset-1 dark:ring-offset-zinc-900 scale-110 border-zinc-400 dark:border-zinc-500'
                                  : 'border-zinc-300 dark:border-zinc-600'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <div>
                          <span className="text-xs text-zinc-500 dark:text-zinc-400 block">
                            {preferredVariant.storage} · {preferredVariant.condition}
                          </span>
                          <span className="text-lg font-bold text-zinc-950 dark:text-zinc-50 font-mono tabular-nums">
                            {formatCurrency(minDisplayPrice, currency)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectProduct(product)}
                          className="text-xs font-semibold text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-zinc-50 underline underline-offset-4 cursor-pointer whitespace-nowrap"
                        >
                          Configure
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={!inStock}
                        onClick={() => triggerQuickAdd(product, preferredVariant)}
                        className={`w-full py-2.5 px-4 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap min-h-[40px] ${
                          inStock
                            ? 'bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white cursor-pointer'
                            : 'bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500 cursor-not-allowed'
                        }`}
                      >
                        {recentlyAddedId === product.id ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Added to Cart</span>
                          </>
                        ) : (
                          <>
                            <ShoppingBag className="w-3.5 h-3.5" />
                            <span>{inStock ? 'Add to Cart' : 'Out of Stock'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
