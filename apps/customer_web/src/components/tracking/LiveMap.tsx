import React, { useEffect, useRef, useState } from 'react';
import { Map as MapLibreMap, Marker, NavigationControl, LngLatBounds, GeoJSONSource, StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { OrderTimelineStage } from '../../types';
import { MapPin, Compass, LocateFixed, Phone, MessageSquare, Star } from 'lucide-react';

interface LiveMapProps {
  currentStage: OrderTimelineStage;
  orderId?: string;
  restaurantName?: string;
  customerAddress?: string;
  partnerName?: string;
  partnerPhone?: string;
  partnerRating?: number;
  restaurantLat?: number;
  restaurantLng?: number;
  customerLat?: number;
  customerLng?: number;
  liveRiderLat?: number;
  liveRiderLng?: number;
  liveRiderHeading?: number;
  onCallPartner?: () => void;
  onChatPartner?: () => void;
}

interface OsrmRouteResult {
  coords: [number, number][]; // [lng, lat]
  distanceKm?: number;
  durationMin?: number;
}

const SERVICE_BOUNDS: [[number, number], [number, number]] = [
  [77.58, 13.15],
  [77.88, 13.55],
];

const DARK_STREET_MAP_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    'osm-street': {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 19,
    },
  },
  layers: [
    {
      id: 'osm-street-layer',
      type: 'raster',
      source: 'osm-street',
      minzoom: 0,
      maxzoom: 22,
    },
  ],
};

const osrmRouteCache = new Map<string, OsrmRouteResult>();

const getMapsApiBase = () => {
  if (typeof window !== 'undefined' && window.location?.protocol === 'https:') {
    return `${window.location.origin}/api/v1/maps`;
  }
  if (typeof window !== 'undefined' && window.location?.hostname) {
    return `http://${window.location.hostname}:4000/api/v1/maps`;
  }
  return 'http://localhost:4000/api/v1/maps';
};

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function minDistanceToRouteKm(lat: number, lng: number, coords: [number, number][]): number {
  let best = Infinity;
  for (let i = 0; i < coords.length; i += Math.max(1, Math.floor(coords.length / 40))) {
    const d = haversineKm(lat, lng, coords[i][1], coords[i][0]);
    if (d < best) best = d;
  }
  return best;
}

