import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  CurrencyCode,
  DeviceCondition,
  ExchangeRateSnapshot,
  Product,
  ProductImageRecord,
  ProductVariant,
} from '../../shared/types';
import { formatCurrency, getVariantDisplayPrice, isSafeDisplayUrl } from '../utils/currency';

interface ProductDetailViewProps {
  product: Product;
  currency: CurrencyCode;
  baseCurrency: string;
  rates: ExchangeRateSnapshot;
  onBack: () => void;
  onAddToCart: (product: Product, variant: ProductVariant, quantity: number) => void;
}

type GalleryFilter = 'all' | 'finish' | 'angles' | 'camera';

export const ProductDetailView: React.FC<ProductDetailViewProps> = ({
  product,
  currency,
  baseCurrency,
  rates,
  onBack,
  onAddToCart,
}) => {
  const availableVariants = product.variants;

  const firstValid =
    availableVariants.find((v) => v.isAvailable && v.stockQty > 0) || availableVariants[0];

  const [selectedCondition, setSelectedCondition] = useState<DeviceCondition>(
    firstValid?.condition || 'Brand New (Sealed)',
  );
  const [selectedStorage, setSelectedStorage] = useState<string>(firstValid?.storage || '256GB');
  const [selectedColor, setSelectedColor] = useState<string>(firstValid?.color || 'Silver');
  const [quantity, setQuantity] = useState<number>(1);
  const [addedFeedback, setAddedFeedback] = useState(false);

  // Gallery, Zoom & Full-Screen Lightbox state
  const [galleryFilter, setGalleryFilter] = useState<GalleryFilter>('all');
  const [activeImageId, setActiveImageId] = useState<string>('');
  const [mainImgLoaded, setMainImgLoaded] = useState(false);
  const [mainImgError, setMainImgError] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState<{ x: number; y: number }>({ x: 50, y: 50 });
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxZoomed, setLightboxZoomed] = useState(false);

  // Build normalized gallery list sorted cleanly
  const allGalleryImages: ProductImageRecord[] = useMemo(() => {
    if (product.images && product.images.length > 0) {
      return product.images.filter((img) => isSafeDisplayUrl(img.url));
    }
    if (product.imageUrl && isSafeDisplayUrl(product.imageUrl)) {
      return [
        {
          id: `${product.id}-primary`,
          productId: product.id,
          color: firstValid?.color || null,
          viewType: 'finish',
          label: `${product.name} — Primary View`,
          url: product.imageUrl,
          sourceUrl: null,
          attribution: 'Apple Official Product Photo',
          sortOrder: 1,
        },
      ];
    }
    return [];
  }, [product, firstValid]);

  const filteredGallery = useMemo(() => {
    if (galleryFilter === 'all') return allGalleryImages;
    if (galleryFilter === 'finish') {
      return allGalleryImages.filter((g) => g.viewType === 'finish' || g.color);
    }
    if (galleryFilter === 'camera') {
      return allGalleryImages.filter((g) => g.viewType === 'camera');
    }
    // 'angles' => front, back, side, edge, design, press, detail
    return allGalleryImages.filter((g) => g.viewType !== 'finish');
  }, [allGalleryImages, galleryFilter]);

  const displayedGallery = filteredGallery.length > 0 ? filteredGallery : allGalleryImages;

  const activeImageIndex = useMemo(() => {
    if (displayedGallery.length === 0) return -1;
    const idx = displayedGallery.findIndex((g) => g.id === activeImageId);
    return idx >= 0 ? idx : 0;
  }, [displayedGallery, activeImageId]);

  const currentImage: ProductImageRecord | null =
    activeImageIndex >= 0 ? displayedGallery[activeImageIndex] : null;

  // Reset when product changes
  useEffect(() => {
    const valid =
      product.variants.find((v) => v.isAvailable && v.stockQty > 0) || product.variants[0];
    setSelectedCondition(valid?.condition || 'Brand New (Sealed)');
    setSelectedStorage(valid?.storage || '256GB');
    setSelectedColor(valid?.color || '');
    setQuantity(1);
    setGalleryFilter('all');
    setIsZoomed(false);
    setLightboxOpen(false);
    setLightboxZoomed(false);

    const matchingFinishImg = product.images?.find(
      (img) => valid?.color && img.color?.toLowerCase() === valid.color.toLowerCase(),
    );
    setActiveImageId(matchingFinishImg?.id || product.images?.[0]?.id || `${product.id}-primary`);
  }, [product.id]);

  // Reset loading state whenever displayed URL changes
  useEffect(() => {
    setMainImgLoaded(false);
    setMainImgError(false);
  }, [currentImage?.url]);

  // Keyboard navigation inside Fullscreen Lightbox
  useEffect(() => {
    if (!lightboxOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxOpen(false);
        setLightboxZoomed(false);
      } else if (e.key === 'ArrowRight' && displayedGallery.length > 1) {
        const nextIdx = (activeImageIndex + 1) % displayedGallery.length;
        setActiveImageId(displayedGallery[nextIdx].id);
        setLightboxZoomed(false);
      } else if (e.key === 'ArrowLeft' && displayedGallery.length > 1) {
        const prevIdx =
          (activeImageIndex - 1 + displayedGallery.length) % displayedGallery.length;
        setActiveImageId(displayedGallery[prevIdx].id);
        setLightboxZoomed(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxOpen, activeImageIndex, displayedGallery]);

  const conditions = useMemo(
    () => Array.from(new Set(availableVariants.map((v) => v.condition))),
    [availableVariants],
  );

  const storages = useMemo(
    () =>
      Array.from(
        new Set(
          availableVariants
            .filter((v) => v.condition === selectedCondition)
            .map((v) => v.storage),
        ),
      ),
    [availableVariants, selectedCondition],
  );

  const colors = useMemo(() => {
    const matching = availableVariants.filter(
      (v) => v.condition === selectedCondition && v.storage === selectedStorage,
    );
    const fallback = matching.length > 0 ? matching : availableVariants;
    return Array.from(new Map(fallback.map((v) => [v.color, v.colorHex])).entries());
  }, [availableVariants, selectedCondition, selectedStorage]);

  const activeVariant = useMemo(() => {
    return (
      availableVariants.find(
        (v) =>
          v.condition === selectedCondition &&
          v.storage === selectedStorage &&
          v.color === selectedColor,
      ) ||
      availableVariants.find(
        (v) => v.condition === selectedCondition && v.storage === selectedStorage,
      ) ||
      availableVariants[0]
    );
  }, [availableVariants, selectedCondition, selectedStorage, selectedColor]);

  const handleConditionChange = (cond: DeviceCondition) => {
    setSelectedCondition(cond);
    const matchingStorages = availableVariants
      .filter((v) => v.condition === cond)
      .map((v) => v.storage);
    if (!matchingStorages.includes(selectedStorage) && matchingStorages[0]) {
      setSelectedStorage(matchingStorages[0]);
    }
    setQuantity(1);
  };

  const handleStorageChange = (storage: string) => {
    setSelectedStorage(storage);
    setQuantity(1);
  };

  const handleColorChange = (color: string) => {
    setSelectedColor(color);
    setQuantity(1);
    setIsZoomed(false);

    // Switch gallery viewer directly to that exact colour's verified Apple photograph
    const matchingImg = allGalleryImages.find(
      (img) => img.color && img.color.toLowerCase() === color.toLowerCase(),
    );
    if (matchingImg) {
      setGalleryFilter('all');
      setActiveImageId(matchingImg.id);
    }
  };

  const handleStepGallery = (direction: -1 | 1) => {
    if (displayedGallery.length <= 1) return;
    const nextIdx =
      (activeImageIndex + direction + displayedGallery.length) % displayedGallery.length;
    setActiveImageId(displayedGallery[nextIdx].id);
    setIsZoomed(false);
    setLightboxZoomed(false);
  };

  const handlePointerMoveZoom = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isZoomed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setZoomOrigin({ x, y });
  };

  const inStock = Boolean(
    activeVariant && activeVariant.isAvailable && activeVariant.stockQty > 0,
  );
  const maxQty = activeVariant ? Math.max(1, activeVariant.stockQty) : 1;

  const displayPrice = activeVariant
    ? getVariantDisplayPrice(activeVariant, currency, rates)
    : 0;
  const basePriceDisplay = activeVariant
    ? getVariantDisplayPrice(activeVariant, baseCurrency, rates)
    : 0;

  const handleAdd = () => {
    if (!activeVariant || !inStock) return;
    onAddToCart(product, activeVariant, Math.min(quantity, activeVariant.stockQty));
    setAddedFeedback(true);
    window.setTimeout(() => setAddedFeedback(false), 1600);
  };

  const hasCameraShots = allGalleryImages.some((g) => g.viewType === 'camera');
  const hasAngleShots = allGalleryImages.some((g) => g.viewType !== 'finish');

  return (
    <section className="bg-white dark:bg-zinc-950 py-8 sm:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to iPhone Catalogue</span>
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* LEFT: Multi-Angle Product Photography Gallery */}
          <div className="lg:col-span-7 lg:sticky lg:top-24 space-y-4">
            {/* Main Stage */}
            <div className="relative rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
              {/* Gallery Top Toolbar */}
              <div className="px-4 py-2.5 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-semibold text-zinc-950 dark:text-zinc-50 truncate">
                    {currentImage?.label || `${product.name} — ${activeVariant?.color}`}
                  </span>
                  {displayedGallery.length > 0 && (
                    <span className="text-zinc-400 dark:text-zinc-500 font-mono shrink-0">
                      {activeImageIndex + 1}/{displayedGallery.length}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsZoomed((z) => !z)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                      isZoomed
                        ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100'
                        : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-100 dark:bg-zinc-800 dark:text-zinc-200 dark:border-zinc-700 dark:hover:bg-zinc-700'
                    }`}
                  >
                    {isZoomed ? (
                      <>
                        <ZoomOut className="w-3.5 h-3.5" />
                        <span>Reset Zoom</span>
                      </>
                    ) : (
                      <>
                        <ZoomIn className="w-3.5 h-3.5" />
                        <span>Zoom</span>
                      </>
                    )}
                  </button>

                  {currentImage && !mainImgError && (
                    <button
                      type="button"
                      onClick={() => {
                        setLightboxOpen(true);
                        setLightboxZoomed(false);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:bg-zinc-800 dark:text-zinc-200 dark:border-zinc-700 dark:hover:bg-zinc-700 text-xs font-medium transition-colors cursor-pointer"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Full Screen</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Interactive Main Canvas (kept pure white so genuine iPhone photos stay 100% true-color) */}
              <div className="dark:p-3 dark:bg-zinc-900">
                <div
                  onMouseMove={handlePointerMoveZoom}
                  onMouseLeave={() => {
                    if (isZoomed) setZoomOrigin({ x: 50, y: 50 });
                  }}
                  onClick={() => {
                    if (!currentImage || mainImgError) return;
                    if (isZoomed) {
                      setIsZoomed(false);
                    } else {
                      setLightboxOpen(true);
                      setLightboxZoomed(false);
                    }
                  }}
                  className={`relative aspect-[4/3] w-full bg-white dark:rounded-xl flex items-center justify-center overflow-hidden select-none ${
                    isZoomed ? 'cursor-zoom-out' : currentImage && !mainImgError ? 'cursor-zoom-in' : ''
                  }`}
                >
                  {currentImage && !mainImgError ? (
                    <>
                      {!mainImgLoaded && (
                        <div
                          aria-hidden="true"
                          className="absolute inset-6 rounded-xl bg-zinc-100 animate-pulse"
                        />
                      )}
                      <img
                        key={currentImage.url}
                        src={currentImage.url}
                        alt={`${product.name} — ${currentImage.label}`}
                        referrerPolicy="no-referrer"
                        onLoad={() => setMainImgLoaded(true)}
                        onError={() => setMainImgError(true)}
                        style={
                          isZoomed
                            ? {
                                transform: 'scale(2.1)',
                                transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                              }
                            : undefined
                        }
                        className={`w-full h-full object-contain p-4 sm:p-6 transition-[opacity,transform] duration-200 ${
                          mainImgLoaded ? 'opacity-100' : 'opacity-0'
                        }`}
                      />
                    </>
                  ) : (
                    <div className="flex flex-col items-center justify-center gap-2 text-zinc-400 p-8 text-center">
                      <Smartphone className="w-10 h-10 stroke-[1.5]" />
                      <p className="text-sm font-medium text-zinc-600">{product.name}</p>
                      <p className="text-xs text-zinc-400">
                        Product photograph temporarily unavailable
                      </p>
                    </div>
                  )}

                  {/* Prev / Next Navigation Buttons */}
                  {displayedGallery.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStepGallery(-1);
                        }}
                        aria-label="Previous product view"
                        className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/95 border border-zinc-200 shadow-sm flex items-center justify-center text-zinc-800 hover:bg-zinc-950 hover:text-white transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStepGallery(1);
                        }}
                        aria-label="Next product view"
                        className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/95 border border-zinc-200 shadow-sm flex items-center justify-center text-zinc-800 hover:bg-zinc-950 hover:text-white transition-colors cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Footer Attribution & Hint */}
              {currentImage && (
                <div className="px-4 py-2 border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900 flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span>Source: {currentImage.attribution}</span>
                  <span>
                    {isZoomed
                      ? 'Move pointer to inspect hardware details · Click to reset'
                      : 'Click image for full-screen viewer'}
                  </span>
                </div>
              )}
            </div>

            {/* Angle Category Filter Tabs */}
            {allGalleryImages.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: `All Views (${allGalleryImages.length})`, show: true },
                    {
                      id: 'finish',
                      label: 'Finishes',
                      show: allGalleryImages.some((g) => g.viewType === 'finish' || g.color),
                    },
                    { id: 'angles', label: 'Front · Back · Sides · Edges', show: hasAngleShots },
                    { id: 'camera', label: 'Camera Close-Up', show: hasCameraShots },
                  ] as const
                )
                  .filter((t) => t.show)
                  .map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setGalleryFilter(tab.id);
                        setIsZoomed(false);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        galleryFilter === tab.id
                          ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                          : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:border dark:border-zinc-800 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
              </div>
            )}

            {/* Thumbnail Strip */}
            {displayedGallery.length > 1 && (
              <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-7 gap-2.5">
                {displayedGallery.map((img, idx) => {
                  const isActive = idx === activeImageIndex;
                  return (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => {
                        setActiveImageId(img.id);
                        setIsZoomed(false);
                        if (img.color) {
                          setSelectedColor(img.color);
                        }
                      }}
                      title={img.label}
                      className={`group flex flex-col rounded-xl border overflow-hidden bg-white dark:bg-zinc-900 transition-all cursor-pointer text-left ${
                        isActive
                          ? 'border-zinc-950 dark:border-zinc-100 ring-2 ring-zinc-950/20 dark:ring-zinc-100/25'
                          : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                      }`}
                    >
                      <div className="aspect-square w-full bg-white p-1.5 flex items-center justify-center overflow-hidden">
                        <img
                          src={img.url}
                          alt={img.label}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-150"
                        />
                      </div>
                      <span className="px-1.5 py-1 text-[10px] leading-tight text-zinc-600 dark:text-zinc-300 truncate border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 w-full">
                        {img.color || img.viewType.toUpperCase()}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Hardware Specifications Summary Card */}
            <div className="p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Verified Apple Hardware Specifications
              </h3>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs text-zinc-500 dark:text-zinc-400">Chipset</dt>
                  <dd className="font-medium text-zinc-950 dark:text-zinc-50">{product.chip}</dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500 dark:text-zinc-400">Display</dt>
                  <dd className="font-medium text-zinc-950 dark:text-zinc-50">{product.displaySize}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-zinc-500 dark:text-zinc-400">Camera Architecture</dt>
                  <dd className="font-medium text-zinc-950 dark:text-zinc-50">{product.cameraSummary}</dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500 dark:text-zinc-400">Selected Configuration</dt>
                  <dd className="font-medium text-zinc-950 dark:text-zinc-50">
                    {activeVariant?.storage} · {activeVariant?.color}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500 dark:text-zinc-400">Condition &amp; Release Year</dt>
                  <dd className="font-medium text-zinc-950 dark:text-zinc-50">
                    {activeVariant?.condition} · {product.releaseYear}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          {/* RIGHT: Purchase & Configuration Module */}
          <div className="lg:col-span-5 space-y-6 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 sm:p-8 bg-white dark:bg-zinc-900">
            <div className="space-y-2 border-b border-zinc-200 dark:border-zinc-800 pb-5">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {product.series} · Released {product.releaseYear} · SKU {activeVariant?.sku || '—'}
              </p>
              <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                {product.name}
              </h1>
              <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">{product.description}</p>
            </div>

            {/* Price & Availability */}
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Local Display Price ({currency})</p>
                <p className="text-3xl font-bold text-zinc-950 dark:text-zinc-50 font-mono tabular-nums mt-0.5">
                  {formatCurrency(displayPrice, currency)}
                </p>
                {currency !== baseCurrency && activeVariant && (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                    Estimated conversion from store base price{' '}
                    <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-200">
                      {formatCurrency(basePriceDisplay, baseCurrency)} ({baseCurrency})
                    </span>{' '}
                    via {rates.provider}.
                  </p>
                )}
              </div>

              <div className="text-right">
                <span
                  className={`text-xs font-semibold ${
                    inStock
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {inStock
                    ? `In Stock (${activeVariant?.stockQty} available)`
                    : 'Currently Out of Stock'}
                </span>
              </div>
            </div>

            {/* Condition Selector */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                1. Condition
              </label>
              <div className="grid grid-cols-1 gap-2">
                {conditions.map((cond) => (
                  <button
                    key={cond}
                    type="button"
                    onClick={() => handleConditionChange(cond)}
                    className={`px-3.5 py-2.5 rounded-lg border text-xs font-semibold text-left transition-colors cursor-pointer ${
                      selectedCondition === cond
                        ? 'border-zinc-950 bg-zinc-950 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950'
                        : 'border-zinc-200 bg-white text-zinc-800 hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:border-zinc-500'
                    }`}
                  >
                    {cond}
                  </button>
                ))}
              </div>
            </div>

            {/* Storage Selector */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                2. Storage Capacity
              </label>
              <div className="flex flex-wrap gap-2.5">
                {storages.map((storage) => (
                  <button
                    key={storage}
                    type="button"
                    onClick={() => handleStorageChange(storage)}
                    className={`px-4 py-2.5 rounded-lg border text-sm font-semibold font-mono transition-colors cursor-pointer ${
                      selectedStorage === storage
                        ? 'border-zinc-950 bg-zinc-950 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950'
                        : 'border-zinc-200 bg-white text-zinc-800 hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:border-zinc-500'
                    }`}
                  >
                    {storage}
                  </button>
                ))}
              </div>
            </div>

            {/* Finish / Colour Selector */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                3. Finish — <span className="text-zinc-950 dark:text-zinc-50">{activeVariant?.color}</span>
              </label>
              <div className="flex flex-wrap gap-2.5">
                {colors.map(([colorName, colorHex]) => (
                  <button
                    key={colorName}
                    type="button"
                    onClick={() => handleColorChange(colorName)}
                    className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                      activeVariant?.color === colorName
                        ? 'border-zinc-950 bg-zinc-100 text-zinc-950 dark:border-zinc-100 dark:bg-zinc-800 dark:text-zinc-50'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-500'
                    }`}
                  >
                    <span
                      style={{ backgroundColor: colorHex }}
                      className="w-4 h-4 rounded-full border border-zinc-300 dark:border-zinc-600 shrink-0"
                    />
                    <span>{colorName}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Quantity & Add to Cart */}
            <div className="pt-2 space-y-4">
              <div className="flex items-center gap-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                  Quantity
                </span>
                <div className="inline-flex items-center border border-zinc-200 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-950">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="w-10 h-10 flex items-center justify-center text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800 cursor-pointer rounded-l-lg"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-10 text-center text-sm font-semibold font-mono tabular-nums text-zinc-950 dark:text-zinc-50">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                    className="w-10 h-10 flex items-center justify-center text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800 cursor-pointer rounded-r-lg"
                    aria-label="Increase quantity"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={!inStock}
                onClick={handleAdd}
                className={`w-full py-3.5 px-6 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition-colors min-h-[48px] ${
                  inStock
                    ? 'bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white cursor-pointer'
                    : 'bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500 cursor-not-allowed'
                }`}
              >
                {addedFeedback ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Added to Shopping Cart</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-4 h-4" />
                    <span>
                      {inStock
                        ? `Add to Cart — ${formatCurrency(displayPrice * quantity, currency)}`
                        : 'Out of Stock'}
                    </span>
                  </>
                )}
              </button>

              <div className="p-3.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-start gap-2.5 text-xs text-zinc-600 dark:text-zinc-400">
                <ShieldCheck className="w-4 h-4 text-zinc-800 dark:text-zinc-200 shrink-0 mt-0.5" />
                <p>
                  Guest checkout enabled — no customer account required. Local currency figures are live estimates when payment will eventually be collected in {baseCurrency}.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Full-Screen Image Lightbox Viewer */}
      {lightboxOpen && currentImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${product.name} Full-Screen Gallery`}
          className="fixed inset-0 z-50 bg-zinc-950/95 text-white flex flex-col"
        >
          {/* Lightbox Top Bar */}
          <div className="px-4 sm:px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">
                {product.name} — {currentImage.label}
              </p>
              <p className="text-xs text-zinc-400">
                {activeImageIndex + 1} of {displayedGallery.length} · {currentImage.attribution}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setLightboxZoomed((z) => !z)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium cursor-pointer"
              >
                {lightboxZoomed ? (
                  <>
                    <ZoomOut className="w-4 h-4" />
                    <span>1x View</span>
                  </>
                ) : (
                  <>
                    <ZoomIn className="w-4 h-4" />
                    <span>2x Zoom</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setLightboxOpen(false);
                  setLightboxZoomed(false);
                }}
                aria-label="Close full-screen image viewer"
                className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Lightbox Main Image Stage */}
          <div className="relative flex-1 flex items-center justify-center p-4 sm:p-8 overflow-auto">
            <div className="bg-white rounded-2xl p-4 sm:p-6 max-w-4xl w-full max-h-[72vh] flex items-center justify-center overflow-auto">
              <img
                src={currentImage.url}
                alt={`${product.name} — ${currentImage.label}`}
                referrerPolicy="no-referrer"
                onClick={() => setLightboxZoomed((z) => !z)}
                className={`transition-transform duration-200 cursor-zoom-in ${
                  lightboxZoomed
                    ? 'scale-150 sm:scale-[1.75] cursor-zoom-out max-h-[64vh] object-contain'
                    : 'max-h-[64vh] w-auto object-contain'
                }`}
              />
            </div>

            {displayedGallery.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => handleStepGallery(-1)}
                  aria-label="Previous image"
                  className="fixed left-3 sm:left-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleStepGallery(1)}
                  aria-label="Next image"
                  className="fixed right-3 sm:right-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>

          {/* Lightbox Bottom Thumbnail Bar */}
          {displayedGallery.length > 1 && (
            <div className="px-4 sm:px-6 py-3 border-t border-white/10 overflow-x-auto">
              <div className="flex items-center gap-2 mx-auto w-max">
                {displayedGallery.map((img, idx) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => {
                      setActiveImageId(img.id);
                      setLightboxZoomed(false);
                    }}
                    className={`w-14 h-14 rounded-lg bg-white p-1 overflow-hidden border-2 shrink-0 cursor-pointer ${
                      idx === activeImageIndex
                        ? 'border-white ring-2 ring-white/50'
                        : 'border-transparent opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={img.url}
                      alt={img.label}
                      className="w-full h-full object-contain"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
