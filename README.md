# SalonBook API (Express + MongoDB)

REST API for **SalonBook**, a premium salon booking platform. It serves the
public salon catalogue, handles customer appointments and admin workflows,
verifies Better Auth JWTs, records Stripe payments from signed webhooks, and
uploads images to Cloudinary.

- **Client repo:** https://github.com/HR-Rana/salune-booking-app
- **API repo:** https://github.com/HR-Rana/saloone-app-backend
- **Live app:** https://saloone-app-frontend.vercel.app
- **Live API:** https://saloone-app-backend.vercel.app (health check:
  `/api/health` must return `"database":"connected"`)

## Features

- Public service catalogue with search, category filter and sorting.
- JWT authentication via Better Auth's JWKS endpoint (`jose`); the API never
  trusts the client for identity or role.
- Role and blocked-state checks are re-read from MongoDB on **every** request.
- Customers can book active services, view their own appointments, cancel only
  pending bookings, and pay only confirmed bookings.
- Admins can manage services (including Cloudinary image uploads), confirm or
  cancel appointments, view transactions, and block/unblock customers.
- Duplicate-booking prevention for a customer and for a date/time slot.
- Stripe Checkout plus a raw-body, signature-verified webhook. Payment status
  and `transactions` records are written **only** from verified webhook events.
- Consistent JSON envelopes, typed validation errors, CORS allow-list, no
  server crash on invalid input.

## Tech stack

| Area | Choice |
| --- | --- |
| Runtime | Node.js + Express 5 |
| Database | MongoDB Atlas + Mongoose |
| Auth verification | `jose` against Better Auth JWKS |
| Payments | Stripe Checkout + webhooks |
| Images | Cloudinary + Multer (memory storage) |
| Config | `dotenv` / `process.loadEnvFile` |

## Data model

| Collection | Purpose |
| --- | --- |
| `users` | Better Auth-managed identity + `role`, `isBlocked`, `phone` fields |
| `services` | Salon catalogue, price, duration (minutes), status, image |
| `appointments` | Booking snapshots, status, payment status |
| `transactions` | Stripe payment records (webhook-only writes) |

Better Auth also owns `sessions`, `accounts`, `verifications` and `jwks` in the
same database; these are authentication infrastructure, not application data.

## Local setup

```bash
git clone https://github.com/HR-Rana/saloone-app-backend.git
cd saloone-app-backend
npm install
cp .env.example .env      # then fill in the values
npm run seed              # optional starter service catalogue
npm run dev               # http://localhost:5000
```

Verify the API:

```bash
curl http://localhost:5000/api/health
```

### Create the first administrator

Public registration always creates a **customer**. Promote an existing account:

```bash
# 1. Sign up through the web app (or Google sign-in)
# 2. Promote that email
npm run make-admin -- owner@example.com
```

Refresh the app (or sign out and back in) after promotion so the dashboard
loads the new role. The API always reads the role from MongoDB, so permission
changes apply immediately on the server.

## Demo accounts

