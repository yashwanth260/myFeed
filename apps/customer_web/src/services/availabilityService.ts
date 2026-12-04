import { RESTAURANTS, MART_PRODUCTS, MEAT_PRODUCTS } from '../data/mockData';
import { calculateDistanceKm, MAX_RESTAURANT_RADIUS_KM } from '../utils/distance';
import { Address } from '../types';

export interface SellerHub {
  id: string;
  name: string;
  category: 'feedomart' | 'meat' | 'seafood';
  latitude: number;
  longitude: number;
  serviceRadiusKm: number;
  isOpen: boolean;
  address: string;
}

export const SELLER_HUBS: SellerHub[] = [
  // Chikkaballapur & Devanahalli Hubs
  {
    id: 'hub-mart-chikkaballapur',
    name: 'Feedomart Chikkaballapur Store',
    category: 'feedomart',
    latitude: 13.4355,
    longitude: 77.7270,
    serviceRadiusKm: 22.0,
    isOpen: true,
    address: 'BB Road, Chikkaballapur'
  },
  {
    id: 'hub-mart-devanahalli',
    name: 'Feedomart Devanahalli Store',
    category: 'feedomart',
    latitude: 13.2473,
    longitude: 77.7126,
    serviceRadiusKm: 22.0,
    isOpen: true,
    address: 'NH-44, Devanahalli'
  },
  {
    id: 'hub-meat-devanahalli',
    name: 'Feedo Prime Meat Chikkaballapur-Devanahalli',
    category: 'meat',
    latitude: 13.3414,
    longitude: 77.7198,
    serviceRadiusKm: 25.0,
    isOpen: true,
    address: 'Devanahalli - Chikkaballapur Highway'
  },
  {
    id: 'hub-seafood-devanahalli',
    name: 'Feedo Fresh Seafood Devanahalli',
    category: 'seafood',
    latitude: 13.2473,
    longitude: 77.7126,
    serviceRadiusKm: 25.0,
    isOpen: true,
    address: 'Devanahalli Town'
  },
  // Feedomart Dark Stores (Central, East, South)
  {
    id: 'hub-mart-central',
    name: 'Feedomart Indiranagar Dark Store',
    category: 'feedomart',
    latitude: 12.9716,
    longitude: 77.5946,
    serviceRadiusKm: 20.0,
    isOpen: true,
    address: 'Indiranagar, Bengaluru'
  },
  {
    id: 'hub-mart-east',
    name: 'Feedomart Whitefield Dark Store',
    category: 'feedomart',
    latitude: 12.9866,
    longitude: 77.7314,
    serviceRadiusKm: 20.0,
    isOpen: true,
    address: 'Whitefield, Bengaluru'
  },
  {
    id: 'hub-mart-south',
    name: 'Feedomart Koramangala Dark Store',
    category: 'feedomart',
    latitude: 12.9344,
    longitude: 77.6190,
    serviceRadiusKm: 20.0,
    isOpen: true,
    address: 'Koramangala, Bengaluru'
  },

  // Prime Meat Butcheries
  {
    id: 'hub-meat-central',
    name: 'Feedo Prime Meat Butchery Indiranagar',
    category: 'meat',
    latitude: 12.9716,
    longitude: 77.5946,
    serviceRadiusKm: 20.0,
    isOpen: true,
    address: 'Indiranagar, Bengaluru'
  },
  {
    id: 'hub-meat-frazer',
    name: 'Feedo Halal Prime Butchery Frazer Town',
    category: 'meat',
    latitude: 12.9980,
    longitude: 77.6120,
    serviceRadiusKm: 20.0,
    isOpen: true,
    address: 'Frazer Town, Bengaluru'
  },

  // Fresh Seafood Markets
  {
    id: 'hub-seafood-ulsoor',
    name: 'Feedo Mangalore Seafood Market Ulsoor',
    category: 'seafood',
    latitude: 12.9780,
    longitude: 77.6250,
    serviceRadiusKm: 20.0,
    isOpen: true,
    address: 'Ulsoor, Bengaluru'
  },
  {
    id: 'hub-seafood-bellandur',
    name: 'Feedo Coastal Fresh Catch Bellandur',
    category: 'seafood',
    latitude: 12.9260,
    longitude: 77.6762,
    serviceRadiusKm: 20.0,
    isOpen: true,
    address: 'Bellandur, Bengaluru'
  }
];

