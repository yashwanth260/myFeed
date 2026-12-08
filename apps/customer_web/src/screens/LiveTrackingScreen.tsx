import React from 'react';
import { useOrders } from '../context/OrderContext';
import { LiveMap } from '../components/tracking/LiveMap';
import { OrderTimeline } from '../components/tracking/OrderTimeline';
import { FeedoCoinIcon } from '../components/common/FeedoCoinIcon';
import { ArrowLeft, Clock, ShoppingBag, MapPin, AlertCircle, RefreshCw, Sparkles } from 'lucide-react';

interface LiveTrackingScreenProps {
  orderId?: string | null;
  onBack: () => void;
}

export const LiveTrackingScreen: React.FC<LiveTrackingScreenProps> = ({ orderId, onBack }) => {
  const { orders, activeOrder, liveRiderLocation, advanceOrderStage, setOrderStage } = useOrders();

  // Find target order or fall back ONLY to active order (never completed/rejected/cancelled)
  const targetOrder = orderId
    ? orders.find((o) => o.id === orderId)
    : activeOrder;

  const isTerminalOrder =
    !targetOrder ||
    targetOrder.status === 'COMPLETED' ||
    targetOrder.status === 'REJECTED' ||
    targetOrder.status === 'CANCELLED' ||
    targetOrder.currentStage === 'DELIVERED';

  if (!targetOrder) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center text-center p-6 pb-28">
        <div className="w-16 h-16 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-gray-500 mb-4">
          <Clock className="w-8 h-8 text-feedo-gold" />
        </div>
        <h2 className="text-lg font-bold text-white">No Live Orders Right Now</h2>
        <p className="text-xs text-gray-400 mt-1 max-w-xs mb-6">
          When you place an order, you can track the live GPS route and 8-stage progress here.
        </p>
        <button
          onClick={onBack}
          className="px-5 py-3 rounded-2xl bg-gold-gradient text-black font-extrabold text-xs shadow-gold-sm"
        >
          Explore Food & Groceries
        </button>
      </div>
    );
  }

  const handleAdvance = () => {
    advanceOrderStage(targetOrder.id);
  };

  const handleReset = () => {
    setOrderStage(targetOrder.id, 'ORDER_PLACED');
  };

  return (
    <div className="pb-32 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between py-3 border-b border-white/5">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            aria-label="Back"
            className="w-10 h-10 rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-300 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black text-white">Live Tracking</h1>
              <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase border ${
                targetOrder.status === 'REJECTED'
                  ? 'bg-red-500/20 text-red-400 border-red-500/30'
                  : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
              }`}>
                {targetOrder.status === 'REJECTED'
                  ? 'Rejected'
                  : targetOrder.currentStage === 'DELIVERED'
                    ? 'Delivered'
                    : 'Live On GPS'}
              </span>
            </div>
            <p className="text-xs text-feedo-gold font-medium">
              Order #{targetOrder.orderNumber} • {targetOrder.restaurantName}
            </p>
          </div>
        </div>
      </div>

      {targetOrder.status === 'REJECTED' && (
        <div className="bg-red-500/15 border border-red-500/40 rounded-3xl p-5 space-y-2 shadow-lg">
          <div className="flex items-center gap-2.5 text-red-400">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <h2 className="text-sm font-black text-white">Your order got rejected by restaurant</h2>
          </div>
          <p className="text-xs text-red-200 font-medium">
            Reason: <span className="font-bold text-white">{targetOrder.rejectionReason || 'Restaurant could not fulfill this order.'}</span>
          </p>
        </div>
      )}

      {targetOrder.status !== 'REJECTED' && targetOrder.deliveryOtp && targetOrder.currentStage !== 'DELIVERED' && (
        <div className="bg-feedo-card border border-feedo-gold/30 rounded-2xl px-4 py-2.5 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-gray-300 uppercase tracking-wider">Delivery Handover PIN</p>
            <p className="text-[11px] text-gray-400">Share this 4-digit PIN with your rider at the door</p>
          </div>
          <span className="text-lg font-black tracking-[0.25em] text-feedo-gold bg-feedo-gold/10 border border-feedo-gold/30 px-3 py-1 rounded-xl">
            {targetOrder.deliveryOtp}
          </span>
        </div>
      )}

      {/* Live Map is ONLY shown for active, non-completed, non-rejected orders */}
      {!isTerminalOrder ? (
        <LiveMap
          currentStage={targetOrder.currentStage}
          orderId={targetOrder.orderNumber || targetOrder.id}
          restaurantName={targetOrder.restaurantName}
          customerAddress={`${targetOrder.deliveryAddress.street}, ${targetOrder.deliveryAddress.city}`}
          partnerName={targetOrder.deliveryPartner?.name}
          partnerPhone={targetOrder.deliveryPartner?.phone}
          restaurantLat={targetOrder.restaurantLat}
          restaurantLng={targetOrder.restaurantLng}
          customerLat={targetOrder.deliveryAddress?.latitude}
          customerLng={targetOrder.deliveryAddress?.longitude}
          liveRiderLat={liveRiderLocation?.orderId === targetOrder.id ? liveRiderLocation.lat : undefined}
          liveRiderLng={liveRiderLocation?.orderId === targetOrder.id ? liveRiderLocation.lng : undefined}
        />
      ) : (
        <div className="bg-feedo-card border border-white/10 rounded-3xl p-5 text-center space-y-1.5">
          <p className="text-sm font-bold text-white">
            {targetOrder.status === 'REJECTED'
              ? 'Live tracking unavailable — Order was rejected'
              : targetOrder.status === 'CANCELLED'
              ? 'Live tracking stopped — Order was cancelled'
              : 'Live tracking ended — Order delivered'}
          </p>
          <p className="text-xs text-gray-400">
            Completed, cancelled, and rejected orders are not tracked on live GPS.
          </p>
        </div>
      )}

      {/* Delivered Coins Celebration Banner */}
      {targetOrder.currentStage === 'DELIVERED' && (
        <div className="bg-gradient-to-r from-emerald-500/20 via-[#132219] to-feedo-card border border-emerald-500/40 rounded-3xl p-4 flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gold-gradient flex items-center justify-center text-black font-black shadow-gold-sm">
              <FeedoCoinIcon className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-black text-white flex items-center gap-1.5">
                Reward Unlocked!
                <Sparkles className="w-3.5 h-3.5 text-feedo-gold" />
              </p>
              <p className="text-[11px] text-emerald-300 font-medium">
                You earned <strong className="text-feedo-gold font-extrabold">{targetOrder.coinsEarned || (targetOrder.itemTotal >= 499 ? 100 : 50)} Feedo Coins</strong> for completing this order.
              </p>
            </div>
          </div>
          <span className="text-[10px] bg-feedo-gold/20 text-feedo-gold font-bold px-2 py-0.5 rounded-full">
            Credited
          </span>
        </div>
      )}

      {/* 2. Order Timeline & Simulation Controls */}
      <OrderTimeline
        timeline={targetOrder.timeline}
        currentStage={targetOrder.currentStage}
        deliveryPartner={targetOrder.deliveryPartner}
        estimatedDeliveryTime={targetOrder.estimatedDeliveryTime}
        onAdvanceStage={handleAdvance}
        onResetOrder={handleReset}
      />

      {/* 3. Items Summary Drawer */}
      <div className="bg-feedo-card border border-white/10 rounded-3xl p-5 space-y-3">
        <h3 className="text-xs font-bold text-gray-300 uppercase tracking-wider pb-2 border-b border-white/10">
          Items in this delivery ({targetOrder.items.length})
        </h3>

        <div className="divide-y divide-white/5">
          {targetOrder.items.map((item) => (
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

        <div className="pt-2 border-t border-white/10 flex justify-between items-center text-xs">
          <span className="text-gray-400">Total Paid (Zero Hidden Charges)</span>
          <span className="font-extrabold text-feedo-gold text-sm">
            ₹{targetOrder.finalAmount}
          </span>
        </div>
      </div>
    </div>
  );
};

