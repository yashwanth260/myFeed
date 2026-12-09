import { Controller, Post, Body, Get, Query, Res, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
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

  @Get('oauth-callback')
  oauthCallback(@Query('scheme') scheme: string | undefined, @Res() res: any) {
    const allowedSchemes = new Set([
      'com.customer.feedo',
      'com.restaurant.feedo',
      'com.delivery.feedo',
    ]);
    const safeScheme = scheme && allowedSchemes.has(scheme) ? scheme : 'com.customer.feedo';
    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Returning to Feedo...</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;background:#0a0a0d;color:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center}
    .card{max-width:360px;width:100%;background:#141419;border:1px solid #27272f;border-radius:16px;padding:28px 22px}
    .btn{display:inline-block;margin-top:18px;padding:13px 22px;background:#facc15;color:#111827;font-weight:800;border-radius:12px;text-decoration:none;font-size:15px}
    p{color:#9ca3af;font-size:14px;line-height:1.5}
  </style>
</head>
<body>
  <div class="card">
    <h2>Google Sign-In Complete</h2>
    <p>Returning you to the Feedo app now...</p>
    <a id="openApp" class="btn" href="${safeScheme}://auth/callback">Open Feedo App</a>
  </div>
  <script>
    (function(){
      var suffix = window.location.hash || window.location.search || '';
      var target = '${safeScheme}://auth/callback' + suffix;
      var btn = document.getElementById('openApp');
      if (btn) btn.setAttribute('href', target);
      window.location.replace(target);
    })();
  </script>
</body>
</html>`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.status(200).send(html);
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
