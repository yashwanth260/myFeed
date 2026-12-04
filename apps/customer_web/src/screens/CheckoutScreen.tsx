import React, { useState, useEffect } from 'react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { LocationModal } from '../components/common/LocationModal';
import { coinService, coinsToRupees } from '../services/coinService';
import { FeedoCoinWallet } from '../types';
import {
  ArrowLeft,
  MapPin,
  Edit2,
  PlusCircle,
  ShieldCheck,
  ArrowRight,
  Heart,
  Home,
  Briefcase,
  Building,
  Check,
  Coins,
  Sparkles
} from 'lucide-react';

interface CheckoutScreenProps {
  onBack: () => void;
  onProceedToPayment: () => void;
  onAddMoreItems: () => void;
  onEditCart: () => void;
}

export const CheckoutScreen: React.FC<CheckoutScreenProps> = ({
  onBack,
  onProceedToPayment,
  onAddMoreItems,
  onEditCart
}) => {
  const {
    items,
    restaurantName,
    subtotal,
    deliveryFee,
    platformFee,
    packagingFee,
    freeDeliveryThreshold,
    deliveryBenefit,
    discountAmount,
    deliveryTip,
    setDeliveryTip,
    coinsToRedeem,
    coinDiscountAmount,
    setCoinsToRedeem,
    clearCoinsToRedeem,
    finalPayableAmount
  } = useCart();

  const { selectedAddress, user } = useAuth();
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [customTip, setCustomTip] = useState('');
  const [isEditingCustomTip, setIsEditingCustomTip] = useState(false);

  // Feedo Coins State
  const [wallet, setWallet] = useState<FeedoCoinWallet | null>(null);
  const [useCoinsEnabled, setUseCoinsEnabled] = useState(coinsToRedeem > 0);
  const [selectedCoins, setSelectedCoins] = useState<number>(coinsToRedeem);

  useEffect(() => {
    coinService.getWallet(user?.id || 'cust_default', user?.phone, user?.name).then((res) => {
      setWallet(res.wallet);
    });
  }, [user]);

  // Max coins allowed: cannot exceed customer balance, and discount cannot exceed the payable total before coins
  const grossPayableBeforeCoins = Math.max(0, subtotal + deliveryFee + platformFee + packagingFee + deliveryTip - discountAmount);
  // ₹1 discount = 50 coins => max coins = grossPayableBeforeCoins * 50
  const maxRedeemableCoins = wallet ? Math.min(wallet.current_balance, Math.floor(grossPayableBeforeCoins * 50)) : 0;

  const handleToggleUseCoins = () => {
    if (useCoinsEnabled) {
      setUseCoinsEnabled(false);
      setSelectedCoins(0);
      clearCoinsToRedeem();
    } else {
      setUseCoinsEnabled(true);
      // Default to all eligible coins
      const initialCoins = maxRedeemableCoins;
      setSelectedCoins(initialCoins);
      setCoinsToRedeem(initialCoins);
    }
  };

  const handleCoinsChange = (coinsVal: number) => {
    const clamped = Math.max(0, Math.min(coinsVal, maxRedeemableCoins));
    setSelectedCoins(clamped);
    setCoinsToRedeem(clamped);
  };

  const tipOptions = [10, 20, 30, 50];

  const handleSelectTip = (amount: number) => {
    setIsEditingCustomTip(false);
    if (deliveryTip === amount) {
      setDeliveryTip(0);
    } else {
      setDeliveryTip(amount);
    }
  };

  const handleCustomTipSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(customTip);
    if (val >= 0) {
      setDeliveryTip(val);
      setIsEditingCustomTip(false);
    }
  };

  return (
    <div className="pb-32">
      {/* Top Header */}
      <div className="flex items-center gap-3 py-3 border-b border-white/5 mb-4">
        <button
          onClick={onBack}
          aria-label="Back"
          className="w-10 h-10 rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-300 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-xl font-black text-white">Checkout</h1>
          <p className="text-xs text-feedo-muted">Review delivery address & order bill</p>
        </div>
      </div>

      {/* 1. Delivery Address Card (from Sketch 2) */}
      <div className="bg-feedo-card border border-feedo-gold/30 rounded-3xl p-5 mb-5 shadow-gold-sm">
        <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-3">
          <div className="flex items-center gap-2 text-xs font-bold text-feedo-gold uppercase tracking-wider">
            <MapPin className="w-4 h-4 text-feedo-gold" />
            <span>Delivery Destination</span>
          </div>

          <button
            onClick={() => setIsLocationModalOpen(true)}
            className="text-xs text-feedo-gold font-bold hover:underline flex items-center gap-1"
          >
            <Edit2 className="w-3.5 h-3.5" />
            <span>Change</span>
          </button>
        </div>

        {selectedAddress ? (
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-feedo-gold/15 text-feedo-gold flex items-center justify-center flex-shrink-0">
              {selectedAddress.type === 'Home' ? (
                <Home className="w-5 h-5" />
              ) : selectedAddress.type === 'Work' ? (
                <Briefcase className="w-5 h-5" />
              ) : (
                <Building className="w-5 h-5" />
              )}
            </div>

            <div className="flex-1">
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-white">{selectedAddress.label}</h4>
                <span className="text-[10px] bg-white/10 px-2 py-0.5 rounded text-gray-300 font-medium">
                  {selectedAddress.type}
                </span>
              </div>
              <p className="text-xs text-gray-300 mt-1">
                {selectedAddress.flatNumber}, {selectedAddress.street}
              </p>
              {selectedAddress.landmark && (
                <p className="text-xs text-gray-400">
                  Landmark: {selectedAddress.landmark}
                </p>
              )}
              <p className="text-xs text-feedo-gold/90 mt-1 font-medium">
                {selectedAddress.city} - {selectedAddress.pincode} • Phone: {user?.phone || '+91 98765 43210'}
              </p>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setIsLocationModalOpen(true)}
            className="w-full py-3 rounded-2xl border border-dashed border-feedo-gold/50 text-feedo-gold text-xs font-bold"
          >
            + Select Delivery Address
          </button>
        )}
      </div>

      {/* 2. Order Details Section (from Sketch 2) */}
      <div className="bg-feedo-card border border-white/10 rounded-3xl p-5 mb-5 space-y-3">
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div>
            <h3 className="text-sm font-extrabold text-white">Order Details</h3>
            <p className="text-xs text-feedo-gold font-medium">{restaurantName}</p>
          </div>

          <button
            onClick={onEditCart}
            className="text-xs text-gray-400 hover:text-white font-semibold"
          >
            Edit Cart
          </button>
        </div>

        <div className="divide-y divide-white/5">
          {items.map((item) => (
            <div key={item.id} className="py-2.5 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-md bg-white/5 text-feedo-gold font-bold flex items-center justify-center text-[11px]">
                  {item.quantity}x
                </span>
                <span className="text-gray-200 font-medium">{item.name}</span>
              </div>
              <span className="font-bold text-white">₹{item.price * item.quantity}</span>
            </div>
          ))}
        </div>

        {/* Add More Items Button (returns directly to same restaurant/store!) */}
        <div className="pt-2 border-t border-white/10">
          <button
            onClick={onAddMoreItems}
            className="text-xs text-feedo-gold font-bold hover:underline flex items-center gap-1.5"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>+ Add more items from {restaurantName}</span>
          </button>
        </div>
      </div>

      {/* Feedo Coins Loyalty & Rewards Section */}
      <div className="bg-feedo-card border border-feedo-gold/30 rounded-3xl p-5 mb-5 shadow-gold-sm relative overflow-hidden">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gold-gradient flex items-center justify-center text-black font-black text-sm shadow-gold-sm">
              <Coins className="w-4 h-4 fill-black" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white flex items-center gap-1.5">
                Feedo Coins Loyalty
                <span className="text-[10px] bg-feedo-gold/20 text-feedo-gold font-bold px-2 py-0.5 rounded-full">
                  100 Coins = ₹2
                </span>
              </h3>
              <p className="text-xs text-gray-300">
                Available: <span className="font-extrabold text-feedo-gold">{wallet?.current_balance ?? 0}</span> Coins (₹{coinsToRupees(wallet?.current_balance ?? 0)})
              </p>
            </div>
          </div>

          {/* Toggle Switch */}
          <button
            type="button"
            onClick={handleToggleUseCoins}
            disabled={!wallet || wallet.current_balance === 0 || maxRedeemableCoins === 0}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${
              useCoinsEnabled && maxRedeemableCoins > 0 ? 'bg-feedo-gold' : 'bg-white/20 opacity-60'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-black transition-transform ${
                useCoinsEnabled && maxRedeemableCoins > 0 ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {useCoinsEnabled && maxRedeemableCoins > 0 && (
          <div className="mt-3 pt-3 border-t border-white/10 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-gray-300 font-medium">Redeeming Feedo Coins:</span>
              <span className="font-extrabold text-feedo-gold text-sm">
                {selectedCoins} Coins = -₹{coinsToRupees(selectedCoins)} off
              </span>
            </div>

            {/* Slider / Range */}
            <input
              type="range"
              min={0}
              max={maxRedeemableCoins}
              step={25}
              value={selectedCoins}
              onChange={(e) => handleCoinsChange(Number(e.target.value))}
              className="w-full accent-feedo-gold cursor-pointer"
            />

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleCoinsChange(Math.min(50, maxRedeemableCoins))}
                className="flex-1 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-[11px] font-bold text-gray-200 border border-white/10"
              >
                50 Coins (₹1)
              </button>
              <button
                type="button"
                onClick={() => handleCoinsChange(Math.min(100, maxRedeemableCoins))}
                className="flex-1 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-[11px] font-bold text-gray-200 border border-white/10"
              >
                100 Coins (₹2)
              </button>
              <button
                type="button"
                onClick={() => handleCoinsChange(maxRedeemableCoins)}
                className="flex-1 py-1.5 rounded-xl bg-feedo-gold/20 hover:bg-feedo-gold/30 text-[11px] font-black text-feedo-gold border border-feedo-gold/30"
              >
                Max ({maxRedeemableCoins})
              </button>
            </div>
          </div>
        )}

        {/* Earning projection banner */}
        <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center gap-2 text-xs text-emerald-400 font-medium">
          <Sparkles className="w-4 h-4 flex-shrink-0 text-feedo-gold" />
          <span>
            You will earn <strong className="text-feedo-gold font-extrabold">{subtotal >= 499 ? '100' : '50'} Feedo Coins</strong> upon order delivery!
          </span>
        </div>
      </div>

      {/* 3. Add Delivery Tip Section (from handwritten sketch: "Add Delivery tip: Click 10, 20, 30, Other") */}
      <div className="bg-feedo-card border border-white/10 rounded-3xl p-5 mb-5">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Heart className="w-4 h-4 text-rose-500 fill-rose-500" />
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">
              Add Delivery Partner Tip
            </h4>
          </div>
          {deliveryTip > 0 && (
            <span className="text-xs font-bold text-feedo-gold">
              ₹{deliveryTip} selected
            </span>
          )}
        </div>
        <p className="text-xs text-gray-400 mb-3">
          100% of the tip goes directly to your delivery hero who delivers in all weather conditions.
        </p>

        <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {tipOptions.map((tip) => (
            <button
              key={tip}
              onClick={() => handleSelectTip(tip)}
              className={`flex-1 py-2 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1 ${
                deliveryTip === tip
                  ? 'bg-feedo-gold text-black border-feedo-gold shadow-sm'
                  : 'bg-white/5 text-gray-300 border-white/10 hover:border-white/20'
              }`}
            >
              <span>₹{tip}</span>
              {deliveryTip === tip && <Check className="w-3 h-3 stroke-[3]" />}
            </button>
          ))}

          <button
            onClick={() => setIsEditingCustomTip((prev) => !prev)}
            className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
              isEditingCustomTip
                ? 'bg-feedo-gold text-black border-feedo-gold'
                : 'bg-white/5 text-gray-300 border-white/10'
            }`}
          >
            Other
          </button>
        </div>

        {isEditingCustomTip && (
          <form onSubmit={handleCustomTipSubmit} className="mt-3 flex gap-2">
            <input
              type="number"
              min="0"
              placeholder="Enter custom tip amount (₹)"
              value={customTip}
              onChange={(e) => setCustomTip(e.target.value)}
              className="flex-1 bg-[#121217] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-feedo-gold/60"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-xl bg-gold-gradient text-black font-extrabold text-xs"
            >
              Add
            </button>
          </form>
        )}
      </div>

      {/* 4. Bill Details */}
      <div className="bg-feedo-card border border-white/10 rounded-3xl p-5 mb-3 space-y-3">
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
                  🎉 First Order Free Delivery applied
                </span>
              )}
              {deliveryBenefit === 'REFERRAL_REWARD' && (
                <span className="block text-[10px] text-feedo-gold font-medium mt-0.5">
                  🎁 1 Referral Free Delivery reward applied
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
            <div className="flex justify-between text-feedo-gold font-semibold">
              <span>Delivery Partner Tip</span>
              <span>₹{deliveryTip}</span>
            </div>
          )}

          {/* Promo Discount */}
          {discountAmount > 0 && (
            <div className="flex justify-between text-emerald-400 font-bold">
              <span>Promo Discount</span>
              <span>-₹{discountAmount}</span>
            </div>
          )}

          {/* Feedo Coins Discount */}
          {coinDiscountAmount > 0 && (
            <div className="flex justify-between text-feedo-gold font-bold">
              <span className="flex items-center gap-1.5">
                <Coins className="w-3.5 h-3.5 fill-feedo-gold text-black" />
                Feedo Coins Discount ({coinsToRedeem} coins)
              </span>
              <span>-₹{coinDiscountAmount.toFixed(2)}</span>
            </div>
          )}
        </div>

        {/* Final Payable Amount */}
        <div className="pt-3 border-t border-white/10 flex justify-between items-baseline">
          <div>
            <p className="text-sm font-black text-white">Final Payable Amount</p>
            <p className="text-[10px] text-emerald-400 font-medium">Guaranteed no hidden charges</p>
          </div>
          <span className="text-2xl font-black text-feedo-gold">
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

      {/* Proceed to Payment Button (from sketch: "Swipe to / Proceed to payment ->") */}
      <button
        onClick={onProceedToPayment}
        className="w-full py-4 rounded-2xl bg-gold-gradient text-black font-extrabold text-sm shadow-gold-glow hover:opacity-95 transform active:scale-95 transition-all flex items-center justify-center gap-2"
      >
        <span>Proceed to Payment (₹{finalPayableAmount})</span>
        <ArrowRight className="w-4 h-4" />
      </button>

      {/* Location Modal */}
      <LocationModal
        isOpen={isLocationModalOpen}
        onClose={() => setIsLocationModalOpen(false)}
      />
    </div>
  );
};

