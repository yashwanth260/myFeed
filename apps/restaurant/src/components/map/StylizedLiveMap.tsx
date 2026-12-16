import React, { useEffect, useRef } from 'react';
import { Map as MapLibreMap, Marker, NavigationControl, LngLatBounds, GeoJSONSource } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Bike, Navigation, ShieldCheck } from 'lucide-react';
import { DeliveryPartner } from '../../types/order';
import { getJawgDarkMapStyle } from '../../utils/mapStyle';

interface StylizedLiveMapProps {
  rider?: DeliveryPartner;
  status: string;
  customerAddress?: string;
  restaurantAddress?: string;
  restaurantLat?: number;
  restaurantLng?: number;
  customerLat?: number;
  customerLng?: number;
  riderLat?: number;
  riderLng?: number;
}

export const StylizedLiveMap: React.FC<StylizedLiveMapProps> = ({
  rider,
  status,
  customerAddress = 'Bellandur, Bengaluru',
  restaurantAddress = 'Koramangala 4th Block, Bengaluru',
  restaurantLat = 12.9352,
  restaurantLng = 77.6245,
  customerLat = 12.9255,
  customerLng = 77.6762,
  riderLat,
  riderLng,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const riderMarkerRef = useRef<Marker | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const currentRiderPosRef = useRef<[number, number] | null>(null);

  const isHeadingToRestaurant = ['PREPARING', 'READY_FOR_PICKUP', 'RIDER_ASSIGNED'].includes(status);
  const isAtRestaurant = status === 'RIDER_ARRIVED' || status === 'PICKUP_VERIFIED';
  const isOutForDelivery = status === 'PICKED_UP' || status === 'OUT_FOR_DELIVERY';
  const isDelivered = status === 'DELIVERED';

  const targetRiderLat =
    typeof riderLat === 'number'
      ? riderLat
      : isAtRestaurant
        ? restaurantLat
        : isDelivered
          ? customerLat
          : isOutForDelivery
            ? (restaurantLat + customerLat) / 2
            : restaurantLat - 0.004;

  const targetRiderLng =
    typeof riderLng === 'number'
      ? riderLng
      : isAtRestaurant
        ? restaurantLng
        : isDelivered
          ? customerLng
          : isOutForDelivery
            ? (restaurantLng + customerLng) / 2
            : restaurantLng - 0.004;

  let riderStatusText = 'Rider heading to restaurant';
  if (isHeadingToRestaurant) {
    riderStatusText = `${rider?.name || 'Rider'} is ${rider?.distanceKm || 1.2} km away (ETA ${rider?.etaMinutes || 6}m)`;
  } else if (isAtRestaurant) {
    riderStatusText = `${rider?.name || 'Rider'} is waiting at restaurant counter`;
  } else if (isOutForDelivery) {
    riderStatusText = `${rider?.name || 'Rider'} on way to customer (${rider?.distanceKm || 3.2} km)`;
  } else if (isDelivered) {
    riderStatusText = 'Order safely delivered!';
  }

  // Initialize MapLibre GL JS with Jawg Dark vector tiles (sharp at any zoom)
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = new MapLibreMap({
      container: mapContainerRef.current,
      style: getJawgDarkMapStyle(),
      center: [restaurantLng, restaurantLat],
      zoom: 13.5,
      maxZoom: 20,
      minZoom: 5,
      attributionControl: false,
    });

    map.addControl(new NavigationControl({ showCompass: true }), 'top-right');

    // Restaurant Marker (Amber)
    const restEl = document.createElement('div');
    restEl.className =
      'w-8 h-8 rounded-full bg-amber-400 border-2 border-slate-950 shadow-lg flex items-center justify-center text-xs font-black text-slate-950';
    restEl.textContent = 'R';
    new Marker({ element: restEl }).setLngLat([restaurantLng, restaurantLat]).addTo(map);

    // Customer Marker (Emerald)
    const custEl = document.createElement('div');
    custEl.className =
      'w-8 h-8 rounded-full bg-emerald-400 border-2 border-slate-950 shadow-lg flex items-center justify-center text-xs font-black text-slate-950';
    custEl.textContent = 'C';
    new Marker({ element: custEl }).setLngLat([customerLng, customerLat]).addTo(map);

    // Smooth Real-Time Rider Marker (Gold)
    const riderEl = document.createElement('div');
    riderEl.className =
      'w-9 h-9 rounded-full bg-[#D4AF37] border-2 border-white shadow-[0_0_16px_rgba(212,175,55,0.75)] flex items-center justify-center text-sm';
    riderEl.textContent = '🛵';
    currentRiderPosRef.current = [targetRiderLng, targetRiderLat];
    riderMarkerRef.current = new Marker({ element: riderEl })
      .setLngLat([targetRiderLng, targetRiderLat])
      .addTo(map);

    map.on('load', () => {
      const routeGeoJson: GeoJSON.FeatureCollection = {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: [
                [restaurantLng, restaurantLat],
                [customerLng, customerLat],
              ],
            },
          },
        ],
      };

      if (!map.getSource('delivery-route')) {
        map.addSource('delivery-route', { type: 'geojson', data: routeGeoJson });
        map.addLayer({
          id: 'delivery-route-line',
          type: 'line',
          source: 'delivery-route',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#D4AF37',
            'line-width': 3.5,
            'line-dasharray': [2, 1.5],
          },
        });
      }

      const bounds = new LngLatBounds();
      bounds.extend([restaurantLng, restaurantLat]);
      bounds.extend([customerLng, customerLat]);
      bounds.extend([targetRiderLng, targetRiderLat]);
      map.fitBounds(bounds, { padding: 56, maxZoom: 15, duration: 500 });
    });

    mapRef.current = map;

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      riderMarkerRef.current?.remove();
      riderMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Smoothly interpolate rider marker position on every coordinate update
  useEffect(() => {
    const marker = riderMarkerRef.current;
    const startPos = currentRiderPosRef.current;
    if (!marker || !startPos) return;

    const endPos: [number, number] = [targetRiderLng, targetRiderLat];
    if (Math.abs(startPos[0] - endPos[0]) < 1e-6 && Math.abs(startPos[1] - endPos[1]) < 1e-6) {
      return;
    }

    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    const startTime = performance.now();
    const duration = 650;

    const animate = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const lng = startPos[0] + (endPos[0] - startPos[0]) * eased;
      const lat = startPos[1] + (endPos[1] - startPos[1]) * eased;
      marker.setLngLat([lng, lat]);
      currentRiderPosRef.current = [lng, lat];
      if (progress < 1) {
        animFrameRef.current = requestAnimationFrame(animate);
      }
    };
    animFrameRef.current = requestAnimationFrame(animate);

    const map = mapRef.current;
    const src = map?.getSource('delivery-route') as GeoJSONSource | undefined;
    if (src) {
      src.setData({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: [endPos, [customerLng, customerLat]],
            },
          },
        ],
      });
    }
  }, [targetRiderLat, targetRiderLng, customerLat, customerLng]);

  return (
    <div className="relative w-full rounded-2xl overflow-hidden border border-[#D4AF37]/30 bg-[#0B0E14] shadow-2xl">
      <div ref={mapContainerRef} className="feedo-map-dark w-full h-72 sm:h-80 z-0" />

      {/* Top Live Status Overlay */}
      <div className="absolute top-3 left-3 z-10 flex items-center gap-2 bg-[#0F172A]/95 backdrop-blur-md border border-[#D4AF37]/40 px-3 py-1.5 rounded-full text-[11px] font-bold text-slate-100 shadow-lg">
        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
        <Bike className="w-3.5 h-3.5 text-[#D4AF37]" />
        <span>{riderStatusText}</span>
      </div>

      {/* Bottom Route Summary */}
      <div className="p-3.5 bg-[#0F1117] border-t border-white/10 text-xs text-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Navigation className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span className="truncate max-w-[200px] sm:max-w-[280px]">
            {restaurantAddress} → {customerAddress}
          </span>
        </div>
        <div className="flex items-center gap-1 text-[11px] text-emerald-400 font-semibold">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Jawg Dark Vector Live Map</span>
        </div>
      </div>
    </div>
  );
};
