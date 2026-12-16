import { Capacitor, registerPlugin } from '@capacitor/core';
import type { BackgroundGeolocationPlugin, Location } from '@capacitor-community/background-geolocation';
import { io, type Socket } from 'socket.io-client';
import { deliveryApiBridge } from './apiBridge';
import { getCurrentDeviceGpsLocation } from '../utils/geolocation';

const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin>('BackgroundGeolocation');

interface TrackingTarget {
  orderId: string;
  driverId: string;
}

const getWsBaseUrl = (): string => {
  const apiBase =
    (import.meta as any).env?.VITE_API_BASE_URL ||
    (import.meta as any).env?.VITE_API_URL ||
    (typeof window !== 'undefined' && window.location?.protocol === 'https:'
      ? 'https://feedo-core-api.onrender.com/api/v1'
      : `http://${typeof window !== 'undefined' ? window.location?.hostname || 'localhost' : 'localhost'}:4000/api/v1`);
  return apiBase.replace(/\/api\/v1\/?$/, '');
};

let nativeWatcherId: string | null = null;
let webWatchId: number | null = null;
let trackingSocket: Socket | null = null;
let currentTarget: TrackingTarget = { orderId: '', driverId: '' };
let lastEmitAt = 0;

function ensureTrackingSocket(): Socket | null {
  if (typeof window === 'undefined') return null;
  const token = window.localStorage.getItem('feedo_delivery_token');
  if (!token) {
    trackingSocket?.disconnect();
    trackingSocket = null;
    return null;
  }

  if (trackingSocket?.connected) return trackingSocket;
  if (!trackingSocket) {
    const wsBase = getWsBaseUrl();
    trackingSocket = io(`${wsBase}/tracking`, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      autoConnect: true,
    });
    trackingSocket.on('connect', () => {
      if (currentTarget.orderId) {
        trackingSocket?.emit('join_order_tracking', { orderId: currentTarget.orderId });
      }
    });
  }
  return trackingSocket;
}

function emitCoordinates(coords: {
  latitude: number;
  longitude: number;
  bearing?: number | null;
  speed?: number | null;
  timestamp?: number | null;
}) {
  const now = Date.now();
  // Throttle to every 4 seconds (matches Flutter background service & NestJS gateway cadence)
  if (now - lastEmitAt < 4000) return;
  lastEmitAt = now;

  const { orderId, driverId } = currentTarget;
  const heading = typeof coords.bearing === 'number' && !Number.isNaN(coords.bearing) ? coords.bearing : 0;
  const speed = typeof coords.speed === 'number' && !Number.isNaN(coords.speed) ? coords.speed : undefined;
  const isoTimestamp = new Date(coords.timestamp || now).toISOString();

  // 1. Emit real-time update over Socket.IO /tracking when an active order is assigned
  if (orderId) {
    const socket = ensureTrackingSocket();
    if (socket?.connected) {
      socket.emit('rider_location_ping', {
        orderId,
        riderId: driverId || undefined,
        // Fields expected by Feedo NestJS TrackingGateway:
        lat: coords.latitude,
        lng: coords.longitude,
        heading,
        // Standardized coordinates payload:
        latitude: coords.latitude,
        longitude: coords.longitude,
        bearing: heading,
        timestamp: isoTimestamp,
      });
    }
  }

  // 2. Persist via HTTP bridge for backend history & offline resilience
  if (driverId) {
    deliveryApiBridge
      .recordLocation(
        orderId || '',
        {
          lat: coords.latitude,
          lng: coords.longitude,
          heading,
          speed,
        },
        driverId,
      )
      .catch(() => {});
  }
}

export function updateBackgroundTrackingTarget(target: TrackingTarget): void {
  const orderChanged = target.orderId !== currentTarget.orderId;
  currentTarget = { ...target };

  if (orderChanged && target.orderId) {
    const socket = ensureTrackingSocket();
    if (socket?.connected) {
      socket.emit('join_order_tracking', { orderId: target.orderId });
    }
  }
}

export async function startBackgroundTracking(target: TrackingTarget): Promise<void> {
  currentTarget = { ...target };
  lastEmitAt = 0;

  if (target.orderId) {
    ensureTrackingSocket();
  }

  // Immediate initial position ping (with IP/backend fallback)
  getCurrentDeviceGpsLocation()
    .then((loc) => {
      emitCoordinates({
        latitude: loc.latitude,
        longitude: loc.longitude,
        bearing: 0,
        timestamp: Date.now(),
      });
    })
    .catch(() => {});

  // Native Android/iOS path: true foreground-service background geolocation
  if (Capacitor.isNativePlatform()) {
    if (nativeWatcherId) return;
    try {
      nativeWatcherId = await BackgroundGeolocation.addWatcher(
        {
          backgroundTitle: 'Feedo Delivery Active',
          backgroundMessage: 'Sharing live GPS location for your delivery...',
          requestPermissions: true,
          stale: false,
          distanceFilter: 10,
        },
        (location: Location | undefined, error: { code?: string; message?: string } | undefined) => {
          if (error) {
            if (error.code === 'NOT_AUTHORIZED') {
              // User denied location; prompt to open settings on next explicit retry
              return;
            }
            return;
          }
          if (!location) return;
          emitCoordinates({
            latitude: location.latitude,
            longitude: location.longitude,
            bearing: location.bearing,
            speed: location.speed,
            timestamp: location.time,
          });
        },
      );
      return;
    } catch {
      // Fall through to Web Geolocation API if plugin is unavailable
    }
  }

  // Web / Browser fallback
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return;
  if (webWatchId !== null) return;

  webWatchId = navigator.geolocation.watchPosition(
    (pos) => {
      emitCoordinates({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        bearing: pos.coords.heading,
        speed: pos.coords.speed,
        timestamp: pos.timestamp,
      });
    },
    () => {
      getCurrentDeviceGpsLocation()
        .then((loc) => {
          emitCoordinates({
            latitude: loc.latitude,
            longitude: loc.longitude,
            bearing: 0,
            timestamp: Date.now(),
          });
        })
        .catch(() => {});
    },
    { enableHighAccuracy: true, maximumAge: 4000, timeout: 10000 },
  );
}

export async function stopBackgroundTracking(): Promise<void> {
  if (nativeWatcherId) {
    const watcherToRemove = nativeWatcherId;
    nativeWatcherId = null;
    try {
      await BackgroundGeolocation.removeWatcher({ id: watcherToRemove });
    } catch {
      // Ignore cleanup errors on shutdown
    }
  }

  if (webWatchId !== null && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
    navigator.geolocation.clearWatch(webWatchId);
    webWatchId = null;
  }

  trackingSocket?.disconnect();
  trackingSocket = null;
  currentTarget = { orderId: '', driverId: '' };
  lastEmitAt = 0;
}
