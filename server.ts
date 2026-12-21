import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  convertAllVariantsToNewBaseCurrency,
  createAdminSession,
  db,
  generateOrderNumber,
  getAdminAccount,
  getAdminByToken,
  getAdminStats,
  getProductBySlugOrId,
  getSettingsMap,
  hashPassword,
  hydrateOrder,
  initDatabase,
  isAdminClaimed,
  isSupportedWorldCurrency,
  isValidStatusTransition,
  listAdminAuditLogs,
  listContactInquiries,
  listProducts,
  logAdminAction,
  resolveSiteSettings,
  runInTransaction,
  sha256Hex,
  UPLOADS_DIR,
  updateAdminPassword,
  verifyPassword,
} from './server/db.ts';
import { convertAmount, detectVisitorGeoCurrency } from './server/geoAndFx.ts';
import { verifyFirebaseGoogleIdToken } from './server/googleAuth.ts';
import { sendOrderStatusEmail } from './server/notifications.ts';
import {
  DEFAULT_SUPPORTED_CURRENCIES,
  DESIGNATED_ADMIN_EMAIL,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TRANSITIONS,
  SUPPORTED_COUNTRIES,
  type AdminUser,
  type DeviceCondition,
  type FxProviderId,
  type HardwareProfile,
  type OrderStatus,
  type PaymentProviderId,
} from './shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

initDatabase();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

const PORT =
  process.env.NODE_ENV !== 'production' &&
  process.env.NGINX_PORT &&
  process.env.PORT === process.env.NGINX_PORT
    ? Number(process.env.DEFAULT_APP_PORT) || 3000
    : Number(process.env.PORT) || 3000;

interface AuthedAdminRequest extends Request {
  admin?: AdminUser;
  bearerToken?: string;
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || '127.0.0.1';
}

function getProxyCountryHeader(req: Request): string {
  const candidates = [
    req.headers['cf-ipcountry'],
    req.headers['x-vercel-ip-country'],
    req.headers['x-country-code'],
    req.headers['x-appengine-country'],
  ];
  for (const val of candidates) {
    if (typeof val === 'string' && /^[a-zA-Z]{2}$/.test(val.trim())) {
      return val.trim().toUpperCase();
    }
  }
  return '';
}

function extractBearerToken(req: Request): string {
  const header = req.headers.authorization;
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return '';
}

const rateBuckets = new Map<string, number[]>();

function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const windowStart = now - windowMs;
  const recent = (rateBuckets.get(key) || []).filter((t) => t > windowStart);
  if (recent.length >= maxRequests) {
    const oldest = recent[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateBuckets.set(key, recent);
    return { allowed: false, retryAfterSeconds };
  }
  recent.push(now);
  rateBuckets.set(key, recent);
  if (rateBuckets.size > 4000) {
    for (const [k, stamps] of rateBuckets.entries()) {
      if (stamps.every((s) => s <= windowStart)) rateBuckets.delete(k);
    }
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

function requireAdmin(req: AuthedAdminRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const admin = getAdminByToken(token);
  if (!admin) {
    res.status(401).json({ error: 'Administrator authentication required.' });
    return;
  }
  req.admin = admin;
  req.bearerToken = token;
  next();
}

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLen);
}

function getDesignatedAdminEmail(): string {
  return (process.env.ADMIN_EMAIL?.trim() || DESIGNATED_ADMIN_EMAIL).toLowerCase();
}

function detectDeviceFromUserAgent(uaRaw: unknown): { deviceType: string; devicePlatform: string } {
  const ua = typeof uaRaw === 'string' ? uaRaw : '';
  const lower = ua.toLowerCase();
  let deviceType = 'Desktop';
  if (/ipad|tablet|playbook|silk/.test(lower)) {
    deviceType = 'Tablet';
  } else if (/mobi|iphone|ipod|android.*mobile|windows phone/.test(lower)) {
    deviceType = 'Mobile';
  }

  let os = 'Web Browser';
  if (/iphone/.test(lower)) os = 'iPhone (iOS)';
  else if (/ipad/.test(lower)) os = 'iPad (iPadOS)';
  else if (/android/.test(lower)) os = 'Android';
  else if (/macintosh|mac os x/.test(lower)) os = 'macOS';
  else if (/windows/.test(lower)) os = 'Windows';
  else if (/linux/.test(lower)) os = 'Linux';

  let browser = '';
  if (/edg\//.test(lower)) browser = 'Edge';
  else if (/chrome\//.test(lower) && !/chromium/.test(lower)) browser = 'Chrome';
  else if (/safari\//.test(lower) && !/chrome/.test(lower)) browser = 'Safari';
  else if (/firefox\//.test(lower)) browser = 'Firefox';

  return {
    deviceType,
    devicePlatform: browser ? `${os} · ${browser}` : os,
  };
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160;
}

function isSafeImageUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/images/') || url.startsWith('/uploads/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const VALID_CONDITIONS = new Set<DeviceCondition>([
  'Brand New (Sealed)',
  'Certified Refurbished',
  'Pre-Owned (Mint)',
]);

const VALID_PROFILES = new Set<HardwareProfile>([
  'xr-single',
  'xs-pill',
  '11-dual',
  '11-pro',
  'se-home',
  '12-dual',
  '12-pro',
  '13-diag',
  '13-pro',
  '14-diag',
  '14-pro',
  '15-diag',
  '15-pro',
  '16-pill',
  '16-pro',
  '16e-single',
  '17-pill',
  'air-slim',
  '17-pro',
  '17e-single',
  '18-pro',
  'duo-fold',
]);

const VALID_ORDER_STATUSES = new Set<OrderStatus>([
  'pending',
  'approved',
  'rejected',
  'processing',
  'shipped',
  'delivered',
]);

const VALID_FX_PROVIDERS = new Set<FxProviderId>([
  'open-er-api',
  'fawaz-currency-api',
  'manual',
]);

const VALID_PAYMENT_PROVIDERS = new Set<PaymentProviderId>([
  'none',
  'paystack',
  'flutterwave',
  'stripe',
]);

function getFirebaseProjectId(): string {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const raw = fs.readFileSync(cfgPath, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    return String(parsed.projectId || '').trim();
  } catch {
    return String(process.env.FIREBASE_PROJECT_ID || '').trim();
  }
}

// Always serve service worker fresh with root scope allowed
app.get('/sw.js', (_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Service-Worker-Allowed', '/');
  next();
});

// Serve uploaded product images safely with path confinement
app.get('/uploads/:filename', (req: Request, res: Response) => {
  const filename = path.basename(String(req.params.filename || ''));
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    res.status(400).end();
    return;
  }
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).end();
    return;
  }
  res.sendFile(resolved);
});

// ================= PUBLIC STOREFRONT ENDPOINTS =================

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, store: 'YOUR iPHONE CHOICE' });
});

app.get('/api/settings', async (_req: Request, res: Response) => {
  const settings = await resolveSiteSettings(false);
  res.json({ settings });
});

// Automatic Visitor IP Country & Currency Detection
app.get('/api/geo-currency', async (req: Request, res: Response) => {
  const settings = await resolveSiteSettings(false);
  const ip = getClientIp(req);
  const headerCountryCode = getProxyCountryHeader(req);

  const geo = await detectVisitorGeoCurrency({ ip, headerCountryCode });
  const supportsDetected =
    settings.supportedCurrencies.includes(geo.currency) ||
    Boolean(settings.exchangeRates.ratesFromBase[geo.currency]);

  const effectiveCurrency = supportsDetected ? geo.currency : settings.baseCurrency || 'NGN';

  res.json({
    geo,
    effectiveCurrency,
  });
});

app.get('/api/products', (_req: Request, res: Response) => {
  const products = listProducts(false);
  res.json({ products });
});

app.get('/api/products/:slugOrId', (req: Request, res: Response) => {
  const product = getProductBySlugOrId(cleanText(req.params.slugOrId, 120), false);
  if (!product) {
    res.status(404).json({ error: 'iPhone model not found.' });
    return;
  }
  res.json({ product });
});