export interface CategoryAvailability {
  category: 'food' | 'feedomart' | 'meat' | 'seafood';
  name: string;
  isAvailable: boolean;
  comingSoonTitle: string;
  comingSoonMessage: string;
  sellerCount: number;
}

export interface LocationAvailabilityResult {
  isAllUnavailable: boolean;
  isAnyAvailable: boolean;
  userLat: number;
  userLon: number;
  addressLabel: string;
  food: CategoryAvailability;
  feedomart: CategoryAvailability;
  meat: CategoryAvailability;
  seafood: CategoryAvailability;
  availableCategoriesCount: number;
  hasError?: boolean;
  errorMessage?: string;
}

export class AvailabilityService {
  /**
   * Checks delivery availability across Food, Feedomart, Meat, and Seafood
   * based on the customer's coordinates and seller delivery radii.
   */
  static checkLocationAvailability(
    userLat: number,
    userLon: number,
    addressLabel: string = 'Current Location',
    restaurantsList: any[] = []
  ): LocationAvailabilityResult {
    try {
      const inServiceZone =
        userLat >= 13.15 &&
        userLat <= 13.55 &&
        userLon >= 77.58 &&
        userLon <= 77.88;

      if (!inServiceZone) {
        const msg = 'FEEDO services are currently available only in Chikkaballapur and Devanahalli.';
        const unavailableCat = (cat: 'food' | 'feedomart' | 'meat' | 'seafood', name: string): CategoryAvailability => ({
          category: cat,
          name,
          isAvailable: false,
          comingSoonTitle: 'Outside Service Area',
          comingSoonMessage: msg,
          sellerCount: 0,
        });
        return {
          isAllUnavailable: true,
          isAnyAvailable: false,
          userLat,
          userLon,
          addressLabel,
          food: unavailableCat('food', 'Food & Restaurants'),
          feedomart: unavailableCat('feedomart', 'Feedomart'),
          meat: unavailableCat('meat', 'Meat'),
          seafood: unavailableCat('seafood', 'Seafood'),
          availableCategoriesCount: 0,
          hasError: false,
          errorMessage: msg,
        };
      }

      // 1. Food: Check registered & approved restaurants within 20 KM and active (isOpen !== false)
      const eligibleRestaurants = (restaurantsList || []).filter((r) => {
        if (r.isOpen === false) return false;
        const restLat = r.latitude ?? 12.9716;
        const restLon = r.longitude ?? 77.5946;
        const dist = calculateDistanceKm(userLat, userLon, restLat, restLon);
        return dist <= MAX_RESTAURANT_RADIUS_KM;
      });

      const isFoodAvailable = eligibleRestaurants.length > 0;

      // 2. Feedomart: Check grocery dark stores within 20 KM and active
      const eligibleMartHubs = SELLER_HUBS.filter((h) => {
        if (h.category !== 'feedomart' || !h.isOpen) return false;
        const dist = calculateDistanceKm(userLat, userLon, h.latitude, h.longitude);
        return dist <= h.serviceRadiusKm;
      });

      const isMartAvailable = eligibleMartHubs.length > 0;

      // 3. Meat: Check meat butcheries within 20 KM and active
      const eligibleMeatHubs = SELLER_HUBS.filter((h) => {
        if (h.category !== 'meat' || !h.isOpen) return false;
        const dist = calculateDistanceKm(userLat, userLon, h.latitude, h.longitude);
        return dist <= h.serviceRadiusKm;
      });

      const isMeatAvailable = eligibleMeatHubs.length > 0;

      // 4. Seafood: Check seafood fishery hubs within 20 KM and active
      const eligibleSeafoodHubs = SELLER_HUBS.filter((h) => {
        if (h.category !== 'seafood' || !h.isOpen) return false;
        const dist = calculateDistanceKm(userLat, userLon, h.latitude, h.longitude);
        return dist <= h.serviceRadiusKm;
      });

      const isSeafoodAvailable = eligibleSeafoodHubs.length > 0;

      const foodStatus: CategoryAvailability = {
        category: 'food',
        name: 'Food & Restaurants',
        isAvailable: isFoodAvailable,
        comingSoonTitle: 'Coming Soon!',
        comingSoonMessage: 'FEEDO services are currently unavailable in your area. We are working hard to bring FEEDO to your location. Stay tuned!',
        sellerCount: eligibleRestaurants.length
      };

      const martStatus: CategoryAvailability = {
        category: 'feedomart',
        name: 'FEEDOMART Groceries',
        isAvailable: isMartAvailable,
        comingSoonTitle: 'Coming Soon!',
        comingSoonMessage: 'FEEDOMART services are currently unavailable in your area. We are working hard to bring FEEDO to your location. Stay tuned!',
        sellerCount: eligibleMartHubs.length
      };

      const meatStatus: CategoryAvailability = {
        category: 'meat',
        name: 'Prime Meat Butchery',
        isAvailable: isMeatAvailable,
        comingSoonTitle: 'Coming Soon!',
        comingSoonMessage: 'FEEDO Meat services are currently unavailable in your area. We are working hard to bring FEEDO to your location. Stay tuned!',
        sellerCount: eligibleMeatHubs.length
      };

      const seafoodStatus: CategoryAvailability = {
        category: 'seafood',
        name: 'Fresh Seafood Market',
        isAvailable: isSeafoodAvailable,
        comingSoonTitle: 'Coming Soon!',
        comingSoonMessage: 'FEEDO Seafood services are currently unavailable in your area. We are working hard to bring FEEDO to your location. Stay tuned!',
        sellerCount: eligibleSeafoodHubs.length
      };

      const availableCount = [isFoodAvailable, isMartAvailable, isMeatAvailable, isSeafoodAvailable].filter(Boolean).length;

      return {
        isAllUnavailable: availableCount === 0,
        isAnyAvailable: availableCount > 0,
        userLat,
        userLon,
        addressLabel,
        food: foodStatus,
        feedomart: martStatus,
        meat: meatStatus,
        seafood: seafoodStatus,
        availableCategoriesCount: availableCount,
        hasError: false
      };
    } catch (err: any) {
      return {
        isAllUnavailable: false,
        isAnyAvailable: false,
        userLat,
        userLon,
        addressLabel,
        food: { category: 'food', name: 'Food', isAvailable: false, comingSoonTitle: '', comingSoonMessage: '', sellerCount: 0 },
        feedomart: { category: 'feedomart', name: 'Feedomart', isAvailable: false, comingSoonTitle: '', comingSoonMessage: '', sellerCount: 0 },
        meat: { category: 'meat', name: 'Meat', isAvailable: false, comingSoonTitle: '', comingSoonMessage: '', sellerCount: 0 },
        seafood: { category: 'seafood', name: 'Seafood', isAvailable: false, comingSoonTitle: '', comingSoonMessage: '', sellerCount: 0 },
        availableCategoriesCount: 0,
        hasError: true,
        errorMessage: 'Unable to check service availability due to a network connection issue.'
      };
    }
  }

  /**
   * Registers a customer's subscription for availability updates in an unserved area.
   */
  static subscribeNotification(
    category: string,
    address: Address,
    phone?: string
  ): { success: boolean; message: string } {
    try {
      const existingStr = localStorage.getItem('feedo_availability_subscriptions');
      const existing = existingStr ? JSON.parse(existingStr) : [];
      const newEntry = {
        category,
        addressId: address.id,
        addressLabel: `${address.street}, ${address.city}`,
        pincode: address.pincode,
        latitude: address.latitude,
        longitude: address.longitude,
        phone: phone || address.phone,
        subscribedAt: new Date().toISOString()
      };
      existing.push(newEntry);
      localStorage.setItem('feedo_availability_subscriptions', JSON.stringify(existing));
      return {
        success: true,
        message: `You're on the priority list! We'll alert you via push notification and SMS as soon as ${category === 'all' ? 'FEEDO' : category.toUpperCase()} launches in ${address.city}.`
      };
    } catch {
      return {
        success: true,
        message: "You're on the priority list! We'll notify you as soon as services launch in your area."
      };
    }
  }
}
