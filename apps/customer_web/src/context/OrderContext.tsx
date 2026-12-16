import React, { createContext, useContext, useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import { Order, OrderTimelineStage, OrderTimelineItem } from '../types';
import { OrderService, refreshCustomerTokenIfNeeded } from '../services/api';
import { coinService } from '../services/coinService';
import { referralService } from '../services/referralService';
import { useAuth } from './AuthContext';

const STAGE_SEQUENCE: { stage: OrderTimelineStage; label: string; desc: string }[] = [
  { stage: 'ORDER_PLACED', label: 'Order Placed', desc: 'Your order has been received by Feedo' },
  { stage: 'RESTAURANT_ACCEPTED', label: 'Order Accepted', desc: 'Kitchen / Store confirmed your order' },
  { stage: 'PREPARING', label: 'Preparing Fresh', desc: 'Chef is cooking / items being freshly picked' },
  { stage: 'READY_FOR_PICKUP', label: 'Ready for Pickup', desc: 'Packed with tamper-evident seal' },
  { stage: 'DELIVERY_PARTNER_ASSIGNED', label: 'Partner Assigned', desc: 'Delivery partner assigned to your order' },
  { stage: 'PICKED_UP', label: 'Order Picked Up', desc: 'Delivery partner has collected your package' },
  { stage: 'ON_THE_WAY', label: 'On The Way', desc: 'Rider is speeding towards your location' },
  { stage: 'DELIVERED', label: 'Delivered', desc: 'Package handed over safely. Enjoy!' }
];

interface OrderContextType {
  orders: Order[];
  activeOrder: Order | null;
  liveRiderLocation: { orderId: string; lat: number; lng: number } | null;
  createOrder: (payload: Partial<Order>) => Promise<Order>;
  advanceOrderStage: (orderId: string) => void;
  setOrderStage: (orderId: string, stage: OrderTimelineStage) => void;
  cancelOrder: (orderId: string) => void;
  reorder: (order: Order) => void;
  getOrderById: (id: string) => Order | undefined;
}

const OrderContext = createContext<OrderContextType | undefined>(undefined);

export const OrderProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const storageKey = user?.id ? `feedo_orders_${user.id}` : 'feedo_orders_guest';
  const [orders, setOrders] = useState<Order[]>(() => {
    try {
      const key = user?.id ? `feedo_orders_${user.id}` : 'feedo_orders_guest';
      const saved = localStorage.getItem(key);
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });
  const [liveRiderLocation, setLiveRiderLocation] = useState<{ orderId: string; lat: number; lng: number } | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      setOrders(saved ? JSON.parse(saved) : []);
    } catch {
      setOrders([]);
    }
    setLiveRiderLocation(null);
  }, [storageKey]);

  // Live poll backend for active order status updates from Restaurant & Delivery portals
  useEffect(() => {
    const apiBase =
      (import.meta as any).env?.VITE_API_BASE_URL ||
      (typeof window !== 'undefined' && window.location?.protocol === 'https:'
        ? `${window.location.origin}/api/v1`
        : typeof window !== 'undefined' && window.location?.hostname
        ? `http://${window.location.hostname}:4000/api/v1`
        : 'http://localhost:4000/api/v1');

    const mapBackendStatus = (status: string): OrderTimelineStage | null => {
      switch (status) {
        case 'CONFIRMED': return 'RESTAURANT_ACCEPTED';
        case 'PREPARING': return 'PREPARING';
        case 'READY_FOR_PICKUP': return 'READY_FOR_PICKUP';
        case 'PICKED_UP': return 'PICKED_UP';
        case 'OUT_FOR_DELIVERY': return 'ON_THE_WAY';
        case 'DELIVERED': return 'DELIVERED';
        default: return null;
      }
    };

    const syncOrders = async () => {
      try {
        let token = await refreshCustomerTokenIfNeeded();
        if (!token) return;
        let res = await fetch(`${apiBase}/orders`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          const refreshToken = window.localStorage.getItem('feedo_customer_refresh_token');
          if (refreshToken) {
            const rfRes = await fetch(`${apiBase}/auth/refresh`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ refreshToken }),
            });
            if (rfRes.ok) {
              const rfJson = await rfRes.json();
              const rfData = rfJson?.data ?? rfJson;
              if (rfData?.accessToken) {
                token = rfData.accessToken;
                window.localStorage.setItem('feedo_customer_token', rfData.accessToken);
                if (rfData.refreshToken) {
                  window.localStorage.setItem('feedo_customer_refresh_token', rfData.refreshToken);
                }
                res = await fetch(`${apiBase}/orders`, {
                  headers: { Authorization: `Bearer ${token}` },
                });
              }
            }
          }
        }
        if (!res.ok) return;
        const json = await res.json();
        const backendOrders = Array.isArray(json) ? json : json.data || [];
        if (!Array.isArray(backendOrders)) return;
        if (backendOrders.length === 0) {
          setOrders([]);
          return;
        }

        setOrders((prev) => {
          return backendOrders.map((b: any): Order => {
            const localOrder = prev.find(
              (l) => l.id === b.id || l.orderNumber === b.orderNumber,
            );
            const stage = mapBackendStatus(b.orderStatus) || localOrder?.currentStage || 'ORDER_PLACED';
            const stageIdx = Math.max(0, STAGE_SEQUENCE.findIndex((s) => s.stage === stage));
            const addrSnap = b.addressSnapshot || {};
            const mappedStatus: Order['status'] =
              b.orderStatus === 'DELIVERED'
                ? 'COMPLETED'
                : b.orderStatus === 'REJECTED'
                ? 'REJECTED'
                : b.orderStatus === 'CANCELLED'
                ? 'CANCELLED'
                : 'ACTIVE';
            const syncedPartner = b.deliveryAssignment
              ? {
                  id: b.deliveryAssignment.driverId || localOrder?.deliveryPartner?.id || 'driver-1',
                  name: b.deliveryAssignment.driverName || localOrder?.deliveryPartner?.name || 'Feedo Rider',
                  phone: b.deliveryAssignment.driverPhone || localOrder?.deliveryPartner?.phone || '+91 98765 88991',
                  rating: localOrder?.deliveryPartner?.rating || 4.8,
                  vehicleNumber: b.deliveryAssignment.vehiclePlate || localOrder?.deliveryPartner?.vehicleNumber || 'KA 05 AB 1234',
                  vehicleType: localOrder?.deliveryPartner?.vehicleType || 'Scooter',
                  photo: localOrder?.deliveryPartner?.photo || 'https://images.unsplash.com/photo-1633332755192-727a05c4013d?w=150&auto=format&fit=crop',
                }
              : localOrder?.deliveryPartner;

            return {
              id: b.id,
              orderNumber: b.orderNumber || b.id,
              category: (String(b.businessCategory || 'FOOD').toLowerCase() === 'groceries' ? 'feedomart' : String(b.businessCategory || 'FOOD').toLowerCase()) as any,
              restaurantId: b.restaurantId,
              restaurantName: b.restaurant?.name || localOrder?.restaurantName || 'Feedo Partner',
              restaurantLat: b.restaurant?.latitude ?? localOrder?.restaurantLat,
              restaurantLng: b.restaurant?.longitude ?? localOrder?.restaurantLng,
              items: (b.items || []).map((it: any) => ({
                id: it.id,
                productId: it.menuItemId || it.id,
                name: it.name,
                price: Math.round((it.unitPricePaise || 0) / 100),
                quantity: it.quantity || 1,
                image: '',
                type: 'veg' as const,
              })),
              itemTotal: Math.round((b.subtotalPaise || 0) / 100),
              deliveryFee: Math.round((b.deliveryFeePaise || 0) / 100),
              platformFee: Math.round((b.serviceFeePaise || 0) / 100),
              taxes: Math.round((b.taxPaise || 0) / 100),
              discount: Math.round((b.discountPaise || 0) / 100),
              deliveryTip: 0,
              finalAmount: Math.round((b.finalTotalPaise || b.subtotalPaise || 0) / 100),
              deliveryAddress: localOrder?.deliveryAddress || {
                id: 'addr-restored',
                type: 'Home',
                label: addrSnap.title || 'Delivery',
                name: 'Customer',
                phone: '',
                flatNumber: '',
                street: addrSnap.fullAddress || 'Devanahalli',
                city: addrSnap.city || 'Devanahalli',
                pincode: addrSnap.postalCode || '562110',
                latitude: addrSnap.latitude ?? 13.2473,
                longitude: addrSnap.longitude ?? 77.7126,
                isDefault: true,
              },
              paymentMethod: localOrder?.paymentMethod || 'UPI',
              paymentStatus: localOrder?.paymentStatus || 'PAID',
              deliveryOtp: b.deliveryOtp || localOrder?.deliveryOtp,
              deliveryPartner: syncedPartner,
              rejectionReason: b.rejectionReason || localOrder?.rejectionReason,
              status: mappedStatus,
              currentStage: stage,
              timeline: STAGE_SEQUENCE.map((s, idx) => ({
                stage: s.stage,
                label: s.label,
                description: s.desc,
                completed: idx <= stageIdx,
                active: idx === stageIdx,
                timestamp: idx <= stageIdx ? 'Live' : undefined,
              })),
              estimatedDeliveryTime: localOrder?.estimatedDeliveryTime || '25-35 mins',
              createdAt: b.createdAt || localOrder?.createdAt || new Date().toISOString(),
            };
          });
        });
      } catch {}
    };

    syncOrders();
    const wsBase = apiBase.replace(/\/api\/v1\/?$/, '');
    let socket: ReturnType<typeof io> | null = null;

    const connectSocket = () => {
      socket?.disconnect();
      const token = typeof window !== 'undefined' ? window.localStorage.getItem('feedo_customer_token') : null;
      if (!token) {
        socket = null;
        return;
      }
      socket = io(`${wsBase}/orders`, { auth: { token }, transports: ['websocket', 'polling'] });
      const onOrderEvent = () => {
        syncOrders();
      };
      socket.on('order:placed', onOrderEvent);
      socket.on('order:status_updated', onOrderEvent);
      socket.on('order:delivered', onOrderEvent);
      socket.on('restaurant:accepted', onOrderEvent);
      socket.on('restaurant:rejected', onOrderEvent);
      socket.on('kitchen:prep_started', onOrderEvent);
      socket.on('kitchen:ready_for_pickup', onOrderEvent);
      socket.on('courier:assigned', onOrderEvent);
      socket.on('courier:picked_up', onOrderEvent);
      socket.on('courier:location_update', (payload: any) => {
        if (payload?.orderId && typeof payload?.latitude === 'number' && typeof payload?.longitude === 'number') {
          setLiveRiderLocation({ orderId: payload.orderId, lat: payload.latitude, lng: payload.longitude });
        }
      });
      const activeId = orders.find((o) => o.status === 'ACTIVE')?.id;
      if (activeId) {
        socket.emit('subscribe:order', { orderId: activeId });
      }
    };

    connectSocket();
    const handleAuthChanged = () => {
      connectSocket();
      syncOrders();
    };
    window.addEventListener('feedo-customer-auth-changed', handleAuthChanged);
    const timer = setInterval(() => {
      if (!document.hidden) syncOrders();
    }, 4_000);
    return () => {
      clearInterval(timer);
      window.removeEventListener('feedo-customer-auth-changed', handleAuthChanged);
      socket?.disconnect();
    };
  }, [user?.id]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(orders));
    } catch {}
  }, [orders, storageKey]);

  const activeOrder = orders.find((o) => o.status === 'ACTIVE') || null;

  // Real-time WebSocket GPS listener on /tracking namespace (instant updates from Delivery Partner)
  useEffect(() => {
    const orderId = activeOrder?.id;
    if (!user?.id || !orderId) return;
    const token = typeof window !== 'undefined' ? window.localStorage.getItem('feedo_customer_token') : null;
    if (!token) return;

    const apiBase =
      (import.meta as any).env?.VITE_API_BASE_URL ||
      (typeof window !== 'undefined' && window.location?.protocol === 'https:'
        ? `${window.location.origin}/api/v1`
        : typeof window !== 'undefined' && window.location?.hostname
        ? `http://${window.location.hostname}:4000/api/v1`
        : 'http://localhost:4000/api/v1');
    const wsBase = apiBase.replace(/\/api\/v1\/?$/, '');
    const trackingSocket = io(`${wsBase}/tracking`, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
    });

    const applyLocation = (payload: any) => {
      const lat = typeof payload?.lat === 'number' ? payload.lat : payload?.latitude;
      const lng = typeof payload?.lng === 'number' ? payload.lng : payload?.longitude;
      if (typeof lat === 'number' && typeof lng === 'number') {
        setLiveRiderLocation({
          orderId: payload?.orderId || orderId,
          lat,
          lng,
        });
      }
    };

    trackingSocket.on('connect', () => {
      trackingSocket.emit('join_order_tracking', { orderId }, (ack: any) => {
        if (ack?.cachedLocation) {
          applyLocation(ack.cachedLocation);
        }
      });
    });

    trackingSocket.on('rider:location_update', applyLocation);

    trackingSocket.on('tracking:stopped', () => {
      setLiveRiderLocation(null);
    });

    return () => {
      trackingSocket.disconnect();
    };
  }, [user?.id, activeOrder?.id]);

  const createOrder = async (payload: Partial<Order>): Promise<Order> => {
    const { order } = await OrderService.createOrder(payload);
    
    // If user redeemed coins, record redemption
    if (payload.coinsRedeemed && payload.coinsRedeemed > 0) {
      try {
        await coinService.redeemCoins(
          user?.id || 'cust_default',
          order.id,
          payload.coinsRedeemed,
          order.itemTotal
        );
      } catch (err) {
        console.error('Failed to log coin redemption:', err);
      }
    }

    setOrders((prev) => [order, ...prev]);
    return order;
  };

  const handleOrderCompletedRewards = async (order: Order) => {
    const eligibleSubtotal = Math.max(0, order.itemTotal - (order.discount || 0));
    try {
      const res = await coinService.earnCoins(
        user?.id || 'cust_default',
        order.id,
        eligibleSubtotal,
        user?.name,
        user?.phone
      );
      if (res.success && res.coins_earned > 0) {
        setOrders((current) =>
          current.map((o) => (o.id === order.id ? { ...o, coinsEarned: res.coins_earned } : o))
        );
      }
    } catch (err) {
      console.error('Error awarding coins for completed order:', err);
    }

    // Check and qualify referral reward if referee's first order
    try {
      await referralService.handleOrderCompleted(
        order.id,
        user?.id || 'usr_feedo_harsha',
        user?.phone
      );
    } catch (err) {
      console.error('Error processing referral order completion:', err);
    }
  };

  const advanceOrderStage = (orderId: string) => {
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;

        const currentIndex = STAGE_SEQUENCE.findIndex((s) => s.stage === order.currentStage);
        if (currentIndex < STAGE_SEQUENCE.length - 1) {
          const nextIndex = currentIndex + 1;
          const nextStage = STAGE_SEQUENCE[nextIndex].stage;
          const isDelivered = nextStage === 'DELIVERED';

          const updatedTimeline: OrderTimelineItem[] = STAGE_SEQUENCE.map((s, idx) => ({
            stage: s.stage,
            label: s.label,
            description: s.desc,
            completed: idx <= nextIndex,
            active: idx === nextIndex,
            timestamp: idx <= nextIndex ? 'Updated just now' : undefined
          }));

          const updatedOrder: Order = {
            ...order,
            currentStage: nextStage,
            status: isDelivered ? 'COMPLETED' : 'ACTIVE',
            timeline: updatedTimeline
          };

          if (isDelivered) {
            handleOrderCompletedRewards(updatedOrder);
          }

          return updatedOrder;
        }
        return order;
      })
    );
  };

  const setOrderStage = (orderId: string, targetStage: OrderTimelineStage) => {
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        const targetIndex = STAGE_SEQUENCE.findIndex((s) => s.stage === targetStage);
        const isDelivered = targetStage === 'DELIVERED';

        const updatedTimeline: OrderTimelineItem[] = STAGE_SEQUENCE.map((s, idx) => ({
          stage: s.stage,
          label: s.label,
          description: s.desc,
          completed: idx <= targetIndex,
          active: idx === targetIndex,
          timestamp: idx <= targetIndex ? 'Updated' : undefined
        }));

        const updatedOrder: Order = {
          ...order,
          currentStage: targetStage,
          status: isDelivered ? 'COMPLETED' : 'ACTIVE',
          timeline: updatedTimeline
        };

        if (isDelivered) {
          handleOrderCompletedRewards(updatedOrder);
        }

        return updatedOrder;
      })
    );
  };

  const cancelOrder = (orderId: string) => {
    coinService.reverseCoins(orderId, 'CANCELLATION', user?.name || 'Customer');
    referralService.handleOrderCancelled(orderId, user?.id || 'usr_feedo_harsha');
    setOrders((prev) =>
      prev.map((order) => (order.id === orderId ? { ...order, status: 'CANCELLED' } : order))
    );
  };

  const reorder = (order: Order) => {
    // Note: Reordering is typically linked to cart
  };

  const getOrderById = (id: string) => orders.find((o) => o.id === id);

  return (
    <OrderContext.Provider
      value={{
        orders,
        activeOrder,
        liveRiderLocation,
        createOrder,
        advanceOrderStage,
        setOrderStage,
        cancelOrder,
        reorder,
        getOrderById
      }}
    >
      {children}
    </OrderContext.Provider>
  );
};

export const useOrders = () => {
  const context = useContext(OrderContext);
  if (!context) throw new Error('useOrders must be used within an OrderProvider');
  return context;
};

