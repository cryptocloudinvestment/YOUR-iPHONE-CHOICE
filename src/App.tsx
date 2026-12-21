import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, ArrowUp } from 'lucide-react';
import {
  DEFAULT_SUPPORTED_CURRENCIES,
  FALLBACK_USD_RATES,
  FEATURED_COUNTRY_LIST,
  OFFICIAL_CONTACT_EMAIL,
  OFFICIAL_CONTACT_PHONE,
  SUPPORTED_COUNTRIES,
  WORLD_CURRENCIES,
  type CartItem,
  type CurrencyCode,
  type ExchangeRateSnapshot,
  type GeoDetectionResult,
  type OrderRecord,
  type Product,
  type ProductVariant,
  type SiteSettings,
} from '../shared/types';
import { WelcomeScreen } from './components/WelcomeScreen';
import { Header, type ActiveRoute } from './components/Header';
import { HeroAndFeatured } from './components/HeroAndFeatured';
import { CatalogSection } from './components/CatalogSection';
import { ProductDetailView } from './components/ProductDetailView';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutView, OrderConfirmationView } from './components/CheckoutAndConfirmation';
import { OrderTrackingView } from './components/OrderTrackingView';
import { ContactView, LegalPageView } from './components/ContactAndLegalViews';
import { AdminPortalView } from './components/AdminPortalView';
import { Footer } from './components/Footer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { useTheme } from './utils/theme';

function buildFallbackSnapshot(): ExchangeRateSnapshot {
  const basePerUsd = FALLBACK_USD_RATES.NGN || 1400;
  const ratesFromBase: Record<string, number> = {};
  for (const [code, perUsd] of Object.entries(FALLBACK_USD_RATES)) {
    ratesFromBase[code] = perUsd / basePerUsd;
  }
  const now = new Date().toISOString();
  return {
    base: 'NGN',
    ratesFromBase,
    usdRates: { ...FALLBACK_USD_RATES },
    provider: 'Fallback Reference',
    updatedAt: now,
    nextRefreshAt: now,
  };
}

const DEFAULT_SITE_SETTINGS: SiteSettings = {
  storeName: 'YOUR iPHONE CHOICE',
  baseCurrency: 'NGN',
  fxProvider: 'open-er-api',
  fxUpdateFrequencyMinutes: 360,
  supportedCurrencies: DEFAULT_SUPPORTED_CURRENCIES,
  supportEmail: OFFICIAL_CONTACT_EMAIL,
  supportPhone: OFFICIAL_CONTACT_PHONE,
  businessAddress: '',
  shippingNotice:
    'International shipping logistics and regional delivery fees are configured by the administrator before live dispatch.',
  paymentNotice:
    'Online payment is not active yet. Payment instructions will be provided once the payment system is configured.',
  shippingConfigured: false,
  enabledCountries: Array.from(SUPPORTED_COUNTRIES),
  allowAutoFx: true,
  paymentConfig: {
    provider: 'none',
    enabled: false,
    publicKeyConfigured: false,
    secretKeyConfigured: false,
    webhookSecretConfigured: false,
    mode: 'disabled',
  },
  emailNotificationsConfigured: false,
  exchangeRates: buildFallbackSnapshot(),
};

const CART_STORAGE_KEY = 'yic_cart_v1';
const VISITOR_LOCALE_KEY = 'yic_visitor_locale_v1';

interface SavedVisitorLocale {
  country: string;
  countryFlag: string;
  currency: string;
  manualOverride: boolean;
}

