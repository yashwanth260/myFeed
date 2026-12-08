// Source: Google Maps Platform Code Assist
// Internal Usage Tracking ID: gmp_git_agentskills_v1

import React, { useState, useEffect, useRef } from 'react';
import { Map as MapLibreMap, Marker, NavigationControl, LngLatBounds, GeoJSONSource, StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

const OPENFREEMAP_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    'osm-street': {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 19,
    },
  },
  layers: [{ id: 'osm-street-layer', type: 'raster', source: 'osm-street', minzoom: 0, maxzoom: 22 }],
};
const deliveryOsrmCache = new Map<string, { pts: [number, number][]; distanceKm?: number; etaMin?: number }>();

const getDeliveryMapsApiBase = () => {
  if (typeof window !== 'undefined' && window.location?.hostname) {
    if (window.location.protocol === 'https:') {
      return '/api/v1/maps';
    }
    return `http://${window.location.hostname}:4000/api/v1/maps`;
  }
  return 'http://localhost:4000/api/v1/maps';
};

async function fetchDeliveryOsrmRoute(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): Promise<{ pts: [number, number][]; distanceKm?: number; etaMin?: number }> {
  const key = `${lat1.toFixed(4)},${lng1.toFixed(4)}->${lat2.toFixed(4)},${lng2.toFixed(4)}`;
  const cached = deliveryOsrmCache.get(key);
  if (cached) return cached;

  try {
    const apiRes = await fetch(
      `${getDeliveryMapsApiBase()}/route?fromLat=${lat1}&fromLng=${lng1}&toLat=${lat2}&toLng=${lng2}`,
    );
    if (apiRes.ok) {
      const json = await apiRes.json();
      const payload = json?.data ?? json;
      if (Array.isArray(payload?.coords) && payload.coords.length > 1) {
        const resObj = {
          pts: payload.coords as [number, number][],
          distanceKm: payload.distanceKm,
          etaMin: payload.etaMin ?? payload.rawDurationMin,
        };
        if (deliveryOsrmCache.size > 100) deliveryOsrmCache.clear();
        deliveryOsrmCache.set(key, resObj);
        return resObj;
      }
    }
  } catch { }

  try {
    const res = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${lng1},${lat1};${lng2},${lat2}?overview=full&geometries=geojson`,
    );
    if (res.ok) {
      const json = await res.json();
      const raw = json?.routes?.[0]?.geometry?.coordinates;
      if (Array.isArray(raw) && raw.length > 1) {
        const pts = raw.map((c: [number, number]) => [c[0], c[1]] as [number, number]);
        const resObj = { pts };
        if (deliveryOsrmCache.size > 100) deliveryOsrmCache.clear();
        deliveryOsrmCache.set(key, resObj);
        return resObj;
      }
    }
  } catch { }
  return { pts: [[lng1, lat1], [lng2, lat2]] };
}
import {
  Navigation,
  MapPin,
  Store,
  User,
  Compass,
  Layers,
  ExternalLink,
  RefreshCw,
  Globe,
  Sparkles,
} from 'lucide-react';
import { StoreInfo, CustomerInfo, GPSState } from '../../types';
import {
  loadGoogleMapsScript,
  FEEDO_LUXURY_DARK_MAP_STYLE,
} from '../../services/googleMapsService';

interface SimulatedMapViewProps {
  store: StoreInfo;
  customer?: CustomerInfo;
  currentStep: 'GOING_TO_PICKUP' | 'PICKUP_VERIFICATION' | 'GOING_TO_CUSTOMER' | 'DELIVERY_OTP' | string;
  gpsState?: GPSState;
  onArrivedClick?: () => void;
  heightClass?: string;
}

export const SimulatedMapView: React.FC<SimulatedMapViewProps> = ({
  store,
  customer,
  currentStep,
  gpsState = 'NORMAL',
  heightClass = 'h-72 sm:h-96',
}) => {
  const [mapMode, setMapMode] = useState<'google' | 'svg'>('google');
  const [isGoogleMapsReady, setIsGoogleMapsReady] = useState(false);
  const [mapStyleType, setMapStyleType] = useState<'dark' | 'satellite'>('dark');
  const [isCentered, setIsCentered] = useState(true);
  const [isRefreshingGps, setIsRefreshingGps] = useState(false);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);

  // Rider coordinates (initialized to Bengaluru center or store proximity)
  const [riderCoords, setRiderCoords] = useState<{ lat: number; lng: number }>({
    lat: store.lat ? store.lat - 0.006 : 12.9750,
    lng: store.lng ? store.lng - 0.005 : 77.6350,
  });

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const googleMapRef = useRef<any | null>(null);
  const osmContainerRef = useRef<HTMLDivElement | null>(null);
  const osmMapRef = useRef<MapLibreMap | null>(null);
  const osmStoreMarkerRef = useRef<Marker | null>(null);
  const osmCustMarkerRef = useRef<Marker | null>(null);
  const osmRiderMarkerRef = useRef<Marker | null>(null);
  const osmRiderPosRef = useRef<[number, number] | null>(null);
  const osmAnimRef = useRef<number | null>(null);
  const osmFittedRef = useRef<string>('');
  const [routeMeta, setRouteMeta] = useState<{ distanceKm: string; durationMin: number }>({
    distanceKm: '2.4',
    durationMin: 8,
  });
  const markersRef = useRef<any[]>([]);
  const polylineRef = useRef<any[]>([]);

  // Delivery security & privacy: only reveal customer after pickup verification
  const isHeadingToCustomer =
    currentStep === 'PICKED_UP' ||
    currentStep === 'GOING_TO_CUSTOMER' ||
    currentStep === 'ARRIVED_AT_CUSTOMER' ||
    currentStep === 'DELIVERY_OTP';

  const destinationName = isHeadingToCustomer ? customer?.name || 'Customer Location' : store.name;
  const destinationAddress = isHeadingToCustomer ? customer?.address || 'Customer Delivery Address' : store.address;

  const currentNavInstruction = isHeadingToCustomer
    ? 'In 150m, turn right onto 12th Main Rd toward Customer Gate'
    : 'In 300m, take second exit at roundabout onto 100 Feet Rd';

  // Live Continuous Device GPS Geolocation
  useEffect(() => {
    if (!('geolocation' in navigator)) return;

    let lastTelemetryAt = 0;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setRiderCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        if (pos.coords.accuracy) {
          setGpsAccuracy(Math.round(pos.coords.accuracy));
        }
        const now = Date.now();
        if (now - lastTelemetryAt > 10000) {
          lastTelemetryAt = now;
          const speedKmh = typeof pos.coords.speed === 'number' && pos.coords.speed >= 0
            ? Math.round(pos.coords.speed * 3.6)
            : 22;
          fetch(`${getDeliveryMapsApiBase()}/telemetry`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              speedKmh,
              heading: pos.coords.heading ?? undefined,
            }),
          }).catch(() => { });
        }
      },
      (err) => {
        // Geolocation denied or unavailable; graceful fallback to default delivery fleet coordinates
        console.warn('Live GPS watch notice:', err.message);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 5000,
      }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, []);

  // Load Google Maps API script
  useEffect(() => {
    let isMounted = true;
    loadGoogleMapsScript()
      .then((maps) => {
        if (isMounted && maps) {
          setIsGoogleMapsReady(true);
        }
      })
      .catch(() => {
        if (isMounted) {
          setMapMode('svg');
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Initialize and update free MapLibre GL JS (OpenFreeMap) vector navigation when Google Maps is not configured
  useEffect(() => {
    if (mapMode === 'google' && isGoogleMapsReady) return;
    if (!osmContainerRef.current) return;

    const storeLat = store.lat || 13.4355;
    const storeLng = store.lng || 77.7270;
    const custLat = isHeadingToCustomer && customer ? (customer.lat || 13.2473) : null;
    const custLng = isHeadingToCustomer && customer ? (customer.lng || 77.7126) : null;
    const destLat = custLat ?? storeLat;
    const destLng = custLng ?? storeLng;

    if (!osmMapRef.current) {
      const map = new MapLibreMap({
        container: osmContainerRef.current,
        style: OPENFREEMAP_STYLE,
        center: [riderCoords.lng, riderCoords.lat],
        zoom: 13.5,
        minZoom: 10,
        maxBounds: [[77.58, 13.15], [77.88, 13.55]],
        attributionControl: false,
      });
      map.addControl(new NavigationControl({ showCompass: true, visualizePitch: true }), 'bottom-left');
      const ensureDelvRoute = () => {
        if (!map.isStyleLoaded() || map.getSource('delv-route')) return;
        map.addSource('delv-route', {
          type: 'geojson',
          data: {
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: [[riderCoords.lng, riderCoords.lat], [destLng, destLat]] },
          },
        });
        map.addLayer({
          id: 'delv-route-glow',
          type: 'line',
          source: 'delv-route',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': '#22C55E', 'line-width': 13, 'line-opacity': 0.25, 'line-blur': 4 },
        });
        map.addLayer({
          id: 'delv-route-outline',
          type: 'line',
          source: 'delv-route',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': '#15803D', 'line-width': 8, 'line-opacity': 0.95 },
        });
        map.addLayer({
          id: 'delv-route-line',
          type: 'line',
          source: 'delv-route',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': '#4ADE80', 'line-width': 4.5, 'line-opacity': 1 },
        });
      };
      map.on('style.load', ensureDelvRoute);
      map.on('load', ensureDelvRoute);
      if (typeof ResizeObserver !== 'undefined' && osmContainerRef.current) {
        const ro = new ResizeObserver(() => map.resize());
        ro.observe(osmContainerRef.current);
      }
      osmMapRef.current = map;
    }

    const map = osmMapRef.current;

    let routeCancelled = false;
    fetchDeliveryOsrmRoute(riderCoords.lat, riderCoords.lng, destLat, destLng).then((routeRes) => {
      const pts = routeRes.pts;
      if (routeCancelled || pts.length < 2) return;
      const applyRoute = () => {
        const src = map.getSource('delv-route') as GeoJSONSource | undefined;
        if (src) {
          src.setData({
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: pts },
          });
        } else if (map.isStyleLoaded()) {
          map.addSource('delv-route', {
            type: 'geojson',
            data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: pts } },
          });
          map.addLayer({
            id: 'delv-route-glow',
            type: 'line',
            source: 'delv-route',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#22C55E', 'line-width': 13, 'line-opacity': 0.25, 'line-blur': 4 },
          });
          map.addLayer({
            id: 'delv-route-outline',
            type: 'line',
            source: 'delv-route',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#15803D', 'line-width': 8, 'line-opacity': 0.95 },
          });
          map.addLayer({
            id: 'delv-route-line',
            type: 'line',
            source: 'delv-route',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#4ADE80', 'line-width': 4.5, 'line-opacity': 1 },
          });
        }
      };
      if (map.isStyleLoaded()) applyRoute();
      else map.once('style.load', applyRoute);
      if (typeof routeRes.distanceKm === 'number' && typeof routeRes.etaMin === 'number') {
        setRouteMeta({ distanceKm: routeRes.distanceKm.toFixed(1), durationMin: routeRes.etaMin });
      } else if (pts.length >= 2) {
        let meters = 0;
        for (let i = 1; i < pts.length; i++) {
          const [lng1, lat1] = pts[i - 1];
          const [lng2, lat2] = pts[i];
          const dLat = ((lat2 - lat1) * Math.PI) / 180;
          const dLng = ((lng2 - lng1) * Math.PI) / 180;
          const a =
            Math.sin(dLat / 2) ** 2 +
            Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
          meters += 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        }
        const km = Math.max(0.2, meters / 1000);
        setRouteMeta({
          distanceKm: km.toFixed(1),
          durationMin: Math.max(2, Math.round(km * 3.5)),
        });
      }
    });

    if (!osmStoreMarkerRef.current) {
      const el = document.createElement('div');
      el.innerHTML = `<div style="display:inline-flex;align-items:center;gap:5px;background:#0F172A;border:2px solid #22C55E;color:#F8FAFC;padding:4px 10px;border-radius:999px;font-size:10px;font-weight:800;white-space:nowrap;box-shadow:0 0 14px rgba(34,197,94,0.45);">🍽️ ${store.name.slice(0, 16)}</div>`;
      osmStoreMarkerRef.current = new Marker({ element: el, anchor: 'bottom' })
        .setLngLat([storeLng, storeLat])
        .addTo(map);
    } else {
      osmStoreMarkerRef.current.setLngLat([storeLng, storeLat]);
    }

    if (custLat !== null && custLng !== null) {
      if (!osmCustMarkerRef.current) {
        const el = document.createElement('div');
        el.innerHTML = `<div style="display:inline-flex;align-items:center;gap:5px;background:#0F172A;border:2px solid #4ADE80;color:#F8FAFC;padding:4px 10px;border-radius:999px;font-size:10px;font-weight:800;white-space:nowrap;box-shadow:0 0 18px rgba(74,222,128,0.6);">🏠 Customer</div>`;
        osmCustMarkerRef.current = new Marker({ element: el, anchor: 'bottom' })
          .setLngLat([custLng, custLat])
          .addTo(map);
      } else {
        osmCustMarkerRef.current.setLngLat([custLng, custLat]);
      }
    } else if (osmCustMarkerRef.current) {
      osmCustMarkerRef.current.remove();
      osmCustMarkerRef.current = null;
    }

    if (!osmRiderMarkerRef.current) {
      const el = document.createElement('div');
      el.innerHTML = `<div style="width:38px;height:38px;border-radius:999px;background:#0A0A0D;display:flex;align-items:center;justify-content:center;border:2.5px solid #D4AF37;box-shadow:0 4px 14px rgba(0,0,0,0.45);overflow:hidden;padding:2px;"><img src="/brand/feedo-logo.png" alt="Feedo Rider" style="width:100%;height:100%;object-fit:cover;border-radius:999px;" /></div>`;
      osmRiderPosRef.current = [riderCoords.lng, riderCoords.lat];
      osmRiderMarkerRef.current = new Marker({ element: el, anchor: 'center' })
        .setLngLat([riderCoords.lng, riderCoords.lat])
        .addTo(map);
    } else {
      const [startLng, startLat] = osmRiderPosRef.current || [riderCoords.lng, riderCoords.lat];
      const startTime = performance.now();
      if (osmAnimRef.current) cancelAnimationFrame(osmAnimRef.current);
      const step = (now: number) => {
        const t = Math.min(1, (now - startTime) / 800);
        const eased = 1 - Math.pow(1 - t, 3);
        const curLng = startLng + (riderCoords.lng - startLng) * eased;
        const curLat = startLat + (riderCoords.lat - startLat) * eased;
        osmRiderPosRef.current = [curLng, curLat];
        osmRiderMarkerRef.current?.setLngLat([curLng, curLat]);
        if (t < 1) osmAnimRef.current = requestAnimationFrame(step);
      };
      osmAnimRef.current = requestAnimationFrame(step);
    }

    const fitKey = `${isHeadingToCustomer ? 'C' : 'S'}:${storeLng},${storeLat}:${custLng ?? ''},${custLat ?? ''}`;
    if (osmFittedRef.current !== fitKey) {
      const bounds = new LngLatBounds([riderCoords.lng, riderCoords.lat], [storeLng, storeLat]);
      if (custLat !== null && custLng !== null) bounds.extend([custLng, custLat]);
      map.fitBounds(bounds, { padding: 55, maxZoom: 15, duration: 700 });
      osmFittedRef.current = fitKey;
    }
    return () => {
      routeCancelled = true;
    };
  }, [mapMode, isGoogleMapsReady, riderCoords, store, customer, isHeadingToCustomer]);

  useEffect(() => {
    return () => {
      if (osmAnimRef.current) cancelAnimationFrame(osmAnimRef.current);
      osmStoreMarkerRef.current?.remove();
      osmCustMarkerRef.current?.remove();
      osmRiderMarkerRef.current?.remove();
      osmMapRef.current?.remove();
      osmMapRef.current = null;
    };
  }, []);

  // Initialize and update Google Map instance
  useEffect(() => {
    const google = typeof window !== 'undefined' ? window.google : null;
    if (!isGoogleMapsReady || !mapContainerRef.current || !google?.maps) {
      return;
    }

    const storeLatLng = { lat: store.lat || 12.9784, lng: store.lng || 77.6408 };
    const customerLatLng = isHeadingToCustomer && customer
      ? { lat: customer.lat || 12.9716, lng: customer.lng || 77.6475 }
      : null;

    // Create Map if not created yet
    if (!googleMapRef.current) {
      googleMapRef.current = new google.maps.Map(mapContainerRef.current, {
        center: storeLatLng,
        zoom: 15,
        mapTypeId: mapStyleType === 'satellite' ? google.maps.MapTypeId.HYBRID : google.maps.MapTypeId.ROADMAP,
        styles: mapStyleType === 'dark' ? FEEDO_LUXURY_DARK_MAP_STYLE : undefined,
        disableDefaultUI: true,
        zoomControl: false,
        fullscreenControl: false,
        streetViewControl: false,
        mapTypeControl: false,
        backgroundColor: '#0c0c0e',
      });
    } else {
      googleMapRef.current.setMapTypeId(
        mapStyleType === 'satellite' ? google.maps.MapTypeId.HYBRID : google.maps.MapTypeId.ROADMAP
      );
      googleMapRef.current.setOptions({
        styles: mapStyleType === 'dark' ? FEEDO_LUXURY_DARK_MAP_STYLE : undefined,
      });
      google.maps.event.trigger(googleMapRef.current, 'resize');
    }

    const map = googleMapRef.current;

    // Clear previous markers & polylines
    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current = [];
    polylineRef.current.forEach((p) => p.setMap(null));
    polylineRef.current = [];

    const bounds = new google.maps.LatLngBounds();
    bounds.extend(riderCoords);
    bounds.extend(storeLatLng);
    if (customerLatLng) {
      bounds.extend(customerLatLng);
    }

    // 1. Rider Live Location Marker (Gold Directional Arrow)
    const riderMarker = new google.maps.Marker({
      position: riderCoords,
      map,
      title: 'Your Live Location (Feedo Partner)',
      icon: {
        path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
        scale: 6,
        fillColor: '#F5D76E',
        fillOpacity: 1,
        strokeColor: '#000000',
        strokeWeight: 2,
        rotation: isHeadingToCustomer ? 60 : 35,
      },
      zIndex: 10,
    });
    markersRef.current.push(riderMarker);

    // 2. Store / Restaurant Marker (Pickup Pin)
    const storeMarker = new google.maps.Marker({
      position: storeLatLng,
      map,
      title: `${store.name} (Pickup Restaurant)`,
      icon: {
        path: 'M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z',
        scale: 1.6,
        fillColor: '#E65100',
        fillOpacity: 1,
        strokeColor: '#FFFFFF',
        strokeWeight: 1.5,
        anchor: new google.maps.Point(12, 22),
      },
      zIndex: 8,
    });
    markersRef.current.push(storeMarker);

    // 3. Customer Destination Marker (Revealed only after pickup verification)
    if (customerLatLng && customer) {
      const customerMarker = new google.maps.Marker({
        position: customerLatLng,
        map,
        title: `${customer.name} (Delivery Destination)`,
        icon: {
          path: 'M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z',
          scale: 1.6,
          fillColor: '#10B981',
          fillOpacity: 1,
          strokeColor: '#FFFFFF',
          strokeWeight: 1.5,
          anchor: new google.maps.Point(12, 22),
        },
        zIndex: 9,
      });
      markersRef.current.push(customerMarker);
    }

    // 4. Gold Trajectory Polyline
    const pathCoordinates = customerLatLng
      ? [riderCoords, storeLatLng, customerLatLng]
      : [riderCoords, storeLatLng];

    const routePolyline = new google.maps.Polyline({
      path: pathCoordinates,
      geodesic: true,
      strokeColor: '#D4AF37',
      strokeOpacity: 0.9,
      strokeWeight: 4,
      map,
    });
    polylineRef.current.push(routePolyline);

    // Camera auto-fit
    map.fitBounds(bounds, { top: 70, right: 30, bottom: 40, left: 30 });
  }, [isGoogleMapsReady, mapMode, mapStyleType, store, customer, isHeadingToCustomer, riderCoords]);

  const handleOpenGoogleMaps = () => {
    const query = encodeURIComponent(`${destinationName}, ${destinationAddress}`);
    window.open(`https://www.google.com/maps/search/?api=1&query=${query}`, '_blank');
  };

  const handleRecenter = () => {
    setIsCentered(true);
    const google = typeof window !== 'undefined' ? window.google : null;
    if (googleMapRef.current && google?.maps) {
      const bounds = new google.maps.LatLngBounds();
      bounds.extend(riderCoords);
      bounds.extend({ lat: store.lat || 12.9784, lng: store.lng || 77.6408 });
      if (isHeadingToCustomer && customer) {
        bounds.extend({ lat: customer.lat || 12.9716, lng: customer.lng || 77.6475 });
      }
      googleMapRef.current.fitBounds(bounds, { top: 70, right: 30, bottom: 40, left: 30 });
    }
  };

  const handleRefreshGps = () => {
    setIsRefreshingGps(true);
    const applyPos = (lat: number, lng: number, acc?: number | null) => {
      setRiderCoords({ lat, lng });
      if (acc) setGpsAccuracy(Math.round(acc));
      setIsRefreshingGps(false);
      handleRecenter();
    };
    const tryIp = async () => {
      try {
        const r = await fetch('https://ipwho.is/');
        if (r.ok) {
          const j = await r.json();
          if (j?.success && typeof j.latitude === 'number' && typeof j.longitude === 'number') {
            applyPos(j.latitude, j.longitude, 500);
            return;
          }
        }
      } catch {}
      setIsRefreshingGps(false);
    };

    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => applyPos(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy),
        () => {
          navigator.geolocation.getCurrentPosition(
            (pos2) => applyPos(pos2.coords.latitude, pos2.coords.longitude, pos2.coords.accuracy),
            () => tryIp(),
            { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
          );
        },
        { enableHighAccuracy: true, timeout: 5000, maximumAge: 30000 },
      );
    } else {
      tryIp();
    }
  };

  return (
    <div
      className={`relative w-full ${heightClass} rounded-3xl overflow-hidden border border-[#252525] bg-[#080808] shadow-2xl font-sans`}
    >
      {/* Real Google Map Viewport */}
      <div
        ref={mapContainerRef}
        className="w-full h-full"
        style={{
          display: mapMode === 'google' && isGoogleMapsReady ? 'block' : 'none',
          minHeight: '100%',
        }}
      />

      {/* Dark-Theme Feedo Street Map */}
      {(mapMode === 'svg' || !isGoogleMapsReady) && (
        <>
          <style>{`.freedom-delv-dark .maplibregl-canvas { filter: invert(93%) hue-rotate(180deg) brightness(0.9) contrast(1.15) saturate(0.75); }`}</style>
          <div ref={osmContainerRef} className="freedom-delv-dark w-full h-full z-0" style={{ minHeight: '100%' }} />
        </>
      )}

      {/* Top Floating Turn-by-Turn Navigation Bar in Black & Gold */}
      <div className="absolute top-3 left-3 right-3 bg-[#151515]/95 backdrop-blur-md border border-[#D4AF37]/40 rounded-2xl p-3 flex items-center justify-between shadow-2xl z-10">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#D4AF37] to-[#F5D76E] text-[#080808] flex items-center justify-center font-bold shadow-md shadow-[#D4AF37]/20">
            <Navigation size={18} className="transform rotate-45" />
          </div>
          <div>
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <span>{currentNavInstruction}</span>
            </div>
            <div className="text-[11px] text-[#A1A1A1] truncate max-w-[180px] sm:max-w-sm">
              Target: <span className="text-[#F5D76E] font-bold">{destinationName}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Map View Switcher: Google Map vs SVG Canvas */}
          {isGoogleMapsReady && (
            <button
              onClick={() => setMapMode(mapMode === 'google' ? 'svg' : 'google')}
              className="py-1 px-2 rounded-xl bg-[#1C1C1C] hover:bg-[#252525] border border-[#D4AF37]/40 text-[#F5D76E] text-[10px] font-bold flex items-center gap-1 shadow-md transition-all cursor-pointer"
              title="Toggle Google Maps / SVG View"
            >
              {mapMode === 'google' ? (
                <>
                  <Globe size={11} className="text-emerald-400" />
                  <span className="hidden xs:inline">Google Map</span>
                </>
              ) : (
                <>
                  <Sparkles size={11} className="text-amber-400" />
                  <span className="hidden xs:inline">Luxury Canvas</span>
                </>
              )}
            </button>
          )}

          {/* External Google Maps Button */}
          <button
            onClick={handleOpenGoogleMaps}
            className="py-1.5 px-2.5 rounded-xl bg-[#1C1C1C] hover:bg-[#252525] border border-[#D4AF37]/40 text-[#F5D76E] text-[10px] font-bold flex items-center gap-1 shadow-md transition-all cursor-pointer"
            title="Open in Google Maps App"
          >
            <ExternalLink size={12} />
            <span className="hidden xs:inline">Navigate</span>
          </button>

          <div className="text-right pl-2 border-l border-[#252525]">
            <div className="text-xs font-black text-[#F5D76E]">{routeMeta.distanceKm} km</div>
            <div className="text-[10px] text-[#A1A1A1]">ETA {routeMeta.durationMin} min</div>
          </div>
        </div>
      </div>

      {/* Geofence Status Badge if active */}
      {gpsState === 'ARRIVED' && (
        <div className="absolute top-16 left-1/2 transform -translate-x-1/2 bg-gradient-to-r from-[#D4AF37] to-[#F5D76E] text-[#080808] font-black text-xs px-3.5 py-1.5 rounded-full shadow-2xl border border-white flex items-center gap-1.5 animate-bounce z-10">
          <MapPin size={14} />
          <span>GEOFENCE MATCHED — ARRIVED AT LOCATION</span>
        </div>
      )}

      {/* Map Control Buttons (Bottom Right) */}
      <div className="absolute bottom-3 right-3 flex flex-col gap-2 z-10">
        <button
          onClick={handleRecenter}
          className={`p-2.5 rounded-xl border backdrop-blur-md shadow-lg transition-colors cursor-pointer ${isCentered
              ? 'bg-[#D4AF37] text-[#080808] border-[#F5D76E] font-bold'
              : 'bg-[#151515]/90 text-[#A1A1A1] border-[#252525] hover:text-white'
            }`}
          title="Recenter Map"
        >
          <Compass size={18} />
        </button>
        <button
          onClick={() => setMapStyleType(mapStyleType === 'dark' ? 'satellite' : 'dark')}
          className="p-2.5 rounded-xl bg-[#151515]/90 text-[#A1A1A1] border border-[#252525] hover:text-white backdrop-blur-md shadow-lg cursor-pointer"
          title="Toggle Dark / Satellite Layers"
        >
          <Layers size={18} />
        </button>
      </div>

      {/* GPS Accuracy & Permission Pill (Bottom Left) */}
      <div className="absolute bottom-3 left-14 bg-[#151515]/95 backdrop-blur-md border border-[#252525] rounded-xl px-3 py-1.5 text-[10px] font-semibold text-[#A1A1A1] flex items-center gap-2 z-10 shadow-lg">
        <span className="w-2 h-2 rounded-full bg-[#35B879] animate-pulse" />
        <span>Live GPS {gpsAccuracy ? `(±${gpsAccuracy}m)` : '(±3m)'}</span>
        <button
          onClick={handleRefreshGps}
          className="text-[#F5D76E] hover:text-white flex items-center gap-0.5 ml-1 font-bold cursor-pointer"
          title="Refresh GPS Coordinates"
        >
          <RefreshCw size={10} className={isRefreshingGps ? 'animate-spin' : ''} />
          <span>Sync</span>
        </button>
      </div>
    </div>
  );
};
