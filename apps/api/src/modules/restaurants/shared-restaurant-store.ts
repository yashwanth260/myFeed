export interface SharedRestaurantDocument {
  id: string;
  name: string;
  category?: string;
  fileName?: string;
  status: string;
  uploadedAt?: string;
  fileSize?: string;
  previewUrl?: string;
  mimeType?: string;
  files?: Array<{ name?: string; url?: string; mimeType?: string; size?: string; label?: string }>;
}

export interface SharedRestaurant {
  id: string;
  name: string;
  slug: string;
  description?: string;
  restaurantType?: string;
  address: string;
  city: string;
  state?: string;
  pincode?: string;
  landmark?: string;
  phone: string;
  ownerName?: string;
  ownerPhone?: string;
  ownerEmail?: string;
  altPhone?: string;
  fssaiNumber?: string;
  panNumber?: string;
  aadhaarNumber?: string;
  gstNumber?: string;
  bankAccount?: string;
  bankName?: string;
  ifscCode?: string;
  documents?: SharedRestaurantDocument[];
  lastLoginAt?: Date;
  rating: number;
  ratingCount: number;
  isApproved: boolean;
  isActive: boolean;
  isOpen: boolean;
  minOrderAmountPaise: number;
  baseDeliveryFeePaise: number;
  estimatedPrepTimeMinutes: number;
  cuisineTypes: string[];
  createdAt: Date;
  menuItems?: any[];
  _count: { menuItems: number; orders: number };
}

import { loadLocalDb } from '../admin/local-db';

export const sharedRestaurants: SharedRestaurant[] = loadLocalDb().restaurants;
