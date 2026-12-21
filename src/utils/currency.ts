import {
  FALLBACK_USD_RATES,
  WORLD_CURRENCIES,
  type CurrencyCode,
  type ExchangeRateSnapshot,
  type ProductVariant,
} from '../../shared/types';

export function convertCurrencyClient(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
  snapshot: ExchangeRateSnapshot,
): number {
  const from = (fromCurrency || 'NGN').toUpperCase();
  const to = (toCurrency || 'NGN').toUpperCase();
  if (from === to) return amount;

  const fromPerUsd = snapshot.usdRates[from] || FALLBACK_USD_RATES[from] || 1;
  const toPerUsd = snapshot.usdRates[to] || FALLBACK_USD_RATES[to] || 1;
  const raw = (amount / fromPerUsd) * toPerUsd;

  const decimals = WORLD_CURRENCIES[to]?.decimals ?? 2;
  if (decimals === 0) {
    return Math.round(raw);
  }
  return Math.round(raw * 100) / 100;
}

export function getVariantDisplayPrice(
  variant: Pick<
    ProductVariant,
    'basePrice' | 'baseCurrency' | 'priceUsd' | 'priceNgnOverride' | 'priceIdrOverride'
  >,
  targetCurrency: CurrencyCode,
  snapshot: ExchangeRateSnapshot,
): number {
  const to = (targetCurrency || snapshot.base || 'NGN').toUpperCase();
  if (to === 'NGN' && variant.priceNgnOverride != null && variant.priceNgnOverride > 0) {
    return Math.round(variant.priceNgnOverride);
  }
  if (to === 'IDR' && variant.priceIdrOverride != null && variant.priceIdrOverride > 0) {
    return Math.round(variant.priceIdrOverride);
  }

  const from = (variant.baseCurrency || snapshot.base || 'NGN').toUpperCase();
  const baseAmt =
    variant.basePrice != null && variant.basePrice > 0
      ? variant.basePrice
      : convertCurrencyClient(variant.priceUsd || 0, 'USD', from, snapshot);

  return convertCurrencyClient(baseAmt, from, to, snapshot);
}

export function formatCurrency(amount: number, currency: CurrencyCode): string {
  const code = (currency || 'NGN').toUpperCase();
  if (!Number.isFinite(amount) || amount <= 0) {
    return 'Price Pending';
  }
  const meta = WORLD_CURRENCIES[code];
  const symbol = meta?.symbol ?? `${code} `;
  const decimals = meta?.decimals ?? 2;

  const formattedNumber = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals === 0 ? 0 : amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: decimals,
  }).format(decimals === 0 ? Math.round(amount) : amount);

  return `${symbol}${formattedNumber}`;
}

export function isSafeDisplayUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  if (url.startsWith('/images/') || url.startsWith('/uploads/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
