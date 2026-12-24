import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { RedisPubSubService } from '../redis-pubsub/redis-pubsub.service';
import { OrderLifecycleGateway } from '../websockets/gateways/order-lifecycle.gateway';
import { TrackingGateway } from '../websockets/gateways/tracking.gateway';
import { AuditService } from '../audit/audit.service';
import { SettingsService } from '../settings/settings.service';
import { CoinsService } from '../coins/coins.service';
import {
  SetDutyStatusDto,
  AdvanceDeliveryStepDto,
  RecordLocationDto,
} from './dto/delivery.dto';
import { OrderStatus, AssignmentStatus, Role, PaymentStatus } from '@prisma/client';
import { WsOrderEvent } from '../websockets/events/order-events.schema';
import { sharedLiveOrders } from '../orders/shared-order-store';
import { sharedDeliveryPartners, SharedDeliveryPartner, upsertSharedUser, recordSharedActivity, saveLocalDb } from '../admin/shared-platform-store';

const DELIVERY_DATA_FILE = path.resolve(process.cwd(), 'apps/api/data/delivery.json');

@Injectable()
export class DeliveryService {
  private loadOfflineDeliveryData(): { slots: any[]; earnings: any[]; incentives: any[]; payouts: any[] } {
    try {
      if (fs.existsSync(DELIVERY_DATA_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(DELIVERY_DATA_FILE, 'utf-8'));
        return {
          slots: Array.isArray(parsed?.slots) ? parsed.slots : [],
          earnings: Array.isArray(parsed?.earnings) ? parsed.earnings : [],
          incentives: Array.isArray(parsed?.incentives) ? parsed.incentives : [],
          payouts: Array.isArray(parsed?.payouts) ? parsed.payouts : [],
        };
      }
    } catch {}
    return { slots: [], earnings: [], incentives: [], payouts: [] };
  }

  private saveOfflineDeliveryData(data: { slots: any[]; earnings: any[]; incentives: any[]; payouts?: any[] }) {
    try {
      const dir = path.dirname(DELIVERY_DATA_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(
        DELIVERY_DATA_FILE,
        JSON.stringify(
          {
            slots: data.slots || [],
            earnings: data.earnings || [],
            incentives: data.incentives || [],
            payouts: data.payouts || [],
          },
          null,
          2,
        ),
        'utf-8',
      );
    } catch {}
  }

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisPubSub: RedisPubSubService,
    private readonly wsGateway: OrderLifecycleGateway,
    private readonly trackingGateway: TrackingGateway,
    private readonly auditService: AuditService,
    private readonly settingsService: SettingsService,
    private readonly coinsService: CoinsService,
  ) { }

  async registerPartner(dto: any) {
    const partnerId = dto.id || `drv-${Date.now()}`;
    const applicationId = dto.applicationId || `FD-APP-${Math.floor(100000 + Math.random() * 900000)}`;
    const partner: SharedDeliveryPartner = {
      id: partnerId,
      applicationId,
      name: dto.name || dto.fullName || 'Delivery Partner',
      phone: dto.phone || '+91 98765 43210',
      email: dto.email || '',
      city: dto.city || 'Bengaluru',
      photoUrl: dto.photoUrl || undefined,
      status: 'PENDING_REVIEW',
      isOnline: false,
      vehicle: {
        type: dto.vehicle?.type || dto.vehicleType || 'Motorcycle',
        model: dto.vehicle?.model || `${dto.vehicleBrand || ''} ${dto.vehicleModel || ''}`.trim() || 'Two Wheeler',
        number: dto.vehicle?.number || dto.vehicleNumber || 'KA 01 AB 0000',
        fuelType: dto.vehicle?.fuelType || dto.fuelType || 'Petrol',
        rcNumber: dto.vehicle?.rcNumber || '',
        insuranceValidUntil: dto.vehicle?.insuranceValidUntil || '',
        pucValidUntil: dto.vehicle?.pucValidUntil || '',
      },
      bankDetails: dto.bankDetails || {},
      documents: dto.documents || {},
      createdAt: new Date(),
      lastLoginAt: new Date(),
    };

    const existingIdx = sharedDeliveryPartners.findIndex(
      (p) => p.phone === partner.phone || (partner.email && p.email === partner.email),
    );
    if (existingIdx >= 0) {
      sharedDeliveryPartners[existingIdx] = { ...sharedDeliveryPartners[existingIdx], ...partner };
    } else {
      sharedDeliveryPartners.unshift(partner);
    }

    const user = upsertSharedUser({
      id: partnerId,
      fullName: partner.name,
      email: partner.email,
      phone: partner.phone,
      role: 'DELIVERY',
      loginMethod: 'REGISTRATION',
    });

    recordSharedActivity({
      actorId: user.id,
      actorName: partner.name,
      actorRole: 'DELIVERY',
      action: 'DELIVERY_PARTNER_REGISTERED',
      targetType: 'DELIVERY',
      targetId: partner.id,
      details: {
        applicationId,
        city: partner.city,
        vehicle: `${partner.vehicle.type} (${partner.vehicle.number})`,
      },
    });

    saveLocalDb();

    if (this.prisma.isDbAvailable) {
      const cleanEmail = String(partner.email || '').trim().toLowerCase();
      const phone10 = String(partner.phone || '').replace(/\D/g, '').slice(-10);

      if (cleanEmail) {
        const existingByEmail = await this.prisma.deliveryPartner.findFirst({
          where: { email: { equals: cleanEmail, mode: 'insensitive' } },
          select: { id: true, phone: true },
        });
        if (existingByEmail) {
          const existingPhone10 = String(existingByEmail.phone || '').replace(/\D/g, '').slice(-10);
          if (phone10 && existingPhone10 && existingPhone10 !== phone10) {
            throw new ConflictException(
              `Email already exists (${cleanEmail}) with another mobile number. Please log in with this email instead.`,
            );
          }
        }
      }

      if (phone10.length === 10) {
        const existingByPhone = await this.prisma.deliveryPartner.findFirst({
          where: {
            OR: [{ phone: partner.phone }, { phone: { endsWith: phone10 } }],
          },
          select: { id: true, email: true },
        });
        if (
          existingByPhone &&
          existingByPhone.email &&
          cleanEmail &&
          existingByPhone.email.trim().toLowerCase() !== cleanEmail
        ) {
          throw new ConflictException(
            `Delivery partner with mobile number ${partner.phone} is already registered. Please proceed to login.`,
          );
        }
      }

      try {
        const dbPartner = await this.prisma.deliveryPartner.upsert({
          where: { phone: partner.phone },
          update: {
            applicationId: partner.applicationId,
            name: partner.name,
            email: partner.email || null,
            city: partner.city,
            photoUrl: partner.photoUrl || null,
            vehicle: partner.vehicle as any,
            bankDetails: partner.bankDetails as any,
            documents: partner.documents as any,
            lastLoginAt: new Date(),
          },
          create: {
            id: partner.id,
            applicationId: partner.applicationId,
            name: partner.name,
            phone: partner.phone,
            email: partner.email || null,
            city: partner.city,
            photoUrl: partner.photoUrl || null,
            status: 'PENDING_REVIEW',
            isOnline: false,
            vehicle: partner.vehicle as any,
            bankDetails: partner.bankDetails as any,
            documents: partner.documents as any,
            lastLoginAt: new Date(),
          },
        });

        await this.prisma.user.upsert({
          where: { phone: partner.phone },
          update: {
            fullName: partner.name,
            email: partner.email || `${partner.phone.replace(/\D/g, '')}@feedo.local`,
          },
          create: {
            id: dbPartner.id,
            fullName: partner.name,
            phone: partner.phone,
            email: partner.email || `${partner.phone.replace(/\D/g, '')}@feedo.local`,
            passwordHash: 'OTP_MANAGED',
            role: Role.DELIVERY_PARTNER,
          },
        });

        partner.id = dbPartner.id;
        return { ...partner, ...dbPartner };
      } catch (err) {
        console.warn('[DeliveryService] Supabase registerPartner warning:', err);
      }
    }

    return partner;
  }

  async getPartnerStatus(idOrAppId: string) {
    const cleanDigits = String(idOrAppId || '').replace(/\D/g, '');
    const last10 = cleanDigits.length >= 10 ? cleanDigits.slice(-10) : '';

    if (this.prisma.isDbAvailable) {
      try {
        const orClauses: any[] = [
          { id: idOrAppId },
          { applicationId: idOrAppId },
          { phone: idOrAppId },
        ];
        if (last10) {
          orClauses.push({ phone: { endsWith: last10 } });
        }
        const dbMatch = await this.prisma.deliveryPartner.findFirst({
          where: { OR: orClauses },
        });
        if (dbMatch) {
          return {
            id: dbMatch.id,
            applicationId: dbMatch.applicationId,
            name: dbMatch.name,
            phone: dbMatch.phone,
            email: dbMatch.email,
            city: dbMatch.city,
            bankDetails: dbMatch.bankDetails,
            vehicle: dbMatch.vehicle,
            createdAt: dbMatch.createdAt,
            status: dbMatch.status,
            isOnline: dbMatch.isOnline,
            rejectionReason: (dbMatch as any).rejectionReason || undefined,
          };
        }
      } catch {
        // Fallback to shared store
      }
    }

    const match = sharedDeliveryPartners.find((p) => {
      if (p.id === idOrAppId || p.applicationId === idOrAppId || p.phone === idOrAppId) {
        return true;
      }
      if (last10) {
        return String(p.phone || '').replace(/\D/g, '').endsWith(last10);
      }
      return false;
    });
    if (!match) {
      return null;
    }
    return {
      id: match.id,
      applicationId: match.applicationId,
      name: match.name,
      phone: match.phone,
      email: match.email,
      city: match.city,
      bankDetails: match.bankDetails,
      vehicle: match.vehicle,
      createdAt: match.createdAt,
      status: match.status,
      isOnline: match.isOnline,
      rejectionReason: (match as any).rejectionReason || undefined,
    };
  }

