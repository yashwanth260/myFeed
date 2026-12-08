import React, { useMemo, useState, useEffect } from 'react';
import {
  Check,
  ChevronRight,
  Sparkles,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Calendar,
  Target,
  Zap,
  Loader2,
} from 'lucide-react';
import { useDelivery } from '../../context/DeliveryContext';

interface BookSlotViewProps {
  onBookedAndGoOnline: () => void;
}

interface ShiftSlot {
  id: string;
  group: string;
  timeRange: string;
  highDemandCount: 1 | 2;
  badgeText: string;
}

const DAILY_SLOTS: ShiftSlot[] = [
  {
    id: 'slot-morning',
    group: 'Morning / Lunch',
    timeRange: '7:00 AM – 12:30 PM',
    highDemandCount: 1,
    badgeText: 'HIGH',
  },
  {
    id: 'slot-afternoon',
    group: 'Afternoon / Evening',
    timeRange: '12:30 PM – 6:00 PM',
    highDemandCount: 2,
    badgeText: 'HIGH',
  },
  {
    id: 'slot-dinner',
    group: 'Dinner',
    timeRange: '6:00 PM – 11:30 PM',
    highDemandCount: 1,
    badgeText: 'HIGH',
  },
];

const DAILY_INCENTIVE_TIERS = [
  { orders: 14, reward: 149 },
  { orders: 18, reward: 249 },
  { orders: 22, reward: 299 },
];

const WEEKLY_SLOTS_STORAGE_KEY = 'feedo_delivery_weekly_slots_v3';
const TARGET_SLOT_MINUTES = 180; // 3 hours per slot
const TARGET_TOTAL_MINUTES = 360; // 6 hours across 2 slots

