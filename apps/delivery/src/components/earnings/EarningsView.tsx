import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useDelivery } from '../../context/DeliveryContext';
import { deliveryApiBridge } from '../../services/apiBridge';
import { OrdersView } from '../orders/OrdersView';
import {
  Calendar,
  Clock,
  Building,
  Heart,
  CloudRain,
  CheckCircle2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Info,
  CalendarDays,
  CreditCard,
  Sparkles,
  Wallet,
  Bike,
  MapPin,
  Store,
  Navigation,
  X,
} from 'lucide-react';
import { Order } from '../../types';

interface EarningsViewProps {
  defaultSection?: 'earnings' | 'trips';
  onSectionChange?: (section: 'earnings' | 'trips') => void;
}

interface DayOrderDetail {
  orderId: string;
  rawOrderId?: string;
  restaurantName: string;
  customerLocation: string;
  receivedTime: string;
  pickupTime: string;
  deliveredTime: string;
  distanceKm: number;
  earnings: number;
}

interface WeekDaySummary {
  dateKey: string;
  dayShort: string;
  dayFull: string;
  dateLabel: string;
  earnings: number;
  ordersCount: number;
  orders: DayOrderDetail[];
}

interface WeeklyPayoutInfo {
  weekStart: string;
  weekEnd: string;
  weekLabel: string;
  totalEarnings: number;
  payoutAmount: number;
  completedOrders: number;
  status: 'PAID' | 'PENDING';
  isPaid: boolean;
  statusLabel: string;
  transactionId: string | null;
  transferDate: string | null;
  transferTime: string | null;
  bankName: string;
  accountNumberMasked: string;
}

