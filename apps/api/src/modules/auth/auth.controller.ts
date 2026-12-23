import { Controller, Post, Body, Get, Query, Req, Res, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { AuthService } from './auth.service';
import { OtpService } from './otp.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { upsertSharedUser, recordSharedActivity } from '../admin/shared-platform-store';

import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { envConfig } from '../../config/env.config';

const ALLOWED_SCHEMES = new Set([
  'com.customer.feedo',
  'com.restaurant.feedo',
  'com.delivery.feedo',
]);

function getOAuthStateSecret(): string {
  return process.env.GOOGLE_STATE_SECRET || envConfig.jwt.secret || 'feedo-oauth-state-fallback';
}

function signOAuthState(payload: { redirectTo: string; scheme: string; exp: number }): string {
  const body = Buffer.from(
    JSON.stringify({
      n: randomBytes(16).toString('base64url'),
      r: payload.redirectTo,
      s: payload.scheme,
      exp: payload.exp,
    }),
    'utf8',
  ).toString('base64url');
  const sig = createHmac('sha256', getOAuthStateSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyOAuthState(state: string | undefined): { redirectTo: string; scheme: string } | null {
  if (!state) return null;
  const parts = state.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expectedSig = createHmac('sha256', getOAuthStateSecret()).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      r?: string;
      s?: string;
      exp?: number;
    };
    if (!parsed?.exp || parsed.exp < Date.now()) return null;
    const redirectTo = parsed.r && isAllowedRedirectOrigin(parsed.r) ? parsed.r : '';
    const scheme = parsed.s && ALLOWED_SCHEMES.has(parsed.s) ? parsed.s : '';
    return { redirectTo, scheme };
  } catch {
    return null;
  }
}

function isAllowedRedirectOrigin(rawUrl: string): boolean {
  if (!rawUrl) return false;
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1') return true;
    if (host === '52-63-67-62.sslip.io' || host.endsWith('.sslip.io') || host === 'feedo-core-api.onrender.com' || host.endsWith('.feedo.app') || host.endsWith('.vercel.app') || host.endsWith('.netlify.app')) {
      return true;
    }
    const extraOrigins = (process.env.CORS_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return extraOrigins.some((o) => {
      try { return new URL(o).hostname.toLowerCase() === host; } catch { return false; }
    });
  } catch {
    return false;
  }
}

function resolvePublicOrigin(req: any): string {
  const fwdHost = String(req?.headers?.['x-forwarded-host'] || req?.get?.('host') || '').split(',')[0].trim();
  const fwdProto = String(req?.headers?.['x-forwarded-proto'] || req?.protocol || 'https').split(',')[0].trim();
  if (fwdHost) {
    const scheme = fwdHost.startsWith('localhost') || fwdHost.startsWith('127.0.0.1') ? fwdProto : 'https';
    return `${scheme}://${fwdHost}`;
  }
  return 'https://52-63-67-62.sslip.io';
}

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
  async googleSession(@Body() body: { idToken?: string; email?: string; fullName?: string; phone?: string; role?: any; businessCategory?: string }) {
    return this.authService.loginWithGoogle(body);
  }

  @Get('google/start')
  googleStart(
    @Req() req: any,
    @Query('redirect_to') redirectTo: string | undefined,
    @Query('scheme') scheme: string | undefined,
    @Res() res: any,
  ) {
    const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
    if (!clientId) {
      res.status(503).json({
        success: false,
        message: 'Direct Google OAuth is not configured yet. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the API.',
      });
      return;
    }

    const publicOrigin = resolvePublicOrigin(req);
    const callbackUrl =
      (process.env.GOOGLE_OAUTH_CALLBACK_URL || '').trim() ||
      `${publicOrigin}/api/v1/auth/google/callback`;

    const safeScheme = scheme && ALLOWED_SCHEMES.has(scheme) ? scheme : '';
    const safeRedirectTo = redirectTo && isAllowedRedirectOrigin(redirectTo) ? redirectTo : '';
    const stateToken = signOAuthState({
      redirectTo: safeRedirectTo,
      scheme: safeScheme,
      exp: Date.now() + 15 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: callbackUrl,
      response_type: 'code',
      scope: 'openid email profile',
      access_type: 'online',
      prompt: 'select_account',
      state: stateToken,
    });

    res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  }

  @Get('google/callback')
  async googleCallback(
    @Req() req: any,
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Res() res: any,
  ) {
    const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
    const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
    const publicOrigin = resolvePublicOrigin(req);
    const callbackUrl =
      (process.env.GOOGLE_OAUTH_CALLBACK_URL || '').trim() ||
      `${publicOrigin}/api/v1/auth/google/callback`;

    if (!code || !clientId || !clientSecret) {
      res.status(400).send('Google Sign-In configuration missing or authorization code invalid.');
      return;
    }

    const verifiedState = verifyOAuthState(state);
    if (!verifiedState) {
      res.status(403).send('Invalid or expired OAuth state nonce. Please retry signing in.');
      return;
    }
    const { redirectTo, scheme } = verifiedState;

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: callbackUrl,
          grant_type: 'authorization_code',
        }),
      });
      const tokenData: any = await tokenRes.json();
      const idToken = String(tokenData?.id_token || '');
      if (!tokenRes.ok || !idToken) {
        res.status(401).send('Failed to exchange Google authorization code.');
        return;
      }

      if (scheme && ALLOWED_SCHEMES.has(scheme)) {
        res.redirect(
          `${publicOrigin}/api/v1/auth/oauth-callback?scheme=${encodeURIComponent(scheme)}#access_token=${encodeURIComponent(idToken)}`,
        );
        return;
      }

      const safeOrigin = redirectTo && isAllowedRedirectOrigin(redirectTo) ? redirectTo : 'http://localhost:3000';
      res.redirect(`${safeOrigin.replace(/#.*$/, '')}#access_token=${encodeURIComponent(idToken)}`);
    } catch {
      res.status(500).send('Unexpected error during Google Sign-In callback.');
    }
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
