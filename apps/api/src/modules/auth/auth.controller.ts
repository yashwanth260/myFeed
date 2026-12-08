import { Controller, Post, Body, Get, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { AuthService } from './auth.service';
import { OtpService } from './otp.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { upsertSharedUser, recordSharedActivity } from '../admin/shared-platform-store';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly otpService: OtpService,
  ) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  async register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Body('refreshToken') refreshToken: string) {
    return this.authService.refreshTokens(refreshToken);
  }

  @Post('customer-register')
  @HttpCode(HttpStatus.CREATED)
  async registerCustomer(@Body() body: any) {
    return this.authService.registerCustomerProfile(body);
  }

  @Post('google-session')
  @HttpCode(HttpStatus.OK)
  async googleSession(@Body() body: { email: string; fullName?: string; phone?: string; role?: any }) {
    return this.authService.loginWithGoogle(body);
  }

  @Post('restaurant-session')
  @HttpCode(HttpStatus.OK)
  async ensureRestaurantSession(@Body() body: any) {
    const cleanPhone = String(body?.phone || '+919876543210').trim();
    return this.authService.verifyOtpAndLogin(
      cleanPhone,
      'RESTAURANT_OWNER',
      body?.fullName || body?.restaurantName || 'Restaurant Partner',
    );
  }

  @Post('referral/validate')
  @HttpCode(HttpStatus.OK)
  async validateReferral(
    @Body('referral_code') referralCode: string,
    @Body('referralCode') referralCodeCamel?: string,
    @Body('current_phone') currentPhone?: string,
  ) {
    return this.authService.validateReferralCode(referralCode || referralCodeCamel || '', currentPhone);
  }

  @Post('otp/send')
  @HttpCode(HttpStatus.OK)
  async sendOtp(@Body('phone') phone: string) {
    return this.otpService.sendOtp(phone || '+919876543210');
  }

  @Post('otp/verify')
  @HttpCode(HttpStatus.OK)
  async verifyOtp(
    @Body('phone') phone: string,
    @Body('otp') otp: string,
    @Body('role') role?: any,
    @Body('fullName') fullName?: string,
  ) {
    const cleanPhone = phone || '+919876543210';
    await this.otpService.verifyOtp(cleanPhone, otp);
    return this.authService.verifyOtpAndLogin(cleanPhone, role, fullName);
  }

  @Post('activity')
  @HttpCode(HttpStatus.OK)
  async trackActivity(@Body() body: any) {
    const user = upsertSharedUser({
      id: body.userId,
      fullName: body.fullName || body.name || 'Feedo User',
      email: body.email,
      phone: body.phone,
      role: body.role || 'CUSTOMER',
      loginMethod: body.loginMethod || 'OTP',
    });
    const activity = recordSharedActivity({
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: body.action || 'USER_ACTIVITY',
      targetType: body.targetType || 'USER',
      targetId: body.targetId || user.id,
      details: body.details || {},
    });
    return { user, activity };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async getProfile(@CurrentUser() user: AuthenticatedUser) {
    return user;
  }
}
