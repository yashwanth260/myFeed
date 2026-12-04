import { OrderStatus, PaymentStatus } from '@prisma/client';

export interface SharedLiveOrder {
  id: string;
  orderNumber: string;
  restaurantId: string;
  userId: string;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod?: string;
  deliveryFeePaise?: number;
  platformFeePaise?: number;
  taxPaise?: number;
  discountPaise?: number;
  subtotalPaise: number;
  finalTotalPaise: number;
  createdAt: Date;
  updatedAt: Date;
  customer: {
    name: string;
    phone: string;
    address: string;
  };
  restaurant: {
    id: string;
    name: string;
    logoUrl?: string;
    address: string;
    phone: string;
  };
  items: Array<{
    id: string;
    name: string;
    quantity: number;
    unitPricePaise: number;
    pricePaise: number;
  }>;
  deliveryAssignment?: {
    driverId?: string;
    driverName?: string;
    driverPhone?: string;
    vehiclePlate?: string;
    status?: string;
  } | null;
}

import { loadLocalDb } from '../admin/local-db';

export const sharedLiveOrders: SharedLiveOrder[] = loadLocalDb().orders;
