import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisPubSubService } from '../redis-pubsub/redis-pubsub.service';
import { OrderLifecycleGateway } from '../websockets/gateways/order-lifecycle.gateway';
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

@Injectable()
export class DeliveryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redisPubSub: RedisPubSubService,
    private readonly wsGateway: OrderLifecycleGateway,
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
    if (this.prisma.isDbAvailable) {
      try {
        const dbMatch = await this.prisma.deliveryPartner.findFirst({
          where: {
            OR: [
              { id: idOrAppId },
              { applicationId: idOrAppId },
              { phone: idOrAppId },
            ],
          },
        });
        if (dbMatch) {
          return {
            id: dbMatch.id,
            applicationId: dbMatch.applicationId,
            name: dbMatch.name,
            status: dbMatch.status,
            isOnline: dbMatch.isOnline,
          };
        }
      } catch {
        // Fallback to shared store
      }
    }

    const match = sharedDeliveryPartners.find(
      (p) => p.id === idOrAppId || p.applicationId === idOrAppId || p.phone === idOrAppId,
    );
    if (!match) {
      return null;
    }
    return {
      id: match.id,
      applicationId: match.applicationId,
      name: match.name,
      status: match.status,
      isOnline: match.isOnline,
    };
  }

  async setDutyStatus(dto: SetDutyStatusDto, authUserId?: string) {
    const driverId = authUserId || dto.driverId || 'usr-delivery-01';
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

  async fetchAvailableOffers(driverId: string = 'usr-delivery-01') {
    if (!this.prisma.isDbAvailable) {
      return this.getMockOffers();
    }

    try {
      // Notify riders only after the restaurant has accepted and finished preparing (READY_FOR_PICKUP)
      // Exclude stale/abandoned orders older than 2 hours so old test orders don't pop up on login
      const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
      const orders = await this.prisma.order.findMany({
        where: {
          orderStatus: OrderStatus.READY_FOR_PICKUP,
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
        take: 20,
      });

      if (orders && orders.length > 0) {
        const cfg = await this.settingsService.getConfig();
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
          return {
            id: order.id,
            orderId: order.id,
            orderNumber: order.orderNumber,
            category: order.businessCategory || 'FOOD',
            status: order.orderStatus,
            payoutPaise,
            payoutInr: Number((payoutPaise / 100).toFixed(2)),
            estimatedDistanceKm: distKm,
            estimatedDurationMin: Math.max(10, Math.round(distKm * 4)),
            restaurant: {
              name: order.restaurant.name,
              address: order.restaurant.address,
              lat: order.restaurant.latitude || 13.4355,
              lng: order.restaurant.longitude || 77.7270,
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
          };
        });
      }
      return [];
    } catch {
      // Offline / dev fallback when DB container is booting
    }

    return this.getMockOffers();
  }

  private getMockOffers() {
    const eligible = sharedLiveOrders.filter(
      (o) =>
        o.orderStatus === OrderStatus.READY_FOR_PICKUP &&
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

  async acceptOffer(orderId: string, driverId: string = 'usr-delivery-01') {
    const sharedMatch = sharedLiveOrders.find((o) => o.id === orderId || o.orderNumber === orderId);
    if (!this.prisma.isDbAvailable || sharedMatch) {
      if (sharedMatch) {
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
      await this.wsGateway.broadcastToRoom(`order:${orderId}`, WsOrderEvent.COURIER_ASSIGNED, {
        orderId,
        courierId: driverId,
        courierName: sharedMatch?.deliveryAssignment?.driverName || 'Arun Kumar (Express Rider)',
        courierPhone: sharedMatch?.deliveryAssignment?.driverPhone || '+91 98765 88991',
        payoutAmountPaise: 6500,
        assignedAt: new Date().toISOString(),
      });
      return { success: true, assignmentId: mockAssignmentId, orderId };
    }
    // 1. Concurrency-Safe Atomic Offer Acceptance using Prisma Transaction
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

      // Ensure driver user exists or fallback to system driver
      let driverUser = await tx.user.findUnique({ where: { id: driverId } });
      if (!driverUser) {
        driverUser = await tx.user.findFirst({ where: { role: Role.DELIVERY_PARTNER } });
      }

      const activeDriverId = driverUser?.id || order.userId;
      const cfg = await this.settingsService.getConfig();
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
    });

    // 2. Broadcast courier assigned event to Customer & Restaurant room
    await this.wsGateway.broadcastToRoom(`order:${orderId}`, WsOrderEvent.COURIER_ASSIGNED, {
      orderId,
      courierId: assignment.driverId,
      courierName: assignment.driver.fullName,
      courierPhone: assignment.driver.phone,
      payoutAmountPaise: assignment.payoutAmountPaise,
      assignedAt: new Date().toISOString(),
    });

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
        if (step === 'PICKUP') sharedMatch.orderStatus = OrderStatus.PICKED_UP;
        else if (step === 'START_DELIVERY') sharedMatch.orderStatus = OrderStatus.OUT_FOR_DELIVERY;
        else if (step === 'COMPLETE_DELIVERY') {
          sharedMatch.orderStatus = OrderStatus.DELIVERED;
          sharedMatch.paymentStatus = PaymentStatus.COMPLETED;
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

      await this.wsGateway.broadcastToRoom(`order:${orderId}`, eventName, {
        orderId,
        step,
        updatedAt: new Date().toISOString(),
      });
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

    // 1. Ephemeral Cache in Redis (60s TTL)
    await this.redisPubSub.setCourierPresence(driverId, {
      lat: dto.coords.lat,
      lng: dto.coords.lng,
      bearing: dto.coords.heading,
    });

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
}
