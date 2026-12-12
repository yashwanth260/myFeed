import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { CartItem, MainCategory, DeliveryBenefitType, ReferralProfileResponse } from '../types';
import { useAuth } from './AuthContext';
import { calculateDistanceKm } from '../utils/distance';
import { RESTAURANTS } from '../data/mockData';
import { SELLER_HUBS } from '../services/availabilityService';
import { referralService } from '../services/referralService';

export interface AddItemPayload {
  productId: string;
  name: string;
  price: number;
  image: string;
  category: MainCategory;
  restaurantId?: string;
  restaurantName?: string;
  unitOrType?: string;
}

export interface ConflictModalState {
  isOpen: boolean;
  type: 'RESTAURANT' | 'CATEGORY';
  message: string;
  pendingItem: AddItemPayload | null;
}

interface CartContextType {
  items: CartItem[];
  category: MainCategory | null;
  restaurantId: string | null;
  restaurantName: string | null;
  totalItemCount: number;
  subtotal: number;
  deliveryFee: number;
  platformFee: number;
  packagingFee: number;
  taxes: number;
  deliveryDistanceKm: number;
  freeDeliveryThreshold: number;
  isFreeDelivery: boolean;
  deliveryBenefit: DeliveryBenefitType;
  isFirstOrderEligible: boolean;
  availableReferralRewards: number;
  referralProfile: ReferralProfileResponse | null;
  discountAmount: number;
  deliveryTip: number;
  coinsToRedeem: number;
  coinDiscountAmount: number;
  finalPayableAmount: number;
  couponCode: string | null;
  deliveryInstructions: string;
  conflictModal: ConflictModalState;
  addItem: (item: AddItemPayload) => void;
  updateQuantity: (productId: string, delta: number) => void;
  removeItem: (productId: string) => void;
  clearCart: () => void;
  applyCoupon: (code: string) => { success: boolean; message: string; discount?: number };
  removeCoupon: () => void;
  setCoinsToRedeem: (coins: number) => void;
  clearCoinsToRedeem: () => void;
  setDeliveryTip: (tip: number) => void;
  setDeliveryInstructions: (instructions: string) => void;
  handleKeepCurrentCart: () => void;
  handleClearCartAndAdd: () => void;
  getItemQuantity: (productId: string) => number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { selectedAddress, user } = useAuth();

  const [referralProfile, setReferralProfile] = useState<ReferralProfileResponse | null>(null);

  // Sync customer referral profile and free delivery rewards in real time
  useEffect(() => {
    let isMounted = true;
    const loadProfile = async () => {
      if (user) {
        const prof = await referralService.getProfile(user.id, user.phone, user.name);
        if (isMounted) setReferralProfile(prof);
      }
    };
    loadProfile();

    const handleUpdate = (e: any) => {
      if (e.detail && isMounted) {
        setReferralProfile(e.detail);
      }
    };

    window.addEventListener('feedo_referrals_updated', handleUpdate);
    return () => {
      isMounted = false;
      window.removeEventListener('feedo_referrals_updated', handleUpdate);
    };
  }, [user]);

  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('feedo_cart_items');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [category, setCategory] = useState<MainCategory | null>(() => {
    return (localStorage.getItem('feedo_cart_category') as MainCategory) || null;
  });

  const [restaurantId, setRestaurantId] = useState<string | null>(() => {
    return localStorage.getItem('feedo_cart_restaurant_id') || null;
  });

  const [restaurantName, setRestaurantName] = useState<string | null>(() => {
    const saved = localStorage.getItem('feedo_cart_restaurant_name');
    return saved ? saved.replace(/\s*Dark Store\b/gi, '').trim() : null;
  });

  const [couponCode, setCouponCode] = useState<string | null>(() => {
    return localStorage.getItem('feedo_cart_coupon') || null;
  });

  const [coinsToRedeem, setCoinsToRedeemState] = useState<number>(() => {
    const saved = localStorage.getItem('feedo_cart_coins_redeem');
    return saved ? Number(saved) : 0;
  });

  const [deliveryTip, setDeliveryTipState] = useState<number>(() => {
    try {
      localStorage.removeItem('feedo_cart_tip');
    } catch {}
    const tip = localStorage.getItem('feedo_cart_tip_v2');
    return tip ? Number(tip) : 0;
  });

  const [deliveryInstructions, setDeliveryInstructionsState] = useState<string>('');

