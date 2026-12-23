import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { redisConnectionOptions } from '../../config/redis.config';
import { AppLoggerService } from '../../common/logger/app-logger.service';

export type PubSubHandler = (channel: string, message: any) => void;

@Injectable()
export class RedisPubSubService implements OnModuleInit, OnModuleDestroy {
  private publisherClient: Redis;
  private subscriberClient: Redis;
  private cacheClient: Redis;
  private channelHandlers = new Map<string, Set<PubSubHandler>>();

  constructor(private readonly logger: AppLoggerService) {
    // Initialize clients in constructor with TLS/URL support so they exist before any Gateway afterInit runs
    const createClient = () => {
      if (process.env.REDIS_URL) {
        return new Redis(process.env.REDIS_URL, {
          ...redisConnectionOptions,
          lazyConnect: false,
        });
      }
      return new Redis({
        ...redisConnectionOptions,
        lazyConnect: false,
      });
    };

    this.cacheClient = createClient();
    this.publisherClient = createClient();
    this.subscriberClient = createClient();

    const handleRedisErr = (name: string, err: Error) => {
      this.logger.warn(`Redis ${name} connection notice: ${err.message}`, 'RedisPubSubService');
    };

    this.cacheClient.on('error', (err) => handleRedisErr('Cache', err));
    this.publisherClient.on('error', (err) => handleRedisErr('Publisher', err));
    this.subscriberClient.on('error', (err) => handleRedisErr('Subscriber', err));

    this.subscriberClient.on('message', (channel: string, messageText: string) => {
      try {
        const parsed = JSON.parse(messageText);
        const handlers = this.channelHandlers.get(channel);
        if (handlers) {
          handlers.forEach((handler) => handler(channel, parsed));
        }
      } catch (err: any) {
        this.logger.error(`Failed to parse Pub/Sub payload on channel ${channel}: ${err.message}`, undefined, 'RedisPubSubService');
      }
    });
  }

  onModuleInit() {
    this.logger.log('Redis Session Caching and High-Throughput Pub/Sub engines initialized.', 'RedisPubSubService');
  }

  async onModuleDestroy() {
    this.logger.log('Gracefully disconnecting Redis Pub/Sub clients...', 'RedisPubSubService');
    await Promise.allSettled([
      this.cacheClient?.quit(),
      this.publisherClient?.quit(),
      this.subscriberClient?.quit(),
    ]);
    this.logger.log('Redis connections closed.', 'RedisPubSubService');
  }

  // ==========================================
  // DISTRIBUTED SESSION & PRESENCE CACHING
  // ==========================================

  async setSession(userId: string, data: Record<string, unknown>, ttlSeconds = 86400): Promise<void> {
    try {
      const key = `session:${userId}`;
      await this.cacheClient.set(key, JSON.stringify(data), 'EX', ttlSeconds);
    } catch {
      // Graceful fallback if Redis is temporarily unreachable
    }
  }

