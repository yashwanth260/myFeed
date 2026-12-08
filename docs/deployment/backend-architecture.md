# Feedo Backend Architecture

## 1. Core Stack
- **API Framework:** NestJS + Express (`apps/api/src/main.ts`, `apps/api/src/app.module.ts`), bundled to `apps/api/dist/bundle.cjs`.
- **Real-Time Transport:** Socket.IO (`OrderLifecycleGateway`) for live order status and rider GPS telemetry.
- **Primary Database:** PostgreSQL + Prisma ORM (`prisma/schema.prisma`) with PostGIS spatial indexing (`20261207000000_radius_discovery_postgis`).
- **Secondary Stores:**
  - MongoDB (`MONGODB_URI`) for dynamic catalog storage.
  - Redis (`REDIS_HOST`/`REDIS_PORT`) for Pub/Sub and BullMQ background job queues.
  - Local JSON fallback (`apps/api/data/feedo-db.json` via `local-db.ts`) for offline local dev only.

## 2. Application Modules
- `AuthModule`: JWT access/refresh tokens, password auth, OTP (`/auth/otp/*`), Google OAuth session (`/auth/google-session`), and customer registration.
- `RestaurantsModule` & `CatalogModule`: Restaurant onboarding, menu categories/items, bank verification workflow, and search.
- `OrdersModule` & `PaymentsModule`: Order lifecycle state machine, Razorpay order creation, HMAC signature verification, and webhook idempotency (`WebhookEvent`).
- `DeliveryModule`: Partner registration, duty status, order offers/acceptance, step transitions, GPS location updates, slots, and earnings.
- `AdminModule` & `SettingsModule`: RBAC-protected platform controls, commissions, coupons, coins, and Master/View Admin team accounts.
- `NotificationsModule` & `MapsModule`: Push notification hook (`firebaseMessaging`) and routing/geocoding endpoints.

## 3. Request Pipeline
1. HTTP security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS in production) & `x-powered-by` disabled.
2. `CorrelationIdMiddleware` & `RateLimitMiddleware` (sliding window: 300 req/min general, 15 req/min OTP).
3. Global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`, implicit transform).
4. `GlobalExceptionFilter`, `LoggingInterceptor`, and `TransformInterceptor`.
