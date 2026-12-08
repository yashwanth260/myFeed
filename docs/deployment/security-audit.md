# Feedo Security Audit & Hardening Report

## Hardening Applied
1. **Production Secret Enforcement (`apps/api/src/config/env.config.ts`):** Added `validateProductionEnv()` called in `main.ts` to fail fast if `NODE_ENV=production` has missing/default `JWT_SECRET`, `JWT_REFRESH_SECRET` (< 32 chars), or a `localhost` `DATABASE_URL`.
2. **HTTP Security Headers & Fingerprinting (`apps/api/src/main.ts`):** Disabled `x-powered-by`; added `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: geolocation=(self)`, and production `Strict-Transport-Security`.
3. **CORS Restriction (`apps/api/src/main.ts`, `render.yaml`):** Removed `*` wildcard default in `NODE_ENV=production` and `render.yaml`.
4. **Endpoint Authorization (`payments.controller.ts`, `restaurants.controller.ts`):**
   - Added `@UseGuards(JwtAuthGuard)` to `RazorpayCheckoutController` (`/create-order`, `/verify-payment`).
   - Added `@UseGuards(JwtAuthGuard, RolesGuard)` + `@Roles(Role.ADMIN)` to `/restaurants/bank-verifications` and `/approve` / `/reject`.
   - Added `@UseGuards(JwtAuthGuard, RolesGuard)` + `@Roles(Role.RESTAURANT_OWNER, Role.ADMIN)` to `/restaurants/:idOrSlug/bank-details`.
5. **SQL Injection & Input Validation:** Prisma parameterized queries + global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`).
6. **Flutter Credential & Release Guard (`app_config.dart`):** Zero DB credentials or private API secrets exist in Flutter; release builds (`kReleaseMode`) throw `StateError` if `API_BASE_URL` uses `http://`, `localhost`, `127.0.0.1`, or `10.0.2.2`.

## Remaining Operational Items Before Public Launch
- Move base64 KYC/document uploads (`express.json({ limit: '50mb' })`) to pre-signed object storage (S3 / Supabase Storage) with strict MIME/magic-byte validation.
- Back `RateLimitMiddleware` with Redis when scaling API horizontally beyond 1 instance.
- Ensure backup artifacts (`*.sql.gz` / `*.dump`) are GPG-encrypted and stored in private access-controlled buckets.
