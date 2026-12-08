import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { BusinessCategory } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { MapsService } from '../maps/maps.service';

export interface NearbyVendorsQuery {
  lat: number;
  lng: number;
  vertical?: string; // FOOD | MART | GROCERIES | MEAT | SEAFOOD | ALL
  includeClosed?: boolean;
  userId?: string;
}

@Injectable()
export class VendorsService {
  private readonly logger = new Logger(VendorsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settingsService: SettingsService,
    private readonly mapsService: MapsService,
  ) {}

  private normalizeVertical(vertical?: string): BusinessCategory | null {
    if (!vertical) return null;
    const upper = vertical.trim().toUpperCase();
    if (upper === 'ALL') return null;
    if (upper === 'MART' || upper === 'GROCERIES' || upper === 'FEEDOMART') {
      return BusinessCategory.GROCERIES;
    }
    if (upper === 'MEAT') return BusinessCategory.MEAT;
    if (upper === 'SEAFOOD') return BusinessCategory.SEAFOOD;
    if (upper === 'FOOD') return BusinessCategory.FOOD;
    return null;
  }

  /**
   * PostGIS ST_DWithin query on GEOGRAPHY(Point, 4326) returning active vendors
   * whose effective radius ((customRadiusKm ?? categoryDefault) * radiusMultiplier)
   * covers the customer's (lat, lng), sorted ascending by distance_km.
   */
  async findNearbyVendors(query: NearbyVendorsQuery) {
    const lat = Number(query.lat);
    const lng = Number(query.lng);
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      return {
        vendors: [],
        serviceable: false,
        zoneStatus: 'NOT_SERVICEABLE' as const,
        bannerMessage: 'Invalid coordinates selected',
        radiusMultiplier: 1.0,
        categoryRadiiKm: { FOOD: 20, MART: 6, MEAT: 6, SEAFOOD: 10 },
      };
    }

    const cfg = await this.settingsService.getConfig();
    const multiplier = Math.max(0.2, Math.min(2.0, Number((cfg as any).radiusMultiplier ?? 1.0) || 1.0));
    const foodBaseKm = Number(cfg.maxDistanceFoodKm ?? 20);
    const martBaseKm = Number(cfg.maxDistanceGroceriesKm ?? 6);
    const meatBaseKm = Number(cfg.maxDistanceMeatKm ?? 6);
    const seafoodBaseKm = Number(cfg.maxDistanceSeafoodKm ?? 10);
    const targetCategory = this.normalizeVertical(query.vertical);

    let rows: any[] = [];
    let foodCountAtPin = 0;

