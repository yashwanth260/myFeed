import { Injectable } from '@nestjs/common';
import { BusinessCategory, PaymentMethod } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

export interface FreeDeliveryTier {
  minKm: number;
  maxKm: number;
  minOrderInr: number;
  deliveryFeeInr: number;
}

export interface IncentiveTier {
  id: string;
  thresholdValueInr: number;
  metricType: 'ORDER_VALUE_INR' | 'ORDER_COUNT';
  incentiveInr: number;
  label?: string;
}

export interface SlotDefinition {
  code: string;
  label: string;
  timing: string;
  startHour: number;
  endHour: number;
  maxCapacity: number;
  enabled: boolean;
}

export const DEFAULT_FREE_DELIVERY_RULES: Record<BusinessCategory, FreeDeliveryTier[]> = {
  FOOD: [
    { minKm: 0, maxKm: 4, minOrderInr: 149, deliveryFeeInr: 30 },
    { minKm: 4, maxKm: 6, minOrderInr: 249, deliveryFeeInr: 40 },
    { minKm: 6, maxKm: 8, minOrderInr: 349, deliveryFeeInr: 50 },
    { minKm: 8, maxKm: 10, minOrderInr: 399, deliveryFeeInr: 60 },
    { minKm: 10, maxKm: 15, minOrderInr: 499, deliveryFeeInr: 75 },
  ],
  MEAT: [
    { minKm: 0, maxKm: 4, minOrderInr: 149, deliveryFeeInr: 30 },
    { minKm: 4, maxKm: 6, minOrderInr: 249, deliveryFeeInr: 40 },
    { minKm: 6, maxKm: 8, minOrderInr: 349, deliveryFeeInr: 50 },
    { minKm: 8, maxKm: 10, minOrderInr: 399, deliveryFeeInr: 60 },
  ],
  GROCERIES: [
    { minKm: 0, maxKm: 2, minOrderInr: 199, deliveryFeeInr: 25 },
    { minKm: 2, maxKm: 4, minOrderInr: 299, deliveryFeeInr: 35 },
    { minKm: 4, maxKm: 6, minOrderInr: 399, deliveryFeeInr: 45 },
  ],
  SEAFOOD: [
    { minKm: 0, maxKm: 4, minOrderInr: 199, deliveryFeeInr: 35 },
    { minKm: 4, maxKm: 6, minOrderInr: 299, deliveryFeeInr: 45 },
    { minKm: 6, maxKm: 10, minOrderInr: 399, deliveryFeeInr: 60 },
  ],
};

export const DEFAULT_INCENTIVE_TIERS: IncentiveTier[] = [
  { id: 'tier-1', thresholdValueInr: 149, metricType: 'ORDER_VALUE_INR', incentiveInr: 14, label: '₹149 threshold -> ₹14 incentive' },
  { id: 'tier-2', thresholdValueInr: 249, metricType: 'ORDER_VALUE_INR', incentiveInr: 18, label: '₹249 threshold -> ₹18 incentive' },
  { id: 'tier-3', thresholdValueInr: 299, metricType: 'ORDER_VALUE_INR', incentiveInr: 22, label: '₹299 threshold -> ₹22 incentive' },
];

