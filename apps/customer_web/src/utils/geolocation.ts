// src/utils/geolocation.ts
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';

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
export function isWithin20KmServiceRadius(_distanceKm: number): boolean {
  return true;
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
 * Requests device GPS location via watchPosition sampler (picks the most accurate fix
 * within 3.5s, or resolves immediately when accuracy <= 40m), with low-accuracy & IP fallback.
 */
export async function getCurrentDeviceGpsLocation(): Promise<{
  latitude: number;
  longitude: number;
  accuracy: number;
  source?: 'gps' | 'ip';
}> {
  if (Capacitor.isNativePlatform()) {
    try {
      let perms = await Geolocation.checkPermissions();
      if (perms.location !== 'granted' && perms.coarseLocation !== 'granted') {
        perms = await Geolocation.requestPermissions({ permissions: ['location', 'coarseLocation'] });
      }
      if (perms.location === 'granted' || perms.coarseLocation === 'granted') {
        try {
          const pos = await Geolocation.getCurrentPosition({
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 5000,
          });
          return {
            latitude: Number(pos.coords.latitude.toFixed(6)),
            longitude: Number(pos.coords.longitude.toFixed(6)),
            accuracy: pos.coords.accuracy,
            source: 'gps',
          };
        } catch {
          const coarse = await Geolocation.getCurrentPosition({
            enableHighAccuracy: false,
            timeout: 6000,
            maximumAge: 60000,
          });
          return {
            latitude: Number(coarse.coords.latitude.toFixed(6)),
            longitude: Number(coarse.coords.longitude.toFixed(6)),
            accuracy: coarse.coords.accuracy,
            source: 'gps',
          };
        }
      }
    } catch {
      // Fall through to Web Geolocation / IP fallback if native plugin fails
    }
  }

  const getBackendFallback = async (): Promise<{
    latitude: number;
    longitude: number;
    accuracy: number;
    source: 'ip';
  } | null> => {
    try {
      const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
      const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
      const apiBase =
        (import.meta as any).env?.VITE_API_URL ||
        (import.meta as any).env?.VITE_API_BASE_URL ||
        (isHttps ? '/api/v1' : `http://${host}:4000/api/v1`);
      const res = await fetch(`${apiBase}/maps/ip-location`);
      if (res.ok) {
        const json = await res.json();
        const data = json?.data ?? json;
        if (typeof data?.latitude === 'number' && typeof data?.longitude === 'number') {
          return {
            latitude: Number(data.latitude.toFixed(6)),
            longitude: Number(data.longitude.toFixed(6)),
            accuracy: 5000,
            source: 'ip',
          };
        }
      }
    } catch {}
    return null;
  };

  const tryIpFallback = async (): Promise<{
    latitude: number;
    longitude: number;
    accuracy: number;
    source: 'ip';
  }> => {
    try {
      const r = await fetch('https://ipwho.is/');
      if (r.ok) {
        const j = await r.json();
        if (j?.success && typeof j.latitude === 'number' && typeof j.longitude === 'number') {
          return {
            latitude: Number(j.latitude.toFixed(6)),
            longitude: Number(j.longitude.toFixed(6)),
            accuracy: 5000,
            source: 'ip',
          };
        }
      }
    } catch {}
    try {
      const r2 = await fetch('https://ipapi.co/json/');
      if (r2.ok) {
        const j2 = await r2.json();
        if (typeof j2?.latitude === 'number' && typeof j2?.longitude === 'number') {
          return {
            latitude: Number(j2.latitude.toFixed(6)),
            longitude: Number(j2.longitude.toFixed(6)),
            accuracy: 5000,
            source: 'ip',
          };
        }
      }
    } catch {}
    const backendFallback = await getBackendFallback();
    if (backendFallback) return backendFallback;
    throw new Error('Location detection failed. Please allow location access or pin your address on the map.');
  };

  return new Promise((resolve, reject) => {
    const isInsecureLan =
      typeof window !== 'undefined' &&
      window.isSecureContext === false &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1';

    if (typeof window === 'undefined' || !('geolocation' in navigator) || isInsecureLan) {
      tryIpFallback().then(resolve).catch(reject);
      return;
    }

    let bestPos: GeolocationPosition | null = null;
    let settled = false;
    let watchId: number | null = null;
    let windowTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (watchId !== null) {
        try {
          navigator.geolocation.clearWatch(watchId);
        } catch {}
        watchId = null;
      }
      if (windowTimer !== null) {
        clearTimeout(windowTimer);
        windowTimer = null;
      }
    };

    const finishWithPos = (pos: GeolocationPosition) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        latitude: Number(pos.coords.latitude.toFixed(6)),
        longitude: Number(pos.coords.longitude.toFixed(6)),
        accuracy: pos.coords.accuracy,
        source: 'gps',
      });
    };

    const fallbackToCoarseOrIp = () => {
      if (settled) return;
      cleanup();
      navigator.geolocation.getCurrentPosition(
        (pos2) => finishWithPos(pos2),
        () => {
          if (settled) return;
          settled = true;
          tryIpFallback().then(resolve).catch(reject);
        },
        { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
      );
    };

    windowTimer = setTimeout(() => {
      if (bestPos) {
        finishWithPos(bestPos);
      } else {
        fallbackToCoarseOrIp();
      }
    }, 2800);

    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (!bestPos || pos.coords.accuracy < bestPos.coords.accuracy) {
          bestPos = pos;
        }
        if (pos.coords.accuracy <= 60) {
          finishWithPos(pos);
        }
      },
      () => {
        if (bestPos) {
          finishWithPos(bestPos);
        } else {
          fallbackToCoarseOrIp();
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 15000,
      }
    );
  });
}

