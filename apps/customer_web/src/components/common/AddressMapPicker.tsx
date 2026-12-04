import React, { useState, useEffect, useRef } from 'react';
import { Map as MapLibreMap, NavigationControl, StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MapPin, Navigation, Search } from 'lucide-react';

interface AddressMapPickerProps {
  latitude: number;
  longitude: number;
  onLocationChange: (lat: number, lng: number) => void;
  interactive?: boolean;
}

const SERVICE_BOUNDS: [[number, number], [number, number]] = [
  [77.58, 13.15],
  [77.88, 13.55],
];

const isInServiceArea = (lat: number, lng: number) =>
  lat >= 13.15 && lat <= 13.55 && lng >= 77.58 && lng <= 77.88;

const STREET_MAP_STYLE: StyleSpecification = {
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

export const AddressMapPicker: React.FC<AddressMapPickerProps> = ({
  latitude,
  longitude,
  onLocationChange,
  interactive = true,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const onLocationChangeRef = useRef(onLocationChange);
  onLocationChangeRef.current = onLocationChange;

  const [isLocating, setIsLocating] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const isProgrammaticMoveRef = useRef(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initLat = latitude && isInServiceArea(latitude, longitude || 77.7198) ? latitude : 13.3414;
    const initLng = longitude && isInServiceArea(latitude || 13.3414, longitude) ? longitude : 77.7198;

    const map = new MapLibreMap({
      container: containerRef.current,
      style: STREET_MAP_STYLE,
      center: [initLng, initLat],
      zoom: 13.5,
      minZoom: 10,
      maxBounds: SERVICE_BOUNDS,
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
        const apiRes = await fetch(
          `http://${host}:4000/api/v1/maps/geocode?q=${encodeURIComponent(q)}&lat=${latitude || 12.9716}&lng=${longitude || 77.5946}`,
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
          `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8&lat=13.3414&lon=77.7198&bbox=77.58,13.15,77.88,13.55`,
        );
        if (res.ok) {
          const json = await res.json();
          const filtered = (Array.isArray(json?.features) ? json.features : []).filter((f: any) => {
            const c = f?.geometry?.coordinates;
            return Array.isArray(c) && c.length >= 2 && isInServiceArea(Number(c[1]), Number(c[0]));
          });
          setSearchResults(filtered);
        }
      } catch {}
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleLocateMe = () => {
    setIsLocating(true);
    const applyCoords = (rawLat: number, rawLng: number) => {
      setIsLocating(false);
      const lat = Number(rawLat.toFixed(6));
      const lng = Number(rawLng.toFixed(6));
      onLocationChange(lat, lng);
      if (mapRef.current) {
        isProgrammaticMoveRef.current = true;
        const targetLat = isInServiceArea(lat, lng) ? lat : 13.3414;
        const targetLng = isInServiceArea(lat, lng) ? lng : 77.7198;
        mapRef.current.flyTo({ center: [targetLng, targetLat], zoom: 15, duration: 600 });
      }
    };
    const tryIp = async () => {
      try {
        const r = await fetch('https://ipwho.is/');
        if (r.ok) {
          const j = await r.json();
          if (j?.success && typeof j.latitude === 'number' && typeof j.longitude === 'number') {
            applyCoords(j.latitude, j.longitude);
            return;
          }
        }
      } catch {}
      setIsLocating(false);
    };

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      tryIp();
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => applyCoords(pos.coords.latitude, pos.coords.longitude),
      () => {
        navigator.geolocation.getCurrentPosition(
          (pos2) => applyCoords(pos2.coords.latitude, pos2.coords.longitude),
          () => tryIp(),
          { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
        );
      },
      { enableHighAccuracy: true, timeout: 5000, maximumAge: 30000 },
    );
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

      <div className="relative w-full h-56 sm:h-64 rounded-3xl overflow-hidden bg-[#E5E3DF] border border-feedo-gold/30 shadow-inner select-none">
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
    </div>
  );
};