  const [conflictModal, setConflictModal] = useState<ConflictModalState>({
    isOpen: false,
    type: 'CATEGORY',
    message: '',
    pendingItem: null
  });

  // Reset cart immediately when switching accounts or logging out
  useEffect(() => {
    const handleAccountReset = () => {
      setItems([]);
      setCategory(null);
      setRestaurantId(null);
      setRestaurantName(null);
      setCouponCode(null);
      setCoinsToRedeemState(0);
      setDeliveryTipState(0);
      setDeliveryInstructionsState('');
    };
    window.addEventListener('feedo-customer-account-reset', handleAccountReset);
    return () => window.removeEventListener('feedo-customer-account-reset', handleAccountReset);
  }, []);

  // Sync to localStorage
  useEffect(() => {
    localStorage.setItem('feedo_cart_items', JSON.stringify(items));
    if (category) localStorage.setItem('feedo_cart_category', category);
    else localStorage.removeItem('feedo_cart_category');

    if (restaurantId) localStorage.setItem('feedo_cart_restaurant_id', restaurantId);
    else localStorage.removeItem('feedo_cart_restaurant_id');

    if (restaurantName) localStorage.setItem('feedo_cart_restaurant_name', restaurantName);
    else localStorage.removeItem('feedo_cart_restaurant_name');

    if (couponCode) localStorage.setItem('feedo_cart_coupon', couponCode);
    else localStorage.removeItem('feedo_cart_coupon');

    if (coinsToRedeem > 0) localStorage.setItem('feedo_cart_coins_redeem', String(coinsToRedeem));
    else localStorage.removeItem('feedo_cart_coins_redeem');

    localStorage.setItem('feedo_cart_tip_v2', String(deliveryTip));
  }, [items, category, restaurantId, restaurantName, couponCode, deliveryTip, coinsToRedeem]);

  // If items empty, reset category and restaurant
  useEffect(() => {
    if (items.length === 0) {
      setCategory(null);
      setRestaurantId(null);
      setRestaurantName(null);
      setCouponCode(null);
    }
  }, [items]);

