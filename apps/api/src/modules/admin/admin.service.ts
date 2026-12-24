import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { UpdateRestaurantStatusDto, CreateCouponDto, UpdateCouponDto, RefundOrderDto } from './admin.dto';
import { OrderStatus, PaymentStatus } from '@prisma/client';
import { sharedLiveOrders } from '../orders/shared-order-store';
import { sharedRestaurants, SharedRestaurant } from '../restaurants/shared-restaurant-store';
import {
  sharedUsers,
  sharedActivityLogs,
  sharedDeliveryPartners,
  recordSharedActivity,
  saveLocalDb,
} from './shared-platform-store';

export type MockRestaurant = SharedRestaurant;

export interface MockCoupon {
  id: string;
  code: string;
  description: string;
  discountType: string;
  discountValue: number;
  maxDiscountPaise: number;
  minOrderAmountPaise: number;
  validUntil: Date;
  isActive: boolean;
  createdAt: Date;
  _count: { redemptions: number };
}

export interface MockOrder {
  id: string;
  orderNumber: string;
  totalAmountPaise: number;
  finalTotalPaise?: number;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  cancellationReason?: string | null;
  createdAt: Date;
  user: { fullName: string; email: string; phone: string };
  restaurant: { name: string; city: string };
  items: Array<{ id: string; name: string; quantity: number; pricePaise: number }>;
  deliveryAssignment?: { driver: { fullName: string; phone: string } } | null;
}

@Injectable()
export class AdminService {
  private mockRestaurants: MockRestaurant[] = sharedRestaurants;

  private mockCoupons: MockCoupon[] = [
    {
      id: 'cpn-01',
      code: 'FEEDO50',
      description: '50% Flat Off on first 3 orders',
      discountType: 'PERCENTAGE',
      discountValue: 50,
      maxDiscountPaise: 15000,
      minOrderAmountPaise: 24900,
      validUntil: new Date('2026-12-31'),
      isActive: true,
      createdAt: new Date('2026-01-01'),
      _count: { redemptions: 340 },
    },
    {
      id: 'cpn-02',
      code: 'GOLD20',
      description: '20% Off on gourmet dining & organics',
      discountType: 'PERCENTAGE',
      discountValue: 20,
      maxDiscountPaise: 10000,
      minOrderAmountPaise: 49900,
      validUntil: new Date('2026-12-31'),
      isActive: true,
      createdAt: new Date('2026-01-05'),
      _count: { redemptions: 185 },
    },
    {
      id: 'cpn-03',
      code: 'FREESHIP',
      description: 'Free doorstep express delivery',
      discountType: 'FLAT',
      discountValue: 40,
      maxDiscountPaise: 4000,
      minOrderAmountPaise: 19900,
      validUntil: new Date('2026-12-31'),
      isActive: true,
      createdAt: new Date('2026-01-12'),
      _count: { redemptions: 512 },
    },
  ];

