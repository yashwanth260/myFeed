import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { envConfig } from '../../config/env.config';
import { RedisPubSubService } from '../redis-pubsub/redis-pubsub.service';

interface OtpRecord {
  otp: string;
  expiresAt: number;
  attemptsLeft: number;
  smsSent?: boolean;
}

@Injectable()
export class OtpService {
  private readonly logger = new Logger('OtpService');
  private readonly memoryCache = new Map<string, OtpRecord>();
  private readonly ttlSeconds = 300; // 5 minutes

  constructor(private readonly redisPubSub: RedisPubSubService) {}

  private normalizePhone(phone: string): string {
    const digits = String(phone || '').replace(/\D/g, '');
    return digits.length >= 10 ? digits.slice(-10) : digits;
  }

  private otpKey(normalizedPhone: string): string {
    return `otp:${normalizedPhone}`;
  }

  private async dispatchRealSms(norm10: string, otp: string): Promise<'twilio' | 'msg91' | null> {
    const e164 = `+91${norm10}`;

    // 1. Twilio Programmable SMS
    const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim();
    const twilioToken = process.env.TWILIO_AUTH_TOKEN?.trim();
    const twilioFrom = process.env.TWILIO_PHONE_NUMBER?.trim();
    if (twilioSid && twilioToken && twilioFrom) {
      const auth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
      const body = new URLSearchParams({
        To: e164,
        From: twilioFrom,
        Body: `Your Feedo verification OTP is ${otp}. Valid for 5 minutes. Do not share this code.`,
      });
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        this.logger.error(`Twilio SMS failed (${res.status}): ${errText}`);
        throw new BadRequestException('Failed to send SMS OTP via Twilio. Check Twilio credentials or verified number.');
      }
      this.logger.log(`[TWILIO SMS] Sent 6-digit OTP to ${e164}`);
      return 'twilio';
    }

    // 2. MSG91 Flow / OTP API (India DLT)
    const msg91Key = process.env.MSG91_AUTH_KEY?.trim();
    const msg91Template = process.env.MSG91_TEMPLATE_ID?.trim();
    if (msg91Key && msg91Template && !msg91Key.includes('your_')) {
      const res = await fetch('https://control.msg91.com/api/v5/otp', {
        method: 'POST',
        headers: {
          authkey: msg91Key,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          template_id: msg91Template,
          mobile: `91${norm10}`,
          otp,
          otp_expiry: 5,
        }),
      });
      const msg91Json = await res.json().catch(() => ({} as any));
      if (!res.ok || msg91Json?.type === 'error') {
        this.logger.error(`MSG91 SMS failed (${res.status}): ${JSON.stringify(msg91Json)}`);
        throw new BadRequestException(msg91Json?.message || 'Failed to send SMS OTP via MSG91.');
      }
      this.logger.log(`[MSG91 SMS] Sent 6-digit OTP to ${e164}`);
      return 'msg91';
    }

    return null;
  }

  async sendOtp(
    phone: string,
  ): Promise<{ success: boolean; message: string; smsSent?: boolean; debugOtp?: string; expiresInSeconds: number }> {
    const norm = this.normalizePhone(phone);
    if (!norm || !/^[6-9]\d{9}$/.test(norm)) {
      throw new BadRequestException('Please enter a valid 10-digit Indian mobile number (starting with 6-9)');
    }

    const isProd = envConfig.nodeEnv === 'production';
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const provider = await this.dispatchRealSms(norm, otp);
    const smsSent = provider !== null;

    const record: OtpRecord = {
      otp,
      expiresAt: Date.now() + this.ttlSeconds * 1000,
      attemptsLeft: 5,
      smsSent,
    };

    // Store in Redis (distributed) + in-memory fallback
    await this.redisPubSub.setSession(this.otpKey(norm), record as unknown as Record<string, unknown>, this.ttlSeconds);
    this.memoryCache.set(norm, record);

    if (smsSent) {
      return {
        success: true,
        smsSent: true,
        message: `6-digit OTP sent via SMS to +91 ${norm}`,
        expiresInSeconds: this.ttlSeconds,
      };
    }

    if (isProd) {
      this.logger.warn(`No SMS provider configured in production for +91${norm}`);
      throw new BadRequestException('SMS provider is not configured on the server.');
    }

    this.logger.log(`[FREE REDIS OTP] Generated 6-digit OTP for +91${norm}: ${otp}`);
    return {
      success: true,
      smsSent: false,
      message: `6-digit OTP generated for +91 ${norm} (Code: ${otp})`,
      debugOtp: otp,
      expiresInSeconds: this.ttlSeconds,
    };
  }

  async verifyOtp(phone: string, otp: string): Promise<boolean> {
    const norm = this.normalizePhone(phone);
    const cleanOtp = String(otp || '').trim();
    if (!norm || !cleanOtp) {
      throw new BadRequestException('Phone number and OTP are required');
    }

    const isProd = envConfig.nodeEnv === 'production';
    const key = this.otpKey(norm);
    const cached = (await this.redisPubSub.getSession<OtpRecord>(key)) || this.memoryCache.get(norm);

    if (cached && cached.otp) {
      if (Date.now() > cached.expiresAt) {
        this.memoryCache.delete(norm);
        await this.redisPubSub.setSession(key, {}, 1);
        throw new BadRequestException('OTP expired. Please request a new OTP.');
      }

      if (cached.attemptsLeft <= 0) {
        this.memoryCache.delete(norm);
        await this.redisPubSub.setSession(key, {}, 1);
        throw new BadRequestException('Too many invalid attempts. Please request a new OTP.');
      }

      // When real SMS was sent, require exact OTP match (no dev bypass)
      const allowDevBypass = !isProd && !cached.smsSent;
      const matches = cached.otp === cleanOtp || (allowDevBypass && cleanOtp === '123456');
      if (!matches) {
        const updated: OtpRecord = { ...cached, attemptsLeft: cached.attemptsLeft - 1 };
        const remainingSec = Math.max(1, Math.ceil((cached.expiresAt - Date.now()) / 1000));
        await this.redisPubSub.setSession(key, updated as unknown as Record<string, unknown>, remainingSec);
        this.memoryCache.set(norm, updated);
        throw new BadRequestException(`Invalid OTP code. ${updated.attemptsLeft} attempt(s) remaining.`);
      }

      this.memoryCache.delete(norm);
      await this.redisPubSub.setSession(key, {}, 1);
      return true;
    }

    if (!isProd && (cleanOtp === '1234' || cleanOtp === '123456' || cleanOtp === '4281')) {
      return true;
    }

    throw new BadRequestException('OTP expired or not found. Please request a new OTP.');
  }
}
