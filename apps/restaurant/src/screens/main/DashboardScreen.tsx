import React, { useMemo, useState } from 'react';
import { formatFeedoOrderId } from '../../utils/formatOrderId';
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
  ArrowRight,
  UtensilsCrossed,
  Heart,
} from 'lucide-react';
import { StatusBadge } from '../../components/common/StatusBadge';
import { OrderFilterModal, DashboardFilterOptions } from '../../components/dashboard/OrderFilterModal';

const QUICK_CATEGORIES = ['All Active', 'New Orders', 'Preparing', 'Ready for Pickup', 'Completed'];

export const DashboardScreen: React.FC = () => {
  const {
    restaurant,
    orders,
    setSelectedOrder,
    setScreen,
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
    orders.filter((o) => ['PENDING', 'CREATED', 'PAYMENT_CONFIRMED', 'PLACED'].includes(o.status)),
    [orders]
  );

  const preparingOrders = useMemo(() =>
    orders.filter((o) => ['CONFIRMED', 'RESTAURANT_ACCEPTED', 'PREPARING'].includes(o.status)),
    [orders]
  );

  const activeOrders = useMemo(() =>
    orders.filter((o) =>
      ['PENDING', 'CONFIRMED', 'PLACED', 'PAYMENT_CONFIRMED', 'RESTAURANT_ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'].includes(o.status)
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
      if (filterOptions.status === 'NEW') list = list.filter((o) => ['PENDING', 'PLACED', 'PAYMENT_CONFIRMED', 'CREATED'].includes(o.status));
      else if (filterOptions.status === 'PREPARING') list = list.filter((o) => ['CONFIRMED', 'RESTAURANT_ACCEPTED', 'PREPARING'].includes(o.status));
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

      {/* ── Top Bar: Restaurant Name ─────────── */}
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
            15 mins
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
                      #{formatFeedoOrderId(order.orderNumber || order.id)}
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

      {/* ── Brand Slogan Footer (No box, exact metallic design adapted for light UI) ── */}
      <footer className="pt-4 pb-6 px-1">
        <div className="w-72 sm:w-80 select-none">
          <div className="font-heading font-black tracking-[-0.045em] leading-[0.88] text-[3.35rem] sm:text-[3.85rem]">
            <span
              className="block bg-clip-text text-transparent drop-shadow-[0_1px_1px_rgba(120,80,0,0.22)]"
              style={{
                backgroundImage:
                  'linear-gradient(135deg, #D99B07 0%, #FFE066 28%, #C98A04 52%, #F7C948 76%, #A66E00 100%)',
              }}
            >
              Eat
            </span>
            <span
              className="block bg-clip-text text-transparent drop-shadow-[0_1px_1px_rgba(120,80,0,0.22)]"
              style={{
                backgroundImage:
                  'linear-gradient(135deg, #C98A04 0%, #FFE066 34%, #B87B00 58%, #F4C430 82%, #9A6400 100%)',
              }}
            >
              happy.
            </span>
            <span
              className="block bg-clip-text text-transparent drop-shadow-[0_1px_1px_rgba(120,10,10,0.22)] mt-1"
              style={{
                backgroundImage:
                  'linear-gradient(135deg, #B80C18 0%, #F03E47 32%, #990812 56%, #E0242E 80%, #7A040C 100%)',
              }}
            >
              Live
            </span>
            <span
              className="block bg-clip-text text-transparent drop-shadow-[0_1px_1px_rgba(120,10,10,0.22)]"
              style={{
                backgroundImage:
                  'linear-gradient(135deg, #A80914 0%, #EC323C 36%, #8C0610 60%, #DC2626 84%, #6E030A 100%)',
              }}
            >
              hearty!
            </span>
          </div>

          <p className="mt-4 text-[15px] sm:text-base font-extrabold text-[#B87D08] leading-[1.45] tracking-tight">
            ಊಟ ಮನಸ್ಸಿನ ಸಂತೋಷ,<br />
            ಜೀವನ ಪೂರ್ಣತೆಯ ಆಸರೆ!
          </p>

          <div className="w-12 h-[1.5px] bg-[#B81D24] my-3.5" />

          <p className="font-serif text-[14px] sm:text-[15px] font-medium text-[#2A241E] flex items-center gap-1.5 tracking-tight">
            <span>Crafted with</span>
            <Heart className="w-4 h-4 text-[#C81E28] fill-[#C81E28] shrink-0" aria-hidden="true" />
            <span>in Karnataka, India</span>
          </p>
        </div>
      </footer>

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