function computeBearingDeg(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLng = toRad(lng2 - lng1);
  const y = Math.sin(dLng) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

async function fetchOsrmRoute(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): Promise<OsrmRouteResult> {
  const key = `${lat1.toFixed(4)},${lng1.toFixed(4)}->${lat2.toFixed(4)},${lng2.toFixed(4)}`;
  const cached = osrmRouteCache.get(key);
  if (cached) return cached;

  try {
    const apiRes = await fetch(
      `${getMapsApiBase()}/route?fromLat=${lat1}&fromLng=${lng1}&toLat=${lat2}&toLng=${lng2}`,
    );
    if (apiRes.ok) {
      const json = await apiRes.json();
      const payload = json?.data ?? json;
      if (Array.isArray(payload?.coords) && payload.coords.length > 1) {
        const result: OsrmRouteResult = {
          coords: payload.coords,
          distanceKm: payload.distanceKm,
          durationMin: payload.etaMin ?? payload.rawDurationMin,
        };
        if (osrmRouteCache.size > 100) osrmRouteCache.clear();
        osrmRouteCache.set(key, result);
        return result;
      }
    }
  } catch {}

  try {
    const res = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${lng1},${lat1};${lng2},${lat2}?overview=full&geometries=geojson`,
    );
    if (res.ok) {
      const json = await res.json();
      const route = json?.routes?.[0];
      const rawCoords = route?.geometry?.coordinates;
      if (Array.isArray(rawCoords) && rawCoords.length > 1) {
        const result: OsrmRouteResult = {
          coords: rawCoords.map((c: [number, number]) => [c[0], c[1]]),
          distanceKm: typeof route.distance === 'number' ? Number((route.distance / 1000).toFixed(1)) : undefined,
          durationMin: typeof route.duration === 'number' ? Math.max(1, Math.round(route.duration / 60)) : undefined,
        };
        if (osrmRouteCache.size > 100) osrmRouteCache.clear();
        osrmRouteCache.set(key, result);
        return result;
      }
    }
  } catch {}

  return { coords: [[lng1, lat1], [lng2, lat2]] };
}

export const LiveMap: React.FC<LiveMapProps> = ({
  currentStage,
  orderId,
  restaurantName = 'Store / Kitchen',
  customerAddress = 'Devanahalli, Karnataka',
  partnerName = 'Delivery Partner',
  partnerPhone,
  partnerRating = 4.9,
  restaurantLat = 13.4355,
  restaurantLng = 77.7270,
  customerLat = 13.2473,
  customerLng = 77.7126,
  liveRiderLat,
  liveRiderLng,
  liveRiderHeading,
  onCallPartner,
  onChatPartner,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const storeMarkerRef = useRef<Marker | null>(null);
  const custMarkerRef = useRef<Marker | null>(null);
  const riderMarkerRef = useRef<Marker | null>(null);
  const riderPosRef = useRef<[number, number] | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const hasFittedRef = useRef(false);
  const userInteractingRef = useRef(false);

  const safeRestLat = restaurantLat || 13.4355;
  const safeRestLng = restaurantLng || 77.7270;
  const safeCustLat = customerLat || 13.2473;
  const safeCustLng = customerLng || 77.7126;

  const destLat = Math.abs(safeCustLat - safeRestLat) < 0.0005 ? safeRestLat - 0.008 : safeCustLat;
  const destLng = Math.abs(safeCustLng - safeRestLng) < 0.0005 ? safeRestLng - 0.012 : safeCustLng;

  const [routeData, setRouteData] = useState<OsrmRouteResult>({
    coords: [[safeRestLng, safeRestLat], [destLng, destLat]],
  });

  const getStageProgress = (): number => {
    switch (currentStage) {
      case 'ORDER_PLACED':
      case 'RESTAURANT_ACCEPTED':
      case 'PREPARING':
      case 'READY_FOR_PICKUP':
        return 0;
      case 'DELIVERY_PARTNER_ASSIGNED':
        return 0.15;
      case 'PICKED_UP':
        return 0.35;
      case 'ON_THE_WAY':
        return 0.72;
      case 'DELIVERED':
        return 1.0;
      default:
        return 0.5;
    }
  };

  const progress = getStageProgress();
  const hasLiveGps = typeof liveRiderLat === 'number' && typeof liveRiderLng === 'number';

  // Fetch road route from rider (when picked up with live GPS) or restaurant to customer
  useEffect(() => {
    let cancelled = false;
    const originLat = hasLiveGps ? (liveRiderLat as number) : safeRestLat;
    const originLng = hasLiveGps ? (liveRiderLng as number) : safeRestLng;
    fetchOsrmRoute(originLat, originLng, destLat, destLng).then((res) => {
      if (!cancelled) setRouteData(res);
    });
    return () => {
      cancelled = true;
    };
  }, [safeRestLat, safeRestLng, destLat, destLng, hasLiveGps]);

  // Route deviation detection when live GPS moves >150m off current route
  useEffect(() => {
    if (!hasLiveGps || routeData.coords.length < 2) return;
    const offKm = minDistanceToRouteKm(liveRiderLat as number, liveRiderLng as number, routeData.coords);
    if (offKm > 0.15) {
      fetchOsrmRoute(liveRiderLat as number, liveRiderLng as number, destLat, destLng).then((res) => {
        setRouteData(res);
      });
    }
  }, [liveRiderLat, liveRiderLng, hasLiveGps, destLat, destLng]);

  const routePts =
    routeData.coords.length > 1
      ? routeData.coords
      : ([[safeRestLng, safeRestLat], [destLng, destLat]] as [number, number][]);
  const routePtsRef = useRef<[number, number][]>(routePts);
  routePtsRef.current = routePts;
  const lastFittedKeyRef = useRef<string>('');
  const interpIdx = Math.min(routePts.length - 1, Math.max(0, Math.floor((routePts.length - 1) * progress)));
  const targetRiderLng = hasLiveGps ? (liveRiderLng as number) : routePts[interpIdx][0];
  const targetRiderLat = hasLiveGps ? (liveRiderLat as number) : routePts[interpIdx][1];

  const syncRouteLayer = (map: MapLibreMap) => {
    if (!map.isStyleLoaded()) return;
    const data: GeoJSON.Feature<GeoJSON.LineString> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'LineString', coordinates: routePtsRef.current },
    };
    const existing = map.getSource('feedo-route') as GeoJSONSource | undefined;
    if (existing) {
      existing.setData(data);
      return;
    }
    map.addSource('feedo-route', { type: 'geojson', data });
    map.addLayer({
      id: 'feedo-route-glow',
      type: 'line',
      source: 'feedo-route',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#22C55E', 'line-width': 13, 'line-opacity': 0.25, 'line-blur': 4 },
    });
    map.addLayer({
      id: 'feedo-route-outline',
      type: 'line',
      source: 'feedo-route',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#15803D', 'line-width': 8, 'line-opacity': 0.95 },
    });
    map.addLayer({
      id: 'feedo-route-line',
      type: 'line',
      source: 'feedo-route',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#4ADE80', 'line-width': 4.5, 'line-opacity': 1 },
    });
  };

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = new MapLibreMap({
      container: mapContainerRef.current,
      style: DARK_STREET_MAP_STYLE,
      center: [targetRiderLng, targetRiderLat],
      zoom: 12.5,
      minZoom: 3,
      attributionControl: false,
    });

    map.addControl(new NavigationControl({ showCompass: true, visualizePitch: true }), 'top-left');
    map.on('dragstart', () => { userInteractingRef.current = true; });

    const onReady = () => {
      syncRouteLayer(map);
      if (!userInteractingRef.current) {
        const bounds = new LngLatBounds([safeRestLng, safeRestLat], [destLng, destLat]);
        for (const pt of routePtsRef.current) bounds.extend(pt);
        map.fitBounds(bounds, { padding: 55, maxZoom: 15, duration: 500 });
      }
    };

    map.on('style.load', onReady);
    map.on('load', onReady);

    const ro = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => map.resize())
      : null;
    ro?.observe(mapContainerRef.current);

    mapRef.current = map;

    return () => {
      ro?.disconnect();
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      storeMarkerRef.current?.remove();
      custMarkerRef.current?.remove();
      riderMarkerRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    syncRouteLayer(map);

    if (!storeMarkerRef.current) {
      const el = document.createElement('div');
      el.innerHTML = `<div style="display:inline-flex;align-items:center;gap:6px;background:#0F172A;border:2px solid #22C55E;color:#F8FAFC;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:800;white-space:nowrap;box-shadow:0 0 14px rgba(34,197,94,0.45);"><span style="font-size:12px;">🍽️</span>${restaurantName.slice(0, 18)}</div>`;
      storeMarkerRef.current = new Marker({ element: el, anchor: 'bottom' })
        .setLngLat([safeRestLng, safeRestLat])
        .addTo(map);
    } else {
      storeMarkerRef.current.setLngLat([safeRestLng, safeRestLat]);
    }

    if (!custMarkerRef.current) {
      const el = document.createElement('div');
      el.innerHTML = `<div style="display:inline-flex;align-items:center;gap:6px;background:#0F172A;border:2px solid #4ADE80;color:#F8FAFC;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:800;white-space:nowrap;box-shadow:0 0 18px rgba(74,222,128,0.6);"><span style="font-size:12px;">🏠</span>Delivery</div>`;
      custMarkerRef.current = new Marker({ element: el, anchor: 'bottom' })
        .setLngLat([destLng, destLat])
        .addTo(map);
    } else {
      custMarkerRef.current.setLngLat([destLng, destLat]);
    }

    const showRider = (progress > 0 && progress < 1) || hasLiveGps;
    if (showRider) {
      if (!riderMarkerRef.current) {
        const el = document.createElement('div');
        el.innerHTML = `<div style="position:relative;display:flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:999px;background:#0A0A0D;border:2.5px solid #4ADE80;box-shadow:0 0 18px rgba(74,222,128,0.75);overflow:hidden;padding:2px;"><img src="/images/feedo-logo.png" alt="Feedo Rider" style="width:100%;height:100%;object-fit:cover;border-radius:999px;" /></div>`;
        riderPosRef.current = [targetRiderLng, targetRiderLat];
        riderMarkerRef.current = new Marker({ element: el, anchor: 'center' })
          .setLngLat([targetRiderLng, targetRiderLat])
          .addTo(map);
      } else {
        const [startLng, startLat] = riderPosRef.current || [targetRiderLng, targetRiderLat];
        const bearing =
          typeof liveRiderHeading === 'number'
            ? liveRiderHeading
            : Math.abs(targetRiderLat - startLat) > 0.00001 || Math.abs(targetRiderLng - startLng) > 0.00001
              ? computeBearingDeg(startLat, startLng, targetRiderLat, targetRiderLng)
              : 0;
        const markerEl = riderMarkerRef.current.getElement();
        if (markerEl && bearing) {
          markerEl.style.transformOrigin = 'center center';
        }
        const durationMs = 900;
        const startTime = performance.now();
        if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);

        const step = (now: number) => {
          const t = Math.min(1, (now - startTime) / durationMs);
          const eased = 1 - Math.pow(1 - t, 3);
          const curLng = startLng + (targetRiderLng - startLng) * eased;
          const curLat = startLat + (targetRiderLat - startLat) * eased;
          riderPosRef.current = [curLng, curLat];
          riderMarkerRef.current?.setLngLat([curLng, curLat]);
          if (t < 1) {
            animFrameRef.current = requestAnimationFrame(step);
          }
        };
        animFrameRef.current = requestAnimationFrame(step);
      }
    }

    const fitKey = `${safeRestLat},${safeRestLng}->${destLat},${destLng}:${routePts.length}`;
    if (!userInteractingRef.current && (!hasFittedRef.current || lastFittedKeyRef.current !== fitKey)) {
      const bounds = new LngLatBounds([safeRestLng, safeRestLat], [destLng, destLat]);
      for (const pt of routePts) bounds.extend(pt);
      bounds.extend([targetRiderLng, targetRiderLat]);
      map.fitBounds(bounds, { padding: 55, maxZoom: 15, duration: 600 });
      hasFittedRef.current = true;
      lastFittedKeyRef.current = fitKey;
    }
  }, [safeRestLat, safeRestLng, destLat, destLng, targetRiderLat, targetRiderLng, progress, restaurantName, routePts, hasLiveGps, liveRiderHeading]);

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map) return;
    userInteractingRef.current = false;
    const bounds = new LngLatBounds([safeRestLng, safeRestLat], [destLng, destLat]);
    for (const pt of routePts) bounds.extend(pt);
    bounds.extend([targetRiderLng, targetRiderLat]);
    map.fitBounds(bounds, { padding: 55, maxZoom: 15, duration: 700 });
  };

  const stageStep =
    currentStage === 'DELIVERED' || currentStage === 'ON_THE_WAY' || currentStage === 'PICKED_UP'
      ? 2
      : currentStage === 'DELIVERY_PARTNER_ASSIGNED' || currentStage === 'READY_FOR_PICKUP'
        ? 1
        : 0;

  return (
    <div className="space-y-3">
      {/* Dark Charcoal Map Viewport */}
      <div className="relative w-full h-72 sm:h-80 rounded-3xl overflow-hidden bg-[#0B0E14] border border-emerald-500/25 shadow-2xl">
        <style>{`.freedom-dark-map .maplibregl-canvas { filter: invert(93%) hue-rotate(180deg) brightness(0.9) contrast(1.15) saturate(0.75); }`}</style>
        <div ref={mapContainerRef} className="freedom-dark-map w-full h-full z-0" />

        {/* Top ETA & Live Status Pill */}
        <div className="absolute top-3 left-14 z-10 flex items-center gap-2 bg-[#0F172A]/95 backdrop-blur-md border border-emerald-500/40 px-3.5 py-1.5 rounded-full text-[11px] font-bold text-slate-100 shadow-lg">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_8px_#4ADE80]" />
          <span>
            {currentStage === 'DELIVERED'
              ? 'Delivered'
              : hasLiveGps
                ? `${partnerName} • Live GPS`
                : currentStage === 'ON_THE_WAY'
                  ? `${partnerName} on the way`
                  : currentStage === 'PICKED_UP'
                    ? 'Picked Up • Heading to You'
                    : 'Route Ready'}
          </span>
          {routeData.durationMin && currentStage !== 'DELIVERED' && (
            <span className="text-emerald-400 font-extrabold">
              • {routeData.durationMin} min ({routeData.distanceKm} km)
            </span>
          )}
        </div>

        {/* Recenter Button */}
        <button
          type="button"
          onClick={handleRecenter}
          title="Recenter Map"
          className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-[#0F172A]/95 hover:bg-slate-800 border border-emerald-500/40 shadow-lg flex items-center justify-center text-emerald-400 transition-colors cursor-pointer"
        >
          <LocateFixed className="w-4 h-4" />
        </button>

        {/* Bottom Address Pill */}
        <div className="absolute bottom-3 left-3 right-3 z-10 flex items-center justify-between gap-2 bg-[#0F172A]/95 backdrop-blur-md border border-emerald-500/30 px-3.5 py-2 rounded-2xl text-[11px] text-slate-200 shadow-lg">
          <div className="flex items-center gap-2 min-w-0">
            <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate font-semibold">{customerAddress}</span>
          </div>
          <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-400 shrink-0">
            <Compass className="w-3 h-3" />
            <span>Feedo Live</span>
          </span>
        </div>
      </div>

      {/* Floating Dark Tracking Sheet + Progress Bar */}
      <div className="bg-[#12161F] border border-emerald-500/25 rounded-3xl p-4 shadow-xl space-y-3.5">
        {/* Horizontal Progress Indicator: Restaurant -> Delivery Partner -> Customer */}
        <div className="flex items-center justify-between gap-2 px-1">
          {['Restaurant', 'Delivery Partner', 'Customer'].map((label, idx) => {
            const done = idx < stageStep || currentStage === 'DELIVERED';
            const active = idx === stageStep && currentStage !== 'DELIVERED';
            return (
              <React.Fragment key={label}>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      done
                        ? 'bg-emerald-500'
                        : active
                          ? 'bg-emerald-400 animate-pulse shadow-[0_0_10px_#4ADE80]'
                          : 'bg-slate-600'
                    }`}
                  />
                  <span
                    className={`text-[11px] font-bold ${
                      done ? 'text-emerald-400' : active ? 'text-white' : 'text-slate-500'
                    }`}
                  >
                    {label}
                  </span>
                </div>
                {idx < 2 && (
                  <div className={`flex-1 h-0.5 rounded-full ${idx < stageStep ? 'bg-emerald-500' : 'bg-slate-700'}`} />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Partner Info & Quick Actions */}
        <div className="flex items-center justify-between gap-3 pt-1 border-t border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/images/feedo-logo.png"
              alt={partnerName}
              className="w-10 h-10 rounded-full object-cover border-2 border-emerald-400/70 bg-black shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold text-white truncate">{partnerName}</span>
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-400 bg-emerald-500/15 px-1.5 py-0.5 rounded-full">
                  <Star className="w-2.5 h-2.5 fill-emerald-400" />
                  {partnerRating.toFixed(1)}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {orderId ? `Order #${orderId}` : 'Live Tracking'} •{' '}
                {routeData.durationMin ? `${routeData.durationMin} min (${routeData.distanceKm} km)` : 'Calculating route...'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onChatPartner && (
              <button
                type="button"
                onClick={onChatPartner}
                className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 border border-emerald-500/30 text-emerald-400 flex items-center justify-center cursor-pointer"
                title="Chat with Delivery Partner"
              >
                <MessageSquare className="w-4 h-4" />
              </button>
            )}
            <a
              href={partnerPhone ? `tel:${partnerPhone}` : undefined}
              onClick={onCallPartner}
              className="w-9 h-9 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black flex items-center justify-center cursor-pointer shadow-[0_0_12px_rgba(34,197,94,0.4)]"
              title="Call Delivery Partner"
            >
              <Phone className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
