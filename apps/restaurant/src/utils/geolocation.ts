import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';

export async function getCurrentDeviceGpsLocation(): Promise<{
  latitude: number;
  longitude: number;
  accuracy: number;
  source: 'gps' | 'ip';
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

  const getBackendFallback = async () => {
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
            source: 'ip' as const,
          };
        }
      }
    } catch {}
    return null;
  };

  const tryIpFallback = async () => {
    try {
      const r = await fetch('https://ipwho.is/');
      if (r.ok) {
        const j = await r.json();
        if (j?.success && typeof j.latitude === 'number' && typeof j.longitude === 'number') {
          return {
            latitude: Number(j.latitude.toFixed(6)),
            longitude: Number(j.longitude.toFixed(6)),
            accuracy: 5000,
            source: 'ip' as const,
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
            source: 'ip' as const,
          };
        }
      }
    } catch {}
    const backendFallback = await getBackendFallback();
    if (backendFallback) return backendFallback;
    throw new Error('Unable to detect location');
  };

  const isInsecureLan =
    typeof window !== 'undefined' &&
    window.isSecureContext === false &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1';

  if (typeof window === 'undefined' || !('geolocation' in navigator) || isInsecureLan) {
    return tryIpFallback();
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (pos: GeolocationPosition) => {
      if (settled) return;
      settled = true;
      resolve({
        latitude: Number(pos.coords.latitude.toFixed(6)),
        longitude: Number(pos.coords.longitude.toFixed(6)),
        accuracy: pos.coords.accuracy,
        source: 'gps',
      });
    };

    navigator.geolocation.getCurrentPosition(
      finish,
      () => {
        navigator.geolocation.getCurrentPosition(
          finish,
          () => {
            if (settled) return;
            settled = true;
            tryIpFallback().then(resolve).catch(reject);
          },
          { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
        );
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 15000 }
    );
  });
}
