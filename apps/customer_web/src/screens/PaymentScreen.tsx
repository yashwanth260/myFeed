import React, { useState } from 'react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useOrders } from '../context/OrderContext';
import { useNotifications } from '../context/NotificationContext';
import { referralService } from '../services/referralService';
import {
  ArrowLeft,
  ShieldCheck,
  CreditCard,
  QrCode,
  Banknote,
  Building2,
  CheckCircle2,
  Lock,
  RefreshCw,
  Sparkles
} from 'lucide-react';

interface PaymentScreenProps {
  onBack: () => void;
  onPaymentSuccess: (orderId: string) => void;
}

export const PaymentScreen: React.FC<PaymentScreenProps> = ({ onBack, onPaymentSuccess }) => {
  const {
    items,
    category,
    restaurantId,
    restaurantName,
    subtotal,
    deliveryFee,
    platformFee,
    taxes,
    discountAmount,
    deliveryTip,
    coinsToRedeem,
    coinDiscountAmount,
    deliveryBenefit,
    finalPayableAmount,
    clearCart
  } = useCart();

  const { selectedAddress, user } = useAuth();
  const { createOrder } = useOrders();
  const { addNotification } = useNotifications();

  const [paymentMode, setPaymentMode] = useState<'UPI' | 'CARD' | 'NETBANKING'>('UPI');
  const [selectedUpiApp, setSelectedUpiApp] = useState<'gpay' | 'phonepe' | 'paytm' | 'id'>('gpay');
  const [upiId, setUpiId] = useState('user@okhdfcbank');
  const [selectedBank, setSelectedBank] = useState('HDFC Bank');
  
  // Card input states
  const [cardNumber, setCardNumber] = useState('4532 8901 2345 6789');
  const [cardExpiry, setCardExpiry] = useState('08/28');
  const [cardCvv, setCardCvv] = useState('321');
  const [cardHolder, setCardHolder] = useState('Harsha Jaggi');

  const [isProcessing, setIsProcessing] = useState(false);

  const handlePayNow = async () => {
    setIsProcessing(true);

    try {
      // Simulate realistic payment gateway processing
      const newOrder = await createOrder({
        category: category || 'food',
        restaurantId: restaurantId || undefined,
        restaurantName: restaurantName || undefined,
        items,
        itemTotal: subtotal,
        deliveryFee,
        platformFee: 0,
        taxes: 0,
        discount: discountAmount,
        coinsRedeemed: coinsToRedeem,
        coinDiscount: coinDiscountAmount,
        deliveryTip,
        finalAmount: finalPayableAmount,
        deliveryAddress: selectedAddress,
        paymentMethod: paymentMode
      });

      // Record First Order Free Delivery or Referral Reward usage
      if (deliveryBenefit === 'FIRST_ORDER' || deliveryBenefit === 'REFERRAL_REWARD') {
        try {
          await referralService.useBenefit(
            user?.id || 'usr_feedo_harsha',
            user?.phone || '+91 98765 43210',
            newOrder.id,
            deliveryBenefit
          );
        } catch (err) {
          console.error('Failed to log delivery benefit usage:', err);
        }
      }

      // Add live notification
      addNotification({
        title: 'Order Placed Successfully! 🎉',
        message: deliveryBenefit === 'FIRST_ORDER'
          ? `Order #${newOrder.id} placed with FIRST ORDER FREE DELIVERY! Welcome to Feedo.`
          : deliveryBenefit === 'REFERRAL_REWARD'
          ? `Order #${newOrder.id} placed with REFERRAL FREE DELIVERY reward!`
          : `Order #${newOrder.id} confirmed. Restaurant & delivery partner notified.`,
        type: 'order',
        orderId: newOrder.id
      });

      // Clear active cart once paid
      clearCart();

      setIsProcessing(false);
      onPaymentSuccess(newOrder.id);
    } catch {
      setIsProcessing(false);
      alert('Payment processing failed. Please try again.');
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
          <h1 className="text-xl font-black text-white">Payment Method</h1>
          <p className="text-xs text-feedo-muted">Complete payment to confirm order</p>
        </div>
      </div>

      {/* Order Summary Pill */}
      <div className="bg-feedo-card border border-white/10 rounded-3xl p-4 mb-5 flex items-center justify-between">
        <div>
          <span className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">
            Total Payable Amount
          </span>
          <p className="text-2xl font-black text-feedo-gold">
            ₹{finalPayableAmount}
          </p>
        </div>
        <div className="text-right text-xs text-gray-300">
          <p className="font-bold text-white truncate max-w-[140px]">{restaurantName}</p>
          <p className="text-[11px] text-gray-400">{items.length} items</p>
        </div>
      </div>

      {/* Payment Options (from Sketch 2 right: "Pay by UPI", "Pay by Cards", "Cash on Delivery") */}
      <div className="space-y-4 mb-6">
        
        {/* 1. UPI Payment Option */}
        <div
          className={`p-4 rounded-3xl border transition-all ${
            paymentMode === 'UPI'
              ? 'bg-[#151520] border-feedo-gold shadow-gold-sm'
              : 'bg-feedo-card border-white/5'
          }`}
        >
          <div
            onClick={() => setPaymentMode('UPI')}
            className="flex items-center justify-between cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-feedo-gold/15 text-feedo-gold flex items-center justify-center">
                <QrCode className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-white">Pay by UPI</h3>
                  <span className="text-[9px] font-extrabold bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded">
                    Instant & Free
                  </span>
                </div>
                <p className="text-xs text-gray-400">Google Pay, PhonePe, Paytm, BHIM</p>
              </div>
            </div>

            <div
              className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                paymentMode === 'UPI'
                  ? 'border-feedo-gold bg-feedo-gold text-black'
                  : 'border-white/20'
              }`}
            >
              {paymentMode === 'UPI' && <div className="w-2 h-2 rounded-full bg-black" />}
            </div>
          </div>

          {paymentMode === 'UPI' && (
            <div className="mt-4 pt-4 border-t border-white/10 space-y-3">
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'gpay', label: 'Google Pay' },
                  { id: 'phonepe', label: 'PhonePe' },
                  { id: 'paytm', label: 'Paytm' }
                ].map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => setSelectedUpiApp(app.id as any)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all ${
                      selectedUpiApp === app.id
                        ? 'bg-feedo-gold text-black border-feedo-gold font-extrabold shadow-sm'
                        : 'bg-white/5 text-gray-300 border-white/10'
                    }`}
                  >
                    {app.label}
                  </button>
                ))}
              </div>

              <div className="relative">
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="Enter UPI ID (e.g. mobile@upi)"
                  className="w-full bg-[#101015] border border-white/10 focus:border-feedo-gold/60 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>

        {/* 2. Credit & Debit Cards */}
        <div
          className={`p-4 rounded-3xl border transition-all ${
            paymentMode === 'CARD'
              ? 'bg-[#151520] border-feedo-gold shadow-gold-sm'
              : 'bg-feedo-card border-white/5'
          }`}
        >
          <div
            onClick={() => setPaymentMode('CARD')}
            className="flex items-center justify-between cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-feedo-gold/15 text-feedo-gold flex items-center justify-center">
                <CreditCard className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Credit & Debit Cards</h3>
                <p className="text-xs text-gray-400">Visa, Mastercard, RuPay, Amex</p>
              </div>
            </div>

            <div
              className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                paymentMode === 'CARD'
                  ? 'border-feedo-gold bg-feedo-gold text-black'
                  : 'border-white/20'
              }`}
            >
              {paymentMode === 'CARD' && <div className="w-2 h-2 rounded-full bg-black" />}
            </div>
          </div>

          {paymentMode === 'CARD' && (
            <div className="mt-4 pt-4 border-t border-white/10 space-y-3">
              <input
                type="text"
                value={cardNumber}
                onChange={(e) => setCardNumber(e.target.value)}
                placeholder="Card Number"
                className="w-full bg-[#101015] border border-white/10 focus:border-feedo-gold/60 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none font-mono"
              />

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={cardExpiry}
                  onChange={(e) => setCardExpiry(e.target.value)}
                  placeholder="MM/YY"
                  className="w-full bg-[#101015] border border-white/10 focus:border-feedo-gold/60 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none font-mono"
                />
                <input
                  type="password"
                  maxLength={4}
                  value={cardCvv}
                  onChange={(e) => setCardCvv(e.target.value)}
                  placeholder="CVV"
                  className="w-full bg-[#101015] border border-white/10 focus:border-feedo-gold/60 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none font-mono"
                />
              </div>

              <input
                type="text"
                value={cardHolder}
                onChange={(e) => setCardHolder(e.target.value)}
                placeholder="Cardholder Name"
                className="w-full bg-[#101015] border border-white/10 focus:border-feedo-gold/60 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* 3. Net Banking (COD Removed per Strict Requirement) */}
        <div
          className={`p-4 rounded-3xl border transition-all ${
            paymentMode === 'NETBANKING'
              ? 'bg-[#151520] border-feedo-gold shadow-gold-sm'
              : 'bg-feedo-card border-white/5'
          }`}
        >
          <div
            onClick={() => setPaymentMode('NETBANKING')}
            className="flex items-center justify-between cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-feedo-gold/15 text-feedo-gold flex items-center justify-center">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-white">Net Banking</h3>
                  <span className="text-[9px] font-bold bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded">
                    50+ Banks
                  </span>
                </div>
                <p className="text-xs text-gray-400">HDFC, ICICI, SBI, Axis, Kotak & more</p>
              </div>
            </div>

            <div
              className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                paymentMode === 'NETBANKING'
                  ? 'border-feedo-gold bg-feedo-gold text-black'
                  : 'border-white/20'
              }`}
            >
              {paymentMode === 'NETBANKING' && <div className="w-2 h-2 rounded-full bg-black" />}
            </div>
          </div>

          {paymentMode === 'NETBANKING' && (
            <div className="mt-4 pt-4 border-t border-white/10 space-y-2">
              <p className="text-xs text-gray-300 font-semibold mb-1">Select Your Bank:</p>
              <div className="grid grid-cols-2 gap-2">
                {['HDFC Bank', 'ICICI Bank', 'State Bank of India', 'Axis Bank', 'Kotak Mahindra', 'Punjab National'].map((bank) => (
                  <button
                    key={bank}
                    type="button"
                    onClick={() => setSelectedBank(bank)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all text-left truncate ${
                      selectedBank === bank
                        ? 'bg-feedo-gold text-black border-feedo-gold font-extrabold shadow-sm'
                        : 'bg-white/5 text-gray-300 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    {bank}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

      </div>

      {/* Prominent PAY NOW Button (from sketch 2: [ Pay. ]) */}
      <button
        onClick={handlePayNow}
        disabled={isProcessing}
        className="w-full py-4 rounded-2xl bg-gold-gradient text-black font-extrabold text-base shadow-gold-glow hover:opacity-95 transform active:scale-95 transition-all flex items-center justify-center gap-2"
      >
        {isProcessing ? (
          <>
            <RefreshCw className="w-5 h-5 animate-spin" />
            <span>Authorizing Payment...</span>
          </>
        ) : (
          <>
            <Lock className="w-4 h-4 fill-black" />
            <span>PAY NOW • ₹{finalPayableAmount}</span>
          </>
        )}
      </button>

      {/* Security Footer */}
      <div className="flex items-center justify-center gap-2 text-xs text-gray-400 mt-4">
        <ShieldCheck className="w-4 h-4 text-emerald-400" />
        <span>256-bit Bank Grade Encrypted Payment Gateway</span>
      </div>
    </div>
  );
};