export const DEFAULT_SLOT_DEFINITIONS: SlotDefinition[] = [
  { code: 'SLOT_1', label: 'Slot 1 (Morning)', timing: '8:00 AM – 1:00 PM', startHour: 8, endHour: 13, maxCapacity: 50, enabled: true },
  { code: 'SLOT_2', label: 'Slot 2 (Afternoon)', timing: '2:00 PM – 7:00 PM', startHour: 14, endHour: 19, maxCapacity: 50, enabled: true },
  { code: 'SLOT_3', label: 'Slot 3 (Evening)', timing: '7:00 PM – 11:00 PM', startHour: 19, endHour: 23, maxCapacity: 50, enabled: true },
];

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getConfig() {
    if (!this.prisma.isDbAvailable) {
      return {
        id: 'default',
        feedoCommissionPercent: 25.0,
        razorpayCommissionPercent: 2.0,
        deliveryFixedBelow2KmPaise: 2000,
        deliveryPerKmAbove2KmPaise: 700,
        deliveryAt2KmRule: 'FIXED',
        maxDistanceFoodKm: 15.0,
        maxDistanceMeatKm: 10.0,
        maxDistanceGroceriesKm: 6.0,
        maxDistanceSeafoodKm: 10.0,
        seafoodHideShopName: false,
        freeDeliveryRules: DEFAULT_FREE_DELIVERY_RULES,
        coinsPerOrder: 50,
        coinsPerRupee: 100,
        minRedeemCoins: 5000,
        incentivesEnabled: true,
        minCompletedSlotsForIncentive: 2,
        incentiveTiers: DEFAULT_INCENTIVE_TIERS,
        slotDefinitions: DEFAULT_SLOT_DEFINITIONS,
      };
    }

    let cfg = await this.prisma.platformConfig.findUnique({ where: { id: 'default' } });
    if (!cfg) {
      cfg = await this.prisma.platformConfig.create({
        data: {
          id: 'default',
          freeDeliveryRules: DEFAULT_FREE_DELIVERY_RULES as any,
          incentiveTiers: DEFAULT_INCENTIVE_TIERS as any,
          slotDefinitions: DEFAULT_SLOT_DEFINITIONS as any,
        },
      });
    }
    return cfg;
  }

  async updateConfig(dto: any, adminId: string) {
    const current = await this.getConfig();
    const data: any = {};

    const numFields = [
      'feedoCommissionPercent',
      'razorpayCommissionPercent',
      'deliveryFixedBelow2KmPaise',
      'deliveryPerKmAbove2KmPaise',
      'maxDistanceFoodKm',
      'maxDistanceMeatKm',
      'maxDistanceGroceriesKm',
      'maxDistanceSeafoodKm',
      'coinsPerOrder',
      'coinsPerRupee',
      'minRedeemCoins',
      'minCompletedSlotsForIncentive',
    ];
    for (const f of numFields) {
      if (dto[f] !== undefined && !Number.isNaN(Number(dto[f]))) {
        data[f] = Number(dto[f]);
      }
    }
    if (dto.deliveryAt2KmRule === 'FIXED' || dto.deliveryAt2KmRule === 'PER_KM') {
      data.deliveryAt2KmRule = dto.deliveryAt2KmRule;
    }
    if (typeof dto.seafoodHideShopName === 'boolean') data.seafoodHideShopName = dto.seafoodHideShopName;
    if (typeof dto.incentivesEnabled === 'boolean') data.incentivesEnabled = dto.incentivesEnabled;
    if (dto.freeDeliveryRules && typeof dto.freeDeliveryRules === 'object') data.freeDeliveryRules = dto.freeDeliveryRules;
    if (Array.isArray(dto.incentiveTiers)) data.incentiveTiers = dto.incentiveTiers;
    if (Array.isArray(dto.slotDefinitions)) data.slotDefinitions = dto.slotDefinitions;

    const updated = await this.prisma.platformConfig.upsert({
      where: { id: 'default' },
      update: data,
      create: { id: 'default', ...data },
    });

    await this.auditService.log({
      actorId: adminId,
      action: 'UPDATE_PLATFORM_SETTINGS',
      targetType: 'PLATFORM_CONFIG' as any,
      targetId: 'default',
      details: { before: current, changes: data },
    });

    return updated;
  }

  getMaxDistanceKm(cfg: any, category: BusinessCategory): number {
    switch (category) {
      case BusinessCategory.MEAT:
        return Number(cfg.maxDistanceMeatKm ?? 10);
      case BusinessCategory.GROCERIES:
        return Number(cfg.maxDistanceGroceriesKm ?? 6);
      case BusinessCategory.SEAFOOD:
        return Number(cfg.maxDistanceSeafoodKm ?? 10);
      case BusinessCategory.FOOD:
      default:
        return Number(cfg.maxDistanceFoodKm ?? 15);
    }
  }

  calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    if (lat1 === lat2 && lon1 === lon2) return 0;
    const R = 6371;
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    // Road distance factor (1.25x Haversine approximation when external routing is unavailable)
    return Number((R * c * 1.25).toFixed(2));
  }

  evaluateFreeDelivery(cfg: any, category: BusinessCategory, distanceKm: number, subtotalPaise: number) {
    const maxDistanceKm = this.getMaxDistanceKm(cfg, category);
    if (distanceKm > maxDistanceKm) {
      return {
        allowed: false,
        distanceKm,
        maxDistanceKm,
        minOrderForFreeDeliveryPaise: 0,
        deliveryFeePaise: 0,
        shortfallForFreeDeliveryPaise: 0,
        freeDeliveryUnlocked: false,
        message: `Delivery unavailable: location is ${distanceKm.toFixed(1)} km away (max ${maxDistanceKm} km for ${category}).`,
      };
    }

    const rulesByCat = (cfg.freeDeliveryRules && typeof cfg.freeDeliveryRules === 'object'
      ? cfg.freeDeliveryRules
      : DEFAULT_FREE_DELIVERY_RULES) as Record<string, FreeDeliveryTier[]>;
    const tiers = (Array.isArray(rulesByCat[category]) && rulesByCat[category].length > 0
      ? rulesByCat[category]
      : DEFAULT_FREE_DELIVERY_RULES[category] || DEFAULT_FREE_DELIVERY_RULES.FOOD
    ).slice().sort((a, b) => a.maxKm - b.maxKm);

    const matchedTier =
      tiers.find((t) => distanceKm >= t.minKm && distanceKm <= t.maxKm) ||
      tiers[tiers.length - 1];

    const minOrderPaise = Math.round((matchedTier?.minOrderInr ?? 149) * 100);
    const baseFeePaise = Math.round((matchedTier?.deliveryFeeInr ?? 30) * 100);
    const freeDeliveryUnlocked = subtotalPaise >= minOrderPaise;
    const deliveryFeePaise = freeDeliveryUnlocked ? 0 : baseFeePaise;
    const shortfallPaise = freeDeliveryUnlocked ? 0 : Math.max(0, minOrderPaise - subtotalPaise);

    return {
      allowed: true,
      distanceKm,
      maxDistanceKm,
      minOrderForFreeDeliveryPaise: minOrderPaise,
      deliveryFeePaise,
      shortfallForFreeDeliveryPaise: shortfallPaise,
      freeDeliveryUnlocked,
      message: freeDeliveryUnlocked
        ? 'Congratulations! You unlocked free delivery.'
        : `Add ₹${Math.ceil(shortfallPaise / 100)} more to unlock free delivery.`,
    };
  }

  calculateDriverPayoutPaise(cfg: any, distanceKm: number): number {
    const fixedPaise = Number(cfg.deliveryFixedBelow2KmPaise ?? 2000);
    const perKmPaise = Number(cfg.deliveryPerKmAbove2KmPaise ?? 700);
    const at2Rule = cfg.deliveryAt2KmRule === 'PER_KM' ? 'PER_KM' : 'FIXED';

    if (distanceKm < 2) return fixedPaise;
    if (distanceKm === 2) return at2Rule === 'FIXED' ? fixedPaise : Math.round(2 * perKmPaise);
    return Math.round(distanceKm * perKmPaise);
  }

  calculateOrderCommissions(cfg: any, orderAmountPaise: number, paymentMethod: PaymentMethod | string) {
    const feedoPercent = Number(cfg.feedoCommissionPercent ?? 25.0);
    const configuredRazorpayPercent = Number(cfg.razorpayCommissionPercent ?? 2.0);
    // Avoid duplicate/phantom gateway deductions for Cash on Delivery
    const effectiveRazorpayPercent = paymentMethod === 'COD' ? 0 : configuredRazorpayPercent;

    const feedoCommissionPaise = Math.round((orderAmountPaise * feedoPercent) / 100);
    const razorpayCommissionPaise = Math.round((orderAmountPaise * effectiveRazorpayPercent) / 100);
    const totalCommissionPaise = feedoCommissionPaise + razorpayCommissionPaise;
    const restaurantPayablePaise = Math.max(0, orderAmountPaise - totalCommissionPaise);

    return {
      feedoCommissionPercent: feedoPercent,
      razorpayCommissionPercent: effectiveRazorpayPercent,
      totalCommissionPercent: feedoPercent + effectiveRazorpayPercent,
      feedoCommissionPaise,
      razorpayCommissionPaise,
      totalCommissionPaise,
      restaurantPayablePaise,
    };
  }
}
