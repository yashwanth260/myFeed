import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { DeliveryService } from './delivery.service';
import { AuthService } from '../auth/auth.service';
import {
  SetDutyStatusDto,
  AcceptOfferDto,
  AdvanceDeliveryStepDto,
  RecordLocationDto,
} from './dto/delivery.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '@prisma/client';

@Controller('delivery')
export class DeliveryController {
  constructor(
    private readonly deliveryService: DeliveryService,
    private readonly authService: AuthService,
  ) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  async registerPartner(@Body() dto: any) {
    const partner = await this.deliveryService.registerPartner(dto);
    const auth = await this.authService.verifyOtpAndLogin(
      dto.phone || '+91 98765 43210',
      Role.DELIVERY_PARTNER,
      dto.name || dto.fullName,
    );
    return { ...partner, accessToken: auth.accessToken, refreshToken: auth.refreshToken };
  }

  @Get('partners/:id')
  async getPartnerStatus(@Param('id') id: string) {
    return this.deliveryService.getPartnerStatus(id);
  }

  @Post('duty')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.DELIVERY_PARTNER, Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  async setDuty(@Body() dto: SetDutyStatusDto) {
    return this.deliveryService.setDutyStatus(dto);
  }

  @Get('offers')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.DELIVERY_PARTNER, Role.ADMIN)
  async getOffers(@Query('driverId') driverId?: string) {
    return this.deliveryService.fetchAvailableOffers(driverId);
  }

  @Post('offers/:orderId/accept')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.DELIVERY_PARTNER, Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  async acceptOffer(
    @Param('orderId') orderId: string,
    @Body() dto: AcceptOfferDto,
  ) {
    return this.deliveryService.acceptOffer(orderId, dto?.driverId);
  }

  @Post('orders/:orderId/step')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.DELIVERY_PARTNER, Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  async advanceStep(
    @Param('orderId') orderId: string,
    @Body() dto: AdvanceDeliveryStepDto,
  ) {
    return this.deliveryService.advanceDeliveryStep(orderId, dto.step, dto.driverId, dto.code || dto.otp);
  }

  @Post('location')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.DELIVERY_PARTNER, Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  async recordLocation(@Body() dto: RecordLocationDto) {
    return this.deliveryService.recordLocation(dto);
  }

  @Get('slots')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.DELIVERY_PARTNER, Role.ADMIN)
  async getSlots(@Query('partnerId') partnerId: string, @Query('date') date?: string) {
    return this.deliveryService.getSlotsForPartner(partnerId || 'FD-P-10294', date);
  }

  @Post('slots/book')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.DELIVERY_PARTNER, Role.ADMIN)
  @HttpCode(HttpStatus.CREATED)
  async bookSlot(@Body() body: any) {
    return this.deliveryService.bookSlot(body.partnerId || 'FD-P-10294', body.slotCode, body.date);
  }

  @Post('slots/:id/cancel')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.DELIVERY_PARTNER, Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  async cancelSlot(@Param('id') id: string, @Body() body: any) {
    return this.deliveryService.cancelSlot(body.partnerId || 'FD-P-10294', id);
  }

  @Post('slots/:id/complete')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.DELIVERY_PARTNER, Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  async completeSlot(@Param('id') id: string, @Body() body: any) {
    return this.deliveryService.completeSlot(body.partnerId || 'FD-P-10294', id);
  }

  @Get('earnings')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.DELIVERY_PARTNER, Role.ADMIN)
  async getEarnings(@Query('partnerId') partnerId: string, @Query('date') date?: string) {
    return this.deliveryService.getPartnerEarningsAndIncentives(partnerId || 'FD-P-10294', date);
  }

  @Get('orders/history')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.DELIVERY_PARTNER, Role.ADMIN)
  async getOrderHistory(@Query('driverId') driverId?: string) {
    return this.deliveryService.fetchDriverOrderHistory(driverId);
  }
}
