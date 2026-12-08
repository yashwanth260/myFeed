import { useEffect, useRef, useState } from 'react';

export interface NearbyVendor {
  id: string;
  name: string;
  displayName?: string;
  businessCategory: string;
  latitude: number;
  longitude: number;
  distance_km: number;
  distanceKm: number;
  effective_radius_km: number;
  custom_radius_km: number | null;
}

export interface MapPinServiceabilityState {
  loading: boolean;
  serviceable: boolean;
  vendors: NearbyVendor[];
  zoneStatus: 'SERVICEABLE' | 'OUTSIDE_MART_ZONE' | 'NOT_SERVICEABLE';
  bannerMessage: string | null;
  foodAvailableCount: number;
  radiusMultiplier: number;
  categoryRadiiKm: {
    FOOD: number;
    MART: number;
    MEAT: number;
    SEAFOOD: number;
  };
}

const getApiBaseUrl = () => {
  if (typeof window === 'undefined') return 'http://localhost:4000/api/v1';
  const isHttps = window.location.protocol === 'https:';
  const host = window.location.hostname || 'localhost';
  return (
    (import.meta as any).env?.VITE_API_URL ||
    (isHttps ? '/api/v1' : `http://${host}:4000/api/v1`)
  );
};

/**
 * Frontend Map-Pin Validation Hook:
 * Fetches serviceable vendors from PostGIS (`GET /api/v1/vendors/nearby`)
 * whenever the customer pans, searches, or drops a pin anywhere on the unrestricted map.
 */
export function useMapPinServiceability(
  lat: number | null | undefined,
  lng: number | null | undefined,
  vertical: 'FOOD' | 'MART' | 'MEAT' | 'SEAFOOD' | 'ALL' = 'ALL',
): MapPinServiceabilityState {
  const [state, setState] = useState<MapPinServiceabilityState>({
    loading: false,
    serviceable: true,
    vendors: [],
    zoneStatus: 'SERVICEABLE',
    bannerMessage: null,
    foodAvailableCount: 0,
    radiusMultiplier: 1.0,
    categoryRadiiKm: { FOOD: 20, MART: 6, MEAT: 6, SEAFOOD: 10 },
  });

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (
      lat === null ||
      lat === undefined ||
      lng === null ||
      lng === undefined ||
      Number.isNaN(Number(lat)) ||
      Number.isNaN(Number(lng))
    ) {
      return;
    }

    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setState((prev) => ({ ...prev, loading: true }));
      try {
        const base = getApiBaseUrl();
        const url = `${base}/vendors/nearby?lat=${encodeURIComponent(
          String(lat),
        )}&lng=${encodeURIComponent(String(lng))}&vertical=${encodeURIComponent(vertical)}`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        const data = json?.data ?? json;

        setState({
          loading: false,
          serviceable: Boolean(data?.serviceable),
          vendors: Array.isArray(data?.vendors) ? data.vendors : [],
          zoneStatus: data?.zoneStatus || (data?.serviceable ? 'SERVICEABLE' : 'NOT_SERVICEABLE'),
          bannerMessage: data?.bannerMessage ?? null,
          foodAvailableCount: Number(data?.foodAvailableCount || 0),
          radiusMultiplier: Number(data?.radiusMultiplier ?? 1.0),
          categoryRadiiKm: data?.categoryRadiiKm || { FOOD: 20, MART: 6, MEAT: 6, SEAFOOD: 10 },
        });
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        setState((prev) => ({ ...prev, loading: false }));
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [lat, lng, vertical]);

  return state;
}
