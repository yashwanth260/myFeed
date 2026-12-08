# Feedo Environment Configuration

See `.env.production.example` for the complete template. Never commit `.env`, `.env.staging`, or `.env.production` to Git.

## Required Backend Variables
| Variable | Purpose | Production Requirement |
|---|---|---|
| `NODE_ENV` | Runtime mode | `production` (enables HSTS, disables Swagger, enforces strict secret validation) |
| `PORT` / `WS_PORT` | HTTP & WebSocket ports | `4000` / `3001` |
| `DATABASE_URL` | PostgreSQL connection | Managed Postgres with `?sslmode=require` (non-localhost) |
| `MONGODB_URI` | Catalog MongoDB URI | Managed MongoDB Atlas SRV URI |
| `REDIS_HOST` / `REDIS_PORT` / `REDIS_PASSWORD` / `REDIS_TLS` | Redis Pub/Sub & BullMQ | `REDIS_TLS=true` in cloud environments |
| `JWT_SECRET` / `JWT_REFRESH_SECRET` | Token signing | >= 32 random chars; startup fails in `production` if weak or default |
| `CORS_ORIGINS` | Allowed web origins | Comma-separated explicit HTTPS origins (no `*` in production) |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET` | Payment gateway | Keep `rzp_test_*` during closed testing unless live mode is explicitly approved |
| `SUPABASE_URL` / `SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY` | OAuth & Storage | Stored only on backend/PaaS env (never bundle `SERVICE_ROLE_KEY` in Flutter) |

## Flutter Build-Time Variables (`--dart-define`)
- `FEEDO_ENV`: `staging` or `production`
- `API_BASE_URL`: Explicit HTTPS URL (`https://api-staging.../api/v1` or `https://api.../api/v1`)
- `SOCKET_BASE_URL`: Optional override (defaults to `API_BASE_URL` without `/api/v1`)
- `RESTAURANT_ID`: Optional restaurant identifier for `restaurant_flutter`
