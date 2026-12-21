# YOUR iPHONE CHOICE

Exclusive Apple iPhone e-commerce storefront featuring verified models from iPhone XR through iPhone 18 Pro Max and iPhone Duo, multi-currency display (`NGN`, `USD`, `IDR`), guest checkout, secure order tracking, and a single administrator dashboard.

## 1. Admin Account Configuration

There is **only one login system** (Administrator Portal in the footer). Customers never register or sign in.

- **Option A — First-Run Setup (Recommended for quick start):**
  Open **Admin Portal** in the website footer when `ADMIN_PASSCODE` is unset. Enter your administrator name, email, and a password (at least 10 characters). The server hashes the password with `crypto.scryptSync` and locks first-run claiming permanently.
- **Option B — Environment Override:**
  Set `ADMIN_EMAIL` and `ADMIN_PASSCODE` in your server environment variables (see `.env.example`). When `ADMIN_PASSCODE` is set, the server verifies sign-in against that environment passcode using constant-time comparison.

## 2. Database Storage

- Built on Node's native `node:sqlite` (`data/iphone_choice.db`) with WAL mode enabled.
- Automatically initializes and seeds verified iPhone models (`products`, `product_variants`), `orders`, `order_items`, `order_status_history`, `admin_accounts`, `admin_sessions`, `site_settings`, and `contact_inquiries`.
- Ensure the `data/` directory is backed by persistent storage in production so orders, uploaded photos (`data/uploads/`), and settings survive restarts.

## 3. Product Prices, Images & Exchange Rates

- Sign in to **Admin Portal → iPhone Catalogue & Pricing**.
- Expand any iPhone model to adjust USD store prices, stock quantities, and `In Stock / Out of Stock` status per storage, colour, and condition, or upload product photos (`PNG`/`JPG`/`WebP`).
- You can also add future iPhone models (such as standard iPhone 18 or iPhone 18e once officially released) directly from **Add New iPhone Model**.
- Exchange rates for **NGN** and **IDR** can either auto-sync via `open.er-api.com` or use manual rates configured under **Admin Portal → Contact, FX & Shipping**.

## 4. Contact Details & Shipping Configuration

- Go to **Admin Portal → Contact, FX & Shipping** to enter your official customer support email, telephone number, WhatsApp number, business address, regional shipping status, and selectable countries.

## 5. Build & Hosting

```bash
npm run build
npm start
```

The Express server (`server.ts`) serves both the `/api/*` backend and the compiled Vite frontend (`dist/`) on port `3000` (or `process.env.PORT`).
