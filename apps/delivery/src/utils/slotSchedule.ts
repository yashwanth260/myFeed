export interface SlotWindow {
  id: string;
  group: string;
  timeRange: string;
  startMinutes: number;
  endMinutes: number;
}

export const DELIVERY_SLOT_WINDOWS: SlotWindow[] = [
  {
    id: 'slot-morning',
    group: 'Morning / Lunch',
    timeRange: '7:00 AM – 12:30 PM',
    startMinutes: 7 * 60,
    endMinutes: 12 * 60 + 30,
  },
  {
    id: 'slot-afternoon',
    group: 'Afternoon / Evening',
    timeRange: '12:30 PM – 6:00 PM',
    startMinutes: 12 * 60 + 30,
    endMinutes: 18 * 60,
  },
  {
    id: 'slot-dinner',
    group: 'Dinner',
    timeRange: '6:00 PM – 11:30 PM',
    startMinutes: 18 * 60,
    endMinutes: 23 * 60 + 30,
  },
];

export const WEEKLY_SLOTS_STORAGE_KEY = 'feedo_delivery_weekly_slots_v3';
export const CONFIRMED_DAYS_STORAGE_KEY = 'feedo_delivery_confirmed_days_v3';

export function toLocalDateKey(d: Date = new Date()): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getMinutesSinceMidnight(d: Date = new Date()): number {
  return d.getHours() * 60 + d.getMinutes();
}

export function getSlotWindow(slotId: string): SlotWindow | undefined {
  return DELIVERY_SLOT_WINDOWS.find((s) => s.id === slotId);
}

/** Returns true once the slot's end time has passed for today. */
export function isSlotEndedForToday(slotId: string, now: Date = new Date()): boolean {
  const win = getSlotWindow(slotId);
  if (!win) return false;
  return getMinutesSinceMidnight(now) >= win.endMinutes;
}

/** Returns true when `now` falls inside the slot's [start, end) window. */
export function isSlotActiveNow(slotId: string, now: Date = new Date()): boolean {
  const win = getSlotWindow(slotId);
  if (!win) return false;
  const mins = getMinutesSinceMidnight(now);
  return mins >= win.startMinutes && mins < win.endMinutes;
}

export function hasActiveBookedSlot(slotIds: string[], now: Date = new Date()): boolean {
  if (!Array.isArray(slotIds) || slotIds.length === 0) return false;
  return slotIds.some((id) => isSlotActiveNow(id, now));
}

export function areAllBookedSlotsExpired(slotIds: string[], now: Date = new Date()): boolean {
  if (!Array.isArray(slotIds) || slotIds.length === 0) return false;
  return slotIds.every((id) => isSlotEndedForToday(id, now));
}

export function getConfirmedTodayBookedSlots(now: Date = new Date()): string[] {
  const todayKey = toLocalDateKey(now);
  try {
    const confirmedRaw = localStorage.getItem(CONFIRMED_DAYS_STORAGE_KEY);
    const confirmedMap = confirmedRaw ? JSON.parse(confirmedRaw) : {};
    if (!confirmedMap || !confirmedMap[todayKey]) return [];

    const weeklyRaw = localStorage.getItem(WEEKLY_SLOTS_STORAGE_KEY);
    const weeklyMap = weeklyRaw ? JSON.parse(weeklyRaw) : {};
    const slots = weeklyMap?.[todayKey];
    return Array.isArray(slots) ? slots : [];
  } catch {
    return [];
  }
}

export function getNextUpcomingSlotLabel(slotIds: string[], now: Date = new Date()): string | null {
  const mins = getMinutesSinceMidnight(now);
  const upcoming = slotIds
    .map((id) => getSlotWindow(id))
    .filter((w): w is SlotWindow => Boolean(w) && w!.startMinutes > mins)
    .sort((a, b) => a.startMinutes - b.startMinutes);
  return upcoming.length > 0 ? upcoming[0].timeRange : null;
}
