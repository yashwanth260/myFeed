import React, { useState } from 'react';
import { useOrders } from '../context/OrderContext';
import { useCart } from '../context/CartContext';
import { Order } from '../types';
import {
  ArrowLeft,
  Clock,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Navigation,
  Eye,
  ShoppingBag,
  Sparkles,
  Receipt
} from 'lucide-react';

interface MyOrdersScreenProps {
  onBack: () => void;
  onTrackOrder: (orderId: string) => void;
  onNavigateToCart: () => void;
}

export const MyOrdersScreen: React.FC<MyOrdersScreenProps> = ({
  onBack,
  onTrackOrder,
  onNavigateToCart
}) => {
  const { orders } = useOrders();
  const { addItem, clearCart } = useCart();
  const [tab, setTab] = useState<'ACTIVE' | 'COMPLETED' | 'CANCELLED'>('ACTIVE');
  const [selectedReceipt, setSelectedReceipt] = useState<Order | null>(null);

  const filteredOrders = orders.filter((o) => {
    if (tab === 'ACTIVE') return o.status === 'ACTIVE';
    if (tab === 'COMPLETED') return o.status === 'COMPLETED';
    if (tab === 'CANCELLED') return o.status === 'CANCELLED' || o.status === 'REJECTED';
    return true;
  });

  const handleReorder = (order: Order) => {
    clearCart();
    order.items.forEach((item) => {
      addItem({
        productId: item.productId,
        name: item.name,
        price: item.price,
        image: item.image,
        category: item.category,
        restaurantId: item.restaurantId,
        restaurantName: item.restaurantName,
        unitOrType: item.unitOrType
      });
    });
    onNavigateToCart();
  };

  return (
    <div className="pb-32 space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3 py-3 border-b border-white/5">
        <button
          onClick={onBack}
          aria-label="Back"
          className="w-10 h-10 rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-300 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-xl font-black text-white">My Orders</h1>
          <p className="text-xs text-feedo-muted">View past and current order history</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 p-1 bg-[#121217] rounded-2xl border border-white/10">
        {[
          { id: 'ACTIVE', label: 'Active Orders' },
          { id: 'COMPLETED', label: 'Completed' },
          { id: 'CANCELLED', label: 'Cancelled' }
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as any)}
            className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all ${
              tab === t.id
                ? 'bg-feedo-gold text-black shadow-gold-sm'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Orders List */}
      <div className="space-y-4">
        {filteredOrders.length > 0 ? (
          filteredOrders.map((order) => {
            const isActive = order.status === 'ACTIVE';
            const isCompleted = order.status === 'COMPLETED';

            return (
              <div
                key={order.id}
                className="bg-feedo-card border border-white/10 rounded-3xl p-5 space-y-4 shadow-lg"
              >
                {/* Order Top Bar */}
                <div className="flex items-center justify-between pb-3 border-b border-white/10">
                  <div>
                    <h3 className="text-base font-extrabold text-white">
                      {order.restaurantName}
                    </h3>
                    <p className="text-xs text-feedo-gold font-medium">
                      Order #{order.orderNumber}
                    </p>
                  </div>

                  <span
                    className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full border ${
                      isActive
                        ? 'bg-amber-500/20 text-amber-400 border-amber-500/40 animate-pulse'
                        : isCompleted
                        ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                        : 'bg-red-500/20 text-red-400 border-red-500/40'
                    }`}
                  >
                    {isActive
                      ? order.currentStage.replace(/_/g, ' ')
                      : order.status === 'REJECTED'
                        ? 'Rejected by Restaurant'
                        : order.status}
                  </span>
                </div>

                {order.status === 'REJECTED' && (
                  <div className="bg-red-500/10 border border-red-500/30 rounded-2xl px-3.5 py-2.5 text-xs text-red-300">
                    <p className="font-bold text-red-200">Your order got rejected by restaurant</p>
                    {order.rejectionReason && (
                      <p className="text-[11px] text-red-300 mt-0.5">Reason: {order.rejectionReason}</p>
                    )}
                  </div>
                )}

                {/* Items Summary */}
                <div className="space-y-1.5 text-xs text-gray-300">
                  {order.items.map((item) => (
                    <div key={item.id} className="flex justify-between">
                      <span>
                        <strong className="text-white">{item.quantity}x</strong> {item.name}
                      </span>
                      <span className="font-semibold text-white">
                        ₹{item.price * item.quantity}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Footer Bar with Date & Total */}
                <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs">
                  <span className="text-gray-400">
                    {new Date(order.createdAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric'
                    })}
                  </span>

                  <div>
                    <span className="text-gray-400 mr-2">Total Paid:</span>
                    <span className="text-base font-black text-feedo-gold">
                      ₹{order.finalAmount}
                    </span>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex gap-2 pt-1">
                  {isActive ? (
                    <button
                      onClick={() => onTrackOrder(order.id)}
                      className="flex-1 py-2.5 rounded-xl bg-gold-gradient text-black font-extrabold text-xs shadow flex items-center justify-center gap-1.5"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      <span>Live Track</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => handleReorder(order)}
                      className="flex-1 py-2.5 rounded-xl bg-gold-gradient text-black font-extrabold text-xs shadow flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reorder Items</span>
                    </button>
                  )}

                  <button
                    onClick={() => setSelectedReceipt(order)}
                    className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white font-bold text-xs border border-white/10 flex items-center gap-1.5"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    <span>Receipt</span>
                  </button>
                </div>
              </div>
            );
          })
        ) : (
          <div className="text-center py-16 px-4 bg-feedo-card rounded-3xl border border-white/5">
            <ShoppingBag className="w-12 h-12 text-gray-600 mx-auto mb-3" />
            <h3 className="text-base font-bold text-white">No {tab.toLowerCase()} orders found</h3>
            <p className="text-xs text-gray-400 mt-1 max-w-xs mx-auto">
              Your orders will show up here as soon as they are placed and confirmed.
            </p>
          </div>
        )}
      </div>

      {/* Invoice / Receipt Modal */}
      {selectedReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md">
          <div className="relative w-full max-w-md bg-feedo-card border border-feedo-gold/30 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden rounded-3xl">
              <img
                src="/images/feedo-logo.png"
                alt=""
                className="w-44 h-auto max-h-44 object-contain opacity-[0.08]"
              />
            </div>
            <div className="relative z-10 flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <img
                  src="/images/feedo-logo.png"
                  alt="Feedo"
                  className="h-9 w-auto max-w-[44px] object-contain"
                />
                <div>
                  <h3 className="text-base font-black text-white">Feedo Tax Invoice</h3>
                  <p className="text-xs text-feedo-gold font-medium">#{selectedReceipt.orderNumber}</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedReceipt(null)}
                className="text-xs text-gray-400 hover:text-white"
              >
                ✕ Close
              </button>
            </div>

            <div className="text-xs space-y-2 text-gray-300">
              <div className="flex justify-between">
                <span className="text-gray-400">Date:</span>
                <span className="text-white">{new Date(selectedReceipt.createdAt).toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Merchant:</span>
                <span className="text-white font-bold">{selectedReceipt.restaurantName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Customer:</span>
                <span className="text-white">Feedo Customer</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Delivered To:</span>
                <span className="text-white truncate max-w-[200px]">
                  {selectedReceipt.deliveryAddress.street}
                </span>
              </div>
            </div>

            <div className="pt-2 border-t border-white/10 space-y-1.5 text-xs text-gray-300">
              <div className="flex justify-between">
                <span>Items Subtotal:</span>
                <span>₹{selectedReceipt.itemTotal}</span>
              </div>
              <div className="flex justify-between">
                <span>Delivery Charges:</span>
                <span>₹{selectedReceipt.deliveryFee}</span>
              </div>
              <div className="flex justify-between">
                <span>Platform & Packaging:</span>
                <span className="text-emerald-400 font-bold">₹0 (Free)</span>
              </div>
              {selectedReceipt.discount > 0 && (
                <div className="flex justify-between text-emerald-400 font-bold">
                  <span>Discount:</span>
                  <span>-₹{selectedReceipt.discount}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-black text-feedo-gold pt-2 border-t border-white/10">
                <span>Total Amount Paid:</span>
                <span>₹{selectedReceipt.finalAmount}</span>
              </div>
            </div>

            <button
              onClick={() => setSelectedReceipt(null)}
              className="w-full py-2.5 rounded-xl bg-gold-gradient text-black font-extrabold text-xs"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

