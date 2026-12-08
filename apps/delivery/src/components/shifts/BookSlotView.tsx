import React, { useMemo, useState, useEffect } from 'react';
import {
  Check,
  Sparkles,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Target,
  Loader2,
} from 'lucide-react';
import { useDelivery } from '../../context/DeliveryContext';
import { useAuth } from '../../context/AuthContext';
import {
  CONFIRMED_DAYS_STORAGE_KEY,
  DELIVERY_SLOT_WINDOWS,
  WEEKLY_SLOTS_STORAGE_KEY,
  hasActiveBookedSlot,
  isSlotEndedForToday,
  toLocalDateKey,
} from '../../utils/slotSchedule';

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

const DAILY_SLOTS: ShiftSlot[] = DELIVERY_SLOT_WINDOWS.map((w, idx) => ({
  id: w.id,
  group: w.group,
  timeRange: w.timeRange,
  highDemandCount: idx === 1 ? 2 : 1,
  badgeText: 'HIGH',
}));

const DAILY_INCENTIVE_TIERS = [
  { orders: 14, reward: 149 },
  { orders: 18, reward: 249 },
  { orders: 22, reward: 299 },
];

const TARGET_SLOT_MINUTES = 180; // 3 hours per slot
const TARGET_TOTAL_MINUTES = 360; // 6 hours across 2 slots

function toDateKey(d: Date): string {
  return toLocalDateKey(d);
}

