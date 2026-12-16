import React, { useState, useEffect, useRef } from 'react';
import { Map as MapLibreMap, NavigationControl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { getJawgDarkMapStyle, getSatelliteHybridMapStyle } from '../../utils/mapStyle';
import { MapPin, Navigation, Search, AlertTriangle, CheckCircle2, Layers } from 'lucide-react';
import { getCurrentDeviceGpsLocation } from '../../utils/geolocation';
import { useMapPinServiceability } from '../../hooks/useMapPinServiceability';

interface AddressMapPickerProps {
  latitude: number;
  longitude: number;
  onLocationChange: (lat: number, lng: number) => void;
  interactive?: boolean;
  vertical?: 'FOOD' | 'MART' | 'MEAT' | 'SEAFOOD' | 'ALL';
  onSwitchToFood?: () => void;
}

const SERVICE_BOUNDS: [[number, number], [number, number]] = [
  [77.58, 13.15],
  [77.88, 13.55],
];

const isInServiceArea = (lat: number, lng: number) =>
  lat >= 13.15 && lat <= 13.55 && lng >= 77.58 && lng <= 77.88;

const STREET_MAP_STYLE = getJawgDarkMapStyle();

export const AddressMapPicker: React.FC<AddressMapPickerProps> = ({
  latitude,
  longitude,
  onLocationChange,
  interactive = true,
  vertical = 'ALL',
  onSwitchToFood,
}) => {
  const serviceability = useMapPinServiceability(latitude, longitude, vertical);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const onLocationChangeRef = useRef(onLocationChange);
  onLocationChangeRef.current = onLocationChange;

  const [isLocating, setIsLocating] = useState(false);
  const [mapLayerMode, setMapLayerMode] = useState<'dark' | 'satellite'>('dark');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const isProgrammaticMoveRef = useRef(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initLat = latitude || 13.3414;
    const initLng = longitude || 77.7198;

    const map = new MapLibreMap({
      container: containerRef.current,
      style: STREET_MAP_STYLE,
      center: [initLng, initLat],
      zoom: 13.5,
      minZoom: 3,
      interactive,
      attributionControl: false,
    });

    const ro = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => map.resize())
      : null;
    ro?.observe(containerRef.current);

    if (interactive) {
      map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
      map.on('moveend', () => {
        if (isProgrammaticMoveRef.current) {
          isProgrammaticMoveRef.current = false;
          return;
        }
        const c = map.getCenter();
        onLocationChangeRef.current(Number(c.lat.toFixed(6)), Number(c.lng.toFixed(6)));
      });
    }

    mapRef.current = map;
    return () => {
      ro?.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, [interactive]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setStyle(mapLayerMode === 'satellite' ? getSatelliteHybridMapStyle() : STREET_MAP_STYLE);
  }, [mapLayerMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const c = map.getCenter();
    if (Math.abs(c.lat - latitude) > 0.0002 || Math.abs(c.lng - longitude) > 0.0002) {
      isProgrammaticMoveRef.current = true;
      map.flyTo({ center: [longitude, latitude], duration: 500 });
    }
  }, [latitude, longitude]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 3) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
        const mapsBase =
          typeof window !== 'undefined' && window.location?.protocol === 'https:'
            ? `${window.location.origin}/api/v1/maps`
            : `http://${host}:4000/api/v1/maps`;
        const apiRes = await fetch(
          `${mapsBase}/geocode?q=${encodeURIComponent(q)}&lat=${latitude || 12.9716}&lng=${longitude || 77.5946}`,
        );
        if (apiRes.ok) {
          const json = await apiRes.json();
          const payload = json?.data ?? json;
          if (Array.isArray(payload?.features)) {
            setSearchResults(payload.features);
            return;
          }
        }
      } catch {}
      try {
        const res = await fetch(
          `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8&lat=${latitude || 13.3414}&lon=${longitude || 77.7198}`,
        );
        if (res.ok) {
          const json = await res.json();
          const filtered = (Array.isArray(json?.features) ? json.features : []).filter((f: any) => {
            const c = f?.geometry?.coordinates;
            return Array.isArray(c) && c.length >= 2;
          });
          setSearchResults(filtered);
        }
      } catch {}
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleLocateMe = async () => {
    setIsLocating(true);
    try {
      const { latitude, longitude } = await getCurrentDeviceGpsLocation();
      const lat = Number(latitude.toFixed(6));
      const lng = Number(longitude.toFixed(6));
      onLocationChange(lat, lng);
      if (mapRef.current) {
        isProgrammaticMoveRef.current = true;
        mapRef.current.flyTo({ center: [lng, lat], zoom: 17, duration: 600 });
      }
    } catch {
      // Keep current pin if detection failed
    } finally {
      setIsLocating(false);
    }
  };

  return (
    <div className="space-y-2">
      {interactive && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search area, street, or landmark (free OSM search)..."
            className="w-full pl-8 pr-3 py-2 bg-[#14141C] border border-white/15 rounded-xl text-xs text-white placeholder-gray-400 focus:outline-none focus:border-feedo-gold"
          />
          {searchResults.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-1 bg-[#181822] border border-white/15 rounded-xl shadow-2xl z-30 max-h-40 overflow-y-auto divide-y divide-white/10">
              {searchResults.map((feat, idx) => {
                const p = feat.properties || {};
                const coords = feat.geometry?.coordinates || [];
                const label = [p.name, p.street, p.city || p.county, p.state].filter(Boolean).join(', ');
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      const [lngVal, latVal] = coords;
                      if (typeof latVal === 'number' && typeof lngVal === 'number') {
                        const lat = Number(latVal.toFixed(6));
                        const lng = Number(lngVal.toFixed(6));
                        onLocationChange(lat, lng);
                        if (mapRef.current) {
                          isProgrammaticMoveRef.current = true;
                          mapRef.current.flyTo({ center: [lng, lat], zoom: 16, duration: 600 });
                        }
                      }
                      setSearchQuery(label);
                      setSearchResults([]);
                    }}
                    className="w-full text-left px-3 py-2 text-xs text-gray-200 hover:bg-white/10 cursor-pointer"
                  >
                    {label || 'Selected Location'}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div className={`relative w-full h-56 sm:h-64 rounded-3xl overflow-hidden bg-[#0E0E14] border border-feedo-gold/30 shadow-inner select-none ${mapLayerMode === 'dark' ? 'feedo-map-dark' : ''}`}>
        <div ref={containerRef} className="w-full h-full z-0" />

        {/* Rapido-style Fixed Center Drop Pin (drag map underneath to position) */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
          <div className="flex flex-col items-center -translate-y-4">
            <div className="bg-slate-900 text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow-lg mb-1 whitespace-nowrap">
              Move map to set pin
            </div>
            <MapPin className="w-8 h-8 text-[#EA4335] fill-[#EA4335] drop-shadow-lg" />
            <span className="w-2.5 h-1 rounded-full bg-black/40 blur-[1px] -mt-1" />
          </div>
        </div>

        {/* Satellite / Dark Map Toggle Button (shows exact house rooftops in Satellite mode) */}
        {interactive && (
          <button
            type="button"
            onClick={() => setMapLayerMode((prev) => (prev === 'dark' ? 'satellite' : 'dark'))}
            title="Switch between Dark Street Map and Satellite House View"
            className="absolute bottom-3 left-3 z-10 px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-900 text-white text-[11px] font-bold shadow-lg border border-white/20 flex items-center gap-1.5 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-feedo-gold" />
            <span>{mapLayerMode === 'satellite' ? 'Dark Map' : 'Satellite (Houses)'}</span>
          </button>
        )}

        {/* GPS Locate Me Button */}
        {interactive && (
          <button
            type="button"
            onClick={handleLocateMe}
            title="Use Current GPS"
            className="absolute bottom-3 right-3 z-10 px-3 py-2 rounded-xl bg-white/95 hover:bg-white text-slate-900 text-[11px] font-bold shadow-lg border border-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <Navigation className={`w-3.5 h-3.5 text-[#1A73E8] ${isLocating ? 'animate-spin' : ''}`} />
            <span>{isLocating ? 'Locating...' : 'My GPS'}</span>
          </button>
        )}
      </div>

      {/* Non-blocking Pin Serviceability & Ghost Discovery Banner */}
      {interactive && (
        <div
          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-[11px] ${
            serviceability.serviceable
              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
              : serviceability.zoneStatus === 'OUTSIDE_MART_ZONE'
              ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {serviceability.serviceable ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate">
              {serviceability.loading
                ? 'Checking serviceability at pin...'
                : serviceability.serviceable
                ? `Serviceable • ${serviceability.vendors.length} vendor(s) within radius`
                : serviceability.bannerMessage || 'Not serviceable yet'}
            </span>
          </div>
          {!serviceability.serviceable &&
            serviceability.zoneStatus === 'OUTSIDE_MART_ZONE' &&
            onSwitchToFood && (
              <button
                type="button"
                onClick={onSwitchToFood}
                className="shrink-0 px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 font-bold text-[10px] hover:bg-amber-300 cursor-pointer"
              >
                Switch to Food
              </button>
            )}
        </div>
      )}
    </div>
  );
};
