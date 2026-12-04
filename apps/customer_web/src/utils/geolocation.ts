// src/utils/geolocation.ts
/**
 * FEEDO 20 KM Geographical Service Availability & Distance Calculation
 * Uses exact Haversine geographical formula using GPS latitude and longitude coordinates.
 */

export const SERVICE_RADIUS_KM = 20.0;

/**
 * Validates coordinate numbers (latitude between -90 and 90, longitude between -180 and 180).
 */
export function isValidCoordinate(lat?: number | null, lng?: number | null): boolean {
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (isNaN(lat) || isNaN(lng)) return false;
  return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

/**
 * Calculates the exact great-circle distance between two GPS coordinates using the Haversine formula.
 * Returns distance in kilometers (km).
 */
export function calculateHaversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  if (!isValidCoordinate(lat1, lon1) || !isValidCoordinate(lat2, lon2)) {
    return Infinity;
  }

  const R = 6371; // Earth's mean radius in km
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Evaluates the strict 20 KM service radius requirement:
 * - Distance <= 20.0 KM = Eligible (including stores located exactly 20 KM away)
 * - Distance > 20.0 KM = Not eligible
 */
export function isWithin20KmServiceRadius(distanceKm: number): boolean {
  return distanceKm <= SERVICE_RADIUS_KM;
}

/**
 * Formats geographical distance for customer display (e.g. "1.8 km", "14.5 km", "20.0 km")
 */
export function formatDistance(distanceKm: number): string {
  if (!isFinite(distanceKm) || distanceKm < 0) return 'Distance unavailable';
  if (distanceKm < 0.5) return `${Math.round(distanceKm * 1000)} m`;
  return `${distanceKm.toFixed(1)} km`;
}

/**
 * Estimates delivery arrival time based on accurate Haversine distance
 */
export function estimateDeliveryTimeMinutes(distanceKm: number): string {
  if (!isFinite(distanceKm) || distanceKm <= 0) return '20-25 mins';
  if (distanceKm <= 3) return '20-25 mins';
  if (distanceKm <= 7) return '25-35 mins';
  if (distanceKm <= 12) return '35-45 mins';
  if (distanceKm <= 20) return '45-55 mins';
  return 'Outside Delivery Zone';
}

/**
 * Requests device GPS location via HTML5 Geolocation API with robust error handling.
 */
export function getCurrentDeviceGpsLocation(): Promise<{
  latitude: number;
  longitude: number;
  accuracy: number;
}> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      reject(new Error('Device geolocation is not supported by your browser or device.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: Number(position.coords.latitude.toFixed(6)),
          longitude: Number(position.coords.longitude.toFixed(6)),
          accuracy: position.coords.accuracy,
        });
      },
      (error) => {
        let msg = 'Failed to detect current location.';
        if (error.code === error.PERMISSION_DENIED) {
          msg = 'Location permission was denied. You can manually enter your delivery address below.';
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          msg = 'Location signal unavailable. Please check your device location settings or enter address manually.';
        } else if (error.code === error.TIMEOUT) {
          msg = 'Location detection request timed out. Please try again.';
        }
        reject(new Error(msg));
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 30000,
      }
    );
  });
}

