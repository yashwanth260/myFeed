# Feedo REST API Endpoints Reference

Base prefix: `/api/v1` (Swagger disabled when `NODE_ENV=production`).

## Health & Platform
- `GET /api/v1/health`, `/liveness`, `/readiness` — Public health & dependency probes.
- `GET /api/v1/settings/public` — Public platform fees/rules.
- `GET /api/v1/settings/delivery-quote` — Delivery fee quote.

## Authentication (`/auth`)
- `POST /api/v1/auth/register` — Register user.
- `POST /api/v1/auth/login` — Email/password login.
- `POST /api/v1/auth/refresh` — Refresh JWT access token.
- `POST /api/v1/auth/google-session` — Exchange verified Google OAuth email for Feedo JWT + role profile (`CUSTOMER`, `RESTAURANT_OWNER`, `DELIVERY_PARTNER`).
- `POST /api/v1/auth/customer-register` — Complete customer profile & initial address.
- `POST /api/v1/auth/otp/send`, `/otp/verify` — Rate-limited OTP endpoints (15 req/min).
- `GET /api/v1/auth/me` (`JwtAuthGuard`) — Current authenticated user.

## Restaurants (`/restaurants`, `/catalog`)
- `POST /api/v1/restaurants/register` — Restaurant onboarding.
- `GET /api/v1/restaurants/:idOrSlug` — Public restaurant & menu details.
- `GET /api/v1/restaurants/bank-verifications` (`ADMIN`) — List bank proofs.
- `POST /api/v1/restaurants/bank-verifications/:id/approve|reject` (`ADMIN`) — Review bank proofs.
- `POST /api/v1/restaurants/:idOrSlug/bank-details` (`RESTAURANT_OWNER`, `ADMIN`) — Submit bank details.
- `PUT /api/v1/catalog/*` (`RESTAURANT_OWNER`, `ADMIN`) — Menu updates.

## Orders & Payments (`/orders`, `/payments`)
- `GET /api/v1/orders`, `POST /api/v1/orders`, `GET /api/v1/orders/:id`, `PATCH /api/v1/orders/:id/status`, `POST /api/v1/orders/:id/dispatch` (`JwtAuthGuard`).
- `POST /api/v1/payments/create-order`, `POST /api/v1/payments/create-razorpay-order`, `POST /api/v1/payments/verify`, `POST /api/v1/create-order`, `POST /api/v1/verify-payment` (`JwtAuthGuard`).
- `POST /api/v1/payments/webhook` — Public webhook secured by `x-razorpay-signature` HMAC validation.

## Delivery (`/delivery`, `/riders`)
- `POST /api/v1/delivery/register` — Partner onboarding submission.
- `GET /api/v1/delivery/partners/:id` — Partner status lookup.
- `POST /api/v1/delivery/duty`, `GET /api/v1/delivery/offers`, `POST /api/v1/delivery/offers/:orderId/accept`, `POST /api/v1/delivery/orders/:orderId/step`, `POST /api/v1/delivery/location`, `GET /api/v1/delivery/earnings` (`JwtAuthGuard`, `RolesGuard`: `DELIVERY_PARTNER`, `ADMIN`).

## Admin (`/admin`)
- `POST /api/v1/admin/auth/edit-login`, `view-login`, `register-master`.
- All `/api/v1/admin/*` routes require `JwtAuthGuard`, `RolesGuard` (`Role.ADMIN`), and `AdminWriteGuard` (plus `MasterAdminGuard` for `/admin/team*`).
