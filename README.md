# Icon Nails & Spa | Booking Requests

Shared staff inbox for missed-call booking requests at Icon Nails & Spa. Requests are stored in SQLite via Prisma (ready to swap to Postgres) so multiple staff devices stay in sync, and incoming voice AI calls can post requests via webhook.

Nothing here books an appointment — `"Mark handled"` means staff followed up, and appointment status lives in the appointment book.

## Setup & Run

```bash
npm install
cp .env.example .env
npx prisma migrate dev
npm run dev            # http://localhost:3000
```

To use on a phone or iPad on the same Wi-Fi, run `npm run dev -- -H 0.0.0.0` and open `http://<your-computer-ip>:3000`. Open tabs poll every 5 seconds while visible.

## Test Voice AI Webhook (`curl`)

Make sure `WEBHOOK_SECRET` in `.env` matches the `x-webhook-secret` header below:

```bash
curl -i -X POST http://localhost:3000/api/booking-requests \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: replace-with-a-long-random-secret" \
  -d '{
    "source": "phone_ai",
    "callId": "call_demo_001",
    "customerName": "Maya Patel",
    "callbackPhone": "(614) 555-0198",
    "service": "Builder gel fill + pedicure",
    "preferredTime": "Saturday after 1:00 p.m. Eastern",
    "technician": "Any",
    "notes": "Calling from work; prefers a callback after 5 p.m."
  }'
```

Re-running the same `curl` command with the same `callId` returns `200 OK` with the existing record instead of creating a duplicate row.

## Swapping SQLite to Postgres

In `prisma/schema.prisma`, change `provider = "sqlite"` to `provider = "postgresql"`, point `DATABASE_URL` at your Postgres instance, and recreate/apply migrations.

## Checks & Automated Tests

```bash
npm run lint
npx tsc --noEmit
npm run build
npm test
```