    if (this.prisma.isDbAvailable) {
      try {
        const categoryFilterSql = targetCategory
          ? `AND r."businessCategory"::text = '${targetCategory}'`
          : '';
        const openFilterSql = query.includeClosed ? '' : `AND r."isOpen" = true`;

        rows = await this.prisma.$queryRawUnsafe<any[]>(
          `
          SELECT
            r."id",
            r."name",
            r."slug",
            r."description",
            r."logoUrl",
            r."bannerUrl",
            r."address",
            r."city",
            r."latitude",
            r."longitude",
            r."businessCategory",
            r."customRadiusKm",
            r."isOpen",
            r."estimatedPrepTimeMinutes",
            r."rating",
            r."ratingCount",
            r."minOrderAmountPaise",
            r."baseDeliveryFeePaise",
            r."hideShopNameFromCustomer",
            ROUND((
              COALESCE(
                r."customRadiusKm",
                CASE
                  WHEN r."businessCategory"::text = 'FOOD' THEN $3::double precision
                  WHEN r."businessCategory"::text = 'GROCERIES' THEN $4::double precision
                  WHEN r."businessCategory"::text = 'MEAT' THEN $5::double precision
                  ELSE $6::double precision
                END
              ) * $7::double precision
            )::numeric, 2)::double precision AS "effective_radius_km",
            ROUND((
              ST_Distance(
                COALESCE(r."location", ST_SetSRID(ST_MakePoint(r."longitude", r."latitude"), 4326)::geography),
                ST_SetSRID(ST_MakePoint($1::double precision, $2::double precision), 4326)::geography
              ) / 1000.0
            )::numeric, 2)::double precision AS "distance_km"
          FROM "Restaurant" r
          WHERE r."isApproved" = true
            AND r."isActive" = true
            ${openFilterSql}
            ${categoryFilterSql}
            AND ST_DWithin(
              COALESCE(r."location", ST_SetSRID(ST_MakePoint(r."longitude", r."latitude"), 4326)::geography),
              ST_SetSRID(ST_MakePoint($1::double precision, $2::double precision), 4326)::geography,
              COALESCE(
                r."customRadiusKm",
                CASE
                  WHEN r."businessCategory"::text = 'FOOD' THEN $3::double precision
                  WHEN r."businessCategory"::text = 'GROCERIES' THEN $4::double precision
                  WHEN r."businessCategory"::text = 'MEAT' THEN $5::double precision
                  ELSE $6::double precision
                END
              ) * $7::double precision * 1000.0
            )
          ORDER BY "distance_km" ASC
          `,
          lng,
          lat,
          foodBaseKm,
          martBaseKm,
          meatBaseKm,
          seafoodBaseKm,
          multiplier,
        );

        if (rows.length === 0 && (targetCategory === BusinessCategory.GROCERIES || targetCategory === BusinessCategory.MEAT)) {
          const foodCheck = await this.prisma.$queryRawUnsafe<Array<{ cnt: number }>>(
            `
            SELECT COUNT(*)::int AS cnt
            FROM "Restaurant" r
            WHERE r."isApproved" = true
              AND r."isActive" = true
              AND r."isOpen" = true
              AND r."businessCategory"::text = 'FOOD'
              AND ST_DWithin(
                COALESCE(r."location", ST_SetSRID(ST_MakePoint(r."longitude", r."latitude"), 4326)::geography),
                ST_SetSRID(ST_MakePoint($1::double precision, $2::double precision), 4326)::geography,
                COALESCE(r."customRadiusKm", $3::double precision) * $4::double precision * 1000.0
              )
            `,
            lng,
            lat,
            foodBaseKm,
            multiplier,
          );
          foodCountAtPin = Number(foodCheck?.[0]?.cnt || 0);
        }
      } catch (err: any) {
        this.logger.warn(`PostGIS nearby query fallback: ${err.message}`);
      }
    }

    const mapped = rows.map((r) => {
      const cat = (r.businessCategory || BusinessCategory.FOOD) as BusinessCategory;
      const shouldHideName =
        cat === BusinessCategory.GROCERIES ||
        cat === BusinessCategory.MEAT ||
        (cat === BusinessCategory.SEAFOOD && Boolean(cfg.seafoodHideShopName));
      return {
        ...r,
        distanceKm: Number(r.distance_km),
        distance_km: Number(r.distance_km),
        custom_radius_km: r.customRadiusKm ?? null,
        effective_radius_km: Number(r.effective_radius_km),
        displayName: shouldHideName
          ? `Feedo ${cat === 'GROCERIES' ? 'Mart' : cat === 'MEAT' ? 'Fresh Meat' : 'Seafood'}`
          : r.name,
      };
    });

    const isMartOrMeat =
      targetCategory === BusinessCategory.GROCERIES ||
      targetCategory === BusinessCategory.MEAT ||
      query.vertical?.toUpperCase() === 'MART';

    let zoneStatus: 'SERVICEABLE' | 'OUTSIDE_MART_ZONE' | 'NOT_SERVICEABLE' = 'SERVICEABLE';
    let bannerMessage: string | null = null;