  async getSession<T = any>(userId: string): Promise<T | null> {
    try {
      const key = `session:${userId}`;
      const raw = await this.cacheClient.get(key);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async deleteSession(userId: string): Promise<void> {
    try {
      await this.cacheClient.del(`session:${userId}`);
    } catch {
      // Ignored
    }
  }

  async setCourierPresence(courierId: string, locationData: { lat: number; lng: number; bearing?: number }, ttlSeconds = 60): Promise<void> {
    try {
      const key = `courier:location:${courierId}`;
      await this.cacheClient.set(key, JSON.stringify(locationData), 'EX', ttlSeconds);
    } catch {
      // Ignored
    }
  }

  async getCourierPresence(courierId: string): Promise<{ lat: number; lng: number; bearing?: number } | null> {
    try {
      const raw = await this.cacheClient.get(`courier:location:${courierId}`);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  // ==========================================
  // ORDER TRACKING LOCATION CACHE (2-HOUR TTL)
  // ==========================================
  private readonly inMemoryOrderTracking = new Map<
    string,
    { data: { orderId: string; riderId: string; lat: number; lng: number; heading: number; updatedAt: string }; expiresAt: number }
  >();

  async setOrderTrackingLocation(
    orderId: string,
    data: { orderId: string; riderId: string; lat: number; lng: number; heading: number; updatedAt: string },
    ttlSeconds = 7200,
  ): Promise<void> {
    if (!orderId) return;
    this.inMemoryOrderTracking.set(orderId, { data, expiresAt: Date.now() + ttlSeconds * 1000 });
    try {
      await this.cacheClient.set(`order:tracking:${orderId}`, JSON.stringify(data), 'EX', ttlSeconds);
    } catch {
      // Fallback to in-memory cache when Redis is unreachable
    }
  }

  async getOrderTrackingLocation(
    orderId: string,
  ): Promise<{ orderId: string; riderId: string; lat: number; lng: number; heading: number; updatedAt: string } | null> {
    if (!orderId) return null;
    try {
      const raw = await this.cacheClient.get(`order:tracking:${orderId}`);
      if (raw) return JSON.parse(raw);
    } catch {
      // Fallback to in-memory cache
    }
    const mem = this.inMemoryOrderTracking.get(orderId);
    if (mem && mem.expiresAt > Date.now()) {
      return mem.data;
    }
    this.inMemoryOrderTracking.delete(orderId);
    return null;
  }

  async deleteOrderTrackingLocation(orderId: string): Promise<void> {
    if (!orderId) return;
    this.inMemoryOrderTracking.delete(orderId);
    try {
      await this.cacheClient.del(`order:tracking:${orderId}`);
    } catch {
      // Ignored
    }
  }

  // ==========================================
  // REDIS GEO: ONLINE RIDER TRACKING & GEOSEARCH
  // ==========================================
  private readonly inMemoryRiderGeo = new Map<string, { lat: number; lng: number; updatedAt: number }>();
  private readonly RIDER_GEO_KEY = 'riders:online:geo';

  private haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  async addRiderGeo(riderId: string, lat: number, lng: number): Promise<void> {
    if (!riderId || Number.isNaN(lat) || Number.isNaN(lng)) return;
    this.inMemoryRiderGeo.set(riderId, { lat, lng, updatedAt: Date.now() });
    try {
      await this.cacheClient.geoadd(this.RIDER_GEO_KEY, lng, lat, riderId);
    } catch {
      // Fallback to inMemoryRiderGeo when Redis is unavailable
    }
  }

  getRiderGeo(riderId?: string): { lat: number; lng: number; updatedAt: number } | null {
    if (!riderId) return null;
    const pos = this.inMemoryRiderGeo.get(riderId);
    if (!pos) return null;
    if (Date.now() - pos.updatedAt > 15 * 60 * 1000) return null;
    return pos;
  }

  async removeRiderGeo(riderId: string): Promise<void> {
    if (!riderId) return;
    this.inMemoryRiderGeo.delete(riderId);
    try {
      await this.cacheClient.zrem(this.RIDER_GEO_KEY, riderId);
    } catch {
      // Ignored
    }
  }

  async searchRidersGeo(
    lat: number,
    lng: number,
    radiusKm: number,
  ): Promise<Array<{ riderId: string; distanceKm: number; lat: number; lng: number }>> {
    try {
      const raw: any = await (this.cacheClient as any).geosearch(
        this.RIDER_GEO_KEY,
        'FROMLONLAT',
        lng,
        lat,
        'BYRADIUS',
        radiusKm,
        'km',
        'ASC',
        'WITHDIST',
        'WITHCOORD',
      );
      if (Array.isArray(raw) && raw.length > 0) {
        return raw.map((entry: any) => {
          const riderId = String(entry[0]);
          const distanceKm = Number(entry[1]);
          const coords = Array.isArray(entry[2]) ? entry[2] : [lng, lat];
          return {
            riderId,
            distanceKm: Number(distanceKm.toFixed(2)),
            lng: Number(coords[0]),
            lat: Number(coords[1]),
          };
        });
      }
    } catch {
      // Fallback to in-memory GEO search
    }

    const cutoff = Date.now() - 15 * 60 * 1000;
    const results: Array<{ riderId: string; distanceKm: number; lat: number; lng: number }> = [];
    for (const [riderId, pos] of this.inMemoryRiderGeo.entries()) {
      if (pos.updatedAt < cutoff) continue;
      const dist = this.haversineKm(lat, lng, pos.lat, pos.lng);
      if (dist <= radiusKm) {
        results.push({
          riderId,
          distanceKm: Number(dist.toFixed(2)),
          lat: pos.lat,
          lng: pos.lng,
        });
      }
    }
    return results.sort((a, b) => a.distanceKm - b.distanceKm);
  }

  // ==========================================
  // HIGH-THROUGHPUT PUB/SUB ENGINE
  // ==========================================

  async publish(channel: string, payload: unknown): Promise<number> {
    try {
      const serialized = JSON.stringify(payload);
      return await this.publisherClient.publish(channel, serialized);
    } catch {
      return 0;
    }
  }

  async subscribe(channel: string, handler: PubSubHandler): Promise<void> {
    try {
      if (!this.channelHandlers.has(channel)) {
        this.channelHandlers.set(channel, new Set());
        await this.subscriberClient.subscribe(channel);
        this.logger.debug(`Subscribed to Redis channel: ${channel}`, 'RedisPubSubService');
      }
      this.channelHandlers.get(channel)!.add(handler);
    } catch (err: any) {
      this.logger.warn(`Redis subscribe warning for channel ${channel}: ${err.message}`, 'RedisPubSubService');
    }
  }

  async unsubscribe(channel: string, handler: PubSubHandler): Promise<void> {
    try {
      const handlers = this.channelHandlers.get(channel);
      if (handlers) {
        handlers.delete(handler);
        if (handlers.size === 0) {
          this.channelHandlers.delete(channel);
          await this.subscriberClient.unsubscribe(channel);
        }
      }
    } catch {
      // Ignored
    }
  }
}
