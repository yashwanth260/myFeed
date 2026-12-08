import React, { useState } from 'react';
import { useDelivery } from '../../context/DeliveryContext';
import { Power, Loader2 } from 'lucide-react';
import {
  areAllBookedSlotsExpired,
  getConfirmedTodayBookedSlots,
  getNextUpcomingSlotLabel,
  hasActiveBookedSlot,
} from '../../utils/slotSchedule';

interface OnlineStatusCardProps {
  onRequestGoOnline?: () => void;
}

export const OnlineStatusCard: React.FC<OnlineStatusCardProps> = ({ onRequestGoOnline }) => {
  const { isOnline, goOffline, setOnlineWithSlots, bookedSlots } = useDelivery();
  const [isUpdating, setIsUpdating] = useState<boolean>(false);
  const [slotRestrictionNotice, setSlotRestrictionNotice] = useState<string | null>(null);

  const handleToggle = async () => {
    if (isUpdating) return;
    setSlotRestrictionNotice(null);

    if (isOnline) {
      setIsUpdating(true);
      try {
        await new Promise((resolve) => setTimeout(resolve, 200));
        goOffline();
      } catch (err) {
        console.error('Failed to update availability status', err);
      } finally {
        setIsUpdating(false);
      }
      return;
    }

    const now = new Date();
    const persistedToday = getConfirmedTodayBookedSlots(now);
    const effectiveSlots = persistedToday.length > 0 ? persistedToday : bookedSlots;

    // Step 1 & 5: No booked slot for today OR all booked slots expired -> navigate to slot booking
    if (effectiveSlots.length === 0 || areAllBookedSlotsExpired(effectiveSlots, now)) {
      if (onRequestGoOnline) {
        onRequestGoOnline();
      }
      return;
    }

    // Step 3 & 5: Current time is inside an already-booked slot -> go Online directly
    if (hasActiveBookedSlot(effectiveSlots, now)) {
      setIsUpdating(true);
      try {
        await new Promise((resolve) => setTimeout(resolve, 200));
        setOnlineWithSlots(effectiveSlots);
      } catch (err) {
        console.error('Failed to update availability status', err);
      } finally {
        setIsUpdating(false);
      }
      return;
    }

    // Step 4: Booked Feedo Prime Hours exist for later today, prevent going Online outside booked timings
    const nextRange = getNextUpcomingSlotLabel(effectiveSlots, now);
    setSlotRestrictionNotice(
      nextRange
        ? `Booked Feedo Prime Hours start at ${nextRange.split('–')[0].trim()}. You can go Online only during booked Feedo Prime Hours timings.`
        : 'You can go Online only during your booked Feedo Prime Hours timings.'
    );
  };

  return (
    <div className="w-full rounded-3xl bg-white border border-slate-100 p-3.5 sm:p-4 shadow-sm space-y-2.5 font-sans">
      {/* "Let's serve the food!" inside the box */}
      <div className="flex items-center justify-between">
        <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight text-left leading-tight">
          Let's serve the food!
        </h1>
        <div className="w-2.5 h-2.5 rounded-full bg-[#FACC15] shadow-xs" />
      </div>

      {/* Online / Offline Toggle Button inside the same box */}
      <button
        onClick={handleToggle}
        disabled={isUpdating}
        type="button"
        className={`w-full h-13 sm:h-14 rounded-2xl px-4 transition-all duration-300 flex items-center justify-between shadow-xs cursor-pointer select-none active:scale-[0.99] border ${
          isOnline
            ? 'bg-emerald-50 hover:bg-emerald-100/70 border-emerald-300/80 text-emerald-950'
            : 'bg-slate-50 hover:bg-slate-100/80 border-slate-200/90 text-slate-900'
        }`}
        aria-label="Toggle Online/Offline Availability"
      >
        {/* Left Side: Status Text & Indicator */}
        <div className="flex items-center gap-3">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors shadow-xs ${
              isOnline ? 'bg-emerald-100 text-emerald-700' : 'bg-white border border-slate-200 text-slate-500'
            }`}
          >
            {isUpdating ? (
              <Loader2 size={17} className="animate-spin text-amber-600" />
            ) : (
              <Power size={17} strokeWidth={2.5} />
            )}
          </div>

          <div className="flex flex-col items-start text-left">
            <span
              className={`text-base sm:text-lg font-extrabold tracking-wider uppercase leading-tight ${
                isOnline ? 'text-emerald-700' : 'text-slate-900'
              }`}
            >
              {isOnline ? 'ONLINE' : 'OFFLINE'}
            </span>
            <span className="text-[10.5px] font-medium text-slate-500">
              {isOnline ? 'Ready to receive orders' : 'Tap to go online'}
            </span>
          </div>
        </div>

        {/* Right Side: Smooth Pill Slider Track */}
        <div
          className={`w-12 h-6 rounded-full p-0.5 transition-colors duration-300 flex items-center ${
            isOnline ? 'bg-emerald-500 justify-end' : 'bg-slate-300 justify-start'
          }`}
        >
          <div className="w-5 h-5 rounded-full bg-white shadow-sm transition-all duration-300 flex items-center justify-center">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
              }`}
            />
          </div>
        </div>
      </button>

      {slotRestrictionNotice && !isOnline && (
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-900">
          <span>{slotRestrictionNotice}</span>
          {onRequestGoOnline && (
            <button
              type="button"
              onClick={onRequestGoOnline}
              className="underline font-extrabold text-amber-800 whitespace-nowrap cursor-pointer"
            >
              Feedo Prime Hours
            </button>
          )}
        </div>
      )}

      {isOnline && bookedSlots.length > 0 && (
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-[11px] font-bold text-emerald-800">
          <span>
            Active Feedo Prime Hours: {bookedSlots.length}/3
          </span>
          <span>
            {bookedSlots.length >= 2 ? 'Up to ₹299 Incentive Active' : 'Single Feedo Prime Hour • Book 2+ Feedo Prime Hours for Incentive'}
          </span>
        </div>
      )}
    </div>
  );
};
