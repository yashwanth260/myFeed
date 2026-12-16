import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayInit,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import * as jwt from 'jsonwebtoken';
import { OrderStatus, Role } from '@prisma/client';
import { envConfig } from '../../../config/env.config';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisPubSubService } from '../../redis-pubsub/redis-pubsub.service';
import { AppLoggerService } from '../../../common/logger/app-logger.service';

@WebSocketGateway({
  cors: {
    origin: '*',
    credentials: true,
  },
  namespace: '/tracking',
  transports: ['websocket', 'polling'],
})
export class TrackingGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisPubSub: RedisPubSubService,
    private readonly logger: AppLoggerService,
  ) {}

  afterInit() {
    this.logger.log('TrackingGateway initialized on namespace: /tracking', 'TrackingGateway');
  }

  async handleConnection(client: Socket) {
    const token =
      client.handshake.auth?.token ||
      (client.handshake.headers['authorization'] as string)?.replace(/^Bearer\s+/i, '');

    if (!token) {
      this.logger.warn(`Rejected unauthenticated /tracking socket: ${client.id}`, 'TrackingGateway');
      client.disconnect(true);
      return;
    }

    try {
      const decoded = jwt.verify(token, envConfig.jwt.secret) as {
        sub: string;
        email?: string;
        role?: string;
      };
      client.data.user = {
        id: decoded.sub,
        email: decoded.email || '',
        role: (decoded.role as Role) || Role.CUSTOMER,
      };
    } catch (err: any) {
      this.logger.warn(`Rejected invalid /tracking JWT (${client.id}): ${err.message}`, 'TrackingGateway');
      client.disconnect(true);
      return;
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.debug(`Disconnected /tracking socket: ${client.id}`, 'TrackingGateway');
  }

  @SubscribeMessage('join_order_tracking')
  async handleJoinOrderTracking(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { orderId?: string } | string,
  ) {
    const orderId = typeof payload === 'string' ? payload : payload?.orderId;
    const user = client.data.user as { id: string; role: Role } | undefined;

    if (!user || !orderId) {
      return { ok: false, error: 'Unauthorized or missing orderId' };
    }

    const order = await this.prisma.order
      .findUnique({
        where: { id: orderId },
        select: {
          id: true,
          userId: true,
          orderStatus: true,
          restaurant: {
            select: {
              members: {
                where: { userId: user.id, isActive: true },
                select: { id: true },
              },
            },
          },
          deliveryAssignment: { select: { driverId: true } },
        },
      })
      .catch(() => null);

    if (!order) {
      return { ok: false, error: 'Order not found' };
    }

    const isOwnerCustomer = order.userId === user.id;
    const isRestaurantOwner = (order.restaurant?.members?.length ?? 0) > 0;
    const isAssignedRider = order.deliveryAssignment?.driverId === user.id;
    const isAdmin = user.role === Role.ADMIN;

    if (!isOwnerCustomer && !isRestaurantOwner && !isAssignedRider && !isAdmin) {
      this.logger.warn(`Forbidden join_order_tracking by user ${user.id} on order ${orderId}`, 'TrackingGateway');
      return { ok: false, error: 'Forbidden: You do not own this order' };
    }

    if (
      order.orderStatus === OrderStatus.DELIVERED ||
      order.orderStatus === OrderStatus.CANCELLED
    ) {
      await this.redisPubSub.deleteOrderTrackingLocation(orderId);
      return {
        ok: false,
        stopped: true,
        status: order.orderStatus,
        cachedLocation: null,
      };
    }

    const room = `order:${orderId}`;
    await client.join(room);

    const cachedLocation = await this.redisPubSub.getOrderTrackingLocation(orderId);
    if (cachedLocation) {
      client.emit('rider:location_update', cachedLocation);
    }

    return {
      ok: true,
      room,
      status: order.orderStatus,
      cachedLocation,
    };
  }

  @SubscribeMessage('rider_location_ping')
  async handleRiderLocationPing(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: {
      orderId: string;
      riderId?: string;
      lat: number;
      lng: number;
      heading?: number;
    },
  ) {
    const user = client.data.user as { id: string; role: Role } | undefined;
    const orderId = payload?.orderId;
    const lat = Number(payload?.lat);
    const lng = Number(payload?.lng);
    const heading = Number(payload?.heading ?? 0);

    if (!user || !orderId || Number.isNaN(lat) || Number.isNaN(lng)) {
      return { ok: false, error: 'Invalid rider_location_ping payload' };
    }

    if (user.role !== Role.DELIVERY_PARTNER && user.role !== Role.ADMIN) {
      return { ok: false, error: 'Forbidden: Rider role required' };
    }

    const order = await this.prisma.order
      .findUnique({
        where: { id: orderId },
        select: {
          id: true,
          orderStatus: true,
          deliveryAssignment: { select: { driverId: true } },
        },
      })
      .catch(() => null);

    if (!order) {
      return { ok: false, error: 'Order not found' };
    }

    if (
      order.orderStatus === OrderStatus.DELIVERED ||
      order.orderStatus === OrderStatus.CANCELLED
    ) {
      await this.stopTrackingForOrder(orderId, order.orderStatus);
      return { ok: false, stopped: true, status: order.orderStatus };
    }

    const assignedDriverId = order.deliveryAssignment?.driverId;
    if (user.role !== Role.ADMIN && assignedDriverId !== user.id) {
      this.logger.warn(
        `Forbidden rider_location_ping by ${user.id} on order ${orderId} (assigned: ${assignedDriverId})`,
        'TrackingGateway',
      );
      return { ok: false, error: 'Forbidden: Only assigned rider can emit updates' };
    }

    const locationUpdate = {
      orderId,
      riderId: payload.riderId || user.id,
      lat,
      lng,
      heading: Number.isNaN(heading) ? 0 : heading,
      updatedAt: new Date().toISOString(),
    };

    // Cache latest position in Redis with a 2-hour (7200s) TTL
    await this.redisPubSub.setOrderTrackingLocation(orderId, locationUpdate, 7200);
    await this.redisPubSub.addRiderGeo(locationUpdate.riderId, lat, lng);

    this.server?.to(`order:${orderId}`).emit('rider:location_update', locationUpdate);

    return { ok: true, ...locationUpdate };
  }

  /**
   * Automatically stop broadcasting and clean up the Redis key when order reaches DELIVERED or CANCELLED.
   */
  async stopTrackingForOrder(orderId: string, status: OrderStatus): Promise<void> {
    if (!orderId) return;
    await this.redisPubSub.deleteOrderTrackingLocation(orderId);
    const room = `order:${orderId}`;
    this.server?.to(room).emit('tracking:stopped', {
      orderId,
      status,
      timestamp: new Date().toISOString(),
    });
    if (this.server) {
      try {
        this.server.in(room).socketsLeave(room);
      } catch {
        // Ignored
      }
    }
  }
}
