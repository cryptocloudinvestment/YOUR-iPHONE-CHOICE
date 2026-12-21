export type CurrencyCode = string;

export const DESIGNATED_ADMIN_EMAIL = 'youriphonechoice@gmail.com';
export const OFFICIAL_CONTACT_EMAIL = 'Youriphonechoice@gmail.com';
export const OFFICIAL_CONTACT_PHONE = '+1 639-398-1485';
export const OFFICIAL_WHATSAPP_MESSAGE =
  'Hello YOUR iPHONE CHOICE, I would like to make an enquiry about your iPhones.';

export type FxProviderId = 'open-er-api' | 'fawaz-currency-api' | 'manual';

export type OrderStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'processing'
  | 'shipped'
  | 'delivered';

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Pending',
  approved: 'Approved',
  processing: 'Processing',
  shipped: 'Shipped',
  delivered: 'Delivered',
  rejected: 'Rejected',
};

export const ORDER_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['approved', 'rejected'],
  approved: ['processing', 'rejected'],
  processing: ['shipped', 'rejected'],
  shipped: ['delivered'],
  delivered: [],
  rejected: [],
};

export type PaymentStatus =
  | 'unconfigured'
  | 'awaiting_gateway'
  | 'instructions_pending'
  | 'pending'
  | 'paid'
  | 'failed'
  | 'refunded';

export type PaymentProviderId = 'none' | 'paystack' | 'flutterwave' | 'stripe';

export interface PaymentConfig {
  provider: PaymentProviderId;
  enabled: boolean;
  publicKeyConfigured: boolean;
  secretKeyConfigured: boolean;
  webhookSecretConfigured: boolean;
  mode: 'disabled' | 'test' | 'live';
}

export type DeviceCondition =
  | 'Brand New (Sealed)'
  | 'Certified Refurbished'
  | 'Pre-Owned (Mint)';

export type HardwareProfile =
  | 'xr-single'
  | 'xs-pill'
  | '11-dual'
  | '11-pro'
  | 'se-home'
  | '12-dual'
  | '12-pro'
  | '13-diag'
  | '13-pro'
  | '14-diag'
  | '14-pro'
  | '15-diag'
  | '15-pro'
  | '16-pill'
  | '16-pro'
  | '16e-single'
  | '17-pill'
  | 'air-slim'
  | '17-pro'
  | '17e-single'
  | '18-pro'
  | 'duo-fold';

export interface CurrencyMeta {
  code: string;
  name: string;
  symbol: string;
  decimals: number;
  defaultFlag: string;
}

