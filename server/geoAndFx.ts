import {
  FALLBACK_USD_RATES,
  WORLD_CURRENCIES,
  type ExchangeRateSnapshot,
  type FxProviderId,
  type GeoDetectionResult,
} from '../shared/types.ts';

/**
 * Comprehensive ISO 3166-1 alpha-2 country -> official currency & name mapping.
 * Covers Eurozone, Africa, Americas, Asia-Pacific, and Middle East worldwide.
 */
const EUROZONE_COUNTRIES: Record<string, string> = {
  AT: 'Austria',
  BE: 'Belgium',
  CY: 'Cyprus',
  EE: 'Estonia',
  FI: 'Finland',
  FR: 'France',
  DE: 'Germany',
  GR: 'Greece',
  HR: 'Croatia',
  IE: 'Ireland',
  IT: 'Italy',
  LV: 'Latvia',
  LT: 'Lithuania',
  LU: 'Luxembourg',
  MT: 'Malta',
  NL: 'Netherlands',
  PT: 'Portugal',
  SK: 'Slovakia',
  SI: 'Slovenia',
  ES: 'Spain',
};

const COUNTRY_INFO_MAP: Record<string, { name: string; currency: string }> = {
  NG: { name: 'Nigeria', currency: 'NGN' },
  US: { name: 'United States', currency: 'USD' },
  ID: { name: 'Indonesia', currency: 'IDR' },
  GB: { name: 'United Kingdom', currency: 'GBP' },
  GH: { name: 'Ghana', currency: 'GHS' },
  ZA: { name: 'South Africa', currency: 'ZAR' },
  CA: { name: 'Canada', currency: 'CAD' },
  IN: { name: 'India', currency: 'INR' },
  KE: { name: 'Kenya', currency: 'KES' },
  AE: { name: 'United Arab Emirates', currency: 'AED' },
  AU: { name: 'Australia', currency: 'AUD' },
  JP: { name: 'Japan', currency: 'JPY' },
  CN: { name: 'China', currency: 'CNY' },
  SG: { name: 'Singapore', currency: 'SGD' },
  MY: { name: 'Malaysia', currency: 'MYR' },
  SA: { name: 'Saudi Arabia', currency: 'SAR' },
  CH: { name: 'Switzerland', currency: 'CHF' },
  BR: { name: 'Brazil', currency: 'BRL' },
  MX: { name: 'Mexico', currency: 'MXN' },
  EG: { name: 'Egypt', currency: 'EGP' },
  MA: { name: 'Morocco', currency: 'MAD' },
  TR: { name: 'Turkey', currency: 'TRY' },
  KR: { name: 'South Korea', currency: 'KRW' },
  PH: { name: 'Philippines', currency: 'PHP' },
  TH: { name: 'Thailand', currency: 'THB' },
  VN: { name: 'Vietnam', currency: 'VND' },
  PK: { name: 'Pakistan', currency: 'PKR' },
  BD: { name: 'Bangladesh', currency: 'BDT' },
  NZ: { name: 'New Zealand', currency: 'NZD' },
  SE: { name: 'Sweden', currency: 'SEK' },
  NO: { name: 'Norway', currency: 'NOK' },
  DK: { name: 'Denmark', currency: 'DKK' },
  PL: { name: 'Poland', currency: 'PLN' },
  QA: { name: 'Qatar', currency: 'QAR' },
  KW: { name: 'Kuwait', currency: 'KWD' },
  RW: { name: 'Rwanda', currency: 'RWF' },
  TZ: { name: 'Tanzania', currency: 'TZS' },
  UG: { name: 'Uganda', currency: 'UGX' },
  CI: { name: "Côte d'Ivoire", currency: 'XOF' },
  SN: { name: 'Senegal', currency: 'XOF' },
  BJ: { name: 'Benin', currency: 'XOF' },
  TG: { name: 'Togo', currency: 'XOF' },
  CM: { name: 'Cameroon', currency: 'XAF' },
  GA: { name: 'Gabon', currency: 'XAF' },
  HK: { name: 'Hong Kong', currency: 'HKD' },
  TW: { name: 'Taiwan', currency: 'TWD' },
  IL: { name: 'Israel', currency: 'ILS' },
  AR: { name: 'Argentina', currency: 'ARS' },
  CL: { name: 'Chile', currency: 'CLP' },
  CO: { name: 'Colombia', currency: 'COP' },
};