function toDateKey(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatHoursMins(totalMins: number): string {
  const clamped = Math.max(0, Math.round(totalMins));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${h}h ${m}m`;
}

export const BookSlotView: React.FC<BookSlotViewProps> = ({ onBookedAndGoOnline }) => {
  const {
    isOnline,
    bookedSlots,
    setOnlineWithSlots,
    rejectedOrdersToday,
    penaltyOrders,
    qualifyingOrders,
    dailyMetrics,
  } = useDelivery();

  const days = useMemo(() => {
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const today = new Date();
    return Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(today);
      d.setDate(today.getDate() + idx);
      const dayOfWeek = d.getDay();
      return {
        idx,
        dateKey: toDateKey(d),
        label: idx === 0 ? 'Today' : dayNames[dayOfWeek],
        fullLabel:
          idx === 0
            ? `Today, ${d.getDate()} ${monthNames[d.getMonth()]}`
            : `${dayNames[dayOfWeek]}, ${d.getDate()} ${monthNames[d.getMonth()]}`,
        dateNum: d.getDate(),
        earnMore: dayOfWeek === 0 || dayOfWeek === 5 || dayOfWeek === 6 || idx === 1 || idx === 2,
      };
    });
  }, []);

  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(0);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [weeklySlots, setWeeklySlots] = useState<Record<string, string[]>>(() => {
    const todayKey = toDateKey(new Date());
    try {
      const raw = localStorage.getItem(WEEKLY_SLOTS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return parsed;
        }
      }
    } catch {}
    if (isOnline && bookedSlots.length >= 2) {
      return { [todayKey]: bookedSlots };
    }
    return {};
  });
  const [confirmedDays, setConfirmedDays] = useState<Record<string, boolean>>(() => {
    const todayKey = toDateKey(new Date());
    return isOnline && bookedSlots.length >= 2 ? { [todayKey]: true } : {};
  });
  const [showLiveOffers, setShowLiveOffers] = useState<boolean>(true);

  const getApiBaseUrl = () => {
    const viteUrl = (import.meta as any)?.env?.VITE_API_BASE_URL;
    if (viteUrl) return viteUrl;
    if (typeof window !== 'undefined' && window.location?.protocol === 'https:') {
      return '/api/v1';
    }
    const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
    return `http://${host}:4000/api/v1`;
  };

  useEffect(() => {
    let cancelled = false;
    fetch(`${getApiBaseUrl()}/delivery/slots/weekly?partnerId=usr-delivery-01`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        const data = json?.data ?? json;
        if (!cancelled && data && typeof data === 'object' && Object.keys(data).length > 0) {
          setWeeklySlots((prev) => {
            const merged = { ...prev, ...data };
            try {
              localStorage.setItem(WEEKLY_SLOTS_STORAGE_KEY, JSON.stringify(merged));
            } catch {}
            return merged;
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const activeDay = days[selectedDayIdx] || days[0];
  const selectedSlots = weeklySlots[activeDay.dateKey] || [];
  const isDayBooked = Boolean(confirmedDays[activeDay.dateKey]) && selectedSlots.length >= 2;
  const isToday = activeDay.idx === 0;

  // Live slot completion progress (for Today)
  const completedMinutesToday = isToday
    ? Math.min(TARGET_TOTAL_MINUTES, Math.max(0, dailyMetrics?.onlineTimeMinutes || 0))
    : 0;
  const progressPercent = Math.min(
    100,
    Math.round((completedMinutesToday / TARGET_TOTAL_MINUTES) * 100)
  );

  // Distribute today's logged minutes across confirmed booked slots (3h each)
  const getSlotStatus = (slotId: string) => {
    const isSelected = selectedSlots.includes(slotId);
    if (!isToday || !isSelected || !isDayBooked) {
      return {
        state: 'NOT_STARTED' as const,
        doneMins: 0,
        leftMins: TARGET_SLOT_MINUTES,
      };
    }
    const bookedOrder = selectedSlots.indexOf(slotId);
    const prevSlotsMins = bookedOrder * TARGET_SLOT_MINUTES;
    const slotDone = Math.max(0, Math.min(TARGET_SLOT_MINUTES, completedMinutesToday - prevSlotsMins));
    if (slotDone >= TARGET_SLOT_MINUTES) {
      return {
        state: 'COMPLETED' as const,
        doneMins: TARGET_SLOT_MINUTES,
        leftMins: 0,
      };
    }
    if (slotDone > 0 || isOnline) {
      return {
        state: 'IN_PROGRESS' as const,
        doneMins: slotDone,
        leftMins: TARGET_SLOT_MINUTES - slotDone,
      };
    }
    return {
      state: 'NOT_STARTED' as const,
      doneMins: 0,
      leftMins: TARGET_SLOT_MINUTES,
    };
  };

  const persistWeeklySlots = (nextMap: Record<string, string[]>) => {
    setWeeklySlots(nextMap);
    try {
      localStorage.setItem(WEEKLY_SLOTS_STORAGE_KEY, JSON.stringify(nextMap));
    } catch {}
  };

  const toggleSlot = (slotId: string) => {
    setSavedNotice(null);
    const current = weeklySlots[activeDay.dateKey] || [];
    const updated = current.includes(slotId)
      ? current.filter((id) => id !== slotId)
      : [...current, slotId];
    setConfirmedDays((prev) => ({ ...prev, [activeDay.dateKey]: false }));
    persistWeeklySlots({
      ...weeklySlots,
      [activeDay.dateKey]: updated,
    });
  };

  const qualifiesForIncentive = selectedSlots.length >= 2;

  const handleBookForDay = () => {
    if (selectedSlots.length < 2) return;
    persistWeeklySlots({
      ...weeklySlots,
      [activeDay.dateKey]: selectedSlots,
    });
    setConfirmedDays((prev) => ({ ...prev, [activeDay.dateKey]: true }));
    fetch(`${getApiBaseUrl()}/delivery/slots/weekly`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        partnerId: 'usr-delivery-01',
        bookingDate: activeDay.dateKey,
        slotIds: selectedSlots,
      }),
    }).catch(() => {});
    if (isToday) {
      setOnlineWithSlots(selectedSlots);
      onBookedAndGoOnline();
    } else {
      setSavedNotice(`Booked ${selectedSlots.length}/3 slots for ${activeDay.fullLabel}!`);
    }
  };

  const totalWeeklyBookedDays = days.filter((d) => (weeklySlots[d.dateKey] || []).length >= 2).length;

  return (
    <div className="space-y-4 pb-28 max-w-xl mx-auto w-full font-sans animate-fade-in">
      {/* Header Title */}
      <div className="flex items-center justify-between px-1">
        <div>
          <h1 className="text-xl font-black text-slate-900 tracking-tight">My Weekly Shifts</h1>
          <p className="text-xs text-slate-500 font-medium">
            Plan &amp; book slots for the week ({totalWeeklyBookedDays}/7 days booked)
          </p>
        </div>
      </div>

      {/* Any Two Slots • 6 Hours Banner with FULL-WIDTH Completion Bar */}
      <div className="bg-slate-900 text-white rounded-2xl border border-amber-400/70 p-4 shadow-sm space-y-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-400/15 border border-amber-400/40 text-amber-400 flex items-center justify-center shrink-0">
            <Target size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-sm sm:text-base font-black tracking-tight text-white">
                Any Two Slots <span className="text-amber-400">• 6 Hours</span>
              </h2>
              <span className="text-xs font-extrabold text-emerald-400 tabular-nums">
                {formatHoursMins(completedMinutesToday)} / 6h ({progressPercent}%)
              </span>
            </div>
            <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
              Login from any 2 slots (3h each compulsory) to be eligible for daily incentive.
            </p>
          </div>
        </div>

        {/* Full-Width Completion Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-300">
            <span>Your Progress</span>
            <span className="text-white font-extrabold tabular-nums">
              {progressPercent}% Completed
            </span>
          </div>
          <div className="w-full h-3 bg-slate-800 rounded-full overflow-hidden border border-slate-700">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-emerald-400 rounded-full transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* 7-Day Weekly Interactive Calendar Strip */}
      <div className="bg-white rounded-2xl border border-slate-100 p-2.5 shadow-xs space-y-2">
        <div className="flex items-center justify-between px-1 text-[11px]">
          <span className="font-extrabold text-slate-700 flex items-center gap-1.5">
            <Calendar size={13} className="text-orange-500" />
            <span>{activeDay.fullLabel}</span>
          </span>
          <span className="font-bold text-slate-500">
            {selectedSlots.length}/3 slots selected
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1">
          {days.map((d) => {
            const isSelected = selectedDayIdx === d.idx;
            const dayCount = (weeklySlots[d.dateKey] || []).length;
            const dayReady = dayCount >= 2;
            return (
              <button
                key={d.dateKey}
                type="button"
                onClick={() => {
                  setSelectedDayIdx(d.idx);
                  setSavedNotice(null);
                }}
                className="flex flex-col items-center gap-1 cursor-pointer"
              >
                <span
                  className={`text-[8px] font-extrabold px-1 py-0.5 rounded-full whitespace-nowrap ${
                    d.earnMore ? 'bg-emerald-100 text-emerald-700' : 'invisible'
                  }`}
                >
                  Earn+
                </span>
                <div
                  className={`w-full py-1.5 px-0.5 rounded-xl border text-center transition-all ${
                    isSelected
                      ? 'bg-orange-50 border-orange-400 text-orange-700 shadow-2xs'
                      : 'bg-white border-slate-100 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span className="block text-[10px] font-bold">{d.label}</span>
                  <span className="block text-sm font-black text-slate-900 leading-tight">
                    {d.dateNum}
                  </span>
                  <span
                    className={`mt-1 inline-block text-[9px] font-extrabold px-1 rounded-full ${
                      dayReady
                        ? 'bg-emerald-100 text-emerald-700'
                        : dayCount > 0
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {dayCount}/3
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {savedNotice && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-2.5 text-xs font-extrabold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 size={15} className="shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* "Know the LIVE offers for you" Banner */}
      <button
        type="button"
        onClick={() => setShowLiveOffers((prev) => !prev)}
        className="w-full bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200 rounded-2xl px-4 py-3 flex items-center justify-between transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-full bg-amber-400 text-white flex items-center justify-center font-black text-xs shadow-2xs">
            ₹
          </div>
          <span className="text-xs sm:text-sm font-extrabold text-slate-800">
            Know the LIVE offers for you
          </span>
        </div>
        <div
          className={`w-6 h-6 rounded-full bg-orange-500 text-white flex items-center justify-center transition-transform ${
            showLiveOffers ? 'rotate-90' : ''
          }`}
        >
          <ChevronRight size={14} />
        </div>
      </button>

      {/* Daily Incentive Tiers & Rules */}
      {showLiveOffers && (
        <div className="bg-white rounded-2xl border border-amber-200 p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles size={16} className="text-amber-600" />
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-800">
                Daily Incentive Tiers
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {DAILY_INCENTIVE_TIERS.map((tier) => (
              <div
                key={tier.orders}
                className="bg-[#FFFBF0] border border-amber-200 rounded-xl p-2.5 text-center"
              >
                <p className="text-base font-black text-emerald-700">₹{tier.reward}</p>
                <p className="text-[11px] font-bold text-slate-700 mt-0.5">
                  {tier.orders} Orders
                </p>
              </div>
            ))}
          </div>

          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 space-y-2 text-[11px] text-slate-700">
            <div className="flex items-center gap-1.5 font-extrabold text-slate-900 text-xs">
              <ShieldCheck size={14} className="text-emerald-600 shrink-0" />
              <span>How Daily Slots &amp; Incentives Work (Read Carefully)</span>
            </div>
            <ul className="space-y-1.5 list-disc pl-4 leading-relaxed">
              <li>
                <strong>2 Slots Compulsory:</strong> Select at least <strong>2 out of 3 daily slots</strong> before going online.
              </li>
              <li>
                <strong>3 Hours per Slot (Compulsory):</strong> You must stay online and complete at least <strong>3 hours in each of your 2 slots</strong> (minimum <strong>6 hours</strong> total).
              </li>
              <li>
                <strong>Order Rejection Rule (Max 2):</strong> Do <strong>not reject more than 2 orders</strong> in a day. If you reject <strong>more than 2 orders</strong>, <strong>2 completed orders will be reduced</strong> out of 14 orders (e.g., 14 completed orders will count as 12, so you will need 2 extra orders to get the ₹149 incentive).
              </li>
            </ul>
          </div>

          {/* Live Rejection & Qualifying Orders Status */}
          <div
            className={`rounded-xl border p-2.5 flex items-center justify-between text-[11px] ${
              penaltyOrders > 0
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
            }`}
          >
            <div className="flex items-center gap-1.5 font-bold">
              {penaltyOrders > 0 ? (
                <AlertTriangle size={14} className="shrink-0" />
              ) : (
                <CheckCircle2 size={14} className="shrink-0" />
              )}
              <span>
                Rejections Today: <strong>{rejectedOrdersToday} / 2</strong>
                {penaltyOrders > 0 ? ' (Penalty: -2 orders deducted)' : ' (No penalty)'}
              </span>
            </div>
            <span className="font-extrabold">
              Counted: {qualifyingOrders}/{dailyMetrics?.ordersCompleted || 0}
            </span>
          </div>
        </div>
      )}

      {/* 3 Daily Shift Cards with Status & Selection (No sun/moon icons) */}
      <div className="space-y-3">
        {DAILY_SLOTS.map((slot) => {
          const isChecked = selectedSlots.includes(slot.id);
          const status = getSlotStatus(slot.id);

          return (
            <div
              key={slot.id}
              onClick={() => toggleSlot(slot.id)}
              className={`rounded-2xl border p-3.5 transition-all cursor-pointer shadow-2xs space-y-2.5 ${
                isChecked
                  ? 'border-amber-400 bg-white ring-2 ring-amber-200/60'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              {/* Top Row: Slot Title + Status Badge */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-black text-slate-900">
                  {slot.group}
                </span>

                {status.state === 'COMPLETED' ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-700">
                    <CheckCircle2 size={14} />
                    <span>Completed</span>
                  </span>
                ) : status.state === 'IN_PROGRESS' ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-blue-600">
                    <Loader2 size={13} className="animate-spin" />
                    <span>In Progress</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500">
                    <Clock size={13} />
                    <span>{isChecked ? 'Selected' : 'Not Started'}</span>
                  </span>
                )}
              </div>

              {/* Bottom Row: Time Range | Completion Time / Select Button */}
              <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-100">
                <div className="space-y-1 min-w-0">
                  <div className="inline-flex items-center gap-1 bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                    <Zap size={10} className="fill-indigo-600 text-indigo-600" />
                    <span>{slot.badgeText}</span>
                  </div>
                  <p className="text-xs sm:text-sm font-black text-slate-900 truncate">
                    {slot.timeRange}
                  </p>
                </div>

                {/* Right Action / Progress */}
                <div className="shrink-0 flex items-center gap-2">
                  {status.state === 'COMPLETED' ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-black text-emerald-800">
                      <CheckCircle2 size={14} className="text-emerald-600" />
                      <span>3h 0m</span>
                    </span>
                  ) : status.state === 'IN_PROGRESS' ? (
                    <span className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-black text-amber-800">
                      {formatHoursMins(status.leftMins)} Left
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSlot(slot.id);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                        isDayBooked && isChecked
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          : isChecked
                            ? 'bg-amber-400 text-slate-950 border-amber-500'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {isDayBooked && isChecked ? (
                        <>
                          <Check size={13} strokeWidth={3} />
                          <span>Booked</span>
                        </>
                      ) : isChecked ? (
                        <>
                          <Check size={13} strokeWidth={3} />
                          <span>Selected</span>
                        </>
                      ) : (
                        <span>Select Slot</span>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Slot Selection Status + Book & Go Online CTA */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-slate-700">
            {activeDay.label} Slots: <strong>{selectedSlots.length} / 3</strong>
          </span>
          {qualifiesForIncentive ? (
            <span className="inline-flex items-center gap-1 font-extrabold text-emerald-700">
              <CheckCircle2 size={14} />
              <span>2+ Slots Selected (3 hrs each compulsory)</span>
            </span>
          ) : (
            <span className="font-bold text-rose-600">
              Compulsory: Select at least 2 slots
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={selectedSlots.length < 2}
          onClick={handleBookForDay}
          className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#FACC15] to-amber-500 hover:from-amber-400 hover:to-amber-600 disabled:opacity-50 text-slate-950 font-black text-sm shadow-sm transition-all active:scale-[0.99] cursor-pointer"
        >
          {selectedSlots.length < 2
            ? `Select at least 2 Slots for ${activeDay.label}`
            : isToday
              ? `Book ${selectedSlots.length} Slots (3 hrs each) & Go Online`
              : `Save ${selectedSlots.length} Slots for ${activeDay.fullLabel}`}
        </button>
      </div>
    </div>
  );
};
