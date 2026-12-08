# Feedo Deployment Guide (Staging & Production)

## 1. Prerequisites
- Managed **PostgreSQL 15+ with PostGIS** (`sslmode=require`).
- Managed **Redis** (TLS enabled) for Pub/Sub & BullMQ.
- Managed **MongoDB Atlas** cluster (for catalog module).
- HTTPS reverse proxy / PaaS ingress (Render, Railway, AWS ALB, or Nginx + Let's Encrypt).

## 2. Database Migration (Non-Destructive)
Never run `prisma db push --accept-data-loss` in staging or production. Always run:
```bash
npm run prisma:generate
npx prisma migrate deploy
```

## 3. Build & Start API
```bash
npm ci --legacy-peer-deps
npm run build:api
NODE_ENV=production npm run start:api
```
Health check: `GET https://<api-domain>/api/v1/health` must return HTTP `200`.

## 4. Flutter Release Builds (Google Play Closed Testing)
Build each Flutter app with explicit HTTPS `--dart-define` endpoints (release builds reject `localhost`, `127.0.0.1`, `10.0.2.2`, and `http://`):
```bash
# Staging Closed Testing
flutter build appbundle --release \
  --dart-define=FEEDO_ENV=staging \
  --dart-define=API_BASE_URL=https://api-staging.yourdomain.com/api/v1

# Production
flutter build appbundle --release \
  --dart-define=FEEDO_ENV=production \
  --dart-define=API_BASE_URL=https://api.yourdomain.com/api/v1
```
