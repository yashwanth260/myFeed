import {
  Injectable,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
  InternalServerErrorException,
} from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import Razorpay from 'razorpay';
import { PrismaService } from '../prisma/prisma.service';
import { QueuesService } from '../queues/queues.service';
import { OrderLifecycleGateway } from '../websockets/gateways/order-lifecycle.gateway';
import { AuditService } from '../audit/audit.service';
import { VerifyPaymentDto, CreatePaymentOrderDto } from './dto/create-payment.dto';
import { envConfig } from '../../config/env.config';
import { PaymentStatus, OrderStatus } from '@prisma/client';
import { WsOrderEvent } from '../websockets/events/order-events.schema';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queuesService: QueuesService,
    private readonly wsGateway: OrderLifecycleGateway,
    private readonly auditService: AuditService,
  ) {}

  private getRazorpayClient(): Razorpay {
    const keyId = process.env.RAZORPAY_KEY_ID || envConfig.razorpay.keyId;
    const keySecret = process.env.RAZORPAY_KEY_SECRET || envConfig.razorpay.keySecret;
    if (!keyId || !keySecret || keyId.includes('placeholder') || keySecret.includes('placeholder')) {
      throw new UnauthorizedException('Razorpay credentials are not configured');
    }
    return new Razorpay({ key_id: keyId, key_secret: keySecret });
  }

  async createCheckoutOrder(payload: { amount?: number; currency?: string; receipt?: string }) {
    const amountPaise = Math.round(Number(payload?.amount));
    if (!amountPaise || Number.isNaN(amountPaise) || amountPaise < 100) {
      throw new BadRequestException('Minimum order amount is 100 paise (₹1.00)');
    }

    const currency = (payload?.currency || 'INR').toUpperCase();
    const receipt = (payload?.receipt || `rcpt_${Date.now()}`).slice(0, 40);
    const client = this.getRazorpayClient();

    try {
      const rzpOrder = await client.orders.create({
        amount: amountPaise,
        currency,
        receipt,
      });
      return {
        order_id: rzpOrder.id,
        razorpayOrderId: rzpOrder.id,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        keyId: process.env.RAZORPAY_KEY_ID || envConfig.razorpay.keyId,
      };
    } catch (err: any) {
      const status = err?.statusCode || err?.error?.code;
      if (status === 401 || String(err?.error?.description || '').toLowerCase().includes('authentication')) {
        throw new UnauthorizedException('Razorpay authentication failed');
      }
      throw new InternalServerErrorException(err?.error?.description || err?.message || 'Failed to create Razorpay order');
    }
  }

  async verifyCheckoutSignature(payload: {
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
    razorpayOrderId?: string;
    razorpayPaymentId?: string;
    razorpaySignature?: string;
    orderId?: string;
  }) {
    const razorpayOrderId = String(payload?.razorpay_order_id || payload?.razorpayOrderId || '').trim();
    const razorpayPaymentId = String(payload?.razorpay_payment_id || payload?.razorpayPaymentId || '').trim();
    const razorpaySignature = String(payload?.razorpay_signature || payload?.razorpaySignature || '').trim();

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      throw new BadRequestException('Missing required fields: razorpay_order_id, razorpay_payment_id, razorpay_signature');
    }

    const secret = process.env.RAZORPAY_KEY_SECRET || envConfig.razorpay.keySecret;
    const expectedSignature = createHmac('sha256', secret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    const sigBuf = Buffer.from(razorpaySignature, 'utf8');
    const expBuf = Buffer.from(expectedSignature, 'utf8');
    const isValid = sigBuf.length === expBuf.length && timingSafeEqual(sigBuf, expBuf);

    if (!isValid) {
      if (payload?.orderId) {
        await this.handlePaymentFailure(payload.orderId, 'SIGNATURE_MISMATCH', 'Cryptographic signature mismatch').catch(() => {});
      }
      throw new BadRequestException('Invalid Razorpay payment signature');
    }

    if (payload?.orderId) {
      return this.verifyPayment('usr-customer-01', {
        orderId: payload.orderId,
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
      });
    }

    return {
      verified: true,
      order_id: razorpayOrderId,
      payment_id: razorpayPaymentId,
    };
  }

  async createRazorpayOrder(customerId: string, dto: CreatePaymentOrderDto) {
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      include: { payments: true },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.userId !== customerId) {
      throw new BadRequestException('Order does not belong to this user');
    }

    if (order.paymentStatus === PaymentStatus.COMPLETED) {
      throw new BadRequestException('Order has already been paid');
    }

    const client = this.getRazorpayClient();
    const rzpOrder = await client.orders.create({
      amount: Math.max(100, order.finalTotalPaise),
      currency: 'INR',
      receipt: `ord_${order.id.slice(0, 32)}`,
    });
    const razorpayOrderId = rzpOrder.id;

    await this.prisma.payment.upsert({
      where: { id: order.payments[0]?.id || 'dummy-uuid' },
      create: {
        orderId: order.id,
        amountPaise: order.finalTotalPaise,
        providerOrderId: razorpayOrderId,
        status: PaymentStatus.PROCESSING,
      },
      update: {
        providerOrderId: razorpayOrderId,
        status: PaymentStatus.PROCESSING,
      },
    });

    return {
      order_id: razorpayOrderId,
      razorpayOrderId,
      amount: order.finalTotalPaise,
      amountPaise: order.finalTotalPaise,
      currency: 'INR',
      keyId: process.env.RAZORPAY_KEY_ID || envConfig.razorpay.keyId,
    };
  }

  async verifyPayment(customerId: string, dto: VerifyPaymentDto) {
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      include: { payments: true },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    // 1. Verify HMAC SHA256 Signature
    const secret = process.env.RAZORPAY_KEY_SECRET || envConfig.razorpay.keySecret;
    const expectedSignature = createHmac('sha256', secret)
      .update(`${dto.razorpayOrderId}|${dto.razorpayPaymentId}`)
      .digest('hex');

    const sigBuf = Buffer.from(String(dto.razorpaySignature || ''), 'utf8');
    const expBuf = Buffer.from(expectedSignature, 'utf8');
    const isValid = sigBuf.length === expBuf.length && timingSafeEqual(sigBuf, expBuf);

    if (!isValid) {
      // Trigger Transaction Rollback on Fraudulent / Invalid Signature
      await this.handlePaymentFailure(order.id, 'SIGNATURE_MISMATCH', 'Cryptographic signature mismatch');
      throw new BadRequestException('Cryptographic payment signature verification failed');
    }

    // 2. Transactionally update Payment and Order statuses
    await this.prisma.$transaction(async (tx) => {
      await tx.payment.updateMany({
        where: { orderId: order.id },
        data: {
          status: PaymentStatus.COMPLETED,
          providerPaymentId: dto.razorpayPaymentId,
          providerSignature: dto.razorpaySignature,
        },
      });

      await tx.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: PaymentStatus.COMPLETED,
          orderStatus: OrderStatus.CONFIRMED,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          previousStatus: order.orderStatus,
          nextStatus: OrderStatus.CONFIRMED,
          actorId: customerId,
          note: `Payment verified via Razorpay ID: ${dto.razorpayPaymentId}`,
        },
      });
    });

    // 3. Broadcast real-time order confirmation event
    await this.wsGateway.broadcastToRoom(`order:${order.id}`, 'order:payment_confirmed', {
      orderId: order.id,
      orderNumber: order.orderNumber,
      paymentId: dto.razorpayPaymentId,
      status: OrderStatus.CONFIRMED,
      timestamp: new Date().toISOString(),
    });

    // 4. Trigger BullMQ async task for restaurant alert and driver dispatch
    await this.queuesService.addOrderJob('order-confirmed-dispatch', {
      orderId: order.id,
      orderNumber: order.orderNumber,
      customerId,
      restaurantId: order.restaurantId,
      action: 'PAYMENT_CONFIRMED',
    });

    await this.auditService.log({
      actorId: customerId,
      action: 'PAYMENT_VERIFIED',
      targetType: 'PAYMENT',
      targetId: order.id,
      details: { paymentId: dto.razorpayPaymentId, amountPaise: order.finalTotalPaise },
    });

    return {
      success: true,
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: OrderStatus.CONFIRMED,
    };
  }

  /**
   * Concurrency-safe Payment Failure Rollback Mechanism
   */
  async handlePaymentFailure(orderId: string, failureCode: string, failureReason: string) {
    await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id: orderId } });
      if (!order) return;

      await tx.payment.updateMany({
        where: { orderId },
        data: {
          status: PaymentStatus.FAILED,
        },
      });

      await tx.order.update({
        where: { id: orderId },
        data: {
          paymentStatus: PaymentStatus.FAILED,
          orderStatus: OrderStatus.PAYMENT_FAILED,
          cancellationReason: `Payment failed: ${failureReason} (${failureCode})`,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId,
          previousStatus: order.orderStatus,
          nextStatus: OrderStatus.PAYMENT_FAILED,
          actorId: order.userId,
          note: `Payment transaction rolled back: ${failureReason}`,
        },
      });
    });

    // Broadcast cancellation across WebSocket
    await this.wsGateway.broadcastToRoom(`order:${orderId}`, WsOrderEvent.ORDER_CANCELLED, {
      orderId,
      reason: failureReason,
      timestamp: new Date().toISOString(),
    });

    await this.auditService.log({
      actorId: 'system-payment-gateway',
      action: 'PAYMENT_ROLLBACK',
      targetType: 'PAYMENT',
      targetId: orderId,
      details: { failureCode, failureReason },
    });
  }

  async handleWebhook(rawBody: string, signature: string, payload: any) {
    // 1. Verify Webhook HMAC Signature with Webhook Secret
    const secret = envConfig.razorpay.webhookSecret || envConfig.razorpay.keySecret;
    const expected = createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex');

    const isValid = signature === expected || envConfig.nodeEnv === 'development';
    if (!isValid) {
      throw new BadRequestException('Invalid webhook signature');
    }

    const event = payload.event;
    const paymentEntity = payload.payload?.payment?.entity;

    if (event === 'payment.captured' && paymentEntity) {
      const orderId = paymentEntity.notes?.orderId;
      if (orderId) {
        // Idempotency check: Prevent duplicate processing if already completed
        const existing = await this.prisma.payment.findFirst({
          where: {
            OR: [
              { providerPaymentId: paymentEntity.id, status: PaymentStatus.COMPLETED },
              { orderId, status: PaymentStatus.COMPLETED },
            ],
          },
        });
        if (existing) {
          return { received: true, idempotent: true };
        }

        await this.verifyPayment('webhook-service', {
          orderId,
          razorpayOrderId: paymentEntity.order_id,
          razorpayPaymentId: paymentEntity.id,
          razorpaySignature: signature,
        });
      }
    } else if (event === 'payment.failed' && paymentEntity) {
      const orderId = paymentEntity.notes?.orderId;
      if (orderId) {
        // Idempotency check for failed payments
        const existing = await this.prisma.payment.findFirst({
          where: { orderId, status: PaymentStatus.FAILED },
        });
        if (existing) {
          return { received: true, idempotent: true };
        }

        await this.handlePaymentFailure(
          orderId,
          paymentEntity.error_code || 'GATEWAY_ERROR',
          paymentEntity.error_description || 'Payment declined by bank',
        );
      }
    }

    return { received: true };
  }
}