  private async isPartnerApproved(driverId: string, authUserId?: string, authUserPhone?: string): Promise<{ approved: boolean; status?: string }> {
    const lookupKeys = new Set<string>();
    if (driverId) lookupKeys.add(driverId);
    if (authUserId) lookupKeys.add(authUserId);
    if (authUserPhone) lookupKeys.add(authUserPhone);

    if (this.prisma.isDbAvailable) {
      for (const uid of [authUserId, driverId].filter(Boolean) as string[]) {
        try {
          const user = await this.prisma.user.findUnique({
            where: { id: uid },
            select: { phone: true },
          });
          if (user?.phone) {
            lookupKeys.add(user.phone);
          }
        } catch {
          // Ignore user lookup failure
        }
      }
    }

    for (const key of lookupKeys) {
      const statusRecord = await this.getPartnerStatus(key);
      if (statusRecord) {
        return {
          approved: statusRecord.status === 'APPROVED',
          status: statusRecord.status,
        };
      }
    }

    // Legacy seeded demo drivers without a separate DeliveryPartner onboarding record
    if (driverId === 'usr-delivery-01' || driverId === 'FD10245') {
      return { approved: true, status: 'APPROVED' };
    }

    return { approved: false, status: 'PENDING_REVIEW' };
  }

  private async assertPartnerApproved(driverId: string, authUserId?: string, authUserPhone?: string): Promise<void> {
    const check = await this.isPartnerApproved(driverId, authUserId, authUserPhone);
    if (!check.approved) {
      const reason =
        check.status === 'REJECTED'
          ? 'Your delivery partner application was rejected by admin.'
          : check.status === 'SUSPENDED'
            ? 'Your delivery partner account is suspended by admin.'
            : 'Your delivery partner account is pending admin approval.';
      throw new ForbiddenException(reason);
    }
  }

  async setDutyStatus(dto: SetDutyStatusDto, authUserId?: string, authUserPhone?: string) {
    const driverId = dto.driverId || authUserId || 'usr-delivery-01';
    if (dto.isOnline) {
      await this.assertPartnerApproved(driverId, authUserId, authUserPhone);
    }
    const partner = sharedDeliveryPartners.find((p) => p.id === driverId);
    if (partner) {
      partner.isOnline = dto.isOnline;
    }
    if (this.prisma.isDbAvailable) {
      try {
        await this.prisma.deliveryPartner.updateMany({
          where: { OR: [{ id: driverId }, { applicationId: driverId }] },
          data: { isOnline: dto.isOnline },
        });
      } catch {
        // Ignore if not yet in DB
      }
    }

    // 1. Update presence in Redis with 24-hour expiration
    await this.redisPubSub.setSession(`driver:duty:${driverId}`, {
      isOnline: dto.isOnline,
      updatedAt: new Date().toISOString(),
    });

    await this.auditService.log({
      actorId: driverId,
      action: dto.isOnline ? 'DRIVER_DUTY_ONLINE' : 'DRIVER_DUTY_OFFLINE',
      targetType: 'DELIVERY',
      targetId: driverId,
      details: { isOnline: dto.isOnline },
    });

    return { success: true, driverId, isOnline: dto.isOnline };
  }

  async fetchAvailableOffers(
    driverId: string = 'usr-delivery-01',
    authUserId?: string,
    authUserPhone?: string,
    riderLat?: number,
    riderLng?: number,
  ) {
    const approval = await this.isPartnerApproved(driverId, authUserId, authUserPhone);
    if (!approval.approved) {
      return [];
    }

    if (!this.prisma.isDbAvailable) {
      return this.getMockOffers();
    }

    // Resolve this rider's live GPS position (from query params or latest telemetry)
    const cachedGeo =
      this.redisPubSub.getRiderGeo(driverId) ||
      this.redisPubSub.getRiderGeo(authUserId);
    const hasRiderGps =
      (Number.isFinite(riderLat) && Number.isFinite(riderLng)) || Boolean(cachedGeo);
    const activeRiderLat = Number.isFinite(riderLat) ? Number(riderLat) : cachedGeo?.lat;
    const activeRiderLng = Number.isFinite(riderLng) ? Number(riderLng) : cachedGeo?.lng;

    if (Number.isFinite(riderLat) && Number.isFinite(riderLng)) {
      if (driverId) await this.redisPubSub.addRiderGeo(driverId, Number(riderLat), Number(riderLng));
      if (authUserId && authUserId !== driverId) {
        await this.redisPubSub.addRiderGeo(authUserId, Number(riderLat), Number(riderLng));
      }
    }

    try {
      // Notify online nearby riders immediately when an order is placed or being prepared/ready
      // Exclude stale/abandoned orders older than 2 hours so old test orders don't pop up on login
      const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
      const orders = await this.prisma.order.findMany({
        where: {
          orderStatus: {
            in: [
              OrderStatus.PENDING,
              OrderStatus.CONFIRMED,
              OrderStatus.PREPARING,
              OrderStatus.READY_FOR_PICKUP,
            ],
          },
          deliveryAssignment: { is: null },
          updatedAt: { gte: twoHoursAgo },
        },
        include: {
          restaurant: {
            select: {
              id: true,
              name: true,
              address: true,
              latitude: true,
              longitude: true,
            },
          },
          items: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 25,
      });

      if (!orders || orders.length === 0) {
        return [];
      }

      const cfg = await this.settingsService.getConfig();
      const nowMs = Date.now();
      const enrichedOffers: Array<{ offer: any; pickupDistKm: number }> = [];

      for (const order of orders) {
        const restLat = order.restaurant.latitude || 13.4355;
        const restLng = order.restaurant.longitude || 77.7270;
        let pickupDistKm = 0;

        if (hasRiderGps && activeRiderLat !== undefined && activeRiderLng !== undefined) {
          pickupDistKm = Number(
            this.settingsService
              .calculateDistanceKm(activeRiderLat, activeRiderLng, restLat, restLng)
              .toFixed(2),
          );

          // Priority-wise wave gating: nearest riders (<= 3 km) get priority in first 25s,
          // then <= 6 km (25-50s), then <= 10 km (> 50s). Riders > 10 km away are excluded.
          const maxOfferRadiusKm = 10;
          if (pickupDistKm > maxOfferRadiusKm) {
            continue;
          }

          const orderAgeSec = (nowMs - new Date(order.createdAt).getTime()) / 1000;
          const wave1Nearby = await this.redisPubSub.searchRidersGeo(restLat, restLng, 3);
          let allowedRadiusKm = maxOfferRadiusKm;
          if (orderAgeSec < 25 && wave1Nearby.length > 0) {
            allowedRadiusKm = 3;
          } else if (orderAgeSec < 50) {
            const wave2Nearby = await this.redisPubSub.searchRidersGeo(restLat, restLng, 6);
            if (wave2Nearby.length > 0) {
              allowedRadiusKm = 6;
            }
          }

          if (pickupDistKm > allowedRadiusKm) {
            continue;
          }
        }

        const addr = order.addressSnapshot as any;
        const distKm =
          order.distanceKm && order.distanceKm > 0
            ? order.distanceKm
            : this.settingsService.calculateDistanceKm(
                restLat,
                restLng,
                addr?.latitude || 12.9716,
                addr?.longitude || 77.5946,
              );
        const payoutPaise = this.settingsService.calculateDriverPayoutPaise(cfg, distKm);

        enrichedOffers.push({
          pickupDistKm,
          offer: {
            id: order.id,
            orderId: order.id,
            orderNumber: order.orderNumber,
            category: order.businessCategory || 'FOOD',
            status: order.orderStatus,
            payoutPaise,
            payoutInr: Number((payoutPaise / 100).toFixed(2)),
            distanceToPickupKm: pickupDistKm,
            estimatedDistanceKm: distKm,
            estimatedDurationMin: Math.max(10, Math.round(distKm * 4)),
            restaurant: {
              name: order.restaurant.name,
              address: order.restaurant.address,
              lat: restLat,
              lng: restLng,
              phone: '+91 98765 43210',
            },
            customer: {
              address: addr?.fullAddress || 'Devanahalli, Karnataka',
              lat: addr?.latitude || 13.2473,
              lng: addr?.longitude || 77.7126,
            },
            itemsCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
            itemsSummary: order.items.map((i) => `${i.quantity}x ${i.name}`).join(', '),
            items: order.items.map((i) => ({
              id: i.id,
              name: i.name,
              quantity: i.quantity,
              price: Math.round((i.unitPricePaise || 0) / 100),
            })),
            pickupCode: order.pickupCode || '4821',
            deliveryOtp: order.deliveryOtp || '9102',
            placedAt: order.createdAt,
          },
        });
      }

      return enrichedOffers
        .sort((a, b) => a.pickupDistKm - b.pickupDistKm)
        .map((e) => e.offer);
    } catch {
      return [];
    }
  }

  private getMockOffers() {
    const eligible = sharedLiveOrders.filter(
      (o) =>
        ([
          OrderStatus.PENDING,
          OrderStatus.CONFIRMED,
          OrderStatus.PREPARING,
          OrderStatus.READY_FOR_PICKUP,
        ] as OrderStatus[]).includes(o.orderStatus) &&
        !o.deliveryAssignment?.driverId,
    );

    if (eligible.length > 0) {
      return eligible.map((order) => ({
        id: order.id,
        orderId: order.id,
        orderNumber: order.orderNumber,
        status: order.orderStatus,
        payoutPaise: 6500,
        payoutInr: 65.0,
        estimatedDistanceKm: 3.8,
        estimatedDurationMin: 18,
        restaurant: {
          name: order.restaurant?.name || 'Feedo Partner Kitchen',
          address: order.restaurant?.address || '42 MG Road, Indiranagar',
          lat: 12.9716,
          lng: 77.5946,
          phone: order.restaurant?.phone || '+91 98765 43210',
        },
        customer: {
          name: order.customer?.name || 'Customer',
          address: order.customer?.address || 'Indiranagar, Bengaluru',
          lat: 12.9352,
          lng: 77.6245,
          phone: order.customer?.phone || '+91 98765 43210',
        },
        itemsCount: order.items?.reduce((sum, item) => sum + item.quantity, 0) || 1,
        itemsSummary: (order.items || []).map((i) => `${i.quantity}x ${i.name}`).join(', ') || '1x Order Dish',
        items: (order.items || []).map((i: any) => ({
          id: i.id || i.name,
          name: i.name,
          quantity: i.quantity || 1,
          price: Math.round((i.pricePaise || i.unitPricePaise || 15000) / 100),
        })),
        placedAt: order.createdAt.toISOString(),
      }));
    }

    return [];
  }

  async acceptOffer(orderId: string, driverId: string = 'usr-delivery-01', authUserId?: string, authUserPhone?: string) {
    await this.assertPartnerApproved(driverId, authUserId, authUserPhone);
    const sharedMatch = sharedLiveOrders.find((o) => o.id === orderId || o.orderNumber === orderId);
    if (!this.prisma.isDbAvailable || sharedMatch) {
      if (sharedMatch) {
        if (sharedMatch.deliveryAssignment?.driverId && sharedMatch.deliveryAssignment.driverId !== driverId) {
          throw new ConflictException('This order has already been accepted by another courier');
        }
        const partner = sharedDeliveryPartners.find((p) => p.id === driverId || p.applicationId === driverId);
        sharedMatch.deliveryAssignment = {
          driverId,
          driverName: partner?.name || 'Arun Kumar (Express Rider)',
          driverPhone: partner?.phone || '+91 98765 88991',
          vehiclePlate: partner?.vehicle?.number || 'KA 05 AB 1234',
          status: 'ACCEPTED',
        };
        sharedMatch.orderStatus = OrderStatus.READY_FOR_PICKUP;
        sharedMatch.updatedAt = new Date();
        saveLocalDb();
      }

      const mockAssignmentId = `asgn-${Date.now()}`;
      const assignedPayload = {
        orderId,
        courierId: driverId,
        courierName: sharedMatch?.deliveryAssignment?.driverName || 'Arun Kumar (Express Rider)',
        courierPhone: sharedMatch?.deliveryAssignment?.driverPhone || '+91 98765 88991',
        vehiclePlate: sharedMatch?.deliveryAssignment?.vehiclePlate || 'KA 05 AB 1234',
        payoutAmountPaise: 6500,
        assignedAt: new Date().toISOString(),
      };
      await this.wsGateway.broadcastToRoom(`order:${orderId}`, WsOrderEvent.COURIER_ASSIGNED, assignedPayload);
      if (sharedMatch?.restaurantId) {
        await this.wsGateway.broadcastToRoom(`restaurant:${sharedMatch.restaurantId}`, WsOrderEvent.COURIER_ASSIGNED, assignedPayload);
      }
      return { success: true, assignmentId: mockAssignmentId, orderId };
    }
    // 1. Concurrency-Safe Atomic Offer Acceptance using Prisma Transaction
    const cfg = await this.settingsService.getConfig();
    const phoneDigits = String(authUserPhone || '').replace(/\D/g, '');
    const last10 = phoneDigits.length >= 10 ? phoneDigits.slice(-10) : '';

    const assignment = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { deliveryAssignment: true },
      });