function readSavedLocale(): SavedVisitorLocale | null {
  try {
    const raw = localStorage.getItem(VISITOR_LOCALE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedVisitorLocale>;
    if (
      typeof parsed.country === 'string' &&
      typeof parsed.currency === 'string' &&
      parsed.manualOverride === true
    ) {
      return {
        country: parsed.country,
        countryFlag: typeof parsed.countryFlag === 'string' ? parsed.countryFlag : '🌍',
        currency: parsed.currency.toUpperCase(),
        manualOverride: true,
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function persistSavedLocale(locale: SavedVisitorLocale | null): void {
  try {
    if (!locale) {
      localStorage.removeItem(VISITOR_LOCALE_KEY);
    } else {
      localStorage.setItem(VISITOR_LOCALE_KEY, JSON.stringify(locale));
    }
  } catch {
    // ignore storage errors
  }
}

function isAdminUrlPath(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.replace(/\/+$/, '') === '/admin';
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="max-w-xl mx-auto my-12 p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl text-center space-y-3">
          <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">Unable to load view</h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 break-words">
            Please refresh the page or sign in again to continue.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="px-4 py-2 bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950 text-xs font-semibold rounded-lg cursor-pointer"
          >
            Try Again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  const { theme, toggleTheme } = useTheme();
  const [showWelcome, setShowWelcome] = useState<boolean>(() => !isAdminUrlPath());

  const [initialSavedLocale] = useState<SavedVisitorLocale | null>(() => readSavedLocale());

  const [activeRoute, setActiveRoute] = useState<ActiveRoute>(() =>
    isAdminUrlPath() ? 'admin' : 'home',
  );
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);

  const [currency, setCurrency] = useState<CurrencyCode>(
    initialSavedLocale?.currency || 'NGN',
  );
  const [country, setCountry] = useState<string>(
    initialSavedLocale?.country || 'Nigeria',
  );
  const [countryFlag, setCountryFlag] = useState<string>(
    initialSavedLocale?.countryFlag || '🇳🇬',
  );
  const [isManualOverride, setIsManualOverride] = useState<boolean>(
    Boolean(initialSavedLocale?.manualOverride),
  );
  const [localeSourceLabel, setLocaleSourceLabel] = useState<string>(
    initialSavedLocale?.manualOverride ? 'Selected manually' : 'Detecting region...',
  );

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const [trackPrefillOrderNumber, setTrackPrefillOrderNumber] = useState('');

  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });

  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage errors
    }
  }, [cart]);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3000);
  };

  const applyAutoGeoDetection = async () => {
    try {
      const geoRes = await fetch('/api/geo-currency');
      if (!geoRes.ok) throw new Error('Geo unavailable');
      const geoJson = (await geoRes.json()) as {
        geo: GeoDetectionResult;
        effectiveCurrency: string;
      };
      const geo = geoJson.geo;
      const effCurrency = (geoJson.effectiveCurrency || 'NGN').toUpperCase();
      setCountry(geo.countryName || 'Nigeria');
      setCountryFlag(geo.flag || WORLD_CURRENCIES[effCurrency]?.defaultFlag || '🇳🇬');
      setCurrency(effCurrency);
      setIsManualOverride(false);
      setLocaleSourceLabel(
        geo.detected ? `Auto-detected · ${geo.countryCode}` : `Default · ${effCurrency}`,
      );
    } catch {
      setCountry('Nigeria');
      setCountryFlag('🇳🇬');
      setCurrency('NGN');
      setIsManualOverride(false);
      setLocaleSourceLabel('Default · NGN');
    }
  };

  const fetchCatalogAndSettings = async (runGeoIfNoOverride = false) => {
    setLoadingProducts(true);
    setLoadError('');
    try {
      const [prodRes, setRes] = await Promise.all([
        fetch('/api/products'),
        fetch('/api/settings'),
      ]);
      if (!prodRes.ok) throw new Error('Failed to load catalog');
      const prodJson = await prodRes.json();
      setProducts(prodJson.products || []);

      if (setRes.ok) {
        const setJson = await setRes.json();
        if (setJson.settings) setSettings(setJson.settings);
      }

      if (runGeoIfNoOverride && !readSavedLocale()?.manualOverride) {
        await applyAutoGeoDetection();
      }
    } catch {
      setLoadError('Unable to load the iPhone catalogue. Please refresh to retry.');
    } finally {
      setLoadingProducts(false);
    }
  };

  useEffect(() => {
    void fetchCatalogAndSettings(true);
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.style.overflowY = 'auto';
      document.body.style.overflowY = 'auto';
    }
    const onScroll = () => {
      setShowScrollTop(window.scrollY > 360);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  const handleDismissWelcome = () => {
    setShowWelcome(false);
    if (typeof document !== 'undefined') {
      document.documentElement.style.overflow = '';
      document.body.style.overflow = '';
    }
  };

  const handleChangeCurrency = (nextCurrency: CurrencyCode) => {
    const code = (nextCurrency || 'NGN').toUpperCase();
    const flag = WORLD_CURRENCIES[code]?.defaultFlag || countryFlag;
    setCurrency(code);
    setIsManualOverride(true);
    setLocaleSourceLabel('Selected manually');
    persistSavedLocale({
      country,
      countryFlag: flag,
      currency: code,
      manualOverride: true,
    });
  };

  const handleCountryChange = (nextCountry: string, suggestedCurrency?: string) => {
    const entry = FEATURED_COUNTRY_LIST.find((c) => c.countryName === nextCountry);
    const nextFlag = entry?.flag || '🌍';
    const nextCurr = (suggestedCurrency || entry?.currency || currency || 'NGN').toUpperCase();
    setCountry(nextCountry);
    setCountryFlag(nextFlag);
    setCurrency(nextCurr);
    setIsManualOverride(true);
    setLocaleSourceLabel('Selected manually');
    persistSavedLocale({
      country: nextCountry,
      countryFlag: nextFlag,
      currency: nextCurr,
      manualOverride: true,
    });
  };

  const handleResetAutoDetect = () => {
    persistSavedLocale(null);
    setLocaleSourceLabel('Detecting region...');
    void applyAutoGeoDetection();
  };

  useEffect(() => {
    const onPopState = () => {
      if (isAdminUrlPath()) {
        setShowWelcome(false);
        setActiveRoute('admin');
      } else {
        setActiveRoute((prev) => (prev === 'admin' ? 'home' : prev));
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleNavigate = (route: ActiveRoute, anchorId?: string) => {
    setActiveRoute(route);
    if (route !== 'product') setSelectedProduct(null);
    if (typeof window !== 'undefined') {
      const targetPath = route === 'admin' ? '/admin' : '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    }
    window.setTimeout(() => {
      if (anchorId) {
        document.getElementById(anchorId)?.scrollIntoView({ behavior: 'smooth' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }, 40);
  };

  const handleSelectProduct = (product: Product) => {
    setSelectedProduct(product);
    setActiveRoute('product');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddToCart = (product: Product, variant: ProductVariant, quantity = 1) => {
    if (!variant.isAvailable || variant.stockQty <= 0) {
      showToast('This configuration is currently out of stock.', 'error');
      return;
    }

    const colorMatchedImage =
      product.images?.find(
        (img) => img.color && img.color.toLowerCase() === variant.color.toLowerCase(),
      )?.url || product.imageUrl;

    setCart((prev) => {
      const existingIdx = prev.findIndex((i) => i.variantId === variant.id);
      if (existingIdx !== -1) {
        const next = [...prev];
        const updatedQty = Math.min(variant.stockQty, next[existingIdx].quantity + quantity);
        next[existingIdx] = {
          ...next[existingIdx],
          imageUrl: colorMatchedImage || next[existingIdx].imageUrl,
          quantity: updatedQty,
          maxStock: variant.stockQty,
          basePrice: variant.basePrice,
          baseCurrency: variant.baseCurrency,
          priceUsd: variant.priceUsd,
          priceNgnOverride: variant.priceNgnOverride,
          priceIdrOverride: variant.priceIdrOverride,
        };
        return next;
      }

      return [
        ...prev,
        {
          productId: product.id,
          variantId: variant.id,
          productName: product.name,
          hardwareProfile: product.hardwareProfile,
          imageUrl: colorMatchedImage,
          storage: variant.storage,
          color: variant.color,
          colorHex: variant.colorHex,
          condition: variant.condition,
          basePrice: variant.basePrice,
          baseCurrency: variant.baseCurrency,
          priceUsd: variant.priceUsd,
          priceNgnOverride: variant.priceNgnOverride,
          priceIdrOverride: variant.priceIdrOverride,
          quantity: Math.min(quantity, variant.stockQty),
          maxStock: variant.stockQty,
        },
      ];
    });

    showToast(`${product.name} (${variant.storage}) added to cart.`);
  };

  const handleUpdateCartQty = (variantId: string, quantity: number) => {
    setCart((prev) =>
      prev.map((item) =>
        item.variantId === variantId
          ? { ...item, quantity: Math.max(1, Math.min(item.maxStock, quantity)) }
          : item,
      ),
    );
  };

  const handleRemoveCartItem = (variantId: string) => {
    setCart((prev) => prev.filter((item) => item.variantId !== variantId));
  };

  const handleOrderSuccess = (order: OrderRecord) => {
    setCart([]);
    setConfirmedOrder(order);
    setActiveRoute('confirmation');
    void fetchCatalogAndSettings(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const totalCartItems = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="min-h-screen flex flex-col bg-white text-zinc-950 dark:bg-zinc-950 dark:text-zinc-100">
      <OfflineIndicator />
      {showWelcome && (
        <WelcomeScreen
          onContinue={handleDismissWelcome}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
      )}

      <Header
        activeRoute={activeRoute}
        onNavigate={handleNavigate}
        cartCount={totalCartItems}
        onOpenCart={() => setCartOpen(true)}
        currency={currency}
        onChangeCurrency={handleChangeCurrency}
        country={country}
        countryFlag={countryFlag}
        onChangeCountry={handleCountryChange}
        supportedCurrencies={settings.supportedCurrencies}
        localeSourceLabel={localeSourceLabel}
        isManualOverride={isManualOverride}
        onResetAutoDetect={handleResetAutoDetect}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <main className="flex-1">
        {loadError && activeRoute === 'home' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">
            <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/70 text-sm text-red-800 dark:text-red-200 flex items-center justify-between gap-4">
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => fetchCatalogAndSettings(false)}
                className="px-3 py-1.5 bg-red-800 dark:bg-red-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {activeRoute === 'home' && (
          <>
            <HeroAndFeatured
              products={products}
              currency={currency}
              rates={settings.exchangeRates}
              onSelectProduct={handleSelectProduct}
              onBrowseCatalog={() => handleNavigate('home', 'catalog')}
              onTrackOrder={() => handleNavigate('track')}
            />
            <CatalogSection
              products={products}
              loading={loadingProducts}
              currency={currency}
              rates={settings.exchangeRates}
              onSelectProduct={handleSelectProduct}
              onQuickAdd={(product, variant) => handleAddToCart(product, variant, 1)}
            />
          </>
        )}

        {activeRoute === 'product' && selectedProduct && (
          <ProductDetailView
            product={selectedProduct}
            currency={currency}
            baseCurrency={settings.baseCurrency || 'NGN'}
            rates={settings.exchangeRates}
            onBack={() => handleNavigate('home', 'catalog')}
            onAddToCart={handleAddToCart}
          />
        )}

        {activeRoute === 'checkout' && (
          <CheckoutView
            items={cart}
            currency={currency}
            defaultCountry={country}
            settings={settings}
            onBackToStore={() => handleNavigate('home', 'catalog')}
            onOrderSuccess={handleOrderSuccess}
          />
        )}

        {activeRoute === 'confirmation' && confirmedOrder && (
          <OrderConfirmationView
            order={confirmedOrder}
            settings={settings}
            onTrackOrder={(orderNo) => {
              setTrackPrefillOrderNumber(orderNo);
              handleNavigate('track');
            }}
            onContinueShopping={() => handleNavigate('home', 'catalog')}
          />
        )}

        {activeRoute === 'track' && (
          <OrderTrackingView initialOrderNumber={trackPrefillOrderNumber} />
        )}

        {activeRoute === 'contact' && (
          <ContactView settings={settings} visitorCountry={country} />
        )}

        {(activeRoute === 'privacy' ||
          activeRoute === 'terms' ||
          activeRoute === 'shipping') && (
          <LegalPageView
            page={activeRoute}
            settings={settings}
            onBack={() => handleNavigate('home')}
          />
        )}

        {activeRoute === 'admin' && (
          <AppErrorBoundary>
            <AdminPortalView
              onCatalogUpdated={() => fetchCatalogAndSettings(false)}
              onSettingsUpdated={setSettings}
              onBackToStore={() => handleNavigate('home')}
            />
          </AppErrorBoundary>
        )}
      </main>

      <Footer
        settings={settings}
        onNavigate={handleNavigate}
        onReplayIntro={() => {
          window.scrollTo({ top: 0, behavior: 'smooth' });
          setShowWelcome(true);
        }}
      />

      <CartDrawer
        open={cartOpen}
        items={cart}
        currency={currency}
        baseCurrency={settings.baseCurrency || 'NGN'}
        rates={settings.exchangeRates}
        onClose={() => setCartOpen(false)}
        onUpdateQuantity={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onProceedToCheckout={() => {
          setCartOpen(false);
          handleNavigate('checkout');
        }}
      />

      {/* Floating Scroll to Top Button */}
      {showScrollTop && !showWelcome && !cartOpen && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Scroll back to top"
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-zinc-950 text-white border border-zinc-800 hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-300 dark:hover:bg-white shadow-lg text-xs font-semibold active:scale-[0.98] transition-all cursor-pointer min-h-[44px]"
        >
          <ArrowUp className="w-3.5 h-3.5" />
          <span>Top</span>
        </button>
      )}

      {/* Elegant Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed right-5 z-50 px-4 py-3 rounded-xl border shadow-lg text-xs font-semibold flex items-center gap-2 ${
            showScrollTop && !showWelcome && !cartOpen ? 'bottom-18' : 'bottom-5'
          } ${
            toast.type === 'error'
              ? 'bg-red-950 text-white border-red-800 dark:bg-red-900 dark:border-red-700'
              : 'bg-zinc-950 text-white border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50 dark:border-zinc-700'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}

export default App;
