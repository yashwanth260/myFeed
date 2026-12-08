import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { DeliveryService } from './delivery.service';
import { RedisPubSubService } from '../redis-pubsub/redis-pubsub.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

@Controller('riders')
export class RidersController {
  constructor(
    private readonly deliveryService: DeliveryService,
    private readonly redisPubSub: RedisPubSubService,
  ) {}

  @Post('location')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.DELIVERY_PARTNER, Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  async updateRiderLocation(
    @Body()
    body: {
      driverId?: string;
      lat?: number;
      lng?: number;
      coords?: { lat: number; lng: number; heading?: number; speed?: number };
      heading?: number;
      speed?: number;
      orderId?: string;
      isOnline?: boolean;
    },
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const riderId = user?.id || body.driverId || 'usr-delivery-01';
    if (body.isOnline === false) {
      await this.redisPubSub.removeRiderGeo(riderId);
      return { riderId, isOnline: false, removedFromGeo: true };
    }

    const lat = Number(body.coords?.lat ?? body.lat);
    const lng = Number(body.coords?.lng ?? body.lng);
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      return { riderId, updated: false, message: 'Valid lat and lng are required' };
    }

    await this.redisPubSub.addRiderGeo(riderId, lat, lng);
    return this.deliveryService.recordLocation(
      {
        driverId: riderId,
        orderId: body.orderId,
        coords: {
          lat,
          lng,
          heading: body.coords?.heading ?? body.heading ?? 0,
          speed: body.coords?.speed ?? body.speed ?? 0,
        },
      } as any,
      riderId,
    );
  }
}
