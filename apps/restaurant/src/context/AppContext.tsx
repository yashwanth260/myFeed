import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import confetti from 'canvas-confetti';
import { io } from 'socket.io-client';
import { RestaurantDetails, VerificationDocument, RestaurantRegStatus } from '../types/restaurant';
import { Order, OrderStatus, DeliveryPartner, PaymentStatus } from '../types/order';
import { MenuItem } from '../types/menu';
import { ReviewItem, OfferItem, SettlementRecord } from '../types/extras';
import { initialDocuments, initialRestaurantDetails } from '../data/sampleData';
import { initialMenuItems } from '../data/initialMenu';
import { initialOrders } from '../data/initialOrders';
import { initialReviews, initialOffers, initialSettlements } from '../data/initialExtras';
import { soundEffects } from '../utils/audio';
import { formatFeedoOrderId } from '../utils/formatOrderId';

import {
  AppMode,
  getAppMode,
  setAppMode as persistAppMode,
  isDemoMode as checkIsDemoMode,
  authService,
  restaurantService,
  menuService,
  orderService,
  deliveryService,
  paymentService,
  settlementService,
  notificationService,
  analyticsService,
  healthService,
  orderSoundService,
  pushNotificationService,
  OrderSoundSettings,
  loadDocumentsFromStorage,
  saveDocumentsToStorage,
  validateRequiredDocuments,
} from '../services';
import { getSupabaseClient, isSupabaseConfigured } from '../utils/supabase';
import { restaurantApiBridge } from '../services/apiBridge';
import { generateUniquePickupCode } from '../utils/orderUtils';


export type ScreenName =
  | 'splash'
  | 'welcome'
  | 'terms'
  | 'privacy'
  | 'acceptance'
  | 'permissions'
  | 'onboarding'
  | 'login'
  | 'otp'
  | 'register'
  | 'documents'
  | 'verification_status'
  | 'approval'
  | 'setup'
  | 'dashboard'
  | 'orders'
  | 'menu'
  | 'earnings'
  | 'analytics'
  | 'reviews'
  | 'offers'
  | 'profile'
  | 'documents_compliance'
  | 'staff'
  | 'notifications_center'
  | 'inventory'
  | 'support'
  | 'settings'
  | 'admin';

export type UserRole = 'OWNER' | 'MANAGER' | 'STAFF' | 'KITCHEN' | 'CASHIER' | 'ADMIN';

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: string;
  category: 'AUTH' | 'ORDER' | 'PAYMENT' | 'DISPATCH' | 'KYC' | 'ADMIN';
  actor: string;
  actorRole: UserRole;
  details: string;
  status: 'SUCCESS' | 'WARNING' | 'FAILED';
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  time: string;
  type: 'ORDER' | 'RIDER' | 'PAYMENT' | 'REVIEW' | 'ALERT';
  read: boolean;
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info' | 'warning';
}

interface AppContextType {
  currentScreen: ScreenName;
  setScreen: (screen: ScreenName) => void;
  goBack: (fallback?: ScreenName) => void;
  currentUserRole: UserRole;
  setCurrentUserRole: (role: UserRole) => void;

  // App Mode (DEMO vs PRODUCTION)
  appMode: AppMode;
  setAppMode: (mode: AppMode) => void;
  isDemoMode: boolean;
  isPrototypeMode: boolean;

  restaurant: RestaurantDetails;
  updateRestaurant: (details: Partial<RestaurantDetails>) => void;
  replaceRestaurant: (freshProfile: Partial<RestaurantDetails>) => void;
  documents: VerificationDocument[];
  updateDocument: (id: string, updates: Partial<VerificationDocument>) => void;
  submitDocumentsForVerification: () => void;
  simulateApproval: () => void;
  completeSetup: () => void;

  orders: Order[];
  incomingOrder: Order | null;
  setIncomingOrder: (order: Order | null) => void;
  selectedOrder: Order | null;
  setSelectedOrder: (order: Order | null) => void;

  menuItems: MenuItem[];
  reviews: ReviewItem[];
  offers: OfferItem[];
  settlements: SettlementRecord[];

  notifications: AppNotification[];
  isNotificationsOpen: boolean;
  setIsNotificationsOpen: (open: boolean) => void;
  markNotificationsAsRead: () => void;
  isMobileDrawerOpen: boolean;
  setIsMobileDrawerOpen: (open: boolean) => void;

  toasts: ToastMessage[];
  showToast: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void;

  viewMode: 'responsive' | 'mobile_frame';
  setViewMode: (mode: 'responsive' | 'mobile_frame') => void;
  isRiderSimulatorOpen: boolean;
  setIsRiderSimulatorOpen: (open: boolean) => void;
  isOfflineModalOpen: boolean;
  setIsOfflineModalOpen: (open: boolean) => void;
  isDatabaseModalOpen: boolean;
  setIsDatabaseModalOpen: (open: boolean) => void;
  isDownloadModalOpen: boolean;
  setIsDownloadModalOpen: (open: boolean) => void;
  isSignOutModalOpen: boolean;
  setIsSignOutModalOpen: (open: boolean) => void;
  confirmSignOut: () => Promise<void>;
  toggleOnlineStatus: () => void;
  isSupabaseLive: boolean;
  isLoading: boolean;

  // Order Lifecycle
  simulateNewIncomingOrder: () => void;
  acceptOrder: (orderId: string) => void;
  rejectOrder: (orderId: string, reason: string) => void;
  pendingRejectOrderId: string | null;
  requestRejectOrder: (orderId: string) => void;
  cancelRejectOrder: () => void;
  startPreparingOrder: (orderId: string) => void;
  markFoodReady: (orderId: string) => void;
  assignRider: (orderId: string) => void;
  markRiderArrived: (orderId: string) => void;
  verifyPickup: (orderId: string, enteredCode?: string) => boolean;
  confirmHandover: (orderId: string) => void;
  startOutForDelivery: (orderId: string) => void;
  markDelivered: (orderId: string) => void;

  // Menu Actions
  addMenuItem: (item: Omit<MenuItem, 'id' | 'rating' | 'votes'>) => void;
  updateMenuItem: (id: string, updates: Partial<MenuItem>) => void;
  deleteMenuItem: (id: string) => void;
  toggleItemAvailability: (id: string) => void;
  duplicateMenuItem: (id: string) => void;

  // Extra Actions
  addReviewReply: (reviewId: string, replyText: string) => void;
  createOffer: (offer: Omit<OfferItem, 'id' | 'totalRedemptions'>) => void;
  // Audio Alert Controls
  orderSoundSettings: OrderSoundSettings;
  updateOrderSoundSettings: (settings: Partial<OrderSoundSettings>) => void;
  isAudioUnlocked: boolean;
  unlockAudio: () => Promise<boolean>;
  testOrderSound: () => void;
  stopOrderSound: () => void;

  // Reset
  resetAllDemoData: () => void;
  refreshData: () => Promise<void>;

  // Admin & Dispatch Platform Operations
  auditLogs: AuditLogEntry[];
  addAuditLog: (entry: Omit<AuditLogEntry, 'id' | 'timestamp'>) => void;
  adminApproveRestaurant: () => void;
  adminSuspendRestaurant: (suspend: boolean) => void;
  adminUpdateCommissionRate: (rate: number) => void;
  adminForceOrderStatus: (orderId: string, status: OrderStatus) => void;
  adminReleaseSettlement: (settlementId: string) => void;
}


