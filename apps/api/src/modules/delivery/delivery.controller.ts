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
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';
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
    const refCode = String(dto?.referralCode || dto?.referral_code || '').trim();
    if (refCode) {
      await this.authService
        .applyReferralReward({
          refereeId: auth?.user?.id || partner.id,
          refereeName: partner.name,
          refereePhone: partner.phone,
          referralCode: refCode,
        })
        .catch(() => {});
    }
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
  async setDuty(
    @Body() dto: SetDutyStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.deliveryService.setDutyStatus(dto, user?.id, user?.phone);
  }

  @Get('offers')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.DELIVERY_PARTNER, Role.ADMIN)
  async getOffers(
    @Query('driverId') driverId?: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const parsedLat = lat !== undefined ? Number(lat) : undefined;
    const parsedLng = lng !== undefined ? Number(lng) : undefined;
    return this.deliveryService.fetchAvailableOffers(
      driverId || user?.id,
      user?.id,
      user?.phone,
      Number.isFinite(parsedLat) ? parsedLat : undefined,
      Number.isFinite(parsedLng) ? parsedLng : undefined,
    );
  }

  @Post('offers/:orderId/accept')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.DELIVERY_PARTNER, Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  async acceptOffer(
    @Param('orderId') orderId: string,
    @Body() dto: AcceptOfferDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.deliveryService.acceptOffer(orderId, dto?.driverId || user?.id, user?.id, user?.phone);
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
  async recordLocation(
    @Body() dto: RecordLocationDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.deliveryService.recordLocation(dto, user?.id);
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

  @Get('weekly-earnings')
  async getWeeklyEarnings(
    @Query('partnerId') partnerId?: string,
    @Query('weekStart') weekStart?: string,
  ) {
    return this.deliveryService.getWeeklyEarningsAndPayout(partnerId || 'FD-P-10294', weekStart);
  }

  @Post('weekly-payouts/settle')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  async settleWeeklyPayout(@Body() body: any) {
    return this.deliveryService.settleWeeklyPayout(body);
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

  @Post('login-history')
  @HttpCode(HttpStatus.CREATED)
  async recordLoginHistory(@Body() body: any) {
    return this.deliveryService.recordLoginHistory(body);
  }

  @Get('login-history')
  async getLoginHistory(@Query('driverId') driverId?: string) {
    return this.deliveryService.getLoginHistory(driverId);
  }

  @Post('slots/weekly')
  @HttpCode(HttpStatus.OK)
  async saveWeeklySlots(@Body() body: { partnerId?: string; bookingDate: string; slotIds: string[] }) {
    return this.deliveryService.saveWeeklySlotsForDay(
      body.partnerId || 'usr-delivery-01',
      body.bookingDate,
      Array.isArray(body.slotIds) ? body.slotIds : [],
    );
  }

  @Get('slots/weekly')
  async getWeeklySlots(@Query('partnerId') partnerId?: string) {
    return this.deliveryService.getWeeklySlots(partnerId || 'usr-delivery-01');
  }

  @Get('store-products')
  async getStoreProducts() {
    return this.deliveryService.getVisibleStoreProducts();
  }
}