export function countryCodeToFlag(code: string): string {
  const upper = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return '🌍';
  return String.fromCodePoint(
    0x1f1e6 + upper.charCodeAt(0) - 65,
    0x1f1e6 + upper.charCodeAt(1) - 65,
  );
}

export function resolveCountryCurrency(
  countryCodeRaw: string,
  countryNameRaw?: string,
  currencyCodeRaw?: string,
): { countryCode: string; countryName: string; currency: string; flag: string } {
  const code = countryCodeRaw.trim().toUpperCase();
  if (EUROZONE_COUNTRIES[code]) {
    return {
      countryCode: code,
      countryName: countryNameRaw || EUROZONE_COUNTRIES[code],
      currency: 'EUR',
      flag: countryCodeToFlag(code),
    };
  }
  if (COUNTRY_INFO_MAP[code]) {
    return {
      countryCode: code,
      countryName: countryNameRaw || COUNTRY_INFO_MAP[code].name,
      currency: COUNTRY_INFO_MAP[code].currency,
      flag: countryCodeToFlag(code),
    };
  }
  const cleanCurr = (currencyCodeRaw || '').trim().toUpperCase();
  if (cleanCurr && /^[A-Z]{3}$/.test(cleanCurr)) {
    return {
      countryCode: code || 'NG',
      countryName: countryNameRaw || code || 'Nigeria',
      currency: cleanCurr,
      flag: code ? countryCodeToFlag(code) : '🌍',
    };
  }
  return {
    countryCode: 'NG',
    countryName: 'Nigeria',
    currency: 'NGN',
    flag: '🇳🇬',
  };
}

function isPrivateOrLocalIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/, '').trim();
  if (!clean || clean === '::1' || clean === '127.0.0.1' || clean === 'localhost') {
    return true;
  }
  if (
    clean.startsWith('10.') ||
    clean.startsWith('192.168.') ||
    clean.startsWith('169.254.') ||
    clean.startsWith('fc') ||
    clean.startsWith('fd')
  ) {
    return true;
  }
  const m172 = clean.match(/^172\.(\d+)\./);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) {
    return true;
  }
  return false;
}

const geoIpCache = new Map<string, { result: GeoDetectionResult; expiresAt: number }>();

export async function detectVisitorGeoCurrency(params: {
  ip: string;
  headerCountryCode?: string;
}): Promise<GeoDetectionResult> {
  // 1. Check trusted CDN / edge proxy geolocation headers first (Cloudflare, Cloud Run / GCLB, etc.)
  const hdrCode = (params.headerCountryCode || '').trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(hdrCode) && hdrCode !== 'XX' && hdrCode !== 'T1') {
    const resolved = resolveCountryCurrency(hdrCode);
    return {
      detected: true,
      countryCode: resolved.countryCode,
      countryName: resolved.countryName,
      currency: resolved.currency,
      flag: resolved.flag,
      source: 'proxy-geo-header',
    };
  }

  const cleanIp = params.ip.replace(/^::ffff:/, '').trim();
  const isLocal = isPrivateOrLocalIp(cleanIp);

  if (!isLocal) {
    const cached = geoIpCache.get(cleanIp);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.result;
    }
  }

  // 2. Query reliable public IP geolocation APIs (ipwho.is primary, ipapi.co fallback)
  // Note: for local/private dev IPs, querying ipwho.is without an IP returns the server's public egress IP,
  // or if offline/blocked we cleanly fall back to NGN.
  const ipwhoUrl = isLocal
    ? 'https://ipwho.is/'
    : `https://ipwho.is/${encodeURIComponent(cleanIp)}`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(ipwhoUrl, { signal: controller.signal });
    clearTimeout(timeout);
    if (res.ok) {
      const json = (await res.json()) as {
        success?: boolean;
        country?: string;
        country_code?: string;
        currency?: { code?: string };
      };
      if (json?.success && json.country_code) {
        const resolved = resolveCountryCurrency(
          json.country_code,
          json.country,
          json.currency?.code,
        );
        const result: GeoDetectionResult = {
          detected: true,
          countryCode: resolved.countryCode,
          countryName: resolved.countryName,
          currency: resolved.currency,
          flag: resolved.flag,
          source: 'ipwho.is',
        };
        if (!isLocal) {
          geoIpCache.set(cleanIp, { result, expiresAt: Date.now() + 12 * 60 * 60 * 1000 });
        }
        return result;
      }
    }
  } catch {
    // try secondary provider
  }

  try {
    const ipapiUrl = isLocal
      ? 'https://ipapi.co/json/'
      : `https://ipapi.co/${encodeURIComponent(cleanIp)}/json/`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(ipapiUrl, { signal: controller.signal });
    clearTimeout(timeout);
    if (res.ok) {
      const json = (await res.json()) as {
        error?: boolean;
        country_code?: string;
        country_name?: string;
        currency?: string;
      };
      if (!json?.error && json.country_code) {
        const resolved = resolveCountryCurrency(
          json.country_code,
          json.country_name,
          json.currency,
        );
        const result: GeoDetectionResult = {
          detected: true,
          countryCode: resolved.countryCode,
          countryName: resolved.countryName,
          currency: resolved.currency,
          flag: resolved.flag,
          source: 'ipapi.co',
        };
        if (!isLocal) {
          geoIpCache.set(cleanIp, { result, expiresAt: Date.now() + 12 * 60 * 60 * 1000 });
        }
        return result;
      }
    }
  } catch {
    // fall back to default NGN
  }

  // Requirement 6: "If country detection fails, default to NGN and allow the visitor to select another currency manually."
  return {
    detected: false,
    countryCode: 'NG',
    countryName: 'Nigeria',
    currency: 'NGN',
    flag: '🇳🇬',
    source: 'default-fallback',
  };
}