The shared Atlas database (`DB_NAME=saloone`) is seeded with 14 services,
3 customers, 5 appointments (confirmed, pending and cancelled) and one paid
transaction recorded from a signature-verified webhook event.

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@salonbook.test` | `SalonBook123` |
| Customer | `demo.customer@salonbook.test` | `SalonBook123` |

These credentials are for assignment evaluation only — change them before any
real-world use. The admin account was promoted out-of-band with
`npm run make-admin -- admin@salonbook.test`; public sign-up never creates an
admin.

## Environment variables

All secrets live in `.env` (git-ignored). Never commit real values.
Vercel injects `VERCEL`, `VERCEL_URL`, `VERCEL_PROJECT_PRODUCTION_URL` and
`NODE_ENV` automatically; do not set them manually.

| Name | Required | Description |
| --- | --- | --- |
| `PORT` | no | API port, default `5000` |
| `NODE_ENV` | no | `development` / `production` |
| `CLIENT_URL` | yes | Front-end origin(s), comma separated, used by CORS |
| `BETTER_AUTH_URL` | yes | Better Auth origin, used to fetch JWKS |
| `MONGODB_URI` | yes | MongoDB Atlas connection string |
| `DB_NAME` | yes | Shared database name (e.g. `saloone`) |
| `STRIPE_SECRET_KEY` | yes | Stripe test/live secret key |
| `STRIPE_WEBHOOK_SECRET` | yes | Signing secret for `/api/payments/webhook` |
| `STRIPE_CURRENCY` | no | Checkout currency, default `usd` |
| `CLOUDINARY_CLOUD_NAME` | yes | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | yes | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | yes | Cloudinary API secret |

> **Cloudinary note:** the brief mentions ImgBB, but this project uses the
> Cloudinary account available to the author. Uploads remain real file uploads
> (multipart/form-data), never image URLs typed by the user.

## API overview

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/api/health` | public | Health + DB status |
| GET | `/api/services` | public | Active services (`search`, `category`, `sort`) |
| GET | `/api/services/:id` | authenticated | Single active service (details are protected) |
| POST/PUT/PATCH/DELETE | `/api/services...` | admin | Manage catalogue |
| GET | `/api/appointments/mine` | customer | Own bookings |
| GET | `/api/appointments/slots?date=YYYY-MM-DD` | public | Slot availability |
| POST | `/api/appointments` | customer | Create pending booking |
| PATCH | `/api/appointments/:id/cancel` | customer | Cancel own pending booking |
| GET | `/api/appointments` | admin | All bookings |
| PATCH | `/api/appointments/:id/status` | admin | Confirm/cancel |
| GET/PATCH | `/api/users/me` | authenticated | Profile |
| GET | `/api/users` | admin | Customer list |
| PATCH | `/api/users/:id/block` | admin | Block/unblock |
| GET | `/api/transactions/mine` | customer | Own payments |
| GET | `/api/transactions` | admin | All payments |
| GET | `/api/stats/customer` | customer | Dashboard counters |
| GET | `/api/stats/admin` | admin | Platform counters |
| POST | `/api/payments/checkout` | customer | Stripe Checkout session |
| POST | `/api/payments/webhook` | Stripe | Verified payment events |
| GET | `/api/payments/status/:sessionId` | authenticated | Payment status |
| POST | `/api/uploads` | authenticated | Cloudinary image upload |

## Stripe webhook setup

Local development with the Stripe CLI:

```bash
stripe listen --forward-to localhost:5000/api/payments/webhook
# copy the printed whsec_... into STRIPE_WEBHOOK_SECRET
stripe trigger checkout.session.completed
```

Production: add `https://<api-domain>/api/payments/webhook` as a Stripe
endpoint and subscribe to `checkout.session.completed`,
`checkout.session.async_payment_succeeded`,
`checkout.session.async_payment_failed` and `checkout.session.expired`.

## Scripts

```bash
npm run dev         # nodemon
npm start           # node index.js
npm run seed        # upsert starter services
npm run make-admin  # promote an existing account
```

## Deployment checklist

- This repo deploys to Vercel as-is. Vercel detects the Express entry in
  `index.js` and runs the whole app as one function. `start()` only runs when
  the file is executed directly, and the database connects lazily on each
  request (with a cold-start warm-up), so no `vercel.json` is required.
- Vercel project root: the repository root (where `index.js` lives).
- Set these environment variables in Vercel (Production):

  | Variable | Example |
  | --- | --- |
  | `MONGODB_URI` | `mongodb+srv://user:pass@cluster0.xxxxx.mongodb.net/` |
  | `DB_NAME` | `saloone` (must match the client's `DB_NAME`) |
  | `BETTER_AUTH_URL` | `https://saloone-app-frontend.vercel.app` |
  | `CLIENT_URL` | `https://saloone-app-frontend.vercel.app` (comma-separate extra origins, e.g. `,http://localhost:3000`); the live client origin is allowed by default |
  | `STRIPE_SECRET_KEY` | Stripe secret key |
  | `STRIPE_WEBHOOK_SECRET` | signing secret of `https://<api-host>/api/payments/webhook` |
  | `STRIPE_CURRENCY` | `usd` |
  | `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | Cloudinary credentials |

- `BETTER_AUTH_URL` must match the client's `BETTER_AUTH_URL` exactly (no
  trailing slash) because JWTs are issued and verified with that value as the
  issuer and audience.
- After changing variables, **redeploy** the Vercel project.
- Seed the shared Atlas database and create the admin once (locally, with
  `MONGODB_URI` pointing at Atlas): `npm run seed` then
  `npm run make-admin -- admin@example.com`.
- Add `https://<api-host>/api/payments/webhook` in Stripe and copy its signing
  secret into `STRIPE_WEBHOOK_SECRET`.
- Allow Vercel's IPs in MongoDB Atlas **Network Access**.
- Health check: `GET /api/health` must return `database: "connected"`.
