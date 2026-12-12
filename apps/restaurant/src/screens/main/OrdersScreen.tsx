import React, { useState, useMemo } from 'react';
import { formatFeedoOrderId } from '../../utils/formatOrderId';
import { useApp } from '../../context/AppContext';
import { Order, OrderStatus } from '../../types/order';
import { StatusBadge } from '../../components/common/StatusBadge';
import { VegIndicator } from '../../components/common/VegIndicator';
import {
  Search,
  Bike,
  Eye,
  Utensils,
  Volume2,
  CalendarDays,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { FeedoDispatchAgentModal } from '../../components/chat/FeedoDispatchAgentModal';

type TabType = 'ALL' | 'NEW' | 'PREPARING' | 'READY' | 'PICKED_UP' | 'DELIVERED' | 'CANCELLED';
type DateRange = 'today' | '7days' | '30days' | 'all';

export const OrdersScreen: React.FC = () => {
  const {
    orders,
    setSelectedOrder,
    testOrderSound,
    acceptOrder,
    requestRejectOrder,
    startPreparingOrder,
    markFoodReady,
    isPrototypeMode,
    simulateNewIncomingOrder,
    showToast,
  } = useApp();

  const [activeTab, setActiveTab] = useState<TabType>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateRange, setDateRange] = useState<DateRange>('all');
  const [isDispatchAgentOpen, setIsDispatchAgentOpen] = useState(false);
  const [expandedAddressIds, setExpandedAddressIds] = useState<Set<string>>(new Set());
  const [copiedAddressId, setCopiedAddressId] = useState<string | null>(null);

  const toggleAddressExpand = (orderId: string) => {
    setExpandedAddressIds((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) next.delete(orderId);
      else next.add(orderId);
      return next;
    });
  };

  const handleCopyAddress = (orderId: string, address: string) => {
    navigator.clipboard.writeText(address);
    setCopiedAddressId(orderId);
    showToast('Copied address to clipboard', 'info');
    setTimeout(() => setCopiedAddressId(null), 2000);
  };

  // ── Date-filtered orders ──────────────────────────────────────
  const dateFilteredOrders = useMemo(() => {
    if (dateRange === 'all') return orders;
    return orders; // In prototype mode all sample orders belong to today
  }, [orders, dateRange]);

  // ── Tab-filtered orders ───────────────────────────────────────
  const filteredOrders = useMemo(() => {
    return dateFilteredOrders.filter((order) => {
      let matchesTab = true;
      switch (activeTab) {
        case 'NEW':
          matchesTab = ['PENDING', 'CREATED', 'PAYMENT_CONFIRMED', 'PLACED'].includes(order.status);
          break;
        case 'PREPARING':
          matchesTab = ['CONFIRMED', 'RESTAURANT_ACCEPTED', 'PREPARING'].includes(order.status);
          break;
        case 'READY':
          matchesTab = ['READY_FOR_PICKUP', 'RIDER_ASSIGNED', 'RIDER_ARRIVED', 'PICKUP_VERIFIED'].includes(order.status);
          break;
        case 'PICKED_UP':
          matchesTab = ['PICKED_UP', 'OUT_FOR_DELIVERY'].includes(order.status);
          break;
        case 'DELIVERED':
          matchesTab = order.status === 'DELIVERED';
          break;
        case 'CANCELLED':
          matchesTab = ['REJECTED', 'RESTAURANT_REJECTED', 'CUSTOMER_CANCELLED', 'EXPIRED'].includes(order.status);
          break;
        default:
          matchesTab = true;
      }

      const matchesSearch =
        order.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        formatFeedoOrderId(order.orderNumber || order.id).toLowerCase().includes(searchQuery.toLowerCase()) ||
        order.customer.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        order.items.some((i) => i.name.toLowerCase().includes(searchQuery.toLowerCase()));

      return matchesTab && matchesSearch;
    });
  }, [dateFilteredOrders, activeTab, searchQuery]);

  const getTabCount = (tab: TabType): number => {
    switch (tab) {
      case 'NEW':
        return dateFilteredOrders.filter((o) => ['PENDING', 'CREATED', 'PAYMENT_CONFIRMED', 'PLACED'].includes(o.status)).length;
      case 'PREPARING':
        return dateFilteredOrders.filter((o) => ['CONFIRMED', 'RESTAURANT_ACCEPTED', 'PREPARING'].includes(o.status)).length;
      case 'READY':
        return dateFilteredOrders.filter((o) => ['READY_FOR_PICKUP', 'RIDER_ASSIGNED', 'RIDER_ARRIVED', 'PICKUP_VERIFIED'].includes(o.status)).length;
      case 'PICKED_UP':
        return dateFilteredOrders.filter((o) => ['PICKED_UP', 'OUT_FOR_DELIVERY'].includes(o.status)).length;
      case 'DELIVERED':
        return dateFilteredOrders.filter((o) => o.status === 'DELIVERED').length;
      case 'CANCELLED':
        return dateFilteredOrders.filter((o) => ['CANCELLED', 'REJECTED', 'RESTAURANT_REJECTED', 'CUSTOMER_CANCELLED', 'EXPIRED'].includes(o.status)).length;
      default:
        return dateFilteredOrders.length;
    }
  };

  const tabs: { id: TabType; label: string }[] = [
    { id: 'ALL',       label: 'All Orders'       },
    { id: 'NEW',       label: 'New'              },
    { id: 'PREPARING', label: 'Preparing'        },
    { id: 'READY',     label: 'Food Ready'       },
    { id: 'PICKED_UP', label: 'Out for Delivery' },
    { id: 'DELIVERED', label: 'Delivered'        },
    { id: 'CANCELLED', label: 'Cancelled'        },
  ];

  return (
    <div className="space-y-6 animate-in fade-in pb-24 md:pb-8">

      {/* ── Top Bar & Actions ────────────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#EAE4D3] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[#B8860B] uppercase tracking-wider">Kitchen Display System</span>
            <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37]" />
            <span className="text-xs text-[#8C8C8C]">{filteredOrders.length} showing</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-[#1A1A1A] font-heading mt-0.5">
            Orders Hub & Dispatch
          </h1>
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          <button
            onClick={() => setIsDispatchAgentOpen(true)}
            className="py-2 px-3.5 bg-[#1A1A1A] hover:bg-[#2C2C2C] text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-2 cursor-pointer transition-all active:scale-95"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>AI Dispatch</span>
          </button>

          <button
            onClick={testOrderSound}
            title="Test Order Alert Sound"
            className="py-2 px-3 bg-[#F8F5EC] hover:bg-[#EAE4D3]/50 text-[#B8860B] border border-[#EAE4D3] font-bold text-xs rounded-xl shadow-2xs flex items-center gap-1.5 cursor-pointer transition-all"
          >
            <Volume2 className="w-4 h-4 text-[#B8860B]" />
            <span className="hidden xs:inline">Chime</span>
          </button>

          {isPrototypeMode && (
            <button
              onClick={simulateNewIncomingOrder}
              className="py-2 px-3.5 bg-[#D4AF37] hover:bg-[#B8860B] text-white font-bold text-xs rounded-xl shadow-xs transition-all active:scale-95 cursor-pointer"
            >
              + New Order
            </button>
          )}
        </div>
      </div>

      {/* ── Status Filter Tabs (Horizontally Scrollable) ────────────────────── */}
      <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-[#EAE4D3] shadow-xs space-y-3">
        {/* Search Input */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by Order ID, customer name, or dish..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-[#F8F5EC] border border-[#EAE4D3] rounded-xl text-xs font-semibold text-[#1A1A1A] placeholder-[#8C8C8C] focus:bg-white focus:outline-none focus:border-[#D4AF37] transition-all"
          />
        </div>

        {/* Status Filter Pills Bar */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          {tabs.map((tab) => {
            const count = getTabCount(tab.id);
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-2 cursor-pointer shrink-0 ${
                  isActive
                    ? 'bg-[#D4AF37] text-white shadow-xs'
                    : 'bg-[#F8F5EC] text-[#5C5C5C] hover:text-[#1A1A1A] border border-[#EAE4D3]'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold tabular-nums ${
                  isActive ? 'bg-white text-[#B8860B]' : 'bg-[#EAE4D3] text-[#1A1A1A]'
                }`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Responsive Orders Grid ─────────────────────────────────────────── */}
      {/* Mobile: 1 column (grid-cols-1)                                          */}
      {/* Tablet: 2 columns (md:grid-cols-2)                                       */}
      {/* Desktop: 3 columns (lg:grid-cols-3)                                      */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-[#EAE4D3] shadow-xs space-y-3">
          <Utensils className="w-12 h-12 text-[#8C8C8C]/40 mx-auto" />
          <h3 className="text-base font-bold text-[#1A1A1A] font-heading">No orders in this queue</h3>
          <p className="text-xs text-[#5C5C5C] max-w-sm mx-auto">
            {searchQuery
              ? `No matching orders found for "${searchQuery}".`
              : 'Kitchen queue is clear for the selected status filter.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {filteredOrders.map((order) => {
            const isAddressExpanded = expandedAddressIds.has(order.id);
            const isAddressCopied = copiedAddressId === order.id;

            return (
              <div
                key={order.id}
                className="bg-white rounded-2xl p-4 sm:p-5 border border-[#EAE4D3] hover:border-[#D4AF37] shadow-xs hover:shadow-md transition-all flex flex-col justify-between space-y-4 min-w-0"
              >
                <div>
                  {/* 1. Header Row: Order ID + Time on Left, Full Status Badge on Right */}
                  <div className="flex items-center justify-between border-b border-[#EAE4D3] pb-3 mb-3 gap-2">
                    <div className="min-w-0 flex-1">
                      <span className="text-base font-black font-heading text-[#1A1A1A] tracking-tight block">
                        #{formatFeedoOrderId(order.orderNumber || order.id)}
                      </span>
                      <span className="text-[11px] text-[#8C8C8C] tabular-nums font-mono">
                        {order.createdAt}
                      </span>
                    </div>
                    <div className="flex-shrink-0 whitespace-nowrap">
                      <StatusBadge status={order.status} size="sm" />
                    </div>
                  </div>

                  {/* 2. Customer Section: Name + Masked Phone, Truncated Address */}
                  <div className="mb-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs sm:text-sm font-bold text-[#1A1A1A] truncate">
                        {order.customer.name}
                      </h4>
                      <span className="text-xs text-[#5C5C5C] font-mono shrink-0 tabular-nums">
                        {order.customer.phoneMasked}
                      </span>
                    </div>

                    <div className="flex items-start justify-between gap-2 text-xs text-[#5C5C5C] bg-[#F8F5EC] rounded-xl p-2.5 border border-[#EAE4D3]">
                      <p className={`flex-1 min-w-0 ${isAddressExpanded ? 'break-words' : 'truncate'}`} title={order.customer.address}>
                        {order.customer.address}
                      </p>
                      <div className="flex items-center gap-1 shrink-0 pl-1">
                        <button
                          type="button"
                          onClick={() => toggleAddressExpand(order.id)}
                          className="text-[#B8860B] hover:text-[#92400e] text-[11px] font-bold cursor-pointer hover:underline flex items-center gap-0.5"
                        >
                          {isAddressExpanded ? (
                            <><span>Less</span><ChevronUp size={12} /></>
                          ) : (
                            <><span>More</span><ChevronDown size={12} /></>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyAddress(order.id, order.customer.address)}
                          title="Copy address"
                          className="p-1 rounded hover:bg-[#EAE4D3]/60 text-[#8C8C8C] hover:text-[#1A1A1A] cursor-pointer transition-colors"
                        >
                          {isAddressCopied ? (
                            <Check size={12} className="text-emerald-600" />
                          ) : (
                            <Copy size={12} />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* 3. Itemized Order Box: 2-column row per item */}
                  <div className="bg-[#F8F5EC] rounded-xl p-3 space-y-2 mb-3 border border-[#EAE4D3]">
                    <div className="space-y-1.5">
                      {order.items.map((it) => (
                        <div key={it.id} className="flex items-center justify-between text-xs gap-2">
                          <div className="flex items-center gap-1.5 min-w-0 flex-1">
                            <VegIndicator isVeg={it.isVeg} size="sm" />
                            <span className="font-semibold text-[#1A1A1A] truncate" title={`${it.quantity} × ${it.name}`}>
                              {it.quantity} × {it.name}
                            </span>
                          </div>
                          <span className="font-bold text-[#1A1A1A] shrink-0 tabular-nums font-mono">
                            ₹{it.price * it.quantity}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Special Instructions: Full-width amber callout */}
                    {order.specialInstructions && (
                      <div className="pt-2 mt-1 border-t border-[#EAE4D3]">
                        <div className="bg-amber-50 border-l-4 border-amber-400 p-2.5 rounded-r-lg text-amber-900 text-[11px] leading-snug">
                          <span className="font-bold">Instructions: </span>
                          <span className="italic">"{order.specialInstructions}"</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Cancellation Alert if Cancelled */}
                  {['RESTAURANT_REJECTED', 'CUSTOMER_CANCELLED', 'EXPIRED'].includes(order.status) && (
                    <div className="bg-rose-50 rounded-xl p-2.5 mb-3 border border-rose-200">
                      <p className="text-xs font-bold text-rose-700">
                        {order.status === 'RESTAURANT_REJECTED' ? 'Rejected by Restaurant' : 'Order Cancelled'}
                      </p>
                      {order.rejectionReason && (
                        <p className="text-[11px] text-rose-600 mt-0.5">Reason: {order.rejectionReason}</p>
                      )}
                    </div>
                  )}

                  {/* 4. Rider Assignment Bar: Clean full-width rider pill */}
                  {order.rider && (
                    <div className="flex items-center justify-between p-2.5 bg-indigo-50/80 rounded-xl border border-indigo-100 text-xs text-indigo-950 mb-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-6 h-6 rounded-lg bg-indigo-100 flex items-center justify-center shrink-0">
                          <Bike className="w-3.5 h-3.5 text-indigo-700" />
                        </div>
                        <span className="font-bold truncate">{order.rider.name}</span>
                      </div>
                      <span className="font-mono font-bold text-[11px] shrink-0 bg-white px-2 py-0.5 rounded border border-indigo-200 tabular-nums">
                        {order.rider.vehicleNumber}
                      </span>
                    </div>
                  )}
                </div>

                {/* 5. Action Footer: Total + State-Specific CTA */}
                <div className="pt-3 border-t border-[#EAE4D3] space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#5C5C5C] font-medium">Bill Total</span>
                    <span className="font-heading font-black text-[#1A1A1A] text-base tabular-nums">
                      ₹{order.total}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedOrder(order)}
                      className="py-2.5 px-3 bg-[#F8F5EC] hover:bg-[#EAE4D3]/70 text-[#1A1A1A] text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer border border-[#EAE4D3] shrink-0 h-11"
                    >
                      <Eye className="w-4 h-4 text-[#8C8C8C]" />
                      <span className="hidden xs:inline">Details</span>
                    </button>

                    {/* New Order: Reject & Confirm (Swiggy/Zomato style) */}
                    {['PENDING', 'CREATED', 'PAYMENT_CONFIRMED', 'PLACED'].includes(order.status) && (
                      <>
                        <button
                          type="button"
                          onClick={() => requestRejectOrder(order.id)}
                          className="h-11 py-2 px-3 bg-white hover:bg-red-50 text-red-600 border border-red-200 text-xs font-bold rounded-xl transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1 shrink-0"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>Reject</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => acceptOrder(order.id)}
                          className="flex-1 h-11 py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Confirm</span>
                        </button>
                      </>
                    )}

                    {/* Confirmed: Start Preparing */}
                    {['CONFIRMED', 'RESTAURANT_ACCEPTED'].includes(order.status) && (
                      <button
                        type="button"
                        onClick={() => startPreparingOrder(order.id)}
                        className="flex-1 h-11 py-2 px-3 bg-[#D4AF37] hover:bg-[#B8860B] text-white text-xs font-bold rounded-xl shadow-xs transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1"
                      >
                        <Utensils className="w-4 h-4" />
                        <span>Start Preparing</span>
                      </button>
                    )}

                    {/* Preparing: Order Prepared / Ready for Pickup */}
                    {order.status === 'PREPARING' && (
                      <button
                        type="button"
                        onClick={() => markFoodReady(order.id)}
                        className="flex-1 h-11 py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Order Prepared</span>
                      </button>
                    )}

                    {/* Food Ready or Rider Assigned: Verify Handover */}
                    {['READY_FOR_PICKUP', 'RIDER_ASSIGNED', 'RIDER_ARRIVED', 'PICKUP_VERIFIED'].includes(order.status) && (
                      <button
                        type="button"
                        onClick={() => setSelectedOrder(order)}
                        className="flex-1 h-11 py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1"
                      >
                        <Bike className="w-4 h-4" />
                        <span>Handed to Rider</span>
                      </button>
                    )}

                    {/* Completed / Delivered */}
                    {order.status === 'DELIVERED' && (
                      <div className="flex-1 h-11 flex items-center justify-center bg-emerald-50 text-emerald-800 text-xs font-bold rounded-xl border border-emerald-200">
                        <span>Delivered ✓</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* AI Dispatch Agent Modal */}
      <FeedoDispatchAgentModal
        isOpen={isDispatchAgentOpen}
        onClose={() => setIsDispatchAgentOpen(false)}
      />
    </div>
  );
};

export default OrdersScreen;
