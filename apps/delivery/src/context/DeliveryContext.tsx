import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { io } from 'socket.io-client';
import { Order, DeliveryState, GPSState, DailyMetrics, CategoryType } from '../types';
import { mockOrders, mockBatchedOffer } from '../data/mockOrders';
import { todayEarningsSummary } from '../data/mockEarnings';
import { orderAlertService } from '../services/orderAlertService';
import { deliveryApiBridge } from '../services/apiBridge';
import {
  startBackgroundTracking,
  updateBackgroundTrackingTarget,
  stopBackgroundTracking,
} from '../services/backgroundLocationService';
import { recordLoginHistoryEvent } from '../services/loginHistoryService';
import { useAuth } from './AuthContext';
import { getConfirmedTodayBookedSlots, hasActiveBookedSlot } from '../utils/slotSchedule';

interface DeliveryContextType {
  isOnline: boolean;
  toggleOnline: () => void;
  bookedSlots: string[];
  rememberBookedSlots: (slotIds: string[]) => void;
  setOnlineWithSlots: (slotIds: string[]) => void;
  goOffline: () => void;
  rejectedOrdersToday: number;
  penaltyOrders: number;
  qualifyingOrders: number;
  activeOrder: Order | null;
  activeOrders: Order[];
  activeOrderId: string | null;
  setActiveOrderId: (id: string) => void;
  offeredOrder: Order | null;
  ordersHistory: Order[];
  dailyMetrics: DailyMetrics;
  gpsState: GPSState;
  setGpsState: (state: GPSState) => void;
  acceptOrderOffer: () => void;
  declineOrderOffer: () => void;
  updateDeliveryState: (state: DeliveryState, orderId?: string) => void;
  verifyPickupCode: (code: string, orderId?: string) => boolean;
  verifyDeliveryOtp: (otp: string, orderId?: string) => boolean;
  completeCurrentOrder: (orderId?: string) => void;
  cancelActiveOrder: (reason: string, orderId?: string) => void;
  triggerDemoOffer: (category?: CategoryType, isBatched?: boolean) => void;
  resetDemoData: () => void;
  lastCompletedEarning: number | null;
  lastDeliveryEarning: number | null;
  lastTipAmount: number | null;
  showSuccessModal: boolean;
  closeSuccessModal: () => void;
  isStoreCodeIncorrect: boolean;
  isCustomerOtpIncorrect: boolean;

  // Section 11: Cancellation Limit
  cancellationsToday: number;
  remainingCancellations: number;
  cancellationLimitReached: boolean;
  refreshCancellationStatus: () => Promise<void>;

  // Section 13: Capacity & Route Status
  capacityFullError: string | null;
  routeIncompatibleError: string | null;
  clearErrors: () => void;
}

const DeliveryContext = createContext<DeliveryContextType | undefined>(undefined);

const mapDeliveryCategory = (raw?: string): CategoryType => {
  const val = String(raw || 'FOOD').toUpperCase();
  if (val === 'GROCERIES' || val === 'GROCERY' || val === 'FEEDOMART') return 'GROCERY';
  if (val === 'MEAT') return 'MEAT';
  return 'FOOD';
};

