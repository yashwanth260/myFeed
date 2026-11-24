import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  ShoppingBag,
  ChevronRight,
  Zap,
  Clock,
  TrendingUp,
  Search,
  SlidersHorizontal,
  BellRing,
  Volume2,
  VolumeX,
  ArrowRight,
  UtensilsCrossed,
} from 'lucide-react';
import { StatusBadge } from '../../components/common/StatusBadge';
import { OrderFilterModal, DashboardFilterOptions } from '../../components/dashboard/OrderFilterModal';

const QUICK_CATEGORIES = ['All Active', 'New Orders', 'Preparing', 'Ready for Pickup', 'Completed'];

export const DashboardScreen: React.FC = () => {
  const {
    restaurant,
    toggleOnlineStatus,
    orders,
    setSelectedOrder,
    setScreen,
    isAudioUnlocked,
    unlockAudio,
    testOrderSound,
    showToast,
  } = useApp();

  const [activeCategory, setActiveCategory] = useState('All Active');
  const [searchQuery, setSearchQuery] = useState('');
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [filterOptions, setFilterOptions] = useState<DashboardFilterOptions>({
    status: 'ALL',
    sortBy: 'NEWEST',
    dietary: 'ALL',
    paymentMode: 'ALL',
  });

  const hasActiveFilters =
    filterOptions.status !== 'ALL' ||
    filterOptions.sortBy !== 'NEWEST' ||
    filterOptions.dietary !== 'ALL' ||
    filterOptions.paymentMode !== 'ALL';

  // Core order groups
  const newOrders = useMemo(() =>
    orders.filter((o) => ['CREATED', 'PAYMENT_CONFIRMED', 'PLACED'].includes(o.status)),
    [orders]
  );

  const preparingOrders = useMemo(() =>
    orders.filter((o) => ['RESTAURANT_ACCEPTED', 'PREPARING'].includes(o.status)),
    [orders]
  );

  const activeOrders = useMemo(() =>
    orders.filter((o) =>
      ['PLACED', 'PAYMENT_CONFIRMED', 'RESTAURANT_ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'].includes(o.status)
    ),
    [orders]
  );

  const deliveredOrders = useMemo(() => orders.filter((o) => o.status === 'DELIVERED'), [orders]);

  // Today's total revenue calculation
  const totalRevenue = useMemo(() =>
    orders.reduce((sum, o) => {
      if (['RESTAURANT_REJECTED', 'CUSTOMER_CANCELLED', 'EXPIRED'].includes(o.status)) return sum;
      return sum + (Number(o.total) || 0);
    }, 0),
    [orders]
  );

  // Filtered orders for Recent Activity Feed
  const filteredOrders = useMemo(() => {
    let list = orders;

    if (filterOptions.status !== 'ALL') {
      if (filterOptions.status === 'NEW') list = list.filter((o) => ['PLACED', 'PAYMENT_CONFIRMED', 'CREATED'].includes(o.status));
      else if (filterOptions.status === 'PREPARING') list = list.filter((o) => o.status === 'PREPARING');
      else if (filterOptions.status === 'READY') list = list.filter((o) => o.status === 'READY_FOR_PICKUP');
      else if (filterOptions.status === 'COMPLETED') list = deliveredOrders;
      else if (filterOptions.status === 'CANCELLED') list = list.filter((o) => ['RESTAURANT_REJECTED', 'CUSTOMER_CANCELLED'].includes(o.status));
    } else {
      if (activeCategory === 'All Active') list = activeOrders.length > 0 ? activeOrders : orders;
      else if (activeCategory === 'New Orders') list = newOrders;
      else if (activeCategory === 'Preparing') list = preparingOrders;
      else if (activeCategory === 'Ready for Pickup') list = list.filter((o) => o.status === 'READY_FOR_PICKUP');
      else if (activeCategory === 'Completed') list = deliveredOrders;
    }

    if (filterOptions.dietary === 'VEG') {
      list = list.filter((o) => o.items.every((i) => i.isVeg));
    } else if (filterOptions.dietary === 'NON_VEG') {
      list = list.filter((o) => o.items.some((i) => !i.isVeg));
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter((o) =>
        o.id.toLowerCase().includes(q) ||
        o.items.some((i) => i.name.toLowerCase().includes(q)) ||
        o.customer.name.toLowerCase().includes(q)
      );
    }

    return list;
  }, [orders, activeOrders, newOrders, preparingOrders, deliveredOrders, activeCategory, searchQuery, filterOptions]);

  return (
    <div className="space-y-6 animate-in fade-in pb-24 md:pb-8">

      {/* ── Top Bar: Restaurant Name + Status Toggle + Sound Mute ─────────── */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#EAE4D3] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[#B8860B] uppercase tracking-wider">Kitchen Control Center</span>
            <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37]" />
            <span className="text-xs text-[#8C8C8C]">Live Dispatch</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-[#1A1A1A] font-heading mt-0.5">
            {restaurant.restaurantName || 'Lucky Family Restaurant'}
          </h1>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
          {/* Live Store Open / Closed Switch */}
          <button
            type="button"
            onClick={toggleOnlineStatus}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer shadow-2xs active:scale-95 ${
              restaurant.isOnline
                ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                : 'bg-rose-50 text-rose-800 border-rose-300 hover:bg-rose-100'
            }`}
          >
            <span className={`w-2.5 h-2.5 rounded-full ${restaurant.isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
            <span>{restaurant.isOnline ? 'Store Open & Accepting' : 'Store Closed'}</span>
          </button>

          {/* Mute / Audio Toggle */}
          <button
            type="button"
            onClick={async () => {
              if (!isAudioUnlocked) {
                await unlockAudio();
                showToast('🔔 Kitchen alert sounds enabled!', 'success');
              } else {
                testOrderSound();
                showToast('🔔 Played test alert chime', 'info');
              }
            }}
            title={isAudioUnlocked ? 'Sound active (click to test)' : 'Sound muted (click to enable)'}
            className="p-2 bg-[#F8F5EC] hover:bg-[#EAE4D3]/50 text-[#B8860B] border border-[#EAE4D3] rounded-xl transition-colors cursor-pointer"
          >
            {isAudioUnlocked ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-rose-500" />}
          </button>
        </div>
      </div>

      {/* ── Incoming Order Alert Banner (If New Orders Exist) ──────────────── */}
      {newOrders.length > 0 && (
        <div className="bg-gradient-to-r from-amber-50 via-[#FFFBF0] to-amber-50 border-2 border-[#D4AF37] rounded-2xl p-4 shadow-sm animate-pulse-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#D4AF37] text-white flex items-center justify-center shrink-0 shadow-sm">
              <BellRing className="w-5 h-5 animate-bounce" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold uppercase px-2 py-0.5 rounded-md bg-[#D4AF37] text-white">Action Required</span>
                <span className="text-xs font-bold text-amber-900">
                  {newOrders.length} New Incoming Order{newOrders.length > 1 ? 's' : ''}
                </span>
              </div>
              <p className="text-xs text-[#5C5C5C] truncate mt-0.5">
                Orders waiting to be confirmed and sent to kitchen prep.
              </p>
            </div>
          </div>
          <button
            onClick={() => setScreen('orders')}
            className="px-4 py-2 bg-[#D4AF37] hover:bg-[#B8860B] text-white text-xs font-bold rounded-xl shadow-xs transition-all active:scale-95 flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <span>Go to Orders Hub</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ── KPI Summary Grid (2 cols mobile, 4 cols desktop) ────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Card 1: Today's Orders */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#EAE4D3] shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#8C8C8C] uppercase tracking-wider">Today's Orders</span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200/60 flex items-center justify-center text-[#B8860B]">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-[#1A1A1A] font-heading tabular-nums">
            {orders.length}
          </p>
          <p className="text-[11px] text-[#5C5C5C] font-medium">All incoming orders</p>
        </div>

        {/* Card 2: Today's Revenue */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#EAE4D3] shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#8C8C8C] uppercase tracking-wider">Today's Revenue</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200/60 flex items-center justify-center text-emerald-600">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-emerald-700 font-heading tabular-nums">
            ₹{totalRevenue.toLocaleString()}
          </p>
          <p className="text-[11px] text-[#5C5C5C] font-medium">Gross settled volume</p>
        </div>

        {/* Card 3: Active / Preparing */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#EAE4D3] shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#8C8C8C] uppercase tracking-wider">Active Preparing</span>
            <div className="w-8 h-8 rounded-xl bg-orange-50 border border-orange-200/60 flex items-center justify-center text-orange-600">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-orange-700 font-heading tabular-nums">
            {activeOrders.length}
          </p>
          <p className="text-[11px] text-[#5C5C5C] font-medium">In kitchen queue</p>
        </div>

        {/* Card 4: Avg Prep Time */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#EAE4D3] shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#8C8C8C] uppercase tracking-wider">Avg Prep Time</span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-200/60 flex items-center justify-center text-blue-600">
              <Zap className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-blue-700 font-heading tabular-nums">
            22 mins
          </p>
          <p className="text-[11px] text-[#5C5C5C] font-medium">Target: 20 mins</p>
        </div>
      </div>

      {/* ── Search & Filter Bar ────────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl p-4 border border-[#EAE4D3] shadow-xs space-y-3">
        <div className="flex items-center gap-2">
          <div className="flex-1 flex items-center gap-2 bg-[#F8F5EC] border border-[#EAE4D3] rounded-xl px-3.5 py-2.5">
            <Search className="w-4 h-4 text-[#8C8C8C] shrink-0" />
            <input
              type="text"
              placeholder="Search by Order ID, dish name, or customer..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 bg-transparent text-xs text-[#1A1A1A] placeholder-[#8C8C8C] outline-none font-medium"
            />
          </div>
          <button
            type="button"
            onClick={() => setIsFilterModalOpen(true)}
            title="Filter orders"
            className="relative w-10 h-10 flex items-center justify-center bg-[#D4AF37] hover:bg-[#B8860B] rounded-xl shadow-xs shrink-0 transition-all cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4 text-white" />
            {hasActiveFilters && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-[#1A1A1A] border-2 border-white rounded-full" />
            )}
          </button>
        </div>

        {/* Quick Category Filter Pills */}
        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
          {QUICK_CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                activeCategory === cat
                  ? 'bg-[#D4AF37] text-white shadow-xs'
                  : 'bg-[#F8F5EC] text-[#5C5C5C] hover:text-[#1A1A1A] border border-[#EAE4D3]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* ── Recent Activity Feed (Clean Single-Row List Items) ───────────────── */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#EAE4D3] shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-[#EAE4D3] pb-3">
          <div>
            <h2 className="text-base font-black text-[#1A1A1A] font-heading">Recent Kitchen Activity</h2>
            <p className="text-xs text-[#8C8C8C] mt-0.5">Live order feed and dispatch updates</p>
          </div>
          <button
            onClick={() => setScreen('orders')}
            className="text-xs font-bold text-[#B8860B] hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>View All Orders</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {filteredOrders.length === 0 ? (
          <div className="py-12 text-center">
            <UtensilsCrossed className="w-10 h-10 mx-auto mb-2 text-[#8C8C8C]/50" />
            <p className="text-xs font-bold text-[#5C5C5C]">No orders in this view</p>
            <p className="text-[11px] text-[#8C8C8C] mt-0.5">The kitchen queue is clear</p>
          </div>
        ) : (
          <div className="divide-y divide-[#EAE4D3]">
            {filteredOrders.slice(0, 6).map((order) => (
              <div
                key={order.id}
                onClick={() => setSelectedOrder(order)}
                className="py-3.5 flex items-center justify-between gap-3 hover:bg-[#F8F5EC]/60 px-2 rounded-xl transition-colors cursor-pointer group"
              >
                {/* Left: Order ID + Customer + Items */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs sm:text-sm font-bold font-heading text-[#1A1A1A] group-hover:text-[#B8860B]">
                      #{order.id}
                    </span>
                    <span className="text-[10px] text-[#8C8C8C] tabular-nums font-mono">
                      {order.createdAt}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-[#5C5C5C] truncate">
                    {order.customer.name} · <span className="font-normal text-[#8C8C8C]">{order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}</span>
                  </p>
                </div>

                {/* Right: Price + Status Badge */}
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-bold text-xs sm:text-sm text-[#1A1A1A] tabular-nums font-mono">
                    ₹{order.total}
                  </span>
                  <StatusBadge status={order.status} size="sm" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Filter Modal */}
      <OrderFilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        filters={filterOptions}
        onChangeFilters={setFilterOptions}
        onResetFilters={() =>
          setFilterOptions({
            status: 'ALL',
            sortBy: 'NEWEST',
            dietary: 'ALL',
            paymentMode: 'ALL',
          })
        }
        matchingCount={filteredOrders.length}
      />
    </div>
  );
};

export default DashboardScreen;
