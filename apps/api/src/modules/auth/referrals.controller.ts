import { Controller, Get, Post, Body, Query, HttpCode, HttpStatus } from '@nestjs/common';
import { AuthService } from './auth.service';

@Controller('referrals')
export class ReferralsController {
  constructor(private readonly authService: AuthService) {}

  @Get('profile')
  getProfile(
    @Query('customer_id') customerId?: string,
    @Query('phone') phone?: string,
    @Query('name') name?: string,
  ) {
    return this.authService.getReferralProfileSummary(
      customerId || 'usr_feedo_harsha',
      phone || '+91 98765 43210',
      name || 'Feedo User',
    );
  }

  @Get('partner-stats')
  getPartnerStats(
    @Query('partnerId') partnerId?: string,
    @Query('code') code?: string,
  ) {
    return this.authService.getPartnerReferralStats(partnerId || '', code);
  }

  @Post('register-referee')
  @HttpCode(HttpStatus.OK)
  async registerReferee(@Body() body: any) {
    return this.authService.applyReferralReward({
      refereeId: String(body?.referee_customer_id || body?.refereeId || ''),
      refereeName: String(body?.referee_name || body?.refereeName || 'New User'),
      refereePhone: String(body?.referee_phone || body?.refereePhone || ''),
      referralCode: String(body?.referral_code || body?.referralCode || ''),
    });
  }

  @Post('use-benefit')
  @HttpCode(HttpStatus.OK)
  useBenefit(@Body() body: any) {
    return { success: true, applied: body?.benefit_type || 'NONE' };
  }

  @Post('order-completed')
  @HttpCode(HttpStatus.OK)
  orderCompleted() {
    return { success: true, reward_issued: false };
  }

  @Post('order-cancelled')
  @HttpCode(HttpStatus.OK)
  orderCancelled() {
    return { success: true };
  }
}