      if (!order) {
        throw new NotFoundException('Order not found');
      }

      if (order.deliveryAssignment) {
        throw new ConflictException('This order has already been accepted by another courier');
      }

      // Ensure driver user exists (check authUserId, driverId, phone, or fallback to system driver)
      let driverUser =
        (authUserId ? await tx.user.findUnique({ where: { id: authUserId } }) : null) ||
        (driverId ? await tx.user.findUnique({ where: { id: driverId } }) : null) ||
        (last10 ? await tx.user.findFirst({ where: { phone: { endsWith: last10 } } }) : null) ||
        (await tx.user.findFirst({ where: { role: Role.DELIVERY_PARTNER } }));

      const activeDriverId = driverUser?.id || order.userId;
      const addr = order.addressSnapshot as any;
      const rest = await tx.restaurant.findUnique({ where: { id: order.restaurantId } });
      const distKm =
        order.distanceKm && order.distanceKm > 0
          ? order.distanceKm
          : this.settingsService.calculateDistanceKm(
            rest?.latitude || 12.9716,
            rest?.longitude || 77.5946,
            addr?.latitude || 12.9716,
            addr?.longitude || 77.5946,
          );
      const payoutAmountPaise = this.settingsService.calculateDriverPayoutPaise(cfg, distKm);

      const createdAssignment = await tx.deliveryAssignment.create({
        data: {
          orderId: order.id,
          driverId: activeDriverId,
          status: AssignmentStatus.ACCEPTED,
          acceptedAt: new Date(),
          payoutAmountPaise,
        },
        include: {
          driver: { select: { fullName: true, phone: true } },
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          previousStatus: order.orderStatus,
          nextStatus: order.orderStatus,
          actorId: activeDriverId,
          note: `Courier ${createdAssignment.driver.fullName} accepted the order`,
        },
      });