export const WORLD_CURRENCIES: Record<string, CurrencyMeta> = {
  NGN: { code: 'NGN', name: 'Nigerian Naira', symbol: '₦', decimals: 0, defaultFlag: '🇳🇬' },
  USD: { code: 'USD', name: 'US Dollar', symbol: '$', decimals: 2, defaultFlag: '🇺🇸' },
  IDR: { code: 'IDR', name: 'Indonesian Rupiah', symbol: 'Rp', decimals: 0, defaultFlag: '🇮🇩' },
  GBP: { code: 'GBP', name: 'British Pound', symbol: '£', decimals: 2, defaultFlag: '🇬🇧' },
  EUR: { code: 'EUR', name: 'Euro', symbol: '€', decimals: 2, defaultFlag: '🇪🇺' },
  GHS: { code: 'GHS', name: 'Ghanaian Cedi', symbol: 'GH₵', decimals: 2, defaultFlag: '🇬🇭' },
  ZAR: { code: 'ZAR', name: 'South African Rand', symbol: 'R', decimals: 2, defaultFlag: '🇿🇦' },
  CAD: { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', decimals: 2, defaultFlag: '🇨🇦' },
  INR: { code: 'INR', name: 'Indian Rupee', symbol: '₹', decimals: 0, defaultFlag: '🇮🇳' },
  KES: { code: 'KES', name: 'Kenyan Shilling', symbol: 'KSh', decimals: 0, defaultFlag: '🇰🇪' },
  AED: { code: 'AED', name: 'UAE Dirham', symbol: 'AED ', decimals: 2, defaultFlag: '🇦🇪' },
  AUD: { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', decimals: 2, defaultFlag: '🇦🇺' },
  JPY: { code: 'JPY', name: 'Japanese Yen', symbol: '¥', decimals: 0, defaultFlag: '🇯🇵' },
  CNY: { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', decimals: 2, defaultFlag: '🇨🇳' },
  SGD: { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', decimals: 2, defaultFlag: '🇸🇬' },
  MYR: { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM', decimals: 2, defaultFlag: '🇲🇾' },
  SAR: { code: 'SAR', name: 'Saudi Riyal', symbol: 'SAR ', decimals: 2, defaultFlag: '🇸🇦' },
  CHF: { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF ', decimals: 2, defaultFlag: '🇨🇭' },
  BRL: { code: 'BRL', name: 'Brazilian Real', symbol: 'R$', decimals: 2, defaultFlag: '🇧🇷' },
  MXN: { code: 'MXN', name: 'Mexican Peso', symbol: 'MX$', decimals: 2, defaultFlag: '🇲🇽' },
  EGP: { code: 'EGP', name: 'Egyptian Pound', symbol: 'E£', decimals: 2, defaultFlag: '🇪🇬' },
  MAD: { code: 'MAD', name: 'Moroccan Dirham', symbol: 'MAD ', decimals: 2, defaultFlag: '🇲🇦' },
  TRY: { code: 'TRY', name: 'Turkish Lira', symbol: '₺', decimals: 2, defaultFlag: '🇹🇷' },
  KRW: { code: 'KRW', name: 'South Korean Won', symbol: '₩', decimals: 0, defaultFlag: '🇰🇷' },
  PHP: { code: 'PHP', name: 'Philippine Peso', symbol: '₱', decimals: 2, defaultFlag: '🇵🇭' },
  THB: { code: 'THB', name: 'Thai Baht', symbol: '฿', decimals: 2, defaultFlag: '🇹🇭' },
  VND: { code: 'VND', name: 'Vietnamese Dong', symbol: '₫', decimals: 0, defaultFlag: '🇻🇳' },
  PKR: { code: 'PKR', name: 'Pakistani Rupee', symbol: 'Rs', decimals: 0, defaultFlag: '🇵🇰' },
  BDT: { code: 'BDT', name: 'Bangladeshi Taka', symbol: '৳', decimals: 0, defaultFlag: '🇧🇩' },
  NZD: { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$', decimals: 2, defaultFlag: '🇳🇿' },
  SEK: { code: 'SEK', name: 'Swedish Krona', symbol: 'kr ', decimals: 2, defaultFlag: '🇸🇪' },
  NOK: { code: 'NOK', name: 'Norwegian Krone', symbol: 'kr ', decimals: 2, defaultFlag: '🇳🇴' },
  DKK: { code: 'DKK', name: 'Danish Krone', symbol: 'kr ', decimals: 2, defaultFlag: '🇩🇰' },
  PLN: { code: 'PLN', name: 'Polish Zloty', symbol: 'zł', decimals: 2, defaultFlag: '🇵🇱' },
  QAR: { code: 'QAR', name: 'Qatari Riyal', symbol: 'QAR ', decimals: 2, defaultFlag: '🇶🇦' },
  KWD: { code: 'KWD', name: 'Kuwaiti Dinar', symbol: 'KD ', decimals: 2, defaultFlag: '🇰🇼' },
  RWF: { code: 'RWF', name: 'Rwandan Franc', symbol: 'RF ', decimals: 0, defaultFlag: '🇷🇼' },
  TZS: { code: 'TZS', name: 'Tanzanian Shilling', symbol: 'TSh ', decimals: 0, defaultFlag: '🇹🇿' },
  UGX: { code: 'UGX', name: 'Ugandan Shilling', symbol: 'USh ', decimals: 0, defaultFlag: '🇺🇬' },
  XOF: { code: 'XOF', name: 'West African CFA', symbol: 'CFA ', decimals: 0, defaultFlag: '🇨🇮' },
  XAF: { code: 'XAF', name: 'Central African CFA', symbol: 'FCFA ', decimals: 0, defaultFlag: '🇨🇲' },
  HKD: { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$', decimals: 2, defaultFlag: '🇭🇰' },
  TWD: { code: 'TWD', name: 'New Taiwan Dollar', symbol: 'NT$', decimals: 0, defaultFlag: '🇹🇼' },
  ILS: { code: 'ILS', name: 'Israeli Shekel', symbol: '₪', decimals: 2, defaultFlag: '🇮🇱' },
  ARS: { code: 'ARS', name: 'Argentine Peso', symbol: 'AR$', decimals: 2, defaultFlag: '🇦🇷' },
  CLP: { code: 'CLP', name: 'Chilean Peso', symbol: 'CL$', decimals: 0, defaultFlag: '🇨🇱' },
  COP: { code: 'COP', name: 'Colombian Peso', symbol: 'COL$', decimals: 0, defaultFlag: '🇨🇴' },
};

export interface CountryCurrencyEntry {
  countryCode: string;
  countryName: string;
  currency: string;
  flag: string;
}

export const FEATURED_COUNTRY_LIST: CountryCurrencyEntry[] = [
  { countryCode: 'NG', countryName: 'Nigeria', currency: 'NGN', flag: '🇳🇬' },
  { countryCode: 'US', countryName: 'United States', currency: 'USD', flag: '🇺🇸' },
  { countryCode: 'ID', countryName: 'Indonesia', currency: 'IDR', flag: '🇮🇩' },
  { countryCode: 'GB', countryName: 'United Kingdom', currency: 'GBP', flag: '🇬🇧' },
  { countryCode: 'DE', countryName: 'Germany (Eurozone)', currency: 'EUR', flag: '🇩🇪' },
  { countryCode: 'FR', countryName: 'France (Eurozone)', currency: 'EUR', flag: '🇫🇷' },
  { countryCode: 'GH', countryName: 'Ghana', currency: 'GHS', flag: '🇬🇭' },
  { countryCode: 'ZA', countryName: 'South Africa', currency: 'ZAR', flag: '🇿🇦' },
  { countryCode: 'CA', countryName: 'Canada', currency: 'CAD', flag: '🇨🇦' },
  { countryCode: 'IN', countryName: 'India', currency: 'INR', flag: '🇮🇳' },
  { countryCode: 'KE', countryName: 'Kenya', currency: 'KES', flag: '🇰🇪' },
  { countryCode: 'AE', countryName: 'United Arab Emirates', currency: 'AED', flag: '🇦🇪' },
  { countryCode: 'AU', countryName: 'Australia', currency: 'AUD', flag: '🇦🇺' },
  { countryCode: 'SG', countryName: 'Singapore', currency: 'SGD', flag: '🇸🇬' },
  { countryCode: 'MY', countryName: 'Malaysia', currency: 'MYR', flag: '🇲🇾' },
  { countryCode: 'JP', countryName: 'Japan', currency: 'JPY', flag: '🇯🇵' },
  { countryCode: 'CH', countryName: 'Switzerland', currency: 'CHF', flag: '🇨🇭' },
  { countryCode: 'SA', countryName: 'Saudi Arabia', currency: 'SAR', flag: '🇸🇦' },
  { countryCode: 'BR', countryName: 'Brazil', currency: 'BRL', flag: '🇧🇷' },
  { countryCode: 'EG', countryName: 'Egypt', currency: 'EGP', flag: '🇪🇬' },
];

export const DEFAULT_SUPPORTED_CURRENCIES: string[] = [
  'NGN',
  'USD',
  'IDR',
  'GBP',
  'EUR',
  'GHS',
  'ZAR',
  'CAD',
  'INR',
  'KES',
  'AED',
  'AUD',
  'SGD',
  'MYR',
  'JPY',
  'CNY',
  'SAR',
  'CHF',
  'BRL',
  'EGP',
];

// Reference rates per 1 USD (used as fallback when external FX APIs are unreachable)
export const FALLBACK_USD_RATES: Record<string, number> = {
  USD: 1,
  NGN: 1400,
  IDR: 18430,
  GBP: 0.78,
  EUR: 0.92,
  GHS: 14.8,
  ZAR: 18.1,
  CAD: 1.41,
  INR: 85.2,
  KES: 129.5,
  AED: 3.6725,
  AUD: 1.56,
  JPY: 153.5,
  CNY: 7.26,
  SGD: 1.34,
  MYR: 4.44,
  SAR: 3.75,
  CHF: 0.88,
  BRL: 6.05,
  MXN: 20.2,
  EGP: 50.4,
  MAD: 9.95,
  TRY: 35.1,
  KRW: 1425,
  PHP: 58.6,
  THB: 34.2,
  VND: 25400,
  PKR: 278,
  BDT: 119.5,
  NZD: 1.72,
  SEK: 10.9,
  NOK: 11.1,
  DKK: 6.88,
  PLN: 4.05,
  QAR: 3.64,
  KWD: 0.31,
  RWF: 1380,
  TZS: 2620,
  UGX: 3680,
  XOF: 604,
  XAF: 604,
  HKD: 7.78,
  TWD: 32.5,
  ILS: 3.65,
  ARS: 1020,
  CLP: 980,
  COP: 4350,
};

export interface ExchangeRateSnapshot {
  base: string; // Store base currency (default: 'NGN')
  ratesFromBase: Record<string, number>; // e.g. 1 NGN -> X TargetCurrency
  usdRates: Record<string, number>; // 1 USD -> X TargetCurrency
  provider: string;
  updatedAt: string;
  nextRefreshAt: string;
}

export interface ProductVariant {
  id: string;
  productId: string;
  storage: string;
  color: string;
  colorHex: string;
  condition: DeviceCondition;
  basePrice: number; // Stored in store's baseCurrency (NGN by default)
  baseCurrency: string;
  priceUsd: number; // Derived or legacy USD reference
  priceNgnOverride: number | null;
  priceIdrOverride: number | null;
  stockQty: number;
  isAvailable: boolean;
  sku: string;
}

export interface ProductImageRecord {
  id: string;
  productId: string;
  color: string | null;
  viewType: string;
  label: string;
  url: string;
  sourceUrl: string | null;
  attribution: string;
  sortOrder: number;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  series: string;
  releaseYear: number;
  chip: string;
  displaySize: string;
  cameraSummary: string;
  description: string;
  imageUrl: string | null;
  hardwareProfile: HardwareProfile;
  isFeatured: boolean;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  variants: ProductVariant[];
  images: ProductImageRecord[];
}

export interface SiteSettings {
  storeName: 'YOUR iPHONE CHOICE';
  baseCurrency: string;
  fxProvider: FxProviderId;
  fxUpdateFrequencyMinutes: number;
  supportedCurrencies: string[];
  supportEmail: string;
  supportPhone: string;
  businessAddress: string;
  shippingNotice: string;
  paymentNotice: string;
  shippingConfigured: boolean;
  enabledCountries: string[];
  allowAutoFx: boolean;
  paymentConfig: PaymentConfig;
  emailNotificationsConfigured: boolean;
  exchangeRates: ExchangeRateSnapshot;
}

export interface CartItem {
  productId: string;
  variantId: string;
  productName: string;
  hardwareProfile: HardwareProfile;
  imageUrl: string | null;
  storage: string;
  color: string;
  colorHex: string;
  condition: DeviceCondition;
  basePrice: number;
  baseCurrency: string;
  priceUsd: number;
  priceNgnOverride: number | null;
  priceIdrOverride: number | null;
  quantity: number;
  maxStock: number;
}

export interface OrderItemRecord {
  id: string;
  orderId: string;
  productId: string;
  variantId: string;
  productName: string;
  storage: string;
  color: string;
  condition: DeviceCondition;
  quantity: number;
  baseCurrency: string;
  baseUnitPrice: number;
  baseLineTotal: number;
  displayCurrency: string;
  displayUnitPrice: number;
  displayLineTotal: number;
  unitPriceUsd: number;
  lineTotalUsd: number;
}

export interface OrderStatusHistoryRecord {
  id: string;
  orderId: string;
  previousStatus: string | null;
  newStatus: OrderStatus;
  note: string;
  changedBy: string;
  createdAt: string;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  country: string;
  stateRegion: string;
  deliveryAddress: string;
  deliveryMethod: string;
  orderNotes: string;
  baseCurrency: string;
  baseSubtotal: number;
  baseShipping: number;
  baseTotal: number;
  currency: string;
  exchangeRateUsed: number;
  subtotalDisplayAmount: number;
  shippingDisplayAmount: number;
  totalDisplayAmount: number;
  subtotalUsd: number;
  shippingUsd: number;
  totalUsd: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentProvider?: PaymentProviderId;
  paymentReference?: string | null;
  paymentVerifiedAt?: string | null;
  amountPaidBase?: number;
  deviceType?: string;
  devicePlatform?: string;
  browserLanguage?: string;
  source?: 'server' | 'cloud' | 'synced';
  createdAt: string;
  updatedAt: string;
  items: OrderItemRecord[];
  history: OrderStatusHistoryRecord[];
}

export interface ContactInquiry {
  id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  orderNumber: string;
  message: string;
  devicePlatform?: string;
  country?: string;
  status: 'new' | 'reviewed';
  createdAt: string;
}

export interface AdminUser {
  id: string;
  email: string;
  fullName: string;
}

export interface AdminStats {
  totalOrders: number;
  pendingOrders: number;
  approvedOrders: number;
  processingOrders: number;
  shippedOrders: number;
  deliveredOrders: number;
  shippedOrDelivered: number;
  rejectedOrders: number;
  grossOrderValueBase: number;
  completedSalesBase: number;
  amountReceivedBase: number;
  totalRevenueBase: number;
  baseCurrency: string;
  activeProducts: number;
  availableProducts: number;
  outOfStockProducts: number;
  archivedProducts: number;
  outOfStockVariants: number;
  unreadInquiries: number;
}

export interface AdminAuditLog {
  id: string;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: string;
}

export interface NotificationResult {
  sent: boolean;
  configured: boolean;
  recipient?: string;
  reason?: string;
}

export interface GeoDetectionResult {
  detected: boolean;
  countryCode: string;
  countryName: string;
  currency: string;
  flag: string;
  source: string;
}

export const SUPPORTED_COUNTRIES = [
  'Nigeria',
  'United States',
  'Indonesia',
  'United Kingdom',
  'Germany',
  'France',
  'Ghana',
  'South Africa',
  'Canada',
  'India',
  'Kenya',
  'United Arab Emirates',
  'Australia',
  'Singapore',
  'Malaysia',
  'Japan',
  'Switzerland',
  'Saudi Arabia',
  'Brazil',
  'Egypt',
  'Other International',
] as const;
