import React, { useState } from 'react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useOrders } from '../context/OrderContext';
import { useNotifications } from '../context/NotificationContext';
import { referralService } from '../services/referralService';
import { refreshCustomerTokenIfNeeded } from '../services/api';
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
  const [paymentError, setPaymentError] = useState('');

  const getApiBaseUrl = () => {
    const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
    const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
    return (
      (import.meta as any).env?.VITE_API_URL ||
      (import.meta as any).env?.VITE_API_BASE_URL ||
      (isHttps ? '/api/v1' : `http://${host}:4000/api/v1`)
    );
  };

  const finalizeOrderAfterPayment = async (razorpayPaymentId?: string) => {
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
      paymentMethod: paymentMode,
    });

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

    addNotification({
      title: 'Order Placed Successfully! 🎉',
      message: deliveryBenefit === 'FIRST_ORDER'
        ? `Order #${newOrder.id} placed with FIRST ORDER FREE DELIVERY! Welcome to Feedo.`
        : deliveryBenefit === 'REFERRAL_REWARD'
        ? `Order #${newOrder.id} placed with REFERRAL FREE DELIVERY reward!`
        : `Order #${newOrder.id} confirmed. Restaurant & delivery partner notified.`,
      type: 'order',
      orderId: newOrder.id,
    });

    clearCart();
    setIsProcessing(false);
    onPaymentSuccess(newOrder.id);
  };

  const handlePayNow = async () => {
    setPaymentError('');
    setIsProcessing(true);

    try {
      const amountPaise = Math.max(100, Math.round(finalPayableAmount * 100));
      const apiBase = getApiBaseUrl();

      let token = await refreshCustomerTokenIfNeeded();
      if (!token && (user?.email || user?.phone)) {
        try {
          const authRes = await fetch(`${apiBase}/auth/google-session`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: user?.email || `${(user?.phone || '').replace(/\D/g, '')}@feedo.app`,
              fullName: user?.name || 'Feedo Customer',
              phone: user?.phone || '',
              role: 'CUSTOMER',
            }),
          });
          if (authRes.ok) {
            const authJson = await authRes.json();
            const authData = authJson?.data ?? authJson;
            if (authData?.accessToken) {
              token = authData.accessToken;
              window.localStorage.setItem('feedo_customer_token', authData.accessToken);
              if (authData.refreshToken) {
                window.localStorage.setItem('feedo_customer_refresh_token', authData.refreshToken);
              }
            }
          }
        } catch {}
      }

      const authHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };

      // Step 1: Create Razorpay Order on backend
      const orderRes = await fetch(`${apiBase}/create-order`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt: `feedo_${Date.now()}`,
        }),
      });

      const orderJson = await orderRes.json();
      if (!orderRes.ok) {
        throw new Error(orderJson?.message || 'Unable to initiate Razorpay order');
      }
      const rzpOrderData = orderJson?.data ?? orderJson;
      const rzpKey = (import.meta as any).env?.VITE_RAZORPAY_KEY_ID || rzpOrderData?.keyId;

      if (!(window as any).Razorpay || !rzpOrderData?.order_id || !rzpKey) {
        throw new Error('Razorpay Checkout SDK failed to load. Please refresh and try again.');
      }

      // Step 2: Open Razorpay Standard Checkout modal
      const options = {
        key: rzpKey,
        amount: rzpOrderData.amount,
        currency: rzpOrderData.currency || 'INR',
        name: 'Feedo',
        description: restaurantName ? `Order from ${restaurantName}` : 'Feedo Order Payment',
        order_id: rzpOrderData.order_id,
        prefill: {
          name: user?.name || 'Customer',
          contact: user?.phone || '',
          email: user?.email || '',
        },
        theme: { color: '#D4AF37' },
        modal: {
          ondismiss: () => {
            setIsProcessing(false);
            setPaymentError('Payment was cancelled. You can try again whenever ready.');
          },
        },
        handler: async (response: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => {
          try {
            // Step 3: Verify HMAC-SHA256 signature on backend
            const latestToken = (await refreshCustomerTokenIfNeeded()) || token;
            const verifyRes = await fetch(`${apiBase}/verify-payment`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(latestToken ? { Authorization: `Bearer ${latestToken}` } : {}),
              },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });
            const verifyJson = await verifyRes.json();
            if (!verifyRes.ok) {
              throw new Error(verifyJson?.message || 'Payment signature verification failed');
            }
            await finalizeOrderAfterPayment(response.razorpay_payment_id);
          } catch (err: any) {
            setIsProcessing(false);
            setPaymentError(err?.message || 'Payment verification failed. Amount not captured.');
          }
        },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.on('payment.failed', (resp: any) => {
        setIsProcessing(false);
        setPaymentError(resp?.error?.description || 'Payment failed in Razorpay Checkout. Please retry.');
      });
      rzp.open();
    } catch (err: any) {
      setIsProcessing(false);
      setPaymentError(err?.message || 'Payment processing failed. Please try again.');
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

      {paymentError && (
        <div className="mb-4 p-3 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 font-semibold">
          {paymentError}
        </div>
      )}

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

