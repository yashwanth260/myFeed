import { Order } from '../types';

export const mockOrders: Order[] = [];

export const mockBatchedOffer: Order = {
  id: 'BATCH-4912',
  category: 'FOOD',
  store: {
    name: 'Feedo Partner Kitchen',
    address: 'Indiranagar, Bengaluru',
    phone: '+91 98765 43210',
    lat: 12.9784,
    lng: 77.6408,
    preparationStatus: 'Food Ready for Pickup'
  },
  customer: {
    name: 'Customer',
    address: 'Indiranagar, Bengaluru',
    phone: '+91 98123 45678',
    lat: 12.9716,
    lng: 77.6475,
  },
  distanceToPickup: 1.2,
  deliveryDistance: 2.6,
  totalDistance: 3.8,
  estimatedEarnings: 65.0,
  earningsBreakdown: {
    deliveryEarning: 45.0,
    basePay: 20.0,
    distancePay: 0.0,
    surgeBonus: 0,
    tip: 0
  },
  estimatedTime: 18,
  items: [],
  itemCount: 1,
  zone: 'Indiranagar',
  pickupCode: '1234',
  deliveryOtp: '5678',
  status: 'OFFERED',
  createdAt: 'Just now'
};
