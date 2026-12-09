import 'reflect-metadata';
import './config/sanitize-env';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ExpressAdapter } from '@nestjs/platform-express';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const express = require('express');
import { AppModule } from './app.module';
import { envConfig, validateProductionEnv } from './config/env.config';
import { AppLoggerService } from './common/logger/app-logger.service';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';

const server = express();
let isInitialized = false;
let initPromise: Promise<void> | null = null;

async function ensureAppInitialized(): Promise<void> {
  if (isInitialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    validateProductionEnv();
    const logger = new AppLoggerService();
    const app = await NestFactory.create(AppModule, new ExpressAdapter(server), {
      logger,
      bufferLogs: true,
      rawBody: true,
    });

    server.disable('x-powered-by');
    app.use(express.json({ limit: '50mb' }));
    app.use(express.urlencoded({ extended: true, limit: '50mb' }));
    app.use((_req: any, res: any, next: any) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
      res.setHeader('Permissions-Policy', 'geolocation=(self)');
      if (envConfig.nodeEnv === 'production') {
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
      }
      next();
    });

    app.setGlobalPrefix(envConfig.apiPrefix);
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
        validationError: { target: false, value: false },
      }),
    );

    app.useGlobalFilters(new GlobalExceptionFilter(logger));
    app.useGlobalInterceptors(new LoggingInterceptor(logger), new TransformInterceptor());

    const corsOriginsEnv = process.env.CORS_ORIGINS || (envConfig.nodeEnv === 'production' ? '' : '*');
    app.enableCors({
      origin: corsOriginsEnv === '*' ? true : corsOriginsEnv.split(',').map((o) => o.trim()).filter(Boolean),
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      credentials: true,
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Correlation-ID', 'X-Requested-With', 'x-razorpay-signature'],
    });

    await app.init();
    isInitialized = true;
  })();

  return initPromise;
}

export default async function handler(req: any, res: any) {
  await ensureAppInitialized();
  return server(req, res);
}