export const DeliveryProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { partner } = useAuth();
  const driverId = partner?.id || '';
  const accountKey = (
    (typeof localStorage !== 'undefined' ? localStorage.getItem('feedo_delivery_active_account_key') : '') ||
    partner?.email ||
    partner?.id ||
    'guest'
  )
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '_');

  const historyStorageKey = `feedo_delivery_history_${accountKey}`;
  const onlineStorageKey = `feedo_delivery_online_status_${accountKey}`;
  const rejectDateStorageKey = `feedo_delivery_reject_date_${accountKey}`;
  const rejectCountStorageKey = `feedo_delivery_reject_count_${accountKey}`;
  const bookedSlotsStorageKey = `feedo_delivery_booked_slots_${accountKey}`;
  const handledOffersStorageKey = `feedo_handled_offers_${accountKey}`;

  const [bookedSlots, setBookedSlots] = useState<string[]>(() => {
    try {
      const confirmedToday = getConfirmedTodayBookedSlots();
      if (confirmedToday.length > 0) return confirmedToday;
      const saved = sessionStorage.getItem(bookedSlotsStorageKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [isOnline, setIsOnline] = useState<boolean>(() => {
    try {
      const confirmedToday = getConfirmedTodayBookedSlots();
      const savedSession = sessionStorage.getItem(bookedSlotsStorageKey);
      const slots = confirmedToday.length > 0 ? confirmedToday : (savedSession ? JSON.parse(savedSession) : []);
      return (
        localStorage.getItem(onlineStorageKey) === 'true' &&
        partner?.accountStatus === 'APPROVED' &&
        hasActiveBookedSlot(slots)
      );
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!driverId) return;
    if (isOnline && partner?.accountStatus === 'APPROVED' && hasActiveBookedSlot(bookedSlots)) {
      deliveryApiBridge.setDutyStatus(true, driverId).catch(() => {});
    } else if (isOnline && !hasActiveBookedSlot(bookedSlots)) {
      setIsOnline(false);
      try {
        localStorage.setItem(onlineStorageKey, 'false');
      } catch {}
      deliveryApiBridge.setDutyStatus(false, driverId).catch(() => {});
    }
  }, [driverId, onlineStorageKey]);
  const [rejectedOrdersToday, setRejectedOrdersToday] = useState<number>(() => {
    try {
      const todayKey = new Date().toISOString().slice(0, 10);
      const savedDate = localStorage.getItem(rejectDateStorageKey);
      if (savedDate !== todayKey) return 0;
      return Number(localStorage.getItem(rejectCountStorageKey) || '0') || 0;
    } catch {
      return 0;
    }
  });

  // Track dismissed, expired & accepted offer IDs so they never loop
  const [handledOfferIds, setHandledOfferIds] = useState<Set<string>>(() => {
    try {
      const saved = sessionStorage.getItem(handledOffersStorageKey);
      return saved ? new Set(JSON.parse(saved)) : new Set<string>();
    } catch {
      return new Set<string>();
    }
  });

  const markOfferHandled = (orderId: string) => {
    if (!orderId) return;
    setHandledOfferIds((prev) => {
      const updated = new Set(prev).add(orderId);
      try {
        sessionStorage.setItem(handledOffersStorageKey, JSON.stringify(Array.from(updated)));
      } catch { }
      return updated;
    });
  };

  const [activeOrders, setActiveOrders] = useState<Order[]>([]);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [offeredOrder, setOfferedOrder] = useState<Order | null>(null);
  const [ordersHistory, setOrdersHistory] = useState<Order[]>(() => {
    try {
      const saved = localStorage.getItem(historyStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch { }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(historyStorageKey, JSON.stringify(ordersHistory));
    } catch { }
  }, [ordersHistory, historyStorageKey]);

  // Clear old partner session state when logging out or switching emails
  useEffect(() => {
    const handleAccountReset = () => {
      setActiveOrders([]);
      setActiveOrderId(null);
      setOfferedOrder(null);
      setOrdersHistory([]);
      setIsOnline(false);
      setRejectedOrdersToday(0);
    };
    window.addEventListener('feedo-delivery-account-reset', handleAccountReset);
    return () => window.removeEventListener('feedo-delivery-account-reset', handleAccountReset);
  }, []);

  useEffect(() => {
    if (!driverId) return;
    let cancelled = false;
    const loadHistory = async () => {
      const remote = await deliveryApiBridge.fetchOrderHistory(driverId);
      if (cancelled || !Array.isArray(remote) || remote.length === 0) return;
      const mapped: Order[] = remote.map((bo: any) => ({
        id: bo.id,
        category: mapDeliveryCategory(bo.category || bo.businessCategory),
        store: {
          name: bo.restaurant?.name || 'Feedo Partner Kitchen',
          address: bo.restaurant?.address || 'Bengaluru',
          phone: '+91 98765 43210',
          lat: bo.restaurant?.lat || 13.4355,
          lng: bo.restaurant?.lng || 77.7270,
        },
        customer: {
          name: bo.customer?.name || 'Customer',
          address: bo.customer?.address || 'Devanahalli',
          phone: '+91 98123 45678',
          lat: bo.customer?.lat || 13.2473,
          lng: bo.customer?.lng || 77.7126,
        },
        distanceToPickup: 1.2,
        deliveryDistance: bo.deliveryDistance || 2.5,
        totalDistance: Number(((bo.deliveryDistance || 2.5) + 1.2).toFixed(1)),
        estimatedEarnings: bo.estimatedEarnings || bo.payoutInr || 40.0,
        earningsBreakdown: {
          deliveryEarning: bo.payoutInr || 25.0,
          basePay: 20.0,
          distancePay: Math.max(0, (bo.payoutInr || 25.0) - 20.0),
          surgeBonus: 0,
          tip: 0,
        },
        estimatedTime: 18,
        items: bo.items || [],
        itemCount: bo.itemCount || 1,
        zone: 'Bengaluru',
        pickupCode: bo.pickupCode || '4821',
        deliveryOtp: bo.deliveryOtp || '9102',
        status: bo.status === 'CANCELLED' ? 'CANCELLED' : 'COMPLETED',
        createdAt: bo.createdAt || 'Today',
        deliveredAt: bo.deliveredAt || 'Delivered',
      }));
      setOrdersHistory((prev) => {
        const seen = new Set(mapped.map((m) => m.id));
        const localOnly = prev.filter((p) => !seen.has(p.id));
        return [...mapped, ...localOnly];
      });
      const completedTrips = mapped.filter((m) => m.status === 'COMPLETED');
      if (completedTrips.length > 0) {
        const totalEarnings = Number(
          completedTrips.reduce((s, o) => s + (o.estimatedEarnings || 0), 0).toFixed(2),
        );
        const totalDist = Number(
          completedTrips.reduce((s, o) => s + (o.deliveryDistance || 0), 0).toFixed(1),
        );
        setDailyMetrics((prev) => ({
          ...prev,
          ordersCompleted: Math.max(prev.ordersCompleted, completedTrips.length),
          earnings: Math.max(prev.earnings, totalEarnings),
          distanceKm: Math.max(prev.distanceKm, totalDist),
        }));
      }
    };
    loadHistory();
    return () => {
      cancelled = true;
    };
  }, [driverId]);
  const [gpsState, setGpsState] = useState<GPSState>('NORMAL');
  const [lastCompletedEarning, setLastCompletedEarning] = useState<number | null>(null);
  const [lastDeliveryEarning, setLastDeliveryEarning] = useState<number | null>(null);
  const [lastTipAmount, setLastTipAmount] = useState<number | null>(null);
  const [showSuccessModal, setShowSuccessModal] = useState<boolean>(false);
  const [isStoreCodeIncorrect, setIsStoreCodeIncorrect] = useState<boolean>(false);
  const [isCustomerOtpIncorrect, setIsCustomerOtpIncorrect] = useState<boolean>(false);

  // Section 11: Cancellation limit state (reset at midnight IST)
  const [cancellationsToday, setCancellationsToday] = useState<number>(0);
  const [remainingCancellations, setRemainingCancellations] = useState<number>(5);

  // Section 13: Capacity and route compatibility alerts
  const [capacityFullError, setCapacityFullError] = useState<string | null>(null);
  const [routeIncompatibleError, setRouteIncompatibleError] = useState<string | null>(null);

  const todayMetricsKey = `feedo_delivery_daily_metrics_${accountKey}_${new Date().toISOString().slice(0, 10)}`;
  const [dailyMetrics, setDailyMetrics] = useState<DailyMetrics>(() => {
    try {
      const saved = localStorage.getItem(todayMetricsKey);
      if (saved) return JSON.parse(saved);
    } catch { }
    return {
      earnings: 0,
      ordersCompleted: 0,
      distanceKm: 0,
      onlineTimeMinutes: 0,
      acceptanceRate: 100,
      completionRate: 100,
    };
  });

  // Reload per-account state cleanly whenever the active partner account changes
  useEffect(() => {
    try {
      const savedHist = localStorage.getItem(historyStorageKey);
      setOrdersHistory(savedHist ? (JSON.parse(savedHist) || []) : []);
    } catch {
      setOrdersHistory([]);
    }
    try {
      const savedMetrics = localStorage.getItem(todayMetricsKey);
      setDailyMetrics(
        savedMetrics
          ? JSON.parse(savedMetrics)
          : {
              earnings: 0,
              ordersCompleted: 0,
              distanceKm: 0,
              onlineTimeMinutes: 0,
              acceptanceRate: 100,
              completionRate: 100,
            }
      );
    } catch {
      setDailyMetrics({
        earnings: 0,
        ordersCompleted: 0,
        distanceKm: 0,
        onlineTimeMinutes: 0,
        acceptanceRate: 100,
        completionRate: 100,
      });
    }
    try {
      const todayKey = new Date().toISOString().slice(0, 10);
      const savedDate = localStorage.getItem(rejectDateStorageKey);
      setRejectedOrdersToday(savedDate === todayKey ? (Number(localStorage.getItem(rejectCountStorageKey) || '0') || 0) : 0);
    } catch {
      setRejectedOrdersToday(0);
    }
    try {
      const savedHandled = sessionStorage.getItem(handledOffersStorageKey);
      setHandledOfferIds(savedHandled ? new Set(JSON.parse(savedHandled)) : new Set<string>());
    } catch {
      setHandledOfferIds(new Set<string>());
    }
  }, [accountKey, historyStorageKey, todayMetricsKey, rejectDateStorageKey, rejectCountStorageKey, handledOffersStorageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(todayMetricsKey, JSON.stringify(dailyMetrics));
    } catch { }
  }, [dailyMetrics, todayMetricsKey]);

  useEffect(() => {
    if (!isOnline) return;
    setDailyMetrics((prev) => (prev.onlineTimeMinutes === 0 ? { ...prev, onlineTimeMinutes: 1 } : prev));
    const timer = setInterval(() => {
      setDailyMetrics((prev) => ({ ...prev, onlineTimeMinutes: prev.onlineTimeMinutes + 1 }));
    }, 60_000);
    return () => clearInterval(timer);
  }, [isOnline]);

  // Current active order getter
  const activeOrder: Order | null =
    activeOrders.find((o) => o.id === activeOrderId) || (activeOrders.length > 0 ? activeOrders[0] : null);

  useEffect(() => {
    if (!isOnline) {
      stopBackgroundTracking().catch(() => {});
      return;
    }

    startBackgroundTracking({
      orderId: activeOrder?.id || '',
      driverId,
    }).catch(() => {});

    return () => {
      stopBackgroundTracking().catch(() => {});
    };
  }, [isOnline, driverId]);

  useEffect(() => {
    if (!isOnline) return;
    updateBackgroundTrackingTarget({
      orderId: activeOrder?.id || '',
      driverId,
    });
  }, [isOnline, activeOrder?.id, driverId]);

  const refreshCancellationStatus = async () => {
    // Local calculation based on cancellations recorded today
    setRemainingCancellations(Math.max(0, 5 - cancellationsToday));
  };

  // Check real backend offers ONLY when Rider is Online, has NO active orders, and no current offer
  useEffect(() => {
    let isCancelled = false;

    const checkOffers = async () => {
      // NEVER trigger or display when Offline, unauthenticated, or when rider already has active deliveries, or pending offer
      const token =
        typeof window !== 'undefined'
          ? window.localStorage.getItem('feedo_delivery_token') || window.localStorage.getItem('feedo_token')
          : null;
      if (!token || !isOnline || activeOrders.length > 0 || !!activeOrder || !!offeredOrder) {
        return;
      }

      try {
        let riderLat: number | undefined;
        let riderLng: number | undefined;
        try {
          const cachedLoc = (window as any).__feedoLastRiderCoords;
          if (cachedLoc && Number.isFinite(cachedLoc.lat) && Number.isFinite(cachedLoc.lng)) {
            riderLat = cachedLoc.lat;
            riderLng = cachedLoc.lng;
          }
        } catch {}
        const backendOffers = await deliveryApiBridge.fetchAvailableOffers(driverId, riderLat, riderLng);
        if (!isCancelled && backendOffers && backendOffers.length > 0) {
          // Find first backend offer that has NOT already been accepted, declined or expired
          const bo = backendOffers.find(
            (o) => !handledOfferIds.has(o.orderId || o.assignmentId || '')
          );

          if (bo) {
            const offerId = bo.orderId || bo.assignmentId || 'ORD-CC-8821';
            const mappedItems = Array.isArray(bo.items) && bo.items.length > 0
              ? bo.items.map((it: any, idx: number) => ({
                id: it.id || `item-${idx}`,
                name: it.name || 'Menu Item',
                quantity: it.quantity || 1,
                price: typeof it.price === 'number' ? it.price : Math.round((it.pricePaise || 15000) / 100),
              }))
              : [{ id: 'i1', name: bo.itemsSummary || 'Order Items', quantity: bo.itemsCount || 1, price: 199 }];
            const mappedOffer: Order = {
              id: offerId,
              orderNumber: bo.orderNumber || offerId,
              category: mapDeliveryCategory(bo.category || bo.businessCategory),
              store: {
                name: bo.restaurant?.name || 'Feedo Partner Kitchen',
                address: bo.restaurant?.address || 'Bengaluru',
                phone: bo.restaurant?.phone || '+91 98765 43210',
                lat: bo.restaurant?.lat || 13.4355,
                lng: bo.restaurant?.lng || 77.7270,
                preparationStatus: bo.status === 'READY_FOR_PICKUP' ? 'Food Ready for Pickup' : 'Kitchen Preparing',
              },
              customer: {
                name: bo.customer?.name || 'Customer',
                address: bo.customer?.address || bo.dropAddress || 'Devanahalli',
                phone: bo.customer?.phone || '+91 98123 45678',
                lat: bo.customer?.lat || 13.2473,
                lng: bo.customer?.lng || 77.7126,
                instructions: 'Leave at doorstep if bell not answered',
              },
              distanceToPickup: Number((bo.distanceToPickupKm ?? 1.2).toFixed(1)),
              deliveryDistance: Number((bo.estimatedDistanceKm || 2.6).toFixed(1)),
              totalDistance: Number(((bo.estimatedDistanceKm || 2.6) + (bo.distanceToPickupKm ?? 1.2)).toFixed(1)),
              estimatedEarnings: bo.payoutInr || (bo.payoutAmountPaise ? bo.payoutAmountPaise / 100 : 40.0),
              earningsBreakdown: {
                deliveryEarning: bo.payoutInr || (bo.payoutAmountPaise ? bo.payoutAmountPaise / 100 : 25.0),
                basePay: 20.0,
                distancePay: 5.0,
                surgeBonus: 0,
                tip: 15.0,
              },
              estimatedTime: bo.estimatedDurationMin || 18,
              items: mappedItems,
              itemCount: bo.itemsCount || mappedItems.reduce((s: number, i: any) => s + (i.quantity || 1), 0),
              zone: 'Bengaluru',
              pickupCode: bo.pickupCode || '4821',
              deliveryOtp: bo.deliveryOtp || '9102',
              status: 'OFFERED',
              createdAt: 'Just Now',
            };
            setOfferedOrder(mappedOffer);
          }
        }
      } catch {
        // Silent failure - do not show unprompted simulated popups
      }
    };

    checkOffers();
    const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
    const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
    const apiBase = (import.meta as any).env?.VITE_API_URL || (import.meta as any).env?.VITE_API_BASE_URL || (isHttps ? '/api/v1' : `http://${host}:4000/api/v1`);
    const wsBase = apiBase === '/api/v1' ? '' : apiBase.replace(/\/api\/v1\/?$/, '');
    let socket: ReturnType<typeof io> | null = null;

    const connectSocket = () => {
      socket?.disconnect();
      const token =
        typeof window !== 'undefined'
          ? window.localStorage.getItem('feedo_delivery_token') || window.localStorage.getItem('feedo_token')
          : null;
      if (!isOnline || !token) {
        socket = null;
        return;
      }
      socket = io(`${wsBase}/orders`, { auth: { token }, transports: ['websocket', 'polling'] });
      socket.on('delivery:offers_updated', () => { checkOffers(); });
      socket.on('order:status_updated', () => { checkOffers(); });
      socket.on('kitchen:ready_for_pickup', () => { checkOffers(); });
      socket.on('courier:dispatch_offered', () => { checkOffers(); });
      socket.on('delivery:offer_claimed', (data: { orderId?: string }) => {
        if (!data?.orderId) return;
        markOfferHandled(data.orderId);
        setOfferedOrder((prev) => {
          if (prev?.id === data.orderId) {
            orderAlertService.stopAlert();
            return null;
          }
          return prev;
        });
      });
    };

    connectSocket();
    const handleAuthOrFocus = () => {
      connectSocket();
      if (!document.hidden) checkOffers();
    };
    window.addEventListener('feedo-delivery-auth-changed', handleAuthOrFocus);
    window.addEventListener('focus', handleAuthOrFocus);
    const pollTimer = isOnline
      ? setInterval(() => {
        if (!document.hidden) checkOffers();
      }, 4_000)
      : null;
    return () => {
      isCancelled = true;
      if (pollTimer) clearInterval(pollTimer);
      window.removeEventListener('feedo-delivery-auth-changed', handleAuthOrFocus);
      window.removeEventListener('focus', handleAuthOrFocus);
      socket?.disconnect();
    };
  }, [isOnline, activeOrders.length, activeOrder, offeredOrder, handledOfferIds, driverId]);

  const rememberBookedSlots = (slotIds: string[]) => {
    setBookedSlots(slotIds);
    try {
      sessionStorage.setItem(bookedSlotsStorageKey, JSON.stringify(slotIds));
    } catch {}
  };

  const setOnlineWithSlots = (slotIds: string[]) => {
    rememberBookedSlots(slotIds);
    if (!hasActiveBookedSlot(slotIds)) {
      return;
    }
    try {
      localStorage.setItem(onlineStorageKey, 'true');
    } catch {}
    setIsOnline(true);
    deliveryApiBridge.setDutyStatus(true, driverId);
    recordLoginHistoryEvent({
      eventType: 'GO_ONLINE',
      location: partner?.currentZone || 'Bengaluru • Active Zone',
      details: `Booked ${slotIds.length} Feedo Prime Hours • Went Online`,
    });
  };

  const goOffline = () => {
    setIsOnline(false);
    try {
      localStorage.setItem(onlineStorageKey, 'false');
    } catch {}
    deliveryApiBridge.setDutyStatus(false, driverId);
    orderAlertService.stopAlert();
    setOfferedOrder(null);
    recordLoginHistoryEvent({
      eventType: 'GO_OFFLINE',
      location: partner?.currentZone || 'Bengaluru • Active Zone',
    });
  };

  // Automatically enforce slot timing window while Online
  useEffect(() => {
    if (!isOnline) return;
    const timer = setInterval(() => {
      const confirmedToday = getConfirmedTodayBookedSlots();
      const slotsToCheck = confirmedToday.length > 0 ? confirmedToday : bookedSlots;
      if (!hasActiveBookedSlot(slotsToCheck)) {
        goOffline();
      }
    }, 30_000);
    return () => clearInterval(timer);
  }, [isOnline, bookedSlots]);

  const toggleOnline = () => {
    const nextState = !isOnline;
    if (nextState) {
      const confirmedToday = getConfirmedTodayBookedSlots();
      const effectiveSlots = confirmedToday.length > 0 ? confirmedToday : bookedSlots;
      if (hasActiveBookedSlot(effectiveSlots)) {
        setOnlineWithSlots(effectiveSlots);
      }
    } else {
      goOffline();
    }
  };

  const clearErrors = () => {
    setCapacityFullError(null);
    setRouteIncompatibleError(null);
  };

  /**
   * Section 13: Validates route compatibility before accepting an additional order.
   * Checks excessive detours from current rider position or active order stops.
   */
  const validateRouteCompatibility = (newOrder: Order, currentActive: Order[]): boolean => {
    if (currentActive.length === 0) return true;

    // Check if new pickup is within maximum reasonable detour (8.0 KM)
    if (newOrder.distanceToPickup > 8.0) {
      return false;
    }

    // Check if total trip span exceeds maximum delivery cluster span (12.0 KM)
    if (newOrder.deliveryDistance > 12.0) {
      return false;
    }

    return true;
  };

  /**
   * Section 10 & 13: Accept Order Offer:
   * - Stops loud alert sound and vibration immediately
   * - Validates maximum 5 active orders limit
   * - Validates route compatibility against ongoing active orders
   */
  const acceptOrderOffer = async () => {
    if (!offeredOrder) return;
    orderAlertService.stopAlert();
    clearErrors();

    // Section 13.A: Enforce maximum order capacity (max 5)
    if (activeOrders.length >= 5) {
      setCapacityFullError('You have reached your maximum active order capacity of 5.');
      return;
    }

    // Section 13.C: Enforce route compatibility
    const isCompatible = validateRouteCompatibility(offeredOrder, activeOrders);
    if (!isCompatible) {
      setRouteIncompatibleError(
        'This order cannot be added to your current delivery route because its pickup or delivery location is not compatible with your ongoing orders.'
      );
      return;
    }

    const accepted: Order = {
      ...offeredOrder,
      status: 'ACCEPTED',
      createdAtIso: offeredOrder.createdAtIso || new Date().toISOString(),
      acceptedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    if (offeredOrder.id) {
      markOfferHandled(offeredOrder.id);
      const acceptRes = await deliveryApiBridge.acceptOffer(offeredOrder.id, driverId);
      if (!acceptRes.ok) {
        setOfferedOrder(null);
        setRouteIncompatibleError(
          acceptRes.conflict
            ? 'This order was just accepted by another nearby delivery partner.'
            : acceptRes.error || 'Could not accept this order. Please try another.',
        );
        return;
      }
    }

    setActiveOrders((prev) => [...prev, accepted]);
    setActiveOrderId(accepted.id);
    setOfferedOrder(null);
    setGpsState('NORMAL');
  };

  const declineOrderOffer = () => {
    if (offeredOrder?.id) {
      markOfferHandled(offeredOrder.id);
    }
    setRejectedOrdersToday((prev) => {
      const next = prev + 1;
      try {
        localStorage.setItem(rejectDateStorageKey, new Date().toISOString().slice(0, 10));
        localStorage.setItem(rejectCountStorageKey, String(next));
      } catch {}
      return next;
    });
    orderAlertService.stopAlert();
    setOfferedOrder(null);
  };

  const updateDeliveryState = (newState: DeliveryState, targetOrderId?: string) => {
    const targetId = targetOrderId || (activeOrder ? activeOrder.id : null);
    if (!targetId) return;

    setActiveOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === targetId) {
          return {
            ...ord,
            status: newState,
            ...(newState === 'PICKED_UP'
              ? {
                  pickedUpAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                  pickedUpAtIso: new Date().toISOString(),
                }
              : {}),
          };
        }
        return ord;
      })
    );
    if (newState === 'GOING_TO_CUSTOMER') {
      deliveryApiBridge.advanceDeliveryStep(targetId, 'START_DELIVERY', driverId);
    }
  };

  /**
   * Section 13.F: Verifies pickup secret-code for the individual order.
   * Unmasks customer delivery address ONLY for this specific order after verification.
   */
  const verifyPickupCode = (code: string, targetOrderId?: string): boolean => {
    const target = activeOrders.find((o) => o.id === (targetOrderId || activeOrderId)) || activeOrder;
    if (!target) return false;
    const trimmed = code.trim();

    if (trimmed && trimmed === target.pickupCode) {
      setIsStoreCodeIncorrect(false);
      updateDeliveryState('PICKED_UP', target.id);
      deliveryApiBridge.advanceDeliveryStep(target.id, 'PICKUP', driverId, trimmed);
      return true;
    } else {
      setIsStoreCodeIncorrect(true);
      return false;
    }
  };

  /**
   * Section 13.F: Verifies 4-digit customer OTP for the individual order.
   */
  const verifyDeliveryOtp = (otp: string, targetOrderId?: string): boolean => {
    const target = activeOrders.find((o) => o.id === (targetOrderId || activeOrderId)) || activeOrder;
    if (!target) return false;
    const trimmed = otp.trim();

    if (trimmed && trimmed === target.deliveryOtp) {
      setIsCustomerOtpIncorrect(false);
      completeCurrentOrder(target.id, trimmed);
      return true;
    } else {
      setIsCustomerOtpIncorrect(true);
      return false;
    }
  };

  /**
   * Section 13: Completes a specific active order:
   * - Calculates independent earnings and tips according to business rules
   * - Releases 1 active order slot (updating capacity)
   * - Synchronizes status updates instantly
   */
  const completeCurrentOrder = async (targetOrderId?: string, verifiedOtp?: string) => {
    const target = activeOrders.find((o) => o.id === (targetOrderId || activeOrderId)) || activeOrder;
    if (!target) return;

    // Delivery calculation according to internal business rules:
    // Distance < 3 KM -> ₹20.00
    // Distance >= 3 KM -> distance_km * ₹5.30
    const dist = target.deliveryDistance;
    const deliveryEarning = dist < 3 ? 20.0 : Number((dist * 5.3).toFixed(2));
    const tip = Number((target.earningsBreakdown.tip || 0).toFixed(2));
    const totalEarned = Number((deliveryEarning + tip).toFixed(2));

    const completedOrder: Order = {
      ...target,
      estimatedEarnings: totalEarned,
      earningsBreakdown: {
        ...target.earningsBreakdown,
        deliveryEarning,
        basePay: dist < 3 ? 20.0 : 0.0,
        distancePay: dist < 3 ? 0.0 : deliveryEarning,
        surgeBonus: 0,
        tip,
      },
      status: 'COMPLETED',
      createdAtIso: target.createdAtIso || new Date().toISOString(),
      deliveredAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      deliveredAtIso: new Date().toISOString(),
    };

    setOrdersHistory((prev) => [completedOrder, ...prev]);
    setLastCompletedEarning(totalEarned);
    setLastDeliveryEarning(deliveryEarning);
    setLastTipAmount(tip);

    setDailyMetrics((prev) => ({
      ...prev,
      earnings: Number((prev.earnings + totalEarned).toFixed(2)),
      ordersCompleted: prev.ordersCompleted + 1,
      distanceKm: Number((prev.distanceKm + dist).toFixed(1)),
    }));

    // Release capacity slot by removing completed order from active orders
    setActiveOrders((prev) => {
      const remaining = prev.filter((o) => o.id !== target.id);
      if (activeOrderId === target.id) {
        setActiveOrderId(remaining.length > 0 ? remaining[0].id : null);
      }
      return remaining;
    });

    setShowSuccessModal(true);
    deliveryApiBridge.advanceDeliveryStep(target.id, 'COMPLETE_DELIVERY', driverId, verifiedOtp);


  };

  /**
   * Section 11 & Section 13: Cancel an accepted order:
   * - Enforces daily cancellation limit of 5 orders per calendar day (Asia/Kolkata)
   * - Releases 1 active order slot upon legitimate cancellation
   * - Synchronizes cancellation across local order history
   */
  const cancelActiveOrder = async (reason: string, targetOrderId?: string) => {
    const target = activeOrders.find((o) => o.id === (targetOrderId || activeOrderId)) || activeOrder;
    if (!target) return;

    // Check daily cancellation limit
    if (remainingCancellations <= 0) {
      alert(
        'You have reached your daily cancellation limit of 5 orders. You can cancel accepted orders again after 12:00 AM IST.'
      );
      return;
    }

    const cancelled: Order = {
      ...target,
      status: 'CANCELLED',
      cancellationReason: reason,
    };

    setOrdersHistory((prev) => [cancelled, ...prev]);

    // Release capacity slot by removing cancelled order from active orders
    setActiveOrders((prev) => {
      const remaining = prev.filter((o) => o.id !== target.id);
      if (activeOrderId === target.id) {
        setActiveOrderId(remaining.length > 0 ? remaining[0].id : null);
      }
      return remaining;
    });

    // Update daily cancellation count locally
    const newCount = cancellationsToday + 1;
    setCancellationsToday(newCount);
    setRemainingCancellations(Math.max(0, 5 - newCount));


  };

  const triggerDemoOffer = (category?: CategoryType, isBatched?: boolean) => {
    clearErrors();

    // Do NOT trigger if rider is Offline
    if (!isOnline) {
      return;
    }

    // Do NOT trigger if rider already has an active delivery
    if (activeOrders.length > 0 || activeOrder) {
      return;
    }

    if (activeOrders.length >= 5) {
      setCapacityFullError('You have reached your maximum active order capacity of 5.');
      return;
    }

    if (isBatched) {
      const batchedId = `BATCH-${Math.floor(1000 + Math.random() * 9000)}`;
      setOfferedOrder({ ...mockBatchedOffer, id: batchedId, status: 'OFFERED' });
      return;
    }

    const cat = category || 'FOOD';
    const sampleNames: Record<CategoryType, string> = {
      FOOD: 'Truffles Bistro',
      GROCERY: 'Nature Basket Superstore',
      VEGETABLES: 'Hopcoms Fresh Vegetables',
      MEAT: 'Meat One Butchery',
      FASHION: 'Zudio Fast Fashion',
      ELECTRONICS: 'Reliance Digital',
      HYPERLOCAL: 'FedEx Document Center',
    };

    // Find first unhandled mock order or generate a fresh unique one
    const unhandled = mockOrders.find((m) => !handledOfferIds.has(m.id));
    const randomSuffix = Math.floor(100000 + Math.random() * 900000);

    const newOffer: Order = unhandled
      ? { ...unhandled, status: 'OFFERED' }
      : {
        id: `FD${randomSuffix}`,
        category: cat,
        store: {
          name: sampleNames[cat],
          address: '100 Feet Rd, Indiranagar, Bengaluru',
          phone: '+91 98765 99887',
          lat: 12.9784,
          lng: 77.6408,
          preparationStatus: 'Package Ready for Dispatch',
        },
        customer: {
          name: 'Siddharth V.',
          address: 'Tower 4, Apt 301, Century Saras, Yelahanka',
          phone: '+91 98111 22334',
          lat: 13.0982,
          lng: 77.596,
          instructions: 'Hand over to security at main gate.',
        },
        distanceToPickup: 1.4,
        deliveryDistance: 5.0,
        totalDistance: 6.4,
        estimatedEarnings: 46.5,
        earningsBreakdown: {
          deliveryEarning: 26.5,
          basePay: 0.0,
          distancePay: 26.5,
          surgeBonus: 0,
          tip: 20.0,
        },
        estimatedTime: 22,
        items: [{ id: 'di1', name: `Express ${cat} Package`, quantity: 1, price: 499 }],
        itemCount: 1,
        zone: 'Indiranagar',
        pickupCode: '4821',
        deliveryOtp: '9102',
        status: 'OFFERED',
        createdAt: 'Just now',
      };

    setOfferedOrder(newOffer);
  };

  const resetDemoData = () => {
    setActiveOrders([]);
    setActiveOrderId(null);
    setOfferedOrder(null);
    setOrdersHistory(mockOrders);
    setCancellationsToday(0);
    setRemainingCancellations(5);
    setHandledOfferIds(new Set<string>());
    try {
      sessionStorage.removeItem(handledOffersStorageKey);
    } catch { }
    clearErrors();
    setDailyMetrics({
      earnings: todayEarningsSummary.total,
      ordersCompleted: 12,
      distanceKm: 37.4,
      onlineTimeMinutes: 384,
      acceptanceRate: 96,
      completionRate: 98,
    });
    setGpsState('NORMAL');
  };

  const closeSuccessModal = () => {
    setShowSuccessModal(false);
  };

  const penaltyOrders = rejectedOrdersToday > 2 ? 2 : 0;
  const qualifyingOrders = Math.max(0, (dailyMetrics?.ordersCompleted || 0) - penaltyOrders);

  return (
    <DeliveryContext.Provider
      value={{
        isOnline,
        toggleOnline,
        bookedSlots,
        rememberBookedSlots,
        setOnlineWithSlots,
        goOffline,
        rejectedOrdersToday,
        penaltyOrders,
        qualifyingOrders,
        activeOrder,
        activeOrders,
        activeOrderId,
        setActiveOrderId,
        offeredOrder,
        ordersHistory,
        dailyMetrics,
        gpsState,
        setGpsState,
        acceptOrderOffer,
        declineOrderOffer,
        updateDeliveryState,
        verifyPickupCode,
        verifyDeliveryOtp,
        completeCurrentOrder,
        cancelActiveOrder,
        triggerDemoOffer,
        resetDemoData,
        lastCompletedEarning,
        lastDeliveryEarning,
        lastTipAmount,
        showSuccessModal,
        closeSuccessModal,
        isStoreCodeIncorrect,
        isCustomerOtpIncorrect,
        cancellationsToday,
        remainingCancellations,
        cancellationLimitReached: remainingCancellations <= 0,
        refreshCancellationStatus,
        capacityFullError,
        routeIncompatibleError,
        clearErrors,
      }}
    >
      {children}
    </DeliveryContext.Provider>
  );
};

export const useDelivery = () => {
  const context = useContext(DeliveryContext);
  if (!context) {
    throw new Error('useDelivery must be used within a DeliveryProvider');
  }
  return context;
};
