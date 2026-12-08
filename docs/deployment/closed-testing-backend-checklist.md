# Google Play Closed Testing — Backend & Flutter Checklist

## Backend & Database
- [x] Non-destructive migration command (`npx prisma migrate deploy`) configured in `render.yaml`
- [x] Production secret validation (`JWT_SECRET`, `JWT_REFRESH_SECRET`, `DATABASE_URL`) enforced
- [x] Security headers (`nosniff`, `DENY`, `HSTS`) and `CORS_ORIGINS` lock configured
- [x] Sensitive payment & restaurant bank-verification routes guarded with `JwtAuthGuard` & `RolesGuard`
- [x] Rate limiting (`RateLimitMiddleware`) active (300 req/min general, 15 req/min OTP)
- [x] Automated backup scripts (`scripts/backup-db.sh`, `scripts/backup-db.ps1`) created
- [ ] Managed Postgres (PostGIS), Redis (TLS), and MongoDB Atlas provisioned in cloud host
- [ ] Firebase Admin credentials (`FIREBASE_*`) configured for push notifications
- [ ] Razorpay kept in **Test Mode** (`rzp_test_*`) for closed testing

## Flutter Apps (`customer_flutter`, `restaurant_flutter`, `delivery_flutter`)
- [x] `AppConfig` added in all 3 apps with `--dart-define=API_BASE_URL` and `kReleaseMode` HTTPS/non-localhost guard
- [x] `DeliveryApiService` & `RestaurantApiService` updated with JWT `Authorization` headers, timeouts, and release-mode error propagation
- [ ] Add `firebase_messaging`, `flutter_secure_storage`, and `google-services.json` to each Flutter app before Play Console upload
- [ ] Complete Customer Flutter Auth/Home/Cart/Checkout screens (if shipping `customer_flutter` instead of wrapped `customer_web`)
- [ ] Build release AABs with `--dart-define=FEEDO_ENV=staging --dart-define=API_BASE_URL=https://...`
