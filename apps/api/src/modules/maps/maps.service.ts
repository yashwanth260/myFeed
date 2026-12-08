import { Injectable, Logger } from '@nestjs/common';

export interface RouteResponse {
  coords: [number, number][]; // [lng, lat]
  distanceKm: number;
  rawDurationMin: number;
  etaMin: number;
  trafficFactor: number;
  source: 'local-osrm' | 'public-osrm' | 'haversine';
}

export interface VerifiedPin {
  id: string;
  label: string;
  address: string;
  lat: number;
  lng: number;
  hits: number;
  updatedAt: number;
}

interface TelemetrySample {
  driverId: string;
  lat: number;
  lng: number;
  speedKmh: number;
  heading?: number;
  timestamp: number;
}

export const SERVICE_BOUNDS = {
  minLng: 77.58,
  minLat: 13.15,
  maxLng: 77.88,
  maxLat: 13.55,
  centerLat: 13.3414,
  centerLng: 77.7198,
} as const;

export function isWithinServiceBounds(lat: number, lng: number): boolean {
  return (
    lat >= SERVICE_BOUNDS.minLat &&
    lat <= SERVICE_BOUNDS.maxLat &&
    lng >= SERVICE_BOUNDS.minLng &&
    lng <= SERVICE_BOUNDS.maxLng
  );
}

@Injectable()
export class MapsService {
  private readonly logger = new Logger(MapsService.name);
  private readonly routeCache = new Map<string, { data: RouteResponse; expiresAt: number }>();
  private readonly verifiedPins = new Map<string, VerifiedPin>();
  private readonly telemetryBuffer: TelemetrySample[] = [];
  private readonly hourlySpeedSum = new Array<number>(24).fill(0);
  private readonly hourlySpeedCount = new Array<number>(24).fill(0);

  private getLocalOsrmUrl(): string {
    return (process.env.MAPS_OSRM_URL || 'http://127.0.0.1:5000').replace(/\/+$/, '');
  }

  private getLocalPhotonUrl(): string {
    return (process.env.MAPS_PHOTON_URL || 'http://127.0.0.1:2322').replace(/\/+$/, '');
  }

  private haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const toRad = (d: number) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  /**
   * Computes Uber-style traffic multiplier from live rider probe speeds for the current hour,
   * falling back to a realistic city peak-hour congestion curve when samples are sparse.
   */
  private getTrafficMultiplier(): number {
    const hour = new Date().getHours();
    const count = this.hourlySpeedCount[hour];
    if (count >= 5) {
      const avgSpeedKmh = this.hourlySpeedSum[hour] / count;
      // Baseline urban scooter speed ~24 km/h
      const ratio = 24 / Math.max(8, Math.min(40, avgSpeedKmh));
      return Number(Math.max(0.85, Math.min(1.85, ratio)).toFixed(2));
    }
    // Peak morning (8-11) & evening (18-22) congestion curve
    if ((hour >= 8 && hour <= 11) || (hour >= 18 && hour <= 22)) return 1.28;
    if (hour >= 12 && hour <= 17) return 1.1;
    return 0.95;
  }

