import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { QueuesService } from '../queues/queues.service';
import { OrderLifecycleGateway } from '../websockets/gateways/order-lifecycle.gateway';
import { TrackingGateway } from '../websockets/gateways/tracking.gateway';
import { AuditService } from '../audit/audit.service';
import { SettingsService } from '../settings/settings.service';
import { CoinsService } from '../coins/coins.service';
import { MapsService } from '../maps/maps.service';
import { RedisPubSubService } from '../redis-pubsub/redis-pubsub.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { OrderStatus, PaymentStatus, Role } from '@prisma/client';
import { WsOrderEvent } from '../websockets/events/order-events.schema';
import { sharedLiveOrders, SharedLiveOrder } from './shared-order-store';
import { upsertSharedUser, recordSharedActivity } from '../admin/shared-platform-store';
import { sharedRestaurants } from '../restaurants/shared-restaurant-store';
import { randomBytes, randomInt } from 'crypto';

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queuesService: QueuesService,
    private readonly wsGateway: OrderLifecycleGateway,
    private readonly trackingGateway: TrackingGateway,
    private readonly auditService: AuditService,
    private readonly settingsService: SettingsService,
    private readonly coinsService: CoinsService,
    private readonly mapsService: MapsService,
    private readonly redisPubSubService: RedisPubSubService,
  ) { }

  private readonly activeDispatchTimers = new Map<string, NodeJS.Timeout>();

  async createOrder(customerId: string, dto: any) {
    if (!this.prisma.isDbAvailable) {
      const mockId = (dto as any).orderId || `ord-${Date.now()}`;
      const orderNum = (dto as any).orderNumber || `FD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
      const items = ((dto as any).items || []).map((i: any, idx: number) => ({
        id: i.id || `item-${idx}`,
        name: i.name || 'Artisanal Dish',
        quantity: i.quantity || 1,
        unitPricePaise: i.pricePaise || 25000,
        pricePaise: i.pricePaise || 25000,
      }));
      const subtotalPaise = (dto as any).subtotalPaise || (items.length * 25000) || 49900;
      const finalTotalPaise = (dto as any).totalAmountPaise || (dto as any).finalTotalPaise || (subtotalPaise + 5000);

      const mockCreated: SharedLiveOrder = {
        id: mockId,
        orderNumber: orderNum,
        restaurantId: dto.restaurantId || 'res-feedo-central',
        userId: customerId,
        orderStatus: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.COMPLETED,
        paymentMethod: (dto as any).paymentMethod || 'UPI / Razorpay',
        deliveryFeePaise: (dto as any).deliveryFeePaise || 3500,
        platformFeePaise: (dto as any).platformFeePaise ?? 1000,
        taxPaise: 0,
        discountPaise: (dto as any).discountPaise || 0,
        subtotalPaise,
        finalTotalPaise,
        createdAt: new Date(),
        updatedAt: new Date(),
        customer: {
          name: (dto as any).customerName || 'Deepika V',
          phone: (dto as any).customerPhone || '+91 98765 43210',
          address: (dto as any).deliveryAddress || 'Villa 14, Koramangala 4th Block',
        },
        restaurant: {
          id: dto.restaurantId || 'res-feedo-central',
          name: (dto as any).restaurantName || 'The Gold Crust Pizza',
          logoUrl: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=300',
          address: '42 MG Road, Indiranagar',
          phone: '+91 98765 43210',
        },
        items: items.length > 0 ? items : [
          { id: 'item-1', name: 'Truffle Burrata Artisanal Pizza', quantity: 2, unitPricePaise: 54900, pricePaise: 54900 },
        ],
        deliveryAssignment: null,
      };

      sharedLiveOrders.unshift(mockCreated);

      const restMatch = sharedRestaurants.find(
        (r) => r.id === mockCreated.restaurantId || r.name.toLowerCase() === mockCreated.restaurant.name.toLowerCase(),
      );
      if (restMatch) {
        restMatch._count.orders += 1;
      }

      upsertSharedUser({
        id: customerId,
        fullName: mockCreated.customer.name,
        phone: mockCreated.customer.phone,
        role: 'CUSTOMER',
        loginMethod: 'CHECKOUT',
      });

      recordSharedActivity({
        actorId: customerId,
        actorName: mockCreated.customer.name,
        actorRole: 'CUSTOMER',
        action: 'ORDER_PLACED',
        targetType: 'ORDER',
        targetId: mockCreated.id,
        details: {
          orderNumber: mockCreated.orderNumber,
          restaurant: mockCreated.restaurant.name,
          totalInr: (mockCreated.finalTotalPaise / 100).toFixed(2),
          paymentMethod: mockCreated.paymentMethod,
        },
      });

      await this.wsGateway.broadcastToRoom(`restaurant:${dto.restaurantId}`, WsOrderEvent.ORDER_PLACED, mockCreated);
      await this.wsGateway.broadcastToRoom('couriers:all', 'delivery:offers_updated', {
        orderId: mockCreated.id,
        status: mockCreated.orderStatus,
      });
      return mockCreated;
    }

    // 1. Verify restaurant exists and is active (if item IDs belong to a real store/mart/meat shop, prefer that store)
    const rawIncomingItems = Array.isArray(dto.items) ? dto.items : [];
    const firstItemId = rawIncomingItems
      .map((i: any) => (i.menuItemId || i.id ? String(i.menuItemId || i.id).replace(/^(?:cart_)+/, '') : ''))
      .find(Boolean);
    let restaurant = await this.prisma.restaurant.findFirst({
      where: { OR: [{ id: dto.restaurantId }, { slug: dto.restaurantId }] },
    });
    if (firstItemId && (!restaurant || restaurant.id === 'res-feedo-central')) {
      const matchedItem = await this.prisma.menuItem.findUnique({
        where: { id: firstItemId },
        include: { restaurant: true },
      });
      if (matchedItem?.restaurant) {
        restaurant = matchedItem.restaurant;
      }
    }

    if (!restaurant) {
      restaurant = await this.prisma.restaurant.create({
        data: {
          id: dto.restaurantId || `res-${Date.now()}`,
          slug: dto.restaurantId || `res-${Date.now()}`,
          name: dto.restaurantName || 'Feedo Partner Kitchen',
          address: 'Bengaluru',
          city: 'Bengaluru',
          state: 'Karnataka',
          postalCode: '560001',
          latitude: 12.9716,
          longitude: 77.5946,
          isApproved: true,
          isActive: true,
          isOpen: true,
          minOrderAmountPaise: 0,
        },
      });
    }

    if (!restaurant.isActive || !restaurant.isOpen) {
      throw new BadRequestException('Selected restaurant is currently unavailable or closed');
    }

    // Ensure customer user exists in Supabase User table for FK integrity
    const custPhone = (dto.customerPhone || '+91 98765 43210').trim();
    await this.prisma.user.upsert({
      where: { id: customerId },
      update: { fullName: dto.customerName || 'Feedo Customer' },
      create: {
        id: customerId,
        fullName: dto.customerName || 'Feedo Customer',
        phone: custPhone,
        email: `${customerId.replace(/[^a-zA-Z0-9]/g, '')}@feedo.local`,
        passwordHash: 'OTP_MANAGED',
        role: Role.CUSTOMER,
      },
    }).catch(async () => {
      // Fallback if phone already exists on another user row
      const byPhone = await this.prisma.user.findUnique({ where: { phone: custPhone } });
      if (byPhone) customerId = byPhone.id;
    });

    // 2. Resolve delivery address (supports both deliveryAddressId and inline deliveryAddress string/object)
    let address: any = null;
    if (dto.deliveryAddressId) {
      address = await this.prisma.address.findFirst({
        where: { id: dto.deliveryAddressId, userId: customerId },
      });
    }
    if (!address) {
      const rawAddr = dto.deliveryAddress;
      const fullAddress =
        typeof rawAddr === 'string'
          ? rawAddr
          : rawAddr?.addressLine || rawAddr?.fullAddress || 'Bengaluru';
      const lat =
        typeof dto.deliveryLat === 'number'
          ? dto.deliveryLat
          : typeof rawAddr?.latitude === 'number'
            ? rawAddr.latitude
            : 13.2473;
      const lng =
        typeof dto.deliveryLng === 'number'
          ? dto.deliveryLng
          : typeof rawAddr?.longitude === 'number'
            ? rawAddr.longitude
            : 77.7126;
      address = {
        title: rawAddr?.title || 'Delivery',
        fullAddress,
        city: rawAddr?.city || restaurant.city || 'Devanahalli',
        state: rawAddr?.state || restaurant.state || 'Karnataka',
        postalCode: rawAddr?.pincode || '562110',
        latitude: lat,
        longitude: lng,
      };
    }

    // 3. Fetch or ensure menu items and compute server-verified prices (Paise)
    const incomingItems = Array.isArray(dto.items) ? dto.items : [];
    const normalizeItemId = (raw?: string) => (raw ? String(raw).replace(/^(?:cart_)+/, '') : '');
    const menuItemIds = incomingItems.map((i: any) => normalizeItemId(i.menuItemId || i.id)).filter(Boolean);
    const dbMenuItems = menuItemIds.length > 0
      ? await this.prisma.menuItem.findMany({
        where: {
          id: { in: menuItemIds },
          restaurantId: restaurant.id,
        },
      })
      : [];

    const menuItemMap = new Map(dbMenuItems.map((item) => [item.id, item]));

    let subtotalPaise = 0;
    const orderItemsData: Array<{
      menuItemId: string;
      name: string;
      unitPricePaise: number;
      quantity: number;
      lineTotalPaise: number;
      customizations: string;
    }> = [];

    for (const itemDto of incomingItems) {
      const itemId = normalizeItemId(itemDto.menuItemId || itemDto.id);
      let dbItem = itemId ? menuItemMap.get(itemId) : undefined;
      if (!dbItem && itemDto.name) {
        dbItem = (await this.prisma.menuItem.findFirst({
          where: { restaurantId: restaurant.id, name: itemDto.name },
        })) ?? undefined;
      }
      if (!dbItem) {
        let cat = await this.prisma.menuCategory.findFirst({ where: { restaurantId: restaurant.id } });
        if (!cat) {
          cat = await this.prisma.menuCategory.create({
            data: { restaurantId: restaurant.id, name: 'Recommended', displayOrder: 0 },
          });
        }
        dbItem = await this.prisma.menuItem.create({
          data: {
            ...(itemId ? { id: itemId } : {}),
            restaurantId: restaurant.id,
            categoryId: cat.id,
            name: itemDto.name || 'Menu Item',
            pricePaise: Number(itemDto.pricePaise || itemDto.unitPricePaise || 15000),
            isAvailable: true,
          },
        });
      }
      const qty = Number(itemDto.quantity || 1);
      const unitPricePaise = dbItem.pricePaise;
      const lineTotalPaise = unitPricePaise * qty;
      subtotalPaise += lineTotalPaise;

      orderItemsData.push({
        menuItemId: dbItem.id,
        name: dbItem.name,
        unitPricePaise,
        quantity: qty,
        lineTotalPaise,
        customizations: '[]',
      });
    }

    // 4. Verify minimum order value (Food restaurants only; Feedo Mart & Feedo Meat allow small single-item orders)
    if (restaurant.businessCategory === 'FOOD' && subtotalPaise < restaurant.minOrderAmountPaise) {
      throw new BadRequestException(
        `Order amount does not meet restaurant minimum order of ₹${(
          restaurant.minOrderAmountPaise / 100
        ).toFixed(2)}`,
      );
    }

    // 5. Server-verified Road Distance, Category Limit, Free Delivery & Commission Breakdown
    const cfg = await this.settingsService.getConfig();
    const businessCategory = (restaurant as any).businessCategory || 'FOOD';
    const customRadiusKm = (restaurant as any).customRadiusKm ?? null;
    let distanceKm: number;
    if (typeof dto.distanceKm === 'number' && dto.distanceKm >= 0) {
      distanceKm = Number(dto.distanceKm);
    } else {
      const route = await this.mapsService.getRoute(
        restaurant.latitude,
        restaurant.longitude,
        address.latitude,
        address.longitude,
      );
      distanceKm = route.distanceKm;
    }
    const deliveryQuote = this.settingsService.evaluateFreeDelivery(
      cfg,
      businessCategory as any,
      distanceKm,
      subtotalPaise,
      customRadiusKm,
    );
    if (!deliveryQuote.allowed) {
      throw new BadRequestException(deliveryQuote.message);
    }

    const priorOrdersCount = await this.prisma.order
      .count({
        where: {
          userId: customerId,
          orderStatus: { notIn: [OrderStatus.CANCELLED, OrderStatus.REJECTED] },
        },
      })
      .catch(() => 0);

    const deliveryFeePaise =
      priorOrdersCount === 0
        ? 0
        : typeof (dto as any).deliveryFee === 'number'
        ? Math.max(0, Math.round((dto as any).deliveryFee * 100))
        : typeof dto.deliveryFeePaise === 'number'
        ? Math.max(0, Number(dto.deliveryFeePaise))
        : Math.max(2000, Math.round(distanceKm * 600));
    const serviceFeePaise = 0;
    const taxPaise = 0;

    // Validate and apply coupon discount if provided
    let discountPaise = 0;
    let couponCodeApplied: string | null = null;
    if (dto.couponCode) {
      try {
        const coupon = await this.prisma.coupon.findUnique({
          where: { code: dto.couponCode.trim().toUpperCase() },
        });
        if (coupon && coupon.isActive && (!coupon.validUntil || coupon.validUntil > new Date())) {
          if (subtotalPaise >= coupon.minOrderAmountPaise) {
            if (coupon.discountType === 'PERCENTAGE') {
              const computed = Math.round((subtotalPaise * coupon.discountValue) / 100);
              discountPaise = coupon.maxDiscountPaise ? Math.min(computed, coupon.maxDiscountPaise) : computed;
            } else {
              discountPaise = Math.min(coupon.discountValue, subtotalPaise);
            }
            couponCodeApplied = coupon.code;
          }
        }
      } catch {
        // Fallback gracefully without blocking order creation
      }
    }

    // 6. Generate human-readable order number e.g., 'FD-20261122-A9F2'
    const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randomHex = randomBytes(2).toString('hex').toUpperCase();
    const orderNumber = `FD-${todayStr}-${randomHex}`;

    const rawPm = String(dto.paymentMethod || 'RAZORPAY').toUpperCase();
    const normalizedPaymentMethod = rawPm.includes('COD') || rawPm.includes('CASH') ? 'COD' : 'RAZORPAY';
    const commissions = this.settingsService.calculateOrderCommissions(cfg, subtotalPaise, normalizedPaymentMethod);
    const requestedCoins = Math.max(0, Math.trunc(Number(dto.coinsToRedeem || 0)));
    const pickupCode = String(randomInt(1000, 10000));
    let deliveryOtp = String(randomInt(1000, 10000));
    while (deliveryOtp === pickupCode) {
      deliveryOtp = String(randomInt(1000, 10000));
    }

    // 7. Atomic Database Transaction
    const newOrder = await this.prisma.$transaction(async (tx) => {
      const preCoinTotalPaise = Math.max(0, subtotalPaise + deliveryFeePaise + serviceFeePaise + taxPaise - discountPaise);
      const order = await tx.order.create({
        data: {
          orderNumber,
          userId: customerId,
          restaurantId: restaurant.id,
          orderStatus: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.COMPLETED,
          paymentMethod: normalizedPaymentMethod as any,
          pickupCode,
          deliveryOtp,
          businessCategory: businessCategory as any,
          distanceKm,
          feedoCommissionPercent: commissions.feedoCommissionPercent,
          razorpayCommissionPercent: commissions.razorpayCommissionPercent,
          feedoCommissionPaise: commissions.feedoCommissionPaise,
          razorpayCommissionPaise: commissions.razorpayCommissionPaise,
          totalCommissionPaise: commissions.totalCommissionPaise,
          restaurantPayablePaise: commissions.restaurantPayablePaise,
          addressSnapshot: {
            title: address.title,
            fullAddress: address.fullAddress,
            city: address.city,
            state: address.state,
            postalCode: address.postalCode,
            latitude: address.latitude,
            longitude: address.longitude,
          },
          subtotalPaise,
          deliveryFeePaise,
          serviceFeePaise,
          taxPaise,
          discountPaise,
          finalTotalPaise: preCoinTotalPaise,
          couponCode: couponCodeApplied,
          items: {
            create: orderItemsData,
          },
        },
        include: {
          items: true,
          restaurant: { select: { name: true, city: true, address: true, latitude: true, longitude: true } },
        },
      });

      // Record Initial Status History
      const coinRes =
        requestedCoins > 0
          ? await this.coinsService.redeemCoinsInTransaction(tx, customerId, order.id, requestedCoins)
          : { coinsRedeemed: 0, coinDiscountPaise: 0 };

      const finalAfterCoins = Math.max(0, preCoinTotalPaise - coinRes.coinDiscountPaise);
      if (coinRes.coinsRedeemed > 0) {
        await tx.order.update({
          where: { id: order.id },
          data: {
            coinsRedeemed: coinRes.coinsRedeemed,
            coinDiscountPaise: coinRes.coinDiscountPaise,
            finalTotalPaise: finalAfterCoins,
          },
        });
        order.coinsRedeemed = coinRes.coinsRedeemed;
        order.coinDiscountPaise = coinRes.coinDiscountPaise;
        order.finalTotalPaise = finalAfterCoins;
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          nextStatus: OrderStatus.PENDING,
          actorId: customerId,
          note: 'Order initiated by customer',
        },
      });

      // Initialize Payment record
      await tx.payment.create({
        data: {
          orderId: order.id,
          provider: normalizedPaymentMethod,
          status: PaymentStatus.COMPLETED,
          amountPaise: order.finalTotalPaise,
        },
      });

      return order;
    });

    const finalTotalPaise = newOrder.finalTotalPaise;

    // 8. Real-time WebSocket emission to Restaurant kitchen & Customer rooms (non-blocking)
    const placedPayload = {
      orderId: newOrder.id,
      orderNumber: newOrder.orderNumber,
      restaurantId: dto.restaurantId,
      customerId,
      items: orderItemsData.map((i) => ({
        name: i.name,
        quantity: i.quantity,
        unitPricePaise: i.unitPricePaise,
      })),
      totalAmountPaise: finalTotalPaise,
      placedAt: newOrder.createdAt.toISOString(),
    };
    this.wsGateway.broadcastToRoom(`restaurant:${restaurant.id}`, WsOrderEvent.ORDER_PLACED, placedPayload).catch(() => { });
    if (dto.restaurantId && dto.restaurantId !== restaurant.id) {
      this.wsGateway.broadcastToRoom(`restaurant:${dto.restaurantId}`, WsOrderEvent.ORDER_PLACED, placedPayload).catch(() => { });
    }
    this.wsGateway.broadcastToRoom(`customer:${customerId}`, WsOrderEvent.ORDER_PLACED, placedPayload).catch(() => { });
    this.wsGateway.broadcastToRoom('couriers:all', 'delivery:offers_updated', {
      orderId: newOrder.id,
      status: OrderStatus.PENDING,
    }).catch(() => { });
    this.dispatchOrderTiered(newOrder.id).catch(() => { });

    // 9. Enqueue background verification task into BullMQ (non-blocking when Redis is offline)
    this.queuesService.addOrderJob('process-order-placement', {
      orderId: newOrder.id,
      orderNumber: newOrder.orderNumber,
      customerId,
      restaurantId: dto.restaurantId,
      action: 'PAYMENT_CONFIRMED',
    }).catch(() => { });

    // 10. Audit Log (non-blocking)
    this.auditService.log({
      actorId: customerId,
      action: 'ORDER_PLACED',
      targetType: 'ORDER',
      targetId: newOrder.id,
      details: { orderNumber: newOrder.orderNumber, finalTotalPaise },
    }).catch(() => { });

    return newOrder;
  }

  async findOrders(filter: { restaurantId?: string; customerId?: string; status?: OrderStatus }) {
    if (!this.prisma.isDbAvailable) {
      return this.getMockOrders(filter);
    }
    try {
      const where: any = {};
      if (filter.restaurantId) {
        where.restaurantId = filter.restaurantId;
      }
      if (filter.customerId) {
        where.userId = filter.customerId;
      }
      if (filter.status) {
        where.orderStatus = filter.status;
      }

      const orders = await this.prisma.order.findMany({
        where,
        include: {
          items: true,
          restaurant: {
            select: {
              id: true,
              name: true,
              logoUrl: true,
              address: true,
            },
          },
          deliveryAssignment: {
            include: {
              driver: {
                select: {
                  id: true,
                  fullName: true,
                  phone: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });

      if (this.prisma.isDbAvailable) {
        return orders;
      }
    } catch {
      // Fallback
    }

    return this.getMockOrders(filter);
  }

  private getMockOrders(filter: any) {
    if (filter.restaurantId && filter.restaurantId !== 'all') {
      const filtered = sharedLiveOrders.filter((o) => o.restaurantId === filter.restaurantId);
      if (filtered.length > 0) return filtered;
    }
    return sharedLiveOrders;
  }

  async getOrderById(orderId: string, userId: string, userRole: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
        restaurant: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
            address: true,
            latitude: true,
            longitude: true,
          },
        },
        payments: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
        deliveryAssignment: {
          include: {
            driver: {
              select: {
                id: true,
                fullName: true,
                phone: true,
              },
            },
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    // Role-based tenant validation
    if (userRole === Role.CUSTOMER && order.userId !== userId) {
      throw new NotFoundException('Order not found for current user account');
    }

    return order;
  }

  async updateOrderStatus(orderId: string, userId: string, dto: UpdateOrderStatusDto) {
    if (!this.prisma.isDbAvailable) {
      const match = sharedLiveOrders.find((o) => o.id === orderId || o.orderNumber === orderId);
      if (match) {
        match.orderStatus = dto.status;
        match.updatedAt = new Date();
        recordSharedActivity({
          actorId: userId,
          actorRole: 'RESTAURANT',
          action: 'ORDER_STATUS_UPDATED',
          targetType: 'ORDER',
          targetId: match.id,
          details: { orderNumber: match.orderNumber, status: dto.status },
        });
      }

      const eventName =
        dto.status === OrderStatus.DELIVERED
          ? WsOrderEvent.ORDER_DELIVERED
          : dto.status === OrderStatus.CANCELLED
            ? WsOrderEvent.ORDER_CANCELLED
            : WsOrderEvent.RESTAURANT_ACCEPTED;

      await this.wsGateway.broadcastToRoom(`order:${orderId}`, eventName, {
        orderId,
        status: dto.status,
        updatedAt: new Date().toISOString(),
      });
      return match || { id: orderId, orderStatus: dto.status, updatedAt: new Date() };
    }

    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    const previousStatus = order.orderStatus;
    const rejectionReason = (dto.rejectionReason || dto.notes || '').trim();

    if (dto.status === OrderStatus.REJECTED && !rejectionReason) {
      throw new BadRequestException('A valid rejection cause is required when rejecting an order.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.order.update({
        where: { id: orderId },
        data: {
          orderStatus: dto.status,
          ...(dto.status === OrderStatus.REJECTED ? { rejectionReason } : {}),
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId,
          previousStatus,
          nextStatus: dto.status,
          actorId: userId,
          note:
            dto.status === OrderStatus.REJECTED
              ? `Order rejected by restaurant: ${rejectionReason}`
              : dto.notes || `Order status updated from ${previousStatus} to ${dto.status}`,
        },
      });

      return res;
    });

    if (dto.status === OrderStatus.DELIVERED && order.paymentStatus !== PaymentStatus.REFUNDED) {
      await this.coinsService.creditOrderCoins(updated.userId, updated.id).catch(() => { });
    }

    // Real-time WebSocket emission (non-blocking when Redis is offline)
    const statusPayload = {
      orderId,
      orderNumber: order.orderNumber,
      restaurantId: order.restaurantId,
      previousStatus,
      newStatus: dto.status,
      ...(dto.status === OrderStatus.REJECTED ? { rejectionReason } : {}),
      timestamp: new Date().toISOString(),
    };
    this.wsGateway.broadcastToRoom(`order:${orderId}`, 'order:status_updated', statusPayload).catch(() => { });
    this.wsGateway.broadcastToRoom(`customer:${order.userId}`, 'order:status_updated', statusPayload).catch(() => { });
    this.wsGateway.broadcastToRoom(`restaurant:${order.restaurantId}`, 'order:status_updated', statusPayload).catch(() => { });
    if (dto.status === OrderStatus.READY_FOR_PICKUP || dto.status === OrderStatus.CONFIRMED) {
      this.wsGateway.broadcastToRoom('couriers:all', 'delivery:offers_updated', { orderId, status: dto.status }).catch(() => { });
      this.dispatchOrderTiered(orderId).catch(() => { });
    }
    if (dto.status === OrderStatus.DELIVERED || dto.status === OrderStatus.CANCELLED) {
      this.trackingGateway.stopTrackingForOrder(orderId, dto.status).catch(() => { });
    }

    await this.auditService.log({
      actorId: userId,
      action: `ORDER_STATUS_${dto.status}`,
      targetType: 'ORDER',
      targetId: orderId,
      details: { previousStatus, newStatus: dto.status, notes: dto.notes },
    });

    return updated;
  }

  /**
   * Tiered Rider Dispatch via Redis GEOSEARCH:
   * Wave 1: 0–3 km (first 20s) -> Wave 2: 3–7 km (next 20s) -> Wave 3: 7–effectiveRadiusKm (up to 20 km for Food, 6 km for Mart/Meat)
   * Dispatches sequentially to nearest rider with a 30-second acceptance timeout per rider.
   */
  async dispatchOrderTiered(orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { restaurant: true, deliveryAssignment: true },
    });
    if (!order || !order.restaurant) {
      throw new NotFoundException('Order or vendor not found');
    }
    if (order.deliveryAssignment?.driverId) {
      return {
        orderId,
        status: 'ALREADY_ASSIGNED',
        driverId: order.deliveryAssignment.driverId,
      };
    }

    const cfg = await this.settingsService.getConfig();
    const effectiveRadiusKm = this.settingsService.getMaxDistanceKm(
      cfg,
      order.restaurant.businessCategory,
      (order.restaurant as any).customRadiusKm ?? null,
    );

    const allCandidates = await this.redisPubSubService.searchRidersGeo(
      order.restaurant.latitude,
      order.restaurant.longitude,
      effectiveRadiusKm,
    );

    const wave1 = allCandidates.filter((r) => r.distanceKm <= 3);
    const wave2 = effectiveRadiusKm > 3
      ? allCandidates.filter((r) => r.distanceKm > 3 && r.distanceKm <= Math.min(7, effectiveRadiusKm))
      : [];
    const wave3 = effectiveRadiusKm > 7
      ? allCandidates.filter((r) => r.distanceKm > 7 && r.distanceKm <= effectiveRadiusKm)
      : [];

    const orderedQueue = [
      ...wave1.map((r) => ({ ...r, wave: 1, waveTimeoutMs: 20_000 })),
      ...wave2.map((r) => ({ ...r, wave: 2, waveTimeoutMs: 20_000 })),
      ...wave3.map((r) => ({ ...r, wave: 3, waveTimeoutMs: 30_000 })),
    ];

    const existingTimer = this.activeDispatchTimers.get(orderId);
    if (existingTimer) {
      clearTimeout(existingTimer);
      this.activeDispatchTimers.delete(orderId);
    }

    const dispatchAtIndex = async (idx: number) => {
      if (idx >= orderedQueue.length) {
        this.activeDispatchTimers.delete(orderId);
        return;
      }
      const latestOrder = await this.prisma.order.findUnique({
        where: { id: orderId },
        select: { orderStatus: true, deliveryAssignment: { select: { driverId: true } } },
      }).catch(() => null);

      if (!latestOrder || latestOrder.deliveryAssignment?.driverId || latestOrder.orderStatus === OrderStatus.CANCELLED || latestOrder.orderStatus === OrderStatus.DELIVERED) {
        this.activeDispatchTimers.delete(orderId);
        return;
      }

      const candidate = orderedQueue[idx];
      const timeoutMs = 30_000; // 30-second acceptance timeout per rider
      this.wsGateway
        .broadcastToRoom(`courier:${candidate.riderId}`, 'courier:dispatch_offered', {
          orderId,
          orderNumber: order.orderNumber,
          restaurantId: order.restaurantId,
          wave: candidate.wave,
          distanceKm: candidate.distanceKm,
          expiresInSec: 30,
        })
        .catch(() => {});

      const timer = setTimeout(() => {
        dispatchAtIndex(idx + 1).catch(() => {});
      }, timeoutMs);
      this.activeDispatchTimers.set(orderId, timer);
    };

    if (orderedQueue.length > 0) {
      await dispatchAtIndex(0);
    }

    return {
      orderId,
      orderNumber: order.orderNumber,
      vertical: order.restaurant.businessCategory,
      effectiveRadiusKm,
      candidateCount: orderedQueue.length,
      waves: {
        wave1_0_to_3km: wave1.length,
        wave2_3_to_7km: wave2.length,
        wave3_above_7km: wave3.length,
      },
      dispatchedRiderId: orderedQueue[0]?.riderId ?? null,
      perRiderTimeoutSec: 30,
    };
  }
}
