import { Injectable, NestMiddleware, HttpStatus } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

interface BucketEntry {
  count: number;
  resetAt: number;
}

/**
 * Lightweight in-memory sliding-window rate limiter for API protection.
 * Prevents abusive bursts from exhausting DB connections at scale.
 */
@Injectable()
export class RateLimitMiddleware implements NestMiddleware {
  private readonly buckets = new Map<string, BucketEntry>();
  private readonly windowMs = parseInt(process.env.RATE_LIMIT_TTL_MS || '60000', 10);
  private readonly maxRequests = parseInt(process.env.RATE_LIMIT_MAX || '300', 10);
  private readonly otpMaxRequests = parseInt(process.env.OTP_RATE_LIMIT_MAX || '15', 10);

  use(req: Request, res: Response, next: NextFunction) {
    const now = Date.now();
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const isOtpRoute = req.originalUrl?.includes('/auth/otp/');
    const limit = isOtpRoute ? this.otpMaxRequests : this.maxRequests;
    const key = `${isOtpRoute ? 'otp' : 'api'}:${ip}`;

    // Periodic cleanup to keep memory bounded
    if (this.buckets.size > 20_000) {
      for (const [k, v] of this.buckets.entries()) {
        if (v.resetAt <= now) this.buckets.delete(k);
      }
    }

    const entry = this.buckets.get(key);
    if (!entry || entry.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + this.windowMs });
      return next();
    }

    entry.count += 1;
    if (entry.count > limit) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(HttpStatus.TOO_MANY_REQUESTS).json({
        success: false,
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        errorCode: 'TooManyRequests',
        message: 'Too many requests. Please slow down and try again shortly.',
      });
    }

    return next();
  }
}