    if (mapped.length === 0) {
      if (isMartOrMeat) {
        zoneStatus = 'OUTSIDE_MART_ZONE';
        bannerMessage = `You're outside our ${Number((martBaseKm * multiplier).toFixed(1))} km Mart zone — switch to Food or move your pin`;
      } else {
        zoneStatus = 'NOT_SERVICEABLE';
        bannerMessage = 'Not serviceable yet';
      }
      // Log out-of-range coordinates asynchronously for demand heatmaps
      this.logOutOfRangeDemand({
        latitude: lat,
        longitude: lng,
        vertical: query.vertical?.toUpperCase() || 'ALL',
        reason: zoneStatus,
        userId: query.userId,
      }).catch(() => {});
    }

    return {
      vendors: mapped,
      serviceable: mapped.length > 0,
      zoneStatus,
      bannerMessage,
      foodAvailableCount: foodCountAtPin,
      radiusMultiplier: multiplier,
      categoryRadiiKm: {
        FOOD: Number((foodBaseKm * multiplier).toFixed(2)),
        MART: Number((martBaseKm * multiplier).toFixed(2)),
        MEAT: Number((meatBaseKm * multiplier).toFixed(2)),
        SEAFOOD: Number((seafoodBaseKm * multiplier).toFixed(2)),
      },
    };
  }

  async logOutOfRangeDemand(payload: {
    latitude: number;
    longitude: number;
    vertical?: string;
    reason?: string;
    userId?: string;
  }) {
    if (!this.prisma.isDbAvailable) {
      return { logged: false, offline: true };
    }
    try {
      const record = await (this.prisma as any).demandLog.create({
        data: {
          latitude: Number(payload.latitude),
          longitude: Number(payload.longitude),
          vertical: (payload.vertical || 'ALL').toUpperCase(),
          reason: payload.reason || 'OUT_OF_RANGE',
          userId: payload.userId || null,
        },
      });
      return { logged: true, id: record.id };
    } catch (err: any) {
      this.logger.warn(`Failed to log out-of-range demand: ${err.message}`);
      return { logged: false };
    }
  }

  async getDemandLogs(limit = 100) {
    if (!this.prisma.isDbAvailable) return [];
    try {
      return await (this.prisma as any).demandLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: Math.min(500, Math.max(1, limit)),
      });
    } catch {
      return [];
    }
  }

  async updateCustomRadius(vendorId: string, customRadiusKm: number | null) {
    const existing = await this.prisma.restaurant.findUnique({ where: { id: vendorId } });
    if (!existing) throw new NotFoundException('Vendor not found');

    const updated = await (this.prisma.restaurant as any).update({
      where: { id: vendorId },
      data: {
        customRadiusKm:
          customRadiusKm === null || customRadiusKm === undefined || Number(customRadiusKm) <= 0
            ? null
            : Number(customRadiusKm),
      },
    });
    return updated;
  }

  /**
   * Runs lightweight road-distance check (OSRM / fallback) at checkout for accurate ETA & delivery fees
   * while validating against the vendor's effective radius.
   */
  async checkCheckoutRoadDistance(
    vendorId: string,
    customerLat: number,
    customerLng: number,
    subtotalPaise = 0,
  ) {
    const vendor = await this.prisma.restaurant.findUnique({ where: { id: vendorId } });
    if (!vendor) throw new NotFoundException('Vendor not found');

    const cfg = await this.settingsService.getConfig();
    const route = await this.mapsService.getRoute(
      vendor.latitude,
      vendor.longitude,
      customerLat,
      customerLng,
    );
    const roadDistanceKm = route.distanceKm;
    const cat = vendor.businessCategory || BusinessCategory.FOOD;
    const customRadiusKm = (vendor as any).customRadiusKm ?? null;
    const quote = this.settingsService.evaluateFreeDelivery(
      cfg,
      cat,
      roadDistanceKm,
      subtotalPaise,
      customRadiusKm,
    );

    return {
      vendorId: vendor.id,
      roadDistanceKm,
      etaMin: route.etaMin,
      routeSource: route.source,
      effectiveMaxRadiusKm: quote.maxDistanceKm,
      customRadiusKm,
      radiusMultiplier: Number((cfg as any).radiusMultiplier ?? 1.0),
      ...quote,
    };
  }
}