// Guest Checkout (no login required, server validates base + converted local prices & stock)
app.post('/api/orders', async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const limit = checkRateLimit(`order:create:${ip}`, 20, 15 * 60 * 1000);
  if (!limit.allowed) {
    res.status(429).json({
      error: `Too many order requests. Please wait ${limit.retryAfterSeconds} seconds.`,
    });
    return;
  }

  const customerName = cleanText(req.body?.customerName, 120);
  const customerEmail = cleanText(req.body?.customerEmail, 160).toLowerCase();
  const customerPhone = cleanText(req.body?.customerPhone, 40);
  const country = cleanText(req.body?.country, 80);
  const stateRegion = cleanText(req.body?.stateRegion, 100);
  const deliveryAddress = cleanText(req.body?.deliveryAddress, 300);
  const deliveryMethod =
    cleanText(req.body?.deliveryMethod, 100) || 'Standard Regional Dispatch (To Be Confirmed)';
  const orderNotes = cleanText(req.body?.orderNotes, 500);
  const uaFallback = detectDeviceFromUserAgent(req.headers['user-agent']);
  const deviceType = cleanText(req.body?.deviceType, 40) || uaFallback.deviceType;
  const devicePlatform = cleanText(req.body?.devicePlatform, 120) || uaFallback.devicePlatform;
  const browserLanguage = cleanText(req.body?.browserLanguage, 30);
  const rawIdempotencyKey = cleanText(req.body?.idempotencyKey, 120);
  const idempotencyKey =
    rawIdempotencyKey && /^[a-zA-Z0-9_-]{8,120}$/.test(rawIdempotencyKey)
      ? rawIdempotencyKey
      : null;

  const settings = await resolveSiteSettings(false);
  const baseCurrency = settings.baseCurrency || 'NGN';
  const currencyRaw = cleanText(req.body?.currency, 10).toUpperCase();
  const displayCurrency =
    currencyRaw &&
    (settings.supportedCurrencies.includes(currencyRaw) || isSupportedWorldCurrency(currencyRaw))
      ? currencyRaw
      : baseCurrency;

  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];

  if (customerName.length < 2) {
    res.status(400).json({ error: 'Please enter your full name.' });
    return;
  }
  if (!isValidEmail(customerEmail)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (customerPhone.length < 6) {
    res.status(400).json({ error: 'Please enter a valid phone number.' });
    return;
  }
  if (!country) {
    res.status(400).json({ error: 'Please select a delivery country.' });
    return;
  }
  if (stateRegion.length < 2) {
    res.status(400).json({ error: 'Please enter your state or region.' });
    return;
  }
  if (deliveryAddress.length < 5) {
    res.status(400).json({ error: 'Please enter your full delivery address.' });
    return;
  }
  if (rawItems.length === 0 || rawItems.length > 30) {
    res.status(400).json({ error: 'Your shopping cart is empty or exceeds the item limit.' });
    return;
  }

  const exchangeRateUsed =
    settings.exchangeRates.ratesFromBase[displayCurrency] ??
    1;

  // Aggregate requested quantities per variantId
  const requestedQtyByVariant = new Map<string, number>();
  for (const item of rawItems) {
    const variantId = cleanText(item?.variantId, 80);
    const qty = Math.floor(Number(item?.quantity));
    if (!variantId || !Number.isFinite(qty) || qty < 1 || qty > 25) {
      res.status(400).json({ error: 'Invalid cart item or quantity.' });
      return;
    }
    requestedQtyByVariant.set(variantId, (requestedQtyByVariant.get(variantId) ?? 0) + qty);
  }

  // Early idempotency check for double-click / retry protection
  if (idempotencyKey) {
    const existingByKey = db
      .prepare(`SELECT * FROM orders WHERE idempotency_key = ? LIMIT 1`)
      .get(idempotencyKey) as Record<string, unknown> | undefined;
    if (existingByKey) {
      res.status(200).json({ order: hydrateOrder(existingByKey), duplicate: true });
      return;
    }
  }

  try {
    const txResult = runInTransaction(() => {
      if (idempotencyKey) {
        const dup = db
          .prepare(`SELECT * FROM orders WHERE idempotency_key = ? LIMIT 1`)
          .get(idempotencyKey) as Record<string, unknown> | undefined;
        if (dup) {
          return { order: hydrateOrder(dup), duplicate: true };
        }
      }

      const orderId = crypto.randomUUID();
      const orderNumber = generateOrderNumber();
      const now = new Date().toISOString();

      let baseSubtotal = 0;
      let displaySubtotal = 0;
      let subtotalUsd = 0;

      const validatedLines: Array<{
        variantId: string;
        productId: string;
        productName: string;
        storage: string;
        color: string;
        condition: string;
        quantity: number;
        baseUnitPrice: number;
        baseLineTotal: number;
        displayUnitPrice: number;
        displayLineTotal: number;
        unitPriceUsd: number;
        lineTotalUsd: number;
      }> = [];

      for (const [variantId, qty] of requestedQtyByVariant.entries()) {
        const row = db
          .prepare(
            `SELECT v.*, p.name AS product_name, p.is_active AS product_active
             FROM product_variants v
             JOIN products p ON p.id = v.product_id
             WHERE v.id = ? LIMIT 1`,
          )
          .get(variantId) as Record<string, unknown> | undefined;

        if (!row || Number(row.product_active) !== 1) {
          throw new Error('UNAVAILABLE:One of the selected iPhones is no longer available.');
        }
        if (Number(row.is_available) !== 1 || Number(row.stock_qty) < qty) {
          throw new Error(
            `STOCK:Insufficient stock for ${String(row.product_name)} (${String(row.storage)}, ${String(row.color)}).`,
          );
        }

        const variantBaseCurrency = String(row.base_currency || baseCurrency).toUpperCase();
        const rawVariantBasePrice =
          row.base_price != null ? Number(row.base_price) : Number(row.price_usd || 0);
        const baseUnitPrice = convertAmount(
          rawVariantBasePrice,
          variantBaseCurrency,
          baseCurrency,
          settings.exchangeRates,
        );

        if (!Number.isFinite(baseUnitPrice) || baseUnitPrice <= 0) {
          throw new Error(
            `PRICE:Store price has not been configured yet for ${String(row.product_name)} (${String(row.storage)}).`,
          );
        }

        let displayUnitPrice = convertAmount(
          baseUnitPrice,
          baseCurrency,
          displayCurrency,
          settings.exchangeRates,
        );
        if (displayCurrency === 'NGN' && row.price_ngn_override != null) {
          displayUnitPrice = Number(row.price_ngn_override);
        } else if (displayCurrency === 'IDR' && row.price_idr_override != null) {
          displayUnitPrice = Number(row.price_idr_override);
        }

        const unitUsd = convertAmount(
          baseUnitPrice,
          baseCurrency,
          'USD',
          settings.exchangeRates,
        );

        const baseLineTotal = Math.round(baseUnitPrice * qty * 100) / 100;
        const displayLineTotal = Math.round(displayUnitPrice * qty * 100) / 100;
        const lineUsd = Math.round(unitUsd * qty * 100) / 100;

        baseSubtotal += baseLineTotal;
        displaySubtotal += displayLineTotal;
        subtotalUsd += lineUsd;

        const decremented = db
          .prepare(
            `UPDATE product_variants
             SET stock_qty = stock_qty - ?,
                 is_available = CASE WHEN stock_qty - ? <= 0 THEN 0 ELSE is_available END
             WHERE id = ? AND stock_qty >= ?`,
          )
          .run(qty, qty, variantId, qty);

        if (Number(decremented.changes) === 0) {
          throw new Error(
            `STOCK:Insufficient stock remaining for ${String(row.product_name)}.`,
          );
        }

        validatedLines.push({
          variantId,
          productId: String(row.product_id),
          productName: String(row.product_name),
          storage: String(row.storage),
          color: String(row.color),
          condition: String(row.condition),
          quantity: qty,
          baseUnitPrice,
          baseLineTotal,
          displayUnitPrice,
          displayLineTotal,
          unitPriceUsd: unitUsd,
          lineTotalUsd: lineUsd,
        });
      }

      const baseShipping = 0;
      const shippingDisplay = 0;
      const shippingUsd = 0;
      const baseTotal = Math.round((baseSubtotal + baseShipping) * 100) / 100;
      const totalDisplayAmount = Math.round((displaySubtotal + shippingDisplay) * 100) / 100;
      const totalUsd = Math.round((subtotalUsd + shippingUsd) * 100) / 100;

      const initialPaymentProvider = settings.paymentConfig?.provider || 'none';
      const initialPaymentStatus = settings.paymentConfig?.enabled
        ? 'pending'
        : 'unconfigured';

      db.prepare(
        `INSERT INTO orders (
          id, order_number, customer_name, customer_email, customer_phone,
          country, state_region, delivery_address, delivery_method, order_notes,
          base_currency, base_subtotal, base_shipping, base_total,
          currency, exchange_rate_used, subtotal_display_amount, shipping_display_amount,
          subtotal_usd, shipping_usd, total_usd, total_display_amount,
          status, payment_status, payment_provider, amount_paid_base, idempotency_key,
          device_type, device_platform, browser_language,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, 0, ?, ?, ?, ?, ?, ?)`,
      ).run(
        orderId,
        orderNumber,
        customerName,
        customerEmail,
        customerPhone,
        country,
        stateRegion,
        deliveryAddress,
        deliveryMethod,
        orderNotes,
        baseCurrency,
        baseSubtotal,
        baseShipping,
        baseTotal,
        displayCurrency,
        exchangeRateUsed,
        displaySubtotal,
        shippingDisplay,
        subtotalUsd,
        shippingUsd,
        totalUsd,
        totalDisplayAmount,
        initialPaymentStatus,
        initialPaymentProvider,
        idempotencyKey,
        deviceType,
        devicePlatform,
        browserLanguage,
        now,
        now,
      );

      const insertItem = db.prepare(
        `INSERT INTO order_items (
          id, order_id, product_id, variant_id, product_name,
          storage, color, condition, quantity,
          base_currency, base_unit_price, base_line_total,
          display_currency, display_unit_price, display_line_total,
          unit_price_usd, line_total_usd
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );

      for (const line of validatedLines) {
        insertItem.run(
          crypto.randomUUID(),
          orderId,
          line.productId,
          line.variantId,
          line.productName,
          line.storage,
          line.color,
          line.condition,
          line.quantity,
          baseCurrency,
          line.baseUnitPrice,
          line.baseLineTotal,
          displayCurrency,
          line.displayUnitPrice,
          line.displayLineTotal,
          line.unitPriceUsd,
          line.lineTotalUsd,
        );
      }

      db.prepare(
        `INSERT INTO order_status_history (
          id, order_id, previous_status, new_status, note, changed_by, created_at
        ) VALUES (?, ?, NULL, 'pending', ?, 'system', ?)`,
      ).run(
        crypto.randomUUID(),
        orderId,
        `Order submitted via guest checkout (${displayCurrency} display; ${baseCurrency} base). Pending administrator review; payment instructions will be provided once the payment system is configured.`,
        now,
      );

      const orderRow = db
        .prepare(`SELECT * FROM orders WHERE id = ? LIMIT 1`)
        .get(orderId) as Record<string, unknown>;
      return { order: hydrateOrder(orderRow), duplicate: false };
    });

    res.status(txResult.duplicate ? 200 : 201).json(txResult);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to submit order.';
    if (msg.startsWith('UNAVAILABLE:') || msg.startsWith('STOCK:') || msg.startsWith('PRICE:')) {
      res.status(400).json({ error: msg.split(':').slice(1).join(':') });
      return;
    }
    res.status(500).json({ error: 'Unable to submit order right now. Please try again.' });
  }
});

// Secure guest order tracking (requires orderNumber + email or phone verification)
app.post('/api/orders/track', (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const ip = getClientIp(req);
  const limit = checkRateLimit(`order:track:${ip}`, 30, 10 * 60 * 1000);
  if (!limit.allowed) {
    res.status(429).json({
      error: `Too many tracking attempts. Please wait ${limit.retryAfterSeconds} seconds.`,
    });
    return;
  }

  const orderNumber = cleanText(req.body?.orderNumber, 40).toUpperCase();
  const verification = cleanText(req.body?.verification, 160).toLowerCase();

  if (!orderNumber || !verification) {
    res.status(400).json({
      error:
        'Please enter both your order number and the email address or phone number used at checkout.',
    });
    return;
  }

  const row = db
    .prepare(`SELECT * FROM orders WHERE UPPER(order_number) = ? LIMIT 1`)
    .get(orderNumber) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'No matching order was found with those details.' });
    return;
  }

  const emailMatch = String(row.customer_email).trim().toLowerCase() === verification;
  const normalizePhone = (v: string) => v.replace(/[\s\-()+]/g, '');
  const phoneMatch =
    normalizePhone(String(row.customer_phone)) === normalizePhone(verification) &&
    normalizePhone(verification).length >= 6;

  if (!emailMatch && !phoneMatch) {
    res.status(404).json({ error: 'No matching order was found with those details.' });
    return;
  }

  const hydrated = hydrateOrder(row);
  // Sanitize internal metadata and admin email before returning to guest tracking view
  const sanitized = {
    ...hydrated,
    deviceType: undefined,
    devicePlatform: undefined,
    browserLanguage: undefined,
    history: hydrated.history.map((h) => ({
      ...h,
      changedBy: h.changedBy === 'system' ? 'system' : 'YOUR iPHONE CHOICE Team',
    })),
  };

  res.json({ order: sanitized });
});

app.post('/api/contact', (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const limit = checkRateLimit(`contact:${ip}`, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    res.status(429).json({
      error: `Too many messages sent. Please wait ${limit.retryAfterSeconds} seconds.`,
    });
    return;
  }

  const name = cleanText(req.body?.name, 100);
  const email = cleanText(req.body?.email, 160).toLowerCase();
  const phone = cleanText(req.body?.phone, 40);
  const subject = cleanText(req.body?.subject, 140);
  const orderNumber = cleanText(req.body?.orderNumber, 40).toUpperCase();
  const message = cleanText(req.body?.message, 1500);
  const uaFallback = detectDeviceFromUserAgent(req.headers['user-agent']);
  const devicePlatform = cleanText(req.body?.devicePlatform, 120) || uaFallback.devicePlatform;
  const country = cleanText(req.body?.country, 80);

  if (name.length < 2 || !isValidEmail(email) || subject.length < 3 || message.length < 8) {
    res.status(400).json({
      error: 'Please fill in your name, a valid email address, subject, and message.',
    });
    return;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO contact_inquiries (id, name, email, phone, subject, order_number, message, device_platform, country, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?)`,
  ).run(id, name, email, phone, subject, orderNumber, message, devicePlatform, country, now);

  res.status(201).json({ ok: true, id, devicePlatform });
});

// ================= SINGLE ADMIN LOGIN SYSTEM =================

app.use('/api/admin', (_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

app.get('/api/admin/auth/status', (_req: Request, res: Response) => {
  const admin = getAdminAccount();
  const designatedEmail = getDesignatedAdminEmail();
  res.json({
    claimed: isAdminClaimed(),
    envPasscodeConfigured: Boolean(process.env.ADMIN_PASSCODE?.trim()),
    adminEmailConfigured: admin ? admin.email : designatedEmail,
    designatedAdminEmail: designatedEmail,
  });
});

app.post('/api/admin/auth/claim', (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const limit = checkRateLimit(`admin:claim:${ip}`, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    res.status(429).json({
      error: `Too many setup attempts. Please wait ${limit.retryAfterSeconds} seconds.`,
    });
    return;
  }

  if (isAdminClaimed()) {
    res.status(403).json({
      error: 'Administrator credentials have already been claimed or configured on the server.',
    });
    return;
  }

  const email = cleanText(req.body?.email, 160).toLowerCase();
  const fullName = cleanText(req.body?.fullName, 100) || 'Store Administrator';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword =
    typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
  const designatedEmail = getDesignatedAdminEmail();

  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please provide a valid administrator email address.' });
    return;
  }
  if (email !== designatedEmail) {
    res.status(403).json({
      error: `Administrator setup is restricted to the designated store email (${designatedEmail}).`,
    });
    return;
  }
  if (password.trim().length < 10 || password.length > 128) {
    res.status(400).json({
      error: 'Administrator password must be 10–128 non-whitespace characters.',
    });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  const now = new Date().toISOString();
  const adminId = crypto.randomUUID();
  const passwordHash = hashPassword(password);

  try {
    runInTransaction(() => {
      const existing = db
        .prepare(`SELECT id FROM admin_accounts WHERE password_hash IS NOT NULL LIMIT 1`)
        .get();
      if (existing) {
        throw new Error('ALREADY_CLAIMED');
      }
      db.prepare(`DELETE FROM admin_accounts`).run();
      db.prepare(
        `INSERT INTO admin_accounts (id, email, full_name, password_hash, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(adminId, email, fullName, passwordHash, now, now);
    });
  } catch {
    res.status(403).json({ error: 'Administrator credentials have already been claimed.' });
    return;
  }

  const session = createAdminSession(
    adminId,
    ip,
    String(req.headers['user-agent'] || 'Web Browser'),
  );

  res.status(201).json({
    token: session.token,
    admin: { id: adminId, email, fullName },
  });
});

app.post('/api/admin/auth/login', (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const limit = checkRateLimit(`admin:login:${ip}`, 15, 15 * 60 * 1000);
  if (!limit.allowed) {
    res.status(429).json({
      error: `Too many login attempts. Please wait ${limit.retryAfterSeconds} seconds.`,
    });
    return;
  }

  const email = cleanText(req.body?.email, 160).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!isValidEmail(email) || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  const designatedEmail = getDesignatedAdminEmail();
  let admin = getAdminAccount();

  if (envPasscode) {
    const allowedEmail = designatedEmail || admin?.email || '';
    if (allowedEmail && email !== allowedEmail) {
      res.status(401).json({ error: 'Invalid administrator credentials.' });
      return;
    }
    const a = Buffer.from(password);
    const b = Buffer.from(envPasscode);
    const matches = a.length === b.length && crypto.timingSafeEqual(a, b);
    if (!matches) {
      res.status(401).json({ error: 'Invalid administrator credentials.' });
      return;
    }
    if (!admin) {
      const now = new Date().toISOString();
      const newId = crypto.randomUUID();
      db.prepare(
        `INSERT INTO admin_accounts (id, email, full_name, password_hash, created_at, updated_at)
         VALUES (?, ?, 'Store Administrator', NULL, ?, ?)`,
      ).run(newId, email, now, now);
      admin = { id: newId, email, fullName: 'Store Administrator', passwordHash: null };
    }
  } else {
    if (!admin || !admin.passwordHash) {
      res.status(401).json({
        error: 'Administrator password has not been set yet. Create your password below to sign in.',
      });
      return;
    }
    if (admin.email.toLowerCase() !== email || !verifyPassword(password, admin.passwordHash)) {
      res.status(401).json({ error: 'Invalid administrator credentials.' });
      return;
    }
  }

  const session = createAdminSession(
    admin.id,
    ip,
    String(req.headers['user-agent'] || 'Web Browser'),
  );
  logAdminAction(admin.email, 'admin_login_password', 'admin', admin.id, `IP ${ip}`);

  res.json({
    token: session.token,
    admin: {
      id: admin.id,
      email: admin.email,
      fullName: admin.fullName,
    },
  });
});

// Administrator-only Google Sign-In backed by cryptographic Firebase ID token verification
app.post('/api/admin/auth/google', async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const limit = checkRateLimit(`admin:google:${ip}`, 20, 15 * 60 * 1000);
  if (!limit.allowed) {
    res.status(429).json({
      error: `Too many sign-in attempts. Please wait ${limit.retryAfterSeconds} seconds.`,
    });
    return;
  }

  const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
  if (!idToken) {
    res.status(400).json({ error: 'Google ID token is required.' });
    return;
  }

  const projectId = getFirebaseProjectId();
  if (!projectId) {
    res.status(500).json({ error: 'Google sign-in verification is not configured on the server.' });
    return;
  }

  let verified;
  try {
    verified = await verifyFirebaseGoogleIdToken(idToken, projectId);
  } catch (err) {
    res.status(401).json({
      error: err instanceof Error ? err.message : 'Unable to verify Google Sign-In token.',
    });
    return;
  }

  const designatedEmail = getDesignatedAdminEmail();
  if (verified.email.toLowerCase() !== designatedEmail) {
    logAdminAction(
      verified.email,
      'admin_login_google_denied',
      'admin',
      '',
      `Unauthorized Google account rejected (IP ${ip})`,
    );
    res.status(403).json({
      error: `Access denied. Only the designated administrator account (${designatedEmail}) is authorized to access the admin dashboard.`,
    });
    return;
  }

  let admin = getAdminAccount();
  if (!admin) {
    const now = new Date().toISOString();
    const newId = crypto.randomUUID();
    db.prepare(
      `INSERT INTO admin_accounts (id, email, full_name, password_hash, created_at, updated_at)
       VALUES (?, ?, ?, NULL, ?, ?)`,
    ).run(newId, designatedEmail, verified.name || 'Store Administrator', now, now);
    admin = {
      id: newId,
      email: designatedEmail,
      fullName: verified.name || 'Store Administrator',
      passwordHash: null,
    };
  }

  const session = createAdminSession(
    admin.id,
    ip,
    String(req.headers['user-agent'] || 'Web Browser'),
  );
  logAdminAction(admin.email, 'admin_login_google', 'admin', admin.id, `IP ${ip}`);

  res.json({
    token: session.token,
    admin: {
      id: admin.id,
      email: admin.email,
      fullName: admin.fullName,
    },
  });
});

app.get('/api/admin/auth/me', requireAdmin, (req: AuthedAdminRequest, res: Response) => {
  res.json({ admin: req.admin });
});

app.post('/api/admin/auth/change-password', requireAdmin, (req: AuthedAdminRequest, res: Response) => {
  if (process.env.ADMIN_PASSCODE?.trim()) {
    res.status(400).json({
      error: 'ADMIN_PASSCODE environment override is active. Update ADMIN_PASSCODE in environment secrets.',
    });
    return;
  }
  const currentPassword =
    typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  const confirmPassword =
    typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

  const admin = getAdminAccount();
  if (!admin || !admin.passwordHash || admin.id !== req.admin?.id) {
    res.status(404).json({ error: 'Administrator account not found.' });
    return;
  }
  if (!verifyPassword(currentPassword, admin.passwordHash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }
  if (newPassword.trim().length < 10 || newPassword.length > 128) {
    res.status(400).json({
      error: 'New password must be 10–128 non-whitespace characters.',
    });
    return;
  }
  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: 'New passwords do not match.' });
    return;
  }

  updateAdminPassword(admin.id, newPassword);
  if (req.bearerToken) {
    db.prepare(`DELETE FROM admin_sessions WHERE admin_id = ? AND token_hash != ?`).run(
      admin.id,
      sha256Hex(req.bearerToken),
    );
  }
  logAdminAction(req.admin!.email, 'admin_password_changed', 'admin', admin.id, 'Other sessions revoked');
  res.json({ ok: true });
});

app.post('/api/admin/auth/logout', requireAdmin, (req: AuthedAdminRequest, res: Response) => {
  if (req.bearerToken) {
    db.prepare(`DELETE FROM admin_sessions WHERE token_hash = ?`).run(
      sha256Hex(req.bearerToken),
    );
  }
  logAdminAction(req.admin!.email, 'admin_logout', 'admin', req.admin!.id, '');
  res.json({ ok: true });
});

// ================= PROTECTED ADMIN API ROUTES =================

app.get('/api/admin/dashboard', requireAdmin, async (_req: AuthedAdminRequest, res: Response) => {
  const settings = await resolveSiteSettings(false);
  res.json({
    stats: getAdminStats(),
    settings,
    inquiries: listContactInquiries(),
    auditLogs: listAdminAuditLogs(40),
  });
});

app.get('/api/admin/audit-logs', requireAdmin, (req: AuthedAdminRequest, res: Response) => {
  const limit = Number(req.query.limit) || 100;
  res.json({ auditLogs: listAdminAuditLogs(limit) });
});

app.get('/api/admin/orders', requireAdmin, (req: AuthedAdminRequest, res: Response) => {
  const statusFilter = cleanText(req.query.status, 30);
  const search = cleanText(req.query.search, 120).toLowerCase();

  const rows = db
    .prepare(`SELECT * FROM orders ORDER BY created_at DESC LIMIT 300`)
    .all() as Array<Record<string, unknown>>;

  let orders = rows.map(hydrateOrder);
  if (statusFilter && statusFilter !== 'all') {
    orders = orders.filter((o) => o.status === statusFilter);
  }
  if (search) {
    orders = orders.filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(search) ||
        o.customerName.toLowerCase().includes(search) ||
        o.customerEmail.toLowerCase().includes(search) ||
        o.customerPhone.toLowerCase().includes(search) ||
        o.country.toLowerCase().includes(search),
    );
  }

  res.json({ orders });
});

app.patch(
  '/api/admin/orders/:orderId/status',
  requireAdmin,
  async (req: AuthedAdminRequest, res: Response) => {
    const orderId = cleanText(req.params.orderId, 80);
    const nextStatus = cleanText(req.body?.status, 30) as OrderStatus;
    const note =
      cleanText(req.body?.note, 400) ||
      `Order status updated to ${ORDER_STATUS_LABELS[nextStatus] || nextStatus} by administrator.`;

    if (!VALID_ORDER_STATUSES.has(nextStatus)) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }

    try {
      const updated = runInTransaction(() => {
        const existing = db
          .prepare(`SELECT * FROM orders WHERE id = ? LIMIT 1`)
          .get(orderId) as Record<string, unknown> | undefined;

        if (!existing) {
          throw new Error('NOT_FOUND');
        }

        const prevStatus = String(existing.status) as OrderStatus;
        if (prevStatus === nextStatus) {
          throw new Error(`NOOP:Order is already marked as ${ORDER_STATUS_LABELS[prevStatus]}.`);
        }
        if (!isValidStatusTransition(prevStatus, nextStatus)) {
          const allowed = ORDER_STATUS_TRANSITIONS[prevStatus] || [];
          const allowedText =
            allowed.length > 0
              ? allowed.map((s) => ORDER_STATUS_LABELS[s]).join(', ')
              : 'none (final state)';
          throw new Error(
            `INVALID_TRANSITION:Cannot change status from ${ORDER_STATUS_LABELS[prevStatus]} to ${ORDER_STATUS_LABELS[nextStatus]}. Allowed next states: ${allowedText}.`,
          );
        }

        const now = new Date().toISOString();

        // Restore stock atomically ONLY if moving from non-rejected -> rejected
        if (prevStatus !== 'rejected' && nextStatus === 'rejected') {
          const items = db
            .prepare(`SELECT variant_id, quantity FROM order_items WHERE order_id = ?`)
            .all(orderId) as Array<{ variant_id: string; quantity: number }>;
          for (const item of items) {
            db.prepare(
              `UPDATE product_variants SET stock_qty = stock_qty + ?, is_available = 1 WHERE id = ?`,
            ).run(Number(item.quantity), String(item.variant_id));
          }
        }

        // Never mark payment_status as 'paid' here — payment verification requires a real gateway
        db.prepare(`UPDATE orders SET status = ?, updated_at = ? WHERE id = ?`).run(
          nextStatus,
          now,
          orderId,
        );

        db.prepare(
          `INSERT INTO order_status_history (
            id, order_id, previous_status, new_status, note, changed_by, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          crypto.randomUUID(),
          orderId,
          prevStatus,
          nextStatus,
          note,
          req.admin!.email,
          now,
        );

        const refreshed = db
          .prepare(`SELECT * FROM orders WHERE id = ? LIMIT 1`)
          .get(orderId) as Record<string, unknown>;
        return { prevStatus, order: hydrateOrder(refreshed) };
      });

      logAdminAction(
        req.admin!.email,
        'order_status_updated',
        'order',
        updated.order.orderNumber,
        `${updated.prevStatus} -> ${nextStatus}: ${note}`,
      );

      const notification = await sendOrderStatusEmail(updated.order, note);
      res.json({ order: updated.order, notification });
    } catch (err) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (
        err instanceof Error &&
        (err.message.startsWith('INVALID_TRANSITION:') || err.message.startsWith('NOOP:'))
      ) {
        res.status(400).json({ error: err.message.split(':').slice(1).join(':') });
        return;
      }
      res.status(500).json({ error: 'Failed to update order status.' });
    }
  },
);

app.get('/api/admin/products', requireAdmin, (_req: AuthedAdminRequest, res: Response) => {
  res.json({ products: listProducts(true) });
});

app.post('/api/admin/products', requireAdmin, async (req: AuthedAdminRequest, res: Response) => {
  const name = cleanText(req.body?.name, 120);
  const series = cleanText(req.body?.series, 80);
  const releaseYear = Math.floor(Number(req.body?.releaseYear));
  const chip = cleanText(req.body?.chip, 80);
  const displaySize = cleanText(req.body?.displaySize, 120);
  const cameraSummary = cleanText(req.body?.cameraSummary, 200);
  const description = cleanText(req.body?.description, 800);
  const imageUrl = cleanText(req.body?.imageUrl, 500) || null;
  const hardwareProfile = (cleanText(req.body?.hardwareProfile, 30) ||
    '18-pro') as HardwareProfile;
  const isFeatured = Boolean(req.body?.isFeatured);
  const isActive = req.body?.isActive !== false;
  const sortOrder = Number.isFinite(Number(req.body?.sortOrder))
    ? Math.floor(Number(req.body.sortOrder))
    : 1;

  if (!name || !series || !chip || !displaySize) {
    res.status(400).json({ error: 'Model name, series, chip, and display size are required.' });
    return;
  }
  if (!name.toLowerCase().includes('iphone')) {
    res.status(400).json({ error: 'YOUR iPHONE CHOICE exclusively lists Apple iPhone models.' });
    return;
  }
  if (!Number.isFinite(releaseYear) || releaseYear < 2018 || releaseYear > 2035) {
    res.status(400).json({ error: 'Please enter a valid release year.' });
    return;
  }
  if (imageUrl && !isSafeImageUrl(imageUrl)) {
    res.status(400).json({ error: 'Invalid product image URL.' });
    return;
  }
  if (!VALID_PROFILES.has(hardwareProfile)) {
    res.status(400).json({ error: 'Invalid hardware visual profile.' });
    return;
  }

  const settings = await resolveSiteSettings(false);
  const baseCurrency = settings.baseCurrency || 'NGN';

  const slugBase = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const slug = `${slugBase}-${crypto.randomBytes(2).toString('hex')}`;
  const productId = crypto.randomUUID();
  const now = new Date().toISOString();

  const initialStorage = cleanText(req.body?.initialStorage, 30) || '256GB';
  const initialColor = cleanText(req.body?.initialColor, 50) || 'Silver';
  const initialColorHex = cleanText(req.body?.initialColorHex, 20) || '#D8DADF';
  const initialCondition = (cleanText(req.body?.initialCondition, 50) ||
    'Brand New (Sealed)') as DeviceCondition;
  const rawPrice =
    req.body?.initialBasePrice != null
      ? Number(req.body.initialBasePrice)
      : Number(req.body?.initialPriceUsd) || 1200000;
  const initialBasePrice = Math.max(0, rawPrice);
  const initialPriceUsd = convertAmount(
    initialBasePrice,
    baseCurrency,
    'USD',
    settings.exchangeRates,
  );
  const initialStockQty = Math.max(0, Math.floor(Number(req.body?.initialStockQty ?? 5)));

  if (!VALID_CONDITIONS.has(initialCondition)) {
    res.status(400).json({ error: 'Invalid device condition.' });
    return;
  }

  runInTransaction(() => {
    db.prepare(
      `INSERT INTO products (
        id, slug, name, series, release_year, chip, display_size, camera_summary,
        description, image_url, hardware_profile, is_featured, is_active, sort_order,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      productId,
      slug,
      name,
      series,
      releaseYear,
      chip,
      displaySize,
      cameraSummary || 'Apple Camera System',
      description || `${name} with ${chip} and ${displaySize}.`,
      imageUrl,
      hardwareProfile,
      isFeatured ? 1 : 0,
      isActive ? 1 : 0,
      sortOrder,
      now,
      now,
    );

    const sku = `${slugBase}-${initialStorage}-${crypto.randomBytes(2).toString('hex')}`.toUpperCase();
    db.prepare(
      `INSERT INTO product_variants (
        id, product_id, storage, color, color_hex, condition,
        base_price, base_currency, price_usd, price_ngn_override, price_idr_override,
        stock_qty, is_available, sku
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?)`,
    ).run(
      crypto.randomUUID(),
      productId,
      initialStorage,
      initialColor,
      initialColorHex,
      initialCondition,
      initialBasePrice,
      baseCurrency,
      initialPriceUsd,
      initialStockQty,
      initialStockQty > 0 ? 1 : 0,
      sku,
    );

    if (imageUrl) {
      db.prepare(
        `INSERT INTO product_images (
          id, product_id, color, view_type, label, url, source_url, attribution, sort_order
        ) VALUES (?, ?, ?, 'finish', ?, ?, NULL, 'Administrator Upload', 1)`,
      ).run(crypto.randomUUID(), productId, initialColor, `${initialColor} — Primary View`, imageUrl);
    }
  });

  const created = getProductBySlugOrId(productId, true);
  logAdminAction(req.admin!.email, 'product_created', 'product', productId, name);
  res.status(201).json({ product: created });
});

app.put(
  '/api/admin/products/:productId',
  requireAdmin,
  (req: AuthedAdminRequest, res: Response) => {
    const productId = cleanText(req.params.productId, 80);
    const existing = getProductBySlugOrId(productId, true);
    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const name = cleanText(req.body?.name, 120) || existing.name;
    const series = cleanText(req.body?.series, 80) || existing.series;
    const releaseYear =
      req.body?.releaseYear !== undefined
        ? Math.floor(Number(req.body.releaseYear))
        : existing.releaseYear;
    const chip = cleanText(req.body?.chip, 80) || existing.chip;
    const displaySize = cleanText(req.body?.displaySize, 120) || existing.displaySize;
    const cameraSummary = cleanText(req.body?.cameraSummary, 200) || existing.cameraSummary;
    const description = cleanText(req.body?.description, 800) || existing.description;
    const hardwareProfile = (cleanText(req.body?.hardwareProfile, 30) ||
      existing.hardwareProfile) as HardwareProfile;
    const sortOrder =
      req.body?.sortOrder !== undefined && Number.isFinite(Number(req.body.sortOrder))
        ? Math.floor(Number(req.body.sortOrder))
        : existing.sortOrder;
    const imageUrl =
      req.body?.imageUrl === null
        ? null
        : cleanText(req.body?.imageUrl, 500) || existing.imageUrl;
    const isFeatured =
      typeof req.body?.isFeatured === 'boolean' ? req.body.isFeatured : existing.isFeatured;
    const isActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : existing.isActive;

    if (!name.toLowerCase().includes('iphone')) {
      res.status(400).json({ error: 'Product name must be an Apple iPhone model.' });
      return;
    }
    if (!Number.isFinite(releaseYear) || releaseYear < 2018 || releaseYear > 2035) {
      res.status(400).json({ error: 'Please enter a valid release year (2018–2035).' });
      return;
    }
    if (!VALID_PROFILES.has(hardwareProfile)) {
      res.status(400).json({ error: 'Invalid hardware visual profile.' });
      return;
    }
    if (imageUrl && !isSafeImageUrl(imageUrl)) {
      res.status(400).json({ error: 'Invalid product image URL.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE products
       SET name = ?, series = ?, release_year = ?, chip = ?, display_size = ?, camera_summary = ?,
           description = ?, hardware_profile = ?, sort_order = ?, image_url = ?, is_featured = ?, is_active = ?, updated_at = ?
       WHERE id = ?`,
    ).run(
      name,
      series,
      releaseYear,
      chip,
      displaySize,
      cameraSummary,
      description,
      hardwareProfile,
      sortOrder,
      imageUrl,
      isFeatured ? 1 : 0,
      isActive ? 1 : 0,
      now,
      productId,
    );

    logAdminAction(
      req.admin!.email,
      isActive !== existing.isActive ? (isActive ? 'product_restored' : 'product_archived') : 'product_updated',
      'product',
      productId,
      name,
    );

    res.json({ product: getProductBySlugOrId(productId, true) });
  },
);

app.delete(
  '/api/admin/products/:productId',
  requireAdmin,
  (req: AuthedAdminRequest, res: Response) => {
    const productId = cleanText(req.params.productId, 80);
    const existing = getProductBySlugOrId(productId, true);
    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    db.prepare(`DELETE FROM products WHERE id = ?`).run(productId);
    logAdminAction(req.admin!.email, 'product_deleted', 'product', productId, existing.name);
    res.json({ ok: true });
  },
);

app.post(
  '/api/admin/products/:productId/variants',
  requireAdmin,
  async (req: AuthedAdminRequest, res: Response) => {
    const productId = cleanText(req.params.productId, 80);
    const product = getProductBySlugOrId(productId, true);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const settings = await resolveSiteSettings(false);
    const baseCurrency = settings.baseCurrency || 'NGN';

    const storage = cleanText(req.body?.storage, 30);
    const color = cleanText(req.body?.color, 50);
    const colorHex = cleanText(req.body?.colorHex, 20) || '#D8DADF';
    const condition = cleanText(req.body?.condition, 50) as DeviceCondition;
    const basePrice = Number(
      req.body?.basePrice != null ? req.body.basePrice : req.body?.priceUsd,
    );
    const priceNgnOverride =
      req.body?.priceNgnOverride != null && req.body.priceNgnOverride !== ''
        ? Number(req.body.priceNgnOverride)
        : null;
    const priceIdrOverride =
      req.body?.priceIdrOverride != null && req.body.priceIdrOverride !== ''
        ? Number(req.body.priceIdrOverride)
        : null;
    const stockQty = Math.max(0, Math.floor(Number(req.body?.stockQty ?? 0)));
    const isAvailable = req.body?.isAvailable !== false && stockQty > 0;

    if (!storage || !color || !VALID_CONDITIONS.has(condition)) {
      res.status(400).json({ error: 'Valid storage, color, and condition are required.' });
      return;
    }
    if (!Number.isFinite(basePrice) || basePrice < 0) {
      res.status(400).json({ error: `Valid ${baseCurrency} store price is required.` });
      return;
    }

    const priceUsd = convertAmount(basePrice, baseCurrency, 'USD', settings.exchangeRates);
    const variantId = crypto.randomUUID();
    const sku = `${product.slug}-${storage}-${color}-${variantId.slice(0, 4)}`
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '-');

    db.prepare(
      `INSERT INTO product_variants (
        id, product_id, storage, color, color_hex, condition,
        base_price, base_currency, price_usd, price_ngn_override, price_idr_override,
        stock_qty, is_available, sku
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      variantId,
      productId,
      storage,
      color,
      colorHex,
      condition,
      basePrice,
      baseCurrency,
      priceUsd,
      priceNgnOverride,
      priceIdrOverride,
      stockQty,
      isAvailable ? 1 : 0,
      sku,
    );

    logAdminAction(req.admin!.email, 'variant_created', 'variant', variantId, `${product.name} ${storage} ${color}`);
    res.status(201).json({ product: getProductBySlugOrId(productId, true) });
  },
);

app.put(
  '/api/admin/variants/:variantId',
  requireAdmin,
  async (req: AuthedAdminRequest, res: Response) => {
    const variantId = cleanText(req.params.variantId, 80);
    const existing = db
      .prepare(`SELECT * FROM product_variants WHERE id = ? LIMIT 1`)
      .get(variantId) as Record<string, unknown> | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Variant not found.' });
      return;
    }

    const settings = await resolveSiteSettings(false);
    const baseCurrency = settings.baseCurrency || 'NGN';

    const storage =
      req.body?.storage !== undefined ? cleanText(req.body.storage, 30) : String(existing.storage);
    const color =
      req.body?.color !== undefined ? cleanText(req.body.color, 50) : String(existing.color);
    const colorHex =
      req.body?.colorHex !== undefined ? cleanText(req.body.colorHex, 20) : String(existing.color_hex);
    const condition = (
      req.body?.condition !== undefined
        ? cleanText(req.body.condition, 50)
        : String(existing.condition)
    ) as DeviceCondition;

    if (!storage || !color || !VALID_CONDITIONS.has(condition)) {
      res.status(400).json({ error: 'Valid storage, color, and condition are required.' });
      return;
    }

    let basePrice = Number(existing.base_price ?? existing.price_usd);
    if (req.body?.basePrice !== undefined) {
      const parsed = Number(req.body.basePrice);
      if (!Number.isFinite(parsed) || parsed < 0) {
        res.status(400).json({ error: `Base price must be a non-negative number (${baseCurrency}).` });
        return;
      }
      basePrice = parsed;
    } else if (req.body?.priceUsd !== undefined) {
      const parsedUsd = Number(req.body.priceUsd);
      if (!Number.isFinite(parsedUsd) || parsedUsd < 0) {
        res.status(400).json({ error: 'USD price must be a non-negative number.' });
        return;
      }
      basePrice = convertAmount(parsedUsd, 'USD', baseCurrency, settings.exchangeRates);
    }

    const priceUsd = convertAmount(basePrice, baseCurrency, 'USD', settings.exchangeRates);

    let priceNgnOverride =
      existing.price_ngn_override != null ? Number(existing.price_ngn_override) : null;
    if (req.body?.priceNgnOverride === '' || req.body?.priceNgnOverride === null) {
      priceNgnOverride = null;
    } else if (req.body?.priceNgnOverride !== undefined) {
      const parsed = Number(req.body.priceNgnOverride);
      if (!Number.isFinite(parsed) || parsed < 0) {
        res.status(400).json({ error: 'NGN override must be a non-negative number or blank.' });
        return;
      }
      priceNgnOverride = parsed;
    }

    let priceIdrOverride =
      existing.price_idr_override != null ? Number(existing.price_idr_override) : null;
    if (req.body?.priceIdrOverride === '' || req.body?.priceIdrOverride === null) {
      priceIdrOverride = null;
    } else if (req.body?.priceIdrOverride !== undefined) {
      const parsed = Number(req.body.priceIdrOverride);
      if (!Number.isFinite(parsed) || parsed < 0) {
        res.status(400).json({ error: 'IDR override must be a non-negative number or blank.' });
        return;
      }
      priceIdrOverride = parsed;
    }

    let stockQty = Number(existing.stock_qty);
    if (req.body?.stockQty !== undefined) {
      const parsedQty = Number(req.body.stockQty);
      if (!Number.isFinite(parsedQty) || parsedQty < 0) {
        res.status(400).json({ error: 'Stock quantity must be zero or a positive integer.' });
        return;
      }
      stockQty = Math.floor(parsedQty);
    }

    let isAvailable =
      typeof req.body?.isAvailable === 'boolean'
        ? req.body.isAvailable
        : Number(existing.is_available) === 1;
    if (stockQty === 0) {
      isAvailable = false;
    }

    db.prepare(
      `UPDATE product_variants
       SET storage = ?, color = ?, color_hex = ?, condition = ?,
           base_price = ?, base_currency = ?, price_usd = ?,
           price_ngn_override = ?, price_idr_override = ?,
           stock_qty = ?, is_available = ?
       WHERE id = ?`,
    ).run(
      storage,
      color,
      colorHex || '#D8DADF',
      condition,
      basePrice,
      baseCurrency,
      priceUsd,
      priceNgnOverride,
      priceIdrOverride,
      stockQty,
      isAvailable ? 1 : 0,
      variantId,
    );

    logAdminAction(
      req.admin!.email,
      'variant_updated',
      'variant',
      variantId,
      `${storage} ${color}: ${basePrice} ${baseCurrency}, stock=${stockQty}, available=${isAvailable}`,
    );

    res.json({ product: getProductBySlugOrId(String(existing.product_id), true) });
  },
);

app.delete(
  '/api/admin/variants/:variantId',
  requireAdmin,
  (req: AuthedAdminRequest, res: Response) => {
    const variantId = cleanText(req.params.variantId, 80);
    const existing = db
      .prepare(`SELECT product_id, storage, color FROM product_variants WHERE id = ? LIMIT 1`)
      .get(variantId) as { product_id: string; storage: string; color: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Variant not found.' });
      return;
    }
    db.prepare(`DELETE FROM product_variants WHERE id = ?`).run(variantId);
    logAdminAction(
      req.admin!.email,
      'variant_deleted',
      'variant',
      variantId,
      `${existing.storage} ${existing.color}`,
    );
    res.json({ product: getProductBySlugOrId(String(existing.product_id), true) });
  },
);

app.post('/api/admin/upload-image', requireAdmin, (req: AuthedAdminRequest, res: Response) => {
  const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    res.status(400).json({ error: 'Please upload a valid PNG, JPG, or WebP image.' });
    return;
  }

  const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 3 * 1024 * 1024) {
    res.status(400).json({ error: 'Image file size must be under 3MB.' });
    return;
  }

  const filename = `iphone-${crypto.randomUUID()}.${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ error: 'Invalid upload destination.' });
    return;
  }

  fs.writeFileSync(targetPath, buffer);
  res.status(201).json({ imageUrl: `/uploads/${filename}` });
});

app.post(
  '/api/admin/products/:productId/images',
  requireAdmin,
  (req: AuthedAdminRequest, res: Response) => {
    const productId = cleanText(req.params.productId, 80);
    const product = getProductBySlugOrId(productId, true);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const url = cleanText(req.body?.url, 600);
    const label = cleanText(req.body?.label, 100) || 'Product Angle';
    const viewType = cleanText(req.body?.viewType, 40) || 'press';
    const color = cleanText(req.body?.color, 50) || null;
    const attribution = cleanText(req.body?.attribution, 80) || 'Administrator Upload';

    if (!url || !isSafeImageUrl(url)) {
      res.status(400).json({ error: 'Valid image URL is required.' });
      return;
    }

    const maxOrder = db
      .prepare(`SELECT COALESCE(MAX(sort_order), 0) AS m FROM product_images WHERE product_id = ?`)
      .get(productId) as { m: number };

    db.prepare(
      `INSERT INTO product_images (
        id, product_id, color, view_type, label, url, source_url, attribution, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      crypto.randomUUID(),
      productId,
      color,
      viewType,
      label,
      url,
      url.startsWith('http') ? url : null,
      attribution,
      Number(maxOrder.m || 0) + 1,
    );

    if (!product.imageUrl) {
      db.prepare(`UPDATE products SET image_url = ? WHERE id = ?`).run(url, productId);
    }

    logAdminAction(req.admin!.email, 'product_image_added', 'product', productId, label);
    res.status(201).json({ product: getProductBySlugOrId(productId, true) });
  },
);

app.post(
  '/api/admin/products/:productId/images/:imageId/primary',
  requireAdmin,
  (req: AuthedAdminRequest, res: Response) => {
    const productId = cleanText(req.params.productId, 80);
    const imageId = cleanText(req.params.imageId, 80);
    const img = db
      .prepare(`SELECT url, label FROM product_images WHERE id = ? AND product_id = ? LIMIT 1`)
      .get(imageId, productId) as { url: string; label: string } | undefined;
    if (!img) {
      res.status(404).json({ error: 'Gallery image not found for this product.' });
      return;
    }
    db.prepare(`UPDATE products SET image_url = ?, updated_at = ? WHERE id = ?`).run(
      img.url,
      new Date().toISOString(),
      productId,
    );
    logAdminAction(req.admin!.email, 'product_primary_image_set', 'product', productId, img.label);
    res.json({ product: getProductBySlugOrId(productId, true) });
  },
);

app.delete(
  '/api/admin/images/:imageId',
  requireAdmin,
  (req: AuthedAdminRequest, res: Response) => {
    const imageId = cleanText(req.params.imageId, 80);
    const existing = db
      .prepare(`SELECT product_id, url, label FROM product_images WHERE id = ? LIMIT 1`)
      .get(imageId) as { product_id: string; url: string; label: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }
    db.prepare(`DELETE FROM product_images WHERE id = ?`).run(imageId);
    const parent = db
      .prepare(`SELECT image_url FROM products WHERE id = ? LIMIT 1`)
      .get(existing.product_id) as { image_url: string | null } | undefined;
    if (parent && parent.image_url === existing.url) {
      const nextImg = db
        .prepare(`SELECT url FROM product_images WHERE product_id = ? ORDER BY sort_order ASC LIMIT 1`)
        .get(existing.product_id) as { url: string } | undefined;
      db.prepare(`UPDATE products SET image_url = ?, updated_at = ? WHERE id = ?`).run(
        nextImg ? nextImg.url : null,
        new Date().toISOString(),
        existing.product_id,
      );
    }
    logAdminAction(req.admin!.email, 'product_image_deleted', 'product', existing.product_id, existing.label);
    res.json({ product: getProductBySlugOrId(String(existing.product_id), true) });
  },
);

app.post('/api/admin/fx/refresh', requireAdmin, async (_req: AuthedAdminRequest, res: Response) => {
  const settings = await resolveSiteSettings(true);
  res.json({ settings });
});

app.put('/api/admin/settings', requireAdmin, async (req: AuthedAdminRequest, res: Response) => {
  const now = new Date().toISOString();
  const currentMap = getSettingsMap();
  const previousBase = (currentMap.baseCurrency || 'NGN').toUpperCase();
  const updates: Record<string, string> = {};

  if (typeof req.body?.baseCurrency === 'string') {
    const nextBase = cleanText(req.body.baseCurrency, 10).toUpperCase();
    if (isSupportedWorldCurrency(nextBase)) {
      updates.baseCurrency = nextBase;
    }
  }
  if (typeof req.body?.fxProvider === 'string') {
    const prov = cleanText(req.body.fxProvider, 40) as FxProviderId;
    if (VALID_FX_PROVIDERS.has(prov)) {
      updates.fxProvider = prov;
      updates.allowAutoFx = prov === 'manual' ? 'false' : 'true';
    }
  }
  if (req.body?.fxUpdateFrequencyMinutes != null) {
    const mins = Math.max(5, Math.min(1440, Math.floor(Number(req.body.fxUpdateFrequencyMinutes))));
    if (Number.isFinite(mins)) {
      updates.fxUpdateFrequencyMinutes = String(mins);
    }
  }
  if (Array.isArray(req.body?.supportedCurrencies)) {
    const valid = req.body.supportedCurrencies
      .map((c: unknown) => cleanText(c, 10).toUpperCase())
      .filter((c: string) => isSupportedWorldCurrency(c));
    if (valid.length > 0) {
      updates.supportedCurrencies = JSON.stringify(Array.from(new Set(valid)));
    } else {
      updates.supportedCurrencies = JSON.stringify(DEFAULT_SUPPORTED_CURRENCIES);
    }
  }

  if (typeof req.body?.supportEmail === 'string') {
    updates.supportEmail = cleanText(req.body.supportEmail, 160);
  }
  if (typeof req.body?.supportPhone === 'string') {
    updates.supportPhone = cleanText(req.body.supportPhone, 50);
  }
  if (typeof req.body?.businessAddress === 'string') {
    updates.businessAddress = cleanText(req.body.businessAddress, 240);
  }
  if (typeof req.body?.shippingNotice === 'string') {
    updates.shippingNotice = cleanText(req.body.shippingNotice, 400);
  }
  if (typeof req.body?.paymentNotice === 'string') {
    updates.paymentNotice = cleanText(req.body.paymentNotice, 400);
  }
  if (typeof req.body?.shippingConfigured === 'boolean') {
    updates.shippingConfigured = req.body.shippingConfigured ? 'true' : 'false';
  }
  if (Array.isArray(req.body?.enabledCountries)) {
    const valid = req.body.enabledCountries
      .map((c: unknown) => cleanText(c, 80))
      .filter((c: string) => c.length > 0);
    updates.enabledCountries = JSON.stringify(
      valid.length > 0 ? valid : Array.from(SUPPORTED_COUNTRIES),
    );
  }
  if (typeof req.body?.allowAutoFx === 'boolean') {
    updates.allowAutoFx = req.body.allowAutoFx ? 'true' : 'false';
  }
  if (req.body?.manualNgnRate != null && Number(req.body.manualNgnRate) > 0) {
    updates.manualNgnRate = String(Number(req.body.manualNgnRate));
  }
  if (req.body?.manualIdrRate != null && Number(req.body.manualIdrRate) > 0) {
    updates.manualIdrRate = String(Number(req.body.manualIdrRate));
  }
  if (typeof req.body?.paymentProvider === 'string') {
    const nextProvider = cleanText(req.body.paymentProvider, 30).toLowerCase() as PaymentProviderId;
    if (VALID_PAYMENT_PROVIDERS.has(nextProvider)) {
      updates.paymentProvider = nextProvider;
    }
  }

  runInTransaction(() => {
    const stmt = db.prepare(
      `INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    );
    for (const [k, v] of Object.entries(updates)) {
      stmt.run(k, v, now);
    }
  });

  const nextSettings = await resolveSiteSettings(false);
  if (updates.baseCurrency && updates.baseCurrency !== previousBase) {
    convertAllVariantsToNewBaseCurrency(
      previousBase,
      updates.baseCurrency,
      nextSettings.exchangeRates,
    );
  }

  logAdminAction(
    req.admin!.email,
    'settings_updated',
    'settings',
    'site_settings',
    `Keys: ${Object.keys(updates).join(', ')}`,
  );

  res.json({ settings: nextSettings, products: listProducts(true) });
});

app.patch(
  '/api/admin/inquiries/:id',
  requireAdmin,
  (req: AuthedAdminRequest, res: Response) => {
    const id = cleanText(req.params.id, 80);
    const status = req.body?.status === 'reviewed' ? 'reviewed' : 'new';
    db.prepare(`UPDATE contact_inquiries SET status = ? WHERE id = ?`).run(status, id);
    logAdminAction(req.admin!.email, 'inquiry_status_updated', 'inquiry', id, `status=${status}`);
    res.json({ ok: true });
  },
);

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`YOUR iPHONE CHOICE server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start YOUR iPHONE CHOICE server:', err);
  process.exit(1);
});
