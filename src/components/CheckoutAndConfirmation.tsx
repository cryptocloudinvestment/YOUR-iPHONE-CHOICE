import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, Info, Lock } from 'lucide-react';
import {
  SUPPORTED_COUNTRIES,
  type CartItem,
  type CurrencyCode,
  type OrderRecord,
  type SiteSettings,
} from '../../shared/types';
import { formatCurrency, getVariantDisplayPrice } from '../utils/currency';
import { detectClientDeviceInfo, syncOrderToFirestore } from '../firebase';

interface CheckoutViewProps {
  items: CartItem[];
  currency: CurrencyCode;
  defaultCountry: string;
  settings: SiteSettings;
  onBackToStore: () => void;
  onOrderSuccess: (order: OrderRecord) => void;
}

export const CheckoutView: React.FC<CheckoutViewProps> = ({
  items,
  currency,
  defaultCountry,
  settings,
  onBackToStore,
  onOrderSuccess,
}) => {
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [country, setCountry] = useState(defaultCountry || 'Nigeria');
  const [stateRegion, setStateRegion] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState(
    'Standard Regional Courier (Confirmed upon Order Review)',
  );
  const [orderNotes, setOrderNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const submittingRef = useRef(false);
  const cartSignature = items.map((i) => `${i.variantId}:${i.quantity}`).join('|');
  const idempotencyKeyRef = useRef<string>(
    `yic-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
  );

  useEffect(() => {
    idempotencyKeyRef.current = `yic-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }, [cartSignature]);

  const baseCurrency = settings.baseCurrency || 'NGN';
  const subtotal = items.reduce((sum, item) => {
    return sum + getVariantDisplayPrice(item, currency, settings.exchangeRates) * item.quantity;
  }, 0);
  const baseSubtotal = items.reduce((sum, item) => {
    return sum + getVariantDisplayPrice(item, baseCurrency, settings.exchangeRates) * item.quantity;
  }, 0);

  const rawCountryList =
    settings.enabledCountries.length > 0
      ? settings.enabledCountries
      : Array.from(SUPPORTED_COUNTRIES);
  const countryList =
    defaultCountry && !rawCountryList.includes(defaultCountry)
      ? [defaultCountry, ...rawCountryList]
      : rawCountryList;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setError('');
    if (items.length === 0) {
      setError('Your shopping cart is empty.');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const clientDevice = detectClientDeviceInfo();
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          customerEmail,
          customerPhone,
          country,
          stateRegion,
          deliveryAddress,
          deliveryMethod,
          orderNotes,
          currency,
          idempotencyKey: idempotencyKeyRef.current,
          deviceType: clientDevice.deviceType,
          devicePlatform: clientDevice.devicePlatform,
          browserLanguage: clientDevice.browserLanguage,
          items: items.map((i) => ({
            variantId: i.variantId,
            quantity: i.quantity,
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || 'Unable to submit your order.');
        return;
      }
      const createdOrder = data.order as OrderRecord;
      // Sync order to global Firestore so admin sees orders from any country or device
      await syncOrderToFirestore({
        ...createdOrder,
        deviceType: createdOrder.deviceType || clientDevice.deviceType,
        devicePlatform: createdOrder.devicePlatform || clientDevice.devicePlatform,
        browserLanguage: createdOrder.browserLanguage || clientDevice.browserLanguage,
      }).catch(() => {
        // Non-blocking fallback: server order already succeeded
      });
      onOrderSuccess(createdOrder);
    } catch {
      setError('Network error while submitting your order. Please try again.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (items.length === 0) {
    return (
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-zinc-950 dark:text-zinc-50">Your Shopping Cart is Empty</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Add an iPhone from our catalogue before proceeding to guest checkout.
        </p>
        <button
          type="button"
          onClick={onBackToStore}
          className="px-6 py-3 bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white text-sm font-semibold rounded-lg cursor-pointer"
        >
          Return to Catalogue
        </button>
      </section>
    );
  }

  return (
    <section className="bg-zinc-50 dark:bg-zinc-950 py-10 sm:py-14">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Continue Shopping</span>
          </button>
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Guest Checkout · No Customer Account Required
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Checkout Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-6"
          >
            <div className="space-y-1 border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <h1 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                Guest Order &amp; Delivery Details
              </h1>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                Place your order directly without creating an account. Keep your email or phone number handy to track your order status.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/70 text-sm text-red-800 dark:text-red-200"
              >
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="chk-name" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Full Name *
                </label>
                <input
                  id="chk-name"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                />
              </div>

              <div>
                <label htmlFor="chk-email" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Email Address *
                </label>
                <input
                  id="chk-email"
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                />
              </div>

              <div>
                <label htmlFor="chk-phone" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Phone Number *
                </label>
                <input
                  id="chk-phone"
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+234 / +1 / +62 ..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                />
              </div>

              <div>
                <label htmlFor="chk-country" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Country *
                </label>
                <select
                  id="chk-country"
                  required
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-950 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                >
                  {countryList.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="chk-state" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  State or Region *
                </label>
                <input
                  id="chk-state"
                  type="text"
                  required
                  value={stateRegion}
                  onChange={(e) => setStateRegion(e.target.value)}
                  placeholder="e.g. Lagos, California, Jakarta"
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="chk-address" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Delivery Address *
                </label>
                <textarea
                  id="chk-address"
                  required
                  rows={2}
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Street address, apartment or suite, city, postal code"
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="chk-delivery" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Preferred Delivery Method
                </label>
                <select
                  id="chk-delivery"
                  value={deliveryMethod}
                  onChange={(e) => setDeliveryMethod(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg bg-white dark:bg-zinc-950 focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                >
                  <option value="Standard Regional Courier (Confirmed upon Order Review)">
                    Standard Regional Courier (Confirmed upon Order Review)
                  </option>
                  <option value="Express Air Dispatch (Subject to Regional Availability)">
                    Express Air Dispatch (Subject to Regional Availability)
                  </option>
                  <option value="Showroom Pickup / Direct Collection (Where Configured)">
                    Showroom Pickup / Direct Collection (Where Configured)
                  </option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="chk-notes" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Order Notes (Optional)
                </label>
                <textarea
                  id="chk-notes"
                  rows={2}
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="Delivery timing preference or special instructions"
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:border-zinc-950 dark:focus:border-zinc-300"
                />
              </div>
            </div>

            {/* Payment, FX Estimate & Shipping Disclosures */}
            <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2 text-xs text-zinc-700 dark:text-zinc-300">
              <div className="flex items-start gap-2">
                <Lock className="w-4 h-4 text-zinc-900 dark:text-zinc-200 shrink-0 mt-0.5" />
                <p>
                  <strong>Payment Notice:</strong> {settings.paymentNotice}
                </p>
              </div>
              {currency !== baseCurrency && (
                <div className="flex items-start gap-2">
                  <Info className="w-4 h-4 text-zinc-900 dark:text-zinc-200 shrink-0 mt-0.5" />
                  <p>
                    <strong>Currency Estimate Notice:</strong> Prices displayed in {currency} are live exchange-rate estimates converted from our store base currency ({baseCurrency}). If payment is later collected in {baseCurrency}, the exact {baseCurrency} total ({formatCurrency(baseSubtotal, baseCurrency)}) and converted equivalent are both recorded on your order.
                  </p>
                </div>
              )}
              <div className="flex items-start gap-2">
                <Info className="w-4 h-4 text-zinc-900 dark:text-zinc-200 shrink-0 mt-0.5" />
                <p>
                  <strong>Delivery Notice:</strong>{' '}
                  {settings.shippingConfigured
                    ? 'Regional courier rates and timelines will be confirmed with your order approval.'
                    : settings.shippingNotice}
                </p>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 px-6 bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white text-sm font-semibold rounded-lg disabled:opacity-60 transition-colors cursor-pointer min-h-[48px]"
            >
              {submitting ? 'Submitting Order...' : `Submit Order (${formatCurrency(subtotal, currency)})`}
            </button>
          </form>

          {/* Order Summary Sidebar */}
          <aside className="lg:col-span-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-5">
            <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50 border-b border-zinc-200 dark:border-zinc-800 pb-3">
              Order Summary
            </h2>

            <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
              {items.map((item) => {
                const unitPrice = getVariantDisplayPrice(item, currency, settings.exchangeRates);
                return (
                  <div
                    key={item.variantId}
                    className="flex items-start justify-between gap-3 text-sm pb-3 border-b border-zinc-100 dark:border-zinc-800 last:border-none"
                  >
                    <div>
                      <p className="font-semibold text-zinc-950 dark:text-zinc-50">{item.productName}</p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {item.storage} · {item.color} · {item.condition}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Qty: {item.quantity}</p>
                    </div>
                    <span className="font-mono tabular-nums font-semibold text-zinc-950 dark:text-zinc-50 shrink-0">
                      {formatCurrency(unitPrice * item.quantity, currency)}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2 text-sm">
              <div className="flex items-center justify-between text-zinc-600 dark:text-zinc-400">
                <span>Subtotal ({currency})</span>
                <span className="font-mono tabular-nums font-medium text-zinc-950 dark:text-zinc-50">
                  {formatCurrency(subtotal, currency)}
                </span>
              </div>
              <div className="flex items-center justify-between text-zinc-600 dark:text-zinc-400 text-xs">
                <span>International / Regional Shipping</span>
                <span>Pending configuration</span>
              </div>
              <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-base font-bold text-zinc-950 dark:text-zinc-50">
                <span>Order Total ({currency})</span>
                <span className="font-mono tabular-nums">{formatCurrency(subtotal, currency)}</span>
              </div>
              {currency !== baseCurrency && (
                <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 pt-1">
                  <span>Store Base Reference ({baseCurrency})</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(baseSubtotal, baseCurrency)}
                  </span>
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
};

interface OrderConfirmationViewProps {
  order: OrderRecord;
  settings: SiteSettings;
  onTrackOrder: (orderNumber: string) => void;
  onContinueShopping: () => void;
}

export const OrderConfirmationView: React.FC<OrderConfirmationViewProps> = ({
  order,
  settings,
  onTrackOrder,
  onContinueShopping,
}) => {
  return (
    <section className="bg-zinc-50 dark:bg-zinc-950 py-12 sm:py-16">
      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 sm:p-10 space-y-8">
          <div className="flex items-start gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-6">
            <CheckCircle2 className="w-8 h-8 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Order Received
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-zinc-950 dark:text-zinc-50">
                Thank you, {order.customerName}
              </h1>
              <p className="text-sm text-zinc-600 dark:text-zinc-300">
                Your unique order number is{' '}
                <strong className="font-mono text-zinc-950 dark:text-zinc-50">{order.orderNumber}</strong>. Save this number along with your email or phone to track your order status anytime.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm">
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Order Number</p>
              <p className="font-mono font-bold text-zinc-950 dark:text-zinc-50 mt-0.5">{order.orderNumber}</p>
            </div>
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Current Order Status</p>
              <p className="font-semibold text-zinc-950 dark:text-zinc-50 capitalize mt-0.5">{order.status}</p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Payment: {order.paymentStatus === 'paid' ? 'Paid' : 'Pending / Not Collected Online'}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Total Amount ({order.currency})</p>
              <p className="font-mono font-bold tabular-nums text-zinc-950 dark:text-zinc-50 mt-0.5">
                {formatCurrency(order.totalDisplayAmount, order.currency)}
              </p>
              {order.currency !== order.baseCurrency && (
                <p className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Base: {formatCurrency(order.baseTotal, order.baseCurrency)} ({order.baseCurrency})
                </p>
              )}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-zinc-950 dark:bg-zinc-800 text-zinc-100 text-xs leading-relaxed space-y-1 border border-transparent dark:border-zinc-700">
            <p>
              <strong>Payment Information:</strong> {settings.paymentNotice}
            </p>
            {order.currency !== order.baseCurrency && (
              <p className="text-zinc-300">
                Local total in {order.currency} is an estimated conversion (1 {order.baseCurrency} ={' '}
                {order.exchangeRateUsed.toFixed(6)} {order.currency}). Store accounting base total:{' '}
                {formatCurrency(order.baseTotal, order.baseCurrency)} ({order.baseCurrency}).
              </p>
            )}
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
              Purchased iPhones
            </h2>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl">
              {order.items.map((item) => (
                <div key={item.id} className="p-4 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <p className="font-semibold text-zinc-950 dark:text-zinc-50">{item.productName}</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {item.storage} · {item.color} · {item.condition} · Qty {item.quantity}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="font-mono tabular-nums font-semibold text-zinc-950 dark:text-zinc-50 block">
                      {formatCurrency(item.displayLineTotal, item.displayCurrency || order.currency)}
                    </span>
                    {order.currency !== order.baseCurrency && (
                      <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                        {formatCurrency(item.baseLineTotal, item.baseCurrency)} {item.baseCurrency}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border-t border-zinc-200 dark:border-zinc-800 pt-6">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                Delivery Destination
              </h3>
              <p className="font-medium text-zinc-950 dark:text-zinc-50">{order.customerName}</p>
              <p className="text-zinc-600 dark:text-zinc-300">{order.deliveryAddress}</p>
              <p className="text-zinc-600 dark:text-zinc-300">
                {order.stateRegion}, {order.country}
              </p>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                Contact &amp; Dispatch
              </h3>
              <p className="text-zinc-600 dark:text-zinc-300">{order.customerEmail}</p>
              <p className="text-zinc-600 dark:text-zinc-300">{order.customerPhone}</p>
              <p className="text-zinc-600 dark:text-zinc-300 mt-1">{order.deliveryMethod}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onTrackOrder(order.orderNumber)}
              className="px-6 py-3 bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              Track Order Status
            </button>
            <button
              type="button"
              onClick={onContinueShopping}
              className="px-6 py-3 bg-white border border-zinc-300 text-zinc-900 hover:bg-zinc-100 dark:bg-zinc-950 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-800 text-sm font-semibold rounded-lg cursor-pointer"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
