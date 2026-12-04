import React, { useState, useEffect } from 'react';
import { useCart } from '../context/CartContext';
import { PlatformSettingsClient } from '../services/api';
import {
  ArrowLeft,
  Trash2,
  Plus,
  Minus,
  ShoppingBag,
  ArrowRight,
  Tag,
  Check,
  Percent,
  PlusCircle,
  FileText,
  ShieldCheck
} from 'lucide-react';

interface CartScreenProps {
  onBack: () => void;
  onProceedToCheckout: () => void;
  onAddMoreItems: () => void; // Must return to same restaurant/store
}

export const CartScreen: React.FC<CartScreenProps> = ({
  onBack,
  onProceedToCheckout,
  onAddMoreItems
}) => {
  const {
    items,
    category,
    restaurantName,
    subtotal,
    deliveryFee,
    platformFee,
    packagingFee,
    freeDeliveryThreshold,
    isFreeDelivery,
    deliveryBenefit,
    discountAmount,
    deliveryTip,
    finalPayableAmount,
    couponCode,
    applyCoupon,
    removeCoupon,
    updateQuantity,
    removeItem,
    clearCart,
    deliveryInstructions,
    setDeliveryInstructions
  } = useCart();

  const [couponInput, setCouponInput] = useState('');
  const [couponFeedback, setCouponFeedback] = useState<{ success: boolean; message: string } | null>(null);

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    const res = applyCoupon(couponInput);
    setCouponFeedback(res);
    if (res.success) setCouponInput('');
  };

  if (items.length === 0) {
    const [liveQuote, setLiveQuote] = useState<any | null>(null);

  useEffect(() => {
    let cancelled = false;
    const mappedCat =
      category === 'feedomart' ? 'GROCERIES' : category === 'meat' ? 'MEAT' : category === 'seafood' ? 'SEAFOOD' : 'FOOD';
    PlatformSettingsClient.getDeliveryQuote(mappedCat, 3, Math.round(subtotal * 100)).then((q) => {
      if (!cancelled && q) setLiveQuote(q);
    });
    return () => {
      cancelled = true;
    };
  }, [category, subtotal]);

  const effectiveThreshold = liveQuote?.minOrderForFreeDeliveryPaise
    ? Math.round(liveQuote.minOrderForFreeDeliveryPaise / 100)
    : freeDeliveryThreshold;
  const effectiveShortfall = liveQuote?.shortfallForFreeDeliveryPaise !== undefined
    ? Math.ceil(liveQuote.shortfallForFreeDeliveryPaise / 100)
    : Math.max(0, effectiveThreshold - subtotal);

  return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center text-center p-6 pb-28">
        <div className="w-20 h-20 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-gray-500 mb-4 shadow-inner">
          <ShoppingBag className="w-10 h-10 text-feedo-gold/70" />
        </div>
        <h2 className="text-xl font-bold text-white">Your Feedo Cart is Empty</h2>
        <p className="text-xs text-gray-400 max-w-xs mt-1 mb-6">
          Explore delicious food from top restaurants, 10-minute fresh groceries, or prime meats.
        </p>
        <button
          onClick={onBack}
          className="py-3 px-6 rounded-2xl bg-gold-gradient text-black font-extrabold text-xs shadow-gold-glow hover:opacity-95 transition-all flex items-center gap-2"
        >
          <span>Start Ordering</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  const [liveQuote, setLiveQuote] = useState<any | null>(null);

  useEffect(() => {
    let cancelled = false;
    const mappedCat =
      category === 'feedomart' ? 'GROCERIES' : category === 'meat' ? 'MEAT' : category === 'seafood' ? 'SEAFOOD' : 'FOOD';
    PlatformSettingsClient.getDeliveryQuote(mappedCat, 3, Math.round(subtotal * 100)).then((q) => {
      if (!cancelled && q) setLiveQuote(q);
    });
    return () => {
      cancelled = true;
    };
  }, [category, subtotal]);

  const effectiveThreshold = liveQuote?.minOrderForFreeDeliveryPaise
    ? Math.round(liveQuote.minOrderForFreeDeliveryPaise / 100)
    : freeDeliveryThreshold;
  const effectiveShortfall = liveQuote?.shortfallForFreeDeliveryPaise !== undefined
    ? Math.ceil(liveQuote.shortfallForFreeDeliveryPaise / 100)
    : Math.max(0, effectiveThreshold - subtotal);

  return (
    <div className="pb-32">
      {/* Header */}
      <div className="flex items-center justify-between py-3 border-b border-white/5 mb-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            aria-label="Back"
            className="w-10 h-10 rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-300 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-lg font-black text-white">Your Cart</h1>
            <p className="text-xs text-feedo-gold font-semibold">
              {restaurantName || 'Feedo Delivery'} •{' '}
              <span className="uppercase text-[10px] bg-white/10 px-1.5 py-0.5 rounded text-gray-300">
                {category}
              </span>
            </p>
          </div>
        </div>

        <button
          onClick={clearCart}
          className="text-xs text-red-400 hover:text-red-300 font-bold flex items-center gap-1 bg-red-500/10 px-2.5 py-1.5 rounded-xl border border-red-500/20 transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Clear Cart</span>
        </button>
      </div>

      {/* Cart Items List */}
      <div className="bg-feedo-card border border-white/10 rounded-3xl p-4 sm:p-5 mb-5 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <span className="text-xs font-bold text-gray-300 uppercase tracking-wider">
            Items ({items.length})
          </span>

          {/* Add More Items Button (returns directly to same restaurant/store!) */}
          <button
            onClick={onAddMoreItems}
            className="text-xs text-feedo-gold font-bold hover:underline flex items-center gap-1"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Add More Items</span>
          </button>
        </div>

        <div className="divide-y divide-white/5">
          {items.map((item) => {
            const itemTotal = item.price * item.quantity;

            const [liveQuote, setLiveQuote] = useState<any | null>(null);

  useEffect(() => {
    let cancelled = false;
    const mappedCat =
      category === 'feedomart' ? 'GROCERIES' : category === 'meat' ? 'MEAT' : category === 'seafood' ? 'SEAFOOD' : 'FOOD';
    PlatformSettingsClient.getDeliveryQuote(mappedCat, 3, Math.round(subtotal * 100)).then((q) => {
      if (!cancelled && q) setLiveQuote(q);
    });
    return () => {
      cancelled = true;
    };
  }, [category, subtotal]);

  const effectiveThreshold = liveQuote?.minOrderForFreeDeliveryPaise
    ? Math.round(liveQuote.minOrderForFreeDeliveryPaise / 100)
    : freeDeliveryThreshold;
  const effectiveShortfall = liveQuote?.shortfallForFreeDeliveryPaise !== undefined
    ? Math.ceil(liveQuote.shortfallForFreeDeliveryPaise / 100)
    : Math.max(0, effectiveThreshold - subtotal);

  return (
              <div key={item.id} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 sm:gap-3">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <img
                    src={item.image}
                    alt={item.name}
                    className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover border border-white/10 flex-shrink-0"
                  />
                  <div className="min-w-0">
                    <h4 className="text-xs sm:text-sm font-bold text-white truncate">
                      {item.name}
                    </h4>
                    <p className="text-xs text-gray-400 mt-0.5">
                      ₹{item.price} each
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 sm:gap-4 flex-shrink-0">
                  {/* Quantity Controller */}
                  <div className="flex items-center gap-1.5 bg-[#121217] border border-white/10 rounded-xl px-2 py-1">
                    <button
                      onClick={() => updateQuantity(item.productId, -1)}
                      className="w-5 h-5 rounded hover:bg-white/10 flex items-center justify-center text-gray-400 hover:text-white"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="text-xs font-bold text-white px-1">
                      {item.quantity}
                    </span>
                    <button
                      onClick={() => updateQuantity(item.productId, 1)}
                      className="w-5 h-5 rounded hover:bg-white/10 flex items-center justify-center text-gray-400 hover:text-white"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Total item amount */}
                  <span className="text-sm font-extrabold text-white w-12 sm:w-14 text-right">
                    ₹{itemTotal}
                  </span>

                  {/* Trash remove button */}
                  <button
                    onClick={() => removeItem(item.productId)}
                    aria-label="Remove item"
                    className="text-gray-500 hover:text-red-400 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Delivery Instructions */}
      <div className="bg-feedo-card border border-white/10 rounded-3xl p-4 mb-5">
        <label className="text-xs font-bold text-gray-300 uppercase tracking-wider block mb-2 flex items-center gap-1.5">
          <FileText className="w-3.5 h-3.5 text-feedo-gold" />
          <span>Delivery Instructions for Rider</span>
        </label>
        <input
          type="text"
          value={deliveryInstructions}
          onChange={(e) => setDeliveryInstructions(e.target.value)}
          placeholder="e.g. Leave at security, don't ring bell, call upon arrival..."
          className="w-full bg-[#121217] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-feedo-gold/60"
        />
      </div>

      {/* Coupon Application Box */}
      <div className="bg-feedo-card border border-white/10 rounded-3xl p-4 mb-5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-white flex items-center gap-1.5">
            <Tag className="w-4 h-4 text-feedo-gold" />
            <span>Apply Coupon / Promo Code</span>
          </span>
          {couponCode && (
            <button
              onClick={removeCoupon}
              className="text-xs text-red-400 hover:underline font-bold"
            >
              Remove
            </button>
          )}
        </div>

        {couponCode ? (
          <div className="p-3 rounded-2xl bg-feedo-gold/10 border border-feedo-gold/40 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-feedo-gold" />
              <div>
                <p className="text-xs font-bold text-feedo-gold uppercase">
                  Coupon "{couponCode}" Applied
                </p>
                <p className="text-[11px] text-gray-300">
                  You saved ₹{discountAmount} on this order!
                </p>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleApplyCoupon} className="flex gap-2">
            <input
              type="text"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value)}
              placeholder="Try WELCOME50 or FEEDOGOLD"
              className="flex-1 bg-[#121217] border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white uppercase placeholder-gray-500 focus:outline-none focus:border-feedo-gold/60"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-gold-gradient text-black font-extrabold text-xs shadow hover:opacity-95 transition-opacity"
            >
              Apply
            </button>
          </form>
        )}

        {couponFeedback && !couponCode && (
          <p className="text-xs text-red-400 mt-2">{couponFeedback.message}</p>
        )}
      </div>

      {/* Bill Details */}
      <div className="bg-feedo-card border border-white/10 rounded-3xl p-4 sm:p-5 mb-3 space-y-3">
        <h3 className="text-xs font-bold text-gray-300 uppercase tracking-wider pb-2 border-b border-white/10">
          Bill Details
        </h3>

        <div className="space-y-2.5 text-xs text-gray-300">
          {/* 1. Item Total */}
          <div className="flex justify-between">
            <span>Item Total</span>
            <span className="font-semibold text-white">₹{subtotal}</span>
          </div>

          {/* 2. Delivery Fee */}
          <div className="flex justify-between items-start gap-2">
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span>Delivery Fee</span>
                {deliveryBenefit === 'FIRST_ORDER' && (
                  <span className="text-[10px] font-black bg-feedo-gold text-black px-2 py-0.5 rounded-full tracking-wider shadow-sm animate-pulse">
                    FIRST ORDER – FREE DELIVERY
                  </span>
                )}
                {deliveryBenefit === 'REFERRAL_REWARD' && (
                  <span className="text-[10px] font-black bg-feedo-gold/20 text-feedo-gold border border-feedo-gold/40 px-2 py-0.5 rounded-full tracking-wider">
                    REFERRAL REWARD – FREE DELIVERY
                  </span>
                )}
                {deliveryBenefit === 'STANDARD_FREE' && (
                  <span className="text-[10px] font-extrabold text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-full tracking-wide">
                    FREE DELIVERY
                  </span>
                )}
              </div>
              {deliveryBenefit === 'FIRST_ORDER' && (
                <span className="block text-[10px] text-feedo-gold font-medium mt-0.5">
                  🎉 Welcome offer applied: ₹0 delivery charges on your 1st order!
                </span>
              )}
              {deliveryBenefit === 'REFERRAL_REWARD' && (
                <span className="block text-[10px] text-feedo-gold font-medium mt-0.5">
                  🎁 Referral free delivery reward applied to this order
                </span>
              )}
              {deliveryBenefit === 'STANDARD_FREE' && (
                <span className="block text-[10px] text-emerald-400 font-medium mt-0.5">
                  Free delivery on orders above ₹{freeDeliveryThreshold}
                </span>
              )}
              {deliveryBenefit === 'STANDARD_PAID' && (
                <span className="block text-[10px] text-feedo-gold font-medium mt-0.5">
                  Add ₹{freeDeliveryThreshold - subtotal} more for FREE delivery
                </span>
              )}
            </div>
            <span className="font-semibold text-white">
              {deliveryFee === 0 ? (
                <span className="text-feedo-gold font-black tracking-wide">₹0</span>
              ) : (
                `₹${deliveryFee}`
              )}
            </span>
          </div>

          {/* 3. Platform Fee – ₹0 */}
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-1.5">
              <span>Platform Fee</span>
              <span className="text-[9px] font-extrabold text-emerald-400 bg-emerald-500/15 px-1.5 py-0.5 rounded-full border border-emerald-500/20">
                FREE
              </span>
            </div>
            <span className="font-semibold text-emerald-400">₹0</span>
          </div>

          {/* 4. Packaging Charges – ₹0 */}
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-1.5">
              <span>Packaging Charges</span>
              <span className="text-[9px] font-extrabold text-emerald-400 bg-emerald-500/15 px-1.5 py-0.5 rounded-full border border-emerald-500/20">
                FREE
              </span>
            </div>
            <span className="font-semibold text-emerald-400">₹0</span>
          </div>

          {/* 5. Delivery Partner Tip (optional) */}
          {deliveryTip > 0 && (
            <div className="flex justify-between">
              <span>Delivery Partner Tip</span>
              <span className="font-semibold text-feedo-gold">₹{deliveryTip}</span>
            </div>
          )}

          {/* Promo Discount */}
          {discountAmount > 0 && (
            <div className="flex justify-between text-emerald-400 font-bold pt-1">
              <span>Promo Discount</span>
              <span>-₹{discountAmount}</span>
            </div>
          )}
        </div>

        {/* Final Payable Amount */}
        <div className="pt-3 border-t border-white/10 flex justify-between items-baseline">
          <div>
            <p className="text-sm font-black text-white">Final Payable Amount</p>
            <p className="text-[10px] text-emerald-400 font-medium">No hidden charges</p>
          </div>
          <span className="text-xl font-black text-feedo-gold">
            ₹{finalPayableAmount}
          </span>
        </div>
      </div>

      {/* Brand Message */}
      <div className="mb-6 p-3 rounded-2xl bg-feedo-gold/10 border border-feedo-gold/25 flex items-center justify-center text-center shadow-sm">
        <p className="text-xs font-bold text-feedo-gold">
          Feedo Promise ❤️ No Platform Fee. No Packaging Fee. No Hidden Charges.
        </p>
      </div>

      {/* Proceed Button */}
      <button
        onClick={onProceedToCheckout}
        className="w-full py-4 rounded-2xl bg-gold-gradient text-black font-extrabold text-sm shadow-gold-glow hover:opacity-95 transform active:scale-95 transition-all flex items-center justify-center gap-2"
      >
        <span>Proceed to Checkout</span>
        <ArrowRight className="w-4 h-4" />
      </button>

      <div className="flex items-center justify-center gap-2 text-[11px] text-gray-400 mt-3">
        <ShieldCheck className="w-4 h-4 text-emerald-400" />
        <span>100% Safe & Secure Checkout</span>
      </div>
    </div>
  );
};