let memoryFxCache: {
  key: string;
  snapshot: ExchangeRateSnapshot;
  fetchedAtMs: number;
} | null = null;

function buildRatesFromUsdMap(
  baseCurrency: string,
  usdRates: Record<string, number>,
  providerLabel: string,
  updatedAt: string,
  ttlMinutes: number,
): ExchangeRateSnapshot {
  const mergedUsd: Record<string, number> = { ...FALLBACK_USD_RATES, ...usdRates, USD: 1 };
  const basePerUsd = mergedUsd[baseCurrency] || mergedUsd.NGN || 1400;
  const ratesFromBase: Record<string, number> = {};

  for (const [code, targetPerUsd] of Object.entries(mergedUsd)) {
    if (Number.isFinite(targetPerUsd) && targetPerUsd > 0) {
      ratesFromBase[code] = targetPerUsd / basePerUsd;
    }
  }
  for (const code of Object.keys(WORLD_CURRENCIES)) {
    if (!ratesFromBase[code] && mergedUsd[code]) {
      ratesFromBase[code] = mergedUsd[code] / basePerUsd;
    }
  }
  ratesFromBase[baseCurrency] = 1;

  return {
    base: baseCurrency,
    ratesFromBase,
    usdRates: mergedUsd,
    provider: providerLabel,
    updatedAt,
    nextRefreshAt: new Date(
      new Date(updatedAt).getTime() + ttlMinutes * 60 * 1000,
    ).toISOString(),
  };
}