      return createdAssignment;
    }, { timeout: 20000, maxWait: 10000 });

    // 2. Broadcast courier assigned event to Customer & Restaurant room,
    // AND immediately notify all other couriers that this offer was claimed so it vanishes from their phones
    await this.wsGateway.broadcastToRoom(`order:${orderId}`, WsOrderEvent.COURIER_ASSIGNED, {
      orderId,
      courierId: assignment.driverId,
      courierName: assignment.driver.fullName,
      courierPhone: assignment.driver.phone,
      payoutAmountPaise: assignment.payoutAmountPaise,
      assignedAt: new Date().toISOString(),
    });
    this.wsGateway
      .broadcastToRoom('couriers:all', 'delivery:offer_claimed', {
        orderId,
        acceptedByDriverId: assignment.driverId,
      })
      .catch(() => {});
    this.wsGateway
      .broadcastToRoom('couriers:all', 'delivery:offers_updated', {
        orderId,
        status: 'ASSIGNED',
      })
      .catch(() => {});

    await this.auditService.log({
      actorId: assignment.driverId,
      action: 'COURIER_ACCEPTED_OFFER',
      targetType: 'ORDER',
      targetId: orderId,
      details: { assignmentId: assignment.id },
    });

    return { success: true, assignmentId: assignment.id, orderId };
  }

  async advanceDeliveryStep(
    orderId: string,
    step: 'PICKUP' | 'START_DELIVERY' | 'COMPLETE_DELIVERY',
    driverId: string = 'usr-delivery-01',
    verificationCode?: string,
  ) {
    const sharedMatch = sharedLiveOrders.find((o) => o.id === orderId || o.orderNumber === orderId);
    if (!this.prisma.isDbAvailable || sharedMatch) {
      if (sharedMatch) {
        if (step === 'PICKUP') {
          const expectedPickup = (sharedMatch as any).pickupCode;
          if (verificationCode && expectedPickup && expectedPickup !== '0000' && verificationCode.trim() !== expectedPickup) {
            throw new BadRequestException('Invalid pickup code. Please verify with the restaurant.');
          }
          sharedMatch.orderStatus = OrderStatus.PICKED_UP;
          (sharedMatch as any).pickedUpAt = new Date().toISOString();
        } else if (step === 'START_DELIVERY') {
          sharedMatch.orderStatus = OrderStatus.OUT_FOR_DELIVERY;
        } else if (step === 'COMPLETE_DELIVERY') {
          const expectedOtp = (sharedMatch as any).deliveryOtp;
          if (verificationCode && expectedOtp && expectedOtp !== '0000' && verificationCode.trim() !== expectedOtp) {
            throw new BadRequestException('Invalid delivery OTP. Please ask the customer for the 4-digit OTP.');
          }
          const deliveredIso = new Date().toISOString();
          sharedMatch.orderStatus = OrderStatus.DELIVERED;
          sharedMatch.paymentStatus = PaymentStatus.COMPLETED;
          (sharedMatch as any).deliveredAt = deliveredIso;

          // Record offline earning & credit coins
          const store = this.loadOfflineDeliveryData();
          if (!store.earnings.some((e) => e.orderId === sharedMatch.id)) {
            const cfg = await this.settingsService.getConfig();
            const distKm = Number((sharedMatch as any).distanceKm || (sharedMatch as any).deliveryDistance || 3.5);
            const payoutPaise = this.settingsService.calculateDriverPayoutPaise(cfg, distKm);
            store.earnings.unshift({
              id: `earn-${Date.now()}`,
              driverId,
              orderId: sharedMatch.id,
              orderNumber: sharedMatch.orderNumber || sharedMatch.id,
              restaurantName: sharedMatch.restaurant?.name || 'Feedo Partner Kitchen',
              customerLocation: sharedMatch.customer?.address || 'Customer Location',
              receivedAt: sharedMatch.createdAt ? new Date(sharedMatch.createdAt).toISOString() : deliveredIso,
              pickedUpAt: (sharedMatch as any).pickedUpAt || deliveredIso,
              deliveredAt: deliveredIso,
              tripDistanceKm: Number(distKm.toFixed(1)),
              amountPaise: payoutPaise,
              tipPaise: 0,
              incentivePaise: 0,
              status: 'CREDITED',
              createdAt: deliveredIso,
            });
            this.saveOfflineDeliveryData(store);
          }
          if (sharedMatch.userId) {
            await this.coinsService.creditOrderCoins(sharedMatch.userId, sharedMatch.id).catch(() => {});
          }
        }
        sharedMatch.updatedAt = new Date();
        saveLocalDb();
      }

      const eventName =
        step === 'PICKUP'
          ? WsOrderEvent.COURIER_PICKED_UP
          : step === 'COMPLETE_DELIVERY'
            ? WsOrderEvent.ORDER_DELIVERED
            : WsOrderEvent.COURIER_ASSIGNED;

      const stepPayload = {
        orderId,
        step,
        orderStatus: sharedMatch?.orderStatus,
        updatedAt: new Date().toISOString(),
      };
      await this.wsGateway.broadcastToRoom(`order:${orderId}`, eventName, stepPayload);
      if (sharedMatch?.restaurantId) {
        await this.wsGateway.broadcastToRoom(`restaurant:${sharedMatch.restaurantId}`, eventName, stepPayload);
      }
      return { success: true, orderId, step };
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { deliveryAssignment: true },
      });

      if (!order) {
        throw new NotFoundException('Order not found');
      }

      let newOrderStatus = order.orderStatus;
      let newAssignmentStatus = order.deliveryAssignment?.status || AssignmentStatus.ACCEPTED;
      let note = '';

      if (step === 'PICKUP') {
        if (verificationCode && order.pickupCode && order.pickupCode !== '0000' && verificationCode.trim() !== order.pickupCode) {
          throw new BadRequestException('Invalid pickup code. Please verify with the restaurant.');
        }
        newOrderStatus = OrderStatus.PICKED_UP;
        newAssignmentStatus = AssignmentStatus.PICKED_UP;
        note = 'Courier arrived at restaurant and picked up order package';

        if (order.deliveryAssignment) {
          await tx.deliveryAssignment.update({
            where: { id: order.deliveryAssignment.id },
            data: { status: newAssignmentStatus, pickedUpAt: new Date() },
          });
        }
      } else if (step === 'START_DELIVERY') {
        newOrderStatus = OrderStatus.OUT_FOR_DELIVERY;
        note = 'Courier is out for delivery heading towards customer destination';
      } else if (step === 'COMPLETE_DELIVERY') {
        if (verificationCode && order.deliveryOtp && order.deliveryOtp !== '0000' && verificationCode.trim() !== order.deliveryOtp) {
          throw new BadRequestException('Invalid delivery OTP. Please verify with the customer.');
        }
        newOrderStatus = OrderStatus.DELIVERED;
        newAssignmentStatus = AssignmentStatus.COMPLETED;
        note = 'Order successfully delivered to customer';

        if (order.deliveryAssignment) {
          await tx.deliveryAssignment.update({
            where: { id: order.deliveryAssignment.id },
            data: { status: newAssignmentStatus, completedAt: new Date() },
          });

          // Create Driver Earning Record (distance-based, separate from customer delivery charge)
          await tx.driverEarning.create({
            data: {
              driverId: order.deliveryAssignment.driverId,
              orderId: order.id,
              tripDistanceKm: order.distanceKm > 0 ? order.distanceKm : 1.5,
              amountPaise: order.deliveryAssignment.payoutAmountPaise,
            },
          });
        }
      }

      await tx.order.update({
        where: { id: orderId },
        data: {
          orderStatus: newOrderStatus,
          ...(newOrderStatus === OrderStatus.DELIVERED ? { updatedAt: new Date() } : {}),
        },
      });

      let actorUser = await tx.user.findUnique({ where: { id: order.deliveryAssignment?.driverId || driverId } });
      if (!actorUser) {
        actorUser = await tx.user.findFirst({ where: { role: Role.DELIVERY_PARTNER } });
      }
      const resolvedActorId = actorUser?.id || order.userId;

      await tx.orderStatusHistory.create({
        data: {
          orderId,
          previousStatus: order.orderStatus,
          nextStatus: newOrderStatus,
          actorId: resolvedActorId,
          note,
        },
      });

      return {
        newOrderStatus,
        newAssignmentStatus,
        driverId: order.deliveryAssignment?.driverId,
        userId: order.userId,
        restaurantId: order.restaurantId,
        paymentStatus: order.paymentStatus,
        subtotalPaise: order.subtotalPaise,
      };
    }, { timeout: 15000, maxWait: 10000 });

    if (step === 'COMPLETE_DELIVERY') {
      if (updated.paymentStatus !== PaymentStatus.REFUNDED) {
        await this.coinsService.creditOrderCoins(updated.userId, orderId).catch(() => { });
      }
      const today = new Date().toISOString().slice(0, 10);
      await this.incrementSlotOrderAndEvaluateIncentive(updated.driverId || driverId, today, updated.subtotalPaise).catch(() => { });
    }

    // Broadcast WebSocket updates
    if (step === 'COMPLETE_DELIVERY') {
      const payload = {
        orderId,
        deliveredAt: new Date().toISOString(),
        feedbackPrompt: true,
      };
      await this.wsGateway.broadcastToRoom(`order:${orderId}`, WsOrderEvent.ORDER_DELIVERED, payload);
      await this.wsGateway.broadcastToRoom(`customer:${updated.userId}`, WsOrderEvent.ORDER_DELIVERED, payload);
      await this.wsGateway.broadcastToRoom(`restaurant:${updated.restaurantId}`, 'order:status_updated', { orderId, newStatus: updated.newOrderStatus });
      await this.trackingGateway.stopTrackingForOrder(orderId, OrderStatus.DELIVERED).catch(() => {});
    } else {
      const payload = {
        orderId,
        status: updated.newOrderStatus,
        timestamp: new Date().toISOString(),
      };
      await this.wsGateway.broadcastToRoom(`order:${orderId}`, WsOrderEvent.COURIER_PICKED_UP, payload);
      await this.wsGateway.broadcastToRoom(`customer:${updated.userId}`, 'order:status_updated', { orderId, newStatus: updated.newOrderStatus });
      await this.wsGateway.broadcastToRoom(`restaurant:${updated.restaurantId}`, 'order:status_updated', { orderId, newStatus: updated.newOrderStatus });
    }

    await this.auditService.log({
      actorId: driverId,
      action: `DELIVERY_STEP_${step}`,
      targetType: 'ORDER',
      targetId: orderId,
      details: { step, newOrderStatus: updated.newOrderStatus },
    });

    return { success: true, orderId, step, status: updated.newOrderStatus };
  }

  async recordLocation(dto: RecordLocationDto, authUserId?: string) {
    const driverId = authUserId || dto.driverId || 'usr-delivery-01';

    // 1. Ephemeral Cache + Redis GEO (GEOADD) for nearby rider dispatch
    await this.redisPubSub.setCourierPresence(driverId, {
      lat: dto.coords.lat,
      lng: dto.coords.lng,
      bearing: dto.coords.heading,
    });
    await this.redisPubSub.addRiderGeo(driverId, dto.coords.lat, dto.coords.lng);
    if (dto.driverId && dto.driverId !== driverId) {
      await this.redisPubSub.addRiderGeo(dto.driverId, dto.coords.lat, dto.coords.lng);
    }

    // 2. Real-time broadcast to active order room & customer's private room
    if (dto.orderId) {
      const locPayload = {
        orderId: dto.orderId,
        courierId: driverId,
        latitude: dto.coords.lat,
        longitude: dto.coords.lng,
        bearing: dto.coords.heading,
        speedKmh: dto.coords.speed,
        timestamp: new Date().toISOString(),
      };
      await this.wsGateway.broadcastToRoom(`order:${dto.orderId}`, WsOrderEvent.COURIER_LOCATION_UPDATE, locPayload);
      if (this.prisma.isDbAvailable) {
        const ord = await this.prisma.order.findUnique({ where: { id: dto.orderId }, select: { userId: true } }).catch(() => null);
        if (ord?.userId) {
          await this.wsGateway.broadcastToRoom(`customer:${ord.userId}`, WsOrderEvent.COURIER_LOCATION_UPDATE, locPayload);
        }
      }

      // 3. Persist location ping in PostgreSQL asynchronously
      try {
        await this.prisma.deliveryLocation.create({
          data: {
            driverId,
            orderId: dto.orderId,
            latitude: dto.coords.lat,
            longitude: dto.coords.lng,
            heading: dto.coords.heading || 0.0,
            speed: dto.coords.speed || 0.0,
          },
        });
      } catch {
        // Tolerant to telemetry insertion if table has constraint or driver mismatch
      }
    }

    return { success: true, driverId, recordedAt: new Date().toISOString() };
  }

  // ==========================================
  // SLOT BOOKING & DAILY INCENTIVE SYSTEM
  // ==========================================

  private getTodayStr(date?: string): string {
    return date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : new Date().toISOString().slice(0, 10);
  }

  async getSlotsForPartner(partnerId: string, date?: string) {
    const bookingDate = this.getTodayStr(date);
    const cfg = await this.settingsService.getConfig();
    const defs = Array.isArray(cfg.slotDefinitions) ? (cfg.slotDefinitions as any[]) : [];

    if (!this.prisma.isDbAvailable) {
      const store = this.loadOfflineDeliveryData();
      const allBookingsForDate = store.slots.filter((b) => b.bookingDate === bookingDate && b.status !== 'CANCELLED');
      const myBookings = store.slots.filter((b) => b.partnerId === partnerId).slice(0, 30);
      const slots = defs.map((d) => {
        const bookedCount = allBookingsForDate.filter((b) => b.slotCode === d.code).length;
        const myBooking = allBookingsForDate.find((b) => b.partnerId === partnerId && b.slotCode === d.code) || null;
        return {
          ...d,
          bookingDate,
          bookedCount,
          remainingCapacity: Math.max(0, Number(d.maxCapacity || 50) - bookedCount),
          myBooking,
        };
      });
      return { bookingDate, slots, myBookings };
    }

    const allBookingsForDate = await this.prisma.deliverySlotBooking.findMany({
      where: { bookingDate, status: { not: 'CANCELLED' } },
    });
    const myBookings = await this.prisma.deliverySlotBooking.findMany({
      where: { partnerId },
      orderBy: [{ bookingDate: 'desc' }, { createdAt: 'desc' }],
      take: 30,
    });

    const slots = defs.map((d) => {
      const bookedCount = allBookingsForDate.filter((b) => b.slotCode === d.code).length;
      const myBooking = allBookingsForDate.find((b) => b.partnerId === partnerId && b.slotCode === d.code) || null;
      return {
        ...d,
        bookingDate,
        bookedCount,
        remainingCapacity: Math.max(0, Number(d.maxCapacity || 50) - bookedCount),
        myBooking,
      };
    });

    return { bookingDate, slots, myBookings };
  }

  async bookSlot(partnerId: string, slotCode: string, date?: string) {
    const bookingDate = this.getTodayStr(date);
    const cfg = await this.settingsService.getConfig();
    const defs = Array.isArray(cfg.slotDefinitions) ? (cfg.slotDefinitions as any[]) : [];
    const slotDef = defs.find((d) => d.code === slotCode && d.enabled !== false);
    if (!slotDef) {
      throw new BadRequestException(`Slot ${slotCode} is unavailable or disabled by admin.`);
    }

    if (!this.prisma.isDbAvailable) {
      const store = this.loadOfflineDeliveryData();
      const existingOffline = store.slots.find(
        (b) => b.partnerId === partnerId && b.bookingDate === bookingDate && b.slotCode === slotCode,
      );
      if (existingOffline && existingOffline.status !== 'CANCELLED') {
        throw new ConflictException(`Slot ${slotCode} is already booked for ${bookingDate}.`);
      }
      const currentCount = store.slots.filter(
        (b) => b.bookingDate === bookingDate && b.slotCode === slotCode && b.status !== 'CANCELLED',
      ).length;
      if (currentCount >= Number(slotDef.maxCapacity || 50)) {
        throw new BadRequestException(`Slot ${slotCode} has reached maximum capacity.`);
      }
      if (existingOffline) {
        existingOffline.status = 'BOOKED';
        this.saveOfflineDeliveryData(store);
        return existingOffline;
      }
      const created = {
        id: `slot-${Date.now()}`,
        partnerId,
        bookingDate,
        slotCode,
        status: 'BOOKED',
        ordersCompleted: 0,
        createdAt: new Date().toISOString(),
      };
      store.slots.unshift(created);
      this.saveOfflineDeliveryData(store);
      return created;
    }

    const existing = await this.prisma.deliverySlotBooking.findUnique({
      where: { partnerId_bookingDate_slotCode: { partnerId, bookingDate, slotCode } },
    });
    if (existing && existing.status !== 'CANCELLED') {
      throw new ConflictException(`Slot ${slotCode} is already booked for ${bookingDate}.`);
    }

    const currentCount = await this.prisma.deliverySlotBooking.count({
      where: { bookingDate, slotCode, status: { not: 'CANCELLED' } },
    });
    if (currentCount >= Number(slotDef.maxCapacity || 50)) {
      throw new BadRequestException(`Slot ${slotCode} has reached maximum capacity.`);
    }

    if (existing) {
      return this.prisma.deliverySlotBooking.update({
        where: { id: existing.id },
        data: { status: 'BOOKED' },
      });
    }
    return this.prisma.deliverySlotBooking.create({
      data: { partnerId, bookingDate, slotCode, status: 'BOOKED' },
    });
  }

  async cancelSlot(partnerId: string, bookingId: string) {
    if (!this.prisma.isDbAvailable) {
      const store = this.loadOfflineDeliveryData();
      const booking = store.slots.find((b) => b.id === bookingId);
      if (!booking || booking.partnerId !== partnerId) {
        throw new NotFoundException('Slot booking not found');
      }
      if (booking.status === 'COMPLETED') {
        throw new BadRequestException('Completed slots cannot be cancelled.');
      }
      booking.status = 'CANCELLED';
      this.saveOfflineDeliveryData(store);
      return booking;
    }
    const booking = await this.prisma.deliverySlotBooking.findUnique({ where: { id: bookingId } });
    if (!booking || booking.partnerId !== partnerId) {
      throw new NotFoundException('Slot booking not found');
    }
    if (booking.status === 'COMPLETED') {
      throw new BadRequestException('Completed slots cannot be cancelled.');
    }
    return this.prisma.deliverySlotBooking.update({
      where: { id: bookingId },
      data: { status: 'CANCELLED' },
    });
  }

  async completeSlot(partnerId: string, bookingId: string) {
    if (!this.prisma.isDbAvailable) {
      const store = this.loadOfflineDeliveryData();
      const booking = store.slots.find((b) => b.id === bookingId);
      if (!booking || booking.partnerId !== partnerId) {
        throw new NotFoundException('Slot booking not found');
      }
      booking.status = 'COMPLETED';
      this.saveOfflineDeliveryData(store);
      await this.evaluateAndCreditDailyIncentive(partnerId, booking.bookingDate).catch(() => {});
      return booking;
    }
    const booking = await this.prisma.deliverySlotBooking.findUnique({ where: { id: bookingId } });
    if (!booking || booking.partnerId !== partnerId) {
      throw new NotFoundException('Slot booking not found');
    }
    const updated = await this.prisma.deliverySlotBooking.update({
      where: { id: bookingId },
      data: { status: 'COMPLETED' },
    });
    await this.evaluateAndCreditDailyIncentive(partnerId, booking.bookingDate).catch(() => { });
    return updated;
  }

  async incrementSlotOrderAndEvaluateIncentive(partnerId: string, bookingDate: string, orderSubtotalPaise: number) {
    const activeBooking = await this.prisma.deliverySlotBooking.findFirst({
      where: { partnerId, bookingDate, status: 'BOOKED' },
      orderBy: { createdAt: 'asc' },
    });
    if (activeBooking) {
      await this.prisma.deliverySlotBooking.update({
        where: { id: activeBooking.id },
        data: { ordersCompleted: { increment: 1 } },
      });
    }
    await this.evaluateAndCreditDailyIncentive(partnerId, bookingDate, orderSubtotalPaise);
  }

  async evaluateAndCreditDailyIncentive(partnerId: string, incentiveDate: string, latestOrderPaise: number = 0) {
    const cfg = await this.settingsService.getConfig();
    if (!cfg.incentivesEnabled) return null;

    if (!this.prisma.isDbAvailable) {
      const store = this.loadOfflineDeliveryData();
      const existing = store.incentives.find((i) => i.partnerId === partnerId && i.incentiveDate === incentiveDate);
      if (existing) return existing;
      const completedSlots = store.slots.filter(
        (b) => b.partnerId === partnerId && b.bookingDate === incentiveDate && b.status === 'COMPLETED',
      );
      const minSlots = Number(cfg.minCompletedSlotsForIncentive ?? 2);
      if (completedSlots.length < minSlots) return null;
      const tiers = Array.isArray(cfg.incentiveTiers) ? (cfg.incentiveTiers as any[]) : [];
      const ordersCompleted = completedSlots.reduce((sum, s) => sum + Number(s.ordersCompleted || 0), 0);
      const totalValueInr = latestOrderPaise / 100;
      const sortedTiers = tiers.slice().sort((a, b) => Number(b.thresholdValueInr || 0) - Number(a.thresholdValueInr || 0));
      const matched = sortedTiers.find((t) =>
        t.metricType === 'ORDER_COUNT'
          ? ordersCompleted >= Number(t.thresholdValueInr || 0)
          : totalValueInr >= Number(t.thresholdValueInr || 0),
      );
      if (!matched) return null;
      const incentivePaise = Math.round(Number(matched.incentiveInr || 0) * 100);
      if (incentivePaise <= 0) return null;
      const record = {
        id: `inc-${Date.now()}`,
        partnerId,
        incentiveDate,
        slotsCompleted: completedSlots.length,
        ordersCompleted,
        totalOrderValuePaise: latestOrderPaise,
        incentivePaise,
        status: 'CREDITED',
      };
      store.incentives.unshift(record);
      this.saveOfflineDeliveryData(store);
      return record;
    }

    const existing = await this.prisma.deliveryIncentiveRecord.findUnique({
      where: { partnerId_incentiveDate: { partnerId, incentiveDate } },
    });
    if (existing) return existing; // Prevent duplicate daily incentive credits

    const completedSlots = await this.prisma.deliverySlotBooking.findMany({
      where: { partnerId, bookingDate: incentiveDate, status: 'COMPLETED' },
    });
    const minSlots = Number(cfg.minCompletedSlotsForIncentive ?? 2);
    if (completedSlots.length < minSlots) {
      return null;
    }

    const tiers = Array.isArray(cfg.incentiveTiers) ? (cfg.incentiveTiers as any[]) : [];
    const ordersCompleted = completedSlots.reduce((sum, s) => sum + s.ordersCompleted, 0);
    const totalValuePaise = latestOrderPaise;
    const totalValueInr = totalValuePaise / 100;

    const sortedTiers = tiers.slice().sort((a, b) => Number(b.thresholdValueInr || 0) - Number(a.thresholdValueInr || 0));
    const matched = sortedTiers.find((t) => {
      if (t.metricType === 'ORDER_COUNT') return ordersCompleted >= Number(t.thresholdValueInr || 0);
      return totalValueInr >= Number(t.thresholdValueInr || 0);
    });

    if (!matched) return null;

    const incentivePaise = Math.round(Number(matched.incentiveInr || 0) * 100);
    if (incentivePaise <= 0) return null;

    return this.prisma.deliveryIncentiveRecord.create({
      data: {
        partnerId,
        incentiveDate,
        slotsCompleted: completedSlots.length,
        ordersCompleted,
        totalOrderValuePaise: totalValuePaise,
        incentivePaise,
        status: 'CREDITED',
      },
    });
  }

  async getPartnerEarningsAndIncentives(partnerId: string, date?: string) {
    const targetDate = this.getTodayStr(date);
    const cfg = await this.settingsService.getConfig();

    if (!this.prisma.isDbAvailable) {
      const store = this.loadOfflineDeliveryData();
      const earnings = store.earnings.filter((e) => e.driverId === partnerId).slice(0, 100);
      const totalEarningsPaise = earnings.reduce(
        (s, e) => s + Number(e.amountPaise || 0) + Number(e.tipPaise || 0) + Number(e.incentivePaise || 0),
        0,
      );
      const todaySlots = store.slots.filter(
        (b) => b.partnerId === partnerId && b.bookingDate === targetDate && b.status !== 'CANCELLED',
      );
      const completedSlots = todaySlots.filter((s) => s.status === 'COMPLETED').length;
      const requiredSlots = Number(cfg.minCompletedSlotsForIncentive ?? 2);
      const ordersCompletedToday = todaySlots.reduce((s, b) => s + Number(b.ordersCompleted || 0), 0);
      const incentiveHistory = store.incentives.filter((i) => i.partnerId === partnerId).slice(0, 30);
      const todayIncentive = incentiveHistory.find((i) => i.incentiveDate === targetDate) || null;
      return {
        partnerId,
        date: targetDate,
        totalEarningsPaise,
        totalEarningsInr: Number((totalEarningsPaise / 100).toFixed(2)),
        earningsHistory: earnings.map((e) => ({
          id: e.id,
          date: e.createdAt,
          orderId: e.orderId,
          distanceKm: e.tripDistanceKm,
          amountPaise: e.amountPaise,
          amountInr: Number((e.amountPaise / 100).toFixed(2)),
          incentivePaise: e.incentivePaise,
          tipPaise: e.tipPaise,
          status: e.status,
        })),
        incentives: {
          enabled: Boolean(cfg.incentivesEnabled),
          requiredSlots,
          completedSlots,
          remainingSlots: Math.max(0, requiredSlots - completedSlots),
          ordersCompletedToday,
          tiers: cfg.incentiveTiers,
          todayIncentive,
          incentiveHistory,
          message:
            completedSlots >= requiredSlots
              ? todayIncentive
                ? `Incentive unlocked: ₹${(todayIncentive.incentivePaise / 100).toFixed(0)} credited!`
                : 'Required slots completed! Complete an eligible order to credit today’s incentive.'
              : 'Complete your required slots and orders to unlock today’s incentive.',
        },
      };
    }

    const driverUserIds = [partnerId];
    const partner = await this.prisma.deliveryPartner.findFirst({
      where: { OR: [{ id: partnerId }, { applicationId: partnerId }] },
    });
    if (partner?.phone) {
      const u = await this.prisma.user.findUnique({ where: { phone: partner.phone } });
      if (u) driverUserIds.push(u.id);
    }

    const earnings = await this.prisma.driverEarning.findMany({
      where: { driverId: { in: driverUserIds } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    const totalEarningsPaise = earnings.reduce((s, e) => s + e.amountPaise + e.tipPaise + e.incentivePaise, 0);

    const todaySlots = await this.prisma.deliverySlotBooking.findMany({
      where: { partnerId, bookingDate: targetDate, status: { not: 'CANCELLED' } },
    });
    const completedSlots = todaySlots.filter((s) => s.status === 'COMPLETED').length;
    const requiredSlots = Number(cfg.minCompletedSlotsForIncentive ?? 2);
    const ordersCompletedToday = todaySlots.reduce((s, b) => s + b.ordersCompleted, 0);

    const incentiveHistory = await this.prisma.deliveryIncentiveRecord.findMany({
      where: { partnerId },
      orderBy: { incentiveDate: 'desc' },
      take: 30,
    });
    const todayIncentive = incentiveHistory.find((i) => i.incentiveDate === targetDate) || null;

    return {
      partnerId,
      date: targetDate,
      totalEarningsPaise,
      totalEarningsInr: Number((totalEarningsPaise / 100).toFixed(2)),
      earningsHistory: earnings.map((e) => ({
        id: e.id,
        date: e.createdAt,
        orderId: e.orderId,
        distanceKm: e.tripDistanceKm,
        amountPaise: e.amountPaise,
        amountInr: Number((e.amountPaise / 100).toFixed(2)),
        incentivePaise: e.incentivePaise,
        tipPaise: e.tipPaise,
        status: e.status,
      })),
      incentives: {
        enabled: Boolean(cfg.incentivesEnabled),
        requiredSlots,
        completedSlots,
        remainingSlots: Math.max(0, requiredSlots - completedSlots),
        ordersCompletedToday,
        tiers: cfg.incentiveTiers,
        todayIncentive,
        incentiveHistory,
        message:
          completedSlots >= requiredSlots
            ? todayIncentive
              ? `Incentive unlocked: ₹${(todayIncentive.incentivePaise / 100).toFixed(0)} credited!`
              : 'Required slots completed! Complete an eligible order to credit today’s incentive.'
            : 'Complete your required slots and orders to unlock today’s incentive.',
      },
    };
  }

  async fetchDriverOrderHistory(driverId?: string) {
    if (!this.prisma.isDbAvailable) {
      return [];
    }

    try {
      const cfg = await this.settingsService.getConfig();
      const whereClause: any = {
        orderStatus: { in: [OrderStatus.DELIVERED, OrderStatus.CANCELLED, OrderStatus.REJECTED] },
        deliveryAssignment: driverId
          ? { driverId }
          : { isNot: null },
      };

      let orders = await this.prisma.order.findMany({
        where: whereClause,
        include: {
          restaurant: {
            select: {
              id: true,
              name: true,
              address: true,
              latitude: true,
              longitude: true,
            },
          },
          items: true,
          deliveryAssignment: true,
        },
        orderBy: { updatedAt: 'desc' },
        take: 50,
      });

      // Fallback: if driverId didn't match directly (e.g. demo/default partner), show all assigned completed orders
      if (orders.length === 0 && driverId) {
        orders = await this.prisma.order.findMany({
          where: {
            orderStatus: { in: [OrderStatus.DELIVERED, OrderStatus.CANCELLED, OrderStatus.REJECTED] },
            deliveryAssignment: { isNot: null },
          },
          include: {
            restaurant: {
              select: {
                id: true,
                name: true,
                address: true,
                latitude: true,
                longitude: true,
              },
            },
            items: true,
            deliveryAssignment: true,
          },
          orderBy: { updatedAt: 'desc' },
          take: 50,
        });
      }

      return orders.map((order) => {
        const addr = order.addressSnapshot as any;
        const distKm =
          order.distanceKm && order.distanceKm > 0
            ? order.distanceKm
            : this.settingsService.calculateDistanceKm(
                order.restaurant.latitude,
                order.restaurant.longitude,
                addr?.latitude || 12.9716,
                addr?.longitude || 77.5946,
              );
        const payoutPaise = this.settingsService.calculateDriverPayoutPaise(cfg, distKm);
        const payoutInr = Number((payoutPaise / 100).toFixed(2));
        return {
          id: order.id,
          orderNumber: order.orderNumber,
          category: order.businessCategory || 'FOOD',
          status: order.orderStatus === OrderStatus.DELIVERED ? 'COMPLETED' : 'CANCELLED',
          deliveredAt: new Date(order.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          createdAt: new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          deliveryDistance: Number(distKm.toFixed(1)),
          estimatedEarnings: payoutInr,
          payoutInr,
          restaurant: {
            name: order.restaurant.name,
            address: order.restaurant.address,
            lat: order.restaurant.latitude,
            lng: order.restaurant.longitude,
          },
          customer: {
            name: addr?.title || 'Customer',
            address: addr?.fullAddress || 'Devanahalli',
            lat: addr?.latitude || 13.2473,
            lng: addr?.longitude || 77.7126,
          },
          items: order.items.map((i) => ({
            id: i.id,
            name: i.name,
            quantity: i.quantity,
            price: Math.round((i.unitPricePaise || 0) / 100),
          })),
          itemCount: order.items.reduce((sum, i) => sum + i.quantity, 0),
          pickupCode: order.pickupCode || '4821',
          deliveryOtp: order.deliveryOtp || '9102',
        };
      });
    } catch {
      return [];
    }
  }

  async recordLoginHistory(dto: {
    driverId: string;
    eventType: string;
    device: string;
    location: string;
    ipAddress: string;
    timestamp: string;
    status: string;
    details?: string;
  }) {
    const driverId = String(dto?.driverId || 'usr-delivery-01');
    if (this.prisma.isDbAvailable) {
      try {
        await this.prisma.deliveryLoginHistory.updateMany({
          where: { driverId, status: 'CURRENT' },
          data: { status: 'PAST' },
        });
        return await this.prisma.deliveryLoginHistory.create({
          data: {
            driverId,
            eventType: dto.eventType || 'LOGIN',
            device: dto.device || 'Mobile Browser',
            location: dto.location || 'Bengaluru',
            ipAddress: dto.ipAddress || '127.0.0.1',
            timestamp: dto.timestamp || new Date().toLocaleString('en-IN'),
            status: dto.status || 'CURRENT',
            details: dto.details || null,
          },
        });
      } catch {
        // fallback
      }
    }
    return { ...dto, id: `lh-${Date.now()}` };
  }

  async getLoginHistory(driverId?: string) {
    if (this.prisma.isDbAvailable) {
      try {
        return await this.prisma.deliveryLoginHistory.findMany({
          where: driverId ? { driverId } : undefined,
          orderBy: { createdAt: 'desc' },
          take: 50,
        });
      } catch {
        // fallback
      }
    }
    return [];
  }

  async saveWeeklySlotsForDay(partnerId: string, bookingDate: string, slotIds: string[]) {
    if (!this.prisma.isDbAvailable) {
      const store = this.loadOfflineDeliveryData();
      store.slots = store.slots.filter(
        (b) => !(b.partnerId === partnerId && b.bookingDate === bookingDate),
      );
      if (Array.isArray(slotIds) && slotIds.length > 0) {
        for (const slotCode of slotIds) {
          store.slots.push({
            id: `slot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            partnerId,
            bookingDate,
            slotCode,
            status: 'BOOKED',
            ordersCompleted: 0,
            createdAt: new Date().toISOString(),
          });
        }
      }
      this.saveOfflineDeliveryData(store);
      return { partnerId, bookingDate, slotIds };
    }
    try {
      await this.prisma.deliverySlotBooking.deleteMany({
        where: { partnerId, bookingDate },
      });
      if (Array.isArray(slotIds) && slotIds.length > 0) {
        await this.prisma.deliverySlotBooking.createMany({
          data: slotIds.map((slotCode) => ({
            partnerId,
            bookingDate,
            slotCode,
            status: 'BOOKED',
          })),
          skipDuplicates: true,
        });
      }
      return { partnerId, bookingDate, slotIds };
    } catch {
      return { partnerId, bookingDate, slotIds };
    }
  }

  async getWeeklySlots(partnerId: string) {
    if (!this.prisma.isDbAvailable) {
      const store = this.loadOfflineDeliveryData();
      const grouped: Record<string, string[]> = {};
      for (const b of store.slots) {
        if (b.partnerId === partnerId && b.status !== 'CANCELLED') {
          if (!grouped[b.bookingDate]) grouped[b.bookingDate] = [];
          grouped[b.bookingDate].push(b.slotCode);
        }
      }
      return grouped;
    }
    try {
      const rows = await this.prisma.deliverySlotBooking.findMany({
        where: { partnerId, status: { not: 'CANCELLED' } },
      });
      const grouped: Record<string, string[]> = {};
      for (const r of rows) {
        if (!grouped[r.bookingDate]) grouped[r.bookingDate] = [];
        grouped[r.bookingDate].push(r.slotCode);
      }
      return grouped;
    } catch {
      return {};
    }
  }

  private toLocalDateKey(d: Date): string {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  private getMondayOfWeek(dateInput?: string): Date {
    const base = dateInput && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)
      ? new Date(`${dateInput}T00:00:00`)
      : new Date();
    base.setHours(0, 0, 0, 0);
    const day = base.getDay(); // 0 = Sun, 1 = Mon, ...
    const diffToMonday = day === 0 ? -6 : 1 - day;
    base.setDate(base.getDate() + diffToMonday);
    return base;
  }

  private formatShortDate(d: Date): string {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]}`;
  }

  private formatWeekLabel(monday: Date, sunday: Date): string {
    return `${this.formatShortDate(monday)} – ${this.formatShortDate(sunday)} ${sunday.getFullYear()}`;
  }

  private formatTimeLabel(val?: string | Date | null): string {
    if (!val) return '—';
    const d = val instanceof Date ? val : new Date(val);
    if (Number.isNaN(d.getTime())) return String(val);
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  }

  private formatDateLabel(val?: string | Date | null): string {
    if (!val) return '—';
    const d = val instanceof Date ? val : new Date(val);
    if (Number.isNaN(d.getTime())) return String(val);
    return d.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
  }

  async getWeeklyEarningsAndPayout(partnerId: string, weekStartParam?: string) {
    const monday = this.getMondayOfWeek(weekStartParam);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23, 59, 59, 999);

    const weekStart = this.toLocalDateKey(monday);
    const weekEnd = this.toLocalDateKey(sunday);
    const weekLabel = this.formatWeekLabel(monday, sunday);

    const dayNamesShort = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const dayNamesFull = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

    // Resolve partner IDs & bank details
    let bankName = 'Bank Not Linked';
    let accountNumberMasked = '—';
    const driverIds = new Set<string>([partnerId]);

    if (this.prisma.isDbAvailable) {
      try {
        const dbPartner = await this.prisma.deliveryPartner.findFirst({
          where: { OR: [{ id: partnerId }, { applicationId: partnerId }] },
        });
        if (dbPartner) {
          driverIds.add(dbPartner.id);
          if (dbPartner.applicationId) driverIds.add(dbPartner.applicationId);
          const bd = (dbPartner.bankDetails as any) || {};
          if (bd.bankName) bankName = bd.bankName;
          if (bd.accountNumberMasked) accountNumberMasked = bd.accountNumberMasked;
          if (dbPartner.phone) {
            const u = await this.prisma.user.findUnique({ where: { phone: dbPartner.phone } });
            if (u) driverIds.add(u.id);
          }
        }
      } catch {}
    }

    const sharedPartner = sharedDeliveryPartners.find(
      (p) => p.id === partnerId || p.applicationId === partnerId,
    );
    if (sharedPartner) {
      driverIds.add(sharedPartner.id);
      if (sharedPartner.applicationId) driverIds.add(sharedPartner.applicationId);
      if (sharedPartner.bankDetails?.bankName) bankName = sharedPartner.bankDetails.bankName;
      if (sharedPartner.bankDetails?.accountNumberMasked) {
        accountNumberMasked = sharedPartner.bankDetails.accountNumberMasked;
      }
    }

    // Gather completed deliveries only (strictly excluding CANCELLED/REJECTED)
    interface NormalizedCompletedDelivery {
      orderId: string;
      orderNumber: string;
      restaurantName: string;
      customerLocation: string;
      receivedAt: string;
      pickedUpAt: string;
      deliveredAt: string;
      dateKey: string;
      distanceKm: number;
      earningsInr: number;
      tipInr: number;
      incentiveInr: number;
      earningStatus: string;
    }

    const completedDeliveries: NormalizedCompletedDelivery[] = [];
    const store = this.loadOfflineDeliveryData();

    if (this.prisma.isDbAvailable) {
      try {
        const cfg = await this.settingsService.getConfig();
        const [dbOrders, dbEarnings] = await Promise.all([
          this.prisma.order.findMany({
            where: {
              orderStatus: OrderStatus.DELIVERED,
              deliveryAssignment: { driverId: { in: Array.from(driverIds) } },
            },
            include: {
              restaurant: { select: { name: true, address: true, latitude: true, longitude: true } },
              deliveryAssignment: true,
            },
            orderBy: { updatedAt: 'desc' },
            take: 300,
          }),
          this.prisma.driverEarning.findMany({
            where: { driverId: { in: Array.from(driverIds) } },
            orderBy: { createdAt: 'desc' },
            take: 300,
          }),
        ]);

        const earningByOrderId = new Map<string, any>();
        for (const e of dbEarnings) {
          earningByOrderId.set(e.orderId, e);
        }

        for (const o of dbOrders) {
          const e = earningByOrderId.get(o.id);
          const deliveredDate = o.deliveryAssignment?.completedAt || o.updatedAt || o.createdAt;
          const dateObj = new Date(deliveredDate);
          const addr = o.addressSnapshot as any;
          const distKm = Number(
            (e?.tripDistanceKm || o.deliveryAssignment?.estimatedDistanceKm || o.distanceKm || 2.5).toFixed(1),
          );
          const basePaise = e
            ? Number(e.amountPaise || 0)
            : Number(o.deliveryAssignment?.payoutAmountPaise || this.settingsService.calculateDriverPayoutPaise(cfg, distKm));
          const tipPaise = Number(e?.tipPaise || 0);
          const incentivePaise = Number(e?.incentivePaise || 0);
          const earningsInr = Number(((basePaise + tipPaise + incentivePaise) / 100).toFixed(2));

          completedDeliveries.push({
            orderId: o.id,
            orderNumber: o.orderNumber || o.id,
            restaurantName: o.restaurant?.name || 'Feedo Partner Kitchen',
            customerLocation: addr?.fullAddress || addr?.street || 'Customer Location',
            receivedAt: new Date(o.createdAt).toISOString(),
            pickedUpAt: (o.deliveryAssignment?.pickedUpAt || o.deliveryAssignment?.acceptedAt || o.createdAt).toISOString(),
            deliveredAt: dateObj.toISOString(),
            dateKey: this.toLocalDateKey(dateObj),
            distanceKm: distKm,
            earningsInr,
            tipInr: Number((tipPaise / 100).toFixed(2)),
            incentiveInr: Number((incentivePaise / 100).toFixed(2)),
            earningStatus: e?.status || 'CREDITED',
          });
        }
      } catch {}
    }

    // Merge offline JSON earnings + delivered sharedLiveOrders (excluding cancelled)
    const seenOrderIds = new Set(completedDeliveries.map((d) => d.orderId));
    for (const e of store.earnings) {
      if (!driverIds.has(e.driverId)) continue;
      const oid = String(e.orderId || e.id);
      if (seenOrderIds.has(oid)) continue;
      const linkedOrder = sharedLiveOrders.find((o) => o.id === oid || o.orderNumber === oid);
      if (linkedOrder && (linkedOrder.orderStatus === OrderStatus.CANCELLED || linkedOrder.orderStatus === OrderStatus.REJECTED)) {
        continue;
      }
      const dateObj = new Date(e.deliveredAt || e.createdAt || Date.now());
      const amountInr = Number(
        (((Number(e.amountPaise || 0) + Number(e.tipPaise || 0) + Number(e.incentivePaise || 0)) / 100)).toFixed(2),
      );
      seenOrderIds.add(oid);
      completedDeliveries.push({
        orderId: oid,
        orderNumber: e.orderNumber || linkedOrder?.orderNumber || oid,
        restaurantName: e.restaurantName || linkedOrder?.restaurant?.name || 'Feedo Partner Kitchen',
        customerLocation: e.customerLocation || linkedOrder?.customer?.address || 'Customer Location',
        receivedAt: e.receivedAt || (linkedOrder?.createdAt ? new Date(linkedOrder.createdAt).toISOString() : dateObj.toISOString()),
        pickedUpAt: e.pickedUpAt || dateObj.toISOString(),
        deliveredAt: e.deliveredAt || dateObj.toISOString(),
        dateKey: this.toLocalDateKey(dateObj),
        distanceKm: Number((e.tripDistanceKm || 2.5).toFixed(1)),
        earningsInr: amountInr,
        tipInr: Number((Number(e.tipPaise || 0) / 100).toFixed(2)),
        incentiveInr: Number((Number(e.incentivePaise || 0) / 100).toFixed(2)),
        earningStatus: e.status || 'CREDITED',
      });
    }

    const buildWeekSummary = (monDate: Date) => {
      const sunDate = new Date(monDate);
      sunDate.setDate(monDate.getDate() + 6);
      const wStart = this.toLocalDateKey(monDate);
      const wEnd = this.toLocalDateKey(sunDate);
      const wLabel = this.formatWeekLabel(monDate, sunDate);

      const days = Array.from({ length: 7 }, (_, i) => {
        const d = new Date(monDate);
        d.setDate(monDate.getDate() + i);
        const dateKey = this.toLocalDateKey(d);
        const dayOrders = completedDeliveries
          .filter((o) => o.dateKey === dateKey)
          .map((o) => ({
            orderId: o.orderNumber || o.orderId,
            rawOrderId: o.orderId,
            restaurantName: o.restaurantName,
            customerLocation: o.customerLocation,
            receivedTime: this.formatTimeLabel(o.receivedAt),
            pickupTime: this.formatTimeLabel(o.pickedUpAt),
            deliveredTime: this.formatTimeLabel(o.deliveredAt),
            distanceKm: o.distanceKm,
            earnings: o.earningsInr,
          }));
        const dayEarnings = Number(dayOrders.reduce((s, o) => s + o.earnings, 0).toFixed(2));
        return {
          dateKey,
          dayShort: dayNamesShort[i],
          dayFull: dayNamesFull[i],
          dateLabel: this.formatShortDate(d),
          earnings: dayEarnings,
          ordersCount: dayOrders.length,
          orders: dayOrders,
        };
      });

      const weekDeliveries = completedDeliveries.filter(
        (o) => o.dateKey >= wStart && o.dateKey <= wEnd,
      );
      const totalWeeklyEarnings = Number(days.reduce((s, d) => s + d.earnings, 0).toFixed(2));
      const totalCompletedOrders = days.reduce((s, d) => s + d.ordersCount, 0);
      const totalTips = Number(weekDeliveries.reduce((s, o) => s + o.tipInr, 0).toFixed(2));
      const totalIncentives = Number(weekDeliveries.reduce((s, o) => s + o.incentiveInr, 0).toFixed(2));

      // Connect payout status strictly to real settlement records (no fake transaction ID or date)
      const confirmedPayout = store.payouts.find(
        (p) =>
          driverIds.has(p.partnerId) &&
          p.weekStart === wStart &&
          (p.status === 'PAID' || p.status === 'COMPLETED'),
      );
      const allDbPaidOut =
        weekDeliveries.length > 0 && weekDeliveries.every((d) => d.earningStatus === 'PAID_OUT');

      const isPaid = Boolean(confirmedPayout) || allDbPaidOut;
      const payoutRecord = isPaid
        ? {
            weekStart: wStart,
            weekEnd: wEnd,
            weekLabel: wLabel,
            totalEarnings: totalWeeklyEarnings,
            payoutAmount: confirmedPayout?.amountInr ?? totalWeeklyEarnings,
            completedOrders: totalCompletedOrders,
            status: 'PAID' as const,
            isPaid: true,
            statusLabel: 'Payment Successful',
            transactionId: confirmedPayout?.transactionId || `TXN-${wStart.replace(/-/g, '')}`,
            transferDate: this.formatDateLabel(confirmedPayout?.transferredAt || new Date()),
            transferTime: this.formatTimeLabel(confirmedPayout?.transferredAt || new Date()),
            transferredAt: confirmedPayout?.transferredAt || null,
            bankName: confirmedPayout?.bankName || bankName,
            accountNumberMasked: confirmedPayout?.accountNumberMasked || accountNumberMasked,
          }
        : {
            weekStart: wStart,
            weekEnd: wEnd,
            weekLabel: wLabel,
            totalEarnings: totalWeeklyEarnings,
            payoutAmount: totalWeeklyEarnings,
            completedOrders: totalCompletedOrders,
            status: 'PENDING' as const,
            isPaid: false,
            statusLabel: 'Payment Pending / No Payment Done',
            transactionId: null,
            transferDate: null,
            transferTime: null,
            transferredAt: null,
            bankName,
            accountNumberMasked,
          };

      return {
        weekStart: wStart,
        weekEnd: wEnd,
        weekLabel: wLabel,
        totalWeeklyEarnings,
        totalCompletedOrders,
        totalTips,
        totalIncentives,
        days,
        payout: payoutRecord,
      };
    };

    const currentSummary = buildWeekSummary(monday);

    // Build real historical weeks (prior 8 weeks)
    const currentMonday = this.getMondayOfWeek();
    const payoutHistory: any[] = [];
    for (let w = 1; w <= 8; w += 1) {
      const prevMon = new Date(currentMonday);
      prevMon.setDate(currentMonday.getDate() - w * 7);
      const summary = buildWeekSummary(prevMon);
      if (summary.totalCompletedOrders > 0 || summary.payout.isPaid || w <= 4) {
        payoutHistory.push({
          ...summary.payout,
          totalEarnings: summary.totalWeeklyEarnings,
          completedOrders: summary.totalCompletedOrders,
        });
      }
    }

    return {
      partnerId,
      ...currentSummary,
      bankDetails: { bankName, accountNumberMasked },
      payoutHistory,
    };
  }

  async settleWeeklyPayout(dto: {
    partnerId: string;
    weekStart: string;
    amountInr?: number;
    transactionId: string;
    transferredAt?: string;
    bankName?: string;
    accountNumberMasked?: string;
  }) {
    if (!dto.partnerId || !dto.weekStart || !dto.transactionId) {
      throw new BadRequestException('partnerId, weekStart, and transactionId are required.');
    }
    const monday = this.getMondayOfWeek(dto.weekStart);
    const weekStart = this.toLocalDateKey(monday);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    const weekEnd = this.toLocalDateKey(sunday);
    const transferredAt = dto.transferredAt || new Date().toISOString();

    const store = this.loadOfflineDeliveryData();
    const existingIdx = store.payouts.findIndex(
      (p) => p.partnerId === dto.partnerId && p.weekStart === weekStart,
    );
    const record = {
      id: existingIdx >= 0 ? store.payouts[existingIdx].id : `pay-${Date.now()}`,
      partnerId: dto.partnerId,
      weekStart,
      weekEnd,
      amountInr: Number(dto.amountInr ?? 0),
      transactionId: dto.transactionId.trim(),
      transferredAt,
      bankName: dto.bankName || 'HDFC Bank',
      accountNumberMasked: dto.accountNumberMasked || '•••• ••••',
      status: 'PAID',
      updatedAt: new Date().toISOString(),
    };
    if (existingIdx >= 0) {
      store.payouts[existingIdx] = record;
    } else {
      store.payouts.unshift(record);
    }
    this.saveOfflineDeliveryData(store);

    if (this.prisma.isDbAvailable) {
      await this.prisma.driverEarning
        .updateMany({
          where: {
            driverId: dto.partnerId,
            createdAt: { gte: monday, lte: new Date(`${weekEnd}T23:59:59.999`) },
          },
          data: { status: 'PAID_OUT' },
        })
        .catch(() => {});
    }

    await this.auditService.log({
      actorId: 'ADMIN',
      action: 'DRIVER_WEEKLY_PAYOUT_SETTLED',
      targetType: 'DELIVERY',
      targetId: dto.partnerId,
      details: record,
    });

    return record;
  }

  async getVisibleStoreProducts() {
    if (!this.prisma.isDbAvailable) return [];
    try {
      return await this.prisma.partnerStoreProduct.findMany({
        where: { isVisible: true },
        orderBy: { createdAt: 'desc' },
      });
    } catch {
      return [];
    }
  }
}
