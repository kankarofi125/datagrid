# Realtime WebSocket + Cron Jobs

## Cron (`vercel.json`)

`vercel.json` is configured with daily schedules compatible with Vercel Hobby. For higher-frequency production scheduling (recommended: every 5 minutes for schedules and reconciliation, every 10 minutes for provider health), trigger the same endpoints from Vercel Pro crons or an external scheduler (Upstash QStash, GitHub Actions, or cron-job.org) with `Authorization: Bearer $CRON_SECRET`.

| Path | `vercel.json` (Hobby default) | Recommended (Pro / QStash) | Job |
|------|-------------------------------|----------------------------|-----|
| `/api/cron/schedules` | `0 0 * * *` (daily 00:00 UTC) | `*/5 * * * *` | Run due scheduled top-ups |
| `/api/cron/reconcile` | `0 3 * * *` (daily 03:00 UTC) | `*/5 * * * *` | Reconcile ambiguous `PROCESSING` VTU orders with providers |
| `/api/cron/provider-health` | `0 6 * * *` (daily 06:00 UTC) | `*/10 * * * *` | Probe VTU providers |

### Setup

1. Vercel → Project → Settings → Environment Variables  
2. Set `CRON_SECRET` to a long random string (`>= 32` chars). Requests fail closed outside `NODE_ENV=development` if unset.  
3. Deploy (crons run on Production)  
4. Vercel sends `Authorization: Bearer <CRON_SECRET>` automatically

### Manual test

```bash
curl -sS -H "Authorization: Bearer $CRON_SECRET" \
  https://YOUR_APP.vercel.app/api/cron/schedules

curl -sS -H "Authorization: Bearer $CRON_SECRET" \
  https://YOUR_APP.vercel.app/api/cron/reconcile

curl -sS -H "Authorization: Bearer $CRON_SECRET" \
  https://YOUR_APP.vercel.app/api/cron/provider-health
```

## WebSocket service (Fly / Railway)

Location: `services/realtime-ws/`

### Security model

- **Server-to-WS publishing** (`POST /publish`) authenticates with `REALTIME_WS_PUBLISH_SECRET` (fallback: `REALTIME_WS_SECRET`). It never falls back to `CRON_SECRET`.
- **Browser-to-WS private rooms** (`user:<id>`, `admin:ops`) authenticate using short-lived (60s) HMAC-SHA256 channel-scoped tickets minted by `POST /api/realtime/ticket` using `REALTIME_WS_TICKET_SECRET` (fallback: `REALTIME_WS_SECRET`). Clients send the ticket in the initial WebSocket `auth` frame rather than the URL query string.
- If the WS gateway or ticket secret is unavailable, clients automatically fall back to authenticated SSE at `/api/realtime/stream`.

### Deploy Fly

```bash
cd services/realtime-ws
npm install
fly launch --no-deploy
fly secrets set \
  UPSTASH_REDIS_REST_URL="..." \
  UPSTASH_REDIS_REST_TOKEN="..." \
  REALTIME_WS_PUBLISH_SECRET="strong-random-publish-secret" \
  REALTIME_WS_TICKET_SECRET="strong-random-ticket-secret"
fly deploy
```

### Deploy Railway

- New service from subdirectory `services/realtime-ws`
- Set the same env secrets (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `REALTIME_WS_PUBLISH_SECRET`, `REALTIME_WS_TICKET_SECRET`)
- Public HTTPS domain → use as `wss://...`

### Wire Vercel app

```env
NEXT_PUBLIC_REALTIME_WS_URL=wss://datagrid-realtime-ws.fly.dev
REALTIME_WS_INTERNAL_URL=https://datagrid-realtime-ws.fly.dev
REALTIME_WS_PUBLISH_SECRET=<same publish secret as WS service>
REALTIME_WS_TICKET_SECRET=<same ticket secret as WS service>
```

Client auto-uses WebSocket when `NEXT_PUBLIC_REALTIME_WS_URL` is set; otherwise SSE.
