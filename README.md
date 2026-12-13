# DataGrid

Nigerian airtime, data & bills VTU platform + reseller engine.  
**Infrastructure Modernism** — control-room UI, phone-first, PWA-ready.

## Stack

- Next.js 16 (App Router + `proxy.ts`) + React 19 + TypeScript + Tailwind v4
- Prisma + **PostgreSQL** (Neon Postgres via `DATABASE_URL` / `DIRECT_URL`)
- Upstash Redis (sessions revocation, distributed rate limits, VTU idempotency, realtime pub/sub, caching)
- 6-digit OTP via **Sendchamp** (WhatsApp/SMS) & **Brevo** (Email SMTP) — simulated in dev (`OTP_MODE=simulate`)
- Payments via **Monnify** & **Paystack** (webhooks + server verification; simulation blocked in production)
- Vendored `api-router-data` VTU engine with multi-provider failover, price ceilings, and reconciliation cron

## Quick start

```bash
pnpm install
pnpm db:push
pnpm db:seed
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

### Demo credentials (dev seed only)

`prisma/seed.ts` refuses to run in `NODE_ENV=production` unless `ALLOW_PROD_SEED=1` is explicitly set.

| Role  | Login Path    | Credentials                                      | PIN  |
|-------|---------------|--------------------------------------------------|------|
| User  | `/login`      | Phone `08030000000` · 6-digit OTP `123456` (sim) | 1234 |
| Admin | `/auth/admin` | Username `admin` · Password `admin1234`          | 1234 |

OTP: `OTP_MODE=simulate` logs 6-digit codes to the server console (dev only). For production set `OTP_MODE=sendchamp`, `SENDCHAMP_API_KEY`, `BREVO_SMTP_USER`, and `BREVO_SMTP_PASS`.

## Scripts

| Command        | Purpose                        |
|----------------|--------------------------------|
| `pnpm dev`     | Dev server                     |
| `pnpm build`   | Production build               |
| `pnpm db:push` | Sync Prisma schema to Postgres |
| `pnpm db:seed` | Seed networks/plans (dev)      |
| `pnpm db:reset`| Wipe + reseed (dev)            |

## Money path & services

1. Sign in → **Wallet** → Fund via Monnify or Paystack (verified server-side + webhook idempotency).
2. **Data** / **Airtime** / **Electricity** / **Cable** / **Exam Pins** → validate destination → 4-digit PIN pad → atomic wallet debit → VTU provider routing → receipt (`HTML` / `TXT`).
3. Definitive provider failures auto-refund atomically. Ambiguous/timeout provider states remain `PROCESSING` and are reconciled by `/api/cron/reconcile`.

```bash
# Authenticated APIs (session cookie or Bearer token)
POST /api/vtu/data          { phone, planId, pin }
POST /api/vtu/airtime       { phone, amount, pin }
POST /api/vtu/electricity   { billerCode, meter, amount, pin }
POST /api/vtu/cable         { billerCode, smartCard, packageCode, pin }
POST /api/vtu/pins          { billerCode, quantity, pin }
GET  /api/wallet
POST /api/wallet/fund       { amount, method: "paystack"|"monnify"|"monnify_checkout" }
POST /api/webhooks/paystack
POST /api/webhooks/monnify
```

## Growth, Reseller API & Automation

| Feature | Path / API |
|---------|------------|
| Referrals desk | `/referrals` · `GET /api/referrals` |
| Agent desk & API keys | `/agent` · `GET/POST/DELETE /api/agent/keys` (PIN step-up) |
| Scheduled top-ups | `/schedules` · `CRUD /api/schedules` (PIN step-up) |
| Public reseller API | `POST /api/public/v1/data` · `/airtime` · `GET /api/public/v1/status` |

```bash
# Reseller buy (Bearer dg_live_…)
curl -X POST https://YOUR_APP/api/public/v1/data \
  -H "Authorization: Bearer dg_live_…" \
  -H "Content-Type: application/json" \
  -d '{"phone":"0803…","planId":"…","pin":"1234"}'

# Cron jobs (Authorization: Bearer $CRON_SECRET)
curl -H "Authorization: Bearer $CRON_SECRET" https://YOUR_APP/api/cron/schedules
curl -H "Authorization: Bearer $CRON_SECRET" https://YOUR_APP/api/cron/reconcile
curl -H "Authorization: Bearer $CRON_SECRET" https://YOUR_APP/api/cron/provider-health
```

See [docs/realtime-and-cron.md](docs/realtime-and-cron.md) for standalone WebSocket gateway deployment (`services/realtime-ws/`) and cron setup.

## Admin Console (`/auth/admin` → `/admin`)

Staff authenticate with dedicated username + password credentials at `/auth/admin`. High-privilege actions (staff account management, platform settings, payment gateway toggles) require `SUPER_ADMIN`.

| Path | Purpose |
|------|---------|
| `/admin` | GMV, revenue, success rate, recent orders |
| `/admin/analytics` | Time-series charts, product/network mix |
| `/admin/transactions` | Search, filter, and audit orders |
| `/admin/rates` | Plan retail/reseller editor |
| `/admin/providers` | Primary/fallback routing, health probes, logs |
| `/admin/users` | Role, suspend (revokes sessions), KYC |
| `/admin/wallets` | Manual credit dual-approval |
| `/admin/disputes` | Open/resolve + atomic refund with commission clawback |
| `/admin/gateways` | Payment gateway toggles |
| `/admin/integrations` | Runtime rail health (Postgres, Redis, Sendchamp, Brevo, VTU) |
| `/admin/settings` | Referral/agent thresholds and brand settings |
| `/admin/audit` | Full audit trail with actor IP |

## Environment

Copy `.env.example` → `.env`. Never commit secrets.

Key production variables:
- `DATABASE_URL`, `DIRECT_URL` (Neon Postgres)
- `SESSION_SECRET` (`>= 32` chars, non-default)
- `CRON_SECRET` (`>= 32` chars)
- `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
- `REALTIME_WS_PUBLISH_SECRET`, `REALTIME_WS_TICKET_SECRET` (if running `services/realtime-ws/`)
- `SENDCHAMP_API_KEY`, `SENDCHAMP_WEBHOOK_SECRET`, `BREVO_SMTP_USER`, `BREVO_SMTP_PASS`
- `MONNIFY_API_KEY`, `MONNIFY_SECRET_KEY`, `MONNIFY_CONTRACT_CODE`, `PAYSTACK_SECRET_KEY`
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` (add exact callback URL to Google Cloud Authorized redirect URIs and page origin to Authorized JavaScript origins)
