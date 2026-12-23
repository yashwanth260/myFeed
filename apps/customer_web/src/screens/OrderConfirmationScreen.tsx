import React, { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { useOrders } from '../context/OrderContext';
import { FeedoCoinIcon } from '../components/common/FeedoCoinIcon';
import {
  CheckCircle2,
  Clock,
  MapPin,
  ArrowRight,
  Home,
  Sparkles,
  ShoppingBag,
  Share2,
  ArrowLeft
} from 'lucide-react';

interface OrderConfirmationScreenProps {
  orderId: string;
  onTrackOrder: (orderId: string) => void;
  onBackToHome: () => void;
}

export const OrderConfirmationScreen: React.FC<OrderConfirmationScreenProps> = ({
  orderId,
  onTrackOrder,
  onBackToHome
}) => {
  const { getOrderById, activeOrder, orders } = useOrders();
  const order =
    getOrderById(orderId) ||
    (activeOrder && (activeOrder.id === orderId || activeOrder.orderNumber === orderId)
      ? activeOrder
      : undefined) ||
    orders[0];

  useEffect(() => {
    // Fire festive celebration confetti!
    try {
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#D4AF37', '#F5D061', '#FFFFFF', '#10B981']
      });
    } catch {}
  }, []);

  return (
    <div className="min-h-[85vh] flex flex-col justify-between items-center py-6 pb-28 text-center">
      
      {/* Top Animation & Heading */}
      <div className="w-full max-w-md space-y-4">
        <div className="flex items-center justify-start">
          <button
            type="button"
            onClick={onBackToHome}
            aria-label="Go Back"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-gray-200 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
        </div>
        {/* Animated Feedo Logo Badge with Success Indicator */}
        <div className="relative w-28 h-28 mx-auto flex items-center justify-center">
          <div className="absolute inset-0 bg-feedo-gold/30 rounded-full blur-xl animate-pulse" />
          <div className="relative w-full h-full rounded-3xl bg-[#14141B] border border-feedo-gold/50 flex items-center justify-center p-3 shadow-gold-glow">
            <img src="/images/feedo-logo.png" alt="Feedo Official Logo" className="w-16 h-16 object-contain" />
            <div className="absolute -bottom-2 -right-2 w-8 h-8 rounded-full bg-emerald-500 text-black flex items-center justify-center shadow-lg border-2 border-black">
              <CheckCircle2 className="w-5 h-5 stroke-[3]" />
            </div>
          </div>
        </div>

        <div>
          <span className="text-xs uppercase tracking-widest text-feedo-gold font-bold flex items-center justify-center gap-1">
            <Sparkles className="w-3.5 h-3.5" />
            Payment Successful
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-white mt-1">
            Order Confirmed!
          </h1>
          <p className="text-xs text-gray-400 mt-1 max-w-xs mx-auto">
            Your order has been received and sent to the kitchen / store.
          </p>
        </div>

        {/* Order Details Card */}
        <div className="bg-feedo-card border border-feedo-gold/30 rounded-3xl p-5 text-left space-y-3.5 shadow-gold-sm">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <div>
              <p className="text-[10px] text-gray-400 uppercase font-bold tracking-wider">
                Order Number
              </p>
              <p className="text-base font-black text-feedo-gold">
                #{order?.orderNumber || orderId}
              </p>
            </div>

            <div className="text-right">
              <span className="text-[10px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded-full font-bold">
                PAID VIA {order?.paymentMethod || 'UPI'}
              </span>
            </div>
          </div>

          <div className="space-y-2 text-xs text-gray-300">
            <div className="flex justify-between">
              <span className="text-gray-400">Store / Kitchen:</span>
              <span className="font-bold text-white">{order?.restaurantName || 'Feedo Partner'}</span>
            </div>

            <div className="flex justify-between">
              <span className="text-gray-400">Total Items:</span>
              <span className="font-semibold text-white">{order?.items.length || 1} items</span>
            </div>

            {order?.coinsRedeemed && order.coinsRedeemed > 0 && (
              <div className="flex justify-between text-feedo-gold font-bold">
                <span className="flex items-center gap-1">
                  <FeedoCoinIcon className="w-4 h-4" />
                  Feedo Coins Redeemed:
                </span>
                <span>-{order.coinsRedeemed}c (-₹{order.coinDiscount?.toFixed(2) || '0.00'})</span>
              </div>
            )}

            <div className="flex justify-between">
              <span className="text-gray-400">Total Paid:</span>
              <span className="font-bold text-feedo-gold text-sm">₹{order?.finalAmount || 0}</span>
            </div>

            <div className="flex justify-between items-center pt-2 border-t border-white/5">
              <span className="text-gray-400 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-feedo-gold" />
                <span>Estimated Delivery:</span>
              </span>
              <span className="font-extrabold text-emerald-400">
                {order?.estimatedDeliveryTime || '20-25 mins'}
              </span>
            </div>
          </div>
        </div>

        {/* Feedo Coins Earning Banner */}
        <div className="bg-gradient-to-r from-amber-500/15 via-[#1A1A22] to-amber-500/15 border border-feedo-gold/30 rounded-2xl p-3.5 flex items-center justify-between text-left">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gold-gradient flex items-center justify-center text-black font-black shadow-gold-sm">
              <FeedoCoinIcon className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-black text-white">
                +{((order?.itemTotal || 0) - (order?.discount || 0)) >= 499 ? 100 : 50} Feedo Coins Incoming!
              </p>
              <p className="text-[10px] text-gray-300">
                Will be automatically credited upon delivery.
              </p>
            </div>
          </div>
          <span className="text-[10px] font-bold text-feedo-gold bg-feedo-gold/15 px-2 py-0.5 rounded-full">
            100c = ₹2
          </span>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="w-full max-w-md space-y-3 pt-6">
        <button
          onClick={() => onTrackOrder(orderId)}
          className="w-full py-4 rounded-2xl bg-gold-gradient text-black font-extrabold text-sm shadow-gold-glow hover:opacity-95 transform active:scale-95 transition-all flex items-center justify-center gap-2"
        >
          <span>Live Track Order</span>
          <ArrowRight className="w-4 h-4" />
        </button>

        <button
          onClick={onBackToHome}
          className="w-full py-3.5 rounded-2xl bg-white/5 hover:bg-white/10 text-white border border-white/10 font-bold text-xs flex items-center justify-center gap-2 transition-colors"
        >
          <Home className="w-4 h-4" />
          <span>Back to Home</span>
        </button>
      </div>

    </div>
  );
};

