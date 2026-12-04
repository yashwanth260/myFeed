import { Restaurant } from '../types';

export const MAX_RESTAURANT_RADIUS_KM = 6.0;

/**
 * Calculates the great-circle distance between two points on the Earth's surface
 * using the Haversine formula. Returns distance in Kilometers (KM).
 */
export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  if (lat1 === lat2 && lon1 === lon2) return 0;

  const R = 6371; // Earth's mean radius in Kilometers
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const rLat1 = toRad(lat1);
  const rLat2 = toRad(lat2);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(rLat1) * Math.cos(rLat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Formats a distance in KM into a user-friendly string (e.g., "1.8 km" or "850 m").
 */
export function formatDistance(km: number): string {
  if (km < 1) {
    return `${Math.round(km * 1000)} m`;
  }
  return `${km.toFixed(1)} km`;
}

/**
 * Filters restaurants to strictly those located within the specified maximum radius (default 20 KM),
 * calculates accurate distances from the customer's coordinates, and completely excludes distant restaurants.
 */
export function filterRestaurantsWithinRadius(
  restaurants: Restaurant[],
  userLat: number,
  userLon: number,
  maxRadiusKm: number = MAX_RESTAURANT_RADIUS_KM
): Restaurant[] {
  return restaurants
    .map((restaurant) => {
      // Default to baseline Indiranagar coordinates if restaurant coordinates are omitted
      const restLat = restaurant.latitude ?? 12.9716;
      const restLon = restaurant.longitude ?? 77.5946;

      const distanceKm = calculateDistanceKm(userLat, userLon, restLat, restLon);

      return {
        ...restaurant,
        distanceKm,
        distance: formatDistance(distanceKm)
      };
    })
    .filter((restaurant) => {
      // 1. Strict 0 to 20 KM radius check - completely exclude restaurants beyond 20 KM
      if (restaurant.distanceKm > maxRadiusKm) {
        return false;
      }

      // 2. Preserve existing restaurant availability and online/offline status
      if (restaurant.isOpen === false) {
        return false;
      }

      return true;
    })
    .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
}