  async getRoute(fromLat: number, fromLng: number, toLat: number, toLng: number): Promise<RouteResponse> {
    const key = `${fromLat.toFixed(4)},${fromLng.toFixed(4)}->${toLat.toFixed(4)},${toLng.toFixed(4)}`;
    const now = Date.now();
    const cached = this.routeCache.get(key);
    if (cached && cached.expiresAt > now) {
      const trafficFactor = this.getTrafficMultiplier();
      return {
        ...cached.data,
        trafficFactor,
        etaMin: Math.max(1, Math.round(cached.data.rawDurationMin * trafficFactor)),
      };
    }

    const endpoints: Array<{ url: string; source: 'local-osrm' | 'public-osrm'; timeoutMs: number }> = [
      {
        url: `${this.getLocalOsrmUrl()}/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`,
        source: 'local-osrm',
        timeoutMs: 900,
      },
      {
        url: `https://router.project-osrm.org/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`,
        source: 'public-osrm',
        timeoutMs: 4500,
      },
    ];

    for (const ep of endpoints) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), ep.timeoutMs);
        const res = await fetch(ep.url, { signal: controller.signal });
        clearTimeout(timer);
        if (!res.ok) continue;
        const json: any = await res.json();
        const route = json?.routes?.[0];
        const rawCoords = route?.geometry?.coordinates;
        if (Array.isArray(rawCoords) && rawCoords.length > 1) {
          const distanceKm =
            typeof route.distance === 'number'
              ? Number((route.distance / 1000).toFixed(1))
              : Number(this.haversineKm(fromLat, fromLng, toLat, toLng).toFixed(1));
          const rawDurationMin =
            typeof route.duration === 'number'
              ? Math.max(1, Math.round(route.duration / 60))
              : Math.max(2, Math.round(distanceKm * 3.2));
          const trafficFactor = this.getTrafficMultiplier();
          const data: RouteResponse = {
            coords: rawCoords.map((c: [number, number]) => [c[0], c[1]]),
            distanceKm,
            rawDurationMin,
            etaMin: Math.max(1, Math.round(rawDurationMin * trafficFactor)),
            trafficFactor,
            source: ep.source,
          };
          if (this.routeCache.size > 300) this.routeCache.clear();
          this.routeCache.set(key, { data, expiresAt: now + 5 * 60 * 1000 });
          return data;
        }
      } catch {
        // Try next routing backend
      }
    }

    const distanceKm = Number(this.haversineKm(fromLat, fromLng, toLat, toLng).toFixed(1));
    const rawDurationMin = Math.max(2, Math.round(distanceKm * 3.5));
    const trafficFactor = this.getTrafficMultiplier();
    return {
      coords: [
        [fromLng, fromLat],
        [toLng, toLat],
      ],
      distanceKm,
      rawDurationMin,
      etaMin: Math.max(1, Math.round(rawDurationMin * trafficFactor)),
      trafficFactor,
      source: 'haversine',
    };
  }

  async geocode(query: string, biasLat?: number, biasLng?: number) {
    const q = query.trim();
    if (q.length < 2) return { features: [], source: 'empty' };

    const qLower = q.toLowerCase();
    const internalFeatures = Array.from(this.verifiedPins.values())
      .filter(
        (p) =>
          p.label.toLowerCase().includes(qLower) ||
          p.address.toLowerCase().includes(qLower),
      )
      .sort((a, b) => b.hits - a.hits)
      .slice(0, 3)
      .map((p) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
        properties: {
          name: `${p.label} (Verified Drop Pin)`,
          street: p.address,
          city: 'Bengaluru',
          verified: true,
        },
      }));

    const biasQs = `&lat=${typeof biasLat === 'number' ? biasLat : SERVICE_BOUNDS.centerLat}&lon=${typeof biasLng === 'number' ? biasLng : SERVICE_BOUNDS.centerLng}&bbox=${SERVICE_BOUNDS.minLng},${SERVICE_BOUNDS.minLat},${SERVICE_BOUNDS.maxLng},${SERVICE_BOUNDS.maxLat}`;

    const endpoints = [
      { url: `${this.getLocalPhotonUrl()}/api?q=${encodeURIComponent(q)}&limit=8${biasQs}`, source: 'local-photon', timeoutMs: 900 },
      { url: `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8${biasQs}`, source: 'public-photon', timeoutMs: 4000 },
    ];

    for (const ep of endpoints) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), ep.timeoutMs);
        const res = await fetch(ep.url, { signal: controller.signal });
        clearTimeout(timer);
        if (!res.ok) continue;
        const json: any = await res.json();
        const remote = (Array.isArray(json?.features) ? json.features : []).filter((f: any) => {
          const coords = f?.geometry?.coordinates;
          return Array.isArray(coords) && coords.length >= 2 && isWithinServiceBounds(Number(coords[1]), Number(coords[0]));
        });
        return {
          features: [...internalFeatures, ...remote].slice(0, 6),
          source: ep.source,
        };
      } catch {
        // Fallback to next geocoder
      }
    }

    return { features: internalFeatures, source: 'verified-pins-only' };
  }

  recordTelemetry(sample: Omit<TelemetrySample, 'timestamp'>) {
    const speedKmh =
      typeof sample.speedKmh === 'number' && sample.speedKmh > 1 && sample.speedKmh < 110
        ? sample.speedKmh
        : 22;
    const hour = new Date().getHours();
    this.hourlySpeedSum[hour] += speedKmh;
    this.hourlySpeedCount[hour] += 1;

    this.telemetryBuffer.push({ ...sample, speedKmh, timestamp: Date.now() });
    if (this.telemetryBuffer.length > 500) {
      this.telemetryBuffer.shift();
    }
    return {
      accepted: true,
      trafficFactor: this.getTrafficMultiplier(),
      samplesInHour: this.hourlySpeedCount[hour],
    };
  }

  verifyDropPin(label: string, address: string, lat: number, lng: number) {
    const key = `${label.trim().toLowerCase()}::${lat.toFixed(3)},${lng.toFixed(3)}`;
    const existing = this.verifiedPins.get(key);
    const pin: VerifiedPin = existing
      ? {
          ...existing,
          lat: Number(((existing.lat * existing.hits + lat) / (existing.hits + 1)).toFixed(6)),
          lng: Number(((existing.lng * existing.hits + lng) / (existing.hits + 1)).toFixed(6)),
          hits: existing.hits + 1,
          updatedAt: Date.now(),
        }
      : {
          id: key,
          label: label.trim() || 'Verified Drop',
          address: address.trim() || 'Bengaluru',
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
          hits: 1,
          updatedAt: Date.now(),
        };
    this.verifiedPins.set(key, pin);
    return pin;
  }

  async getHealth() {
    const checkLocal = async (url: string) => {
      try {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 500);
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(t);
        return res.ok;
      } catch {
        return false;
      }
    };
    const [localOsrm, localPhoton] = await Promise.all([
      checkLocal(`${this.getLocalOsrmUrl()}/health`),
      checkLocal(`${this.getLocalPhotonUrl()}/api?q=bengaluru&limit=1`),
    ]);
    return {
      engine: 'Feedo In-House Maps',
      localOsrm,
      localPhoton,
      trafficFactor: this.getTrafficMultiplier(),
      telemetrySamples: this.telemetryBuffer.length,
      verifiedPins: this.verifiedPins.size,
    };
  }

  async getIpLocationFallback() {
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 2500);
      const r = await fetch('https://ipwho.is/', { signal: controller.signal });
      clearTimeout(t);
      if (r.ok) {
        const j: any = await r.json();
        if (j?.success && typeof j.latitude === 'number' && typeof j.longitude === 'number') {
          return {
            latitude: Number(j.latitude.toFixed(6)),
            longitude: Number(j.longitude.toFixed(6)),
            city: j.city || 'Bengaluru',
            source: 'ip-server',
          };
        }
      }
    } catch {}
    return {
      latitude: SERVICE_BOUNDS.centerLat,
      longitude: SERVICE_BOUNDS.centerLng,
      city: 'Devanahalli',
      source: 'service-center-fallback',
    };
  }
}