function formatHoursMins(totalMins: number): string {
  const clamped = Math.max(0, Math.round(totalMins));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${h}h ${m}m`;
}

export const BookSlotView: React.FC<BookSlotViewProps> = ({ onBookedAndGoOnline }) => {
  const { partner } = useAuth();
  const partnerId = partner?.id || partner?.applicationId || 'usr-delivery-01';
  const {
    isOnline,
    bookedSlots,
    rememberBookedSlots,
    setOnlineWithSlots,
    rejectedOrdersToday,
    penaltyOrders,
    qualifyingOrders,
    dailyMetrics,
  } = useDelivery();

  const [nowTick, setNowTick] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNowTick(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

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
        dayOfWeek,
        monCol: dayOfWeek === 0 ? 6 : dayOfWeek - 1,
        dateKey: toDateKey(d),
        label: idx === 0 ? 'Today' : dayNames[dayOfWeek],
        fullLabel: `${dayNames[dayOfWeek]} ${d.getDate()} ${monthNames[d.getMonth()]}`,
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
    if (bookedSlots.length >= 1) {
      return { [todayKey]: bookedSlots };
    }
    return {};
  });
  const [confirmedDays, setConfirmedDays] = useState<Record<string, boolean>>(() => {
    const todayKey = toDateKey(new Date());
    try {
      const raw = localStorage.getItem(CONFIRMED_DAYS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return parsed;
        }
      }
    } catch {}
    return isOnline && bookedSlots.length >= 1 ? { [todayKey]: true } : {};
  });

  const persistConfirmedDays = (nextMap: Record<string, boolean>) => {
    setConfirmedDays(nextMap);
    try {
      localStorage.setItem(CONFIRMED_DAYS_STORAGE_KEY, JSON.stringify(nextMap));
    } catch {}
  };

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
    fetch(`${getApiBaseUrl()}/delivery/slots/weekly?partnerId=${encodeURIComponent(partnerId)}`)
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
          setConfirmedDays((prev) => {
            const next = { ...prev };
            for (const [k, v] of Object.entries(data)) {
              if (Array.isArray(v) && v.length > 0) next[k] = true;
            }
            try {
              localStorage.setItem(CONFIRMED_DAYS_STORAGE_KEY, JSON.stringify(next));
            } catch {}
            return next;
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [partnerId]);

  const activeDay = days[selectedDayIdx] || days[0];
  const isToday = activeDay.idx === 0;
  const availableSlotsForDay = useMemo(
    () => (isToday ? DAILY_SLOTS.filter((s) => !isSlotEndedForToday(s.id, nowTick)) : DAILY_SLOTS),
    [isToday, nowTick]
  );
  const rawSelectedSlots = weeklySlots[activeDay.dateKey] || [];
  const selectedSlots = isToday
    ? rawSelectedSlots.filter((id) => !isSlotEndedForToday(id, nowTick))
    : rawSelectedSlots;
  const isDayBooked = Boolean(confirmedDays[activeDay.dateKey]) && selectedSlots.length >= 1;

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
    if (isToday && isSlotEndedForToday(slotId, nowTick)) return;
    setSavedNotice(null);
    const current = selectedSlots;
    const updated = current.includes(slotId)
      ? current.filter((id) => id !== slotId)
      : [...current, slotId];
    persistConfirmedDays({ ...confirmedDays, [activeDay.dateKey]: false });
    persistWeeklySlots({
      ...weeklySlots,
      [activeDay.dateKey]: updated,
    });
  };

  const qualifiesForIncentive = selectedSlots.length >= 2;

  const handleBookForDay = () => {
    const validSelected = isToday
      ? selectedSlots.filter((id) => !isSlotEndedForToday(id, nowTick))
      : selectedSlots;
    if (validSelected.length < 1) return;
    persistWeeklySlots({
      ...weeklySlots,
      [activeDay.dateKey]: validSelected,
    });
    persistConfirmedDays({ ...confirmedDays, [activeDay.dateKey]: true });
    fetch(`${getApiBaseUrl()}/delivery/slots/weekly`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        partnerId,
        bookingDate: activeDay.dateKey,
        slotIds: validSelected,
      }),
    }).catch(() => {});
    if (isToday) {
      if (hasActiveBookedSlot(validSelected, new Date())) {
        setOnlineWithSlots(validSelected);
        onBookedAndGoOnline();
      } else {
        rememberBookedSlots(validSelected);
        setSavedNotice(
          `Booked ${validSelected.length} Feedo Prime Hours for Today! You can go Online during your booked Feedo Prime Hours timing.`
        );
      }
    } else {
      setSavedNotice(`Booked ${validSelected.length}/3 Feedo Prime Hours for ${activeDay.fullLabel}!`);
    }
  };

  const totalWeeklyBookedDays = days.filter((d) => (weeklySlots[d.dateKey] || []).length >= 1).length;

  return (
    <div className="space-y-4 pb-28 max-w-xl mx-auto w-full font-sans animate-fade-in">
      {/* Header Title */}
      <div className="flex items-center justify-between px-1">
        <div>
          <h1 className="text-xl font-black text-slate-900 tracking-tight">My Weekly Shifts</h1>
          <p className="text-xs text-slate-500 font-medium">
            Plan &amp; book Feedo Prime Hours for the week ({totalWeeklyBookedDays}/7 days booked)
          </p>
        </div>
      </div>

      {/* Any Two Feedo Prime Hours • 6 Hours Banner with FULL-WIDTH Completion Bar */}
      <div className="px-1 pt-1 pb-4 border-b border-slate-200/80 space-y-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
            <Target size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-sm sm:text-base font-black tracking-tight text-slate-900">
                Any Two Feedo Prime Hours <span className="text-amber-700">• 6 Hours</span>
              </h2>
              <span className="text-xs font-extrabold text-emerald-700 tabular-nums">
                {formatHoursMins(completedMinutesToday)} / 6h ({progressPercent}%)
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
              Login from any 2 Feedo Prime Hours (3h each compulsory) to be eligible for daily incentive.
            </p>
          </div>
        </div>

        {/* Full-Width Completion Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
            <span>Your Progress</span>
            <span className="text-slate-900 font-extrabold tabular-nums">
              {progressPercent}% Completed
            </span>
          </div>
          <div className="w-full h-3 bg-slate-200/80 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Work Schedule Calendar Card */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3.5 text-slate-900">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight leading-none">
              Work Schedule
            </h2>
            <p className="text-xs font-semibold text-slate-500 mt-1">
              {activeDay.fullLabel}
            </p>
          </div>
          <span className="text-[11px] font-bold text-amber-800 bg-[#FFFBF0] border border-amber-200 px-2.5 py-1 rounded-full">
            {selectedSlots.length}/3 Feedo Prime Hours
          </span>
        </div>

        <div className="border-t border-slate-100" />

        {/* MON – SUN Header */}
        <div className="grid grid-cols-7 items-center text-center">
          {['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((wd) => (
            <div key={wd} className="text-[10px] font-bold tracking-wider text-slate-400">
              {wd}
            </div>
          ))}
        </div>

        {/* Aligned Calendar Grid */}
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {Array.from({ length: days[0]?.monCol || 0 }, (_, emptyIdx) => (
            <div key={`empty-${emptyIdx}`} />
          ))}

          {days.map((d) => {
            const isSelected = selectedDayIdx === d.idx;
            const dayCount = (weeklySlots[d.dateKey] || []).length;
            return (
              <button
                key={d.dateKey}
                type="button"
                onClick={() => {
                  setSelectedDayIdx(d.idx);
                  setSavedNotice(null);
                }}
                className={`h-12 rounded-xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer border ${
                  isSelected
                    ? 'bg-[#FACC15] border-amber-400 text-slate-950 shadow-xs'
                    : 'bg-slate-50/80 hover:bg-[#FFFBF0] border-slate-200/70 hover:border-amber-200 text-slate-800'
                }`}
                aria-label={`${d.fullLabel}, ${dayCount} of 3 Feedo Prime Hours`}
              >
                <span className="text-sm font-extrabold tabular-nums leading-none">
                  {d.dateNum}
                </span>

                <span
                  className={`w-1.5 h-1.5 rounded-full transition-colors ${
                    isSelected
                      ? 'bg-slate-900'
                      : dayCount >= 2
                        ? 'bg-emerald-500'
                        : dayCount === 1
                          ? 'bg-amber-500'
                          : 'bg-slate-300'
                  }`}
                />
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

      {/* Daily Incentive Tiers & Rules */}
      <div className="bg-white rounded-2xl border border-amber-200 p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles size={16} className="text-amber-600" />
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-800">
                Daily Bonus Offer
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
              <span>How Daily Feedo Prime Hours &amp; Incentives Work (Read Carefully)</span>
            </div>
            <ul className="space-y-1.5 list-disc pl-4 leading-relaxed">
              <li>
                <strong>2 Feedo Prime Hours Compulsory:</strong> Select at least <strong>2 out of 3 daily Feedo Prime Hours</strong> before going online.
              </li>
              <li>
                <strong>3 Hours per Feedo Prime Hour (Compulsory):</strong> You must stay online and complete at least <strong>3 hours in each of your 2 Feedo Prime Hours</strong> (minimum <strong>6 hours</strong> total).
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

      {/* Daily Shift Cards with Status & Selection (No sun/moon icons) */}
      <div className="space-y-3">
        {availableSlotsForDay.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 text-center space-y-1.5">
            <p className="text-xs font-extrabold text-slate-800">
              All Feedo Prime Hours for today have ended.
            </p>
            <p className="text-[11px] text-slate-500 font-medium">
              Select an upcoming day above to book tomorrow&apos;s available Feedo Prime Hours.
            </p>
          </div>
        ) : availableSlotsForDay.map((slot) => {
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
                        <span>Select Feedo Prime Hours</span>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Feedo Prime Hours Selection Status + Book & Go Online CTA */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-slate-700">
            {activeDay.label} Feedo Prime Hours: <strong>{selectedSlots.length} / 3</strong>
          </span>
          {qualifiesForIncentive ? (
            <span className="inline-flex items-center gap-1 font-extrabold text-emerald-700">
              <CheckCircle2 size={14} />
              <span>2+ Feedo Prime Hours Selected (Incentive Eligible)</span>
            </span>
          ) : selectedSlots.length === 1 ? (
            <span className="font-bold text-amber-700">
              Single Feedo Prime Hour (Book 2+ for Incentive)
            </span>
          ) : (
            <span className="font-bold text-slate-500">
              Select at least 1 Feedo Prime Hour to book
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={selectedSlots.length < 1}
          onClick={handleBookForDay}
          className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#FACC15] to-amber-500 hover:from-amber-400 hover:to-amber-600 disabled:opacity-50 text-slate-950 font-black text-sm shadow-sm transition-all active:scale-[0.99] cursor-pointer"
        >
          {selectedSlots.length < 1
            ? `Select Feedo Prime Hours for ${activeDay.label}`
            : isToday
              ? `Book ${selectedSlots.length} Feedo Prime Hours & Go Online`
              : `Save ${selectedSlots.length} Feedo Prime Hours for ${activeDay.fullLabel}`}
        </button>
      </div>
    </div>
  );
};
