# Icon Nails & Spa | Booking Requests (demo)

Staff inbox for booking requests taken by an AI when a call is missed. The AI call is
simulated, and the app does not book appointments. "Mark handled" means staff followed up.
Requests are stored in this browser's `localStorage` only, and all customer data is fake.

## Run

```bash
npm install
npm run dev            # http://localhost:3000
```

To try it on a phone or iPad on the same Wi-Fi, run `npm run dev -- -H 0.0.0.0` and open
`http://<your-computer-ip>:3000`.

## Checks

```bash
npm run lint
npx tsc --noEmit
npm run build
```