const initialAuditLogs: AuditLogEntry[] = [
  {
    id: 'audit-001',
    timestamp: 'Today, 10:15 AM',
    action: 'RESTAURANT_REGISTERED',
    category: 'AUTH',
    actor: 'Lakshmi Narayana',
    actorRole: 'OWNER',
    details: 'New merchant account registered with +91 98765 43210',
    status: 'SUCCESS',
  },
  {
    id: 'audit-002',
    timestamp: 'Today, 10:24 AM',
    action: 'KYC_DOCUMENTS_SUBMITTED',
    category: 'KYC',
    actor: 'Lakshmi Narayana',
    actorRole: 'OWNER',
    details: 'Uploaded 5 compliance documents: FSSAI, PAN, GST, Cheque, Photos',
    status: 'SUCCESS',
  },
  {
    id: 'audit-003',
    timestamp: 'Today, 10:30 AM',
    action: 'STORE_KYC_APPROVED',
    category: 'ADMIN',
    actor: 'FEEDO Ops Lead',
    actorRole: 'ADMIN',
    details: 'FSSAI License #21223004000891 verified against government portal',
    status: 'SUCCESS',
  },
  {
    id: 'audit-004',
    timestamp: 'Today, 11:00 AM',
    action: 'STORE_ONLINE',
    category: 'ADMIN',
    actor: 'Lakshmi Narayana',
    actorRole: 'OWNER',
    details: 'Kitchen status transitioned to ONLINE accepting orders',
    status: 'SUCCESS',
  },
  {
    id: 'audit-005',
    timestamp: 'Today, 12:45 PM',
    action: 'PAYMENT_WEBHOOK_VERIFIED',
    category: 'PAYMENT',
    actor: 'Razorpay Gateway',
    actorRole: 'ADMIN',
    details: 'HMAC-SHA256 signature verified for order #FD1024',
    status: 'SUCCESS',
  },
  {
    id: 'audit-006',
    timestamp: 'Today, 01:10 PM',
    action: 'RIDER_ASSIGNED',
    category: 'DISPATCH',
    actor: 'FEEDO Dispatch Engine',
    actorRole: 'ADMIN',
    details: 'Assigned rider Arun Kumar (+91 98765 88991) to order #FD1024',
    status: 'SUCCESS',
  },
];

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [appMode, setAppModeState] = useState<AppMode>(getAppMode());
  const isDemo = appMode === 'DEMO';
  const isPrototypeMode = isDemo;

  const [currentUserRole, setCurrentUserRole] = useState<UserRole>('OWNER');
  const [currentScreen, setCurrentScreen] = useState<ScreenName>(() => {
    try {
      const savedView = typeof window !== 'undefined' ? window.localStorage.getItem('feedo_rest_auth_view') : null;
      if (savedView === 'register' || savedView === 'documents') return savedView;
      const savedScreen = typeof window !== 'undefined' ? window.localStorage.getItem('feedo_restaurant_current_screen') : null;
      const hasToken = typeof window !== 'undefined' && !!window.localStorage.getItem('feedo_restaurant_token');
      if (savedScreen && savedScreen !== 'splash' && (hasToken || savedScreen === 'register' || savedScreen === 'login')) {
        return savedScreen as ScreenName;
      }
    } catch {}
    return 'splash';
  });
  const [screenHistory, setScreenHistory] = useState<ScreenName[]>(() => {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem('feedo_restaurant_screen_history') : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && currentScreen && currentScreen !== 'splash') {
        window.localStorage.setItem('feedo_restaurant_current_screen', currentScreen);
      }
    } catch {}
  }, [currentScreen]);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('feedo_restaurant_screen_history', JSON.stringify(screenHistory.slice(-15)));
      }
    } catch {}
  }, [screenHistory]);

  const navigateToScreen = useCallback((screen: ScreenName) => {
    setCurrentScreen((prev) => {
      if (prev !== screen && prev !== 'splash') {
        setScreenHistory((h) => [...h.slice(-15), prev]);
        try {
          if (typeof window !== 'undefined') {
            window.history.pushState({ screen }, '', `#${screen}`);
          }
        } catch {}
      }
      return screen;
    });
  }, []);

  const goBack = useCallback((fallback: ScreenName = 'dashboard') => {
    setScreenHistory((h) => {
      if (h.length === 0) {
        setCurrentScreen(fallback);
        return h;
      }
      const previous = h[h.length - 1] || fallback;
      setCurrentScreen(previous);
      return h.slice(0, -1);
    });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      if (currentScreen !== 'dashboard' && currentScreen !== 'splash' && currentScreen !== 'login') {
        const preAuthList: ScreenName[] = ['welcome', 'terms', 'privacy', 'acceptance', 'permissions', 'onboarding', 'otp', 'register', 'documents', 'verification_status', 'approval', 'setup'];
        goBack(preAuthList.includes(currentScreen) ? 'login' : 'dashboard');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [currentScreen, goBack]);

  // Restaurant data (persisted in localStorage so registered ID & approval status survive refresh)
  const [restaurant, setRestaurant] = useState<RestaurantDetails>(() => {
    try {
      const saved = typeof window !== 'undefined' ? window.localStorage.getItem('feedo_restaurant_details') : null;
      if (saved) {
        return { ...initialRestaurantDetails, ...JSON.parse(saved) };
      }
    } catch { }
    return initialRestaurantDetails;
  });
  const [documents, setDocuments] = useState<VerificationDocument[]>(() => {
    try {
      const saved = typeof window !== 'undefined' ? window.localStorage.getItem('feedo_restaurant_documents') : null;
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return initialDocuments;
  });

  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('feedo_restaurant_documents', JSON.stringify(documents));
      }
    } catch {}
  }, [documents]);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('feedo_restaurant_details', JSON.stringify(restaurant));
      }
    } catch { }
  }, [restaurant]);

  useEffect(() => {
    const handleAccountReset = () => {
      setRestaurant(initialRestaurantDetails);
      setDocuments(initialDocuments);
    };
    window.addEventListener('feedo-restaurant-account-reset', handleAccountReset);
    return () => window.removeEventListener('feedo-restaurant-account-reset', handleAccountReset);
  }, []);

  const mapBackendMenuItems = (items: any[]): MenuItem[] =>
    items.map((it: any) => ({
      id: it.id,
      name: it.name,
      category: typeof it.category === 'object' ? (it.category?.name || 'Main Course') : (it.category || 'Main Course'),
      price: typeof it.pricePaise === 'number' ? Math.round(it.pricePaise / 100) : Number(it.price || 0),
      description: it.description || '',
      isVeg: typeof it.isVeg === 'boolean' ? it.isVeg : it.dietaryType !== 'NON_VEG',
      isAvailable: it.isAvailable ?? true,
      prepTimeMins: it.prepTimeMins || 15,
      imageUrl: it.imageUrl || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=400&q=80',
      rating: it.rating || 4.5,
      votes: it.votes || 0,
    }));

  // Sync menu items from backend PostgreSQL whenever restaurant.id is available
  useEffect(() => {
    if (!restaurant.id) return;
    let cancelled = false;
    restaurantApiBridge.fetchMenu(restaurant.id).then((items) => {
      if (cancelled || !Array.isArray(items)) return;
      setMenuItems(mapBackendMenuItems(items));
    });
    return () => {
      cancelled = true;
    };
  }, [restaurant.id]);

  // Restore persisted documents from Supabase Storage / LocalStorage
  useEffect(() => {
    const restId = restaurant.id || initialRestaurantDetails.id || 'default';
    loadDocumentsFromStorage(restId, initialDocuments).then((loaded) => {
      if (loaded && loaded.length > 0) {
        setDocuments(loaded);
      }
    });
  }, [restaurant.id]);

  // Orders & Menu
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [incomingOrder, setIncomingOrder] = useState<Order | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [menuItems, setMenuItems] = useState<MenuItem[]>(() => {
    try {
      const restKey = `feedo_menu_items_${restaurant.id || 'default'}`;
      const saved = typeof window !== 'undefined' ? window.localStorage.getItem(restKey) : null;
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch { }
    return initialMenuItems;
  });

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && restaurant.id) {
        window.localStorage.setItem(`feedo_menu_items_${restaurant.id}`, JSON.stringify(menuItems));
      }
    } catch { }
  }, [menuItems, restaurant.id]);
  const [reviews, setReviews] = useState<ReviewItem[]>(initialReviews);
  const [offers, setOffers] = useState<OfferItem[]>(initialOffers);
  const [settlements, setSettlements] = useState<SettlementRecord[]>(initialSettlements);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(initialAuditLogs);

  // UI States
  const [viewMode, setViewMode] = useState<'responsive' | 'mobile_frame'>('responsive');
  const [isRiderSimulatorOpen, setIsRiderSimulatorOpen] = useState<boolean>(false);
  const [isOfflineModalOpen, setIsOfflineModalOpen] = useState<boolean>(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState<boolean>(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);
  const [isDatabaseModalOpen, setIsDatabaseModalOpen] = useState<boolean>(false);
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState<boolean>(false);
  const [isSignOutModalOpen, setIsSignOutModalOpen] = useState<boolean>(false);
  const [isSupabaseLive, setIsSupabaseLive] = useState<boolean>(isSupabaseConfigured());
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Sound Settings State
  const [orderSoundSettings, setOrderSoundSettings] = useState<OrderSoundSettings>(orderSoundService.getSettings());
  const [isAudioUnlocked, setIsAudioUnlocked] = useState<boolean>(orderSoundService.isAudioUnlocked());

  // Keep isAudioUnlocked state synchronized in real-time across user interactions
  useEffect(() => {
    const unsubscribe = orderSoundService.addUnlockListener((unlocked) => {
      setIsAudioUnlocked(unlocked);
    });
    const autoUnlock = () => {
      if (!orderSoundService.isAudioUnlocked()) {
        orderSoundService.unlockAudio().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', autoUnlock, { passive: true });
    window.addEventListener('keydown', autoUnlock, { passive: true });
    return () => {
      unsubscribe();
      window.removeEventListener('pointerdown', autoUnlock);
      window.removeEventListener('keydown', autoUnlock);
    };
  }, []);

  const updateOrderSoundSettings = (updates: Partial<OrderSoundSettings>) => {
    orderSoundService.saveSettings(updates);
    setOrderSoundSettings(orderSoundService.getSettings());
    if (updates.enabled !== undefined) {
      updateRestaurant({ newOrderSound: updates.enabled });
    }
  };

  const unlockAudio = async () => {
    const success = await orderSoundService.unlockAudio();
    setIsAudioUnlocked(success);
    return success;
  };

  const testOrderSound = () => {
    unlockAudio();
    orderSoundService.testSound();
    showToast('🔔 Playing FEEDO order alert chime', 'info');
  };

  const stopOrderSound = useCallback(() => {
    orderSoundService.stopAlert();
  }, []);

  const setAppMode = (mode: AppMode) => {
    setAppModeState(mode);
    persistAppMode(mode);
    showToast(`Switched to ${mode} MODE`, 'info');
  };

  const showToast = (message: string, type: 'success' | 'error' | 'info' | 'warning' = 'info') => {
    const id = Date.now().toString() + Math.random().toString(36).substring(2, 5);
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  };

  const addNotification = (title: string, message: string, type: AppNotification['type']) => {
    const newNotif: AppNotification = {
      id: 'notif-' + Date.now(),
      title,
      message,
      time: 'Just now',
      type,
      read: false,
    };
    setNotifications(prev => [newNotif, ...prev]);
  };

  // --- DATA REFRESH FUNCTION ---
  const refreshData = useCallback(async () => {
    if (isDemo) {
      setOrders(initialOrders);
      orderSoundService.seedKnownOrderIds(initialOrders.map(o => o.id));
      setMenuItems(initialMenuItems);
      setSettlements(initialSettlements);
      setRestaurant(initialRestaurantDetails);
      return;
    }

    setIsLoading(true);
    try {
      const [restRes, ordersRes, backendMenuItems, settRes] = await Promise.all([
        restaurantService.getRestaurant(restaurant.id),
        orderService.getOrders(restaurant.id),
        restaurantApiBridge.fetchMenu(restaurant.id || 'res-feedo-central'),
        settlementService.getSettlements(restaurant.id),
      ]);

      if (restRes.success && restRes.data) setRestaurant(restRes.data);
      if (ordersRes.success && ordersRes.data) {
        setOrders(ordersRes.data);
        orderSoundService.seedKnownOrderIds(ordersRes.data.map(o => o.id));
      }
      if (Array.isArray(backendMenuItems)) {
        setMenuItems(mapBackendMenuItems(backendMenuItems));
      }
      if (settRes.success && settRes.data) setSettlements(settRes.data);
    } catch (err: any) {
      showToast('Could not refresh data from server', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [isDemo, restaurant.id]);

  // Initial load & seed known order IDs
  useEffect(() => {
    orderSoundService.seedKnownOrderIds(initialOrders.map(o => o.id));
    if (!isDemo && isSupabaseConfigured()) {
      refreshData();
    }
  }, [isDemo, refreshData]);

  // --- REAL-TIME LIVE SYNC WITH UNIFIED BACKEND (PORT 4000) ---
  const notifiedOrderIdsRef = useRef<Set<string>>(new Set());

  // Reset cached order & notification state when switching restaurant accounts
  useEffect(() => {
    setOrders([]);
    setIncomingOrder(null);
    setSelectedOrder(null);
    setNotifications([]);
    notifiedOrderIdsRef.current.clear();
  }, [restaurant.id]);

  // Redirect cleanly to login if restaurant JWT expires and refresh fails
  useEffect(() => {
    const handleAuthExpired = () => {
      const preAuthScreens = ['splash', 'welcome', 'terms', 'privacy', 'acceptance', 'permissions', 'onboarding', 'login', 'otp', 'register', 'documents'];
      if (!preAuthScreens.includes(currentScreen)) {
        setCurrentScreen('login');
      }
    };
    window.addEventListener('feedo-restaurant-auth-expired', handleAuthExpired);
    return () => window.removeEventListener('feedo-restaurant-auth-expired', handleAuthExpired);
  }, [currentScreen]);

  useEffect(() => {
    let isCancelled = false;
    const preAuthScreens = ['splash', 'welcome', 'terms', 'privacy', 'acceptance', 'permissions', 'onboarding', 'login', 'otp', 'register', 'documents'];

    const ensureRestaurantAuthAndId = async (): Promise<string> => {
      if (preAuthScreens.includes(currentScreen)) return restaurant.id || '';
      const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
      const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
      const apiBase =
        (import.meta as any)?.env?.VITE_API_URL ||
        (import.meta as any)?.env?.VITE_API_BASE_URL ||
        (isHttps ? `${window.location.origin}/api/v1` : `http://${host}:4000/api/v1`);

      // 1. Ensure a valid JWT token exists (e.g., after registration approval without re-login)
      let token = typeof window !== 'undefined' ? window.localStorage.getItem('feedo_restaurant_token') : null;
      if (!token) {
        try {
          const sRes = await fetch(`${apiBase}/auth/restaurant-session`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              phone: restaurant.ownerPhone || '+91 98765 43210',
              fullName: restaurant.ownerName || restaurant.restaurantName || 'Restaurant Partner',
              restaurantName: restaurant.restaurantName,
            }),
          });
          if (sRes.ok) {
            const sJson = await sRes.json();
            const payload = sJson?.data ?? sJson;
            if (payload?.accessToken && typeof window !== 'undefined') {
              window.localStorage.setItem('feedo_restaurant_token', payload.accessToken);
              if (payload.refreshToken) {
                window.localStorage.setItem('feedo_restaurant_refresh_token', payload.refreshToken);
              }
              window.dispatchEvent(new Event('feedo-restaurant-auth-changed'));
            }
          }
        } catch {}
      }

      // 2. Sync restaurant.id with Supabase by id/phone/name whenever missing or default
      let resolvedId = restaurant.id || '';
      const isDefaultOrPlaceholder =
        !resolvedId ||
        resolvedId === 'res-feedo-central' ||
        resolvedId === initialRestaurantDetails.id;
      if (isDefaultOrPlaceholder) {
        try {
          const listRes = await fetch(`${apiBase}/restaurants`);
          if (listRes.ok) {
            const listJson = await listRes.json();
            const list = Array.isArray(listJson) ? listJson : listJson?.data || [];
            const norm10 = (v: any) => String(v || '').replace(/\D/g, '').slice(-10);
            const targetPhone10 = norm10(restaurant.ownerPhone);
            const targetName = String(restaurant.restaurantName || '').trim().toLowerCase();
            const activeCategory = ((restaurant as any).businessCategory || 'FOOD').toUpperCase();
            const sameCategoryList = list.filter((r: any) => String(r.businessCategory || 'FOOD').toUpperCase() === activeCategory);
            const matched =
              (targetPhone10 && sameCategoryList.find((r: any) => norm10(r.ownerPhone || r.phone) === targetPhone10)) ||
              (targetName && sameCategoryList.find((r: any) => String(r.name || '').trim().toLowerCase() === targetName)) ||
              null;
            if (matched?.id && matched.id !== restaurant.id) {
              resolvedId = matched.id;
              updateRestaurant({
                id: matched.id,
                restaurantName: matched.name || restaurant.restaurantName,
              });
            }
          }
        } catch {}
      }
      return resolvedId || 'res-feedo-central';
    };

    const pollBackendOrders = async () => {
      if (preAuthScreens.includes(currentScreen)) return;
      const activeRestaurantId = await ensureRestaurantAuthAndId();
      const token = typeof window !== 'undefined' ? window.localStorage.getItem('feedo_restaurant_token') : null;
      if (!token) return;
      try {
        const backendOrders = await restaurantApiBridge.fetchOrders(activeRestaurantId);
        if (isCancelled || !Array.isArray(backendOrders) || backendOrders.length === 0) return;

        const mapBackendOrderToCard = (bo: any): Order => {
          const rawStatus = String(bo.orderStatus || 'PENDING').toUpperCase();
          const orderId = bo.id || bo.orderNumber;
          const custName = bo.customer?.fullName || bo.customer?.name || 'Customer';
          const custAddress = bo.addressSnapshot?.fullAddress || bo.customer?.address || 'Bengaluru';
          return {
            id: orderId,
            customer: {
              name: custName,
              phoneMasked: bo.customer?.phone || '+91 98*** **234',
              address: custAddress,
              area: bo.addressSnapshot?.city || 'Nearby',
              distanceKm: 2.1,
              orderCount: 1,
            },
            items: (bo.items || []).map((it: any) => ({
              id: it.id,
              name: it.name,
              category: 'Main Course',
              price: (it.pricePaise || 25000) / 100,
              quantity: it.quantity || 1,
              isVeg: true,
            })),
            subtotal: (bo.subtotalPaise || 49900) / 100,
            deliveryFee: (bo.deliveryFeePaise ?? 4000) / 100,
            platformFee: (bo.serviceFeePaise ?? 1000) / 100,
            taxes: (bo.taxPaise ?? 2500) / 100,
            discount: (bo.discountPaise ?? 0) / 100,
            total: (bo.finalTotalPaise || bo.subtotalPaise || 54900) / 100,
            paymentStatus: (bo.paymentStatus as PaymentStatus) || 'PENDING',
            paymentMethod: bo.paymentMethod || 'COD',
            status: (rawStatus as OrderStatus) || 'PENDING',
            pickupCode: bo.pickupCode || '7284',
            createdAt: new Date(bo.createdAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            createdAtTimestamp: new Date(bo.createdAt || Date.now()).getTime(),
            prepMinutes: 20,
            prepTargetMinutes: 25,
            packagingDone: false,
            timeline: [
              { status: 'CREATED', title: 'Order Placed', description: 'Customer placed order', time: 'Just now', completed: true },
            ],
          };
        };

        let newlyArrivedOrder: Order | null = null;
        for (const bo of backendOrders) {
          if (bo.restaurantId && activeRestaurantId && bo.restaurantId !== activeRestaurantId) {
            continue;
          }
          const rawStatus = String(bo.orderStatus || 'PENDING').toUpperCase();
          const orderId = bo.id || bo.orderNumber;
          if (
            !notifiedOrderIdsRef.current.has(orderId) &&
            ['PENDING', 'PLACED', 'CREATED', 'PAYMENT_CONFIRMED'].includes(rawStatus)
          ) {
            notifiedOrderIdsRef.current.add(orderId);
            newlyArrivedOrder = mapBackendOrderToCard(bo);
          }
        }

        setOrders(prev => {
          const updated = [...prev];

          for (const bo of backendOrders) {
            if (bo.restaurantId && activeRestaurantId && bo.restaurantId !== activeRestaurantId) {
              continue;
            }
            const existingIdx = updated.findIndex(o => o.id === bo.id || o.id === bo.orderNumber);
            if (existingIdx >= 0) {
              const cur = updated[existingIdx];
              const newStatus = (bo.orderStatus as OrderStatus) || cur.status;
              const riderData = bo.deliveryAssignment?.driverName ? {
                id: bo.deliveryAssignment.driverId || 'rider-01',
                name: bo.deliveryAssignment.driverName,
                phoneMasked: bo.deliveryAssignment.driverPhone || '+91 98*** **890',
                vehicleNumber: bo.deliveryAssignment.vehiclePlate || 'KA 05 AB 1234',
                vehicleModel: 'Hero Splendor',
                rating: 4.8,
                distanceKm: 1.2,
                etaMinutes: 6,
                photoUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&h=200&q=80',
              } : cur.rider;

              const isHandedOver = ['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(newStatus);
              updated[existingIdx] = {
                ...cur,
                status: newStatus,
                createdAtTimestamp: cur.createdAtTimestamp || (bo.createdAt ? new Date(bo.createdAt).getTime() : Date.now()),
                rider: riderData,
                deliveryState: isHandedOver
                  ? 'HANDOVER_COMPLETED'
                  : bo.deliveryAssignment?.driverName
                    ? 'RIDER_ASSIGNED'
                    : cur.deliveryState,
              };
              if (selectedOrder?.id === cur.id && cur.status !== newStatus) {
                setSelectedOrder(updated[existingIdx]);
              }
            } else {
              updated.unshift(mapBackendOrderToCard(bo));
            }
          }

          updated.sort((a, b) => (b.createdAtTimestamp || 0) - (a.createdAtTimestamp || 0));
          return updated;
        });

        if (newlyArrivedOrder) {
          const ord = newlyArrivedOrder;
          setIncomingOrder(ord);
          orderSoundService.playOrderAssignedSound(ord.id);
          if (restaurant.newOrderSound) soundEffects.playNewOrderTone();
          addNotification('New Order Received!', `Order #${ord.id.slice(-6)} from ${ord.customer.name} (₹${ord.total})`, 'ORDER');
          showToast(`🔔 New order from ${ord.customer.name} (₹${ord.total})!`, 'success');
        }
      } catch (err) { }
    };

    pollBackendOrders();
    const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
    const apiBase =
      (import.meta as any).env?.VITE_API_URL ||
      (import.meta as any).env?.VITE_API_BASE_URL ||
      (typeof window !== 'undefined' && window.location?.protocol === 'https:'
        ? `${window.location.origin}/api/v1`
        : `http://${host}:4000/api/v1`);
    const wsBase = apiBase.replace(/\/api\/v1\/?$/, '');
    let socket: ReturnType<typeof io> | null = null;

    const connectSocket = () => {
      socket?.disconnect();
      const token = typeof window !== 'undefined' ? window.localStorage.getItem('feedo_restaurant_token') : null;
      if (!token || preAuthScreens.includes(currentScreen)) {
        socket = null;
        return;
      }
      socket = io(`${wsBase}/orders`, { auth: { token }, transports: ['websocket', 'polling'] });
      socket.on('connect', () => {
        if (restaurant.id) {
          socket?.emit('subscribe:restaurant', { restaurantId: restaurant.id });
        }
      });
      socket.on('order:placed', () => { pollBackendOrders(); });
      socket.on('order:status_updated', () => { pollBackendOrders(); });
      socket.on('courier:assigned', () => { pollBackendOrders(); });
      socket.on('courier:picked_up', () => { pollBackendOrders(); });
      socket.on('order:delivered', () => { pollBackendOrders(); });
    };

    connectSocket();
    const handleAuthOrFocus = () => {
      connectSocket();
      if (!document.hidden) pollBackendOrders();
    };
    window.addEventListener('feedo-restaurant-auth-changed', handleAuthOrFocus);
    window.addEventListener('focus', handleAuthOrFocus);
    const interval = setInterval(() => {
      if (!document.hidden) pollBackendOrders();
    }, 4_000);
    return () => {
      isCancelled = true;
      clearInterval(interval);
      window.removeEventListener('feedo-restaurant-auth-changed', handleAuthOrFocus);
      window.removeEventListener('focus', handleAuthOrFocus);
      socket?.disconnect();
    };
  }, [restaurant.id, currentScreen]);


  // --- REALTIME SUBSCRIPTION VIA SERVICE LAYER ---
  useEffect(() => {
    if (isDemo || !isSupabaseConfigured()) {
      setIsSupabaseLive(false);
      return;
    }

    setIsSupabaseLive(true);

    const unsubscribe = orderService.subscribeToOrders(
      restaurant.id || '',
      (newOrderRow) => {
        const newOrder: Order = {
          id: newOrderRow.id,
          customer: {
            name: newOrderRow.customer_name_snapshot || 'Customer',
            phoneMasked: newOrderRow.customer_phone_masked || '+91 98*** **123',
            address: newOrderRow.customer_address_snapshot || 'Bengaluru',
            area: 'Nearby',
            distanceKm: 2.4,
            orderCount: 1,
          },
          items: [
            {
              id: 'supa-item-1',
              name: 'Customer Selected Dish',
              category: 'Main Course',
              price: Number(newOrderRow.subtotal) || 280,
              quantity: 1,
              isVeg: true,
            },
          ],
          subtotal: Number(newOrderRow.subtotal) || 280,
          deliveryFee: Number(newOrderRow.delivery_fee) || 40,
          platformFee: Number(newOrderRow.platform_fee) || 10,
          taxes: Number(newOrderRow.tax) || 18,
          discount: Number(newOrderRow.discount) || 0,
          total: Number(newOrderRow.total_amount) || 348,
          paymentStatus: (newOrderRow.payment_status || 'PAID') as PaymentStatus,
          paymentMethod: newOrderRow.payment_method || 'UPI',
          status: 'RESTAURANT_ACCEPTED',
          specialInstructions: newOrderRow.special_instructions || '',
          pickupCode: newOrderRow.pickup_code || generateUniquePickupCode(orders),
          createdAt: 'Just now',
          acceptedAt: 'Just now',
          prepMinutes: newOrderRow.prep_minutes || 18,
          prepTargetMinutes: 20,
          packagingDone: false,
          timeline: [
            { status: 'CREATED', title: 'Order Placed', description: 'Customer created order in database', time: 'Just now', completed: true },
            { status: 'RESTAURANT_ACCEPTED', title: 'Order Assigned', description: 'Order assigned directly to restaurant', time: 'Just now', completed: true },
          ],
        };

        setOrders(prev => {
          if (prev.some(o => o.id === newOrder.id)) return prev;
          return [newOrder, ...prev];
        });

        setIncomingOrder(newOrder);
        // Alert sound triggers when order is assigned to this restaurant
        orderSoundService.playOrderAssignedSound(newOrder.id);
        addNotification('Order Assigned to Restaurant', `Order #${newOrder.id} from ${newOrder.customer.name}`, 'ORDER');
        showToast(`⚡ Order #${newOrder.id} assigned to your restaurant!`, 'success');
      },

      (updatedRow) => {
        if (updatedRow.restaurant_id && restaurant.id && updatedRow.restaurant_id !== restaurant.id) {
          return;
        }

        setOrders(prev => {
          const exists = prev.some(o => o.id === updatedRow.id);
          // If order is newly assigned to this restaurant
          if (!exists && ['CREATED', 'PLACED', 'PAYMENT_CONFIRMED', 'ASSIGNED'].includes(updatedRow.status)) {
            const assignedOrder: Order = {
              id: updatedRow.id,
              customer: {
                name: updatedRow.customer_name_snapshot || 'Customer',
                phoneMasked: updatedRow.customer_phone_masked || '+91 98*** **123',
                address: updatedRow.customer_address_snapshot || 'Bengaluru',
                area: 'Nearby',
                distanceKm: 2.4,
                orderCount: 1,
              },
              items: [
                {
                  id: 'supa-item-assigned',
                  name: 'Customer Selected Dish',
                  category: 'Main Course',
                  price: Number(updatedRow.subtotal) || 280,
                  quantity: 1,
                  isVeg: true,
                },
              ],
              subtotal: Number(updatedRow.subtotal) || 280,
              deliveryFee: Number(updatedRow.delivery_fee) || 40,
              platformFee: Number(updatedRow.platform_fee) || 10,
              taxes: Number(updatedRow.tax) || 18,
              discount: Number(updatedRow.discount) || 0,
              total: Number(updatedRow.total_amount) || 348,
              paymentStatus: (updatedRow.payment_status || 'PAID') as PaymentStatus,
              paymentMethod: updatedRow.payment_method || 'UPI',
              status: 'RESTAURANT_ACCEPTED',
              specialInstructions: updatedRow.special_instructions || '',
              pickupCode: updatedRow.pickup_code || generateUniquePickupCode(orders),
              createdAt: 'Just now',
              acceptedAt: 'Just now',
              prepMinutes: updatedRow.prep_minutes || 18,
              prepTargetMinutes: 20,
              packagingDone: false,
              timeline: [
                { status: 'CREATED', title: 'Order Placed', description: 'Order created', time: 'Just now', completed: true },
                { status: 'RESTAURANT_ACCEPTED', title: 'Order Assigned', description: 'Order assigned directly to restaurant in database', time: 'Just now', completed: true },
              ],
            };

            setIncomingOrder(assignedOrder);
            orderSoundService.playOrderAssignedSound(assignedOrder.id);
            addNotification('Order Assigned to Restaurant', `Order #${assignedOrder.id} from ${assignedOrder.customer.name}`, 'ORDER');
            showToast(`🔔 Order #${assignedOrder.id} assigned to your restaurant!`, 'success');
            return [assignedOrder, ...prev];
          }

          return prev.map(o => (o.id === updatedRow.id ? { ...o, status: updatedRow.status as OrderStatus } : o));
        });
      }
    );

    return () => {
      unsubscribe();
    };
  }, [isDemo, restaurant.id, restaurant.newOrderSound]);

  const markNotificationsAsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    notificationService.markAllAsRead();
  };

  const updateRestaurant = async (details: Partial<RestaurantDetails>) => {
    setRestaurant(prev => ({ ...prev, ...details }));
    if (!isDemo && restaurant.id) {
      await restaurantService.updateRestaurant(restaurant.id, details as any);
    }
  };

  // Atomic replacement used during Google Sign-In / account switches — never merges stale fields or writes to old ID
  const replaceRestaurant = (freshProfile: Partial<RestaurantDetails>) => {
    setRestaurant({
      ...initialRestaurantDetails,
      ...freshProfile,
    });
  };

  const updateDocument = (id: string, updates: Partial<VerificationDocument>) => {
    setDocuments(prev => {
      const updated = prev.map(doc => doc.id === id ? { ...doc, ...updates } : doc);
      saveDocumentsToStorage(restaurant.id || initialRestaurantDetails.id || 'default', updated);
      return updated;
    });
  };

  const submitDocumentsForVerification = async (): Promise<boolean> => {
    const { isValid, missingNames } = validateRequiredDocuments(documents);
    if (!isValid) {
      showToast(`Please upload required documents: ${missingNames.join(', ')}`, 'error');
      return false;
    }

    const updated = documents.map(doc => ({ ...doc, status: 'UNDER_REVIEW' as const }));
    setDocuments(updated);
    saveDocumentsToStorage(restaurant.id || initialRestaurantDetails.id || 'default', updated);
    setRestaurant(prev => ({ ...prev, regStatus: 'UNDER_REVIEW' }));

    // Sync uploaded documents to unified backend for Admin inspection
    try {
      const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
      const restId = restaurant.id || initialRestaurantDetails.id || 'res-default';
      let token = typeof window !== 'undefined' ? window.localStorage.getItem('feedo_restaurant_token') : null;
      if (!token && restaurant.restaurantName) {
        await restaurantApiBridge.registerRestaurant({ ...restaurant, id: restId });
        token = typeof window !== 'undefined' ? window.localStorage.getItem('feedo_restaurant_token') : null;
      }
      const apiBase =
        (import.meta as any)?.env?.VITE_API_BASE_URL ||
        (typeof window !== 'undefined' && window.location?.protocol === 'https:'
          ? `${window.location.origin}/api/v1`
          : `http://${host}:4000/api/v1`);
      await fetch(`${apiBase}/restaurants/${encodeURIComponent(restId)}/documents`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          restaurantName: restaurant.restaurantName,
          documents: updated.map((d) => ({
            id: d.id,
            name: d.name,
            category: d.category,
            fileName: d.fileName,
            status: d.status,
            uploadedAt: d.uploadedAt,
            fileSize: d.fileSize,
            previewUrl: d.previewUrl,
            mimeType: d.mimeType,
            files: Array.isArray(d.files)
              ? d.files.map((f) => ({ name: f.name, url: f.url, mimeType: f.mimeType, size: f.size, label: f.label }))
              : undefined,
          })),
        }),
      }).catch(() => { });
    } catch { }

    const client = getSupabaseClient();
    if (client && isSupabaseConfigured() && restaurant.id) {
      try {
        await client
          .from('restaurant_documents')
          .update({ status: 'UNDER_REVIEW' })
          .eq('restaurant_id', restaurant.id);
      } catch (e) {
        console.warn('Supabase documents update status error:', e);
      }
    }

    if (!isDemo && restaurant.id) {
      await restaurantService.submitKyc({
        restaurant_id: restaurant.id,
        pan_number: restaurant.panNumber,
        gst_number: restaurant.gstNumber,
        fssai_number: restaurant.fssaiNumber,
      });

      await restaurantService.updateBankAccount({
        restaurant_id: restaurant.id,
        account_holder_name: restaurant.ownerName,
        bank_name: restaurant.bankName,
        account_number: restaurant.bankAccount,
        ifsc_code: restaurant.ifscCode,
      });
    }

    try {
      window.localStorage.removeItem('feedo_rest_auth_view');
    } catch {}
    showToast('Documents submitted for FEEDO verification', 'success');
    setCurrentScreen('verification_status');
    return true;
  };

  const simulateApproval = () => {
    setDocuments(prev => prev.map(doc => ({ ...doc, status: 'VERIFIED' })));
    setRestaurant(prev => ({ ...prev, regStatus: 'APPROVED' }));
    confetti({
      particleCount: 120,
      spread: 70,
      origin: { y: 0.6 }
    });
    soundEffects.playSuccessHandoverTone();
    showToast('Congratulations! Restaurant approved by FEEDO', 'success');
    setCurrentScreen('approval');
  };

  const completeSetup = () => {
    setRestaurant(prev => ({ ...prev, regStatus: 'ACTIVE', isOnline: true }));
    showToast('Setup complete! Restaurant is now ONLINE', 'success');
    setCurrentScreen('dashboard');
  };

  const toggleOnlineStatus = async () => {
    if (!['OWNER', 'MANAGER', 'ADMIN'].includes(currentUserRole)) {
      showToast('Permission denied: Only Owner, Manager or Admin can change kitchen online status', 'error');
      return;
    }

    if (restaurant.regStatus === 'UNDER_REVIEW') {
      showToast('Cannot switch ONLINE: Restaurant KYC is under verification review by FEEDO compliance team', 'warning');
      return;
    }

    if (restaurant.isOnline) {
      setIsOfflineModalOpen(true);
    } else {
      setRestaurant(prev => ({ ...prev, isOnline: true }));
      showToast('Kitchen is now ONLINE and actively accepting orders', 'success');
      if (restaurant.newOrderSound) soundEffects.playAcceptTone();

      if (!isDemo && restaurant.id) {
        await restaurantService.updateRestaurant(restaurant.id, { is_online: true });
      }
    }
  };

  // --- ORDER LIFECYCLE MANAGEMENT ---

  const simulateNewIncomingOrder = () => {
    if (!restaurant.isOnline) {
      showToast('Restaurant is currently OFFLINE. Switch to Online to receive orders.', 'warning');
      return;
    }

    const newId = 'FD' + Math.floor(10246 + Math.random() * 800);
    const mockOrder: Order = {
      id: newId,
      customer: {
        name: 'Rahul Kumar',
        phoneMasked: '+91 98*** **234',
        address: 'Flat 402, Green Glen Layout, Bellandur',
        area: 'Bellandur (3.2 km)',
        distanceKm: 3.2,
        orderCount: 14,
      },
      items: [
        {
          id: 'item-1',
          name: 'Chicken Dum Biryani',
          category: 'Biryani',
          price: 180,
          quantity: 2,
          isVeg: false,
          notes: 'Less spicy, extra raita',
          imageUrl: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=200&q=80',
        },
        {
          id: 'item-11',
          name: 'Chilled Coke (750ml)',
          category: 'Beverages',
          price: 40,
          quantity: 1,
          isVeg: true,
          imageUrl: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?auto=format&fit=crop&w=200&q=80',
        },
      ],
      subtotal: 400,
      deliveryFee: 40,
      platformFee: 10,
      taxes: 20,
      discount: 0,
      total: 470,
      paymentStatus: 'PAID',
      paymentMethod: 'UPI (Google Pay)',
      status: 'RESTAURANT_ACCEPTED',
      specialInstructions: 'Less spicy, please pack extra spoons and napkins.',
      pickupCode: generateUniquePickupCode(orders),
      createdAt: 'Just now',
      acceptedAt: 'Just now',
      prepMinutes: 18,
      prepTargetMinutes: 20,
      packagingDone: false,
      timeline: [
        { status: 'CREATED', title: 'Order Placed', description: 'Customer placed order with online payment', time: 'Just now', completed: true },
        { status: 'PAYMENT_CONFIRMED', title: 'Payment Confirmed', description: 'Paid ₹470 via UPI', time: 'Just now', completed: true },
        { status: 'RESTAURANT_ACCEPTED', title: 'Order Assigned', description: 'Order assigned directly to restaurant', time: 'Just now', completed: true },
      ],
    };

    setOrders(prev => {
      if (prev.some(o => o.id === mockOrder.id)) return prev;
      return [mockOrder, ...prev];
    });

    setIncomingOrder(mockOrder);
    // Distinct order assigned alert sound with duplicate tracking & immediate audio unlock
    orderSoundService.unlockAudio();
    orderSoundService.playOrderAssignedSound(mockOrder.id);
    addNotification('Order Assigned to Restaurant', `Order #${mockOrder.id} from ${mockOrder.customer.name}`, 'ORDER');
    showToast(`🔔 Order #${mockOrder.id} assigned to your restaurant!`, 'success');
  };

  const acceptOrder = async (orderId: string) => {
    orderSoundService.stopAlert();
    let orderToAccept = incomingOrder && incomingOrder.id === orderId ? incomingOrder : orders.find(o => o.id === orderId);
    if (!orderToAccept) return;

    const acceptedOrder: Order = {
      ...orderToAccept,
      status: 'RESTAURANT_ACCEPTED',
      acceptedAt: 'Just now',
      timeline: [
        ...orderToAccept.timeline,
        { status: 'RESTAURANT_ACCEPTED', title: 'Order Accepted', description: 'Restaurant accepted order', time: 'Just now', completed: true }
      ]
    };

    setOrders(prev => {
      const exists = prev.some(o => o.id === orderId);
      if (exists) {
        return prev.map(o => o.id === orderId ? acceptedOrder : o);
      }
      return [acceptedOrder, ...prev];
    });

    if (incomingOrder?.id === orderId) setIncomingOrder(null);
    if (selectedOrder?.id === orderId) setSelectedOrder(acceptedOrder);

    if (restaurant.newOrderSound) soundEffects.playAcceptTone();
    showToast(`Order #${orderId} accepted. Start preparing!`, 'success');

    await restaurantApiBridge.updateOrderStatus(orderId, 'CONFIRMED');
    await orderService.updateOrderStatus(orderId, restaurant.id || '', 'ACCEPTED');
  };

  const [pendingRejectOrderId, setPendingRejectOrderId] = useState<string | null>(null);
  const requestRejectOrder = (orderId: string) => setPendingRejectOrderId(orderId);
  const cancelRejectOrder = () => setPendingRejectOrderId(null);

  const rejectOrder = async (orderId: string, reason: string) => {
    orderSoundService.stopAlert();
    const updated = orders.map(o => {
      if (o.id === orderId) {
        return {
          ...o,
          status: 'RESTAURANT_REJECTED' as OrderStatus,
          rejectionReason: reason,
          timeline: [
            ...o.timeline,
            { status: 'RESTAURANT_REJECTED' as OrderStatus, title: 'Order Rejected', description: `Reason: ${reason}`, time: 'Just now', completed: true }
          ]
        };
      }
      return o;
    });

    setOrders(updated);
    if (incomingOrder?.id === orderId) setIncomingOrder(null);

    if (selectedOrder?.id === orderId) setSelectedOrder(null);

    const targetOrder = orders.find(o => o.id === orderId);
    const displayOrderId = formatFeedoOrderId((targetOrder as any)?.orderNumber || orderId);
    soundEffects.playRejectTone();
    showToast(`Order #${displayOrderId} rejected: ${reason}`, 'warning');
    addNotification('Order Rejected', `Order #${displayOrderId} rejected (${reason})`, 'ALERT');

    await restaurantApiBridge.updateOrderStatus(orderId, 'REJECTED', reason);
    await orderService.updateOrderStatus(orderId, restaurant.id || '', 'REJECTED', undefined, reason);
  };

  const startPreparingOrder = async (orderId: string) => {
    setOrders(prev => prev.map(o => {
      if (o.id === orderId) {
        const updated: Order = {
          ...o,
          status: 'PREPARING',
          prepStartedAt: 'Just now',
          timeline: [
            ...o.timeline,
            { status: 'PREPARING', title: 'Kitchen Preparing', description: 'Chefs started cooking', time: 'Just now', completed: true, current: true }
          ]
        };
        if (selectedOrder?.id === orderId) setSelectedOrder(updated);
        return updated;
      }
      return o;
    }));

    if (restaurant.newOrderSound) soundEffects.playAcceptTone();
    showToast(`Order #${orderId} is now PREPARING`, 'info');

    await restaurantApiBridge.updateOrderStatus(orderId, 'PREPARING');
    await orderService.updateOrderStatus(orderId, restaurant.id || '', 'PREPARING');

    // Auto simulate rider assignment after 4 seconds in demo mode
    if (isDemo) {
      setTimeout(() => {
        assignRider(orderId);
      }, 4000);
    }
  };

  const assignRider = async (orderId: string) => {
    const riderRes = await deliveryService.assignRider(orderId);
    const rider = riderRes.data || {
      id: 'rider-arun',
      name: 'Arun Kumar',
      phoneMasked: '+91 91*** **890',
      vehicleNumber: 'KA 05 AB 1234',
      vehicleModel: 'Hero Splendor (Black)',
      rating: 4.8,
      distanceKm: 1.2,
      etaMinutes: 6,
      photoUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&h=200&q=80',
    };

    setOrders(prev => prev.map(o => {
      if (o.id === orderId) {
        const updated: Order = {
          ...o,
          rider,
          deliveryState: 'RIDER_ASSIGNED',
          riderAssignedAt: 'Just now',
          timeline: [
            ...o.timeline,
            { status: 'RIDER_ASSIGNED', title: 'Delivery Partner Assigned', description: `${rider.name} assigned (1.2 km away)`, time: 'Just now', completed: true }
          ]
        };
        if (selectedOrder?.id === orderId) setSelectedOrder(updated);
        return updated;
      }
      return o;
    }));

    addNotification('Delivery Partner Assigned', `${rider.name} assigned to Order #${orderId}`, 'RIDER');
    showToast(`Delivery partner ${rider.name} assigned for #${orderId}`, 'info');
  };

  const markFoodReady = async (orderId: string) => {
    setOrders(prev => prev.map(o => {
      if (o.id === orderId) {
        const updated: Order = {
          ...o,
          status: 'READY_FOR_PICKUP',
          readyAt: 'Just now',
          packagingDone: true,
          timeline: [
            ...o.timeline,
            { status: 'READY_FOR_PICKUP', title: 'Food Ready', description: 'Food packed and ready at counter', time: 'Just now', completed: true, current: true }
          ]
        };
        if (selectedOrder?.id === orderId) setSelectedOrder(updated);
        return updated;
      }
      return o;
    }));

    if (restaurant.newOrderSound) soundEffects.playFoodReadyTone();
    showToast(`Order #${orderId} marked FOOD READY! Waiting for pickup.`, 'success');
    addNotification('Food Ready for Pickup', `Order #${orderId} is packed & ready`, 'ORDER');

    await restaurantApiBridge.updateOrderStatus(orderId, 'READY_FOR_PICKUP');
    await orderService.updateOrderStatus(orderId, restaurant.id || '', 'READY_FOR_PICKUP');
  };

  const markRiderArrived = (orderId: string) => {
    setOrders(prev => prev.map(o => {
      if (o.id === orderId) {
        const updated: Order = {
          ...o,
          deliveryState: 'RIDER_ARRIVED',
          status: o.status === 'READY_FOR_PICKUP' ? 'RIDER_ARRIVED' : o.status,
          riderArrivedAt: 'Just now',
          timeline: [
            ...o.timeline,
            { status: 'RIDER_ARRIVED', title: 'Rider Arrived', description: 'Delivery partner arrived at restaurant counter', time: 'Just now', completed: true }
          ]
        };
        if (selectedOrder?.id === orderId) setSelectedOrder(updated);
        return updated;
      }
      return o;
    }));

    if (restaurant.newOrderSound) soundEffects.playRiderArrivedTone();
    showToast(`Delivery partner arrived for #${orderId}!`, 'info');
    addNotification('Delivery Partner Arrived', `Delivery partner is at the counter for #${orderId}`, 'RIDER');
  };

  const verifyPickup = (orderId: string, enteredCode?: string): boolean => {
    const order = orders.find(o => o.id === orderId);
    if (!order) return false;

    const cleanEntered = (enteredCode || '').trim();
    const cleanExpected = (order.pickupCode || '').trim();

    if (!cleanEntered) {
      showToast('INVALID PICKUP CODE: Please enter the 4-digit code.', 'error');
      return false;
    }

    if (cleanEntered.length !== 4 || cleanEntered !== cleanExpected) {
      showToast('INVALID PICKUP CODE. Please verify with delivery partner.', 'error');
      return false;
    }

    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    setOrders(prev => prev.map(o => {
      if (o.id === orderId) {
        const updated: Order = {
          ...o,
          status: 'PICKED_UP',
          deliveryState: 'HANDOVER_COMPLETED',
          pickedUpAt: nowTime,
          timeline: [
            ...o.timeline,
            { status: 'PICKUP_VERIFIED', title: 'Pickup Code Verified', description: `4-digit code ${o.pickupCode} verified successfully`, time: nowTime, completed: true },
            { status: 'PICKED_UP', title: 'Order Picked Up', description: 'Order handed over to delivery partner', time: nowTime, completed: true }
          ]
        };
        if (selectedOrder?.id === orderId) setSelectedOrder(updated);
        return updated;
      }
      return o;
    }));

    // Dispatch background sync to backend & Edge functions
    deliveryService.verifyPickupCode(orderId, cleanEntered, restaurant.id, cleanExpected).catch(() => { });
    restaurantApiBridge.updateOrderStatus(orderId, 'PICKED_UP').catch(() => { });
    orderService.updateOrderStatus(orderId, restaurant.id || '', 'PICKED_UP', cleanEntered).catch(() => { });

    soundEffects.playSuccessHandoverTone();
    showToast(`✓ Pickup code verified for Order #${orderId}! Status updated to Picked Up.`, 'success');
    addNotification('Order Picked Up', `Delivery partner verified code and picked up Order #${orderId}`, 'RIDER');
    return true;
  };

  const confirmHandover = async (orderId: string) => {
    const order = orders.find(o => o.id === orderId);
    setOrders(prev => prev.map(o => {
      if (o.id === orderId) {
        const updated: Order = {
          ...o,
          status: 'PICKED_UP',
          deliveryState: 'HANDOVER_COMPLETED',
          pickedUpAt: 'Just now',
          timeline: [
            ...o.timeline,
            { status: 'PICKED_UP', title: 'Handover Completed', description: 'Order handed over to delivery partner', time: 'Just now', completed: true }
          ]
        };
        if (selectedOrder?.id === orderId) setSelectedOrder(updated);
        return updated;
      }
      return o;
    }));

    confetti({
      particleCount: 50,
      spread: 60,
      origin: { y: 0.7 }
    });
    soundEffects.playSuccessHandoverTone();
    showToast(`Order #${orderId} Handover Complete!`, 'success');

    await restaurantApiBridge.updateOrderStatus(orderId, 'PICKED_UP');
    await orderService.updateOrderStatus(orderId, restaurant.id || '', 'PICKED_UP', order?.pickupCode);
  };

  const startOutForDelivery = (orderId: string) => {
    setOrders(prev => prev.map(o => {
      if (o.id === orderId) {
        const updated: Order = {
          ...o,
          status: 'OUT_FOR_DELIVERY',
          outForDeliveryAt: 'Just now',
          timeline: [
            ...o.timeline,
            { status: 'OUT_FOR_DELIVERY', title: 'Out For Delivery', description: 'Rider on the way to customer location', time: 'Just now', completed: true, current: true }
          ]
        };
        if (selectedOrder?.id === orderId) setSelectedOrder(updated);
        return updated;
      }
      return o;
    }));

    showToast(`Order #${orderId} is now OUT FOR DELIVERY!`, 'info');
  };

  const markDelivered = async (orderId: string) => {
    setOrders(prev => prev.map(o => {
      if (o.id === orderId) {
        const updated: Order = {
          ...o,
          status: 'DELIVERED',
          deliveredAt: 'Just now',
          timeline: [
            ...o.timeline,
            { status: 'DELIVERED', title: 'Order Delivered', description: 'Delivered successfully to customer', time: 'Just now', completed: true }
          ]
        };
        if (selectedOrder?.id === orderId) setSelectedOrder(updated);
        return updated;
      }
      return o;
    }));

    showToast(`Order #${orderId} delivered to customer!`, 'success');
    addNotification('Order Delivered', `Order #${orderId} successfully delivered`, 'ORDER');

    await orderService.updateOrderStatus(orderId, restaurant.id || '', 'DELIVERED');
  };

  // --- MENU ACTIONS ---

  const addMenuItem = async (item: Omit<MenuItem, 'id' | 'rating' | 'votes'>) => {
    const restId = restaurant.id || 'res-feedo-central';
    const payload = {
      ...item,
      restaurantName: restaurant.restaurantName,
      address: restaurant.address,
      city: restaurant.city,
    };
    let backendItem = await restaurantApiBridge.addMenuItem(restId, payload);
    if (!backendItem) {
      // Refresh restaurant JWT session and retry saving to PostgreSQL
      try {
        const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
        const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
        const apiBase =
          (import.meta as any)?.env?.VITE_API_URL ||
          (import.meta as any)?.env?.VITE_API_BASE_URL ||
          (isHttps ? `${window.location.origin}/api/v1` : `http://${host}:4000/api/v1`);
        const sRes = await fetch(`${apiBase}/auth/restaurant-session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone: restaurant.ownerPhone || '+91 98765 43210',
            fullName: restaurant.ownerName || restaurant.restaurantName || 'Restaurant Partner',
            restaurantName: restaurant.restaurantName,
          }),
        });
        if (sRes.ok) {
          const sJson = await sRes.json();
          const data = sJson?.data ?? sJson;
          if (data?.accessToken && typeof window !== 'undefined') {
            window.localStorage.setItem('feedo_restaurant_token', data.accessToken);
            backendItem = await restaurantApiBridge.addMenuItem(restId, payload);
          }
        }
      } catch {}
    }

    if (backendItem?.id) {
      const created = mapBackendMenuItems([backendItem])[0];
      setMenuItems(prev => [created, ...prev.filter(p => p.id !== created.id)]);
      showToast(`"${created.name}" saved to database & added to menu`, 'success');
      return;
    }

    const res = await menuService.addMenuItem(restId, item);
    if (res.success && res.data) {
      setMenuItems(prev => [res.data!, ...prev]);
      showToast(`"${res.data.name}" added to menu`, 'success');
    } else {
      showToast(res.error?.message || 'Failed to add menu item', 'error');
    }
  };

  const updateMenuItem = async (id: string, updates: Partial<MenuItem>) => {
    setMenuItems(prev => prev.map(item => item.id === id ? { ...item, ...updates } : item));
    await menuService.updateMenuItem(id, updates);
    showToast('Menu item updated successfully', 'success');
  };

  const deleteMenuItem = async (id: string) => {
    setMenuItems(prev => prev.filter(item => item.id !== id));
    await menuService.deleteMenuItem(id);
    showToast('Menu item deleted', 'info');
  };

  const toggleItemAvailability = async (id: string) => {
    const item = menuItems.find(i => i.id === id);
    if (!item) return;
    const nextState = !item.isAvailable;

    setMenuItems(prev => prev.map(it => it.id === id ? { ...it, isAvailable: nextState } : it));
    showToast(`"${item.name}" is now ${nextState ? 'IN STOCK' : 'OUT OF STOCK'}`, nextState ? 'success' : 'warning');
    await menuService.updateMenuItem(id, { isAvailable: nextState });
    await restaurantApiBridge.toggleItemStock(restaurant.id || 'res-feedo-central', id, nextState);
  };

  const duplicateMenuItem = async (id: string) => {
    const item = menuItems.find(i => i.id === id);
    if (!item) return;
    const duplicated: MenuItem = {
      ...item,
      name: `${item.name} (Copy)`,
    };
    await addMenuItem(duplicated);
  };

  // --- REVIEWS & OFFERS ---

  const addReviewReply = (reviewId: string, replyText: string) => {
    setReviews(prev => prev.map(r => {
      if (r.id === reviewId) {
        return {
          ...r,
          reply: {
            text: replyText,
            repliedAt: 'Just now',
          }
        };
      }
      return r;
    }));
    showToast('Reply published to customer', 'success');
  };

  const createOffer = (offer: Omit<OfferItem, 'id' | 'totalRedemptions'>) => {
    const newOffer: OfferItem = {
      ...offer,
      id: 'off-' + Date.now(),
      totalRedemptions: 0,
    };
    setOffers(prev => [newOffer, ...prev]);
    showToast(`Offer coupon "${newOffer.code}" created!`, 'success');
  };

  const toggleOfferActive = (offerId: string) => {
    setOffers(prev => prev.map(off => {
      if (off.id === offerId) {
        const next = !off.isActive;
        showToast(`Offer ${off.code} is now ${next ? 'ACTIVE' : 'PAUSED'}`, 'info');
        return { ...off, isActive: next };
      }
      return off;
    }));
  };

  // --- ADMIN OPERATIONS ---

  const addAuditLog = useCallback((entry: Omit<AuditLogEntry, 'id' | 'timestamp'>) => {
    const newEntry: AuditLogEntry = {
      ...entry,
      id: `audit-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    };
    setAuditLogs((prev) => [newEntry, ...prev]);
  }, []);

  const adminApproveRestaurant = useCallback(() => {
    setRestaurant((prev) => ({
      ...prev,
      regStatus: 'ACTIVE',
      isOnline: true,
      isSuspended: false,
    }));
    setDocuments((prev) =>
      prev.map((doc) => ({
        ...doc,
        status: 'VERIFIED' as const,
      }))
    );
    addAuditLog({
      action: 'RESTAURANT_KYC_APPROVED',
      category: 'ADMIN',
      actor: 'FEEDO Super Admin',
      actorRole: 'ADMIN',
      details: 'All merchant compliance documents verified and store status activated.',
      status: 'SUCCESS',
    });
    showToast('🛡️ Restaurant KYC & Store Approved by Super Admin!', 'success');
  }, [addAuditLog, showToast]);

  const adminSuspendRestaurant = useCallback((suspend: boolean) => {
    setRestaurant((prev) => ({
      ...prev,
      isSuspended: suspend,
      isOnline: suspend ? false : prev.isOnline,
    }));
    addAuditLog({
      action: suspend ? 'RESTAURANT_SUSPENDED' : 'RESTAURANT_REACTIVATED',
      category: 'ADMIN',
      actor: 'FEEDO Operations Admin',
      actorRole: 'ADMIN',
      details: suspend ? 'Store suspended due to compliance review or maintenance.' : 'Store suspension lifted.',
      status: suspend ? 'WARNING' : 'SUCCESS',
    });
    showToast(
      suspend ? '⚠️ Restaurant has been SUSPENDED by Admin' : '✅ Restaurant reactivated by Admin',
      suspend ? 'warning' : 'success'
    );
  }, [addAuditLog, showToast]);

  const adminUpdateCommissionRate = useCallback((rate: number) => {
    setRestaurant((prev) => ({ ...prev, commissionRate: rate }));
    addAuditLog({
      action: 'COMMISSION_RATE_UPDATED',
      category: 'ADMIN',
      actor: 'FEEDO Finance Admin',
      actorRole: 'ADMIN',
      details: `Platform commission rate adjusted to ${rate}%.`,
      status: 'SUCCESS',
    });
    showToast(`Platform commission rate updated to ${rate}%`, 'info');
  }, [addAuditLog, showToast]);

  const adminForceOrderStatus = useCallback((orderId: string, status: OrderStatus) => {
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id === orderId) {
          return {
            ...o,
            status,
            deliveredAt: status === 'DELIVERED' ? new Date().toISOString() : o.deliveredAt,
            pickedUpAt: status === 'PICKED_UP' ? new Date().toISOString() : o.pickedUpAt,
            acceptedAt: status === 'ACCEPTED' || status === 'RESTAURANT_ACCEPTED' ? new Date().toISOString() : o.acceptedAt,
          };
        }
        return o;
      })
    );
    addAuditLog({
      action: `ORDER_OVERRIDE_${status}`,
      category: 'ORDER',
      actor: 'FEEDO Dispatch Admin',
      actorRole: 'ADMIN',
      details: `Admin forcefully transitioned order #${orderId} to ${status}.`,
      status: 'SUCCESS',
    });
    showToast(`Order #${orderId} status updated to ${status}`, 'success');
  }, [addAuditLog, showToast]);

  const adminReleaseSettlement = useCallback((settlementId: string) => {
    setSettlements((prev) =>
      prev.map((s) => {
        if (s.id === settlementId) {
          return {
            ...s,
            status: 'SETTLED' as const,
            payoutRef: s.payoutRef.startsWith('UTR-') && !s.payoutRef.includes('PENDING') ? s.payoutRef : `UTR-INSTANT-${Date.now().toString().slice(-6)}`,
          };
        }
        return s;
      })
    );
    addAuditLog({
      action: 'SETTLEMENT_RELEASED',
      category: 'PAYMENT',
      actor: 'FEEDO Payout Engine',
      actorRole: 'ADMIN',
      details: `Immediate settlement released for batch ${settlementId}.`,
      status: 'SUCCESS',
    });
    showToast(`Settlement ${settlementId} released and marked SETTLED`, 'success');
  }, [addAuditLog, showToast]);

  // --- RESET ALL DATA ---

  const resetAllDemoData = () => {
    setRestaurant(initialRestaurantDetails);
    setDocuments(initialDocuments);
    setOrders(initialOrders);
    setMenuItems(initialMenuItems);
    setReviews(initialReviews);
    setOffers(initialOffers);
    setSettlements(initialSettlements);
    setAuditLogs(initialAuditLogs);
    setIncomingOrder(null);
    setSelectedOrder(null);
    setCurrentScreen('dashboard');
    showToast('Demo data reset to default state', 'info');
  };

  const confirmSignOut = async () => {
    try {
      await authService.logout();
      if (restaurant?.id) {
        await pushNotificationService.removeTokenOnLogout(restaurant.id);
      }
    } catch (err) {
      console.warn('Error during sign out:', err);
    } finally {
      setIsSignOutModalOpen(false);
      // Immediately clear in-memory restaurant state so previous account never bleeds into the next login
      setRestaurant({ ...initialRestaurantDetails });
      setScreenHistory([]);
      try {
        // Remember this Google account's completed restaurant profile so logging back in goes straight to dashboard
        const emailKey = (restaurant?.ownerEmail || '').trim().toLowerCase();
        if (emailKey && restaurant?.restaurantName && restaurant?.ownerPhone) {
          const rawMap = window.localStorage.getItem('feedo_restaurant_registered_emails');
          const map = rawMap ? JSON.parse(rawMap) : {};
          map[emailKey] = { ...restaurant };
          window.localStorage.setItem('feedo_restaurant_registered_emails', JSON.stringify(map));
        }
        [
          'feedo_restaurant_token',
          'feedo_restaurant_refresh_token',
          'feedo_restaurant_current_screen',
          'feedo_restaurant_screen_history',
          'feedo_rest_auth_view',
          'feedo_restaurant_details',
          'feedo_restaurant_documents',
          'feedo_restaurant_active_account_key',
        ].forEach((k) => window.localStorage.removeItem(k));
        window.dispatchEvent(new Event('feedo-restaurant-account-reset'));
      } catch {}
      showToast('Signed out successfully', 'info');
      setCurrentScreen('login');
    }
  };

  return (
    <AppContext.Provider
      value={{
        currentScreen,
        setScreen: navigateToScreen,
        goBack,
        currentUserRole,
        setCurrentUserRole,
        appMode,
        setAppMode,
        isDemoMode: isDemo,
        isPrototypeMode,
        restaurant,
        updateRestaurant,
        replaceRestaurant,
        documents,
        updateDocument,
        submitDocumentsForVerification,
        simulateApproval,
        completeSetup,
        orders,
        incomingOrder,
        setIncomingOrder,
        selectedOrder,
        setSelectedOrder,
        menuItems,
        reviews,
        offers,
        settlements,
        notifications,
        isNotificationsOpen,
        setIsNotificationsOpen,
        markNotificationsAsRead,
        isMobileDrawerOpen,
        setIsMobileDrawerOpen,
        toasts,
        showToast,
        viewMode,
        setViewMode,
        isRiderSimulatorOpen,
        setIsRiderSimulatorOpen,
        isOfflineModalOpen,
        setIsOfflineModalOpen,
        isDatabaseModalOpen,
        setIsDatabaseModalOpen,
        isDownloadModalOpen,
        setIsDownloadModalOpen,
        isSignOutModalOpen,
        setIsSignOutModalOpen,
        confirmSignOut,
        toggleOnlineStatus,
        isSupabaseLive,
        isLoading,
        simulateNewIncomingOrder,
        acceptOrder,
        rejectOrder,
        pendingRejectOrderId,
        requestRejectOrder,
        cancelRejectOrder,
        startPreparingOrder,
        markFoodReady,
        assignRider,
        markRiderArrived,
        verifyPickup,
        confirmHandover,
        startOutForDelivery,
        markDelivered,
        addMenuItem,
        updateMenuItem,
        deleteMenuItem,
        toggleItemAvailability,

        duplicateMenuItem,
        addReviewReply,
        createOffer,
        toggleOfferActive,
        orderSoundSettings,
        updateOrderSoundSettings,
        isAudioUnlocked,
        unlockAudio,
        testOrderSound,
        stopOrderSound,
        resetAllDemoData,
        refreshData,
        auditLogs,
        addAuditLog,
        adminApproveRestaurant,
        adminSuspendRestaurant,
        adminUpdateCommissionRate,
        adminForceOrderStatus,
        adminReleaseSettlement,
      }}


    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within an AppProvider');
  return context;
};