function toLocalDateKey(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getMondayOfWeek(d: Date = new Date()): Date {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

function formatShortDate(d: Date): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]}`;
}

function formatWeekLabel(monday: Date): string {
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return `${formatShortDate(monday)} – ${formatShortDate(sunday)} ${sunday.getFullYear()}`;
}

function getPayoutWednesdayForWeek(weekStartKey: string): string {
  const monday = new Date(`${weekStartKey}T00:00:00`);
  const nextWed = new Date(monday);
  nextWed.setDate(monday.getDate() + 9); // Sunday (+6) + 3 days = next Wednesday
  return nextWed.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatOrderTime(isoOrText?: string): string {
  if (!isoOrText) return '—';
  const parsed = new Date(isoOrText);
  if (!Number.isNaN(parsed.getTime()) && isoOrText.includes('T')) {
    return parsed.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  }
  return isoOrText;
}

function resolveOrderDateKey(order: Order): string {
  const raw = order.deliveredAtIso || order.createdAtIso;
  if (raw) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      return toLocalDateKey(parsed);
    }
  }
  return toLocalDateKey(new Date());
}

export const EarningsView: React.FC<EarningsViewProps> = ({
  defaultSection = 'earnings',
  onSectionChange,
}) => {
  const { partner } = useAuth();
  const { activeOrder, activeOrders, ordersHistory } = useDelivery();
  const partnerId = partner?.id || (partner as any)?.applicationId || 'FD-P-10294';
  const [activeSection, setActiveSection] = useState<'earnings' | 'trips'>(defaultSection);

  useEffect(() => {
    setActiveSection(defaultSection);
  }, [defaultSection]);

  const switchSection = (next: 'earnings' | 'trips') => {
    setActiveSection(next);
    if (onSectionChange) onSectionChange(next);
  };

  const activeTripCount = activeOrders && activeOrders.length > 0 ? activeOrders.length : activeOrder ? 1 : 0;

  // Weekly selection state (starts on current week's Monday)
  const currentMondayKey = useMemo(() => toLocalDateKey(getMondayOfWeek(new Date())), []);
  const [selectedWeekStart, setSelectedWeekStart] = useState<string>(currentMondayKey);
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(() => toLocalDateKey(new Date()));
  const [showPayoutModal, setShowPayoutModal] = useState<boolean>(false);
  const [weeklyApiData, setWeeklyApiData] = useState<any | null>(null);
  const [isLoadingWeekly, setIsLoadingWeekly] = useState<boolean>(false);

  const loadWeeklyData = useCallback(async () => {
    setIsLoadingWeekly(true);
    try {
      const data = await deliveryApiBridge.fetchWeeklyEarnings(partnerId, selectedWeekStart);
      if (data) setWeeklyApiData(data);
    } finally {
      setIsLoadingWeekly(false);
    }
  }, [partnerId, selectedWeekStart]);

  useEffect(() => {
    loadWeeklyData();
  }, [loadWeeklyData, ordersHistory.length]);

  const isCurrentWeek = selectedWeekStart === currentMondayKey;

  const handlePrevWeek = () => {
    const mon = new Date(`${selectedWeekStart}T00:00:00`);
    mon.setDate(mon.getDate() - 7);
    const nextKey = toLocalDateKey(mon);
    setSelectedWeekStart(nextKey);
    setSelectedDayKey(nextKey);
  };

  const handleNextWeek = () => {
    if (isCurrentWeek) return;
    const mon = new Date(`${selectedWeekStart}T00:00:00`);
    mon.setDate(mon.getDate() + 7);
    const nextKey = toLocalDateKey(mon);
    setSelectedWeekStart(nextKey <= currentMondayKey ? nextKey : currentMondayKey);
    setSelectedDayKey(nextKey <= currentMondayKey ? nextKey : currentMondayKey);
  };

  // Only completed deliveries (strictly exclude cancelled/rejected orders)
  const completedLocalOrders = useMemo(
    () => ordersHistory.filter((o) => o.status === 'COMPLETED' || o.status === 'DELIVERED'),
    [ordersHistory]
  );

  // Build authoritative 7-day breakdown (Mon..Sun) merging backend records + local completed orders
  const weekModel = useMemo(() => {
    const monday = new Date(`${selectedWeekStart}T00:00:00`);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    const weekLabel = weeklyApiData?.weekStart === selectedWeekStart && weeklyApiData?.weekLabel
      ? weeklyApiData.weekLabel
      : formatWeekLabel(monday);

    const dayNamesShort = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const dayNamesFull = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

    const apiDaysByKey = new Map<string, any>();
    if (weeklyApiData?.weekStart === selectedWeekStart && Array.isArray(weeklyApiData?.days)) {
      for (const d of weeklyApiData.days) {
        apiDaysByKey.set(d.dateKey, d);
      }
    }

    const days: WeekDaySummary[] = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const dateKey = toLocalDateKey(d);
      const apiDay = apiDaysByKey.get(dateKey);
      const apiOrders: DayOrderDetail[] = Array.isArray(apiDay?.orders) ? apiDay.orders : [];
      const seenIds = new Set<string>(
        apiOrders.flatMap((o) => [o.orderId, o.rawOrderId].filter(Boolean) as string[])
      );

      const localForDay: DayOrderDetail[] = completedLocalOrders
        .filter((o) => resolveOrderDateKey(o) === dateKey && !seenIds.has(o.id))
        .map((o) => ({
          orderId: o.id,
          rawOrderId: o.id,
          restaurantName: o.store?.name || 'Feedo Partner Kitchen',
          customerLocation: o.customer?.address || 'Customer Location',
          receivedTime: formatOrderTime(o.createdAtIso || o.createdAt),
          pickupTime: formatOrderTime(o.pickedUpAtIso || o.pickedUpAt || o.acceptedAt || o.createdAt),
          deliveredTime: formatOrderTime(o.deliveredAtIso || o.deliveredAt),
          distanceKm: Number((o.deliveryDistance || 0).toFixed(1)),
          earnings: Number((o.estimatedEarnings || 0).toFixed(2)),
        }));

      const mergedOrders = [...apiOrders, ...localForDay];
      const dayEarnings = Number(mergedOrders.reduce((s, o) => s + Number(o.earnings || 0), 0).toFixed(2));

      return {
        dateKey,
        dayShort: dayNamesShort[i],
        dayFull: dayNamesFull[i],
        dateLabel: formatShortDate(d),
        earnings: dayEarnings,
        ordersCount: mergedOrders.length,
        orders: mergedOrders,
      };
    });

    const totalWeeklyEarnings = Number(days.reduce((s, d) => s + d.earnings, 0).toFixed(2));
    const totalCompletedOrders = days.reduce((s, d) => s + d.ordersCount, 0);

    const localTipsForWeek = completedLocalOrders
      .filter((o) => {
        const dk = resolveOrderDateKey(o);
        return dk >= selectedWeekStart && dk <= toLocalDateKey(sunday);
      })
      .reduce((s, o) => s + Number(o.earningsBreakdown?.tip || 0), 0);
    const totalTips = Number(
      Math.max(Number(weeklyApiData?.totalTips || 0), localTipsForWeek).toFixed(2)
    );
    const totalIncentives = Number(Number(weeklyApiData?.totalIncentives || 0).toFixed(2));

    const partnerBankName = partner?.bankDetails?.bankName || weeklyApiData?.bankDetails?.bankName || 'Bank Not Linked';
    const partnerBankMask = partner?.bankDetails?.accountNumberMasked || weeklyApiData?.bankDetails?.accountNumberMasked || '—';

    const apiPayout = weeklyApiData?.weekStart === selectedWeekStart ? weeklyApiData?.payout : null;
    const isPaid = Boolean(apiPayout?.isPaid);
    const payout: WeeklyPayoutInfo = isPaid
      ? {
          weekStart: selectedWeekStart,
          weekEnd: toLocalDateKey(sunday),
          weekLabel,
          totalEarnings: totalWeeklyEarnings,
          payoutAmount: Number(apiPayout.payoutAmount ?? totalWeeklyEarnings),
          completedOrders: totalCompletedOrders,
          status: 'PAID',
          isPaid: true,
          statusLabel: 'Payment Successful',
          transactionId: apiPayout.transactionId || null,
          transferDate: apiPayout.transferDate || null,
          transferTime: apiPayout.transferTime || null,
          bankName: apiPayout.bankName || partnerBankName,
          accountNumberMasked: apiPayout.accountNumberMasked || partnerBankMask,
        }
      : {
          weekStart: selectedWeekStart,
          weekEnd: toLocalDateKey(sunday),
          weekLabel,
          totalEarnings: totalWeeklyEarnings,
          payoutAmount: totalWeeklyEarnings,
          completedOrders: totalCompletedOrders,
          status: 'PENDING',
          isPaid: false,
          statusLabel: 'Payment Pending / No Payment Done',
          transactionId: null,
          transferDate: null,
          transferTime: null,
          bankName: partnerBankName,
          accountNumberMasked: partnerBankMask,
        };

    // Merge previous week history with local completed orders if any
    const apiHistory: WeeklyPayoutInfo[] = Array.isArray(weeklyApiData?.payoutHistory)
      ? weeklyApiData.payoutHistory
      : [];
    const payoutHistory: WeeklyPayoutInfo[] = apiHistory.map((item: any) => {
      const wStart = item.weekStart;
      const wMon = new Date(`${wStart}T00:00:00`);
      const wSun = new Date(wMon);
      wSun.setDate(wMon.getDate() + 6);
      const wEnd = toLocalDateKey(wSun);
      const localWeekCompleted = completedLocalOrders.filter((o) => {
        const dk = resolveOrderDateKey(o);
        return dk >= wStart && dk <= wEnd;
      });
      const localEarnings = Number(
        localWeekCompleted.reduce((s, o) => s + Number(o.estimatedEarnings || 0), 0).toFixed(2)
      );
      const combinedEarnings = Number(Math.max(Number(item.totalEarnings || 0), localEarnings).toFixed(2));
      const combinedOrders = Math.max(Number(item.completedOrders || 0), localWeekCompleted.length);
      return {
        ...item,
        totalEarnings: combinedEarnings,
        completedOrders: combinedOrders,
        payoutAmount: item.isPaid ? Number(item.payoutAmount ?? combinedEarnings) : combinedEarnings,
        bankName: item.bankName || partnerBankName,
        accountNumberMasked: item.accountNumberMasked || partnerBankMask,
      };
    });

    return {
      weekStart: selectedWeekStart,
      weekEnd: toLocalDateKey(sunday),
      weekLabel,
      totalWeeklyEarnings,
      totalCompletedOrders,
      totalTips,
      totalIncentives,
      days,
      payout,
      payoutHistory,
    };
  }, [selectedWeekStart, weeklyApiData, completedLocalOrders, partner?.bankDetails]);

  const maxDailyEarning = useMemo(
    () => Math.max(1, ...weekModel.days.map((d) => d.earnings)),
    [weekModel.days]
  );

  const selectedDay = useMemo(
    () => weekModel.days.find((d) => d.dateKey === selectedDayKey) || weekModel.days[0],
    [weekModel.days, selectedDayKey]
  );

  const getStatusBadge = (isPaid: boolean) => {
    if (isPaid) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 size={12} />
          <span>Payment Successful</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-50 text-amber-800 border border-amber-200">
        <Clock size={12} />
        <span>Payment Pending</span>
      </span>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-5 pb-28 md:pb-12 max-w-xl mx-auto w-full animate-fade-in font-sans">
      {/* Integrated Switcher: Earnings | Online Trips */}
      <div className="bg-white p-1.5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => switchSection('earnings')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeSection === 'earnings'
              ? 'bg-[#FACC15] text-slate-950 shadow-xs'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          <Wallet size={15} />
          <span>Feedo Pay &amp; Wallet</span>
        </button>

        <button
          type="button"
          onClick={() => switchSection('trips')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeSection === 'trips'
              ? 'bg-[#FACC15] text-slate-950 shadow-xs'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          <Bike size={15} />
          <span>Online Trips</span>
          {activeTripCount > 0 && (
            <span className="px-1.5 py-0.5 text-[10px] font-black rounded-full bg-emerald-600 text-white leading-none">
              {activeTripCount}
            </span>
          )}
        </button>
      </div>

      {activeSection === 'trips' ? (
        <OrdersView />
      ) : (
        <>
          {/* Header */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 px-1">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                My Feedo Pay
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                This week&apos;s payout will be done by next Wednesday • Live breakdown
              </p>
            </div>

            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-slate-200/80 text-[11px] text-slate-700 font-bold self-start sm:self-auto shadow-xs">
              <CalendarDays size={13} className="text-amber-600" />
              <span>Payout: Next Wednesday</span>
            </div>
          </div>

          {/* 1. Weekly Date Selection */}
          <div className="flex items-center justify-between gap-2 bg-white p-1.5 rounded-full border border-slate-200/80 shadow-xs">
            <button
              type="button"
              onClick={handlePrevWeek}
              className="px-3.5 py-2 rounded-full bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-extrabold flex items-center gap-1 transition-colors cursor-pointer"
            >
              <ChevronLeft size={15} />
              <span>Previous</span>
            </button>

            <div className="text-center px-2">
              <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider leading-none">
                {isCurrentWeek ? 'Current Week' : 'Selected Week'}
              </span>
              <span className="text-xs sm:text-sm font-black text-slate-900">
                {weekModel.weekLabel}
              </span>
            </div>

            <button
              type="button"
              onClick={handleNextWeek}
              disabled={isCurrentWeek}
              className="px-3.5 py-2 rounded-full bg-slate-50 hover:bg-slate-100 disabled:opacity-40 text-slate-800 text-xs font-extrabold flex items-center gap-1 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <span>Next</span>
              <ChevronRight size={15} />
            </button>
          </div>

          {/* 2. Total Weekly Earnings Hero Card */}
          <div className="relative overflow-hidden rounded-3xl bg-white border border-slate-100 p-5 sm:p-6 shadow-sm">
            <div className="absolute top-0 right-0 w-56 h-56 bg-amber-200/20 rounded-full blur-3xl pointer-events-none" />

            <div className="relative z-10 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-black text-slate-400 uppercase tracking-widest">
                  {isCurrentWeek ? 'Total Feedo Pay This Week' : `Total Feedo Pay (${weekModel.weekLabel})`}
                </span>
                <button
                  type="button"
                  onClick={() => setShowPayoutModal(true)}
                  className="text-[11px] font-extrabold text-slate-950 bg-[#FACC15] hover:bg-[#EAB308] px-3 py-1 rounded-full border border-amber-400 flex items-center gap-1 cursor-pointer shadow-xs transition-colors whitespace-nowrap shrink-0"
                >
                  <Sparkles size={11} />
                  <span>Feedo Payment Overview</span>
                </button>
              </div>

              <div className="flex items-baseline gap-2">
                <span className="text-3xl sm:text-4xl font-extrabold text-amber-500">₹</span>
                <span className="text-4xl sm:text-5xl font-black text-slate-900 tracking-tight">
                  {weekModel.totalWeeklyEarnings.toLocaleString('en-IN')}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-1.5">
                  <Calendar size={13} className="text-amber-600" />
                  <span>{weekModel.totalCompletedOrders} Completed Deliveries</span>
                </div>
                {getStatusBadge(weekModel.payout.isPaid)}
              </div>
            </div>
          </div>

          {/* 3. Weekly Summary (7-Day Vertical List Mon–Sun with horizontal bars) */}
          <div className="rounded-3xl bg-white border border-slate-100 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
                  Weekly Summary
                </h2>
                <p className="text-[11px] text-slate-500">
                  Tap any day (Mon – Sun) to view completed deliveries
                </p>
              </div>
              {isLoadingWeekly && (
                <span className="text-[10px] font-bold text-amber-700">Syncing...</span>
              )}
            </div>

            <div className="flex flex-col gap-1.5 pt-1">
              {weekModel.days.map((day) => {
                const isSelected = selectedDay?.dateKey === day.dateKey;
                const widthPercent =
                  day.earnings > 0 ? Math.max(8, Math.round((day.earnings / maxDailyEarning) * 100)) : 0;

                return (
                  <button
                    key={day.dateKey}
                    type="button"
                    onClick={() => setSelectedDayKey(day.dateKey)}
                    className="w-full flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-slate-50/70 transition-colors cursor-pointer"
                  >
                    <span
                      className={`w-9 text-left text-xs shrink-0 ${
                        isSelected ? 'font-black text-slate-950' : 'font-bold text-slate-600'
                      }`}
                    >
                      {day.dayShort}
                    </span>

                    <div className="flex-1 h-3 bg-slate-100 rounded-full overflow-hidden flex items-center">
                      {widthPercent > 0 && (
                        <div
                          className="h-full rounded-full bg-[#FACC15] transition-all duration-300"
                          style={{ width: `${widthPercent}%` }}
                        />
                      )}
                    </div>

                    <span
                      className={`min-w-[56px] text-right text-xs tabular-nums shrink-0 ${
                        isSelected ? 'font-black text-slate-950' : 'font-bold text-slate-600'
                      }`}
                    >
                      ₹{Math.round(day.earnings).toLocaleString('en-IN')}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Individual Day Details */}
          {selectedDay && (
            <div className="rounded-3xl bg-white border border-slate-100 p-5 shadow-sm space-y-3.5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Individual Day Details
                  </span>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {selectedDay.dayFull}, {selectedDay.dateLabel}
                  </h3>
                </div>
                <div className="text-right">
                  <div className="text-base font-black text-emerald-700">
                    ₹{selectedDay.earnings.toLocaleString('en-IN')}
                  </div>
                  <div className="text-[11px] font-bold text-slate-500">
                    {selectedDay.ordersCount} Completed Order{selectedDay.ordersCount === 1 ? '' : 's'}
                  </div>
                </div>
              </div>

              {selectedDay.orders.length === 0 ? (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-center text-xs text-slate-500 font-medium">
                  No completed deliveries recorded for {selectedDay.dayFull}.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {selectedDay.orders.map((ord) => (
                    <div
                      key={ord.orderId}
                      className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs shadow-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-mono font-extrabold text-amber-800">
                            Order #{ord.orderId}
                          </div>
                          <div className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5 mt-0.5">
                            <Store size={13} className="text-amber-600 shrink-0" />
                            <span>{ord.restaurantName}</span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-black text-emerald-700">
                            ₹{ord.earnings.toLocaleString('en-IN')}
                          </div>
                          <div className="text-[10px] font-bold text-slate-500 flex items-center justify-end gap-1">
                            <Navigation size={10} />
                            <span>{ord.distanceKm} km</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-start gap-1.5 text-[11px] text-slate-600">
                        <MapPin size={12} className="text-slate-400 shrink-0 mt-0.5" />
                        <span>{ord.customerLocation}</span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/80 text-[10px]">
                        <div>
                          <span className="text-slate-400 block font-semibold">Received</span>
                          <span className="font-bold text-slate-800">{ord.receivedTime}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block font-semibold">Pickup</span>
                          <span className="font-bold text-slate-800">{ord.pickupTime}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block font-semibold">Delivered</span>
                          <span className="font-bold text-emerald-700">{ord.deliveredTime}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Earnings Breakdown (Tips & Surge/Incentives) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
                Component Breakdown
              </h2>
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Selected Week
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-3xl bg-white border border-slate-100 p-4 sm:p-5 flex flex-col justify-between shadow-sm select-none group">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-slate-900">Customer Tips</span>
                  <div className="w-8 h-8 rounded-2xl bg-rose-50 text-rose-500 border border-rose-200/80 flex items-center justify-center flex-shrink-0 shadow-xs">
                    <Heart size={16} fill="currentColor" />
                  </div>
                </div>
                <div>
                  <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                    ₹{weekModel.totalTips.toLocaleString('en-IN')}
                  </div>
                  <div className="text-[10px] text-emerald-600 mt-1 font-medium">
                    100% direct to partner
                  </div>
                </div>
              </div>

              <div className="rounded-3xl bg-white border border-slate-100 p-4 sm:p-5 flex flex-col justify-between shadow-sm select-none group">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-slate-900">Incentive &amp; Bonus</span>
                  <div className="w-8 h-8 rounded-2xl bg-amber-50 text-amber-700 border border-amber-200/80 flex items-center justify-center flex-shrink-0 shadow-xs">
                    <CloudRain size={16} strokeWidth={2.3} />
                  </div>
                </div>
                <div>
                  <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                    ₹{weekModel.totalIncentives.toLocaleString('en-IN')}
                  </div>
                  <div className="text-[10px] text-amber-700 mt-1 font-medium">
                    Completed Feedo Prime Hours incentives
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* 5 & 6. Weekly Payout Details Modal */}
      {showPayoutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in font-sans">
          <div className="relative w-full max-w-lg bg-white border border-slate-100 rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col text-slate-900">
            <div className="flex items-center justify-between p-5 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shadow-xs">
                  <CreditCard size={20} />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">Weekly Payout Details</h2>
                  <p className="text-xs text-slate-500">{weekModel.weekLabel}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPayoutModal(false)}
                className="w-9 h-9 rounded-full bg-slate-50 hover:bg-slate-100 text-slate-400 hover:text-slate-900 border border-slate-200/80 flex items-center justify-center cursor-pointer"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {/* Condition A vs Condition B Banner */}
              {weekModel.payout.isPaid ? (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                  <CheckCircle2 size={20} className="text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-black text-emerald-800">Payment Successful</div>
                    <p className="text-xs text-emerald-700 mt-0.5">
                      ₹{weekModel.payout.payoutAmount.toLocaleString('en-IN')} has been transferred to your bank account.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-3">
                  <AlertCircle size={20} className="text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-black text-amber-900">
                      Payment Pending / No Payment Done
                    </div>
                    <p className="text-xs text-amber-800 mt-0.5">
                      Payment for this week has not yet been transferred. It will update automatically once settled.
                    </p>
                  </div>
                </div>
              )}

              {/* Financial Summary */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                <div className="flex justify-between">
                  <span className="text-slate-500 font-semibold">Selected Week</span>
                  <span className="font-extrabold text-slate-900">{weekModel.payout.weekLabel}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-semibold">Total Feedo Pay</span>
                  <span className="font-extrabold text-slate-900">
                    ₹{weekModel.payout.totalEarnings.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-semibold">
                    {weekModel.payout.isPaid ? 'Amount Transferred' : 'Total Payout Amount'}
                  </span>
                  <span className="font-black text-slate-950 text-sm">
                    ₹{weekModel.payout.payoutAmount.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-semibold">Payment Status</span>
                  <span
                    className={`font-black ${
                      weekModel.payout.isPaid ? 'text-emerald-700' : 'text-amber-800'
                    }`}
                  >
                    {weekModel.payout.statusLabel}
                  </span>
                </div>
              </div>

              {/* Bank Details & Transfer Confirmation (only show transfer date/time/txn ID when paid) */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                <div className="flex justify-between">
                  <span className="text-slate-500 font-semibold">Bank Name</span>
                  <span className="font-extrabold text-slate-900">{weekModel.payout.bankName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-semibold">Bank Account</span>
                  <span className="font-mono font-bold text-slate-900">
                    {weekModel.payout.accountNumberMasked}
                  </span>
                </div>

                {weekModel.payout.isPaid && (
                  <>
                    <div className="flex justify-between border-t border-slate-200 pt-2">
                      <span className="text-slate-500 font-semibold">Transaction / Reference ID</span>
                      <span className="font-mono font-black text-slate-900">
                        {weekModel.payout.transactionId}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 font-semibold">Payment Transfer Date</span>
                      <span className="font-bold text-slate-900">{weekModel.payout.transferDate}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 font-semibold">Payment Transfer Time</span>
                      <span className="font-bold text-slate-900">{weekModel.payout.transferTime}</span>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={() => setShowPayoutModal(false)}
                className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
