import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_SUPPORTED_CURRENCIES,
  FALLBACK_USD_RATES,
  OFFICIAL_CONTACT_EMAIL,
  OFFICIAL_CONTACT_PHONE,
  ORDER_STATUS_TRANSITIONS,
  SUPPORTED_COUNTRIES,
  WORLD_CURRENCIES,
  type AdminAuditLog,
  type AdminStats,
  type AdminUser,
  type ContactInquiry,
  type DeviceCondition,
  type ExchangeRateSnapshot,
  type FxProviderId,
  type HardwareProfile,
  type OrderItemRecord,
  type OrderRecord,
  type OrderStatus,
  type OrderStatusHistoryRecord,
  type PaymentConfig,
  type PaymentProviderId,
  type PaymentStatus,
  type Product,
  type ProductImageRecord,
  type ProductVariant,
  type SiteSettings,
} from '../shared/types.ts';
import { VERIFIED_IPHONE_CATALOG } from './catalogSeed.ts';
import { convertAmount, getExchangeRateSnapshot } from './geoAndFx.ts';
import { isEmailNotificationConfigured } from './notifications.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'iphone_choice.db');
export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function runInTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback failure
    }
    throw err;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function generateOrderNumber(): string {
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `YIC-${datePart}-${rand}`;
}