  private mockOrders: MockOrder[] = [];

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) { }

  async getRestaurants() {
    if (!this.prisma.isDbAvailable) return sharedRestaurants;
    try {
      const records = await this.prisma.restaurant.findMany({
        select: {
          id: true,
          name: true,
          slug: true,
          address: true,
          city: true,
          state: true,
          postalCode: true,
          cuisineTypes: true,
          businessCategory: true,
          hideShopNameFromCustomer: true,
          isApproved: true,
          isActive: true,
          isOpen: true,
          fssaiLicenseNumber: true,
          bankAccountNumber: true,
          bankIfscCode: true,
          bankName: true,
          ownerName: true,
          ownerPhone: true,
          ownerEmail: true,
          panNumber: true,
          aadhaarNumber: true,
          gstNumber: true,
          createdAt: true,
          _count: {
            select: { menuItems: true, orders: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 200,
      });
      if (this.prisma.isDbAvailable) {
        return records;
      }
    } catch {
      // Database offline fallback
    }
    return sharedRestaurants;
  }

  async updateRestaurantStatus(id: string, dto: UpdateRestaurantStatusDto, adminId: string) {
    if (this.prisma.isDbAvailable) {
      const restaurant = await this.prisma.restaurant.findUnique({ where: { id } });
      if (!restaurant) throw new NotFoundException('Restaurant not found in AWS RDS');

      const updated = await this.prisma.restaurant.update({
        where: { id },
        data: {
          ...(dto.isApproved !== undefined && { isApproved: dto.isApproved }),
          ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        },
      });

      await this.auditService.log({
        actorId: adminId,
        action: 'ADMIN_UPDATE_RESTAURANT_STATUS',
        targetType: 'RESTAURANT',
        targetId: id,
        details: { ...dto } as Record<string, unknown>,
      });

      return updated;
    }

    const mock = sharedRestaurants.find((r) => r.id === id);
    if (!mock) throw new NotFoundException('Restaurant not found');
    if (dto.isApproved !== undefined) mock.isApproved = dto.isApproved;
    if (dto.isActive !== undefined) mock.isActive = dto.isActive;
    saveLocalDb();
    return mock;
  }

  async getCoupons() {
    if (!this.prisma.isDbAvailable) return this.mockCoupons;
    try {
      const records = await this.prisma.coupon.findMany({
        include: {
          _count: { select: { redemptions: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
      if (records && records.length > 0) return records;
    } catch {
      // Database offline fallback
    }
    return this.mockCoupons;
  }

  async createCoupon(dto: CreateCouponDto, adminId: string) {
    try {
      const coupon = await this.prisma.coupon.create({
        data: {
          code: dto.code.trim().toUpperCase(),
          description: dto.description,
          discountType: dto.discountType || 'PERCENTAGE',
          discountValue: dto.discountValue,
          maxDiscountPaise: dto.maxDiscountPaise || 15000,
          minOrderAmountPaise: dto.minOrderAmountPaise || 0,
          validUntil: new Date(dto.validUntil),
          isActive: true,
        },
      });

      await this.auditService.log({
        actorId: adminId,
        action: 'ADMIN_CREATE_COUPON',
        targetType: 'RESTAURANT',
        targetId: coupon.id,
        details: { code: coupon.code },
      });

      return coupon;
    } catch {
      // Database offline fallback
    }

    const newCoupon: MockCoupon = {
      id: `cpn-${Date.now()}`,
      code: dto.code.trim().toUpperCase(),
      description: dto.description,
      discountType: dto.discountType || 'PERCENTAGE',
      discountValue: dto.discountValue,
      maxDiscountPaise: dto.maxDiscountPaise || 15000,
      minOrderAmountPaise: dto.minOrderAmountPaise || 0,
      validUntil: new Date(dto.validUntil),
      isActive: true,
      createdAt: new Date(),
      _count: { redemptions: 0 },
    };

    this.mockCoupons.unshift(newCoupon);

    await this.auditService.log({
      actorId: adminId,
      action: 'ADMIN_CREATE_COUPON',
      targetType: 'RESTAURANT',
      targetId: newCoupon.id,
      details: { code: newCoupon.code },
    });

    return newCoupon;
  }

  async updateCoupon(id: string, dto: UpdateCouponDto, adminId: string) {
    try {
      const coupon = await this.prisma.coupon.findUnique({ where: { id } });
      if (coupon) {
        const updated = await this.prisma.coupon.update({
          where: { id },
          data: {
            ...(dto.isActive !== undefined && { isActive: dto.isActive }),
            ...(dto.discountValue !== undefined && { discountValue: dto.discountValue }),
            ...(dto.maxDiscountPaise !== undefined && { maxDiscountPaise: dto.maxDiscountPaise }),
          },
        });

        await this.auditService.log({
          actorId: adminId,
          action: 'ADMIN_UPDATE_COUPON',
          targetType: 'RESTAURANT',
          targetId: id,
          details: { ...dto } as Record<string, unknown>,
        });

        return updated;
      }
    } catch {
      // Database offline fallback
    }

    const mock = this.mockCoupons.find((c) => c.id === id);
    if (!mock) throw new NotFoundException('Coupon not found');

    if (dto.isActive !== undefined) mock.isActive = dto.isActive;
    if (dto.discountValue !== undefined) mock.discountValue = dto.discountValue;
    if (dto.maxDiscountPaise !== undefined) mock.maxDiscountPaise = dto.maxDiscountPaise;

    await this.auditService.log({
      actorId: adminId,
      action: 'ADMIN_UPDATE_COUPON',
      targetType: 'RESTAURANT',
      targetId: id,
      details: { ...dto } as Record<string, unknown>,
    });

    return mock;
  }

  async getOverview() {
    if (this.prisma.isDbAvailable) {
      try {
        const [
          totalUsers,
          totalCustomers,
          totalRestaurants,
          totalGroceryShops,
          totalMeatShops,
          totalSeafoodShops,
          pendingRestaurants,
          totalDrivers,
          pendingDrivers,
          totalOrders,
          completedOrders,
          cancelledOrders,
          revAgg,
          commAgg,
          driverEarnAgg,
          coinUserAgg,
          incentiveAgg,
          activeCoupons,
          totalAuditLogs,
        ] = await Promise.all([
          this.prisma.user.count(),
          this.prisma.user.count({ where: { role: 'CUSTOMER' } }),
          this.prisma.restaurant.count({ where: { businessCategory: 'FOOD' } }),
          this.prisma.restaurant.count({ where: { businessCategory: 'GROCERIES' } }),
          this.prisma.restaurant.count({ where: { businessCategory: 'MEAT' } }),
          this.prisma.restaurant.count({ where: { businessCategory: 'SEAFOOD' } }),
          this.prisma.restaurant.count({ where: { isApproved: false } }),
          this.prisma.deliveryPartner.count(),
          this.prisma.deliveryPartner.count({ where: { status: 'PENDING_REVIEW' } }),
          this.prisma.order.count(),
          this.prisma.order.count({ where: { orderStatus: 'DELIVERED' } }),
          this.prisma.order.count({ where: { orderStatus: { in: ['CANCELLED', 'REJECTED'] } } }),
          this.prisma.order.aggregate({
            _sum: { finalTotalPaise: true },
            where: { paymentStatus: { not: PaymentStatus.REFUNDED } },
          }),
          this.prisma.order.aggregate({
            _sum: { feedoCommissionPaise: true, razorpayCommissionPaise: true, totalCommissionPaise: true },
            where: { orderStatus: { notIn: ['CANCELLED', 'REJECTED', 'PAYMENT_FAILED'] } },
          }),
          this.prisma.driverEarning.aggregate({
            _sum: { amountPaise: true, incentivePaise: true },
          }),
          this.prisma.user.aggregate({
            _sum: { totalCoinsEarned: true, totalCoinsRedeemed: true },
          }),
          this.prisma.deliveryIncentiveRecord.aggregate({
            _sum: { incentivePaise: true },
          }),
          this.prisma.coupon.count({ where: { isActive: true } }),
          this.prisma.auditLog.count(),
        ]);

        return {
          totalUsers,
          totalCustomers,
          totalRestaurants,
          totalGroceryShops,
          totalMeatShops,
          totalSeafoodShops,
          pendingRestaurants,
          totalDrivers,
          pendingDrivers,
          totalOrders,
          completedOrders,
          cancelledOrders,
          totalRevenuePaise: revAgg._sum.finalTotalPaise || 0,
          totalCommissionsPaise: commAgg._sum.totalCommissionPaise || 0,
          totalFeedoCommissionsPaise: commAgg._sum.feedoCommissionPaise || 0,
          totalRazorpayCommissionsPaise: commAgg._sum.razorpayCommissionPaise || 0,
          totalDriverEarningsPaise: (driverEarnAgg._sum.amountPaise || 0) + (driverEarnAgg._sum.incentivePaise || 0),
          totalCoinsIssued: coinUserAgg._sum.totalCoinsEarned || 0,
          totalCoinsRedeemed: coinUserAgg._sum.totalCoinsRedeemed || 0,
          totalIncentivesPaidPaise: incentiveAgg._sum.incentivePaise || 0,
          activeCoupons: activeCoupons || this.mockCoupons.filter((c) => c.isActive).length,
          totalActivities: Math.max(totalAuditLogs, sharedActivityLogs.length),
        };
      } catch {
        // Fallback to shared store
      }
    }

    const totalRevenuePaise = sharedLiveOrders
      .filter((o) => o.paymentStatus !== PaymentStatus.REFUNDED)
      .reduce((sum, o) => sum + (o.finalTotalPaise || 0), 0);

    return {
      totalUsers: sharedUsers.length,
      totalRestaurants: sharedRestaurants.length,
      pendingRestaurants: sharedRestaurants.filter((r) => !r.isApproved).length,
      totalDrivers: sharedDeliveryPartners.length,
      pendingDrivers: sharedDeliveryPartners.filter((d) => d.status === 'PENDING_REVIEW').length,
      totalOrders: sharedLiveOrders.length,
      totalRevenuePaise,
      activeCoupons: this.mockCoupons.filter((c) => c.isActive).length,
      totalActivities: sharedActivityLogs.length,
    };
  }

  async getUsers() {
    if (this.prisma.isDbAvailable) {
      try {
        const users = await this.prisma.user.findMany({
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            role: true,
            accountStatus: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 100,
        });
        if (users && users.length > 0) return users;
      } catch {
        // Fallback
      }
    }
    return sharedUsers;
  }

  async updateUserStatus(id: string, status: 'ACTIVE' | 'SUSPENDED', adminId: string) {
    const user = sharedUsers.find((u) => u.id === id);
    if (!user) throw new NotFoundException('User not found');
    user.status = status;
    await this.auditService.log({
      actorId: adminId,
      actorRole: 'ADMIN',
      action: status === 'SUSPENDED' ? 'ADMIN_SUSPEND_USER' : 'ADMIN_ACTIVATE_USER',
      targetType: 'USER',
      targetId: id,
      details: { fullName: user.fullName, role: user.role, status },
    });
    return user;
  }

  async getActivities() {
    if (this.prisma.isDbAvailable) {
      try {
        const logs = await this.prisma.auditLog.findMany({
          orderBy: { createdAt: 'desc' },
          take: 200,
        });
        return logs.map((l: any) => ({
          id: l.id,
          actorId: l.actorId,
          actorRole: l.actorRole,
          action: l.action,
          targetType: l.entityType,
          targetId: l.entityId,
          details: l.metadata || {},
          createdAt: l.createdAt,
        }));
      } catch {
        // Fallback below only if query fails
      }
    }
    return sharedActivityLogs;
  }

  async getDeliveryPartners() {
    if (this.prisma.isDbAvailable) {
      return this.prisma.deliveryPartner.findMany({
        select: {
          id: true,
          applicationId: true,
          name: true,
          phone: true,
          email: true,
          city: true,
          status: true,
          isOnline: true,
          vehicle: true,
          bankDetails: true,
          lastLoginAt: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: { createdAt: 'desc' },
      });
    }
    return sharedDeliveryPartners;
  }

  async getDeliveryPartnerById(id: string) {
    if (this.prisma.isDbAvailable) {
      const partner = await this.prisma.deliveryPartner.findUnique({ where: { id } });
      if (!partner) throw new NotFoundException('Delivery partner not found');
      return partner;
    }
    const local = sharedDeliveryPartners.find((p) => p.id === id);
    if (!local) throw new NotFoundException('Delivery partner not found');
    return local;
  }

  async updateDeliveryPartnerStatus(
    id: string,
    status: 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'SUSPENDED',
    adminId: string,
  ) {
    if (this.prisma.isDbAvailable) {
      const existing = await this.prisma.deliveryPartner.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('Delivery partner not found in AWS RDS');

      const updatedPartner = await this.prisma.deliveryPartner.update({
        where: { id },
        data: { status },
      });

      await this.auditService.log({
        actorId: adminId,
        actorRole: 'ADMIN',
        action: `ADMIN_DRIVER_${status}`,
        targetType: 'DELIVERY',
        targetId: id,
        details: { name: updatedPartner.name, phone: updatedPartner.phone, status },
      });
      return updatedPartner;
    }

    const partner = sharedDeliveryPartners.find((p) => p.id === id);
    if (!partner) throw new NotFoundException('Delivery partner not found');
    partner.status = status;
    saveLocalDb();
    return partner;
  }

  async forceOrderStatus(id: string, status: OrderStatus, adminId: string) {
    const liveOrder = sharedLiveOrders.find((o) => o.id === id);
    if (liveOrder) {
      const prevStatus = liveOrder.orderStatus;
      liveOrder.orderStatus = status;
      liveOrder.updatedAt = new Date();
      saveLocalDb();
      await this.auditService.log({
        actorId: adminId,
        actorRole: 'ADMIN',
        action: 'ADMIN_FORCE_ORDER_STATUS',
        targetType: 'ORDER',
        targetId: id,
        details: { orderNumber: liveOrder.orderNumber, previousStatus: prevStatus, nextStatus: status },
      });
      return liveOrder;
    }
    throw new NotFoundException('Order not found');
  }

  async getOrders() {
    if (!this.prisma.isDbAvailable) {
      return sharedLiveOrders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        restaurantId: o.restaurantId,
        subtotalPaise: o.subtotalPaise,
        deliveryFeePaise: o.deliveryFeePaise || 0,
        platformFeePaise: o.platformFeePaise || 0,
        taxPaise: o.taxPaise || 0,
        discountPaise: o.discountPaise || 0,
        totalAmountPaise: o.finalTotalPaise,
        finalTotalPaise: o.finalTotalPaise,
        orderStatus: o.orderStatus,
        paymentStatus: o.paymentStatus,
        paymentMethod: o.paymentMethod || 'UPI / Razorpay',
        createdAt: o.createdAt,
        user: {
          fullName: o.customer?.name || 'Customer',
          email: 'customer@feedo.dev',
          phone: o.customer?.phone || '+91 98765 43210',
          address: o.customer?.address || '',
        },
        restaurant: {
          id: o.restaurant?.id || o.restaurantId,
          name: o.restaurant?.name || 'Feedo Restaurant',
          city: 'Bangalore',
        },
        items: (o.items || []).map((i) => ({
          id: i.id,
          name: i.name,
          quantity: i.quantity,
          pricePaise: i.pricePaise,
        })),
        deliveryAssignment: o.deliveryAssignment
          ? {
            driver: {
              fullName: o.deliveryAssignment.driverName || 'Arun Kumar',
              phone: o.deliveryAssignment.driverPhone || '+91 98765 88991',
            },
          }
          : null,
      }));
    }
    try {
      const records = await this.prisma.order.findMany({
        include: {
          user: { select: { fullName: true, email: true, phone: true } },
          restaurant: { select: { name: true, city: true } },
          items: true,
          deliveryAssignment: {
            include: { driver: { select: { fullName: true, phone: true } } },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
      if (records && records.length > 0) return records;
    } catch {
      // Database offline fallback
    }
    return this.mockOrders;
  }

  async refundOrder(id: string, dto: RefundOrderDto, adminId: string) {
    try {
      const order = await this.prisma.order.findUnique({ where: { id } });
      if (order) {
        const refunded = await this.prisma.$transaction(async (tx) => {
          const updatedOrder = await tx.order.update({
            where: { id },
            data: {
              orderStatus: OrderStatus.CANCELLED,
              paymentStatus: PaymentStatus.REFUNDED,
              cancellationReason: dto.reason || 'Admin initiated refund',
            },
          });

          await tx.payment.updateMany({
            where: { orderId: id },
            data: { status: PaymentStatus.REFUNDED },
          });

          await tx.orderStatusHistory.create({
            data: {
              orderId: id,
              previousStatus: order.orderStatus,
              nextStatus: OrderStatus.CANCELLED,
              actorId: adminId,
              note: `Refund issued by admin: ${dto.reason || 'No reason provided'}`,
            },
          });

          return updatedOrder;
        });

        await this.auditService.log({
          actorId: adminId,
          action: 'ADMIN_REFUND_ORDER',
          targetType: 'ORDER',
          targetId: id,
          details: { previousStatus: order.orderStatus, reason: dto.reason },
        });

        return refunded;
      }
    } catch {
      // Fallback
    }

    const liveOrder = sharedLiveOrders.find((o) => o.id === id);
    if (liveOrder) {
      const prevStatus = liveOrder.orderStatus;
      liveOrder.orderStatus = OrderStatus.CANCELLED;
      liveOrder.paymentStatus = PaymentStatus.REFUNDED;
      liveOrder.updatedAt = new Date();

      await this.auditService.log({
        actorId: adminId,
        action: 'ADMIN_REFUND_ORDER',
        targetType: 'ORDER',
        targetId: id,
        details: { previousStatus: prevStatus, reason: dto.reason },
      });

      return liveOrder;
    }

    const mock = this.mockOrders.find((o) => o.id === id);
    if (!mock) throw new NotFoundException('Order not found');

    const prevStatus = mock.orderStatus;
    mock.orderStatus = OrderStatus.CANCELLED;
    mock.paymentStatus = PaymentStatus.REFUNDED;
    mock.cancellationReason = dto.reason || 'Admin initiated refund';

    await this.auditService.log({
      actorId: adminId,
      action: 'ADMIN_REFUND_ORDER',
      targetType: 'ORDER',
      targetId: id,
      details: { previousStatus: prevStatus, reason: dto.reason },
    });

    return mock;
  }

  async getSlotsAndIncentives() {
    if (!this.prisma.isDbAvailable) {
      return { slotBookings: [], incentiveRecords: [], driverEarnings: [] };
    }
    try {
      const slotBookings = await this.prisma.deliverySlotBooking.findMany({
        orderBy: [{ bookingDate: 'desc' }, { createdAt: 'desc' }],
        take: 100,
      });
      const incentiveRecords = await this.prisma.deliveryIncentiveRecord.findMany({
        orderBy: [{ incentiveDate: 'desc' }, { createdAt: 'desc' }],
        take: 100,
      });
      const driverEarnings = await this.prisma.driverEarning.findMany({
        include: { driver: { select: { fullName: true, phone: true } } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return { slotBookings, incentiveRecords, driverEarnings };
    } catch {
      return { slotBookings: [], incentiveRecords: [], driverEarnings: [] };
    }
  }

  // ==========================================
  // FEEDO PARTNER STORE PRODUCTS (ADMIN CRUD)
  // ==========================================

  async getStoreProducts() {
    if (!this.prisma.isDbAvailable) return [];
    return this.prisma.partnerStoreProduct.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async createStoreProduct(
    body: {
      name: string;
      category?: string;
      description?: string;
      price: number;
      pickupHub?: string;
      imageUrl?: string | null;
      inStock?: boolean;
      isVisible?: boolean;
    },
    adminId: string,
  ) {
    const created = await this.prisma.partnerStoreProduct.create({
      data: {
        name: String(body.name || '').trim(),
        category: String(body.category || 'Official Gear').trim(),
        description: String(body.description || '').trim(),
        price: Math.max(1, Math.round(Number(body.price) || 0)),
        pickupHub: String(body.pickupHub || 'Indiranagar Partner Hub').trim(),
        imageUrl: body.imageUrl ? String(body.imageUrl).trim() : null,
        inStock: body.inStock !== false,
        isVisible: body.isVisible !== false,
      },
    });
    await this.auditService.log({
      actorId: adminId,
      action: 'CREATE_STORE_PRODUCT',
      targetType: 'DELIVERY',
      targetId: created.id,
      details: { name: created.name, price: created.price },
    });
    return created;
  }

  async updateStoreProduct(
    id: string,
    body: {
      name?: string;
      category?: string;
      description?: string;
      price?: number;
      pickupHub?: string;
      imageUrl?: string | null;
      inStock?: boolean;
      isVisible?: boolean;
    },
    adminId: string,
  ) {
    const data: Record<string, unknown> = {};
    if (body.name !== undefined) data.name = String(body.name).trim();
    if (body.category !== undefined) data.category = String(body.category).trim();
    if (body.description !== undefined) data.description = String(body.description).trim();
    if (body.price !== undefined) data.price = Math.max(1, Math.round(Number(body.price) || 0));
    if (body.pickupHub !== undefined) data.pickupHub = String(body.pickupHub).trim();
    if (body.imageUrl !== undefined) data.imageUrl = body.imageUrl ? String(body.imageUrl).trim() : null;
    if (body.inStock !== undefined) data.inStock = Boolean(body.inStock);
    if (body.isVisible !== undefined) data.isVisible = Boolean(body.isVisible);

    const updated = await this.prisma.partnerStoreProduct.update({
      where: { id },
      data,
    });
    await this.auditService.log({
      actorId: adminId,
      action: 'UPDATE_STORE_PRODUCT',
      targetType: 'DELIVERY',
      targetId: id,
      details: data,
    });
    return updated;
  }

  async deleteStoreProduct(id: string, adminId: string) {
    await this.prisma.partnerStoreProduct.delete({ where: { id } });
    await this.auditService.log({
      actorId: adminId,
      action: 'DELETE_STORE_PRODUCT',
      targetType: 'DELIVERY',
      targetId: id,
    });
    return { success: true, id };
  }

  // ==========================================
  // UNIFIED APP BANNERS (CUSTOMER / DELIVERY / RESTAURANT)
  // ==========================================

  async getAppBanners(targetApp?: string) {
    if (!this.prisma.isDbAvailable) return [];
    const where: Record<string, unknown> = {};
    if (targetApp && ['CUSTOMER', 'DELIVERY', 'RESTAURANT'].includes(targetApp.toUpperCase())) {
      where.targetApp = targetApp.toUpperCase();
    }
    return this.prisma.appBanner.findMany({
      where,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async createAppBanner(
    body: {
      targetApp?: string;
      badge?: string;
      title: string;
      subtitle?: string;
      description?: string;
      imageUrl?: string | null;
      ctaText?: string;
      actionDestination?: string;
      couponCode?: string | null;
      isVisible?: boolean;
      sortOrder?: number;
    },
    adminId: string,
  ) {
    const app = String(body.targetApp || 'CUSTOMER').trim().toUpperCase();
    const created = await this.prisma.appBanner.create({
      data: {
        targetApp: ['CUSTOMER', 'DELIVERY', 'RESTAURANT'].includes(app) ? app : 'CUSTOMER',
        badge: String(body.badge || '').trim(),
        title: String(body.title || '').trim(),
        subtitle: String(body.subtitle ?? body.description ?? '').trim(),
        imageUrl: body.imageUrl ? String(body.imageUrl).trim() : null,
        ctaText: String(body.ctaText || 'Explore').trim(),
        actionDestination: String(body.actionDestination || 'FOOD').trim(),
        couponCode: body.couponCode ? String(body.couponCode).trim().toUpperCase() : null,
        isVisible: body.isVisible !== false,
        sortOrder: Number.isFinite(Number(body.sortOrder)) ? Math.round(Number(body.sortOrder)) : 0,
      },
    });
    await this.auditService.log({
      actorId: adminId,
      action: 'CREATE_APP_BANNER',
      targetType: app === 'DELIVERY' ? 'DELIVERY' : app === 'RESTAURANT' ? 'RESTAURANT' : 'USER',
      targetId: created.id,
      details: { targetApp: created.targetApp, title: created.title },
    });
    return created;
  }

  async updateAppBanner(
    id: string,
    body: {
      targetApp?: string;
      badge?: string;
      title?: string;
      subtitle?: string;
      description?: string;
      imageUrl?: string | null;
      ctaText?: string;
      actionDestination?: string;
      couponCode?: string | null;
      isVisible?: boolean;
      sortOrder?: number;
    },
    adminId: string,
  ) {
    const data: Record<string, unknown> = {};
    if (body.targetApp !== undefined) {
      const app = String(body.targetApp).trim().toUpperCase();
      if (['CUSTOMER', 'DELIVERY', 'RESTAURANT'].includes(app)) data.targetApp = app;
    }
    if (body.badge !== undefined) data.badge = String(body.badge).trim();
    if (body.title !== undefined) data.title = String(body.title).trim();
    if (body.subtitle !== undefined || body.description !== undefined) {
      data.subtitle = String(body.subtitle ?? body.description ?? '').trim();
    }
    if (body.imageUrl !== undefined) data.imageUrl = body.imageUrl ? String(body.imageUrl).trim() : null;
    if (body.ctaText !== undefined) data.ctaText = String(body.ctaText).trim();
    if (body.actionDestination !== undefined) data.actionDestination = String(body.actionDestination).trim();
    if (body.couponCode !== undefined) {
      data.couponCode = body.couponCode ? String(body.couponCode).trim().toUpperCase() : null;
    }
    if (body.isVisible !== undefined) data.isVisible = Boolean(body.isVisible);
    if (body.sortOrder !== undefined) data.sortOrder = Math.round(Number(body.sortOrder) || 0);

    const updated = await this.prisma.appBanner.update({ where: { id }, data });
    await this.auditService.log({
      actorId: adminId,
      action: 'UPDATE_APP_BANNER',
      targetType: 'USER',
      targetId: id,
      details: data,
    });
    return updated;
  }

  async deleteAppBanner(id: string, adminId: string) {
    await this.prisma.appBanner.delete({ where: { id } });
    await this.auditService.log({
      actorId: adminId,
      action: 'DELETE_APP_BANNER',
      targetType: 'USER',
      targetId: id,
    });
    return { success: true, id };
  }
}