export async function getExchangeRateSnapshot(params: {
  baseCurrency: string;
  provider: FxProviderId;
  updateFrequencyMinutes: number;
  manualUsdRates?: Record<string, number>;
  forceRefresh?: boolean;
  persistedCache?: {
    usdRates: Record<string, number>;
    provider: string;
    updatedAt: string;
  } | null;
  onPersistCache?: (cache: {
    usdRates: Record<string, number>;
    provider: string;
    updatedAt: string;
  }) => void;
}): Promise<ExchangeRateSnapshot> {
  const base = params.baseCurrency.toUpperCase() || 'NGN';
  const ttlMinutes = Math.max(5, Math.min(1440, params.updateFrequencyMinutes || 360));
  const ttlMs = ttlMinutes * 60 * 1000;

  if (params.provider === 'manual') {
    const manualMerged = { ...FALLBACK_USD_RATES, ...(params.manualUsdRates || {}), USD: 1 };
    return buildRatesFromUsdMap(
      base,
      manualMerged,
      'Admin Manual Rates',
      new Date().toISOString(),
      ttlMinutes,
    );
  }

  const cacheKey = `${params.provider}:${base}`;
  if (
    !params.forceRefresh &&
    memoryFxCache &&
    memoryFxCache.key === cacheKey &&
    Date.now() - memoryFxCache.fetchedAtMs < ttlMs
  ) {
    return memoryFxCache.snapshot;
  }

  if (
    !params.forceRefresh &&
    params.persistedCache &&
    Date.now() - new Date(params.persistedCache.updatedAt).getTime() < ttlMs
  ) {
    const snap = buildRatesFromUsdMap(
      base,
      params.persistedCache.usdRates,
      params.persistedCache.provider,
      params.persistedCache.updatedAt,
      ttlMinutes,
    );
    memoryFxCache = {
      key: cacheKey,
      snapshot: snap,
      fetchedAtMs: new Date(params.persistedCache.updatedAt).getTime(),
    };
    return snap;
  }

  let fetchedUsdRates: Record<string, number> | null = null;
  let providerName = '';

  const tryOpenErApi = async () => {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 5000);
    const res = await fetch('https://open.er-api.com/v6/latest/USD', {
      signal: controller.signal,
    });
    clearTimeout(t);
    if (!res.ok) return null;
    const json = (await res.json()) as { rates?: Record<string, number> };
    if (json?.rates && Number(json.rates.NGN) > 100) {
      return { rates: json.rates, label: 'open.er-api.com (Live FX)' };
    }
    return null;
  };

  const tryFawazApi = async () => {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(
      'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
      { signal: controller.signal },
    );
    clearTimeout(t);
    if (!res.ok) return null;
    const json = (await res.json()) as { usd?: Record<string, number> };
    if (json?.usd && Number(json.usd.ngn) > 100) {
      const upper: Record<string, number> = {};
      for (const [k, v] of Object.entries(json.usd)) {
        if (Number.isFinite(v) && v > 0) upper[k.toUpperCase()] = v;
      }
      return { rates: upper, label: 'fawaz-currency-api (Live FX)' };
    }
    return null;
  };

  try {
    if (params.provider === 'fawaz-currency-api') {
      const primary = await tryFawazApi();
      if (primary) {
        fetchedUsdRates = primary.rates;
        providerName = primary.label;
      } else {
        const secondary = await tryOpenErApi();
        if (secondary) {
          fetchedUsdRates = secondary.rates;
          providerName = secondary.label;
        }
      }
    } else {
      const primary = await tryOpenErApi();
      if (primary) {
        fetchedUsdRates = primary.rates;
        providerName = primary.label;
      } else {
        const secondary = await tryFawazApi();
        if (secondary) {
          fetchedUsdRates = secondary.rates;
          providerName = secondary.label;
        }
      }
    }
  } catch {
    // fallback handled below
  }

  if (fetchedUsdRates) {
    const nowIso = new Date().toISOString();
    const merged = { ...FALLBACK_USD_RATES, ...fetchedUsdRates, ...(params.manualUsdRates || {}), USD: 1 };
    if (params.onPersistCache) {
      params.onPersistCache({
        usdRates: merged,
        provider: providerName,
        updatedAt: nowIso,
      });
    }
    const snap = buildRatesFromUsdMap(base, merged, providerName, nowIso, ttlMinutes);
    memoryFxCache = { key: cacheKey, snapshot: snap, fetchedAtMs: Date.now() };
    return snap;
  }

  if (params.persistedCache) {
    return buildRatesFromUsdMap(
      base,
      params.persistedCache.usdRates,
      `${params.persistedCache.provider} (Cached)`,
      params.persistedCache.updatedAt,
      ttlMinutes,
    );
  }

  return buildRatesFromUsdMap(
    base,
    { ...FALLBACK_USD_RATES, ...(params.manualUsdRates || {}) },
    'Reference Fallback Rates',
    new Date().toISOString(),
    ttlMinutes,
  );
}

export function convertAmount(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
  snapshot: ExchangeRateSnapshot,
): number {
  const from = fromCurrency.toUpperCase();
  const to = toCurrency.toUpperCase();
  if (from === to) return amount;

  const fromPerUsd = snapshot.usdRates[from] || FALLBACK_USD_RATES[from] || 1;
  const toPerUsd = snapshot.usdRates[to] || FALLBACK_USD_RATES[to] || 1;
  const raw = (amount / fromPerUsd) * toPerUsd;

  const meta = WORLD_CURRENCIES[to];
  const decimals = meta ? meta.decimals : 2;
  if (decimals === 0) {
    return Math.round(raw);
  }
  return Math.round(raw * 100) / 100;
}