function getColumnNames(table: string): Set<string> {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return new Set(rows.map((r) => r.name));
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      series TEXT NOT NULL,
      release_year INTEGER NOT NULL,
      chip TEXT NOT NULL,
      display_size TEXT NOT NULL,
      camera_summary TEXT NOT NULL,
      description TEXT NOT NULL,
      image_url TEXT,
      hardware_profile TEXT NOT NULL,
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 100,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS product_variants (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      storage TEXT NOT NULL,
      color TEXT NOT NULL,
      color_hex TEXT NOT NULL,
      condition TEXT NOT NULL,
      base_price REAL,
      base_currency TEXT NOT NULL DEFAULT 'NGN',
      price_usd REAL NOT NULL,
      price_ngn_override REAL,
      price_idr_override REAL,
      stock_qty INTEGER NOT NULL DEFAULT 0,
      is_available INTEGER NOT NULL DEFAULT 1,
      sku TEXT NOT NULL UNIQUE
    );

    CREATE INDEX IF NOT EXISTS idx_variants_product ON product_variants(product_id);

    CREATE TABLE IF NOT EXISTS product_images (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      color TEXT,
      view_type TEXT NOT NULL,
      label TEXT NOT NULL,
      url TEXT NOT NULL,
      source_url TEXT,
      attribution TEXT NOT NULL DEFAULT 'Apple Official Showcase',
      sort_order INTEGER NOT NULL DEFAULT 1
    );

    CREATE INDEX IF NOT EXISTS idx_product_images_product ON product_images(product_id);

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      order_number TEXT NOT NULL UNIQUE,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      country TEXT NOT NULL,
      state_region TEXT NOT NULL,
      delivery_address TEXT NOT NULL,
      delivery_method TEXT NOT NULL,
      order_notes TEXT NOT NULL DEFAULT '',
      base_currency TEXT NOT NULL DEFAULT 'NGN',
      base_subtotal REAL,
      base_shipping REAL NOT NULL DEFAULT 0,
      base_total REAL,
      currency TEXT NOT NULL,
      exchange_rate_used REAL NOT NULL,
      subtotal_display_amount REAL,
      shipping_display_amount REAL NOT NULL DEFAULT 0,
      subtotal_usd REAL NOT NULL,
      shipping_usd REAL NOT NULL DEFAULT 0,
      total_usd REAL NOT NULL,
      total_display_amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      payment_status TEXT NOT NULL DEFAULT 'unconfigured',
      payment_provider TEXT NOT NULL DEFAULT 'none',
      payment_reference TEXT,
      payment_verified_at TEXT,
      amount_paid_base REAL NOT NULL DEFAULT 0,
      idempotency_key TEXT,
      device_type TEXT NOT NULL DEFAULT 'Web Browser',
      device_platform TEXT NOT NULL DEFAULT 'Unknown Device',
      browser_language TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_orders_number ON orders(order_number);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL,
      variant_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      storage TEXT NOT NULL,
      color TEXT NOT NULL,
      condition TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      base_currency TEXT NOT NULL DEFAULT 'NGN',
      base_unit_price REAL,
      base_line_total REAL,
      display_currency TEXT,
      display_unit_price REAL,
      display_line_total REAL,
      unit_price_usd REAL NOT NULL,
      line_total_usd REAL NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);

    CREATE TABLE IF NOT EXISTS order_status_history (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      previous_status TEXT,
      new_status TEXT NOT NULL,
      note TEXT NOT NULL,
      changed_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_order_history_order ON order_status_history(order_id);

    CREATE TABLE IF NOT EXISTS admin_accounts (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      password_hash TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      id TEXT PRIMARY KEY,
      admin_id TEXT NOT NULL REFERENCES admin_accounts(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      ip_address TEXT NOT NULL,
      user_agent TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS site_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS contact_inquiries (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      subject TEXT NOT NULL,
      order_number TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL,
      device_platform TEXT NOT NULL DEFAULT '',
      country TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'new',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id TEXT PRIMARY KEY,
      admin_email TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON admin_audit_logs(created_at DESC);
  `);

  runSchemaMigrations();
  seedInitialSettings();
  seedCatalogIfEmpty();
  syncRealCatalogAssets();
}

function runSchemaMigrations(): void {
  const variantCols = getColumnNames('product_variants');
  if (!variantCols.has('base_price')) {
    db.exec(`ALTER TABLE product_variants ADD COLUMN base_price REAL`);
  }
  if (!variantCols.has('base_currency')) {
    db.exec(`ALTER TABLE product_variants ADD COLUMN base_currency TEXT NOT NULL DEFAULT 'NGN'`);
  }
  db.exec(`
    UPDATE product_variants
    SET base_price = ROUND(price_usd * ${FALLBACK_USD_RATES.NGN}),
        base_currency = 'NGN'
    WHERE base_price IS NULL
  `);

  const orderCols = getColumnNames('orders');
  if (!orderCols.has('base_currency')) {
    db.exec(`ALTER TABLE orders ADD COLUMN base_currency TEXT NOT NULL DEFAULT 'NGN'`);
  }
  if (!orderCols.has('base_subtotal')) {
    db.exec(`ALTER TABLE orders ADD COLUMN base_subtotal REAL`);
  }
  if (!orderCols.has('base_shipping')) {
    db.exec(`ALTER TABLE orders ADD COLUMN base_shipping REAL NOT NULL DEFAULT 0`);
  }
  if (!orderCols.has('base_total')) {
    db.exec(`ALTER TABLE orders ADD COLUMN base_total REAL`);
  }
  if (!orderCols.has('subtotal_display_amount')) {
    db.exec(`ALTER TABLE orders ADD COLUMN subtotal_display_amount REAL`);
  }
  if (!orderCols.has('shipping_display_amount')) {
    db.exec(`ALTER TABLE orders ADD COLUMN shipping_display_amount REAL NOT NULL DEFAULT 0`);
  }
  if (!orderCols.has('device_type')) {
    db.exec(`ALTER TABLE orders ADD COLUMN device_type TEXT NOT NULL DEFAULT 'Web Browser'`);
  }
  if (!orderCols.has('device_platform')) {
    db.exec(`ALTER TABLE orders ADD COLUMN device_platform TEXT NOT NULL DEFAULT 'Unknown Device'`);
  }
  if (!orderCols.has('browser_language')) {
    db.exec(`ALTER TABLE orders ADD COLUMN browser_language TEXT NOT NULL DEFAULT ''`);
  }
  if (!orderCols.has('payment_provider')) {
    db.exec(`ALTER TABLE orders ADD COLUMN payment_provider TEXT NOT NULL DEFAULT 'none'`);
  }
  if (!orderCols.has('payment_reference')) {
    db.exec(`ALTER TABLE orders ADD COLUMN payment_reference TEXT`);
  }
  if (!orderCols.has('payment_verified_at')) {
    db.exec(`ALTER TABLE orders ADD COLUMN payment_verified_at TEXT`);
  }
  if (!orderCols.has('amount_paid_base')) {
    db.exec(`ALTER TABLE orders ADD COLUMN amount_paid_base REAL NOT NULL DEFAULT 0`);
  }
  if (!orderCols.has('idempotency_key')) {
    db.exec(`ALTER TABLE orders ADD COLUMN idempotency_key TEXT`);
  }
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idempotency
    ON orders(idempotency_key)
    WHERE idempotency_key IS NOT NULL AND idempotency_key != ''
  `);
  db.exec(`
    UPDATE orders
    SET base_subtotal = COALESCE(base_subtotal, ROUND(subtotal_usd * ${FALLBACK_USD_RATES.NGN})),
        base_total = COALESCE(base_total, ROUND(total_usd * ${FALLBACK_USD_RATES.NGN})),
        subtotal_display_amount = COALESCE(subtotal_display_amount, total_display_amount)
    WHERE base_total IS NULL OR subtotal_display_amount IS NULL
  `);

  const inquiryCols = getColumnNames('contact_inquiries');
  if (!inquiryCols.has('device_platform')) {
    db.exec(`ALTER TABLE contact_inquiries ADD COLUMN device_platform TEXT NOT NULL DEFAULT ''`);
  }
  if (!inquiryCols.has('country')) {
    db.exec(`ALTER TABLE contact_inquiries ADD COLUMN country TEXT NOT NULL DEFAULT ''`);
  }

  const itemCols = getColumnNames('order_items');
  if (!itemCols.has('base_currency')) {
    db.exec(`ALTER TABLE order_items ADD COLUMN base_currency TEXT NOT NULL DEFAULT 'NGN'`);
  }
  if (!itemCols.has('base_unit_price')) {
    db.exec(`ALTER TABLE order_items ADD COLUMN base_unit_price REAL`);
  }
  if (!itemCols.has('base_line_total')) {
    db.exec(`ALTER TABLE order_items ADD COLUMN base_line_total REAL`);
  }
  if (!itemCols.has('display_currency')) {
    db.exec(`ALTER TABLE order_items ADD COLUMN display_currency TEXT`);
  }
  if (!itemCols.has('display_unit_price')) {
    db.exec(`ALTER TABLE order_items ADD COLUMN display_unit_price REAL`);
  }
  if (!itemCols.has('display_line_total')) {
    db.exec(`ALTER TABLE order_items ADD COLUMN display_line_total REAL`);
  }
  db.exec(`
    UPDATE order_items
    SET base_unit_price = COALESCE(base_unit_price, ROUND(unit_price_usd * ${FALLBACK_USD_RATES.NGN})),
        base_line_total = COALESCE(base_line_total, ROUND(line_total_usd * ${FALLBACK_USD_RATES.NGN})),
        display_currency = COALESCE(display_currency, 'USD'),
        display_unit_price = COALESCE(display_unit_price, unit_price_usd),
        display_line_total = COALESCE(display_line_total, line_total_usd)
    WHERE base_unit_price IS NULL
  `);
  db.exec(`
    UPDATE site_settings
    SET value = '${OFFICIAL_CONTACT_EMAIL}'
    WHERE key = 'supportEmail' AND TRIM(value) = ''
  `);
  db.exec(`
    UPDATE site_settings
    SET value = '${OFFICIAL_CONTACT_PHONE}'
    WHERE key = 'supportPhone' AND TRIM(value) = ''
  `);
}

function seedInitialSettings(): void {
  const now = new Date().toISOString();
  const defaults: Record<string, string> = {
    baseCurrency: 'NGN',
    fxProvider: 'open-er-api',
    fxUpdateFrequencyMinutes: '360',
    supportedCurrencies: JSON.stringify(DEFAULT_SUPPORTED_CURRENCIES),
    supportEmail: OFFICIAL_CONTACT_EMAIL,
    supportPhone: OFFICIAL_CONTACT_PHONE,
    businessAddress: '',
    shippingNotice:
      'International shipping logistics and regional delivery fees are configured by the administrator before live dispatch.',
    paymentNotice:
      'Online payment is not active yet. Payment instructions will be provided once the payment system is configured and your order is reviewed.',
    shippingConfigured: 'false',
    enabledCountries: JSON.stringify(Array.from(SUPPORTED_COUNTRIES)),
    allowAutoFx: 'true',
    manualNgnRate: String(FALLBACK_USD_RATES.NGN),
    manualIdrRate: String(FALLBACK_USD_RATES.IDR),
    paymentProvider: 'none',
    fxCacheJson: '',
  };

  const stmt = db.prepare(
    `INSERT OR IGNORE INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)`,
  );
  for (const [k, v] of Object.entries(defaults)) {
    stmt.run(k, v, now);
  }
}

function conditionPriceMultiplier(condition: DeviceCondition): number {
  switch (condition) {
    case 'Brand New (Sealed)':
      return 1;
    case 'Certified Refurbished':
      return 0.84;
    case 'Pre-Owned (Mint)':
      return 0.74;
  }
}

function seedCatalogIfEmpty(): void {
  const countRow = db.prepare(`SELECT COUNT(*) AS cnt FROM products`).get() as { cnt: number };
  if (Number(countRow.cnt) > 0) return;

  const now = new Date().toISOString();
  runInTransaction(() => {
    const insertProduct = db.prepare(`
      INSERT INTO products (
        id, slug, name, series, release_year, chip, display_size, camera_summary,
        description, image_url, hardware_profile, is_featured, is_active, sort_order,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, 1, ?, ?, ?)
    `);

    const insertVariant = db.prepare(`
      INSERT INTO product_variants (
        id, product_id, storage, color, color_hex, condition,
        base_price, base_currency, price_usd, price_ngn_override, price_idr_override,
        stock_qty, is_available, sku
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'NGN', ?, NULL, NULL, ?, 1, ?)
    `);

    for (const def of VERIFIED_IPHONE_CATALOG) {
      const productId = crypto.randomUUID();
      insertProduct.run(
        productId,
        def.slug,
        def.name,
        def.series,
        def.releaseYear,
        def.chip,
        def.displaySize,
        def.cameraSummary,
        def.description,
        def.hardwareProfile,
        def.isFeatured ? 1 : 0,
        def.sortOrder,
        now,
        now,
      );

      for (let sIdx = 0; sIdx < def.storages.length; sIdx++) {
        const storage = def.storages[sIdx];
        for (const condition of def.conditions) {
          const baseStorageUsd = def.basePriceUsd + sIdx * def.storageStepUsd;
          const priceUsd = Math.round(baseStorageUsd * conditionPriceMultiplier(condition));
          const basePriceNgn = Math.round(priceUsd * FALLBACK_USD_RATES.NGN);
          for (const color of def.colors) {
            const variantId = crypto.randomUUID();
            const skuSlug = `${def.slug}-${storage}-${color.name}-${condition.slice(0, 3)}`
              .toUpperCase()
              .replace(/[^A-Z0-9]+/g, '-')
              .slice(0, 42);
            const sku = `${skuSlug}-${variantId.slice(0, 4).toUpperCase()}`;
            insertVariant.run(
              variantId,
              productId,
              storage,
              color.name,
              color.hex,
              condition,
              basePriceNgn,
              priceUsd,
              condition === 'Brand New (Sealed)' ? 8 : 5,
              sku,
            );
          }
        }
      }
    }
  });
}

interface RealImageManifest {
  products?: Record<
    string,
    {
      primaryImageUrl: string | null;
      colorImages?: Record<string, string>;
      gallery?: Array<{
        color: string | null;
        viewType: string;
        label: string;
        url: string;
        sourceUrl: string | null;
        attribution: string;
        sortOrder: number;
      }>;
    }
  >;
}

function syncRealCatalogAssets(): void {
  const manifestPath = path.resolve(process.cwd(), 'server', 'realImagesManifest.json');
  if (!fs.existsSync(manifestPath)) return;

  let manifest: RealImageManifest = {};
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as RealImageManifest;
  } catch {
    return;
  }

  runInTransaction(() => {
    // 1. Align iPhone Duo & iPhone Air finish names to match Apple's verified official finishes
    const duoRow = db.prepare(`SELECT id FROM products WHERE slug = 'iphone-duo' LIMIT 1`).get() as
      | { id: string }
      | undefined;
    if (duoRow) {
      db.prepare(
        `UPDATE product_variants SET color = 'Night Sky', color_hex = '#222D42'
         WHERE product_id = ? AND color = 'Natural Titanium'`,
      ).run(duoRow.id);
      db.prepare(
        `UPDATE product_variants SET color = 'Star White', color_hex = '#F3F3F1'
         WHERE product_id = ? AND color = 'Black Titanium'`,
      ).run(duoRow.id);
    }

    const airRow = db.prepare(`SELECT id FROM products WHERE slug = 'iphone-air' LIMIT 1`).get() as
      | { id: string }
      | undefined;
    if (airRow) {
      db.prepare(
        `UPDATE product_variants SET color = 'Cloud White', color_hex = '#F1F2F4'
         WHERE product_id = ? AND color = 'Silver White'`,
      ).run(airRow.id);
    }

    // Ensure iPhone 17e has Pink finish variants if missing from prior seed
    const row17e = db.prepare(`SELECT id FROM products WHERE slug = 'iphone-17e' LIMIT 1`).get() as
      | { id: string }
      | undefined;
    if (row17e) {
      const hasPink = db
        .prepare(`SELECT id FROM product_variants WHERE product_id = ? AND color = 'Pink' LIMIT 1`)
        .get(row17e.id);
      if (!hasPink) {
        const blackVariants = db
          .prepare(
            `SELECT storage, condition, base_price, base_currency, price_usd, stock_qty, is_available
             FROM product_variants WHERE product_id = ? AND color = 'Black'`,
          )
          .all(row17e.id) as Array<Record<string, unknown>>;

        const insert17ePink = db.prepare(`
          INSERT INTO product_variants (
            id, product_id, storage, color, color_hex, condition,
            base_price, base_currency, price_usd, price_ngn_override, price_idr_override,
            stock_qty, is_available, sku
          ) VALUES (?, ?, ?, 'Pink', '#F2D4DC', ?, ?, ?, ?, NULL, NULL, ?, ?, ?)
        `);
        for (const bv of blackVariants) {
          const vid = crypto.randomUUID();
          const sku = `IPHONE-17E-${String(bv.storage)}-PINK-${vid.slice(0, 4).toUpperCase()}`;
          insert17ePink.run(
            vid,
            row17e.id,
            String(bv.storage),
            String(bv.condition),
            Number(bv.base_price),
            String(bv.base_currency || 'NGN'),
            Number(bv.price_usd),
            Number(bv.stock_qty),
            Number(bv.is_available),
            sku,
          );
        }
      }
    }

    // 2. Populate verified local product photographs and gallery angles per model
    if (!manifest.products) return;

    const allProducts = db.prepare(`SELECT id, slug, image_url FROM products`).all() as Array<{
      id: string;
      slug: string;
      image_url: string | null;
    }>;

    const updatePrimaryImg = db.prepare(`UPDATE products SET image_url = ? WHERE id = ?`);
    const countSeededGallery = db.prepare(
      `SELECT COUNT(*) AS cnt FROM product_images WHERE product_id = ? AND attribution != 'Administrator Upload'`,
    );
    const insertGalleryImg = db.prepare(`
      INSERT INTO product_images (
        id, product_id, color, view_type, label, url, source_url, attribution, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const prod of allProducts) {
      const entry = manifest.products[prod.slug];
      if (!entry) continue;

      if (
        entry.primaryImageUrl &&
        (!prod.image_url || prod.image_url.startsWith('/src/assets/'))
      ) {
        updatePrimaryImg.run(entry.primaryImageUrl, prod.id);
      }

      const existingCnt = countSeededGallery.get(prod.id) as { cnt: number };
      if (Number(existingCnt.cnt) === 0 && Array.isArray(entry.gallery)) {
        for (const g of entry.gallery) {
          insertGalleryImg.run(
            crypto.randomUUID(),
            prod.id,
            g.color,
            g.viewType,
            g.label,
            g.url,
            g.sourceUrl,
            g.attribution,
            g.sortOrder,
          );
        }
      }
    }
  });
}

export function getSettingsMap(): Record<string, string> {
  const rows = db.prepare(`SELECT key, value FROM site_settings`).all() as Array<{
    key: string;
    value: string;
  }>;
  const out: Record<string, string> = {};
  for (const r of rows) {
    out[r.key] = r.value;
  }
  return out;
}

export async function resolveSiteSettings(forceRefreshFx = false): Promise<SiteSettings> {
  const map = getSettingsMap();
  const baseCurrency = (map.baseCurrency || 'NGN').toUpperCase();
  const allowAutoFx = map.allowAutoFx !== 'false';
  const fxProviderRaw = (map.fxProvider || (allowAutoFx ? 'open-er-api' : 'manual')) as FxProviderId;
  const fxProvider: FxProviderId =
    allowAutoFx && fxProviderRaw !== 'manual' ? fxProviderRaw : 'manual';
  const fxUpdateFrequencyMinutes = Math.max(
    5,
    Math.min(1440, Number(map.fxUpdateFrequencyMinutes) || 360),
  );

  let persistedCache: {
    usdRates: Record<string, number>;
    provider: string;
    updatedAt: string;
  } | null = null;
  if (map.fxCacheJson) {
    try {
      const parsed = JSON.parse(map.fxCacheJson);
      if (parsed && parsed.usdRates && parsed.updatedAt) {
        persistedCache = parsed;
      }
    } catch {
      // ignore corrupted cache
    }
  }

  const manualUsdRates: Record<string, number> = {};
  if (Number(map.manualNgnRate) > 0) manualUsdRates.NGN = Number(map.manualNgnRate);
  if (Number(map.manualIdrRate) > 0) manualUsdRates.IDR = Number(map.manualIdrRate);

  const exchangeRates = await getExchangeRateSnapshot({
    baseCurrency,
    provider: fxProvider,
    updateFrequencyMinutes: fxUpdateFrequencyMinutes,
    manualUsdRates: fxProvider === 'manual' ? manualUsdRates : undefined,
    forceRefresh: forceRefreshFx,
    persistedCache,
    onPersistCache: (cache) => {
      db.prepare(
        `INSERT INTO site_settings (key, value, updated_at) VALUES ('fxCacheJson', ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      ).run(JSON.stringify(cache), new Date().toISOString());
    },
  });

  let enabledCountries: string[] = Array.from(SUPPORTED_COUNTRIES);
  try {
    const parsed = JSON.parse(map.enabledCountries || '[]');
    if (Array.isArray(parsed) && parsed.length > 0) {
      enabledCountries = parsed.map(String);
    }
  } catch {
    // fallback
  }

  let supportedCurrencies: string[] = [...DEFAULT_SUPPORTED_CURRENCIES];
  try {
    const parsed = JSON.parse(map.supportedCurrencies || '[]');
    if (Array.isArray(parsed) && parsed.length > 0) {
      supportedCurrencies = parsed.map((c) => String(c).toUpperCase());
    }
  } catch {
    // fallback
  }
  if (!supportedCurrencies.includes(baseCurrency)) {
    supportedCurrencies = [baseCurrency, ...supportedCurrencies];
  }

  return {
    storeName: 'YOUR iPHONE CHOICE',
    baseCurrency,
    fxProvider,
    fxUpdateFrequencyMinutes,
    supportedCurrencies,
    supportEmail: map.supportEmail || OFFICIAL_CONTACT_EMAIL,
    supportPhone: map.supportPhone || OFFICIAL_CONTACT_PHONE,
    businessAddress: map.businessAddress || '',
    shippingNotice:
      map.shippingNotice ||
      'International shipping logistics and regional delivery fees are configured by the administrator before live dispatch.',
    paymentNotice:
      map.paymentNotice ||
      'Online payment is not active yet. Payment instructions will be provided once the payment system is configured.',
    shippingConfigured: map.shippingConfigured === 'true',
    enabledCountries,
    allowAutoFx,
    paymentConfig: getPaymentConfig(map),
    emailNotificationsConfigured: isEmailNotificationConfigured(),
    exchangeRates,
  };
}

const VALID_PAYMENT_PROVIDERS = new Set<PaymentProviderId>([
  'none',
  'paystack',
  'flutterwave',
  'stripe',
]);

export function getPaymentConfig(settingsMap?: Record<string, string>): PaymentConfig {
  const map = settingsMap ?? getSettingsMap();
  const envProvider = (process.env.PAYMENT_PROVIDER || '').trim().toLowerCase() as PaymentProviderId;
  const savedProvider = (map.paymentProvider || 'none').trim().toLowerCase() as PaymentProviderId;
  const provider: PaymentProviderId = VALID_PAYMENT_PROVIDERS.has(envProvider)
    ? envProvider
    : VALID_PAYMENT_PROVIDERS.has(savedProvider)
      ? savedProvider
      : 'none';

  const publicKeyConfigured = Boolean(process.env.PAYMENT_PUBLIC_KEY?.trim());
  const secretKeyConfigured = Boolean(process.env.PAYMENT_SECRET_KEY?.trim());
  const webhookSecretConfigured = Boolean(process.env.PAYMENT_WEBHOOK_SECRET?.trim());
  const rawMode = (process.env.PAYMENT_MODE || 'disabled').trim().toLowerCase();
  const configuredKeysReady = provider !== 'none' && publicKeyConfigured && secretKeyConfigured;
  const mode: 'disabled' | 'test' | 'live' =
    configuredKeysReady && (rawMode === 'test' || rawMode === 'live') ? rawMode : 'disabled';

  return {
    provider,
    enabled: configuredKeysReady && mode !== 'disabled',
    publicKeyConfigured,
    secretKeyConfigured,
    webhookSecretConfigured,
    mode,
  };
}

export function isValidStatusTransition(prev: OrderStatus, next: OrderStatus): boolean {
  const allowed = ORDER_STATUS_TRANSITIONS[prev] || [];
  return allowed.includes(next);
}

export function logAdminAction(
  adminEmail: string,
  action: string,
  targetType: string,
  targetId = '',
  details = '',
): void {
  try {
    db.prepare(
      `INSERT INTO admin_audit_logs (id, admin_email, action, target_type, target_id, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      crypto.randomUUID(),
      adminEmail.slice(0, 160),
      action.slice(0, 80),
      targetType.slice(0, 60),
      targetId.slice(0, 120),
      details.slice(0, 500),
      new Date().toISOString(),
    );
  } catch {
    // Non-fatal audit logging failure
  }
}

export function listAdminAuditLogs(limitCount = 100): AdminAuditLog[] {
  const safeLimit = Math.max(1, Math.min(300, Math.floor(limitCount)));
  const rows = db
    .prepare(`SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT ?`)
    .all(safeLimit) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    adminEmail: String(r.admin_email),
    action: String(r.action),
    targetType: String(r.target_type),
    targetId: String(r.target_id || ''),
    details: String(r.details || ''),
    createdAt: String(r.created_at),
  }));
}

export function convertAllVariantsToNewBaseCurrency(
  oldBase: string,
  newBase: string,
  snapshot: ExchangeRateSnapshot,
): void {
  if (oldBase === newBase) return;
  const rows = db
    .prepare(`SELECT id, base_price, base_currency FROM product_variants`)
    .all() as Array<{ id: string; base_price: number; base_currency: string }>;

  const updateStmt = db.prepare(
    `UPDATE product_variants SET base_price = ?, base_currency = ?, price_usd = ? WHERE id = ?`,
  );

  runInTransaction(() => {
    for (const r of rows) {
      const sourceCurr = (r.base_currency || oldBase).toUpperCase();
      const converted = convertAmount(Number(r.base_price || 0), sourceCurr, newBase, snapshot);
      const usdRef = convertAmount(converted, newBase, 'USD', snapshot);
      updateStmt.run(converted, newBase, usdRef, r.id);
    }
  });
}

function mapVariantRow(v: Record<string, unknown>, storeBaseCurrency: string): ProductVariant {
  const baseCurrency = String(v.base_currency || storeBaseCurrency || 'NGN');
  const basePrice =
    v.base_price != null
      ? Number(v.base_price)
      : Math.round(Number(v.price_usd || 0) * FALLBACK_USD_RATES.NGN);

  return {
    id: String(v.id),
    productId: String(v.product_id),
    storage: String(v.storage),
    color: String(v.color),
    colorHex: String(v.color_hex),
    condition: String(v.condition) as DeviceCondition,
    basePrice,
    baseCurrency,
    priceUsd: Number(v.price_usd),
    priceNgnOverride: v.price_ngn_override != null ? Number(v.price_ngn_override) : null,
    priceIdrOverride: v.price_idr_override != null ? Number(v.price_idr_override) : null,
    stockQty: Number(v.stock_qty),
    isAvailable: Number(v.is_available) === 1,
    sku: String(v.sku),
  };
}

function mapImageRow(img: Record<string, unknown>): ProductImageRecord {
  return {
    id: String(img.id),
    productId: String(img.product_id),
    color: img.color ? String(img.color) : null,
    viewType: String(img.view_type),
    label: String(img.label),
    url: String(img.url),
    sourceUrl: img.source_url ? String(img.source_url) : null,
    attribution: String(img.attribution || 'Apple Official Showcase'),
    sortOrder: Number(img.sort_order),
  };
}

export function listProducts(includeInactive = false): Product[] {
  const map = getSettingsMap();
  const storeBaseCurrency = (map.baseCurrency || 'NGN').toUpperCase();

  const productRows = db
    .prepare(
      includeInactive
        ? `SELECT * FROM products ORDER BY sort_order ASC, release_year DESC, name ASC`
        : `SELECT * FROM products WHERE is_active = 1 ORDER BY sort_order ASC, release_year DESC, name ASC`,
    )
    .all() as Array<Record<string, unknown>>;

  const variantRows = db
    .prepare(`SELECT * FROM product_variants ORDER BY base_price ASC, price_usd ASC, storage ASC`)
    .all() as Array<Record<string, unknown>>;

  const imageRows = db
    .prepare(`SELECT * FROM product_images ORDER BY sort_order ASC`)
    .all() as Array<Record<string, unknown>>;

  const variantsByProduct = new Map<string, ProductVariant[]>();
  for (const v of variantRows) {
    const pid = String(v.product_id);
    const list = variantsByProduct.get(pid) ?? [];
    list.push(mapVariantRow(v, storeBaseCurrency));
    variantsByProduct.set(pid, list);
  }

  const imagesByProduct = new Map<string, ProductImageRecord[]>();
  for (const img of imageRows) {
    const pid = String(img.product_id);
    const list = imagesByProduct.get(pid) ?? [];
    list.push(mapImageRow(img));
    imagesByProduct.set(pid, list);
  }

  return productRows.map((p) => {
    const pid = String(p.id);
    return {
      id: pid,
      slug: String(p.slug),
      name: String(p.name),
      series: String(p.series),
      releaseYear: Number(p.release_year),
      chip: String(p.chip),
      displaySize: String(p.display_size),
      cameraSummary: String(p.camera_summary),
      description: String(p.description),
      imageUrl: p.image_url ? String(p.image_url) : null,
      hardwareProfile: String(p.hardware_profile) as HardwareProfile,
      isFeatured: Number(p.is_featured) === 1,
      isActive: Number(p.is_active) === 1,
      sortOrder: Number(p.sort_order),
      createdAt: String(p.created_at),
      updatedAt: String(p.updated_at),
      variants: variantsByProduct.get(pid) ?? [],
      images: imagesByProduct.get(pid) ?? [],
    };
  });
}

export function getProductBySlugOrId(slugOrId: string, includeInactive = false): Product | null {
  const map = getSettingsMap();
  const storeBaseCurrency = (map.baseCurrency || 'NGN').toUpperCase();

  const row = db
    .prepare(
      includeInactive
        ? `SELECT * FROM products WHERE id = ? OR slug = ? LIMIT 1`
        : `SELECT * FROM products WHERE (id = ? OR slug = ?) AND is_active = 1 LIMIT 1`,
    )
    .get(slugOrId, slugOrId) as Record<string, unknown> | undefined;

  if (!row) return null;
  const pid = String(row.id);
  const variantRows = db
    .prepare(`SELECT * FROM product_variants WHERE product_id = ? ORDER BY base_price ASC`)
    .all(pid) as Array<Record<string, unknown>>;
  const imageRows = db
    .prepare(`SELECT * FROM product_images WHERE product_id = ? ORDER BY sort_order ASC`)
    .all(pid) as Array<Record<string, unknown>>;

  return {
    id: pid,
    slug: String(row.slug),
    name: String(row.name),
    series: String(row.series),
    releaseYear: Number(row.release_year),
    chip: String(row.chip),
    displaySize: String(row.display_size),
    cameraSummary: String(row.camera_summary),
    description: String(row.description),
    imageUrl: row.image_url ? String(row.image_url) : null,
    hardwareProfile: String(row.hardware_profile) as HardwareProfile,
    isFeatured: Number(row.is_featured) === 1,
    isActive: Number(row.is_active) === 1,
    sortOrder: Number(row.sort_order),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    variants: variantRows.map((v) => mapVariantRow(v, storeBaseCurrency)),
    images: imageRows.map(mapImageRow),
  };
}

export function hydrateOrder(row: Record<string, unknown>): OrderRecord {
  const orderId = String(row.id);
  const itemRows = db
    .prepare(`SELECT * FROM order_items WHERE order_id = ?`)
    .all(orderId) as Array<Record<string, unknown>>;
  const historyRows = db
    .prepare(`SELECT * FROM order_status_history WHERE order_id = ? ORDER BY created_at ASC`)
    .all(orderId) as Array<Record<string, unknown>>;

  const orderBaseCurrency = String(row.base_currency || 'NGN');
  const orderDisplayCurrency = String(row.currency || 'NGN');

  const items: OrderItemRecord[] = itemRows.map((i) => ({
    id: String(i.id),
    orderId,
    productId: String(i.product_id),
    variantId: String(i.variant_id),
    productName: String(i.product_name),
    storage: String(i.storage),
    color: String(i.color),
    condition: String(i.condition) as DeviceCondition,
    quantity: Number(i.quantity),
    baseCurrency: String(i.base_currency || orderBaseCurrency),
    baseUnitPrice: Number(i.base_unit_price ?? i.unit_price_usd),
    baseLineTotal: Number(i.base_line_total ?? i.line_total_usd),
    displayCurrency: String(i.display_currency || orderDisplayCurrency),
    displayUnitPrice: Number(i.display_unit_price ?? i.unit_price_usd),
    displayLineTotal: Number(i.display_line_total ?? i.line_total_usd),
    unitPriceUsd: Number(i.unit_price_usd),
    lineTotalUsd: Number(i.line_total_usd),
  }));

  const history: OrderStatusHistoryRecord[] = historyRows.map((h) => ({
    id: String(h.id),
    orderId,
    previousStatus: h.previous_status ? String(h.previous_status) : null,
    newStatus: String(h.new_status) as OrderStatus,
    note: String(h.note),
    changedBy: String(h.changed_by),
    createdAt: String(h.created_at),
  }));

  return {
    id: orderId,
    orderNumber: String(row.order_number),
    customerName: String(row.customer_name),
    customerEmail: String(row.customer_email),
    customerPhone: String(row.customer_phone),
    country: String(row.country),
    stateRegion: String(row.state_region),
    deliveryAddress: String(row.delivery_address),
    deliveryMethod: String(row.delivery_method),
    orderNotes: String(row.order_notes || ''),
    baseCurrency: orderBaseCurrency,
    baseSubtotal: Number(row.base_subtotal ?? row.subtotal_usd),
    baseShipping: Number(row.base_shipping ?? 0),
    baseTotal: Number(row.base_total ?? row.total_usd),
    currency: orderDisplayCurrency,
    exchangeRateUsed: Number(row.exchange_rate_used),
    subtotalDisplayAmount: Number(row.subtotal_display_amount ?? row.total_display_amount),
    shippingDisplayAmount: Number(row.shipping_display_amount ?? 0),
    totalDisplayAmount: Number(row.total_display_amount),
    subtotalUsd: Number(row.subtotal_usd),
    shippingUsd: Number(row.shipping_usd),
    totalUsd: Number(row.total_usd),
    status: String(row.status) as OrderStatus,
    paymentStatus: String(row.payment_status || 'unconfigured') as PaymentStatus,
    paymentProvider: (String(row.payment_provider || 'none') as PaymentProviderId),
    paymentReference: row.payment_reference ? String(row.payment_reference) : null,
    paymentVerifiedAt: row.payment_verified_at ? String(row.payment_verified_at) : null,
    amountPaidBase: Number(row.amount_paid_base ?? 0),
    deviceType: String(row.device_type || 'Web Browser'),
    devicePlatform: String(row.device_platform || 'Unknown Device'),
    browserLanguage: String(row.browser_language || ''),
    source: 'server',
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    items,
    history,
  };
}

export function isAdminClaimed(): boolean {
  if (process.env.ADMIN_PASSCODE?.trim()) {
    return true;
  }
  const row = db
    .prepare(`SELECT id FROM admin_accounts WHERE password_hash IS NOT NULL LIMIT 1`)
    .get();
  return Boolean(row);
}

export function getAdminAccount(): {
  id: string;
  email: string;
  fullName: string;
  passwordHash: string | null;
} | null {
  const row = db.prepare(`SELECT * FROM admin_accounts LIMIT 1`).get() as
    | Record<string, unknown>
    | undefined;
  if (!row) return null;
  return {
    id: String(row.id),
    email: String(row.email),
    fullName: String(row.full_name),
    passwordHash: row.password_hash ? String(row.password_hash) : null,
  };
}

export function updateAdminPassword(adminId: string, newPassword: string): void {
  const now = new Date().toISOString();
  const nextHash = hashPassword(newPassword);
  db.prepare(`UPDATE admin_accounts SET password_hash = ?, updated_at = ? WHERE id = ?`).run(
    nextHash,
    now,
    adminId,
  );
}

export function createAdminSession(
  adminId: string,
  ipAddress: string,
  userAgent: string,
): { token: string; expiresAt: string } {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = sha256Hex(token);
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresAt = new Date(now.getTime() + 12 * 60 * 60 * 1000).toISOString();
  db.prepare(`DELETE FROM admin_sessions WHERE expires_at <= ?`).run(nowIso);
  db.prepare(
    `INSERT INTO admin_sessions (id, admin_id, token_hash, expires_at, ip_address, user_agent, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    crypto.randomUUID(),
    adminId,
    tokenHash,
    expiresAt,
    ipAddress,
    userAgent.slice(0, 240),
    nowIso,
  );
  return { token, expiresAt };
}

export function getAdminByToken(token: string): AdminUser | null {
  if (!token) return null;
  const tokenHash = sha256Hex(token);
  const row = db
    .prepare(
      `SELECT a.id, a.email, a.full_name, s.expires_at
       FROM admin_sessions s
       JOIN admin_accounts a ON a.id = s.admin_id
       WHERE s.token_hash = ?
       LIMIT 1`,
    )
    .get(tokenHash) as Record<string, unknown> | undefined;

  if (!row) return null;
  if (new Date(String(row.expires_at)).getTime() <= Date.now()) {
    db.prepare(`DELETE FROM admin_sessions WHERE token_hash = ?`).run(tokenHash);
    return null;
  }

  return {
    id: String(row.id),
    email: String(row.email),
    fullName: String(row.full_name),
  };
}

export function getAdminStats(): AdminStats {
  const map = getSettingsMap();
  const baseCurrency = (map.baseCurrency || 'NGN').toUpperCase();

  const orderStats = db
    .prepare(
      `SELECT
        COUNT(*) AS totalOrders,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pendingOrders,
        SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approvedOrders,
        SUM(CASE WHEN status = 'processing' THEN 1 ELSE 0 END) AS processingOrders,
        SUM(CASE WHEN status = 'shipped' THEN 1 ELSE 0 END) AS shippedOrders,
        SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) AS deliveredOrders,
        SUM(CASE WHEN status IN ('shipped', 'delivered') THEN 1 ELSE 0 END) AS shippedOrDelivered,
        SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejectedOrders,
        COALESCE(SUM(CASE WHEN status != 'rejected' THEN COALESCE(base_total, total_usd) ELSE 0 END), 0) AS grossOrderValueBase,
        COALESCE(SUM(CASE WHEN status = 'delivered' THEN COALESCE(base_total, total_usd) ELSE 0 END), 0) AS completedSalesBase,
        COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN COALESCE(amount_paid_base, 0) ELSE 0 END), 0) AS amountReceivedBase
       FROM orders`,
    )
    .get() as Record<string, unknown>;

  const productStats = db
    .prepare(
      `SELECT
        SUM(CASE WHEN p.is_active = 1 THEN 1 ELSE 0 END) AS activeProducts,
        SUM(CASE WHEN p.is_active = 0 THEN 1 ELSE 0 END) AS archivedProducts,
        SUM(CASE WHEN p.is_active = 1 AND EXISTS (
          SELECT 1 FROM product_variants v
          WHERE v.product_id = p.id AND v.is_available = 1 AND v.stock_qty > 0
        ) THEN 1 ELSE 0 END) AS availableProducts,
        SUM(CASE WHEN p.is_active = 1 AND NOT EXISTS (
          SELECT 1 FROM product_variants v
          WHERE v.product_id = p.id AND v.is_available = 1 AND v.stock_qty > 0
        ) THEN 1 ELSE 0 END) AS outOfStockProducts
       FROM products p`,
    )
    .get() as Record<string, unknown>;

  const outOfStockVariants = db
    .prepare(`SELECT COUNT(*) AS cnt FROM product_variants WHERE is_available = 0 OR stock_qty <= 0`)
    .get() as { cnt: number };

  const unreadInquiries = db
    .prepare(`SELECT COUNT(*) AS cnt FROM contact_inquiries WHERE status = 'new'`)
    .get() as { cnt: number };

  const grossOrderValueBase = Number(orderStats.grossOrderValueBase || 0);

  return {
    totalOrders: Number(orderStats.totalOrders || 0),
    pendingOrders: Number(orderStats.pendingOrders || 0),
    approvedOrders: Number(orderStats.approvedOrders || 0),
    processingOrders: Number(orderStats.processingOrders || 0),
    shippedOrders: Number(orderStats.shippedOrders || 0),
    deliveredOrders: Number(orderStats.deliveredOrders || 0),
    shippedOrDelivered: Number(orderStats.shippedOrDelivered || 0),
    rejectedOrders: Number(orderStats.rejectedOrders || 0),
    grossOrderValueBase,
    completedSalesBase: Number(orderStats.completedSalesBase || 0),
    amountReceivedBase: Number(orderStats.amountReceivedBase || 0),
    totalRevenueBase: grossOrderValueBase,
    baseCurrency,
    activeProducts: Number(productStats.activeProducts || 0),
    availableProducts: Number(productStats.availableProducts || 0),
    outOfStockProducts: Number(productStats.outOfStockProducts || 0),
    archivedProducts: Number(productStats.archivedProducts || 0),
    outOfStockVariants: Number(outOfStockVariants.cnt || 0),
    unreadInquiries: Number(unreadInquiries.cnt || 0),
  };
}

export function listContactInquiries(): ContactInquiry[] {
  const rows = db
    .prepare(`SELECT * FROM contact_inquiries ORDER BY created_at DESC LIMIT 200`)
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    email: String(r.email),
    phone: String(r.phone || ''),
    subject: String(r.subject),
    orderNumber: String(r.order_number || ''),
    message: String(r.message),
    devicePlatform: String(r.device_platform || ''),
    country: String(r.country || ''),
    status: String(r.status) as 'new' | 'reviewed',
    createdAt: String(r.created_at),
  }));
}

export function isSupportedWorldCurrency(code: string): boolean {
  return Boolean(WORLD_CURRENCIES[code.toUpperCase()]);
}