  const totalItemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);

  // Accurate delivery distance calculation from seller (restaurant/hub) to customer's address
  const deliveryDistanceKm = useMemo(() => {
    const userLat = selectedAddress?.latitude ?? 12.9716;
    const userLon = selectedAddress?.longitude ?? 77.5946;

    if (category === 'food' && restaurantId) {
      const rest = RESTAURANTS.find((r) => r.id === restaurantId);
      if (rest?.latitude && rest?.longitude) {
        const dist = calculateDistanceKm(userLat, userLon, rest.latitude, rest.longitude);
        if (dist > 0) return Number(dist.toFixed(1));
      }
      if (rest?.distanceKm) return rest.distanceKm;
      if (rest?.distance) {
        const parsed = parseFloat(rest.distance);
        if (!isNaN(parsed)) return parsed;
      }
      return 2.5;
    }

    if (category === 'feedomart') {
      const martHub = SELLER_HUBS.find((h) => h.category === 'feedomart');
      if (martHub) {
        const dist = calculateDistanceKm(userLat, userLon, martHub.latitude, martHub.longitude);
        if (dist > 0) return Number(dist.toFixed(1));
      }
      return 1.8;
    }

    if (category === 'meat' || category === 'seafood') {
      const targetCat = category === 'seafood' ? 'seafood' : 'meat';
      const hub = SELLER_HUBS.find((h) => h.category === targetCat);
      if (hub) {
        const dist = calculateDistanceKm(userLat, userLon, hub.latitude, hub.longitude);
        if (dist > 0) return Number(dist.toFixed(1));
      }
      return 2.2;
    }

    return 2.0;
  }, [category, restaurantId, selectedAddress]);

  // -------------------------------------------------------------
  // DELIVERY FEE RULES: Free delivery ONLY on the customer's 1st order
  // -------------------------------------------------------------
  const freeDeliveryThreshold = category === 'feedomart' ? 199 : 249;

  // Background distance-based fee at ₹6/km (formula never displayed to customers)
  const calculatedDeliveryFee = Math.max(1, Math.round(deliveryDistanceKm * 6));

  const isFirstOrderEligible = Boolean(
    referralProfile &&
    referralProfile.first_order_free_delivery_eligible &&
    !referralProfile.first_order_free_delivery_used
  );
  const availableReferralRewards = referralProfile?.available_referral_rewards ?? 0;

  let deliveryBenefit: DeliveryBenefitType = 'STANDARD_PAID';
  let deliveryFee = calculatedDeliveryFee;

  if (items.length > 0) {
    if (isFirstOrderEligible) {
      deliveryBenefit = 'FIRST_ORDER';
      deliveryFee = 0;
    } else {
      deliveryBenefit = 'STANDARD_PAID';
      deliveryFee = calculatedDeliveryFee;
    }
  } else {
    deliveryFee = 0;
    deliveryBenefit = 'FIRST_ORDER';
  }

  const isFreeDelivery = deliveryFee === 0;

  // Platform Fee, Packaging Charges, and Taxes must always be ₹0
  const platformFee = 0;
  const packagingFee = 0;
  const taxes = 0;

  // Discount logic
  let discountAmount = 0;
  if (couponCode === 'WELCOME50') {
    discountAmount = Math.min(100, Math.round(subtotal * 0.5));
  } else if (couponCode === 'FEEDOGOLD') {
    discountAmount = Math.round(subtotal * 0.2);
  } else if (couponCode === 'MARTFREE') {
    discountAmount = deliveryFee;
  } else if (couponCode === 'EMPIRE20' || couponCode === 'PIZZALOVE' || couponCode === 'SEAFOOD30') {
    discountAmount = Math.min(150, Math.round(subtotal * 0.2));
  }

  // 100 Feedo Coins = ₹1 (₹0.01 per coin)
  const coinDiscountAmount = Number((coinsToRedeem / 100).toFixed(2));

  // Final Payable Amount = Item Total + Delivery Fee + Platform Fee (0) + Packaging Charges (0) + Optional Tip - Discounts
  const grossTotalBeforeCoins = Math.max(
    0,
    subtotal + deliveryFee + platformFee + packagingFee + deliveryTip - discountAmount
  );
  const finalPayableAmount = Math.max(0, Number((grossTotalBeforeCoins - coinDiscountAmount).toFixed(2)));

  // Core Add to Cart with Condition 1 and Condition 2 enforcement
  const addItem = (item: AddItemPayload) => {
    // Condition 2: ONLY ONE MAIN CATEGORY PER ORDER
    if (category && category !== item.category && items.length > 0) {
      setConflictModal({
        isOpen: true,
        type: 'CATEGORY',
        message: 'Your cart contains items from another category. Would you like to clear your cart and start a new order?',
        pendingItem: item
      });
      return;
    }

    // Condition 1: ONLY ONE RESTAURANT PER ORDER (for Food)
    if (item.category === 'food' && restaurantId && item.restaurantId && restaurantId !== item.restaurantId && items.length > 0) {
      setConflictModal({
        isOpen: true,
        type: 'RESTAURANT',
        message: 'Your cart already contains items from another restaurant. Would you like to clear your existing cart and start a new order?',
        pendingItem: item
      });
      return;
    }

    // Direct addition / increment
    executeAddItem(item);
  };

  const executeAddItem = (item: AddItemPayload) => {
    setCategory(item.category);
    if (item.category === 'food' && item.restaurantId) {
      setRestaurantId(item.restaurantId);
      setRestaurantName(item.restaurantName || 'Restaurant');
    } else if (item.category === 'feedomart') {
      setRestaurantId(null);
      setRestaurantName('Feedomart');
    } else if (item.category === 'meat') {
      setRestaurantId(null);
      setRestaurantName('Feedo Prime Meat Butchery');
    } else if (item.category === 'seafood') {
      setRestaurantId(null);
      setRestaurantName('Feedo Fresh Seafood Market');
    }

    setItems((prev) => {
      const existingIndex = prev.findIndex((i) => i.productId === item.productId);
      if (existingIndex > -1) {
        const next = [...prev];
        next[existingIndex] = {
          ...next[existingIndex],
          quantity: next[existingIndex].quantity + 1
        };
        return next;
      } else {
        const newItem: CartItem = {
          id: 'cart_' + item.productId,
          productId: item.productId,
          name: item.name,
          price: item.price,
          quantity: 1,
          image: item.image,
          category: item.category,
          restaurantId: item.restaurantId,
          restaurantName: item.restaurantName,
          unitOrType: item.unitOrType
        };
        return [...prev, newItem];
      }
    });
  };

  const handleKeepCurrentCart = () => {
    // Preserve existing cart, dismiss modal, do not add item
    setConflictModal({
      isOpen: false,
      type: 'CATEGORY',
      message: '',
      pendingItem: null
    });
  };

  const handleClearCartAndAdd = () => {
    if (!conflictModal.pendingItem) return;
    const item = conflictModal.pendingItem;

    // Remove all existing items, reset category & restaurant, add pending item
    setItems([]);
    setCategory(item.category);
    if (item.category === 'food' && item.restaurantId) {
      setRestaurantId(item.restaurantId);
      setRestaurantName(item.restaurantName || 'Restaurant');
    } else {
      setRestaurantId(null);
      setRestaurantName(item.category === 'feedomart' ? 'Feedomart' : 'Feedo Prime Meat Butchery');
    }

    const newItem: CartItem = {
      id: 'cart_' + item.productId,
      productId: item.productId,
      name: item.name,
      price: item.price,
      quantity: 1,
      image: item.image,
      category: item.category,
      restaurantId: item.restaurantId,
      restaurantName: item.restaurantName,
      unitOrType: item.unitOrType
    };

    setItems([newItem]);
    setConflictModal({
      isOpen: false,
      type: 'CATEGORY',
      message: '',
      pendingItem: null
    });
  };

  const updateQuantity = (productId: string, delta: number) => {
    setItems((prev) => {
      return prev
        .map((item) => {
          if (item.productId === productId) {
            const nextQty = item.quantity + delta;
            return nextQty > 0 ? { ...item, quantity: nextQty } : null;
          }
          return item;
        })
        .filter((i): i is CartItem => i !== null);
    });
  };

  const removeItem = (productId: string) => {
    setItems((prev) => prev.filter((i) => i.productId !== productId));
  };

  const setCoinsToRedeem = (coins: number) => {
    setCoinsToRedeemState(Math.max(0, Math.floor(coins)));
  };

  const clearCoinsToRedeem = () => {
    setCoinsToRedeemState(0);
    localStorage.removeItem('feedo_cart_coins_redeem');
  };

  const clearCart = () => {
    setItems([]);
    setCategory(null);
    setRestaurantId(null);
    setRestaurantName(null);
    setCouponCode(null);
    setCoinsToRedeemState(0);
    setDeliveryTipState(0);
    localStorage.removeItem('feedo_cart_items');
    localStorage.removeItem('feedo_cart_category');
    localStorage.removeItem('feedo_cart_restaurant_id');
    localStorage.removeItem('feedo_cart_restaurant_name');
    localStorage.removeItem('feedo_cart_coins_redeem');
  };

  const applyCoupon = (code: string) => {
    const formatted = code.trim().toUpperCase();
    if (['WELCOME50', 'FEEDOGOLD', 'MARTFREE', 'EMPIRE20', 'PIZZALOVE', 'SEAFOOD30'].includes(formatted)) {
      setCouponCode(formatted);
      return { success: true, message: `Coupon "${formatted}" applied successfully!` };
    }
    return { success: false, message: 'Invalid or expired coupon code. Try WELCOME50 or FEEDOGOLD' };
  };

  const removeCoupon = () => {
    setCouponCode(null);
  };

  const setDeliveryTip = (tip: number) => {
    setDeliveryTipState(tip);
  };

  const setDeliveryInstructions = (instructions: string) => {
    setDeliveryInstructionsState(instructions);
  };

  const getItemQuantity = (productId: string) => {
    const found = items.find((i) => i.productId === productId);
    return found ? found.quantity : 0;
  };

  return (
    <CartContext.Provider
      value={{
        items,
        category,
        restaurantId,
        restaurantName,
        totalItemCount,
        subtotal,
        deliveryFee,
        platformFee,
        packagingFee,
        taxes,
        deliveryDistanceKm,
        freeDeliveryThreshold,
        isFreeDelivery,
        deliveryBenefit,
        isFirstOrderEligible,
        availableReferralRewards,
        referralProfile,
        discountAmount,
        deliveryTip,
        coinsToRedeem,
        coinDiscountAmount,
        finalPayableAmount,
        couponCode,
        deliveryInstructions,
        conflictModal,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
        applyCoupon,
        removeCoupon,
        setCoinsToRedeem,
        clearCoinsToRedeem,
        setDeliveryTip,
        setDeliveryInstructions,
        handleKeepCurrentCart,
        handleClearCartAndAdd,
        getItemQuantity
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used within a CartProvider');
  return context;
};

