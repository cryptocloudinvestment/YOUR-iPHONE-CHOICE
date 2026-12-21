import React from 'react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import type {
  CartItem,
  CurrencyCode,
  ExchangeRateSnapshot,
} from '../../shared/types';
import { formatCurrency, getVariantDisplayPrice } from '../utils/currency';
import { IPhoneHardwareVisual } from './IPhoneHardwareVisual';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  currency: CurrencyCode;
  baseCurrency: string;
  rates: ExchangeRateSnapshot;
  onClose: () => void;
  onUpdateQuantity: (variantId: string, quantity: number) => void;
  onRemoveItem: (variantId: string) => void;
  onProceedToCheckout: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  open,
  items,
  currency,
  baseCurrency,
  rates,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onProceedToCheckout,
}) => {
  if (!open) return null;

  const subtotal = items.reduce((sum, item) => {
    const unit = getVariantDisplayPrice(item, currency, rates);
    return sum + unit * item.quantity;
  }, 0);

  const baseSubtotal = items.reduce((sum, item) => {
    const unit = getVariantDisplayPrice(item, baseCurrency, rates);
    return sum + unit * item.quantity;
  }, 0);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/45 dark:bg-black/65 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        aria-label="Shopping cart"
        className="relative z-10 w-full max-w-md bg-white dark:bg-zinc-950 h-full flex flex-col border-l border-zinc-200 dark:border-zinc-800 shadow-2xl"
      >
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-4 h-4 text-zinc-950 dark:text-zinc-50" />
            <h2 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
              Your Shopping Cart ({items.reduce((s, i) => s + i.quantity, 0)})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shopping cart"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-4 py-12">
              <div className="w-14 h-14 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-transparent dark:border-zinc-800 flex items-center justify-center">
                <ShoppingBag className="w-6 h-6 text-zinc-400 dark:text-zinc-500" />
              </div>
              <div className="space-y-1">
                <p className="text-base font-semibold text-zinc-950 dark:text-zinc-50">Your cart is empty</p>
                <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-xs">
                  Select any iPhone from our verified XR to 18 Pro Max catalogue to begin your order.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Continue Shopping
              </button>
            </div>
          ) : (
            items.map((item) => {
              const unitPrice = getVariantDisplayPrice(item, currency, rates);
              return (
                <div
                  key={item.variantId}
                  className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 flex gap-3.5 bg-white dark:bg-zinc-900"
                >
                  <div className="w-20 h-20 rounded-lg bg-white border border-zinc-200 dark:border-zinc-700 overflow-hidden shrink-0">
                    <IPhoneHardwareVisual
                      modelName={item.productName}
                      imageUrl={item.imageUrl}
                      objectFit="contain"
                    />
                  </div>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate">
                        {item.productName}
                      </h3>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.variantId)}
                        aria-label={`Remove ${item.productName}`}
                        className="text-zinc-400 hover:text-red-600 dark:text-zinc-500 dark:hover:text-red-400 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {item.storage} · {item.color} · {item.condition}
                    </p>

                    <div className="pt-1 flex items-center justify-between gap-2">
                      <div className="inline-flex items-center border border-zinc-200 dark:border-zinc-700 rounded-md bg-white dark:bg-zinc-950">
                        <button
                          type="button"
                          onClick={() =>
                            item.quantity > 1
                              ? onUpdateQuantity(item.variantId, item.quantity - 1)
                              : onRemoveItem(item.variantId)
                          }
                          aria-label="Decrease quantity"
                          className="w-7 h-7 flex items-center justify-center text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800 cursor-pointer rounded-l-md"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-7 text-center text-xs font-semibold font-mono tabular-nums text-zinc-950 dark:text-zinc-50">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQuantity(
                              item.variantId,
                              Math.min(item.maxStock, item.quantity + 1),
                            )
                          }
                          aria-label="Increase quantity"
                          className="w-7 h-7 flex items-center justify-center text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800 cursor-pointer rounded-r-md"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <span className="text-sm font-bold text-zinc-950 dark:text-zinc-50 font-mono tabular-nums">
                        {formatCurrency(unitPrice * item.quantity, currency)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Cart Footer */}
        {items.length > 0 && (
          <div className="p-6 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 space-y-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex items-center justify-between text-zinc-600 dark:text-zinc-400">
                <span>Subtotal ({currency})</span>
                <span className="font-mono tabular-nums font-medium text-zinc-950 dark:text-zinc-50">
                  {formatCurrency(subtotal, currency)}
                </span>
              </div>
              <div className="flex items-center justify-between text-zinc-600 dark:text-zinc-400 text-xs">
                <span>Shipping Fee</span>
                <span>Confirmed by region after review</span>
              </div>
              <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-base font-bold text-zinc-950 dark:text-zinc-50">
                <span>Estimated Total</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(subtotal, currency)}
                </span>
              </div>
              {currency !== baseCurrency && (
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed pt-1">
                  Local {currency} pricing is an estimated conversion from the store base currency (
                  <span className="font-mono font-semibold text-zinc-700 dark:text-zinc-300">
                    {formatCurrency(baseSubtotal, baseCurrency)} {baseCurrency}
                  </span>
                  ).
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={onProceedToCheckout}
                className="w-full py-3 px-4 bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Proceed to Guest Checkout
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 bg-white border border-zinc-200 text-zinc-800 hover:bg-zinc-100 dark:bg-zinc-950 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Continue Shopping
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
};
