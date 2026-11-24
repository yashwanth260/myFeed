import { OrderStatus, PaymentStatus } from '@prisma/client';

export interface SharedLiveOrder {
  id: string;
  orderNumber: string;
  restaurantId: string;
  userId: string;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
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

export const sharedLiveOrders: SharedLiveOrder[] = [
  {
    id: 'ord-rest-01',
    orderNumber: 'FD-20261122-8821',
    restaurantId: 'res-feedo-central',
    userId: 'usr-cust-01',
    orderStatus: OrderStatus.PREPARING,
    paymentStatus: PaymentStatus.COMPLETED,
    subtotalPaise: 119900,
    finalTotalPaise: 129900,
    createdAt: new Date(),
    updatedAt: new Date(),
    customer: {
      name: 'Priya Sharma',
      phone: '+91 98765 43210',
      address: 'Villa 14, Koramangala 4th Block',
    },
    restaurant: {
      id: 'res-feedo-central',
      name: 'The Gold Crust Pizza',
      logoUrl: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=300',
      address: '42 MG Road, Indiranagar',
      phone: '+91 98765 43210',
    },
    items: [
      { id: 'item-1', name: 'Truffle Burrata Artisanal Pizza', quantity: 2, unitPricePaise: 54900, pricePaise: 54900 },
      { id: 'item-2', name: 'Artisan Garlic Knots', quantity: 1, unitPricePaise: 10100, pricePaise: 10100 },
    ],
    deliveryAssignment: null,
  },
  {
    id: 'ord-rest-02',
    orderNumber: 'FD-20261122-9410',
    restaurantId: 'res-feedo-central',
    userId: 'usr-cust-02',
    orderStatus: OrderStatus.CONFIRMED,
    paymentStatus: PaymentStatus.COMPLETED,
    subtotalPaise: 75000,
    finalTotalPaise: 82000,
    createdAt: new Date(),
    updatedAt: new Date(),
    customer: {
      name: 'Rohan Mehra',
      phone: '+91 98765 43211',
      address: 'Apt 402, Whitefield Main Road',
    },
    restaurant: {
      id: 'res-feedo-central',
      name: 'Royal Biryani Palace',
      logoUrl: 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=300',
      address: '100 Feet Road, Indiranagar',
      phone: '+91 98765 43211',
    },
    items: [
      { id: 'item-3', name: 'Hyderabadi Dum Gosht Biryani', quantity: 1, unitPricePaise: 55000, pricePaise: 55000 },
      { id: 'item-4', name: 'Gulab Jamun with Rabri', quantity: 2, unitPricePaise: 10000, pricePaise: 10000 },
    ],
    deliveryAssignment: null,
  },
];
